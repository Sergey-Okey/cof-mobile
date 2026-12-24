import { File } from 'expo-file-system'
import type { ImagePickerAsset } from 'expo-image-picker'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { fitTimiVisionJpeg, requireTimiPhotoSize, TIMI_VISION_LONG_EDGE } from './timiAttachmentLimits'

export async function prepareTimiPhoto(asset: ImagePickerAsset, isCurrent: () => boolean) {
  if (!isCurrent()) return null
  const size = asset.file?.size ?? asset.fileSize ?? new File(asset.uri).size
  requireTimiPhotoSize(size)

  // Decode a downsampled bitmap directly instead of materializing the original in JS.
  const context = ImageManipulator.manipulate(asset.uri, {
    maxWidth: TIMI_VISION_LONG_EDGE,
    maxHeight: TIMI_VISION_LONG_EDGE,
  })
  try {
    const image = await context.renderAsync()
    try {
      return await fitTimiVisionJpeg(
        compress => image.saveAsync({ format: SaveFormat.JPEG, compress, base64: true }),
        isCurrent,
      )
    } finally {
      image.release()
    }
  } finally {
    context.release()
  }
}