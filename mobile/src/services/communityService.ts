import { API_ENDPOINTS } from '@studywithus/shared/api';
import type {
  AuditLog,
  Challenge,
  ChallengeParticipant,
  Community,
  CommunityJoinRequest,
  CommunityMember,
  CommunityRole,
  CommunitySearchParams,
  CommunityStreak,
  CreateChallengeData,
  CreateCommunityData,
  CreateReportData,
  DismissReportData,
  FeedResponse,
  JoinRequestStatus,
  PagedResponse,
  RankingEntry,
  Report,
  ReportStatus,
  ReportTargetType,
  ResolveReportData,
  UpdateCommunityData,
  UserRankingPosition,
} from '@studywithus/shared/types';

import { api } from '@/services/api';
import { uploadMediaAsset } from '@/services/mediaService';

// ---------------------------------------------------------------------------
// Permission helpers (Role matrix: OWNER > ADMIN > MODERATOR > MEMBER)
// ---------------------------------------------------------------------------

export function isOwner(role?: CommunityRole | null): boolean {
  return role === 'OWNER';
}

export function isAdminOrOwner(role?: CommunityRole | null): boolean {
  return role === 'OWNER' || role === 'ADMIN';
}

export function isModeratorOrHigher(role?: CommunityRole | null): boolean {
  return role === 'OWNER' || role === 'ADMIN' || role === 'MODERATOR';
}

export function canEditCommunitySettings(role?: CommunityRole | null): boolean {
  return isOwner(role);
}

export function canManageJoinRequests(role?: CommunityRole | null): boolean {
  return isAdminOrOwner(role);
}

export function canManageChallengesAndFreeDays(role?: CommunityRole | null): boolean {
  return isAdminOrOwner(role);
}

export function canModerateReportsAndAudit(role?: CommunityRole | null): boolean {
  return isModeratorOrHigher(role);
}

export function canDeleteCommunityCheckin(
  role?: CommunityRole | null,
  authorId?: string | null,
  currentUserId?: string | null,
): boolean {
  if (authorId && currentUserId && authorId === currentUserId) {
    return true;
  }
  return isModeratorOrHigher(role);
}

export function canManageMember(
  actorRole?: CommunityRole | null,
  targetRole?: CommunityRole | null,
  actorId?: string | null,
  targetId?: string | null,
): boolean {
  if (!actorRole || !targetRole) {
    return false;
  }
  if (actorId && targetId && actorId === targetId) {
    return false;
  }
  if (actorRole === 'OWNER') {
    return true;
  }
  if (actorRole === 'ADMIN') {
    return targetRole === 'MODERATOR' || targetRole === 'MEMBER';
  }
  return false;
}

export function getAssignableRoles(actorRole?: CommunityRole | null): CommunityRole[] {
  if (actorRole === 'OWNER') {
    return ['MEMBER', 'MODERATOR', 'ADMIN', 'OWNER'];
  }
  if (actorRole === 'ADMIN') {
    return ['MEMBER', 'MODERATOR'];
  }
  return [];
}

// ---------------------------------------------------------------------------
// Query / response interfaces
// ---------------------------------------------------------------------------

export interface ListReportsParams {
  communityId?: string;
  status?: ReportStatus;
  targetType?: ReportTargetType;
  page?: number;
  size?: number;
}

export interface ListAuditLogsParams {
  communityId?: string;
  targetType?: string;
  page?: number;
  size?: number;
}

// ---------------------------------------------------------------------------
// Communities CRUD & discovery
// ---------------------------------------------------------------------------

export async function listCommunities(
  params: CommunitySearchParams = {},
  page = 0,
  size = 12,
): Promise<PagedResponse<Community>> {
  const query: Record<string, string | number> = {
    page: params.page ?? page,
    size: params.size ?? size,
  };

  if (params.search && params.search.trim().length > 0) {
    query.search = params.search.trim();
  }
  if (params.visibility && params.visibility !== 'ALL') {
    query.visibility = params.visibility;
  }
  if (params.rankingType && params.rankingType !== 'ALL') {
    query.rankingType = params.rankingType;
  }
  if (params.membership && params.membership !== 'ALL') {
    query.membership = params.membership;
  }
  if (params.sort) {
    query.sort = params.sort;
  }

  const { data } = await api.get<PagedResponse<Community>>(API_ENDPOINTS.COMMUNITIES.BASE, {
    params: query,
  });
  return data;
}

export async function listMyCommunitiesPage(
  search?: string,
  page = 0,
  size = 20,
): Promise<PagedResponse<Community>> {
  const query: Record<string, string | number> = { page, size };
  if (search && search.trim().length > 0) {
    query.search = search.trim();
  }

  const { data } = await api.get<PagedResponse<Community>>(API_ENDPOINTS.COMMUNITIES.ME, {
    params: query,
  });
  return data;
}

export async function getCommunityDetails(communityId: string): Promise<Community> {
  const { data } = await api.get<Community>(
    API_ENDPOINTS.COMMUNITIES.BY_ID(encodeURIComponent(communityId)),
  );
  return data;
}

