import { API_ENDPOINTS } from '@studywithus/shared/api';
import type { FeedItem, UpdateUserData, User } from '@studywithus/shared/types';

import { api } from '@/services/api';
import { uploadMediaAsset } from '@/services/mediaService';

export async function updateUserProfile(data: UpdateUserData): Promise<User> {
  const { data: updated } = await api.patch<User>(API_ENDPOINTS.USERS.ME, data);
  return updated;
}

export async function uploadUserAvatar(localUri: string): Promise<User> {
  const asset = await uploadMediaAsset(localUri, 'AVATAR');
  const { data: updated } = await api.post<User>(
    API_ENDPOINTS.USERS.AVATAR_UPLOAD,
    { mediaId: asset.id },
  );
  return updated;
}

export async function uploadUserBanner(localUri: string): Promise<User> {
  const asset = await uploadMediaAsset(localUri, 'USER_BANNER');
  const { data: updated } = await api.post<User>(
    API_ENDPOINTS.USERS.BANNER_UPLOAD,
    { mediaId: asset.id },
  );
  return updated;
}

export async function getUserCheckins(
  userId: string,
  limit = 20,
): Promise<FeedItem[]> {
  const { data } = await api.get<FeedItem[]>(
    API_ENDPOINTS.USERS.CHECKINS(userId),
    { params: { limit } },
  );
  return Array.isArray(data) ? data : [];
}

export async function updateAccountPrivacy(isPrivate: boolean): Promise<User> {
  const { data: updated } = await api.patch<User>(API_ENDPOINTS.USERS.PRIVACY, {
    isPrivate,
  });
  return updated;
}

export async function changeAccountPassword(payload: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<void> {
  await api.put(API_ENDPOINTS.USERS.PASSWORD, payload);
}

export async function deactivateAccount(): Promise<void> {
  await api.post(API_ENDPOINTS.USERS.DEACTIVATE);
}

export async function deleteAccountPermanently(): Promise<void> {
  await api.delete(API_ENDPOINTS.USERS.DELETE);
}
