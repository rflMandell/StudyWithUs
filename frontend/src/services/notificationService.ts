import { api } from './api';

export interface NotificationPreferences {
  commentsEnabled: boolean;
  rankingEnabled: boolean;
  challengeEnabled: boolean;
  invitationEnabled: boolean;
  reminderEnabled: boolean;
  streakEnabled: boolean;
  updatedAt?: string;
}

export interface InAppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  referenceType: string | null;
  referenceId: string | null;
  checkinId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface PagedNotificationsResponse {
  content: InAppNotification[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
}

export interface UnreadCountResponse {
  unreadCount: number;
}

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
