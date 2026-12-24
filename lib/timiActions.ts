import { dateKey, newId, pointsFor, type TaskType } from './product'
import {
  canAddTask,
  habitDoneToday,
  type Board,
  type Branch,
  type Milestone,
  type Reward,
  type Task,
  type Workspace,
} from './workspace'

export type TimiAction = {
  kind: string
  payload?: Record<string, unknown>
}

// Отчёт об одном действии Тими — как TimiActionReport в вебе (useTimi.ts).
export type TimiActionReport = {
  id: string
  kind: 'add' | 'archive' | 'remove' | 'complete' | 'update' | 'warn'
  text: string
  undoable?: boolean
  boardChange?: boolean
}

const TASK_TYPES = new Set<TaskType>([
  'HABIT',
  'TASK_DAY',
  'TASK_WEEK',
  'TASK_MONTH',
  'TASK_YEAR',
  'PURCHASE',
])

function russianCount(n:number,forms:readonly [string,string,string]){
  const mod=n%100,unit=n%10
  return n+' '+forms[mod>=11&&mod<=14?2:unit===1?0:unit>=2&&unit<=4?1:2]
}

function asTaskType(value: string): TaskType | null {
  const next = value.toUpperCase()
  return TASK_TYPES.has(next as TaskType) ? (next as TaskType) : null
}

const LOCAL_KINDS = new Set([
  'createTask',
  'createHabit',
  'completeTask',
  'archiveTask',
  'createBoardPlan',
  'updateTask',
  'deleteTask',
  'deleteTasks',
  'createReward',
  'updateBoard',
  'createBranch', 'updateBranch', 'deleteBranch', 'createMilestone', 'updateMilestone', 'addStageTasks', 'linkStages', 'moveMilestone', 'deleteMilestone',
  'unarchiveTask','restoreTask','reopenTask','resetAnalytics',
])

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function asType(value: unknown, fallback: TaskType): TaskType {
  const next = text(value).toUpperCase()
  return TASK_TYPES.has(next as TaskType) ? (next as TaskType) : fallback
}

function findTask(tasks: Task[], payload: Record<string, unknown>): Task | undefined {
  const id = text(payload.id)
  if (id) return tasks.find((item) => item.id === id)
  const title = text(payload.title).toLowerCase()
  if (!title) return undefined
  return tasks.find((item) => item.title.toLowerCase() === title && !item.archivedAt)
}

function pushTask(data: Workspace, task: Task): Workspace {
  const boards = data.branches?.boards ?? []
  const board = boards.find((item) => item.id === data.branches?.activeBoardId)
  const branch = board?.branches?.[0]
  let branches = data.branches
  if (branches && board && !board.shared && (!board.role || board.role === 'owner') && branch) {
    const nextBranch = {
      ...branch,
      taskIds: [...(branch.taskIds ?? []), task.id],
      directTaskIds: [...(branch.directTaskIds ?? []), task.id],
    }
    branches = {
      ...branches,
      branches: (board.branches ?? []).map(entry => entry.id === branch.id ? nextBranch : entry),
      boards: boards.map((item) =>
        item.id === board.id
          ? {
              ...item,
              branches: (item.branches ?? []).map((entry) =>
                entry.id === branch.id ? nextBranch : entry,
              ),
            }
          : item,
      ),
    }
  }
  return {
    ...data,
    branches,
    tasks: { ...(data.tasks ?? {}), tasks: [...(data.tasks?.tasks ?? []), task] },
  }
}

function complete(data: Workspace, task: Task, now: number): Workspace {
  const tasks = [...(data.tasks?.tasks ?? [])]
  const index = tasks.findIndex((item) => item.id === task.id)
  if (index < 0) return data
  const item = tasks[index]
  const log = [...(data.tasks?.completionLog ?? [])]
  const user = { ...(data.user ?? {}) }
  const gain = pointsFor(item.type) * Math.max(1, item.tagIds?.length ?? 0)
  if (item.type === 'HABIT') {
    if (habitDoneToday(item, now)) return data
    tasks[index] = { ...item, lastCompletedAt: now, updatedAt: now }
  } else {
    if (item.done) return data
    tasks[index] = { ...item, done: true, completedAt: now, updatedAt: now }
  }
  // Веб не считает PURCHASE в completedTasksCount и не пишет его в журнал.
  if (item.type !== 'PURCHASE') {
    user.completedTasksCount = (user.completedTasksCount ?? 0) + 1
    log.push({ id: newId('log'), at: now, taskId: item.id, type: item.type, title: item.title })
  }
  user.leaguePoints = (user.leaguePoints ?? 0) + gain
  return {
    ...data,
    user,
    tasks: { ...(data.tasks ?? {}), tasks, completionLog: log.slice(-3000) },
  }
}

