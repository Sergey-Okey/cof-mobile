// Native Timi widget presentation. Keep measurements and semantic icon selection pure
// so narrow iPhone layouts and model-provided IDs can be tested without Expo.
export function widgetTileWidth(available: number, items: number, minimum: number, gap: number): number | undefined {
  if (!Number.isFinite(available) || available <= 0 || !Number.isInteger(items) || items <= 0) return undefined
  const columns = Math.min(items, Math.max(1, Math.floor((available + gap) / (minimum + gap))))
  return (available - gap * (columns - 1)) / columns
}

export function widgetTaskLocked(
  id: string, sharedBoardIds: readonly string[] | undefined, activeBoardId: string | undefined,
  restrictedBoardIds: ReadonlySet<string>, restrictedTaskIds: ReadonlySet<string>,
): boolean {
  return restrictedTaskIds.has(id) || (!!activeBoardId && restrictedBoardIds.has(activeBoardId))
    || !!sharedBoardIds?.some(boardId => restrictedBoardIds.has(boardId))
}

export const TIMI_CHOICE_ICONS = [
  'sparkles', 'target', 'flame', 'clock', 'check', 'chart', 'wallet', 'heart', 'star',
  'list', 'calendar', 'zap', 'trophy', 'rocket', 'leaf', 'search', 'book', 'users',
  'briefcase', 'map', 'settings', 'layers', 'shield', 'arrow-right', 'pause', 'help', 'brain',
] as const
type ChoiceIcon = (typeof TIMI_CHOICE_ICONS)[number]
const catalogue = new Set<string>(TIMI_CHOICE_ICONS)
const meanings: readonly [RegExp, ChoiceIcon][] = [
  [/бюджет|цен[аыу]|стоимост|деньг|финанс|доход|расход|эконом|budget|cost|money/iu, 'wallet'],
  [/сегодня|завтра|недел|месяц|срок|дат[ауые]|календар|расписани|deadline|schedule/iu, 'calendar'],
  [/час|минут|быстр|времен|сейчас|позже|таймер|time|quick/iu, 'clock'],
  [/отлож|пауза|перерыв|отдох|pause|later/iu, 'pause'],
  [/поиск|найт|искать|исслед|рынок|research|search/iu, 'search'],
  [/учеб|учиться|обуч|книг|читать|урок|курс|learn|study/iu, 'book'],
  [/команд|люд|друз|семь|аудитор|клиент|сотруд|team|people/iu, 'users'],
  [/работ[аыуе]|бизнес|проект|дело|карьер|business|job/iu, 'briefcase'],
  [/маршрут|город|поезд|путешеств|адрес|место|travel|map/iu, 'map'],
  [/настрой|параметр|исправ|settings/iu, 'settings'],
  [/этап|разби[ть]|шаг|список|действи|checklist|steps/iu, 'list'],
  [/сравн|статист|график|аналит|рост|результат|chart|compare/iu, 'chart'],
  [/рис[к]|безопас|защит|safety|risk/iu, 'shield'],
  [/здоров|забот|heart|health/iu, 'heart'],
  [/спорт|тренир|сил[ауые]|размин|fitness/iu, 'flame'],
  [/отдых|сон|природ|спокой|relax/iu, 'leaf'],
  [/достиг|побед|наград|успех|achievement/iu, 'trophy'],
  [/цель|главн|приоритет|план|target|goal|plan/iu, 'target'],
  [/решить|подум|анализ|иде[яи]|стратег|think|strategy/iu, 'brain'],
  [/запуст|нача[ть]|старт|launch|start/iu, 'rocket'],
  [/готов|сделан|заверш|соглас|да[, ]|yes|done/iu, 'check'],
  [/вопрос|уточн|не знаю|другое|help|other|why/iu, 'help'],
]
export function resolveNativeChoiceIcons(options: readonly { label: string; icon?: unknown }[]): ChoiceIcon[] {
  const used = new Set<ChoiceIcon>()
  return options.map(option => {
    const value = typeof option.icon === 'string' ? option.icon.trim().toLowerCase() : ''
    const requested = catalogue.has(value) ? value as ChoiceIcon : undefined
    const semantic = meanings.find(([pattern, id]) => pattern.test(option.label) && !used.has(id))?.[1]
    const fallback = TIMI_CHOICE_ICONS.find(id => id !== 'sparkles' && !used.has(id))
    const icon = requested && !used.has(requested) ? requested : semantic ?? fallback ?? 'arrow-right'
    used.add(icon)
    return icon
  })
}


export function timiAttachmentTileSize(panelRoom: number, inputHeight: number): number {
  // Shrink the square in landscape/keyboard mode, but keep a usable touch target.
  return Math.max(48, Math.min(88, Math.floor(panelRoom - inputHeight - 108)))
}

export function timiAttachmentStripHeight(tileSize: number, visible: boolean): number {
  return visible ? tileSize + 8 : 0
}