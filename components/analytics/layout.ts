import type { ActivityDayPoint } from '@/lib/analytics'

// Native chart geometry mirrors mobile web without pixels, DOM, or synthetic activity.
export function activityTicks(maxCount: number): number[] {
  const max = Math.max(1, Math.floor(maxCount))
  const steps = Math.min(max, 4)
  return Array.from({length: steps+1}, (_, i) => Math.round(max*(steps-i)/steps))
}

export function habitGridColumns(count: number): number {
  return Math.min(4, Math.max(2, Math.ceil(Math.sqrt(Math.max(count, 1)))))
}

export function activeProgressTicks(done: number, total: number, ticks = 24): number {
  return total > 0 ? Math.round(Math.max(0, Math.min(1, done/total))*ticks) : 0
}

export function heatLevel(count: number): number {
  if (count <= 0) return 0
  if (count === 1) return 1
  if (count <= 3) return 2
  if (count <= 6) return 3
  return 4
}

export function heatmapRows(days: ActivityDayPoint[]): (ActivityDayPoint | null)[][] {
  if (!days.length) return []
  const leading = (new Date(days[0].date+'T12:00:00').getDay()+6)%7
  const cells: (ActivityDayPoint | null)[] = [...Array<null>(leading).fill(null), ...days]
  while (cells.length%7) cells.push(null)
  return Array.from({length: cells.length/7},(_,i)=>cells.slice(i*7,i*7+7))
}

export function habitIconForTitle(title: string): string {
  const t = title.toLowerCase().replace(/ё/g, 'е')
  if (/зарядк|спорт|зал|бег|тренир|фитнес|йога|dumbbell/.test(t)) return 'dumbbell'
  if (/медитац|осознан|дыхани|brain/.test(t)) return 'brain'
  if (/чит|книг|учеб|язык|стр/.test(t)) return 'book-open'
  if (/вод|гидрат|пить/.test(t)) return 'droplet'
  if (/соцсет|телефон|экран|wifi|instagram|tiktok/.test(t)) return 'phone'
  if (/вечерн|обзор|дневник|рефлекс/.test(t)) return 'moon'
  if (/благодар|спасиб|сердц/.test(t)) return 'heart'
  if (/прогулк|шаг|ходьб|foot/.test(t)) return 'footprints'
  if (/расход|бюджет|деньг|финанс|учёт|учет/.test(t)) return 'wallet-cards'
  if (/сон|bed/.test(t)) return 'bed'
  if (/питани|еда|завтрак|ужин/.test(t)) return 'utensils'
  if (/кофе|чай/.test(t)) return 'coffee'
  if (/работ|проект|бизнес/.test(t)) return 'briefcase'
  if (/код|программ/.test(t)) return 'code'
  return 'target'
}

export function leaderBarCount(streak: number, longest: number, max: number, bars=7): number {
  // Unlike the web's min-1 decorative bar, preserve a true zero for a fresh habit.
  return Math.max(0, Math.min(bars, Math.round(Math.max(streak || longest, 0) / Math.max(max, 1) * bars)))
}
