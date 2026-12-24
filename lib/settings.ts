// Локальные настройки приложения (порт stores/settings.store.ts веба):
// AsyncStorage ключ 'cof-settings' + хук useSettings() с подпиской на изменения.
// Тему применяет lib/theme.tsx (чужая зона) — здесь только хранение.

import { useSyncExternalStore } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'

import { ACCENT_COLORS, normalizeAccentColor, type AccentColor } from './settingsColors'

export { ACCENT_COLORS }
export type { AccentColor }

export type ThemeMode = 'dark' | 'light' | 'system'
export type UiDensity = 'comfortable' | 'compact'

export type AppSettings = {
  theme: ThemeMode
  accentColor: string
  soundEnabled: boolean
  hapticsEnabled: boolean
  animationsEnabled: boolean
  notificationsEnabled: boolean
  deviceRemindersEnabled: boolean
  confirmDangerActions: boolean
  autoBackup: boolean
  lastBackupDate: string | null
  uiDensity: UiDensity
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  accentColor: ACCENT_COLORS[0].value,
  soundEnabled: true,
  hapticsEnabled: true,
  animationsEnabled: true,
  notificationsEnabled: true,
  deviceRemindersEnabled: false,
  confirmDangerActions: true,
  autoBackup: true,
  lastBackupDate: null,
  uiDensity: 'comfortable',
}

const STORAGE_KEY = 'cof-settings'

type Listener = (settings: AppSettings) => void
const listeners = new Set<Listener>()

let cache: AppSettings | null = null
let loadPromise: Promise<AppSettings> | null = null
let pendingWrite = Promise.resolve()

function parse(raw: string | null): AppSettings {
  if (!raw) return { ...DEFAULT_SETTINGS }
  try {
    const parsed = JSON.parse(raw) as Partial<AppSettings>
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      accentColor: normalizeAccentColor(parsed.accentColor) ?? DEFAULT_SETTINGS.accentColor,
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

function load(): Promise<AppSettings> {
  if (cache) return Promise.resolve(cache)
  if (!loadPromise) {
    loadPromise = AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        cache = parse(raw)
        for (const listener of listeners) listener(cache)
        return cache
      })
      .catch(() => {
        cache = { ...DEFAULT_SETTINGS }
        for (const listener of listeners) listener(cache)
        return cache
      })
  }
  return loadPromise
}

function persist(next: AppSettings): Promise<void> {
  cache = next
  const serialized = JSON.stringify(next)
  pendingWrite = pendingWrite
    .then(() => AsyncStorage.setItem(STORAGE_KEY, serialized))
    .catch(() => undefined)
  for (const listener of listeners) listener(next)
  return pendingWrite
}

export async function getSettings(): Promise<AppSettings> {
  return load()
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const current = cache ?? await load()
  const previous = cache ?? current
  const next = { ...previous, ...patch, accentColor: normalizeAccentColor(patch.accentColor) ?? previous.accentColor }
  await persist(next)
  return next
}

export function subscribeSettings(listener: Listener): () => void {
  listeners.add(listener)
  void load()
  return () => listeners.delete(listener)
}

// A single synchronous snapshot prevents late storage loads or component
// effects from restoring an older theme after a tap.
const getSettingsSnapshot = (): AppSettings => cache ?? DEFAULT_SETTINGS
const updateFromHook = (patch: Partial<AppSettings>) => { void updateSettings(patch) }
export function useSettings(): {
  settings: AppSettings
  ready: boolean
  update: (patch: Partial<AppSettings>) => void
} {
  const settings = useSyncExternalStore(subscribeSettings, getSettingsSnapshot, getSettingsSnapshot)
  return { settings, ready: Boolean(cache), update: updateFromHook }
}
