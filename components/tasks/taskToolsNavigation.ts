export type TaskToolsRoot = 'filters' | 'boards'
export type TaskToolsPage = TaskToolsRoot | 'tags' | 'boards-from-filters'

/** A nested picker returns to the previous filter view, a direct picker closes. */
export function taskToolsBack(page: TaskToolsPage): 'filters' | null {
  return page === 'tags' || page === 'boards-from-filters' ? 'filters' : null
}
