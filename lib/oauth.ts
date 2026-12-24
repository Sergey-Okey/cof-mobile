// OAuth для мобильного клиента.
//
// Веб уходит на /api/auth/<provider> и получает cookie-сессию. Приложению нужен
// возврат: сервер помечает своё состояние признаком client=mobile и в callback
// редиректит на cofboard://auth-callback с одноразовым handoff-токеном (2 минуты).
// Приложение меняет его на обычный bearer-токен через /api/auth/mobile-oauth.

import { API_URL, apiRequest } from './api';
import { TERMS_VERSION } from './auth';

export const MOBILE_OAUTH_REDIRECT = 'cofboard://auth-callback';

export type OAuthProvider = 'google' | 'yandex';

export type OAuthSession = {
  session: string;
  user: { id: string; email: string; name: string; avatar?: string };
};

export type OAuthResult =
  | { status: 'success'; session: string; user: OAuthSession['user'] }
  | { status: 'error'; reason: string };

// Ответ GET /api/auth/providers: какие провайдеры настроены на сервере
// и нужен ли виджет Cloudflare Turnstile.
export type AuthProvidersResponse = {
  emailAvailable?: boolean;
  google?: boolean;
  yandex?: boolean;
  turnstileSiteKey?: string;
};

export async function fetchAuthProviders(): Promise<{
  emailAvailable: boolean;
  turnstileSiteKey: string;
  google: boolean;
  yandex: boolean;
}> {
  const response = await apiRequest<AuthProvidersResponse>('/api/auth/providers');
  return {
    emailAvailable: response.emailAvailable !== false,
    turnstileSiteKey: response.turnstileSiteKey || '',
    google: Boolean(response.google),
    yandex: Boolean(response.yandex),
  };
}

// Как AuthPanel.startOAuth в вебе: те же параметры согласия с условиями.
// Строка собирается вручную: URLSearchParams в React Native не гарантирован.
export function authorizationUrl(provider: OAuthProvider, isRegistration = false, accepted = false): string {
  const terms = encodeURIComponent(TERMS_VERSION);
  const consent = isRegistration && accepted ? `&acceptedTerms=true&termsVersion=${terms}` : '';
  return `${API_URL}/api/auth/${provider}?client=mobile${consent}`;
}

function readParam(url: string, key: string): string {
  const match = url.match(new RegExp(`[?&]${key}=([^&]*)`));
  if (!match || !match[1]) return '';
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return '';
  }
}

export async function completeOAuthRedirect(url: string): Promise<OAuthResult> {
  const reason = readParam(url, 'error');
  if (reason) return { status: 'error', reason };

  const handoff = readParam(url, 'handoff');
  if (!handoff) return { status: 'error', reason: 'invalid' };

  return exchangeHandoff(handoff);
}

export async function completeOAuthParams(params: {
  handoff?: string;
  error?: string;
}): Promise<OAuthResult> {
  if (params.error) return { status: 'error', reason: params.error };
  if (!params.handoff) return { status: 'error', reason: 'invalid' };
  return exchangeHandoff(params.handoff);
}

async function exchangeHandoff(handoff: string): Promise<OAuthResult> {
  const data = await apiRequest<OAuthSession>('/api/auth/mobile-oauth', {
    method: 'POST',
    body: JSON.stringify({ handoff }),
  });
  return { status: 'success', session: data.session, user: data.user };
}

// Тексты совпадают с getOAuthErrorMessage в вебе (AuthPanel.vue).
export function oauthErrorMessage(reason: string): string {
  const map: Record<string, string> = {
    terms: 'Аккаунт не найден. Зарегистрируйтесь или выберите другой способ входа.',
    provider: 'Не удалось получить данные аккаунта.\nПопробуйте другой способ входа.',
    invalid: 'Некорректный ответ авторизации. Попробуйте войти ещё раз.',
    failed: 'Вход через сервис не выполнен. Попробуйте другой способ.',
  };
  return map[reason] || map.failed;
}
