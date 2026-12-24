import { api } from './api';
import type {
  NotificationPreferences,
  InAppNotification,
  PagedNotificationsResponse,
  UnreadCountResponse,
} from '@studywithus/shared/types/notification';

export type {
  NotificationPreferences,
  InAppNotification,
  PagedNotificationsResponse,
  UnreadCountResponse,
};

export const notificationService = {
  getPreferences: async (): Promise<NotificationPreferences> => {
    const response = await api.get<NotificationPreferences>('/notifications/preferences');
    return response.data;
  },

  updatePreferences: async (
    prefs: Omit<NotificationPreferences, 'updatedAt'>
  ): Promise<NotificationPreferences> => {
    const response = await api.put<NotificationPreferences>('/notifications/preferences', prefs);
    return response.data;
  },

  listNotifications: async (
    page = 0,
    size = 20,
    unreadOnly = false
  ): Promise<PagedNotificationsResponse> => {
    const response = await api.get<PagedNotificationsResponse>('/notifications', {
      params: { page, size, unreadOnly },
    });
    return response.data;
  },

  getUnreadCount: async (): Promise<UnreadCountResponse> => {
    const response = await api.get<UnreadCountResponse>('/notifications/unread-count');
    return response.data;
  },

  markAsRead: async (id: string): Promise<InAppNotification> => {
    const response = await api.patch<InAppNotification>(`/notifications/${id}/read`);
    return response.data;
  },

  markAllAsRead: async (): Promise<void> => {
    await api.post('/notifications/read-all');
  },
};
