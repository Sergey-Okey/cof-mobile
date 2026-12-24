import { Platform } from 'react-native'
import { File, FileMode, Paths } from 'expo-file-system'
import { fetch as expoFetch } from 'expo/fetch'
import { TIMI_MAX_MEDIA_BYTES, timiChunkBytes, uploadConfirmedChunks, validMediaOffset, waitMediaRetry } from './timiMediaProtocol'
import type { DocumentPickerAsset } from 'expo-document-picker'
import { API_URL, ApiError, apiRead, apiRequest, attachmentUploadHeaders } from './api'

export const MAX_TIMI_MEDIA_BYTES = TIMI_MAX_MEDIA_BYTES
export const TIMI_LEGACY_TEXT_TYPES = ['text/plain', 'text/markdown', 'text/csv', 'application/json'] as const
const EXTENSIONS: Record<string, string> = {
  txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json',
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
  pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}
export type TimiMediaCapability = { available: boolean; maxBytes: number; kinds: ('text'|'video')[]; supportedMimeTypes: string[]; analysis: { text: boolean; video: boolean }; chunkBytes?: number; protocol?: 'chunked-v1' }
export type TimiRemoteAttachment = {
  kind: 'remote'; ownerId: string; name: string; uri: string; mimeType: string; size: number; mediaKind: 'text'|'video'; webFile?: DocumentPickerAsset['file']
}
export type TimiLocalAttachment = { kind: 'local-text'; name: string; text: string }
export type TimiAttachment = TimiRemoteAttachment | TimiLocalAttachment
type UploadReceipt = { id: string; name: string; size: number; mimeType: string; kind: string; expiresAt: string }
export type TimiMediaResult = { message: string; coverage?: unknown }

