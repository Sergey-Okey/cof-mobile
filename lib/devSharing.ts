// Isolated in-memory fixtures for the Dev screen; never share real account IDs,
// real invitation codes, server tokens or network transport with this model.
export type DevPerson = { id: string; name: string; code: string }
export type DevRelation = 'friend' | 'incoming' | 'outgoing'
export type DevRole = 'editor' | 'viewer' | 'copy'
export type DevSharingState = {
  relations: Partial<Record<string, DevRelation>>
  memberships: Record<string, Record<string, DevRole>>
  joined: string[]
  pending: string[]
}
export const DEV_PEOPLE: readonly DevPerson[] = [
  { id: 'dev-person-01', name: 'Участник 01', code: 'DEV-01' },
  { id: 'dev-person-02', name: 'Участник 02', code: 'DEV-02' },
  { id: 'dev-person-03', name: 'Участник 03', code: 'DEV-03' },
  { id: 'dev-person-04', name: 'Участник 04', code: 'DEV-04' },
]
export const DEV_BOARD_EXAMPLES = [
  { id: 'dev-shared-read', title: 'Командная доска', owner: 'Участник 01', tasks: ['Проверить структуру', 'Обсудить план'] },
  { id: 'dev-shared-invite', title: 'План встречи', owner: 'Участник 02', tasks: ['Подготовить вопросы', 'Выбрать время'] },
] as const
export const DEV_JOIN_CODE = 'DEV-BOARD'
export function createDevSharingState(): DevSharingState {
  return {
    relations: { 'dev-person-01': 'friend', 'dev-person-02': 'incoming', 'dev-person-03': 'outgoing' },
    memberships: {},
    joined: ['dev-shared-read'],
    pending: ['dev-shared-invite'],
  }
}
export function updateDevRelation(state: DevSharingState, personId: string, operation: 'request' | 'accept' | 'remove'): DevSharingState {
  if (!DEV_PEOPLE.some(item => item.id === personId)) return state
  const old = state.relations[personId]
  if ((operation === 'request' && old) || (operation === 'accept' && old !== 'incoming') || (operation === 'remove' && !old)) return state
  const relations = { ...state.relations }
  if (operation === 'remove') delete relations[personId]
  else relations[personId] = operation === 'request' ? 'outgoing' : 'friend'
  return { ...state, relations }
}
export function updateDevMembership(state: DevSharingState, ownBoardIds: readonly string[], boardId: string, personId: string, role: DevRole | null): DevSharingState {
  if (!ownBoardIds.includes(boardId) || !DEV_PEOPLE.some(item => item.id === personId)) return state
  if (role !== null && (state.relations[personId] !== 'friend' || !['viewer', 'editor', 'copy'].includes(role))) return state
  const board = { ...(state.memberships[boardId] ?? {}) }
  if (role === null) delete board[personId]
  else board[personId] = role
  return { ...state, memberships: { ...state.memberships, [boardId]: board } }
}
export function updateDevBoardAccess(state: DevSharingState, boardId: string, operation: 'join' | 'accept' | 'decline' | 'leave'): DevSharingState {
  if (!DEV_BOARD_EXAMPLES.some(item => item.id === boardId)) return state
  if ((operation === 'accept' || operation === 'decline') && !state.pending.includes(boardId)) return state
  if (operation === 'leave') return { ...state, joined: state.joined.filter(id => id !== boardId) }
  const pending = state.pending.filter(id => id !== boardId)
  const joined = operation === 'decline' || state.joined.includes(boardId) ? state.joined : [...state.joined, boardId]
  return { ...state, pending, joined }
}
export function searchDevPeople(query: string): DevPerson[] {
  const value = query.trim().toLocaleLowerCase('ru')
  if (value.length < 2) return []
  return DEV_PEOPLE.filter(person => [person.name, person.code].some(field => field.toLocaleLowerCase('ru').includes(value)))
}