export function applyTimiActions(
  source: Workspace,
  actions: TimiAction[],
  accountOnly = false,
): { next: Workspace; notes: TimiActionReport[] } {
  let data = source
  const notes: TimiActionReport[] = []
  let deferred = 0
  let seq = 1
  const now = Date.now()
  const push = (kind: TimiActionReport['kind'], text: string, boardChange = false) => {
    notes.push({ id: `timi-action-${now}-${seq++}`, kind, text, undoable: false, boardChange })
  }

  for (const action of actions) {
    const payload = action.payload ?? {}
    if (!LOCAL_KINDS.has(action.kind)) {
      deferred += 1
      continue
    }
    const tasks = data.tasks?.tasks ?? []
    const slice = data.branches
    const active = slice?.boards?.find(item=>item.id===slice.activeBoardId)
    const personalBoard = active && !active.shared && (!active.role || active.role==='owner') ? active : null
    const boardIds = new Set((active?.branches ?? []).flatMap(branch=>[...(branch.taskIds??[]),...(branch.directTaskIds??[]),...(branch.milestones??[]).flatMap(stage=>stage.taskIds)]))
    const allowed = (task: Task) => !task.sharedBoardIds?.length && (accountOnly || (!!personalBoard && (task.type==='HABIT' || boardIds.has(task.id))))
    const editableTasks = tasks.filter(allowed)
    const updateCanvas = (branches: Branch[], edges = personalBoard?.edges ?? [], nextTasks = tasks) => {
      if(!slice || !personalBoard) return
      data={...data,tasks:{...(data.tasks??{}),tasks:nextTasks},branches:{...slice,branches,edges,boards:(slice.boards??[]).map(board=>board.id===personalBoard.id?{...board,branches,edges,...(board.tasks?{tasks:nextTasks.filter(task=>board.tasks?.some(item=>item.id===task.id)||branches.some(branch=>branch.taskIds.includes(task.id)))}:{})}:board)}}
    }
    const graphActions=['createBranch','updateBranch','deleteBranch','createMilestone','updateMilestone','addStageTasks','linkStages','moveMilestone','deleteMilestone']
    if(graphActions.includes(action.kind)){
      if(!personalBoard || accountOnly){push('warn','Открой личную доску, доступную для редактирования.');continue}
      const branches=personalBoard.branches??[]
      const edges=personalBoard.edges??[]
      const id=text(payload.id)
      const findBranch=(value:unknown)=>{const label=text(value);const found=branches.filter(branch=>!branch.detached&&(branch.id===label||branch.displayName===label));return found.length===1?found[0]:undefined}
      const allStages=branches.flatMap(branch=>branch.milestones??[])
      const findStage=(value:unknown)=>{const label=text(value);const found=allStages.filter(stage=>stage.id===label||stage.name===label);return found.length===1?found[0]:undefined}
      const branch=findBranch(payload.branch)
      const stage=findStage(id||payload.stage)
      const prev=stage?branches.find(entry=>entry.milestones.some(item=>item.id===stage.id)):undefined
      if(action.kind==='createBranch' && text(payload.title)){
        const position={x:100,y:Math.max(100,...branches.map(entry=>entry.position?.y??0))+240}
        updateCanvas([...branches,{id:newId('branch'),displayName:text(payload.title),icon:'target',markerColor:'#4caf7f',taskIds:[],directTaskIds:[],milestones:[],order:branches.length,position}])
        push('add','Создал ветку «'+text(payload.title)+'»',true);continue
      }
      if(action.kind==='updateBranch' && id && text(payload.name) && branches.some(item=>item.id===id)){
        updateCanvas(branches.map(item=>item.id===id?{...item,displayName:text(payload.name)}:item));push('update','Переименовал ветку «'+text(payload.name)+'»',true);continue
      }
      if(action.kind==='deleteBranch' && id && branches.some(item=>item.id===id)){
        // Keep all tasks and stages, as the confirmation explicitly promises.
        const item=branches.find(entry=>entry.id===id)!
        if(!item.detached){updateCanvas(branches.map(entry=>entry.id===id?{...entry,detached:true}:entry));push('update','Отсоединил ветку «'+item.displayName+'»',true)}
        continue
      }
      if(action.kind==='createMilestone' || action.kind==='addStageTasks'){
        const target=action.kind==='createMilestone' ? (branch??(branches.length===1?branches[0]:undefined)) : prev
        if(!target) continue
        const title=text(payload.title)
        if(action.kind==='createMilestone'&&!title)continue
        const titles=(Array.isArray(payload.tasks)?payload.tasks:[]).map(text).filter(Boolean).slice(0,8)
        const added:Task[]=[]
        for(const name of titles){const type='TASK_WEEK';added.push({id:newId('task'),title:name,type,tagIds:[],done:false,createdAt:now,updatedAt:now,archivedAt:!canAddTask([...tasks,...added],type)?now:undefined})}
        const nextStage:Milestone=stage&&action.kind==='addStageTasks'?{...stage,taskIds:[...stage.taskIds,...added.map(task=>task.id)]}:{id:newId('stage'),name:title,taskIds:added.map(task=>task.id),status:'active',icon:'target',position:{x:(target.position?.x??100)+320,y:(target.position?.y??100)+160*target.milestones.length}}
        const next=branches.map(item=>item.id===target.id?{...item,taskIds:[...item.taskIds,...added.map(task=>task.id)],milestones:stage&&action.kind==='addStageTasks'?item.milestones.map(row=>row.id===stage.id?nextStage:row):[...item.milestones,nextStage]}:item)
        updateCanvas(next,action.kind==='createMilestone'?[...edges,{id:newId('edge'),source:target.id,target:nextStage.id,type:'smoothstep'}]:edges,[...tasks,...added])
        push('add',action.kind==='createMilestone'?'Создал этап «'+title+'» ('+added.length+' задач)':'Добавил '+added.length+' задач в этап «'+nextStage.name+'»',true);continue
      }
      if(action.kind==='updateMilestone' && stage && prev && stage.id===id){
        const validStatus=['pending','active','completed'].includes(text(payload.status))?text(payload.status) as Milestone['status']:stage.status
        const requestedIds=Array.isArray(payload.taskIds)?payload.taskIds.filter((value):value is string=>typeof value==='string'&&boardIds.has(value)):null
        if(requestedIds && Array.isArray(payload.taskIds) && requestedIds.length!==payload.taskIds.length)continue
        updateCanvas(branches.map(item=>item.id===prev.id?{...item,milestones:item.milestones.map(row=>row.id===stage.id?{...row,name:text(payload.name)||row.name,description:text(payload.description)||row.description,status:validStatus,achieved:validStatus==='completed',taskIds:requestedIds??row.taskIds}:row)}:item))
        push('update','Обновил этап «'+(text(payload.name)||stage.name)+'»',true);continue
      }
      if(action.kind==='linkStages'){
        const from=findStage(payload.from),to=findStage(payload.to)
        if(!from||!to||from.id===to.id)continue
        const known=edges as {source?:string;target?:string}[]
        const reaches=(start:string,end:string,visited=new Set<string>()):boolean=>{if(start===end)return true;if(visited.has(start))return false;visited.add(start);return known.some(edge=>edge.source===start&&edge.target&&reaches(edge.target,end,visited))}
        if(known.some(edge=>edge.source===from.id&&edge.target===to.id)||reaches(to.id,from.id))continue
        updateCanvas(branches,[...edges,{id:newId('edge'),source:from.id,target:to.id,type:'smoothstep'}]);push('update','Связал этапы «'+from.name+'» и «'+to.name+'»',true);continue
      }
      if(action.kind==='moveMilestone'&&stage&&prev&&branch&&branch.id!==prev.id){
        const next=branches.map(item=>item.id===prev.id?{...item,milestones:item.milestones.filter(row=>row.id!==stage.id)}:item.id===branch.id?{...item,taskIds:[...new Set([...item.taskIds,...stage.taskIds])],milestones:[...item.milestones,stage]}:item)
        updateCanvas(next,edges.map(edge=>{const e=edge as {source?:string;target?:string};return e.source===prev.id&&e.target===stage.id?{...e,source:branch.id}:edge}));push('update','Перенёс этап «'+stage.name+'» в ветку «'+branch.displayName+'»',true);continue
      }
      if(action.kind==='deleteMilestone'&&stage&&prev&&stage.id===id){
        updateCanvas(branches.map(item=>item.id===prev.id?{...item,directTaskIds:[...new Set([...(item.directTaskIds??[]),...stage.taskIds])],milestones:item.milestones.filter(row=>row.id!==stage.id)}:item),edges.filter(edge=>{const e=edge as {source?:string;target?:string};return e.source!==id&&e.target!==id}))
        push('remove','Удалил этап «'+stage.name+'», сохранив задачи',true);continue
      }
      push('warn','Не удалось однозначно определить этап или ветку.');continue
    }
    if (action.kind === 'createTask' || action.kind === 'createHabit') {
      const title = text(payload.title)
      if (!title || (!accountOnly && !personalBoard)) continue
      const type = action.kind === 'createHabit' ? 'HABIT' : asType(payload.type, 'TASK_DAY')
      const archived = payload.archived === true || !canAddTask(tasks, type)
      const task: Task = {
        id: newId('task'),
        title,
        type,
        tagIds: [],
        done: false,
        createdAt: now,
        targetDate: text(payload.dueDate) || undefined,
        targetTime: type === 'TASK_DAY' ? text(payload.dueTime) || undefined : undefined,
        archivedAt: archived ? now : undefined,
      }
      data = accountOnly ? {...data,tasks:{...(data.tasks??{}),tasks:[...tasks,task]}} : pushTask(data, task)
      push(
        archived ? 'archive' : 'add',
        archived ? `Добавил в архив «${title}»` : `Добавил ${type==='HABIT'?'привычку':'задачу'} «${title}»`,
        !accountOnly,
      )
      continue
    }
    if (action.kind === 'completeTask') {
      const task = findTask(editableTasks, payload)
      if (!task) continue
      const next = complete(data, task, now)
      if(next===data)continue
      data=next
      push('complete', `Отметил «${task.title}»`)
      continue
    }
    if (action.kind === 'updateTask') {
      const task = findTask(editableTasks, payload)
      const newTitle = text(payload.newTitle)
      const type = asTaskType(text(payload.type))
      const due = text(payload.dueDate)
      const dueTime = text(payload.dueTime)
      if (!task) continue
      if (!newTitle && !type && !due && !dueTime) continue
      const label = newTitle || task.title
      data = {
        ...data,
        tasks: {
          ...(data.tasks ?? {}),
          tasks: tasks.map((item) =>
            item.id === task.id
              ? {
                  ...item,
                  title: newTitle || item.title,
                  type: type ?? item.type,
                  targetDate: due || item.targetDate,
                  targetTime: (type??item.type)==='TASK_DAY'?dueTime||item.targetTime:undefined,
                  updatedAt: now,
                }
              : item,
          ),
        },
      }
      push('update', `Обновил «${label}»`)
      continue
    }
    if (action.kind === 'archiveTask') {
      const task = editableTasks.find(item => item.id === text(payload.id))
      const board = data.branches?.boards?.find(item => item.id === data.branches?.activeBoardId)
      const boardIds = new Set((board?.branches ?? []).flatMap(branch => [...(branch.taskIds ?? []), ...(branch.directTaskIds ?? []), ...(branch.milestones ?? []).flatMap(stage => stage.taskIds)]))
      if (!task || (!accountOnly && (!board || board.role === 'viewer' || board.role === 'copy' || !boardIds.has(task.id))) || task.done || task.archivedAt || !task.type.startsWith('TASK_')) continue
      data = { ...data, tasks: { ...(data.tasks ?? {}), tasks: tasks.map(item => item.id === task.id ? { ...item, archivedAt: now, updatedAt: now } : item) } }
      push('archive', `Перенёс в архив «${task.title}»`)
      continue
    }
    if (action.kind === 'createBoardPlan') {
      const slice = data.branches
      const board = slice?.boards?.find(item => item.id === slice.activeBoardId)
      if (accountOnly || !slice || !board || board.shared || (board.role && board.role !== 'owner')) { push('warn', 'Открой личную доску, доступную для редактирования.'); continue }
      const stages = (Array.isArray(payload.stages) ? payload.stages : []).filter((row): row is Record<string, unknown> => !!row && typeof row === 'object' && !!text((row as Record<string, unknown>).title)).slice(0, 12)
      if (!stages.length) { push('warn','План не создан: нет подходящих этапов.'); continue }
      const branchId = newId('branch')
      const colors = ['#4caf7f','#f59e0b','#ff4d4d','#d6d6d6']
      const horizon = text(payload.horizon).toUpperCase()
      const type = (['DAY','WEEK','MONTH','YEAR'].includes(horizon) ? 'TASK_'+horizon : 'TASK_WEEK') as TaskType
      const existing = board.branches ?? []
      const baseY = Math.max(100, ...existing.flatMap(branch => [branch.position?.y ?? 0, ...branch.milestones.map(stage => stage.position.y)])) + 240
      const created: Task[] = []
      const milestones = stages.map((stage, index) => {
        const titles = (Array.isArray(stage.tasks) ? stage.tasks : []).map(text).filter(Boolean).slice(0, 3)
        const ids = titles.map(title => {
          const task: Task = { id: newId('task'), title, type, tagIds: [], done: false, createdAt: now, updatedAt: now, archivedAt: index !== 0 || !canAddTask([...tasks, ...created], type) ? now : undefined }
          created.push(task)
          return task.id
        })
        return { id: newId('stage'), name: text(stage.title), description: text(stage.description) || undefined, status: (index === 0 ? 'active' : 'pending') as 'active' | 'pending', icon: 'target', markerColor: colors[index % colors.length], taskIds: ids, position: { x: 360 + index * 320, y: baseY + (index % 2) * 144 } }
      })
      const branch = { id: branchId, displayName: text(payload.name) || milestones[0].name, icon: 'target', markerColor: colors[existing.length % colors.length], taskIds: created.map(task => task.id), directTaskIds: [], milestones, order: existing.length, position: { x: 100, y: baseY } }
      const edges = [...(board.edges ?? []), ...milestones.map((stage, index) => {
        const parent = typeof stages[index].parent === 'number' && Number.isInteger(stages[index].parent) && Number(stages[index].parent) >= 0 && Number(stages[index].parent) < index ? Number(stages[index].parent) : -1
        return { id: newId('edge'), source: parent >= 0 ? milestones[parent].id : branchId, target: stage.id, type: 'smoothstep' }
      })]
      const nextBranches = [...existing, branch]
      data = { ...data, tasks: { ...(data.tasks ?? {}), tasks: [...tasks, ...created] }, branches: { ...slice, branches: nextBranches, edges, boards: (slice.boards ?? []).map(item => item.id === board.id ? { ...item, branches: nextBranches, edges, ...(item.tasks ? { tasks: [...item.tasks, ...created] } : {}) } : item) } }
      push('add', `Добавил в текущую доску «${board.name}» ${russianCount(milestones.length,['этап','этапа','этапов'])} и ${russianCount(created.length,['задачу','задачи','задач'])}`, true)
      continue
    }
    if (action.kind === 'deleteTask') {
      const id = text(payload.id)
      const task = editableTasks.find((item) => item.id === id)
      if (!task) continue
      data = {
        ...data,
        tasks: {
          ...(data.tasks ?? {}),
          tasks: tasks.filter((item) => item.id !== id),
          deletedTasks: [...(data.tasks?.deletedTasks ?? []), { ...task, archivedAt: now }],
        },
      }
      push('remove', `Удалил «${task.title}»`)
      continue
    }
    if (action.kind === 'deleteTasks') {
      const except = new Set(
        Array.isArray(payload.exceptTypes)
          ? payload.exceptTypes.filter((item): item is string => typeof item === 'string')
          : ['HABIT'],
      )
      const includeArchived = payload.includeArchived === true
      const approved = new Set(Array.isArray(payload.ids) ? payload.ids.filter((id): id is string => typeof id === 'string') : [])
      if (!approved.size) continue
      const removed = editableTasks.filter(
        (task) => approved.has(task.id) && !task.done && !except.has(task.type) && (includeArchived || !task.archivedAt),
      )
      if (!removed.length) continue
      const ids = new Set(removed.map((task) => task.id))
      data = {
        ...data,
        tasks: {
          ...(data.tasks ?? {}),
          tasks: tasks.filter((task) => !ids.has(task.id)),
          deletedTasks: [...(data.tasks?.deletedTasks ?? []), ...removed],
        },
      }
      push('remove', `Удалил задач: ${removed.length}`)
      continue
    }
    if(accountOnly && ['unarchiveTask','restoreTask','reopenTask','resetAnalytics'].includes(action.kind)){
      const id=text(payload.id)
      if(action.kind==='restoreTask'){
        const deleted=data.tasks?.deletedTasks??[]
        const task=deleted.find(item=>item.id===id&&!item.sharedBoardIds?.length)
        if(!task||tasks.some(item=>item.id===id))continue
        data={...data,tasks:{...(data.tasks??{}),deletedTasks:deleted.filter(item=>item.id!==id),tasks:[...tasks,{...task,archivedAt:canAddTask(tasks,task.type)?undefined:now,updatedAt:now}]}}
        push('add','Восстановил «'+task.title+'»');continue
      }
      if(action.kind==='resetAnalytics'){
        const personal=new Set(tasks.filter(item=>!item.sharedBoardIds?.length).map(item=>item.id))
        const nextTasks=tasks.map(task=>personal.has(task.id)&&(task.done||task.lastCompletedAt)?{...task,done:false,completedAt:undefined,lastCompletedAt:undefined,updatedAt:now}:task)
        const log=(data.tasks?.completionLog??[]).filter(entry=>!personal.has(entry.taskId))
        data={...data,tasks:{...(data.tasks??{}),tasks:nextTasks,completionLog:log,completedTasksHistory:[]},user:{...(data.user??{}),leaguePoints:0,completedTasksCount:log.filter(entry=>entry.type!=='PURCHASE').length}}
        push('update','Сбросил личную историю выполнений');continue
      }
      const task=editableTasks.find(item=>item.id===id&&item.type.startsWith('TASK_'))
      if(!task||!canAddTask(tasks,task.type))continue
      if(action.kind==='unarchiveTask'&&!task.archivedAt||action.kind==='reopenTask'&&!task.done)continue
      data={...data,tasks:{...(data.tasks??{}),tasks:tasks.map(item=>item.id===id?{...item,archivedAt:undefined,done:false,completedAt:undefined,updatedAt:now}:item)}}
      push('update','Вернул «'+task.title+'» в активные задачи');continue
    }
    if (action.kind === 'createReward') {
      const title = text(payload.title)
      if (!title || !personalBoard || accountOnly) continue
      const reward: Reward = {
        id: newId('reward'),
        title,
        description: text(payload.description) || undefined,
        purchased: false,
        completed: false,
      }
      data = {
        ...data,
        rewards: {
          ...(data.rewards ?? {}),
          rewards: [...(data.rewards?.rewards ?? []), reward],
        },
      }
      push('add', `Добавил награду «${title}»`)
      continue
    }
    if (action.kind === 'updateBoard') {
      const id = text(payload.id)
      const name = text(payload.name)
      const board = personalBoard?.id===id&&!accountOnly?personalBoard:undefined
      if (!board || !name || board.role === 'viewer' || board.role === 'copy') continue
      const previous = board.name
      if (previous === name) continue
      data = {
        ...data,
        branches: {
          ...(data.branches ?? {}),
          boards: (data.branches?.boards ?? []).map((item: Board) =>
            item.id === id ? { ...item, name } : item,
          ),
        },
      }
      push('update', `Переименовал доску «${previous}» в «${name}»`)
    }
  }

  if (deferred) {
    push('warn', 'Шаги со схемой доски остаются на сайте: граф этапов живёт там.')
  }
  return { next: data, notes }
}