export async function createCommunity(payload: CreateCommunityData): Promise<Community> {
  const { data } = await api.post<Community>(API_ENDPOINTS.COMMUNITIES.BASE, payload);
  return data;
}

export async function updateCommunity(
  communityId: string,
  payload: UpdateCommunityData,
): Promise<Community> {
  const { data } = await api.patch<Community>(
    API_ENDPOINTS.COMMUNITIES.BY_ID(encodeURIComponent(communityId)),
    payload,
  );
  return data;
}

export async function uploadCommunityCover(
  communityId: string,
  localUri: string,
): Promise<Community> {
  const asset = await uploadMediaAsset(localUri, 'COMMUNITY_COVER', communityId);
  const { data } = await api.post<Community>(
    API_ENDPOINTS.COMMUNITIES.COVER_UPLOAD(encodeURIComponent(communityId)),
    { mediaId: asset.id },
  );
  return data;
}

export async function uploadCommunityBanner(
  communityId: string,
  localUri: string,
): Promise<Community> {
  const asset = await uploadMediaAsset(localUri, 'COMMUNITY_BANNER', communityId);
  const { data } = await api.post<Community>(
    API_ENDPOINTS.COMMUNITIES.BANNER_UPLOAD(encodeURIComponent(communityId)),
    { mediaId: asset.id },
  );
  return data;
}

// ---------------------------------------------------------------------------
// Membership & join requests
// ---------------------------------------------------------------------------

export async function joinCommunity(communityId: string): Promise<CommunityMember> {
  const { data } = await api.post<CommunityMember>(
    API_ENDPOINTS.COMMUNITIES.MEMBERS(encodeURIComponent(communityId)),
  );
  return data;
}

export async function leaveCommunity(communityId: string): Promise<void> {
  await api.delete(API_ENDPOINTS.COMMUNITIES.MEMBER_ME(encodeURIComponent(communityId)));
}

export async function requestJoinCommunity(communityId: string): Promise<CommunityJoinRequest> {
  const { data } = await api.post<CommunityJoinRequest>(
    API_ENDPOINTS.COMMUNITIES.JOIN_REQUESTS(encodeURIComponent(communityId)),
  );
  return data;
}

export async function listCommunityMembers(
  communityId: string,
  page = 0,
  size = 20,
): Promise<PagedResponse<CommunityMember>> {
  const { data } = await api.get<PagedResponse<CommunityMember>>(
    API_ENDPOINTS.COMMUNITIES.MEMBERS(encodeURIComponent(communityId)),
    { params: { page, size } },
  );
  return data;
}

export async function updateMemberRole(
  communityId: string,
  userId: string,
  role: CommunityRole,
): Promise<CommunityMember> {
  const { data } = await api.put<CommunityMember>(
    API_ENDPOINTS.COMMUNITIES.MEMBER_ROLE(
      encodeURIComponent(communityId),
      encodeURIComponent(userId),
    ),
    { role },
  );
  return data;
}

export async function removeCommunityMember(
  communityId: string,
  userId: string,
): Promise<void> {
  await api.delete(
    API_ENDPOINTS.COMMUNITIES.MEMBER_BY_ID(
      encodeURIComponent(communityId),
      encodeURIComponent(userId),
    ),
  );
}

export async function listJoinRequests(
  communityId: string,
  status: JoinRequestStatus = 'PENDING',
  page = 0,
  size = 20,
): Promise<PagedResponse<CommunityJoinRequest>> {
  const { data } = await api.get<PagedResponse<CommunityJoinRequest>>(
    API_ENDPOINTS.COMMUNITIES.JOIN_REQUESTS(encodeURIComponent(communityId)),
    { params: { status, page, size } },
  );
  return data;
}

export async function approveJoinRequest(
  communityId: string,
  requestId: string,
): Promise<CommunityJoinRequest> {
  const { data } = await api.post<CommunityJoinRequest>(
    API_ENDPOINTS.COMMUNITIES.JOIN_REQUEST_APPROVE(
      encodeURIComponent(communityId),
      encodeURIComponent(requestId),
    ),
  );
  return data;
}

export async function rejectJoinRequest(
  communityId: string,
  requestId: string,
): Promise<CommunityJoinRequest> {
  const { data } = await api.post<CommunityJoinRequest>(
    API_ENDPOINTS.COMMUNITIES.JOIN_REQUEST_REJECT(
      encodeURIComponent(communityId),
      encodeURIComponent(requestId),
    ),
  );
  return data;
}

// ---------------------------------------------------------------------------
// Free days & streaks
// ---------------------------------------------------------------------------

export async function getCommunityFreeDays(communityId: string): Promise<number[]> {
  const { data } = await api.get<number[]>(
    API_ENDPOINTS.STREAKS.FREE_DAYS(encodeURIComponent(communityId)),
  );
  return data;
}

export async function addCommunityFreeDay(
  communityId: string,
  dayOfWeek: number,
): Promise<void> {
  await api.post(API_ENDPOINTS.STREAKS.FREE_DAY(encodeURIComponent(communityId), dayOfWeek));
}

