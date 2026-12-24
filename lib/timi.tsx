import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'

import { ApiError, apiRequest } from './api'
import { analyzeTimiMedia, deleteTimiMedia, uploadTimiMedia, type TimiRemoteAttachment } from './timiMediaUpload'
import { devTimiResponse, DEV_TIMI_PREFIX } from './devMode'
import type { TimiVoiceGrant } from './timiSpeechTimeline'
import { clearTimiVoiceClips, retainTimiVoiceClip, type TimiVoiceClip } from './timiVoiceClips'
import { reportReminderChange } from './notifications'
import { isTimiLiveWidgetKind, type TimiLiveWidgetKind } from './timiLiveWidgets'
import { timiHistory, timiProgress, timiRequestId, quotaLocked, accountTimiScope, type TimiQuota, type TimiProgress } from './timiPresentation'
import { useSession } from './session'
import { NATIVE_SUBSCRIPTIONS_VISIBLE } from './subscription'
import { applyTimiActions, workspaceSnapshot, type TimiAction, type TimiActionReport } from './timiActions'
import { canReplayTimiUserMessage, replaceTimiAnswer, timiRegenerationTarget } from './timiRegeneration'
import { completionFeedback } from './uiFeedback'
import { useWorkspace, type Task } from './workspace'
import { resolveNativeChoiceIcons } from './timiWidgetLayout'

export type TimiOption = {
  label: string
  icon?: string
}

export type TimiWidgetActionKind = 'complete' | 'snooze' | 'remove'

export type TimiWidgetItem = {
  icon?: string
  label: string
  value?: string
  hint?: string
  actions?: TimiWidgetActionKind[]
}

export type TimiWidget = {
  kind: 'cards' | 'stats' | 'list'
  presentation?: 'sequence'
  title?: string
  items: TimiWidgetItem[]
}

function mobileGuidePlan(actions: TimiAction[]): TimiWidget | null {
  const plan = actions.find(action => action.kind === 'createBoardPlan')?.payload
  if (!Array.isArray(plan?.stages)) return null
  const items = plan.stages.flatMap((stage: unknown): TimiWidgetItem[] => {
    if (!stage || typeof stage !== 'object') return []
    const { title, tasks, icon } = stage as { title?: unknown; tasks?: unknown; icon?: unknown }
    if (typeof title !== 'string' || !title.trim()) return []
    const taskTitles = Array.isArray(tasks) ? tasks.filter((item): item is string => typeof item === 'string' && !!item.trim()) : []
    const hint = taskTitles.slice(0, 3).map(item => '• ' + item.trim()).join('\n')
    return [{ icon: typeof icon==='string'?icon:undefined, label: title.trim(), hint: hint || undefined }]
  })
  // Mirror the native createBoardPlan limits (up to 12 stages, 3 tasks/stage);
  // the carousel is a read-only proposal, never a completion indicator.
  const title = 'Этапы плана' + (items.length > 12 ? ' (12 из ' + items.length + ')' : '')
  const icons=resolveNativeChoiceIcons(items.slice(0,12).map(item=>({label:[item.label,item.hint].filter(Boolean).join(' '),icon:item.icon})))
  return items.length ? { kind: 'cards', presentation: 'sequence', title, items: items.slice(0, 12).map((item,index)=>({...item,icon:icons[index]})) } : null
}

export type TimiCard = {id:string;kind:'task';title:string;description?:string;boardId:string}
export type TimiMessage = {
  id: string
  role: 'agent' | 'user'
  text: string
  question?: string | null
  options?: TimiOption[]
  actions?: TimiActionReport[]
  searched?: string
  widget?: TimiWidget | null
  planWidget?: TimiWidget | null
  liveWidget?: TimiLiveWidgetKind
  queued?: boolean
  voice?: boolean
  media?: 'file' | 'video' | 'photo'
  failed?: boolean
  card?: TimiCard
}

export type TimiChat = {
  id: string
  serverId?: string
  messages: TimiMessage[]
}

export type TimiStatus = 'idle' | 'typing' | 'error'

// Отчёт действий живёт в timiActions, но его экспортируют и UI-компоненты Тими.
export type { TimiActionReport } from './timiActions'

export const TIMI_ERROR_TEXT = 'Ответ не сложился. Повторите попытку или напишите позже.'
export const TIMI_UNAVAILABLE_TEXT = 'Модель сейчас недоступна. Повторите запрос позже.'

export const TIMI_ERROR_TOPIC = 'Не удалось получить ответ'
export const TIMI_DAY_PHRASES = [
  'Спросите Тими, с чего начать сегодня',
  'Расскажите Тими о задаче — он разложит её по шагам',
  'Попросите Тими собрать привычки в один маршрут',
  'Спросите Тими, как уложить день в график',
  'Тими подскажет, какое дело стоит сделать первым',
  'Доверьте Тими разбор прошедшей недели',
  'Начните диалог: спросите Тими о самой сложной задаче',
  'Попросите Тими упростить большой план',
  'Спросите Тими, что откладывать нельзя',
  'Тими соберёт разрозненные дела в список — напишите ему',
] as const

