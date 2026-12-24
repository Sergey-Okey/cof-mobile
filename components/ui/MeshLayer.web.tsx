import { lazy, Suspense, useEffect, useRef, useState } from 'react'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { LoadSkiaWeb } = require('@shopify/react-native-skia/src/web/WithSkiaWeb') as {
  LoadSkiaWeb: (opts?: unknown) => Promise<void>
}

type MeshLayerProps = {
  onFallback: () => void
}

// Модуль mesh импортируется лениво — уже после загрузки CanvasKit.
const LazyMeshGlow = lazy(async () => ({ default: (await import('./MeshGlow')).MeshGlow }))

type Status = 'loading' | 'ready' | 'failed'

function MeshLayerClient({ onFallback }: MeshLayerProps) {
  const [status, setStatus] = useState<Status>('loading')
  const statusRef = useRef<Status>('loading')
  const onFallbackRef = useRef(onFallback)
  useEffect(() => {
    onFallbackRef.current = onFallback
  }, [onFallback])

  useEffect(() => {
    if (statusRef.current !== 'loading') return
    let alive = true
    LoadSkiaWeb()
      .then(() => {
        if (!alive) return
        statusRef.current = 'ready'
        setStatus('ready')
      })
      .catch(() => {
        // CDN/wasm недоступен — сигнализируем в Aurora (рим-fallback).
        if (!alive) return
        statusRef.current = 'failed'
        setStatus('failed')
        onFallbackRef.current()
      })
    return () => {
      alive = false
    }
  }, [])

  if (status !== 'ready') return null

  return (
    <Suspense fallback={null}>
      <LazyMeshGlow onFallback={onFallback} />
    </Suspense>
  )
}

// Web: CanvasKit грузится асинхронно — официально документированный путь
// (shopify.github.io/react-native-skia/docs/web-configuration, LoadSkiaWeb).
// Skia не поддерживает SSR: при серверном рендере (Expo web.output: 'server')
// слой не рендерим вовсе — иначе node-бандл попытается грузить canvaskit.wasm.
// Отказ загрузки (CDN/wasm) — сигнал в Aurora: рим-fallback вместо mesh.
export function MeshLayer({ onFallback }: MeshLayerProps) {
  if (typeof document === 'undefined') return null
  return <MeshLayerClient onFallback={onFallback} />
}