export async function removeCommunityFreeDay(
  communityId: string,
  dayOfWeek: number,
): Promise<void> {
  await api.delete(API_ENDPOINTS.STREAKS.FREE_DAY(encodeURIComponent(communityId), dayOfWeek));
}

export async function getCommunityStreak(communityId: string): Promise<CommunityStreak> {
  const { data } = await api.get<CommunityStreak>(
    API_ENDPOINTS.STREAKS.COMMUNITY_ME(encodeURIComponent(communityId)),
  );
  return data;
}

// ---------------------------------------------------------------------------
// Challenges
// ---------------------------------------------------------------------------

export async function listCommunityChallenges(communityId: string): Promise<Challenge[]> {
  const { data } = await api.get<Challenge[]>(
    API_ENDPOINTS.CHALLENGES.BY_COMMUNITY(encodeURIComponent(communityId)),
  );
  return data;
}

export async function createCommunityChallenge(
  communityId: string,
  payload: CreateChallengeData,
): Promise<Challenge> {
  const { data } = await api.post<Challenge>(
    API_ENDPOINTS.CHALLENGES.BY_COMMUNITY(encodeURIComponent(communityId)),
    payload,
  );
  return data;
}

export async function joinChallenge(challengeId: string): Promise<ChallengeParticipant> {
  const { data } = await api.post<ChallengeParticipant>(
    API_ENDPOINTS.CHALLENGES.JOIN(encodeURIComponent(challengeId)),
  );
  return data;
}

export async function getMyChallengeProgress(challengeId: string): Promise<ChallengeParticipant> {
  const { data } = await api.get<ChallengeParticipant>(
    API_ENDPOINTS.CHALLENGES.PROGRESS_ME(encodeURIComponent(challengeId)),
  );
  return data;
}

// ---------------------------------------------------------------------------
// Moderation & audit logs
// ---------------------------------------------------------------------------

export async function createReport(payload: CreateReportData): Promise<Report> {
  const { data } = await api.post<Report>(API_ENDPOINTS.REPORTS.BASE, payload);
  return data;
}

export async function listReports(
  params: ListReportsParams = {},
): Promise<PagedResponse<Report>> {
  const query: Record<string, string | number> = {
    page: params.page ?? 0,
    size: params.size ?? 20,
  };
  if (params.communityId) {
    query.communityId = params.communityId;
  }
  if (params.status) {
    query.status = params.status;
  }
  if (params.targetType) {
    query.targetType = params.targetType;
  }

  const { data } = await api.get<PagedResponse<Report>>(API_ENDPOINTS.REPORTS.BASE, {
    params: query,
  });
  return data;
}

export async function resolveReport(
  reportId: string,
  payload: ResolveReportData,
): Promise<Report> {
  const { data } = await api.post<Report>(
    API_ENDPOINTS.REPORTS.RESOLVE(encodeURIComponent(reportId)),
    payload,
  );
  return data;
}

export async function dismissReport(
  reportId: string,
  payload?: DismissReportData,
): Promise<Report> {
  const { data } = await api.post<Report>(
    API_ENDPOINTS.REPORTS.DISMISS(encodeURIComponent(reportId)),
    payload ?? {},
  );
  return data;
}

export async function listAuditLogs(
  params: ListAuditLogsParams = {},
): Promise<PagedResponse<AuditLog>> {
  const query: Record<string, string | number> = {
    page: params.page ?? 0,
    size: params.size ?? 20,
  };
  if (params.communityId) {
    query.communityId = params.communityId;
  }
  if (params.targetType) {
    query.targetType = params.targetType;
  }

  const { data } = await api.get<PagedResponse<AuditLog>>(API_ENDPOINTS.AUDIT_LOGS.BASE, {
    params: query,
  });
  return data;
}

// ---------------------------------------------------------------------------
// Community feed & ranking
// ---------------------------------------------------------------------------

export async function getCommunityFeed(
  communityId: string,
  cursor?: string | null,
  limit = 20,
): Promise<FeedResponse> {
  const query: Record<string, string | number> = { limit };
  if (cursor) {
    query.cursor = cursor;
  }
  const { data } = await api.get<FeedResponse>(
    API_ENDPOINTS.FEED.COMMUNITY(encodeURIComponent(communityId)),
    { params: query },
  );
  return data;
}

export async function getCommunityRanking(
  communityId: string,
  page = 0,
  size = 20,
): Promise<PagedResponse<RankingEntry>> {
  const { data } = await api.get<PagedResponse<RankingEntry>>(
    API_ENDPOINTS.RANKING.BY_COMMUNITY(encodeURIComponent(communityId)),
    { params: { page, size } },
  );
  return data;
}

export async function getMyCommunityRankingPosition(
  communityId: string,
): Promise<UserRankingPosition> {
  const { data } = await api.get<UserRankingPosition>(
    API_ENDPOINTS.RANKING.ME(encodeURIComponent(communityId)),
  );
  return data;
}
