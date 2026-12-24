// Палитра акцентов — сверено с вебом carbon-core utils/accentColors.ts.

export function normalizeAccentColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const hex = value.trim()
  if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return undefined
  const expanded = hex.length === 4
    ? "#" + Array.from(hex.slice(1), (digit) => digit + digit).join("")
    : hex
  const color = expanded.toLowerCase()
  return ACCENT_COLORS.find((preset) => preset.value.toLowerCase() === color)?.value ?? color
}

export type AccentColor = {
  name: string
  value: string
}

export const ACCENT_COLORS: AccentColor[] = [
  { name: 'Графит', value: '#2b2b2b' },
  { name: 'Синий', value: '#2563EB' },
  { name: 'Зелёный', value: '#16A34A' },
  { name: 'Оранжевый', value: '#EA580C' },
  { name: 'Фиолетовый', value: '#7C3AED' },
  { name: 'Красный', value: '#DC2626' },
  { name: 'Бирюзовый', value: '#0D9488' },
]
