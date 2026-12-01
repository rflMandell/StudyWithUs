import { api } from './api';
import { User, UpdateUserData, UserBadge, UserSearchItem } from '../types/auth';
import { FeedItem } from '../types/feed';

export const userService = {
  getProfile: async (userId?: string): Promise<User> => {
    const endpoint = userId ? `/users/${userId}` : '/users/me';
    const response = await api.get<User>(endpoint);
    return response.data;
  },

  updateProfile: async (data: UpdateUserData): Promise<User> => {
    const response = await api.patch<User>('/users/me', data);
    return response.data;
  },

  uploadAvatar: async (mediaId: string): Promise<User> => {
    const response = await api.post<User>('/users/me/avatar/upload', { mediaId });
    return response.data;
  },

  uploadBanner: async (mediaId: string): Promise<User> => {
    const response = await api.post<User>('/users/me/banner/upload', { mediaId });
    return response.data;
  },

  getUserStreak: async (): Promise<{ currentStreak: number; longestStreak: number; lastActivityDate?: string }> => {
    const response = await api.get<{ currentStreak: number; longestStreak: number; lastActivityDate?: string }>('/users/me/streak');
    return response.data;
  },

  getUserBadges: async (userId: string): Promise<UserBadge[]> => {
    const response = await api.get<UserBadge[]>(`/users/${userId}/badges`);
    return response.data;
  },

  changePassword: async (data: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<void> => {
    await api.put('/users/me/password', data);
  },

  updatePrivacy: async (isPrivate: boolean): Promise<User> => {
    const response = await api.patch<User>('/users/me/privacy', { isPrivate });
    return response.data;
  },

  deactivateAccount: async (): Promise<void> => {
    await api.post('/users/me/deactivate');
  },

  deleteAccount: async (): Promise<void> => {
    await api.delete('/users/me');
  },

  searchUsers: async (query: string, limit = 10): Promise<UserSearchItem[]> => {
    const response = await api.get<UserSearchItem[]>('/users/search', {
      params: { q: query, limit },
    });
    return response.data;
  },

  getUserCheckins: async (userId: string, limit = 20): Promise<FeedItem[]> => {
    const response = await api.get<FeedItem[]>(`/users/${userId}/checkins`, {
      params: { limit },
    });
    return response.data;
  },
};
