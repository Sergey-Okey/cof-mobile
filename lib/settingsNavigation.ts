// A stable URL per settings detail gives the native iOS stack an actual screen
// to pop. Russian labels remain presentation-only, not encoded route params.
export const settingsRoutes = {
  appearance: 'Оформление',
  notifications: 'Уведомления',
  behavior: 'Поведение',
  tags: 'Теги',
  data: 'Данные',
} as const

export type SettingsSlug = keyof typeof settingsRoutes
export type SettingsSection = (typeof settingsRoutes)[SettingsSlug]

export function sectionForSlug(value: string | string[] | undefined): SettingsSection | null {
  const slug = typeof value === 'string' ? value : null
  return slug && Object.prototype.hasOwnProperty.call(settingsRoutes, slug)
    ? settingsRoutes[slug as SettingsSlug]
    : null
}

export function slugForSection(section: SettingsSection): SettingsSlug | null {
  return (Object.keys(settingsRoutes) as SettingsSlug[])
    .find(slug => settingsRoutes[slug] === section) ?? null
}