export function dayOfYear(date: Date): number {
  const startOfYear = new Date(date.getFullYear(), 0, 1)
  const midnight = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  return Math.round((midnight.getTime() - startOfYear.getTime()) / 86400000) + 1
}

export function timiPhraseOfDay(now: Date = new Date()): string {
  return TIMI_DAY_PHRASES[dayOfYear(now) % TIMI_DAY_PHRASES.length]
}

const CHATS_KEY = 'cof-timi-chats'
const MEMORY_PREFIX = 'cof-timi-memory'
const MEMORY_LIMIT = 20
const PLAN_REQUEST_RE = /(план|планир|стратег|дорожн|roadmap|как достич|как добить|цел[ьи])/i

function errorText(error: unknown): string {
  const status = error instanceof ApiError ? error.status : 0
  if (status === 503) return TIMI_UNAVAILABLE_TEXT
  if (status === 429) return 'Лимит запросов исчерпан. Попробуй позже.'
  if (status === 504) return 'Ответ не пришёл вовремя. Повтори попытку.'
  return TIMI_ERROR_TEXT
}

type TimiSendOptions = { appendUser?: boolean; context?: TimiMessage[]; exclude?: string; voice?: boolean; voiceClip?: TimiVoiceClip; onVoiceReply?: (reply: TimiVoiceGrant | null) => void }

type TimiValue = {
  chats: TimiChat[]
  activeChatId: string
  messages: TimiMessage[]
  status: TimiStatus
  buildingPlan: boolean
  progress: TimiProgress
  quota: TimiQuota | null
  quotaExhausted: boolean
  selectedCard: TimiCard | null
  askAboutTask: (task: Task) => void
  clearSelectedCard: () => void
  refreshQuota: () => void
  memory: string[]
  appliedActions: TimiActionReport[]
  pendingOptions: TimiOption[]
  send: (text: string, options?: TimiSendOptions) => boolean
  analyzePhoto: (image: string, text: string) => Promise<string | null>
  analyzeAttachment: (attachment: TimiRemoteAttachment, text: string) => Promise<string | null>
  askOption: (label: string) => void
  retryLast: (onVoiceReply?: (reply: TimiVoiceGrant | null) => void) => void
  regenerateReply: (id: string) => void
  regeneratingId: string | null
  regenerationError: { id: string; text: string } | null
  editUserMessage: (id: string, text: string) => void
  cancelQueued: (messageId: string) => void
  cancel: () => void
  clear: () => void
  dismissAppliedActions: () => void
  applyWidgetAction: (messageId: string, itemIndex: number, action: TimiWidgetActionKind) => Promise<boolean>}

const TimiContext = createContext<TimiValue | null>(null)

export function useTimi(): TimiValue {
  const value = useContext(TimiContext)
  if (!value) throw new Error('TimiProvider is missing')
  return value
}

