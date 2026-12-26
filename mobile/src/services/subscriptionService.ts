import { API_ENDPOINTS } from '@studywithus/shared/api';
import type { SubscriptionInfo } from '@studywithus/shared/types';

import { api } from './api';

export async function getMySubscription(): Promise<SubscriptionInfo> {
  const response = await api.get<SubscriptionInfo>(API_ENDPOINTS.SUBSCRIPTIONS.ME);
  return response.data;
}

export async function syncMySubscription(): Promise<SubscriptionInfo> {
  const response = await api.post<SubscriptionInfo>(API_ENDPOINTS.SUBSCRIPTIONS.SYNC);
  return response.data;
}
