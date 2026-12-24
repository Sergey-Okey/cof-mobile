import type { AnalyticsModel } from '@/lib/analytics'

export type DirectionDetail = { title: string; scope: string; percent: number; rows: { label: string; value: string }[] }
const row = (label: string, value: number | string) => ({ label, value: String(value) })
const countRows = (done: number, total: number) => [row('Завершено', done), row('Осталось', Math.max(0, total - done)), row('Всего', total)]

// Only activity and pace refer to the selected period; branch metrics use the active board.
export function directionDetail(model: AnalyticsModel, branchMode: boolean, key?: string): DirectionDetail {
  if (branchMode) {
    const branch = model.branchStats.find(item => item.id === key)
    if (branch) return {
      title: branch.name, scope: 'Активная доска · текущие этапы или задачи', percent: branch.progress,
      rows: countRows(branch.done, branch.total),
    }
    const measured = model.branchStats.filter(item => item.total > 0)
    return {
      title: 'Прогресс направлений', scope: 'Активная доска · текущие этапы или задачи', percent: model.branchesProgressScore,
      rows: [row('Веток с задачами или этапами', measured.length), ...countRows(
        measured.reduce((sum, item) => sum + item.done, 0), measured.reduce((sum, item) => sum + item.total, 0))],
    }
  }
  const metric = model.focusMetrics.find(item => item.key === key)
  const days = model.activitySeries.length
  const activeDays = model.activitySeries.filter(day => day.count > 0).length
  if (!metric) return {
    title: 'Баланс направлений', scope: 'Рабочее пространство · текущие и периодические метрики', percent: model.focusScore,
    rows: model.focusMetrics.map(item => row(item.label, item.value + '%')),
  }
  const base = { title: metric.label, percent: metric.value }
  if (key === 'activity') return { ...base, scope: 'За ' + days + ' дн. · среднее относительно пика', rows: [
    row('Выполнений за период', model.periodTotal), row('В среднем за день', model.periodAverage),
    row('Пиковый день', Math.max(0, ...model.activitySeries.map(day => day.count))),
  ] }
  if (key === 'pace') return { ...base, scope: 'За ' + days + ' дн. · доля активных дней', rows: [row('Активных дней', activeDays), row('Без выполнений', Math.max(0, days - activeDays)), row('Дней в периоде', days)] }
  if (key === 'tasks') {
    const tasks = model.analyticsTasks.filter(item => item.type !== 'HABIT')
    return { ...base, scope: 'Рабочее пространство · текущие задачи', rows: countRows(tasks.filter(item => item.done).length, tasks.length) }
  }
  if (key === 'habits') return { ...base, scope: 'Рабочее пространство · сегодня', rows: countRows(model.activeHabitsToday, model.habitsCount) }
  if (key === 'branches') return { ...base, scope: 'Активная доска · среднее по веткам', rows: [
    row('Всего веток', model.branchStats.length), row('С задачами или этапами', model.branchStats.filter(item => item.total > 0).length), row('Полностью завершено веток', model.branchStats.filter(item => item.total > 0 && item.progress === 100).length),
  ] }
  return { ...base, scope: 'Активная доска · текущие элементы', rows: countRows(
    model.branchStats.reduce((sum, item) => sum + item.done, 0), model.branchStats.reduce((sum, item) => sum + item.total, 0)) }
}