export function TimiProvider({ children }: { children: ReactNode }) {
  const { user, devMode } = useSession()
  const { data, applyPatch } = useWorkspace()

  const [restoredKey, setRestoredKey] = useState<string | null>(null)
  const [chats, setChats] = useState<TimiChat[]>([{ id: 'chat-1', messages: [] }])
  const [activeChatId, setActiveChatId] = useState('chat-1')
  const [status, setStatus] = useState<TimiStatus>('idle')
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null)
  const [regenerationError, setRegenerationError] = useState<{ id: string; text: string } | null>(null)
  const [buildingPlan, setBuildingPlan] = useState(false)
  const [progress, setProgress] = useState<TimiProgress>(() => timiProgress('context'))
  const [quota, setQuota] = useState<TimiQuota | null>(null)
  const [selectedCard, setSelectedCard] = useState<TimiCard | null>(null)
  const clearSelectedCard = useCallback(()=>setSelectedCard(null),[])
  const askAboutTask = useCallback((task:Task)=>{
    const boardId=data?.branches?.activeBoardId
    if(boardId) setSelectedCard({id:task.id,kind:'task',title:task.title,description:task.description?.slice(0,1000),boardId})
  },[data?.branches?.activeBoardId])
  const quotaRef = useRef<TimiQuota | null>(null)
  const quotaVersion = useRef(0)
  const updateQuota = useCallback((value: TimiQuota | null) => {
    quotaVersion.current += 1
    quotaRef.current = value
    setQuota(value)
  }, [])
  const refreshQuota = useCallback(() => {
    if (!user?.id || devMode) return
    const version = quotaVersion.current
    void apiRequest<TimiQuota>('/api/ai/demo-quota').then(value => {
      if (version === quotaVersion.current) updateQuota(value)
    }).catch(() => {})
  }, [devMode, user?.id, updateQuota])
  const requestSeq = useRef(0)
  const trackProgress = useCallback((controller: AbortController, requestNo: number) => {
    const id = timiRequestId()
    let active = true
    let timer: ReturnType<typeof setTimeout> | null = null
    setProgress(timiProgress('context'))
    const poll = async () => {
      if (!active || controller.signal.aborted || requestNo !== requestSeq.current) return
      try {
        const value = await apiRequest<{phase?: unknown; label?: unknown; icon?: unknown}>('/api/ai/progress?requestId=' + id, { signal: controller.signal })
        if (active && !controller.signal.aborted && requestNo === requestSeq.current && value.phase) setProgress(timiProgress(value.phase, value.label, value.icon))
      } catch { /* The real response is independent of status polling. */ }
      if (active && !controller.signal.aborted) timer = setTimeout(poll, 1200)
    }
    timer = setTimeout(poll, 300)
    return { id, stop() { active = false; if (timer) clearTimeout(timer) } }
  }, [])
  const [memory, setMemory] = useState<string[]>([])
  const [appliedActions, setAppliedActions] = useState<TimiActionReport[]>([])

  const nextId = useCallback(() => 'timi-' + timiRequestId(), [])
  const abortRef = useRef<AbortController | null>(null)
  const devTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const statusRef = useRef<TimiStatus>('idle')
  const chatsRef = useRef(chats)
  const activeChatRef = useRef(activeChatId)
  useLayoutEffect(() => {
    statusRef.current = status
    chatsRef.current = chats
    activeChatRef.current = activeChatId
  }, [status, chats, activeChatId])

  const activeChat = useMemo(
    () => chats.find((chat) => chat.id === activeChatId) ?? chats[0],
    [chats, activeChatId],
  )
  const owner = user?.id
  const chatKey = devMode ? CHATS_KEY + ':local-dev' : owner ? CHATS_KEY + ':' + owner : null
  const memoryKey = owner && !devMode ? MEMORY_PREFIX + ':' + owner : null
  const messages = useMemo(() => restoredKey === chatKey && chatKey ? activeChat?.messages ?? [] : [], [activeChat, restoredKey, chatKey])

  const memoryReady = useRef<string | null>(null)

  // Персист чатов: одна запись на всё (список маленький, лимитRN fine).
  useEffect(() => {
    if (chatKey && restoredKey === chatKey) void AsyncStorage.setItem(chatKey, JSON.stringify(chats.slice(0,1))).catch(() => {})
  }, [chatKey, chats, restoredKey])

  useEffect(() => {
    if (devTimer.current) clearTimeout(devTimer.current)
    devTimer.current = null
    requestSeq.current += 1
    abortRef.current?.abort()
    abortRef.current = null
    statusRef.current = 'idle'
    let cancelled = false
    const initial = setTimeout(() => {
      if (cancelled) return
      setStatus('idle')
      setBuildingPlan(false)
      setAppliedActions([])
      setSelectedCard(null)
      setChats([{id:'chat-1',messages:[]}])
      setActiveChatId('chat-1')
      setRestoredKey(null)
      updateQuota(null)
      if (!chatKey) return
      refreshQuota()
      AsyncStorage.getItem(chatKey)
        .then((raw) => {
          if (cancelled || !raw) return
          const parsed = JSON.parse(raw) as TimiChat[]
          if (Array.isArray(parsed) && parsed.length) {
            setChats(parsed.slice(0, 1))
            setActiveChatId(parsed[0].id)
          }
        })
        .catch(() => {})
        .finally(() => { if (!cancelled) setRestoredKey(chatKey) })
    }, 0)
    return () => { cancelled = true; clearTimeout(initial) }
  }, [chatKey, refreshQuota, updateQuota])

  useEffect(() => {
    memoryReady.current = null
    let cancelled = false
    const initial = setTimeout(() => {
      if (cancelled) return
      setMemory([])
      if (!memoryKey) return
      AsyncStorage.getItem(memoryKey)
        .then((raw) => {
          if (cancelled) return
          const parsed = raw ? (JSON.parse(raw) as string[]) : []
          memoryReady.current = memoryKey
          setMemory(Array.isArray(parsed) ? parsed.slice(0, MEMORY_LIMIT) : [])
        })
        .catch(() => {})
    }, 0)
    return () => { cancelled = true; clearTimeout(initial) }
  }, [memoryKey])

  useEffect(() => {
    if (memoryKey && memoryReady.current === memoryKey) void AsyncStorage.setItem(memoryKey, JSON.stringify(memory.slice(0, MEMORY_LIMIT))).catch(() => {})
  }, [memory, memoryKey])

  useEffect(() => {
    if (!user || devMode) return
    const delay = quota?.resetAt && quota.resetAt > Date.now() ? Math.min(60_000, quota.resetAt - Date.now() + 200) : 60_000
    const timer = setTimeout(refreshQuota, delay)
    const interval = setInterval(refreshQuota, 60_000)
    return () => {clearTimeout(timer);clearInterval(interval)}
  }, [user, devMode, quota, refreshQuota])

  // Размонтирование провайдера: обрываем активный запрос.
  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      if (devTimer.current) clearTimeout(devTimer.current)
    }
  }, [])

  const setActiveMessages = useCallback((next: TimiMessage[]) => {
    const chatId = activeChatRef.current
    setChats((current) =>
      current.map((chat) => (chat.id === chatId ? { ...chat, messages: next } : chat)),
    )
  }, [])

  const appendMessage = useCallback(
    (message: TimiMessage) => {
      const chatId = activeChatRef.current
      setChats((current) =>
        current.map((chat) =>
          chat.id === chatId ? { ...chat, messages: [...chat.messages, message] } : chat,
        ),
      )
    },
    [],
  )

  const send = useCallback(
    (rawText: string, options: TimiSendOptions = {}) => {
      const trimmed = rawText.trim()
      if ((!devMode && quotaLocked(quotaRef.current)) || restoredKey !== chatKey || (!devMode && !user)) { refreshQuota(); return false }
      if (!trimmed) {
        setStatus('error')
        return false
      }
      if (statusRef.current === 'typing') {
        if (options.voice) return false
        const id = nextId()
        appendMessage({ id, role: 'user', text: trimmed, queued: true })
        return true
      }
      const requestNo = ++requestSeq.current

      setAppliedActions([])
      const chatId = activeChatRef.current
      const sourceChat = chatsRef.current.find((chat) => chat.id === chatId)
      const context=options.context ?? sourceChat?.messages ?? []
      const history = timiHistory(context, options.exclude)
      const previousAssistant=[...context].reverse().find(item=>item.role==='agent'&&!item.failed)
      const previousUser=[...context].reverse().find(item=>item.role==='user'&&!item.queued)
      const card=selectedCard ?? (previousAssistant?.question ? previousUser?.card : undefined)
      if(card && data?.branches?.activeBoardId!==card.boardId){
        setSelectedCard(null)
        appendMessage({id:nextId(),role:'agent',text:'Доска изменилась. Уточните, где продолжить работу.',failed:true})
        return false
      }
      const accountOnly=!card&&accountTimiScope(trimmed,previousUser?.text,[previousAssistant?.question,previousAssistant?.text].filter(Boolean).join(' '),!data?.branches?.activeBoardId)
      setSelectedCard(null)

      if (options.voice && !devMode && (!user || !data)) return false
      if (options.appendUser !== false) {
        const id = nextId()
        if (options.voice && options.voiceClip && user?.id) retainTimiVoiceClip(user.id, id, options.voiceClip)
        appendMessage({ id, role: 'user', text: trimmed, ...(card ? {card} : {}), ...(options.voice ? { voice: true } : {}) })
      }
      statusRef.current = 'typing'
      setProgress(timiProgress('context'))
      setStatus('typing')
      setBuildingPlan(PLAN_REQUEST_RE.test(trimmed))

      if (devMode) {
        appendMessage({ id: nextId(), role: 'agent', ...devTimiResponse(trimmed, data) })
        statusRef.current = 'idle'
        setStatus('idle')
        setBuildingPlan(false)
        return true
      }
      if (!user || !data) {
        setStatus('idle')
        setBuildingPlan(false)
        return false
      }

      const snapshot = {...workspaceSnapshot(data,accountOnly),...(card?{selectedCard:card}:{})}
      const controller = new AbortController()
      abortRef.current = controller
      const tracker = trackProgress(controller, requestNo)
      void (async () => {
        try {
          const response = await apiRequest<{
            chatId: string
            reply: {
              message: string
              question: string | null
              options: TimiOption[]
              actions: TimiAction[]
              widget?: TimiWidget | null
              liveWidget?: TimiLiveWidgetKind
            }
            persisted: boolean
            speech?: TimiVoiceGrant | null
            searched?: string | null
            memory: string[]
            demoQuota?: TimiQuota
            failed?: boolean
          }>('/api/ai/act', {
            method: 'POST',
            signal: controller.signal,
            body: JSON.stringify({
              requestId: tracker.id,
              chatId: sourceChat?.serverId ?? chatId,
              text: trimmed.slice(0, 2000),
              snapshot,
              history,
              ...(options.voice ? { inputMode: 'voice' } : {}),
            }),
          })
          if (controller.signal.aborted || requestNo !== requestSeq.current) return

          if (response.demoQuota) updateQuota(response.demoQuota)
          const reply = response.reply
          if (response.failed || (!reply.message?.trim() && !reply.question?.trim())) {
            appendMessage({ id: nextId(), role: 'agent', text: reply.message || TIMI_ERROR_TEXT, failed: true })
            setStatus('error')
            setBuildingPlan(false)
            return
          }
          const target = chatsRef.current.find((chat) => chat.id === chatId)
          if (!target) return
          if (response.persisted && response.chatId) {
            setChats((current) =>
              current.map((chat) =>
                chat.id === chatId ? { ...chat, serverId: response.chatId } : chat,
              ),
            )
          }

          const guidePlan = !reply.question ? mobileGuidePlan(reply.actions ?? []) : null
          let applied: TimiActionReport[] = []
          if (reply.question) {
            applied = []
          } else if (!options.voice && reply.actions?.length && data) {
            // Progress reminders use their own endpoint and do not write a workspace snapshot.
            const localActions = reply.actions.filter(action => action.kind !== 'createReminder')
            setProgress(timiProgress('apply'))
            const reminder = reply.actions.find(action => action.kind === 'createReminder')
            if (reminder) {
              const note = typeof reminder.payload?.text === 'string' ? reminder.payload.text.trim().slice(0, 500) : ''
              const localAt = typeof reminder.payload?.at === 'string' ? reminder.payload.at : ''
              const date = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(localAt) ? new Date(localAt) : null
              try {
                if (!note || !date || !Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) throw new Error('Invalid reminder')
                const pad = (v: number) => String(v).padStart(2, '0')
                const wallTime = date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
                  'T' + pad(date.getHours()) + ':' + pad(date.getMinutes())
                if (wallTime !== localAt) throw new Error('Invalid local time')
                await apiRequest<{ id: string }>('/api/reminders', {
                  method: 'POST', signal: controller.signal, body: JSON.stringify({ text: note, at: date.toISOString() }),
                })
                reportReminderChange()
                applied.push({ id: nextId(), kind: 'add', text: 'Поставил напоминание: «' + note + '»' })
              } catch {
                if (!controller.signal.aborted) applied.push({ id: nextId(), kind: 'warn', text: 'Напоминание не удалось подтвердить.' })
              }
            }
            if (controller.signal.aborted || requestNo !== requestSeq.current) return
            const result = applyTimiActions(data, localActions, accountOnly)
            if (result.next !== data) {
              try {
                let invoked=false
                await applyPatch(current => {
                  if (current !== data) throw new Error('Workspace changed')
                  invoked=true
                  return result.next
                })
                if(controller.signal.aborted||requestNo!==requestSeq.current)return
                if(!invoked)throw new Error('Workspace patch was not applied')
                applied.push(...result.notes)
              } catch {
                applied.push({ id: nextId(), kind: 'warn', text: 'Не удалось подтвердить изменения на доске.' })
              }
            } else applied.push(...result.notes.filter(note=>note.kind==='warn'))
            if (localActions.length && !result.notes.length) applied.push({ id: nextId(), kind: 'warn', text: 'Изменения не внесены.' })
          }
          setAppliedActions(applied)

          const messageId = nextId()
          const message: TimiMessage = {
            id: messageId,
            role: 'agent',
            text: reply.message,
            question: reply.question,
            options: reply.options ?? [],
            actions: applied,
            searched: response.searched || undefined,
            widget: reply.widget?.items?.some(item=>item.actions?.length)?reply.widget:guidePlan ?? reply.widget ?? null,
            ...(guidePlan&&reply.widget?.items?.some(item=>item.actions?.length)?{planWidget:guidePlan}:{}),
            ...(!guidePlan && isTimiLiveWidgetKind(reply.liveWidget) ? { liveWidget: reply.liveWidget } : {}),
          }
          setChats((current) =>
            current.map((chat) =>
              chat.id === chatId ? { ...chat, messages: [...chat.messages, message] } : chat,
            ),
          )

          if (Array.isArray(response.memory)) {
            setMemory(response.memory.slice(0, MEMORY_LIMIT))
          }
          setStatus('idle')
          setBuildingPlan(false)
          if (options.voice) options.onVoiceReply?.(response.speech ?? null)
        } catch (error) {
          if (controller.signal.aborted || requestNo !== requestSeq.current) return
          if (error instanceof ApiError && error.status === 429) refreshQuota()
          appendMessage({ id: nextId(), role: 'agent', text: errorText(error), failed: true })
          setStatus('error')
          setBuildingPlan(false)
        } finally {
          tracker.stop()
          if (abortRef.current === controller) abortRef.current = null
        }
      })()
      return true
    },
    [appendMessage, applyPatch, data, devMode, nextId, user, restoredKey, chatKey, refreshQuota, trackProgress, updateQuota, selectedCard],
  )

  const analyzePhoto = useCallback(async (image: string, rawText: string): Promise<string | null> => {
    if (devMode) {
      if (restoredKey !== chatKey || statusRef.current === 'typing') return 'Дождитесь загрузки чата.'
      appendMessage({ id: nextId(), role: 'user', media: 'photo', text: (rawText.trim() || 'Проверка фото') + '\nФото' })
      appendMessage({ id: nextId(), role: 'agent', text: DEV_TIMI_PREFIX + ' Фото выбрано локально. Анализ не выполнен, снимок не отправлен на сервер.' })
      return null
    }
    if (!user || quotaRef.current?.remaining !== null) return NATIVE_SUBSCRIPTIONS_VISIBLE ? 'Анализ фото доступен по подписке.' : 'Анализ фото сейчас недоступен.'
    if (statusRef.current === 'typing') return 'Дождитесь текущего ответа.'
    const trimmed = rawText.trim() || 'Проанализируй фото'
    const requestNo = ++requestSeq.current
    const controller = new AbortController()
    abortRef.current = controller
    setAppliedActions([])
    setBuildingPlan(false)
    setStatus('typing')
    try {
      const capability = await apiRequest<{ available?: boolean }>('/api/ai/vision', { signal: controller.signal }).catch(() => null)
      if (controller.signal.aborted || requestNo !== requestSeq.current) return 'Анализ остановлен.'
      if (!capability?.available) return 'Анализ фото ещё не подключён на сервере.'
      const result = await apiRequest<{ message?: string }>('/api/ai/vision', {
        method: 'POST', signal: controller.signal, body: JSON.stringify({ image, text: trimmed.slice(0, 2000) }),
      })
      if (controller.signal.aborted || requestNo !== requestSeq.current) return 'Анализ остановлен.'
      if (!result.message?.trim()) return 'Не удалось прочитать ответ Тими.'
      appendMessage({ id: nextId(), role: 'user', media: 'photo', text: trimmed + '\nФото' })
      appendMessage({ id: nextId(), role: 'agent', text: result.message.trim() })
      return null
    } catch (cause) {
      if (controller.signal.aborted || requestNo !== requestSeq.current) return 'Анализ остановлен.'
      return cause instanceof Error ? cause.message : 'Не удалось проанализировать фото.'
    } finally {
      if (abortRef.current === controller) abortRef.current = null
      if (requestNo === requestSeq.current) setStatus('idle')
    }
  }, [appendMessage, devMode, nextId, user, restoredKey, chatKey])


  const analyzeAttachment = useCallback(async (attachment: TimiRemoteAttachment, rawText: string): Promise<string | null> => {
    if (devMode || !user || attachment.ownerId !== user.id || quotaRef.current?.remaining !== null) return 'Загрузка больших вложений сейчас недоступна.'
    if (restoredKey !== chatKey || statusRef.current === 'typing') return 'Дождитесь текущего ответа.'
    const trimmed = rawText.trim() || (attachment.mediaKind === 'video' ? 'Проанализируй видео' : 'Проанализируй файл')
    const requestNo = ++requestSeq.current
    const controller = new AbortController()
    abortRef.current = controller
    statusRef.current = 'typing'
    setAppliedActions([])
    setBuildingPlan(false)
    setProgress(timiProgress('tools', 'Загружаю вложение…', 'layers'))
    setStatus('typing')
    let id: string | null = null
    let percent = -1
    try {
      const uploaded = await uploadTimiMedia(attachment, controller.signal, (sent, total) => {
        if (controller.signal.aborted || requestNo !== requestSeq.current || total <= 0) return
        const next = Math.min(100, Math.max(0, Math.floor(sent * 100 / total)))
        if (next !== percent) { percent = next; setProgress(timiProgress('tools', next === 100 ? 'Проверяю целостность вложения…' : 'Загружаю вложение… ' + next + '%', 'layers')) }
      })
      id = uploaded.id
      if (controller.signal.aborted || requestNo !== requestSeq.current) return 'Загрузка остановлена.'
      setProgress(timiProgress('model', attachment.mediaKind === 'video' ? 'Изучаю видео…' : 'Изучаю файл…', 'brain'))
      const result = await analyzeTimiMedia(id, trimmed.slice(0, 2000), controller.signal)
      if (controller.signal.aborted || requestNo !== requestSeq.current) return 'Анализ остановлен.'
      if (!result.message?.trim()) return 'Сервер не вернул результат анализа.'
      appendMessage({ id: nextId(), role: 'user', media: attachment.mediaKind === 'video' ? 'video' : 'file', text: trimmed + '\n' + (attachment.mediaKind === 'video' ? 'Видео «' : 'Файл «') + attachment.name + '»' })
      appendMessage({ id: nextId(), role: 'agent', text: result.message.trim() })
      return null
    } catch (cause) {
      if (controller.signal.aborted || requestNo !== requestSeq.current) return 'Загрузка остановлена.'
      if (cause instanceof ApiError && cause.status === 429) refreshQuota()
      return cause instanceof Error ? cause.message : 'Не удалось обработать вложение.'
    } finally {
      if (id) void deleteTimiMedia(id)
      if (abortRef.current === controller) abortRef.current = null
      if (requestSeq.current === requestNo) { statusRef.current = 'idle'; setStatus('idle') }
    }
  }, [appendMessage, devMode, nextId, user, restoredKey, chatKey, refreshQuota])

  const regenerateReply = useCallback((answerId: string) => {
    if (statusRef.current === 'typing' || (!devMode && (quotaLocked(quotaRef.current) || !user)) || !data) return
    const chatId = activeChatRef.current
    const source = chatsRef.current.find((entry) => entry.id === chatId)
    const target = timiRegenerationTarget(source?.messages ?? [], answerId)
    if (!target) return
    if (devMode) {
      const answer = devTimiResponse(target.prompt, data)
      setChats(current => current.map(entry => entry.id === chatId ? {
        ...entry, messages: replaceTimiAnswer(entry.messages, { id: answerId, role: 'agent', ...answer }),
      } : entry))
      return
    }

    const requestNo = ++requestSeq.current
    const controller = new AbortController()
    abortRef.current = controller
    statusRef.current = 'typing'
    setStatus('typing')
    setRegeneratingId(answerId)
    setRegenerationError(null)
    const finish = () => {
      if (requestSeq.current !== requestNo) return
      if (abortRef.current === controller) abortRef.current = null
      setStatus('idle')
      setRegeneratingId(null)
    }
    const replace = (answer: Omit<TimiMessage, 'id' | 'role'>) => {
      if (controller.signal.aborted || requestNo !== requestSeq.current) return
      setChats((current) => current.map((entry) => entry.id === chatId ? {
        ...entry,
        messages: replaceTimiAnswer(entry.messages, { id: answerId, role: 'agent', ...answer }),
      } : entry))
    }
    const history = timiHistory(target.context)
    const tracker = trackProgress(controller, requestNo)
    void apiRequest<{
      reply: { message: string; question: string | null; options?: TimiOption[]; widget?: TimiWidget | null }
      searched?: string | null
      failed?: boolean
      demoQuota?: TimiQuota
    }>('/api/ai/regenerate', {
      method: 'POST',
      signal: controller.signal,
      body: JSON.stringify({
        requestId: tracker.id,
        text: target.prompt.slice(0, 2000),
        snapshot: workspaceSnapshot(data!),
        history,
      }),
    }).then(({ reply, searched, failed, demoQuota }) => {
      if (demoQuota) updateQuota(demoQuota)
      if (failed || !reply.message?.trim()) throw new Error('Empty Timi regeneration')
      replace({ text: reply.message, question: reply.question, options: reply.options ?? [], widget: reply.widget ?? null, searched: searched || undefined })
    }).catch((error: unknown) => {
      if (controller.signal.aborted || requestNo !== requestSeq.current) return
      const unavailable = error instanceof ApiError && (error.status === 404 || error.status === 405)
      setRegenerationError({ id: answerId, text: unavailable ? 'Обновление ответа пока недоступно.' : 'Не удалось обновить ответ. Прежний сохранён.' })
    }).finally(() => { tracker.stop(); finish() })
  }, [devMode, user, data, trackProgress, updateQuota])

  const cancel = useCallback(() => {
    if (devTimer.current) clearTimeout(devTimer.current)
    devTimer.current = null
    abortRef.current?.abort()
    abortRef.current = null
    requestSeq.current += 1
    setRegeneratingId(null)
    setStatus('idle')
    setBuildingPlan(false)
  }, [])

  // Отправка сообщения из очереди после завершения активного ответа (как в вебе).
  const flushQueued = useCallback(() => {
    if (statusRef.current !== 'idle' || quotaLocked(quotaRef.current)) return
    const chat = chatsRef.current.find((item) => item.id === activeChatRef.current)
    const next = chat?.messages.find((message) => message.queued)
    if (!next) return
    const chatId = activeChatRef.current
    setChats((current) =>
      current.map((entry) =>
        entry.id === chatId
          ? {
              ...entry,
              messages: entry.messages.map((message) =>
                message.id === next.id ? { ...message, queued: false } : message,
              ),
            }
          : entry,
      ),
    )
    send(next.text, { appendUser: false, exclude: next.id })
  }, [send])

  // Триггер очереди: как только статус ушёл из typing и есть queued — отправляем.
  useEffect(() => {
    if (status !== 'idle' || quotaLocked(quota)) return
    if (!messages.some((message) => message.queued)) return
    void flushQueued()
  }, [status, messages, flushQueued, quota])

  const askOption = useCallback(
    (label: string) => {
      send(label)
    },
    [send],
  )

  const retryLast = useCallback((onVoiceReply?: (reply: TimiVoiceGrant | null) => void) => {
    if (statusRef.current === 'typing') return
    const list = chatsRef.current.find((chat) => chat.id === activeChatRef.current)?.messages ?? []
    let index = -1
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (list[i].role === 'user') {
        index = i
        break
      }
    }
    if (index === -1 || !canReplayTimiUserMessage(list[index])) return
    const text = list[index].text
    setActiveMessages(list.slice(0, index + 1))
    send(text, { appendUser: false, context: list.slice(0, index), voice: list[index].voice, onVoiceReply })
  }, [send, setActiveMessages])

  const editUserMessage = useCallback(
    (messageId: string, text: string) => {
      const trimmed = text.trim()
      if (!trimmed || statusRef.current === 'typing') return
      const list = chatsRef.current.find((chat) => chat.id === activeChatRef.current)?.messages ?? []
      const index = list.findIndex((message) => message.id === messageId && message.role === 'user')
      if (index === -1 || !canReplayTimiUserMessage(list[index])) return
      setActiveMessages([...list.slice(0, index), { ...list[index], text: trimmed }])
      send(trimmed, { appendUser: false, context: list.slice(0, index), voice: list[index].voice })
    },
    [send, setActiveMessages],
  )

  const cancelQueued = useCallback(
    (messageId: string) => {
      const chatId = activeChatRef.current
      setChats((current) =>
        current.map((chat) =>
          chat.id === chatId
            ? { ...chat, messages: chat.messages.filter((message) => message.id !== messageId) }
            : chat,
        ),
      )
    },
    [],
  )

  const clear = useCallback(() => {
    clearTimiVoiceClips(user?.id)
    setActiveMessages([])
    setAppliedActions([])
    setStatus('idle')
    setBuildingPlan(false)
  }, [setActiveMessages, user?.id])

  const dismissAppliedActions = useCallback(() => {
    setAppliedActions([])
  }, [])

  const widgetOperations = useRef(new Set<string>())
  const applyWidgetAction = useCallback(
    async (messageId: string, itemIndex: number, action: TimiWidgetActionKind): Promise<boolean> => {
      if (devMode) return false
      const chatId = activeChatRef.current
      const chat = chatsRef.current.find(entry => entry.id === chatId)
      const item = chat?.messages.find(message => message.id === messageId)?.widget?.items[itemIndex]
      if (!item?.value || !item.actions?.includes(action)) return false
      const value = item.value
      const key = chatId + ':' + messageId + ':' + value
      if (widgetOperations.current.has(key)) return false
      widgetOperations.current.add(key)
      try {
        await apiRequest('/api/reminders/action', { method: 'POST', body: JSON.stringify({ id: value, action }) })
        if (action === 'complete') completionFeedback()
        reportReminderChange()
        setChats(current => current.map(entry => {
          if (entry.id !== chatId) return entry
          return { ...entry, messages: entry.messages.map(message => {
            if (message.id !== messageId || !message.widget) return message
            const items = action === 'snooze'
              ? message.widget.items.map(row => row.value === value ? { ...row, hint: 'Отложено на 10 минут' } : row)
              : message.widget.items.filter(row => row.value !== value)
            return { ...message, widget: items.length ? { ...message.widget, items } : null }
          }) }
        }))
        return true
      } catch {
        return false
      } finally {
        widgetOperations.current.delete(key)
      }
    },
    [devMode],
  )

  const pendingOptions = useMemo(() => {
    const latest = messages.at(-1)
    return status !== 'typing' && latest?.role === 'agent' ? latest.options ?? [] : []
  }, [messages, status])

  const value = useMemo<TimiValue>(
    () => ({
      chats,
      activeChatId,
      messages,
      status,
      buildingPlan,
      progress, quota, quotaExhausted: !devMode && quotaLocked(quota), refreshQuota, selectedCard, askAboutTask, clearSelectedCard,
      memory,
      appliedActions,
      pendingOptions,
      send,
      analyzePhoto,
      analyzeAttachment,
      askOption,
      retryLast,
      regenerateReply,
      regeneratingId,
      regenerationError,
      editUserMessage,
      cancelQueued,
      cancel,
      clear,
      dismissAppliedActions,
      applyWidgetAction,
    }),
    [
      chats,
      activeChatId,
      messages,
      status,
      buildingPlan,
      progress, quota, devMode, refreshQuota, selectedCard, askAboutTask, clearSelectedCard,
      memory,
      appliedActions,
      pendingOptions,
      send,
      analyzePhoto,
      analyzeAttachment,
      askOption,
      retryLast,
      regenerateReply,
      regeneratingId,
      regenerationError,
      editUserMessage,
      cancelQueued,
      cancel,
      clear,
      dismissAppliedActions,
      applyWidgetAction,
    ],
  )

  return <TimiContext.Provider value={value}>{children}</TimiContext.Provider>
}
