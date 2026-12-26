export type RealtimeNotificationType =
  | 'NEW_CHECKIN'
  | 'RANKING_UPDATED'
  | 'STREAK_UPDATED'
  | 'POINTS_AWARDED'
  | 'MEMBER_JOINED'
  | 'NEW_COMMENT'
  | 'COMMENT_REPLY'
  | 'CHECKIN_LIKED'
  | 'COMMENT_LIKED'
  | 'BADGE_GRANTED'
  | 'CHALLENGE_COMPLETED'
  | 'JOIN_REQUEST_APPROVED'
  | 'LEVEL_UP'
  | 'NEW_FOLLOWER'
  | 'FOLLOW_REQUEST'
  | 'FOLLOW_REQUEST_ACCEPTED'
  | 'LEAGUE_PROMOTED'
  | 'LEAGUE_RELEGATED'
  | 'LEAGUE_STAYED'
  | 'STREAK_RISK';

export interface RealtimeNotification {
  id: string;
  type: RealtimeNotificationType;
  recipientUserId?: string | null;
  communityId?: string | null;
  title: string;
  message: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: Record<string, any>;
  timestamp: string;
}
