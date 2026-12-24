import { mergeActivityCounts } from './analytics'
import { dateKey, levelFrom } from './product'
import type { Workspace } from './types'

export type ProfileBadge = { id: string; title: string; description: string; current: number; target: number; percent: number; earned: boolean; color: string }
export type HeatCell = { key: string; count: number; level: number; month?: string }
export function profileMetrics(data: Workspace | null, today = new Date()) {
  const count = data?.user?.completedTasksCount ?? 0
  const points = data?.user?.leaguePoints ?? 0
  const level = levelFrom(count)
  const tasks = data?.tasks?.tasks ?? []
  const history = mergeActivityCounts({ history: data?.tasks?.completedTasksHistory, log: data?.tasks?.completionLog, tasks })
  const year = today.getFullYear()
  const start = new Date(year, 0, 1, 12)
  const cells: HeatCell[] = Array.from({ length: start.getDay() }, (_, i) => ({ key: 'blank-' + i, count: 0, level: 0 }))
  let yearTotal = 0
  for (const date = new Date(start); date.getFullYear() === year; date.setDate(date.getDate() + 1)) {
    const key = dateKey(date)
    const n = history.get(key) || 0
    yearTotal += n
    cells.push({ key, count: n, level: n <= 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : n <= 4 ? 3 : 4,
      month: date.getDate() === 1 ? date.toLocaleDateString('ru-RU', { month: 'short' }).replace(/\.$/, '') : undefined })
  }
  let week = 0
  for (let i = 0; i < 7; i++) {
    const date = new Date(today)
    date.setDate(today.getDate() - i)
    week += history.get(dateKey(date)) || 0
  }
  const todayCount = history.get(dateKey(today)) || 0
  const cursor = new Date(today)
  if (!todayCount) cursor.setDate(cursor.getDate() - 1)
  let streak = 0
  while ((history.get(dateKey(cursor)) || 0) > 0) { streak++; cursor.setDate(cursor.getDate() - 1) }
  const habits = tasks.filter(task => task.type === 'HABIT' && !task.archivedAt)
  const habitsDoneToday = habits.filter(task => task.lastCompletedAt && dateKey(task.lastCompletedAt) === dateKey(today)).length
  const branches = data?.branches?.branches ?? []
  const stages = branches.reduce((sum, branch) => sum + (branch.milestones || []).filter(stage => stage.status === 'completed').length, 0)
  const archived = tasks.filter(task => task.archivedAt).length
  const horizon = tasks.filter(task => task.type === 'TASK_YEAR').length
  const activeDays = [...history.values()].filter(n => n > 0).length
  const definitions: [string, string, string, number, number, string][] = [
    ['lvl1','Искра','Достигните 1-го уровня. Костёр начинается с искры.',level,1,'#f59e0b'],
    ['lvl3','Разгон','Достигните 3-го уровня. Первый разгон уже позади.',level,3,'#fb7185'],
    ['lvl5','Опора','Достигните 5-го уровня. Привычки уже работают на тебя.',level,5,'#38bdf8'],
    ['lvl8','Корона','Достигните 8-го уровня. Корона не мешает закрывать задачи.',level,8,'#fbbf24'],
    ['tasks10','Десятка','Выполните 10 задач. Две руки уже не справляются со счётом.',count,10,'#4caf7f'],
    ['tasks25','Четверть пути','Выполните 25 задач. Это уже не пробный заход.',count,25,'#22d3ee'],
    ['tasks50','Полсотни','Выполните 50 задач. Полсотни поводов сказать себе «неплохо».',count,50,'#818cf8'],
    ['tasks100','Сотня','Выполните 100 задач. У этого списка уже трёхзначная история.',count,100,'#eab308'],
    ['silver','Серебро','Наберите 1 000 очков лиги. Бронза может передохнуть.',points,1000,'#c0c0c0'],
    ['gold','Золото','Наберите 3 000 очков лиги. Золото здесь не пылится в сейфе.',points,3000,'#ffd700'],
    ['platinum','Платина','Наберите 6 000 очков лиги. За этой отметкой начинается платиновая лига.',points,6000,'#e5e4e2'],
    ['today','Сегодня','Отметьте хотя бы одно выполнение сегодня. У сегодняшней клетки появится цвет.',todayCount,1,'#34d399'],
    ['week','Недельный ритм','Отметьте 5 выполнений за последние 7 дней. Не обязательно делать всё в понедельник.',week,5,'#f97316'],
    ['year','Год в работе','Отметьте первое выполнение в этом году. Первый пиксель большой картины.',yearTotal,1,'#2dd4bf'],
    ['habit-day','Привычка дня','Отметьте выполнение одной привычки сегодня. Повторение учит лучше обещаний.',habitsDoneToday,1,'#f43f5e'],
    ['habits3','Три привычки','Добавьте 3 привычки. Три небольших ритуала вместо одного грандиозного плана.',habits.length,3,'#c084fc'],
    ['branch1','Первая ветка','Создайте первую ветку на доске. У идеи наконец появятся корни.',branches.length,1,'#60a5fa'],
    ['branch3','Архитектор','Создайте 3 ветки на досках. Три направления проще различить, когда у каждого своё место.',branches.length,3,'#818cf8'],
    ['stage','Этап пройден','Завершите первый этап. Цель стала на один этап ближе.',stages,1,'#4ade80'],
    ['streak3','Серия','Отмечайте выполнения 3 дня подряд. Третий день превращает пару удач в серию.',streak,3,'#fb923c'],
    ['streak7','Марафон','Отмечайте выполнения 7 дней подряд. Целая неделя без кнопки «потом».',streak,7,'#ef4444'],
    ['archive','Архив в порядке','Перенесите одну задачу в архив. Убрать с глаз не значит выбросить.',archived,1,'#94a3b8'],
    ['year-horizon','Годовой горизонт','Добавьте одну задачу на год. Не всё важное укладывается в эту неделю.',horizon,1,'#facc15'],
    ['lvl15','Высота взята','Достигните 15-го уровня. Тут уже хочется сфотографировать вид.',level,15,'#67e8f9'],
    ['tasks250','Четверть тысячи','Выполните 250 задач. Список уже потянет на собрание сочинений.',count,250,'#a78bfa'],
    ['tasks500','Полтысячи','Выполните 500 задач. Каждая галочка когда-то была строчкой в списке.',count,500,'#fbbf24'],
    ['streak14','Две недели','Отмечайте выполнения 14 дней подряд. Ритм пережил два понедельника.',streak,14,'#2dd4bf'],
    ['stages25','Знаю маршрут','Завершите 25 этапов. Большая цель не обязана помещаться в один шаг.',stages,25,'#fb923c'],
    ['activeDays30','Месяц дел','Отметьте выполнение в 30 разных днях. Не подряд: выходные тоже часть плана.',activeDays,30,'#f472b6'],
    ['stages10','Десять этапов','Завершите 10 этапов. У большого дела теперь десять маленьких финалов.',stages,10,'#38bdf8'],
    ['branches10','Крона','Создайте 10 веток на досках. Теперь это уже не кустик.',branches.length,10,'#4ade80'],
    ['league10000','Лига 10 000','Наберите 10 000 очков лиги. Счётчик освоил пятизначные числа.',points,10000,'#818cf8'],
    ['habits7','Семь привычек','Добавьте 7 привычек. Не нужно начинать все семь в понедельник.',habits.length,7,'#facc15'],
  ]
  const badges: ProfileBadge[] = definitions.map(([id, title, description, value, target, color]) => ({
    id, title, description, current: Math.min(Math.max(0, value), target), target, earned: value >= target,
    percent: Math.min(100, Math.max(0, Math.round(value / target * 100))), color,
  }))
  return { cells, year, yearTotal, badges }
}

