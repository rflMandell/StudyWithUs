import { API_ENDPOINTS } from '@studywithus/shared/api';
import type { Checkin, Community, User, UserSearchItem } from '@studywithus/shared/types';
import { api } from '@/services/api';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class ResourceNotFoundError extends Error {
  readonly status = 404;
  readonly code: string;

  constructor(code = 'USER_NOT_FOUND', message = 'Usuário não encontrado.') {
    super(message);
    this.name = 'ResourceNotFoundError';
    this.code = code;
  }
}

export async function getPostById(postId: string): Promise<Checkin> {
  const { data } = await api.get<Checkin>(
    API_ENDPOINTS.CHECKINS.BY_ID(encodeURIComponent(postId)),
  );
  return data;
}

export async function getUserByUsernameOrId(
  usernameOrId: string,
  currentUser?: User | null,
): Promise<User> {
  const normalized = usernameOrId.trim();
  if (!normalized) {
    throw new ResourceNotFoundError('USER_NOT_FOUND', 'Usuário não encontrado.');
  }

  const lowered = normalized.toLowerCase();
  if (
    lowered === 'me' ||
    (currentUser != null &&
      (normalized === currentUser.id ||
        lowered === currentUser.username.toLowerCase()))
  ) {
    const { data } = await api.get<User>(API_ENDPOINTS.USERS.ME);
    return data;
  }

  if (UUID_PATTERN.test(normalized)) {
    const { data } = await api.get<User>(API_ENDPOINTS.USERS.BY_ID(normalized));
    return data;
  }

  const { data: results } = await api.get<UserSearchItem[]>(
    API_ENDPOINTS.USERS.SEARCH,
    { params: { q: normalized, limit: 10 } },
  );

  const match = results.find((item) => item.username.toLowerCase() === lowered);
  if (!match) {
    throw new ResourceNotFoundError('USER_NOT_FOUND', 'Usuário não encontrado.');
  }

  const { data: user } = await api.get<User>(API_ENDPOINTS.USERS.BY_ID(match.id));
  return user;
}

export async function getCommunityById(communityId: string): Promise<Community> {
  const { data } = await api.get<Community>(
    API_ENDPOINTS.COMMUNITIES.BY_ID(encodeURIComponent(communityId)),
  );
  return data;
}

export async function joinCommunity(communityId: string): Promise<void> {
  await api.post(API_ENDPOINTS.COMMUNITIES.MEMBERS(encodeURIComponent(communityId)));
}
