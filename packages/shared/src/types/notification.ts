export interface NotificationPreferences {
  commentsEnabled: boolean;
  likesEnabled?: boolean;
  followsEnabled?: boolean;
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
  read?: boolean;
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
