import { Alert } from '@/lib/alert'
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react'
import {
  AppState,
  Keyboard,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { router } from 'expo-router'
import Animated, { FadeIn, LinearTransition, ReduceMotion, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated'
import { useMotionEnabled } from '@/components/ui/WorkspaceMotion'
import { useTimi } from '@/lib/timi'
import { TaskTools, type TaskView } from '@/components/tasks/BoardIsland'
import { TaskForm, type TaskFormData, type NewTagData } from '@/components/tasks/TaskForm'
import { TaskRow } from '@/components/tasks/TaskRow'
import { TaskSection } from '@/components/tasks/TaskSections'
import { Screen } from '@/components/ui/Screen'
import { useTabInset } from '@/components/ui/tabInset'
import { space, type } from '@/constants/theme'
import {
  boardTaskIds,
  canAddTask,
  dateKey,
  HORIZON_TYPES,
  isArchivedTask,
  newId,
  tagFilterKey,
  typeLabels,
} from '@/lib/product'
import { createBranchForTask, linkTaskToActiveBoard } from '@/lib/taskMutations'
import { completionFeedback } from '@/lib/uiFeedback'
import { habitCompletedOnDate, habitDailyCompletion, isFinalHabitMark, latestHabitCompletion } from '@/lib/habitDailyCompletion'
import { useTheme } from '@/lib/theme'
import { type Palette, useThemedStyles } from '@/lib/themedStyles'
import { useWorkspace, type Task, type Workspace } from '@/lib/workspace'
import type { Tag } from '@/lib/types'

export default function TodayScreen() {
  const { data, loading, error, refresh, toggleTask, archiveTask, applyPatch } = useWorkspace()
  const { palette } = useTheme()
  const { askAboutTask } = useTimi()
  const styles = useThemedStyles(createStyles)
  const [search, setSearch] = useState('')
  const [selectedTagId, setSelectedTagId] = useState('all')
  const [view, setView] = useState<TaskView>('active')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Task | undefined>(undefined)
  const [formArchived, setFormArchived] = useState(false)
  const [formDefaultType, setFormDefaultType] = useState<Task['type']>('TASK_DAY')
  const [inlineCreate, setInlineCreate] = useState<{ type: Task['type']; archived: boolean; defaultArchived: boolean; boardId?: string } | null>(null)
  const [inlineSaving, setInlineSaving] = useState(false)
  const [pendingCreatedId, setPendingCreatedId] = useState<string | null>(null)
  const [createdId, setCreatedId] = useState<string | null>(null)
  const [habitToday, setHabitToday] = useState(() => dateKey(Date.now()))
  const [habitMarkBusy, setHabitMarkBusy] = useState(false)
  const habitMarkLock = useRef(false)
  const [completionReceipt, setCompletionReceipt] = useState<{ id: string; day: string; markedDay: string; finalToday: boolean } | null>(null)
  const playedReceipt = useRef<string | null>(null)
  const completionPulse = useSharedValue(1)
  const habitCompletionMotion = useAnimatedStyle(() => ({ transform: [{ scale: completionPulse.get() }] }))
  useEffect(() => {
    const updateDay = () => setHabitToday(dateKey(Date.now()))
    const timer = setInterval(updateDay, 60_000)
    const subscription = AppState.addEventListener('change', next => { if (next === 'active') updateDay() })
    return () => { clearInterval(timer); subscription.remove() }
  }, [])
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null)
  const scrollY = useRef(0)
  const viewportHeight = useRef(0)
  const motionEnabled = useMotionEnabled()
  const scrollToEditor = useCallback((node: ComponentRef<typeof View>) => {
    const inner = scrollRef.current?.getInnerViewRef?.()
    if (!inner) return
    node.measureLayout(inner, (_x, y) => {
      const lower = scrollY.current + viewportHeight.current
      if (y < scrollY.current || y + 180 > lower) {
        scrollRef.current?.scrollTo({ y: Math.max(0, y - 64), animated: motionEnabled })
      }
    }, () => {})
  }, [motionEnabled])
  const revealFocusedField = useCallback(() => {
    if (Platform.OS === 'web' || !Keyboard.isVisible()) return
    requestAnimationFrame(() => {
      const field = TextInput.State.currentlyFocusedInput()
      if (field) scrollRef.current?.scrollResponderScrollNativeHandleToKeyboard(field, 28, true)
    })
  }, [])
  useEffect(() => {
    if (!createdId) return
    const timer = setTimeout(() => setCreatedId(null), 420)
    return () => clearTimeout(timer)
  }, [createdId])

  // Date.now()/new Date() нельзя звать в рендере (react-hooks/purity):
  // фиксируем момент монтирования экрана один раз, «сегодня» живёт до перемонтирования.
  const [now] = useState(() => Date.now())
  const today = useMemo(() => dateKey(now), [now])

  const tasks = useMemo(() => data?.tasks?.tasks ?? [], [data])
  const deletedTasks = useMemo(() => data?.tasks?.deletedTasks ?? [], [data])
  const completionLog = useMemo(() => data?.tasks?.completionLog ?? [], [data])
  const dailyHabits = useMemo(() => habitDailyCompletion(tasks, completionLog, habitToday), [tasks, completionLog, habitToday])
  useEffect(() => {
    if (!completionReceipt || playedReceipt.current === completionReceipt.id) return
    // Optimistic sync is not the trigger. Wait until both the persisted local
    // receipt and the matching journal row exist in the current snapshot.
    if (!completionLog.some(entry => entry.id === completionReceipt.id && entry.dateKey === completionReceipt.markedDay)) return
    playedReceipt.current = completionReceipt.id
    completionFeedback()
    if (!completionReceipt.finalToday || completionReceipt.day !== habitToday || !dailyHabits.allComplete) return
    completionPulse.set(motionEnabled ? withSequence(
      withTiming(0.94, { duration: 85, reduceMotion: ReduceMotion.System }),
      withSpring(1.055, { damping: 15, stiffness: 360, mass: 0.6, overshootClamping: true, reduceMotion: ReduceMotion.System }),
      withTiming(1, { duration: 180, reduceMotion: ReduceMotion.System }),
    ) : 1)
  }, [completionReceipt, habitToday, dailyHabits.allComplete, completionLog, motionEnabled, completionPulse])
  const boards = useMemo(() => data?.branches?.boards ?? [], [data])
  const activeBoardId = data?.branches?.activeBoardId
  const activeBoard = useMemo(
    () => boards.find((board) => board.id === activeBoardId) ?? boards[0],
    [boards, activeBoardId],
  )
  const boardId = activeBoard?.id

  // Теги синка: workspace.tags.tags — уже Tag[]; ключ совпадает с веб-фильтром.
  const tags = useMemo<Tag[]>(() => data?.tags?.tags ?? [], [data])
  const tagsById = useMemo(() => {
    const map: Record<string, Tag> = {}
    for (const tag of tags) map[tag.id] = tag
    return map
  }, [tags])

  // Задачи активной доски: taskIds + directTaskIds + milestones.taskIds.
  const activeBoardTaskIds = useMemo(
    () => (boardId && activeBoard ? boardTaskIds(activeBoard) : new Set(tasks.map((task) => task.id))),
    [boardId, activeBoard, tasks],
  )

  // ---------- resetDailyTasks (веб: tasks.store.resetDailyTasks) ----------
  // TASK_DAY с прошедшим targetDate переносим на сегодня и штрафуем −50 очков.
  const resetDone = useRef(false)
  useEffect(() => {
    if (!data || resetDone.current) return
    resetDone.current = true
    const stale = (data.tasks?.tasks ?? []).filter(
      (task) =>
        task.type === 'TASK_DAY' &&
        !task.done &&
        !isArchivedTask(task) &&
        task.targetDate &&
        task.targetDate < today,
    )
    if (!stale.length) return
    void applyPatch((current: Workspace) => {
      const tasksSlice = current.tasks ?? {}
      const patched = (tasksSlice.tasks ?? []).map((task) =>
        task.type === 'TASK_DAY' && !task.done && !isArchivedTask(task) && task.targetDate && task.targetDate < today
          ? { ...task, targetDate: today, updatedAt: Date.now() }
          : task,
      )
      const userSlice = { ...(current.user ?? {}) }
      userSlice.leaguePoints = Math.max(0, (userSlice.leaguePoints ?? 0) - 50 * stale.length)
      return {
        ...current,
        user: userSlice,
        tasks: { ...tasksSlice, tasks: patched },
      }
    }).catch(() => undefined)
  }, [data, applyPatch, today])

  // ---------- Фильтрация (веб: useTaskFilters) ----------
  const query = search.trim().toLowerCase()
  const matchesFilters = useCallback(
    (task: Task, tagKey: string, text: string) => {
      if (tagKey !== 'all') {
        const taskTags = task.tags?.length
          ? task.tags
          : (task.tagIds ?? []).map((id) => tagsById[id]).filter(Boolean)
        if (!taskTags.some((tag) => tagFilterKey(tag) === tagKey)) return false
      }
      if (!text) return true
      return [task.title, task.description ?? ''].some((value) => value.toLowerCase().includes(text))
    },
    [tagsById],
  )

  const visibleHabits = useMemo(
    () =>
      tasks
        .filter((task) => task.type === 'HABIT' && !task.archivedAt)
        .filter((task) => matchesFilters(task, selectedTagId, query)),
    [tasks, matchesFilters, selectedTagId, query],
  )
  const byType = useCallback(
    (type: Task['type']) =>
      tasks
        .filter((task) => task.id !== pendingCreatedId && task.type === type && !task.done && !task.archivedAt && activeBoardTaskIds.has(task.id))
        .filter((task) => matchesFilters(task, selectedTagId, query)),
    [tasks, activeBoardTaskIds, matchesFilters, selectedTagId, query, pendingCreatedId],
  )
  const visibleDay = useMemo(() => byType('TASK_DAY'), [byType])
  const visibleWeek = useMemo(() => byType('TASK_WEEK'), [byType])
  const visibleMonth = useMemo(() => byType('TASK_MONTH'), [byType])
  const visibleYear = useMemo(() => byType('TASK_YEAR'), [byType])
  const visibleCompleted = useMemo(
    () =>
      tasks
        .filter((task) => task.type !== 'HABIT' && task.done && !isArchivedTask(task))
        .filter((task) => matchesFilters(task, selectedTagId, query))
        .sort(
          (a, b) =>
            (b.completedAt || b.lastCompletedAt || b.updatedAt || b.createdAt) -
            (a.completedAt || a.lastCompletedAt || a.updatedAt || a.createdAt),
        ),
    [tasks, matchesFilters, selectedTagId, query],
  )
  const visibleArchived = useMemo(
    () =>
      tasks
        .filter((task) => task.id !== pendingCreatedId && isArchivedTask(task))
        .filter((task) => matchesFilters(task, selectedTagId, query))
        .sort((a, b) => (b.archivedAt ?? 0) - (a.archivedAt ?? 0)),
    [tasks, matchesFilters, selectedTagId, query, pendingCreatedId],
  )
  const visibleDeleted = useMemo(
    () =>
      deletedTasks
        .filter((task) => task.type !== 'HABIT')
        .filter((task) => matchesFilters(task, selectedTagId, query)),
    [deletedTasks, matchesFilters, selectedTagId, query],
  )

  // Параметры секций по видам (веб: showActiveSections / showCompletedSection / ...).
  const showActiveSections = view !== 'completed'
  const showCompleted = view === 'all' || view === 'completed'
  const showArchive = view === 'all'
  const showDeleted = view === 'all'

  const tagOptions = useMemo(() => {
    const keys = new Map<string, Tag>()
    for (const tag of tags) keys.set(tagFilterKey(tag), tag)
    for (const task of tasks) {
      if (!activeBoardTaskIds.has(task.id) && task.type !== 'HABIT') continue
      const taskTags = task.tags?.length
        ? task.tags
        : (task.tagIds ?? []).map((id) => tagsById[id]).filter(Boolean)
      for (const tag of taskTags) keys.set(tagFilterKey(tag), tag)
    }
    return [...keys.values()]
  }, [tags, tasks, activeBoardTaskIds, tagsById])

  // ---------- Действия ----------
  const closeInline = () => { Keyboard.dismiss(); setInlineCreate(null) }
  const discardInlineThen = (action: () => void) => {
    if (inlineSaving) return
    if (!inlineCreate) { action(); return }
    Alert.alert('Закрыть создание?', 'Несохранённый черновик будет потерян.', [
      { text: 'Продолжить', style: 'cancel' },
      { text: 'Закрыть', style: 'destructive', onPress: () => { closeInline(); action() } },
    ])
  }
  const openCreate = (type: Task['type'], archived = false) => {
    if (inlineSaving) return
    if (inlineCreate?.type === type && inlineCreate.archived === archived) { discardInlineThen(() => undefined); return }
    discardInlineThen(() => {
      const defaultArchived = archived || (type.startsWith('TASK_') && !canAddTask(tasks, type, activeBoardTaskIds))
      if (type !== 'HABIT') {
        setInlineCreate({ type, archived, defaultArchived, boardId })
      } else {
        setFormArchived(defaultArchived); setEditing(undefined); setFormDefaultType(type); setFormOpen(true)
      }
    })
  }

  const openEdit = (task: Task) => discardInlineThen(() => {
    setFormArchived(false)
    setEditing(task)
    setFormOpen(true)
  })

  const confirmDelete = (task: Task) => {
    Alert.alert('Удаление', `Удалить задачу «${task.title}»?`, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: () => {
          void applyPatch((current) => {
            const slice = current.tasks ?? {}
            const rest = (slice.tasks ?? []).filter((item) => item.id !== task.id)
            const deleted = [
              { ...task, deletedAt: Date.now(), updatedAt: Date.now() },
              ...(slice.deletedTasks ?? []),
            ].slice(0, 100)
            return { ...current, tasks: { ...slice, tasks: rest, deletedTasks: deleted } }
          }).catch(() => undefined)
        },
      },
    ])
  }

  const restoreTask = (task: Task) => {
    if (!canAddTask(tasks, task.type, activeBoardTaskIds)) return
    void applyPatch((current) => {
      const slice = current.tasks ?? {}
      const deleted = (slice.deletedTasks ?? []).filter((item) => item.id !== task.id)
      const restored = { ...task }
      delete (restored as { deletedAt?: number }).deletedAt
      return {
        ...current,
        tasks: {
          ...slice,
          tasks: [...(slice.tasks ?? []), { ...restored, updatedAt: Date.now() }],
          deletedTasks: deleted,
        },
      }
    }).catch(() => undefined)
  }

  const restoreArchived = (task: Task) => {
    void applyPatch((current) => {
      const slice = current.tasks ?? {}
      return {
        ...current,
        tasks: {
          ...slice,
          tasks: (slice.tasks ?? []).map((item) =>
            item.id === task.id ? { ...item, archivedAt: undefined, updatedAt: Date.now() } : item,
          ),
        },
      }
    }).catch(() => undefined)
  }

  /** One local mark at a time: sync sends the whole workspace snapshot.
   * A recorded past date never qualifies for today's reward. */
  const completeHabitOnDate = useCallback(
    (task: Task, dayKey: string) => {
      const nowTs = Date.now()
      const currentDay = dateKey(nowTs)
      setHabitToday(currentDay)
      if (habitMarkLock.current || dayKey > currentDay || habitCompletedOnDate(task, completionLog, dayKey)) return
      habitMarkLock.current = true
      setHabitMarkBusy(true)
      const finalToday = isFinalHabitMark(tasks, completionLog, task.id, dayKey, currentDay)
      const markId = newId('log')
      const gain = 25 * Math.max(1, (task.tagIds ?? []).length)
      void applyPatch((current) => {
        const slice = current.tasks ?? {}
        const active = (slice.tasks ?? []).find(item => item.id === task.id && item.type === 'HABIT' && !item.archivedAt)
        if (!active || habitCompletedOnDate(active, slice.completionLog ?? [], dayKey)) return current
        const nextTasks = (slice.tasks ?? []).map((item) =>
          item.id === task.id ? { ...item, lastCompletedAt: latestHabitCompletion(item.lastCompletedAt, dayKey, nowTs), updatedAt: nowTs } : item,
        )
        const log = [
          ...(slice.completionLog ?? []),
          { id: markId, at: nowTs, dateKey: dayKey, taskId: task.id, type: task.type, title: task.title },
        ]
        const history = [...(slice.completedTasksHistory ?? [])]
        const rowIndex = history.findIndex((row) => row.date === dayKey)
        if (rowIndex >= 0) history[rowIndex] = { ...history[rowIndex], count: history[rowIndex].count + 1 }
        else history.push({ date: dayKey, count: 1 })
        const userSlice = { ...(current.user ?? {}) }
        userSlice.leaguePoints = (userSlice.leaguePoints ?? 0) + gain
        return { ...current, user: userSlice, tasks: { ...slice, tasks: nextTasks, completionLog: log, completedTasksHistory: history } }
      }).then(() => {
        setCompletionReceipt({ id: markId, day: currentDay, markedDay: dayKey, finalToday })
      }).catch(() => undefined).finally(() => {
        habitMarkLock.current = false
        setHabitMarkBusy(false)
      })
    },
    [applyPatch, completionLog, tasks],
  )

  /** Сохранение формы: создание или обновление задачи (веб: useTaskActions.saveTask). */
  const saveForm = async (form: TaskFormData, editingTask?: Task, inline = false) => {
    if (!data) return 'Данные не загружены. Повторите после загрузки.'
    if (inline && inlineCreate?.boardId !== boardId) return 'Активная доска изменилась. Выберите исходную доску или отмените форму.'
    if (editingTask) {
      await applyPatch((current) => {
        const slice = current.tasks ?? {}
        return {
          ...current,
          tasks: {
            ...slice,
            tasks: (slice.tasks ?? []).map((item) =>
              item.id === editingTask.id
                ? {
                    ...item,
                    title: form.title,
                    type: form.type,
                    description: form.description || undefined,
                    targetDate: form.targetDate || undefined,
                    targetTime: form.targetTime || undefined,
                    tagIds: form.tagIds,
                    updatedAt: Date.now(),
                  }
                : item,
            ),
          },
        }
      })
      return
    }

    if (!form.archivedAt && !canAddTask(tasks, form.type, activeBoardTaskIds)) {
      return 'На этот период уже есть три активные задачи. Выберите другой период или поместите задачу в архив.'
    }
    const id = newId('task')
    const created: Task = {
      id,
      title: form.title,
      description: form.description || undefined,
      type: form.type,
      tagIds: form.tagIds,
      done: false,
      createdAt: Date.now(),
      targetDate: form.targetDate || undefined,
      targetTime: form.targetTime || undefined,
      ...(form.archivedAt ? { archivedAt: form.archivedAt } : {}),
    }
    if (inline) setPendingCreatedId(id)
    try {
      await applyPatch((current) => {
        const slice = current.tasks ?? {}
        let draft: Workspace = {
          ...current,
          tasks: { ...slice, tasks: [...(slice.tasks ?? []), created] },
        }
        if (form.createBranch) draft = createBranchForTask(draft, id, form.title, form.description)
        else draft = linkTaskToActiveBoard(draft, id)
        return draft
      })
      if (inline) setCreatedId(id)
    } finally { if (inline) setPendingCreatedId(null) }
  }

  /** Создание тега: пишем в workspace.tags (слайс не синкается на сервер — см. отчёт). */
  const createTag = (input: NewTagData): Tag | null => {
    const name = input.name.trim()
    if (!name) return null
    const existing = tags.find((tag) => tagFilterKey(tag) === tagFilterKey({ branchId: '', name }))
    if (existing) return existing
    const tag: Tag = {
      id: newId('tag'),
      name,
      color: input.color,
      branchId: '',
      order: tags.length,
    }
    void applyPatch((current) => ({
      ...current,
      tags: { ...(current.tags ?? {}), tags: [...(current.tags?.tags ?? []), tag] },
    })).catch(() => undefined)
    return tag
  }

  /** Переключение активной доски (веб: bindBoard → activeBoardId). */
  const selectBoard = (boardId: string) => {
    void applyPatch((current) => {
      const slice = current.branches
      const board = slice?.boards?.find(item => item.id === boardId)
      if (!slice || !board) return current
      return { ...current, branches: { ...slice, activeBoardId: board.id,
        branches: board.branches ?? [], edges: board.edges ?? [] } }
    }).catch(() => undefined)
  }
  const inlineFormFor = (type: Task['type'], archived = false) => inlineCreate?.type === type && inlineCreate.archived === archived ? (
    <TaskForm visible inline defaultType={inlineCreate.type} defaultArchived={inlineCreate.defaultArchived} allTags={tags}
      onClose={closeInline} onSave={form => saveForm(form, undefined, true)} onCreateTag={createTag}
      onInlineLayout={scrollToEditor} onInlineFocus={revealFocusedField} onSavingChange={setInlineSaving} />
  ) : undefined
  const renderTask = (task: Task) => (
    <Animated.View key={task.id} layout={motionEnabled ? LinearTransition.springify().damping(25).stiffness(340).reduceMotion(ReduceMotion.System) : undefined}
      entering={motionEnabled && task.id === createdId ? FadeIn.duration(220).reduceMotion(ReduceMotion.System) : undefined}>
    <TaskRow
      task={task}
      completionLog={completionLog}
      tags={tagsById}
      onToggle={(item) => {
        void toggleTask(item).catch(() => undefined)
      }}
      onHabitDate={completeHabitOnDate}
      habitMarkBusy={habitMarkBusy}
      onArchive={(item) => {
        void archiveTask(item).catch(() => undefined)
      }}
      onEdit={openEdit}
      onDelete={confirmDelete}
      onAsk={task.type !== 'HABIT' && activeBoardTaskIds.has(task.id) && boardId ? (item) => { askAboutTask(item); router.navigate('/(tabs)/board') } : undefined}
      // Возврат из архива доступен в любом виде (веб: restore-btn у архивных карточек).
      onRestore={isArchivedTask(task) ? restoreArchived : task.done && task.type !== 'HABIT' ? item => { void toggleTask(item).catch(() => undefined) } : undefined}
    />
    </Animated.View>
  )

  // Бар висит абсолютно над сценой — контент добирает нижний отступ сам.
  const tabInset = useTabInset()

  return (
    <Screen safeTop={false}>
      <View style={styles.root}>
        <ScrollView ref={scrollRef}
          onLayout={event => { viewportHeight.current = event.nativeEvent.layout.height }}
          onScroll={event => { scrollY.current = event.nativeEvent.contentOffset.y }} scrollEventThrottle={32}
          automaticallyAdjustKeyboardInsets={Boolean(inlineCreate)} keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          onKeyboardDidShow={inlineCreate ? revealFocusedField : undefined}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={loading} onRefresh={() => void refresh()} tintColor={palette.text} />
          }
          contentContainerStyle={[styles.scroll, tabInset]} showsHorizontalScrollIndicator={false}
        >
          <TaskTools boards={boards} activeBoardId={boardId} onSelectBoard={selectBoard}
            tags={[{ id: 'all', label: 'Все теги' }, ...tagOptions.map(tag => ({ id: tagFilterKey(tag), label: tag.name, color: tag.color }))]}
            selectedTagId={selectedTagId} onSelectTag={setSelectedTagId} search={search} onSearchChange={setSearch}
            view={view} onViewChange={setView} />
          {error ? <Text style={styles.error}>{error}</Text> : null}

          {(showActiveSections || (inlineCreate && !inlineCreate.archived)) ? (
            <>
              {showActiveSections && <TaskSection order={2}
                title="Привычки"
                tasks={visibleHabits}
                defaultType="HABIT"
                emptyText="Нет привычек. Добавьте первую."
                renderTask={renderTask}
                onAdd={openCreate}
                creationBusy={inlineSaving}
                habitsAllComplete={dailyHabits.allComplete && !habitMarkBusy} habitCompletionMotion={habitCompletionMotion}
              />}
              {HORIZON_TYPES.map((type, index) => (showActiveSections || inlineCreate?.type === type) && (
                <TaskSection order={index + 3}
                  key={type}
                  title={type === 'TASK_DAY' ? 'Сегодня' : typeLabels[type]}
                  collapsible={false}
                  tasks={
                    type === 'TASK_DAY'
                      ? visibleDay
                      : type === 'TASK_WEEK'
                        ? visibleWeek
                        : type === 'TASK_MONTH'
                          ? visibleMonth
                          : visibleYear
                  }
                  defaultType={type}
                  hint="До 3 активных"
                  renderTask={renderTask}
                  onAdd={openCreate}
                  creationContent={inlineFormFor(type)} creationBusy={inlineSaving}
                />
              ))}
            </>
          ) : null}

          {(showArchive || inlineCreate?.archived) ? (
            <TaskSection
              title="Архив"
              tasks={visibleArchived}
              defaultType="TASK_DAY"
              onAdd={(type) => openCreate(type, true)}
              creationContent={inlineFormFor('TASK_DAY', true)} creationBusy={inlineSaving}
              emptyText="В архиве пока нет задач."
              renderTask={renderTask}
            />
          ) : null}
          {showCompleted ? (
            <TaskSection
              title="Завершённые"
              tasks={visibleCompleted}
              showAdd={false}
              emptyText="Завершённых задач пока нет."
              renderTask={renderTask}
            />
          ) : null}
          {showDeleted ? (
            <TaskSection
              title="Удалённые"
              tasks={visibleDeleted}
              showAdd={false}
              emptyText="Удалённых задач пока нет."
              renderTask={(task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  tags={tagsById}
                  completionLog={completionLog}
                  onToggle={() => undefined}
                  onRestore={restoreTask}
                  onEdit={openEdit}
                  onDelete={(item) => {
                    void applyPatch((current) => {
                      const slice = current.tasks ?? {}
                      return {
                        ...current,
                        tasks: {
                          ...slice,
                          deletedTasks: (slice.deletedTasks ?? []).filter((row) => row.id !== item.id),
                        },
                      }
                    }).catch(() => undefined)
                  }}
                />
              )}
            />
          ) : null}

        </ScrollView>
      </View>

      <TaskForm
        visible={formOpen}
        task={editing}
        defaultType={formDefaultType}
        defaultArchived={formArchived}
        allTags={tags}
        onClose={() => setFormOpen(false)}
        onSave={form => saveForm(form, editing)}
        onCreateTag={createTag}
      />
    </Screen>
  )
}

const createStyles = (palette: Palette) =>
  StyleSheet.create({
    root: { flex: 1 },
    // paddingBottom добирает useTabInset(): высота бара + safe-area.
    scroll: { paddingTop: space[3], gap: space[4], paddingBottom: space[4] },
    error: { color: palette.danger, fontSize: type.sm },
  })
