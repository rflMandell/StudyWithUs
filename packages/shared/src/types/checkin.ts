export interface Checkin {
  id: string;
  userId: string;
  communityId?: string | null;
  caption?: string;
  mediaKeys?: string[];
  mediaUrls?: string[];
  commentsCount?: number;
  likesCount?: number;
  likedByCurrentUser?: boolean;
  countsAsCheckin?: boolean;
  createdAt: string;
  updatedAt: string;
  authorName?: string | null;
  authorUsername?: string | null;
  authorAvatarUrl?: string | null;
  authorLevel?: number | null;
  authorTitle?: string | null;
  authorAvatarBorder?: string | null;
  communityName?: string | null;
  communityDescription?: string | null;
  communityImageUrl?: string | null;
  communityVisibility?: 'PUBLIC' | 'PRIVATE' | null;
  communityMembersCount?: number | null;
}

export interface CreateCheckinData {
  communityId?: string | null;
  caption?: string;
  mediaKeys?: string[];
  countsAsCheckin?: boolean;
  subject?: string | null;
  durationMinutes?: number | null;
  tags?: string[];
}
