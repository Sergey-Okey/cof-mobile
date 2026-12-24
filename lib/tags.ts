// Общие теги: чистые операции над workspace (порт stores/tags.store.ts веба).
// Один тег живёт в tags.tags, задача держит ссылку tagIds и копию в tags —
// при переименовании копию синхронизируем, при удалении — вычищаем ссылки.
import { newId } from './product'
import type { Tag, Task, TaskTag, Workspace } from './types'

export const TAG_COLORS = ['#4caf7f', '#f59e0b', '#ff4d4d', '#c9b06a', '#d6d6d6']

export function normalizeTagName(name: string): string {
  return name.trim().replace(/\s+/g, ' ')
}

function tagIdentity(tag: Pick<Tag, 'name' | 'branchId'>): string {
  return `${tag.branchId || ''}:${normalizeTagName(tag.name).toLocaleLowerCase()}`
}

export function findTagByName(tags: Tag[], name: string, branchId = ''): Tag | null {
  const identity = tagIdentity({ name, branchId })
  return tags.find((tag) => tagIdentity(tag) === identity) ?? null
}

function syncEmbeddedTag(task: Task, tag: Tag): Task {
  if (!task.tags?.some((item) => item.id === tag.id)) return task
  return {
    ...task,
    tags: task.tags.map((item) =>
      item.id === tag.id
        ? { ...item, name: tag.name, branchId: tag.branchId, color: tag.color }
        : item,
    ),
  }
}

function replaceTagReference(task: Task, sourceId: string, target: Tag): Task {
  const hasLink = task.tagIds?.includes(sourceId)
  const embedded = task.tags ?? []
  if (!hasLink && !embedded.some((item) => item.id === sourceId)) return task

  const tagIds = hasLink
    ? task.tagIds
        .map((id) => (id === sourceId ? target.id : id))
        .filter((id, index, ids) => ids.indexOf(id) === index)
    : task.tagIds

  if (!embedded.some((item) => item.id === sourceId)) return { ...task, tagIds }

  const sourceOrder = embedded.find((tag) => tag.id === sourceId)?.order ?? embedded.length
  const tags: TaskTag[] = embedded
    .filter((tag) => tag.id !== sourceId && tag.id !== target.id)
    .concat({
      id: target.id,
      name: target.name,
      branchId: target.branchId,
      color: target.color,
      order: sourceOrder,
    })
    .sort((a, b) => a.order - b.order)

  return { ...task, tagIds, tags }
}

function mapTasks(draft: Workspace, map: (task: Task) => Task): Workspace {
  return {
    ...draft,
    tasks: { ...(draft.tasks ?? {}), tasks: (draft.tasks?.tasks ?? []).map(map) },
  }
}

export function addTag(
  draft: Workspace,
  input: { name: string; color?: string },
): { draft: Workspace; tag: Tag | null } {
  const name = normalizeTagName(input.name)
  if (!name) return { draft, tag: null }
  const tags = draft.tags?.tags ?? []
  const existing = findTagByName(tags, name)
  if (existing) return { draft, tag: existing }
  const tag: Tag = {
    id: newId('tag'),
    name,
    branchId: '',
    color: input.color || TAG_COLORS[tags.length % TAG_COLORS.length],
    order: tags.length,
  }
  return {
    draft: { ...draft, tags: { ...(draft.tags ?? {}), tags: [...tags, tag] } },
    tag,
  }
}

/** Переименование/перекраска; дубль по имени сливается в существующий тег, как в вебе. */
export function updateTag(
  draft: Workspace,
  id: string,
  updates: { name?: string; color?: string },
): Workspace {
  const tags = draft.tags?.tags ?? []
  const tag = tags.find((item) => item.id === id)
  if (!tag) return draft

  const name = updates.name === undefined ? tag.name : normalizeTagName(updates.name)
  if (!name) return draft

  const duplicate = findTagByName(tags, name)
  if (duplicate && duplicate.id !== id) {
    const replaced = mapTasks(draft, (task) => replaceTagReference(task, id, duplicate))
    return deleteTag(replaced, id)
  }

  const nextTag: Tag = {
    ...tag,
    name,
    color: updates.color ?? tag.color,
  }
  return mapTasks(
    {
      ...draft,
      tags: { ...(draft.tags ?? {}), tags: tags.map((item) => (item.id === id ? nextTag : item)) },
    },
    (task) => syncEmbeddedTag(task, nextTag),
  )
}

export function deleteTag(draft: Workspace, id: string): Workspace {
  const tags = draft.tags?.tags ?? []
  if (!tags.some((tag) => tag.id === id)) return draft
  const nextTags = tags
    .filter((tag) => tag.id !== id)
    .map((tag, order) => (tag.order === order ? tag : { ...tag, order }))
  return mapTasks(
    { ...draft, tags: { ...(draft.tags ?? {}), tags: nextTags } },
    (task) => ({
      ...task,
      tagIds: (task.tagIds ?? []).filter((tagId) => tagId !== id),
      tags: task.tags?.filter((tag) => tag.id !== id),
    }),
  )
}

export function tagUsage(tasks: Task[], id: string): number {
  return tasks.filter(
    (task) => task.tagIds?.includes(id) || task.tags?.some((tag) => tag.id === id),
  ).length
}
