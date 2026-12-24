import type { TimiWidget } from './timi'
import { TIMI_WIDGET_TITLES, isTimiLiveWidgetKind, type TimiLiveWidgetKind } from './timiLiveWidgets'

const GENERATED_WIDGET_TITLES: Record<TimiWidget['kind'], string> = {
  cards: 'Карточки', stats: 'Статистика', list: 'Список',
}

/** Title of the widget actually visible inside the composer. The chat/feed
 * keeps its own internal heading; hidden details and choices do not claim
 * space in the composer toolbar. */
export function timiPanelWidgetTitle(
  showContent: boolean,
  liveWidget: TimiLiveWidgetKind | null | undefined,
  generated: Pick<TimiWidget, 'kind' | 'title' | 'presentation'> | null | undefined,
): string | null {
  if (!showContent) return null
  if (isTimiLiveWidgetKind(liveWidget)) return TIMI_WIDGET_TITLES[liveWidget]
  if (!generated || generated.presentation === 'sequence') return null
  const title = generated.title?.trim().replace(/\s+/g, ' ')
  return title || GENERATED_WIDGET_TITLES[generated.kind] || null
}
