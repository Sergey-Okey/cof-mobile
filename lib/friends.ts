// API-клиент друзей. Поля сверены с carbon-core server/utils/friendStorage.ts.
import { apiRequest } from './api';

export type PublicUser = {
  id: string;
  code: string;
  name: string;
  avatar: string;
};

export type FriendshipItem = {
  id: string;
  status: 'pending' | 'accepted' | 'blocked';
  direction: 'outgoing' | 'incoming' | 'mutual';
  user: PublicUser;
  createdAt: string;
  updatedAt: string;
};

export type FriendsResponse = {
  friends: FriendshipItem[];
  pending: FriendshipItem[];
};

export async function getFriends(): Promise<FriendsResponse> {
  return apiRequest<FriendsResponse>('/api/friends');
}

export async function searchUsers(q: string): Promise<PublicUser[]> {
  const data = await apiRequest<{ users: PublicUser[] }>(
    `/api/friends/search?q=${encodeURIComponent(q)}`,
  );
  return data.users || [];
}

export async function requestFriend(userId: string): Promise<FriendshipItem | null> {
  const data = await apiRequest<{ friendship: FriendshipItem | null }>('/api/friends/request', {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });
  return data.friendship ?? null;
}

export async function removeFriend(friendshipId: string): Promise<void> {
  await apiRequest(`/api/friends/${encodeURIComponent(friendshipId)}`, { method: 'DELETE' });
}

export async function acceptFriend(friendshipId: string): Promise<void> {
  await apiRequest(`/api/friends/${encodeURIComponent(friendshipId)}/accept`, { method: 'POST' });
}

// «1234 5678» — пары по 4 цифры, для кодов 6-12 знаков.
export function formatUserCode(code: string): string {
  const digits = String(code || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
}

export function userInitial(name: string): string {
  const trimmed = String(name || '').trim();
  return trimmed ? trimmed[0].toUpperCase() : '?';
}
