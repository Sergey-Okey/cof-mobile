// Цветовая математика Тими — точные значения из веба carbon-core.
// Источники:
//   assets/styles/tokens/_colors.scss      — палитра темы
//   components/ai/TimiHub.vue:452-457      — локальные --timi-* токены хаба
//   components/ai/TimiMessage.vue:143-149  — подмес акцента в user-пузыре
//   components/ai/TimiPanel.vue:424-427    — --base-accent / --input-text-ink
//   utils/accentColors.ts:resolveAccentColor — графит → белый в тёмной теме
//   composables/useTimi.ts:1586 (timiDisciplineRedMix) — красный подмес дисциплины

import type { CompletionLogEntry, Task } from '@/lib/types'

type RGBA = { r: number; g: number; b: number; a: number }

// Разбор hex (#rgb/#rrggbb) и rgba()/rgb() строк.
export function parseColor(value: string): RGBA {
  const hex = value.trim()
  if (hex.startsWith('#')) {
    const body = hex.length === 4 || hex.length === 5
      ? hex.slice(1).split('').map(channel => channel + channel).join('')
      : hex.slice(1)
    const r = parseInt(body.slice(0, 2), 16) || 0
    const g = parseInt(body.slice(2, 4), 16) || 0
    const b = parseInt(body.slice(4, 6), 16) || 0
    const a = body.length >= 8 ? parseInt(body.slice(6, 8), 16) / 255 : 1
    return { r, g, b, a }
  }
  const m = hex.match(/rgba?\(([^)]+)\)/)
  if (m) {
    const parts = m[1].split(',').map((part) => Number(part.trim()))
    return {
      r: parts[0] ?? 0,
      g: parts[1] ?? 0,
      b: parts[2] ?? 0,
      a: parts[3] === undefined ? 1 : parts[3],
    }
  }
  return { r: 0, g: 0, b: 0, a: 1 }
}

// Maximize HSL saturation without changing hue or lightness.
export function timiGlowColor(accent: string): string {
  const { r, g, b } = parseColor(accent)
  const low = Math.min(r, g, b)
  const high = Math.max(r, g, b)
  if (high === low) return accent
  const lightness = (high + low) / 2
  const scale = (2 * Math.min(lightness, 255 - lightness)) / (high - low)
  const channel = (value: number) => Math.round(lightness + (value - lightness) * scale)
  return 'rgb(' + [channel(r), channel(g), channel(b)].join(',') + ')'
}

// CSS color-mix(in srgb, A weightA%, B) с premultiplied-альфой.
export function colorMix(a: string, b: string, weightA: number): string {
  const ca = parseColor(a)
  const cb = parseColor(b)
  const w = weightA / 100
  const alpha = ca.a * w + cb.a * (1 - w)
  if (alpha <= 0) return 'rgba(0,0,0,0)'
  const mix = (x: number, y: number) =>
    Math.round((x * ca.a * w + y * cb.a * (1 - w)) / alpha)
  return `rgba(${mix(ca.r, cb.r)},${mix(ca.g, cb.g)},${mix(ca.b, cb.b)},${Number(alpha.toFixed(4))})`
}

// --timi-ink / --timi-ink-dim хаба (TimiHub.vue:455-456).
export const TIMI_INK = '#d6d6d6'
export function timiInkDim(bg: string): string {
  return colorMix(TIMI_INK, bg, 68)
}

// Локальная --glass-surface хаба (TimiHub.vue:457): color-mix(surface 72%, transparent).
export function timiGlassSurface(resolved: 'dark' | 'light'): string {
  return resolved === 'light'
    ? colorMix('#ffffff', 'rgba(0,0,0,0)', 72)
    : colorMix('#1e1e1e', 'rgba(0,0,0,0)', 72)
}

// utils/accentColors.ts:resolveAccentColor — графит в тёмной теме становится белым.
export function resolveAccent(accent: string, resolved: 'dark' | 'light'): string {
  if (accent.trim().toLowerCase() === '#2b2b2b') {
    return resolved === 'light' ? '#2b2b2b' : '#ffffff'
  }
  return accent
}

// timiDisciplineRedMix (useTimi.ts:1583-1602): окно 7 дней, вес 0.6 привычки /
// 0.4 любые закрытия, максимум 45% красного подмеса.
const DISCIPLINE_WINDOW_DAYS = 7
const DISCIPLINE_RED_MAX = 45

function localDateKey(at: number): string {
  const date = new Date(at)
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function timiDisciplineRedMix(
  tasks: Task[] | undefined,
  completionLog: CompletionLogEntry[] | undefined,
): number {
  const cutoff = Date.now() - DISCIPLINE_WINDOW_DAYS * 24 * 60 * 60 * 1000
  const recent = (completionLog ?? []).filter((entry) => entry.at >= cutoff)
  const hasHabits = (tasks ?? []).some((task) => task.type === 'HABIT' && !task.done)
  if (!hasHabits && recent.length === 0) return 0

  const habitDays = new Set(
    recent.filter((entry) => entry.type === 'HABIT').map((entry) => localDateKey(entry.at)),
  ).size
  const activeDays = new Set(recent.map((entry) => localDateKey(entry.at))).size

  const habitScore = hasHabits ? Math.min(1, habitDays / DISCIPLINE_WINDOW_DAYS) : 1
  const flowScore = Math.min(1, activeDays / DISCIPLINE_WINDOW_DAYS)
  const score = 0.6 * habitScore + 0.4 * flowScore
  return Math.round((1 - score) * DISCIPLINE_RED_MAX)
}

// --timi-accent хаба (TimiHub.vue:129-133): color-mix(accent (100-p)%, error p%).
export function timiAccent(accent: string, errorColor: string, redPercent: number): string {
  if (redPercent <= 0) return accent
  return colorMix(accent, errorColor, 100 - redPercent)
}

// Относительная светлота (WCAG) — аппроксимация lch lightness для --input-text-ink.
function luminance(color: string): number {
  const { r, g, b } = parseColor(color)
  const channel = (raw: number) => {
    const s = raw / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

// lch-lightness → WCAG luminance: L = 116·Y^(1/3) − 16, поэтому порогам lch
// соответствуют пороги яркости Y: L=50 → 0.1127, L=60 → 0.281.
// --input-text-ink (TimiPanel.vue:427): lch(from accent calc((50 - l) * infinity) 0 0) —
// светлота акцента выше L=50 (Y>0.1127) → тёмные чернила, ниже → белые.
export function inkFor(accent: string): string {
  return luminance(accent) >= 0.1127 ? '#121212' : '#ffffff'
}

// --accent-ink (TimiPanel.vue:425): lch calc((60 - l) * infinity) — порог L=60,
// отличен от input-text-ink: teal (#0D9488, L≈55) даёт белые иконки при тёмном тексте.
export function glassButtonInk(accent: string): '#ffffff' | '#121212' {
  const y = luminance(accent)
  return 1.05 / (y + 0.05) >= (y + 0.05) / (luminance('#121212') + 0.05) ? '#ffffff' : '#121212'
}

export function iconInkFor(accent: string): string {
  return luminance(accent) >= 0.281 ? '#121212' : '#ffffff'
}

// --adaptive-icon-color (TimiPanel.vue:426): color-mix(accent 90%, accent-ink).
export function adaptiveIconColor(accent: string): string {
  return colorMix(accent, iconInkFor(accent), 90)
}
