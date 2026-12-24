import * as SecureStore from 'expo-secure-store';

export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL || 'https://cof-board.com'
).replace(/\/+$/, '');

const TOKEN_KEY = 'cof-session-token';
let localDevActive = false;

export function setLocalDevActive(active: boolean) {
  localDevActive = active;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function webStorage(): Storage | null {
  const candidate = (globalThis as unknown as { localStorage?: Storage }).localStorage;
  return candidate ?? null;
}

async function storeGet(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return webStorage()?.getItem(key) ?? null;
  }
}

async function storeSet(key: string, value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    webStorage()?.setItem(key, value);
  }
}

async function storeDelete(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    webStorage()?.removeItem(key);
  }
}

export function getToken(): Promise<string | null> {
  return storeGet(TOKEN_KEY);
}

export function saveToken(token: string): Promise<void> {
  return storeSet(TOKEN_KEY, token);
}

// Native file transfers bypass JSON request serialization but use the same session.
export async function attachmentUploadHeaders(): Promise<Record<string, string>> {
  if (localDevActive) throw new ApiError('Dev — локальная среда, сетевые запросы отключены', 403)
  const token = await getToken()
  if (localDevActive || !token) throw new ApiError('Войдите в аккаунт для загрузки файла.', 401)
  return { accept: 'application/json', authorization: 'Bearer ' + token }
}

export function clearToken(): Promise<void> {
  return storeDelete(TOKEN_KEY);
}

// Ограничиваем только чтение. Прерванная запись могла уже попасть на сервер.
export async function apiRead<T>(path: string, controller: AbortController): Promise<T> {
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    return await apiRequest<T>(path, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  if (localDevActive) throw new ApiError('Dev — локальная среда, сетевые запросы отключены', 403);
  const token = await getToken();
  if (localDevActive) throw new ApiError('Dev — локальная среда, сетевые запросы отключены', 403);
  const headers = new Headers(options.headers);
  headers.set('accept', 'application/json');
  if (options.body) headers.set('content-type', 'application/json');
  if (token) headers.set('authorization', `Bearer ${token}`);

  const response = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (!response.ok) {
    let message = `Ошибка ${response.status}`;
    try {
      const payload = (await response.json()) as { statusMessage?: string; message?: string };
      if (payload.statusMessage) message = payload.statusMessage;
      else if (payload.message) message = payload.message;
    } catch {}
    throw new ApiError(message, response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
