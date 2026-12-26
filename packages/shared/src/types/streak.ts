export interface UserStreak {
  userId: string;
  currentStreak: number;
  longestStreak: number;
  lastActivityDate?: string | null;
}

export interface CommunityStreak {
  communityId: string;
  userId: string;
  currentStreak: number;
  longestStreak: number;
  lastActivityDate?: string | null;
}