// Снапшот для /api/ai/act — выровнен с веб-функцией buildSnapshot (useTimi.ts):
// только незавершённые задачи, boards до 8, stages активной доски до 40.
export function workspaceSnapshot(data: Workspace | null, accountOnly = false) {
  const tasks = data?.tasks?.tasks ?? []
  const boards = data?.branches?.boards ?? []
  const active = boards.find((board) => board.id === data?.branches?.activeBoardId)
  const now = new Date()
  const today = dateKey(now)
  const pad = (value: number) => String(value).padStart(2, '0')
  const nowLocal = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`
  let timezone: string | null = null
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || null
  } catch {
    timezone = null
  }
  const staged = (active?.branches ?? []).flatMap(branch => branch.milestones ?? [])
  const stageLinks = new Map<string, string[]>()
  const onBoard = new Set((active?.branches ?? []).flatMap(branch => [...(branch.taskIds ?? []), ...(branch.directTaskIds ?? [])]))
  for (const stage of staged) for (const id of stage.taskIds ?? []) {
    stageLinks.set(id, [...(stageLinks.get(id) ?? []), stage.id])
    onBoard.add(id)
  }
  for (const task of active?.tasks ?? []) onBoard.add(task.id)
  const open = tasks.filter((task) => !task.sharedBoardIds?.length && !task.done && !task.archivedAt && task.type !== 'PURCHASE' && (task.type === 'HABIT' || onBoard.has(task.id)))
  const boardFirst = [...open].sort((a, b) => Number(onBoard.has(b.id)) - Number(onBoard.has(a.id)))
  const stages = new Set(staged.map(stage => stage.id))
  const dependencies = (active?.edges ?? []).flatMap(edge => {
    if (!edge || typeof edge !== 'object') return []
    const { source, target } = edge as { source?: string; target?: string }
    return source && target && stages.has(source) && stages.has(target) ? [[source, target]] : []
  })
  const events = (data?.calendarEvents?.events ?? []).filter(event => event.dateKey >= today)
    .map(event => ({ date: event.dateKey, time: event.time }))
    .sort((a, b) => a.date.localeCompare(b.date))
  const occupied = new Map<string, number>()
  for (const { date, time } of [...events, ...boardFirst.map(task => ({ date: task.targetDate, time: task.targetTime }))]) {
    if (!date || date < today || !time) continue
    const slot = date + 'T' + time
    occupied.set(slot, (occupied.get(slot) ?? 0) + 1)
  }
  const log = data?.tasks?.completionLog ?? []
  return {
    activeBoard: active ? { id: active.id, name: active.name } : null,
    activeBoardOnly: !accountOnly,
    accountOnly,
    readOnly: !accountOnly && (!!active?.shared || (!!active?.role && active.role !== 'owner')),
    activeBoardBranches: (active?.branches ?? []).map((branch) => ({
      id: branch.id,
      name: branch.displayName.slice(0,100),
    })).slice(0,40),
    nowLocal,
    timezone,
    boards: (active ? [active] : []).map((board) => ({
      id: board.id,
      name: board.name,
      shared: !!board.shared, role: board.role ?? 'owner',
      branches: (board.branches ?? []).length,
      stages:
        board.id === active?.id
          ? (board.branches ?? [])
              .flatMap((branch) =>
                (branch.milestones ?? []).map((milestone) => ({
                  id: milestone.id,
                  title: milestone.name,
                  branch: branch.displayName,
                  status: milestone.achieved ? 'completed' : milestone.status,
                  tasks: (milestone.taskIds ?? []).length,
                })),
              )
              .slice(0, 40)
          : [],
    })),
    planning: {
      openTasks: boardFirst.length,
      overdueTasks: boardFirst.filter(task => task.targetDate && task.targetDate < today).length,
      activeStages: staged.filter(stage => stage.status === 'active' && !stage.achieved).map(stage => stage.id).slice(0, 20),
      dependencies: dependencies.slice(0, 40), events: events.slice(0, 30),
      conflicts: [...occupied].filter(([, count]) => count > 1).map(([time]) => time).sort().slice(0, 10),
      partial: accountOnly ? tasks.filter(task=>!task.sharedBoardIds?.length&&task.type.startsWith('TASK_')).length>40 || tasks.filter(task=>!task.sharedBoardIds?.length&&task.type==='HABIT').length>20 : events.length > 30 || boardFirst.length > 40 || staged.length > 40 || dependencies.length > 40,
    },
    tasks: (accountOnly ? tasks.filter(task=>!task.sharedBoardIds?.length&&task.type.startsWith('TASK_')) : boardFirst.filter(task => task.type !== 'HABIT')).slice(0, 40).map((task) => ({
      id: task.id,
      title: task.title.slice(0,160),
      type: task.type, done: task.done, archived:!!task.archivedAt,
      due: task.targetDate || undefined,
      time: task.targetTime || undefined,
      onBoard: onBoard.has(task.id),
      stageIds: stageLinks.get(task.id)?.slice(0, 4),
    })),
    habits: (accountOnly?tasks.filter(task=>!task.sharedBoardIds?.length):open)
      .filter((task) => task.type === 'HABIT')
      .slice(0, 20)
      .map((task) => ({ id: task.id, title: task.title.slice(0,120) })),
    ...(accountOnly ? {deletedTasks:(data?.tasks?.deletedTasks??[]).filter(task=>!task.sharedBoardIds?.length).slice(0,20).map(task=>({id:task.id,title:task.title.slice(0,160),type:task.type}))}:{}),
    stats: {
      doneToday: log.filter((entry) => dateKey(entry.at) === today).length,
    },
  }
}
