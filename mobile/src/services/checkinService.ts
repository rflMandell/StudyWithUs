import { API_ENDPOINTS, API_HEADERS } from '@studywithus/shared/api';
import type {
  Checkin,
  CreateCheckinData,
  LikeToggleResponse,
} from '@studywithus/shared/types';
import { generateUUID } from '@studywithus/shared/utils';

import { api } from './api';

export async function createCheckin(
  data: CreateCheckinData,
  idempotencyKey?: string
): Promise<Checkin> {
  const response = await api.post<Checkin>(API_ENDPOINTS.CHECKINS.BASE, data, {
    headers: {
      [API_HEADERS.IDEMPOTENCY_KEY]: idempotencyKey ?? generateUUID(),
    },
  });
  return response.data;
}

export async function deleteCheckin(checkinId: string): Promise<void> {
  await api.delete(API_ENDPOINTS.CHECKINS.BY_ID(checkinId));
}

export async function toggleCheckinLike(checkinId: string): Promise<LikeToggleResponse> {
  const response = await api.post<LikeToggleResponse>(
    API_ENDPOINTS.CHECKINS.LIKE(checkinId)
  );
  return response.data;
}
