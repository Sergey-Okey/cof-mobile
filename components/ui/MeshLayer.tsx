import { MeshGlow } from './MeshGlow'

type MeshLayerProps = {
  onFallback: () => void
}

// Натив: Skia синхронный, mesh рендерится напрямую.
export function MeshLayer({ onFallback }: MeshLayerProps) {
  return <MeshGlow onFallback={onFallback} />
}
