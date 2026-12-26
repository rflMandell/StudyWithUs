import { API_ENDPOINTS } from '@studywithus/shared/api';
import type {
  FollowActionResponse,
  FollowRequestItem,
  FollowStatusResponse,
  UserSearchItem,
} from '@studywithus/shared/types';

import { api } from '@/services/api';

type RawFollowRequestItem = Partial<FollowRequestItem> & {
  id: string;
  requesterId?: string;
  createdAt?: string;
};

function normalizeFollowRequest(item: RawFollowRequestItem): FollowRequestItem {
  const username = item.requesterUsername || item.username || '';
  const name = item.requesterName || item.name || username || 'Estudante';
  const avatarUrl = item.requesterAvatarUrl ?? item.avatarUrl ?? null;

  return {
    id: item.id,
    requesterId: item.requesterId ?? item.id,
    requesterUsername: username,
    requesterName: name,
    requesterAvatarUrl: avatarUrl,
    username,
    name,
    avatarUrl,
    createdAt: item.createdAt ?? '',
  };
}

export async function followUser(
  targetUserId: string,
): Promise<FollowActionResponse> {
  const { data } = await api.post<FollowActionResponse>(
    API_ENDPOINTS.FOLLOWS.BY_USER(targetUserId),
  );
  return data;
}

export async function unfollowUser(
  targetUserId: string,
): Promise<FollowActionResponse> {
  const { data } = await api.delete<FollowActionResponse>(
    API_ENDPOINTS.FOLLOWS.BY_USER(targetUserId),
  );
  return data;
}

export async function getFollowStatus(
  targetUserId: string,
): Promise<FollowStatusResponse> {
  const { data } = await api.get<FollowStatusResponse>(
    API_ENDPOINTS.FOLLOWS.STATUS(targetUserId),
  );
  return data;
}

export async function getPendingFollowRequests(): Promise<FollowRequestItem[]> {
  const { data } = await api.get<RawFollowRequestItem[]>(
    API_ENDPOINTS.FOLLOWS.PENDING_REQUESTS,
  );
  return Array.isArray(data) ? data.map(normalizeFollowRequest) : [];
}

export async function acceptFollowRequest(requestId: string): Promise<void> {
  await api.post(API_ENDPOINTS.FOLLOWS.ACCEPT_REQUEST(requestId));
}

export async function rejectFollowRequest(requestId: string): Promise<void> {
  await api.post(API_ENDPOINTS.FOLLOWS.REJECT_REQUEST(requestId));
}

export async function searchUsers(
  query: string,
  limit = 10,
): Promise<UserSearchItem[]> {
  const { data } = await api.get<UserSearchItem[]>(API_ENDPOINTS.USERS.SEARCH, {
    params: { q: query, limit },
  });
  return Array.isArray(data) ? data : [];
}
