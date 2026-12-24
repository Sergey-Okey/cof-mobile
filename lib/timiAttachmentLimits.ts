export const MAX_TIMI_PHOTO_SOURCE_BYTES = 20 * 1024 * 1024
export const TIMI_VISION_LONG_EDGE = 1600
// /api/ai/vision accepts a JPEG/PNG base64 string, not an uploaded original.
export const MAX_TIMI_VISION_BASE64 = 2_000_000
export const MAX_TIMI_TEXT_FILE_BYTES = 64 * 1024
export const MAX_TIMI_TEXT_FILE_CHARS = 1600

type EncodedPhoto = { uri: string; base64: string }
type JpegResult = { uri: string; base64?: string | null }

export function requireTimiPhotoSize(size: number | undefined) {
  if (!Number.isSafeInteger(size) || size === undefined || size <= 0) {
    throw new Error('Не удалось определить размер фото. Выберите другой снимок.')
  }
  if (size > MAX_TIMI_PHOTO_SOURCE_BYTES) {
    throw new Error('Фото больше 20 МБ. Выберите снимок меньшего размера.')
  }
}

export function requireTimiTextFileSize(size: number | undefined) {
  if (!Number.isSafeInteger(size) || size === undefined || size <= 0) {
    throw new Error('Не удалось прочитать размер текстового файла.')
  }
  if (size > MAX_TIMI_TEXT_FILE_BYTES) {
    throw new Error('Пока можно приложить только текстовые файлы до 64 КБ. Видео не поддерживается.')
  }
}

export async function fitTimiVisionJpeg(
  save: (quality: number) => Promise<JpegResult>,
  isCurrent: () => boolean,
): Promise<EncodedPhoto | null> {
  for (const quality of [0.85, 0.62, 0.4]) {
    if (!isCurrent()) return null
    const result = await save(quality)
    if (!isCurrent()) return null
    const base64 = result.base64
    if (result.uri && base64?.startsWith('/9j/') && base64.length >= 24
      && base64.length % 4 === 0 && base64.length <= MAX_TIMI_VISION_BASE64) {
      return { uri: result.uri, base64 }
    }
  }
  throw new Error('Не удалось подготовить фото для анализа. Выберите другой снимок.')
}