export async function getTimiMediaCapability(): Promise<TimiMediaCapability | null> {
  const controller = new AbortController()
  try {
    const value = await apiRead<TimiMediaCapability>('/api/ai/attachments', controller)
    if (!value?.available || !Number.isSafeInteger(value.maxBytes) || value.maxBytes <= 0 ||
      !Array.isArray(value.kinds) || !Array.isArray(value.supportedMimeTypes) || !value.analysis || typeof value.chunkBytes !== 'number' || value.protocol !== 'chunked-v1') return null
    return value
  } catch { return null }
}
export function timiMediaMime(name: string, given: string | undefined, capability: TimiMediaCapability): string | null {
  const extension = name.split('.').pop()?.toLowerCase() ?? ''
  const expected = EXTENSIONS[extension]
  const supplied = given?.toLowerCase().split(';')[0].trim()
  // The backend verifies the actual content; file extension is only a picker hint.
  const mime = expected && capability.supportedMimeTypes.includes(expected)
    ? expected : supplied && capability.supportedMimeTypes.includes(supplied) ? supplied : null
  if (!mime) return null
  const kind = mime.startsWith('video/') ? 'video' : 'text'
  return capability.kinds.includes(kind) && capability.analysis[kind] ? mime : null
}
export function timiRemoteAttachment(asset: DocumentPickerAsset, size: number, capability: TimiMediaCapability, ownerId: string): TimiRemoteAttachment {
  if (!Number.isSafeInteger(size) || size <= 0) throw new Error('Не удалось определить размер файла.')
  if (size > Math.min(MAX_TIMI_MEDIA_BYTES, capability.maxBytes)) throw new Error('Размер файла превышает доступный лимит до 300 МБ.')
  const mimeType = timiMediaMime(asset.name, asset.mimeType, capability)
  if (!mimeType) throw new Error('Этот формат пока не поддерживается сервером.')
  if (!ownerId) throw new Error('Войдите в аккаунт для отправки вложения.')
  const name = asset.name.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 180)
  if (!name) throw new Error('У файла нет допустимого имени.')
  return { kind: 'remote', ownerId, name, uri: asset.uri, mimeType, size,
    mediaKind: mimeType.startsWith('video/') ? 'video' : 'text', webFile: asset.file }
}
// Delete only a copy created by the native document picker, never the original.
export function releaseTimiPickedUri(uri: string | undefined) {
  if (!uri || Platform.OS === 'web') return
  const prefix = Paths.cache.uri.replace(/\/+$/, '') + '/DocumentPicker/'
  if (!uri.startsWith(prefix) || uri.slice(prefix.length).includes('/') || uri.includes('..')) return
  try { const file = new File(uri); if (file.exists) file.delete() } catch {}
}
export function releaseTimiPickedMedia(attachment: TimiRemoteAttachment | null) { releaseTimiPickedUri(attachment?.uri) }
function errorFromBody(body: string, status: number) {
  if (status === 413) return new ApiError('Файл превышает лимит загрузки сервера.', status)
  if (status === 415) return new ApiError('Формат файла не поддерживается.', status)
  let message = 'Ошибка загрузки ' + status
  try { const parsed = JSON.parse(body); message = parsed.statusMessage || parsed.message || message } catch {}
  return new ApiError(message, status)
}
function validateReceipt(body: string, status: number, attachment: TimiRemoteAttachment): UploadReceipt {
  if (status < 200 || status >= 300) throw errorFromBody(body, status)
  let result: UploadReceipt
  try { result = JSON.parse(body) } catch { throw new Error('Сервер не подтвердил загрузку.') }
  if (!result?.id || typeof result.id !== 'string' || !/^[a-zA-Z0-9_-]{10,100}$/.test(result.id) ||
      result.size !== attachment.size || result.kind !== attachment.mediaKind) throw new Error('Сервер не подтвердил целостность вложения.')
  return result
}
type UploadInit = { id: string; offset: number; chunkBytes: number }
type UploadStatus = { offset: number; size?: number; state?: string }
function transient(error: unknown) {
  return error instanceof ApiError ? error.status === 409 || error.status === 408 || error.status >= 500 : error instanceof TypeError || (error instanceof Error && error.name === 'AbortError')
}
async function withUploadTimeout<T>(signal: AbortSignal, fn: (child: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController()
  const abort = () => controller.abort()
  if(signal.aborted) abort()
  else signal.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, 45000)
  try { return await fn(controller.signal) }
  finally { clearTimeout(timer); signal.removeEventListener('abort', abort) }
}
export async function uploadTimiMedia(attachment: TimiRemoteAttachment, signal: AbortSignal, onProgress: (sent: number, total: number) => void) {
  const auth = await attachmentUploadHeaders()
  if (signal.aborted) throw new Error('Загрузка остановлена.')
  const webFile = Platform.OS === 'web' ? attachment.webFile : undefined
  const nativeFile = Platform.OS === 'web' ? undefined : new File(attachment.uri)
  if (Platform.OS === 'web' ? !webFile || webFile.size !== attachment.size : !nativeFile?.exists || nativeFile.size !== attachment.size) throw new Error('Файл изменился после выбора.')
  const handle = nativeFile?.open(FileMode.ReadOnly)
  let id: string | null = null
  let completed = false
  try {
    const init = await withUploadTimeout(signal, child => apiRequest<UploadInit>('/api/ai/attachments/init', {
      method: 'POST', signal: child, body: JSON.stringify({ name: attachment.name, size: attachment.size, mimeType: attachment.mimeType }),
    }))
    if (typeof init?.id !== 'string' || !/^[a-zA-Z0-9_-]{10,100}$/.test(init.id)) throw new Error('Сервер не подтвердил начало загрузки.')
    id = init.id
    if (!validMediaOffset(init.offset, attachment.size)) throw new Error('Сервер не подтвердил позицию загрузки.')
    const path = '/api/ai/attachments/' + encodeURIComponent(id)
    await uploadConfirmedChunks({
      size: attachment.size, offset: init.offset, chunkBytes: timiChunkBytes(init.chunkBytes), signal,
      read: async (offset, length) => {
        if (webFile) return new Uint8Array(await webFile.slice(offset, offset + length).arrayBuffer())
        if (!handle) throw new Error('Файл недоступен.')
        handle.offset = offset
        const bytes = await handle.readBytes(length)
        if (bytes.byteLength !== length) throw new Error('Файл изменился во время загрузки.')
        return bytes
      },
      put: (offset, length, chunk) => withUploadTimeout(signal, async child => {
        if (chunk.byteLength !== length) throw new Error('Файл изменился во время загрузки.')
        // Expo fetch may copy the request body; it receives one bounded fragment only.
        const response = await expoFetch(API_URL + path, { method: 'PATCH', headers: { ...auth,
          'Content-Type': 'application/octet-stream', 'X-Attachment-Offset': String(offset) }, body: chunk, signal: child })
        const body = await response.text()
        if (!response.ok) throw errorFromBody(body, response.status)
        const status = JSON.parse(body) as UploadStatus
        if (!validMediaOffset(status.offset, attachment.size)) throw new Error('Сервер не подтвердил фрагмент.')
        return status.offset
      }),
      check: () => withUploadTimeout(signal, async child => {
        const status = await apiRequest<UploadStatus>(path, { signal: child })
        if (!validMediaOffset(status.offset, attachment.size)) throw new Error('Сервер не подтвердил позицию загрузки.')
        return status.offset
      }),
      recoverable: transient,
      progress: onProgress,
    })
    let confirmed: UploadReceipt | null = null
    for(let attempt=0;attempt<4;attempt++){
      try {
        const receipt = await withUploadTimeout(signal, child => apiRequest<UploadReceipt>(path + '/finalize', { method: 'POST', signal: child }))
        confirmed=validateReceipt(JSON.stringify(receipt), 200, attachment)
        break
      } catch(error) {
        if(signal.aborted||!transient(error)||attempt===3)throw error
        await waitMediaRetry(signal, 700 + attempt * 1100)
      }
    }
    if(!confirmed)throw new Error('Сервер не подтвердил завершение загрузки.')
    completed=true
    return confirmed
  } finally { handle?.close(); if(id&&!completed)void deleteTimiMedia(id) }
}
export function analyzeTimiMedia(id: string, text: string, signal: AbortSignal) {
  return apiRequest<TimiMediaResult>('/api/ai/attachments/analyze', { method: 'POST', signal, body: JSON.stringify({ id, text }) })
}
export async function deleteTimiMedia(id: string) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10000)
  try { await apiRequest('/api/ai/attachments/' + encodeURIComponent(id), { method: 'DELETE', signal: controller.signal }) }
  catch { /* Server's TTL also cleans cancelled/offline transfers. */ }
  finally { clearTimeout(timer) }
}
