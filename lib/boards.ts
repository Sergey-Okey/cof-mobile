// API-клиент shared-досок. Поля сверены с carbon-core server/utils/boardStorage.ts
// и server/utils/collabStorage.ts.
import { ApiError, apiRequest } from './api';
import { NATIVE_SUBSCRIPTIONS_VISIBLE } from './subscription';

// Presentation only: never convert a server denial into a successful operation.
export function nativeBoardAccessDenied(error: unknown): boolean {
  return !NATIVE_SUBSCRIPTIONS_VISIBLE && error instanceof ApiError && error.status === 402;
}

export type SharedBoardRole = 'owner' | 'editor' | 'viewer' | 'copy' | 'member';

// Строка из GET /api/boards (listSharedBoardsForUser) и GET /api/boards/invites.
export type SharedBoardSummary = {
  id: string;
  name: string;
  icon: string;
  markerColor: string;
  inviteCode?: string;
  updatedAt: string;
  revision: number;
  role: SharedBoardRole;
  ownerId: string;
  ownerName: string;
  inviteStatus?: 'pending' | 'accepted';
};

// Доска-документ из GET /api/boards/{id}, POST join и т.п. (toClientBoardDoc).
export type SharedBoardDoc = {
  id: string;
  name: string;
  icon: string;
  markerColor: string;
  branches: unknown[];
  edges: unknown[];
  tasks?: unknown[];
  updatedAt: string;
  revision: number;
  shared: true;
  inviteCode?: string;
  role: SharedBoardRole;
};

export type BoardMember = {
  userId: string;
  role: SharedBoardRole;
  name: string;
  avatar: string;
  joinedAt: string;
};

export async function getSharedBoards(): Promise<SharedBoardSummary[]> {
  const data = await apiRequest<{ boards: SharedBoardSummary[] }>('/api/boards');
  return data.boards || [];
}

// Сделать доску общей (веб: POST /api/boards, body { board } —
// server/api/boards/index.post.ts читает body?.board ?? body).
export async function shareBoard(
  board: Pick<SharedBoardDoc, 'id' | 'name' | 'icon' | 'markerColor' | 'branches' | 'edges' | 'tasks'> & {
    updatedAt?: string;
    revision?: number;
  },
): Promise<SharedBoardDoc> {
  const data = await apiRequest<{ board: SharedBoardDoc }>('/api/boards', {
    method: 'POST',
    body: JSON.stringify({ board }),
  });
  return data.board;
}

export async function getBoard(boardId: string): Promise<SharedBoardDoc> {
  const data = await apiRequest<{ board: SharedBoardDoc }>(
    `/api/boards/${encodeURIComponent(boardId)}`,
  );
  return data.board;
}

export async function joinBoard(code: string): Promise<SharedBoardDoc> {
  const data = await apiRequest<{ board: SharedBoardDoc }>('/api/boards/join', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
  return data.board;
}

// Пригласить друга на доску (только владелец, только друзья).
// Веб шлёт { userId } — server/api/boards/[id]/invite-friend.post.ts читает body?.userId.
export async function inviteFriendToBoard(boardId: string, userId: string): Promise<SharedBoardDoc> {
  const data = await apiRequest<{ board: SharedBoardDoc }>(
    `/api/boards/${encodeURIComponent(boardId)}/invite-friend`,
    { method: 'POST', body: JSON.stringify({ userId }) },
  );
  return data.board;
}

export async function getBoardMembers(
  boardId: string,
): Promise<{ board: SharedBoardDoc; members: BoardMember[] }> {
  return apiRequest<{ board: SharedBoardDoc; members: BoardMember[] }>(
    `/api/boards/${encodeURIComponent(boardId)}/members`,
  );
}

export async function updateMemberRole(
  boardId: string,
  userId: string,
  role: 'editor' | 'viewer' | 'copy',
): Promise<void> {
  await apiRequest(
    `/api/boards/${encodeURIComponent(boardId)}/members/${encodeURIComponent(userId)}`,
    { method: 'PATCH', body: JSON.stringify({ role }) },
  );
}

export async function removeMember(boardId: string, userId: string): Promise<void> {
  await apiRequest(
    `/api/boards/${encodeURIComponent(boardId)}/members/${encodeURIComponent(userId)}`,
    { method: 'DELETE' },
  );
}

export async function getInvites(): Promise<SharedBoardSummary[]> {
  const data = await apiRequest<{ invites: SharedBoardSummary[] }>('/api/boards/invites');
  return data.invites || [];
}

export async function acceptInvite(boardId: string): Promise<SharedBoardDoc> {
  const data = await apiRequest<{ board: SharedBoardDoc }>(
    `/api/boards/invites/${encodeURIComponent(boardId)}`,
    { method: 'POST' },
  );
  return data.board;
}

export async function deleteInvite(boardId: string): Promise<void> {
  await apiRequest(`/api/boards/invites/${encodeURIComponent(boardId)}`, { method: 'DELETE' });
}

// Владелец: удалить доску (закрыть доступ); участник: выйти из неё.
export async function deleteBoard(
  boardId: string,
): Promise<{ deleted: boolean; left?: boolean }> {
  return apiRequest<{ deleted: boolean; left?: boolean }>(
    `/api/boards/${encodeURIComponent(boardId)}`,
    { method: 'DELETE' },
  );
}
