export type CommunityVisibility = 'PUBLIC' | 'PRIVATE';
export type CommunityRole = 'OWNER' | 'ADMIN' | 'MODERATOR' | 'MEMBER';
export type MemberStatus = 'ACTIVE' | 'LEFT' | 'BANNED';
export type JoinRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export type CommunityVisibilityFilter = 'ALL' | 'PUBLIC' | 'PRIVATE';
export type CommunityMembershipFilter = 'ALL' | 'JOINED' | 'NOT_JOINED';
export type CommunitySortOption = 'RECENT' | 'MOST_MEMBERS' | 'NAME_ASC';
export type CommunityRankingFilter = 'ALL' | 'WEEKLY' | 'MONTHLY' | 'ALL_TIME';

export interface CommunitySearchParams {
  search?: string;
  visibility?: CommunityVisibilityFilter;
  rankingType?: CommunityRankingFilter;
  membership?: CommunityMembershipFilter;
  sort?: CommunitySortOption;
  page?: number;
  size?: number;
}

export interface Community {
  id: string;
  name: string;
  description?: string;
  imageUrl?: string | null;
  bannerUrl?: string | null;
  visibility: CommunityVisibility;
  ownerId: string;
  rankingType: string;
  timezone: string;
  membersCount: number;
  currentUserRole?: CommunityRole | null;
  createdAt: string;
}

export interface CommunityMember {
  communityId: string;
  userId: string;
  username: string;
  name: string;
  avatarUrl?: string;
  role: CommunityRole;
  status: MemberStatus;
  joinedAt: string;
}

export interface CommunityJoinRequest {
  id: string;
  communityId: string;
  userId: string;
  status: JoinRequestStatus;
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export interface CreateCommunityData {
  name: string;
  description?: string;
  imageUrl?: string;
  visibility: CommunityVisibility;
  timezone?: string;
}

export interface UpdateCommunityData {
  name?: string;
  description?: string;
  visibility?: CommunityVisibility;
  timezone?: string;
  rankingType?: string;
  removeImage?: boolean;
  removeBanner?: boolean;
}

export interface PagedResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
}
