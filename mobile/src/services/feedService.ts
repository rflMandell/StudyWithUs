import { API_ENDPOINTS } from '@studywithus/shared/api';
import type { Community, FeedResponse, PagedResponse } from '@studywithus/shared/types';

import { api } from './api';

export type FeedScope = 'for-you' | string;

export async function getFeedPage(
  scope: FeedScope,
  cursor: string | null = null,
  limit = 10
): Promise<FeedResponse> {
  const endpoint =
    scope === 'for-you' ? API_ENDPOINTS.FEED.HOME : API_ENDPOINTS.FEED.COMMUNITY(scope);

  const params: Record<string, string | number> = { limit };
  if (cursor) {
    params.cursor = cursor;
  }

  const response = await api.get<FeedResponse>(endpoint, { params });
  return response.data;
}

export async function getMyCommunities(
  page = 0,
  size = 50
): Promise<PagedResponse<Community>> {
  const response = await api.get<PagedResponse<Community>>(API_ENDPOINTS.COMMUNITIES.ME, {
    params: { page, size },
  });
  return response.data;
}