export function fitProfileHeatmap(cells: HeatCell[], width: number) {
  const gap = 3
  const yearWeeks = Math.max(1, Math.ceil(cells.length / 7))
  const columns = Math.min(yearWeeks, Math.max(1, Math.floor((Math.max(0, width) + gap) / 7)))
  const size = Math.max(0, (width - (columns - 1) * gap) / columns)
  const visible = cells.slice(Math.max(0, yearWeeks - columns) * 7)
  const weeks = Array.from({ length: columns }, (_, i) => visible.slice(i * 7, i * 7 + 7))
  return { yearWeeks, columns, size, gap, weeks }
}

export const PROFILE_BADGE_GROUPS = [
  { id: 'levels', title: 'Уровни и лига', badges: ['lvl1','lvl3','lvl5','lvl8','lvl15','silver','gold','platinum','league10000'] },
  { id: 'tasks', title: 'Выполненные задачи', badges: ['tasks10','tasks25','tasks50','tasks100','tasks250','tasks500','archive','year-horizon'] },
  { id: 'activity', title: 'Ритм и активность', badges: ['today','week','year','streak3','streak7','streak14','activeDays30'] },
  { id: 'habits', title: 'Привычки', badges: ['habit-day','habits3','habits7'] },
  { id: 'boards', title: 'Доски и этапы', badges: ['branch1','branch3','branches10','stage','stages10','stages25'] },
] as const

export function groupProfileBadges(badges: ProfileBadge[]) {
  return PROFILE_BADGE_GROUPS.map(group => {
    const items = group.badges.flatMap(id => badges.find(badge => badge.id === id) || [])
    return { id: group.id, title: group.title, items, earned: items.filter(item => item.earned).length }
  })
}

/** Keep all weeks of the calendar year reachable at a readable fixed size. */
export function profileHeatmap(cells: HeatCell[], todayKey: string, width: number) {
  const size = 14, gap = 4, step = size + gap
  const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_, index) => cells.slice(index * 7, index * 7 + 7))
  const contentWidth = Math.max(0, weeks.length * step - gap)
  const todayIndex = cells.findIndex(cell => cell.key === todayKey)
  const todayWeek = todayIndex < 0 ? 0 : Math.floor(todayIndex / 7)
  const initialOffset = Math.max(0, Math.min(contentWidth - width, (todayWeek + 1) * step - width + step))
  return { weeks, size, gap, step, contentWidth, todayWeek, initialOffset }
}