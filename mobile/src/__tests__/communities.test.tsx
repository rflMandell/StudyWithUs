import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type {
  Challenge,
  Community,
  CommunityJoinRequest,
  CommunityMember,
  CommunityRole,
  Report,
  User,
} from '@studywithus/shared/types';

import {
  CommunityChallengesTab,
  CommunityModerationTab,
  CommunitySettingsModal,
} from '@/components/communities';
import { AuthContext, type AuthContextValue } from '@/context/AuthContext';
import {
  addCommunityFreeDay,
  approveJoinRequest,
  canDeleteCommunityCheckin,
  canEditCommunitySettings,
  canManageChallengesAndFreeDays,
  canManageJoinRequests,
  canManageMember,
  canModerateReportsAndAudit,
  createCommunity,
  createCommunityChallenge,
  dismissReport,
  getAssignableRoles,
  getCommunityFeed,
  getCommunityFreeDays,
  getCommunityRanking,
  getCommunityStreak,
  getMyChallengeProgress,
  getMyCommunityRankingPosition,
  isAdminOrOwner,
  isModeratorOrHigher,
  isOwner,
  joinChallenge,
  joinCommunity as joinCommunityApi,
  listAuditLogs,
  listCommunities,
  listCommunityChallenges,
  listCommunityMembers,
  listJoinRequests,
  listMyCommunitiesPage,
  listReports,
  rejectJoinRequest,
  removeCommunityFreeDay,
  removeCommunityMember,
  resolveReport,
  updateCommunity,
  updateMemberRole,
} from '@/services/communityService';
import { getCommunityById, joinCommunity } from '@/services/resourceService';
import { ThemeProvider } from '@/theme';

import CommunitiesScreen from '../../app/(tabs)/communities';
import CommunityDetailScreen from '../../app/communities/[id]';
import ExploreScreen from '../../app/explore';

jest.mock('@/services/resourceService', () => {
  const actual = jest.requireActual<typeof import('@/services/resourceService')>(
    '@/services/resourceService',
  );
  return {
    ...actual,
    getCommunityById: jest.fn(),
    joinCommunity: jest.fn(),
  };
});

jest.mock('@/services/communityService', () => {
  const actual = jest.requireActual<typeof import('@/services/communityService')>(
    '@/services/communityService',
  );
  return {
    ...actual,
    listCommunities: jest.fn(),
    listMyCommunitiesPage: jest.fn(),
    createCommunity: jest.fn(),
    updateCommunity: jest.fn(),
    joinCommunity: jest.fn(),
    requestJoinCommunity: jest.fn(),
    listCommunityMembers: jest.fn(),
    updateMemberRole: jest.fn(),
    removeCommunityMember: jest.fn(),
    listJoinRequests: jest.fn(),
    approveJoinRequest: jest.fn(),
    rejectJoinRequest: jest.fn(),
    getCommunityFreeDays: jest.fn(),
    addCommunityFreeDay: jest.fn(),
    removeCommunityFreeDay: jest.fn(),
    listCommunityChallenges: jest.fn(),
    createCommunityChallenge: jest.fn(),
    joinChallenge: jest.fn(),
    getMyChallengeProgress: jest.fn(),
    listReports: jest.fn(),
    resolveReport: jest.fn(),
    dismissReport: jest.fn(),
    listAuditLogs: jest.fn(),
    getCommunityFeed: jest.fn(),
    getCommunityRanking: jest.fn(),
    getMyCommunityRankingPosition: jest.fn(),
    getCommunityStreak: jest.fn(),
  };
});

const mockedUseRouter = jest.mocked(useRouter);
const mockedUseLocalSearchParams = jest.mocked(useLocalSearchParams);
const mockedGetCommunityById = jest.mocked(getCommunityById);
const mockedJoinCommunityResource = jest.mocked(joinCommunity);
const mockedListCommunities = jest.mocked(listCommunities);
const mockedListMyCommunitiesPage = jest.mocked(listMyCommunitiesPage);
const mockedCreateCommunity = jest.mocked(createCommunity);
const mockedUpdateCommunity = jest.mocked(updateCommunity);
const mockedJoinCommunityApi = jest.mocked(joinCommunityApi);
const mockedListCommunityMembers = jest.mocked(listCommunityMembers);
const mockedUpdateMemberRole = jest.mocked(updateMemberRole);
const mockedRemoveCommunityMember = jest.mocked(removeCommunityMember);
const mockedListJoinRequests = jest.mocked(listJoinRequests);
const mockedApproveJoinRequest = jest.mocked(approveJoinRequest);
const mockedRejectJoinRequest = jest.mocked(rejectJoinRequest);
const mockedGetCommunityFreeDays = jest.mocked(getCommunityFreeDays);
const mockedAddCommunityFreeDay = jest.mocked(addCommunityFreeDay);
const mockedRemoveCommunityFreeDay = jest.mocked(removeCommunityFreeDay);
const mockedListCommunityChallenges = jest.mocked(listCommunityChallenges);
const mockedCreateCommunityChallenge = jest.mocked(createCommunityChallenge);
const mockedJoinChallenge = jest.mocked(joinChallenge);
const mockedGetMyChallengeProgress = jest.mocked(getMyChallengeProgress);
const mockedListReports = jest.mocked(listReports);
const mockedResolveReport = jest.mocked(resolveReport);
const mockedDismissReport = jest.mocked(dismissReport);
const mockedListAuditLogs = jest.mocked(listAuditLogs);
const mockedGetCommunityFeed = jest.mocked(getCommunityFeed);
const mockedGetCommunityRanking = jest.mocked(getCommunityRanking);
const mockedGetMyRankingPosition = jest.mocked(getMyCommunityRankingPosition);
const mockedGetCommunityStreak = jest.mocked(getCommunityStreak);

const CURRENT_USER: User = {
  id: 'user-self',
  username: 'rafael',
  name: 'Rafael Mandel',
  email: 'rafael@studywithus.app',
  status: 'ACTIVE',
  lifetimePoints: 1000,
  currentStreak: 7,
  totalXp: 2500,
  level: 5,
  createdAt: '2025-01-01T00:00:00.000Z',
};

const BASE_COMMUNITY: Community = {
  id: 'comm-1',
  name: 'Foco Medicina',
  description: 'Revisão diária de biologia e química.',
  visibility: 'PUBLIC',
  ownerId: 'user-owner',
  rankingType: 'WEEKLY',
  timezone: 'America/Sao_Paulo',
  membersCount: 18,
  currentUserRole: 'MEMBER',
  createdAt: '2025-01-10T00:00:00.000Z',
};

function createAuthValue(user: User = CURRENT_USER): AuthContextValue {
  return {
    user,
    status: 'authenticated',
    isLoading: false,
    isAuthenticated: true,
    needsOnboarding: false,
    pendingDeepLink: null,
    login: jest.fn(),
    register: jest.fn(),
    loginWithOAuth: jest.fn(),
    logout: jest.fn(),
    refreshUser: jest.fn(),
    updateProfile: jest.fn(),
    completeOnboarding: jest.fn(),
    skipOnboarding: jest.fn(),
    setPendingDeepLink: jest.fn(),
    consumePendingDeepLink: jest.fn(() => null),
  };
}

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <SafeAreaProvider>
      <ThemeProvider initialMode="light">
        <AuthContext.Provider value={createAuthValue()}>{ui}</AuthContext.Provider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('Phase 4 - Communities permission helpers', () => {
  it('enforces role matrix OWNER > ADMIN > MODERATOR > MEMBER > null', () => {
    const roles: Array<CommunityRole | null> = ['OWNER', 'ADMIN', 'MODERATOR', 'MEMBER', null];

    expect(roles.map(isOwner)).toEqual([true, false, false, false, false]);
    expect(roles.map(isAdminOrOwner)).toEqual([true, true, false, false, false]);
    expect(roles.map(isModeratorOrHigher)).toEqual([true, true, true, false, false]);
    expect(roles.map(canEditCommunitySettings)).toEqual([true, false, false, false, false]);
    expect(roles.map(canManageJoinRequests)).toEqual([true, true, false, false, false]);
    expect(roles.map(canManageChallengesAndFreeDays)).toEqual([true, true, false, false, false]);
    expect(roles.map(canModerateReportsAndAudit)).toEqual([true, true, true, false, false]);
  });

  it('checks canDeleteCommunityCheckin for author and moderator+', () => {
    expect(canDeleteCommunityCheckin('MEMBER', 'user-1', 'user-1')).toBe(true);
    expect(canDeleteCommunityCheckin('MEMBER', 'user-2', 'user-1')).toBe(false);
    expect(canDeleteCommunityCheckin('MODERATOR', 'user-2', 'user-1')).toBe(true);
    expect(canDeleteCommunityCheckin('ADMIN', 'user-2', 'user-1')).toBe(true);
    expect(canDeleteCommunityCheckin('OWNER', 'user-2', 'user-1')).toBe(true);
    expect(canDeleteCommunityCheckin(null, 'user-2', 'user-1')).toBe(false);
  });

  it('checks canManageMember and getAssignableRoles', () => {
    expect(canManageMember('OWNER', 'OWNER', 'u1', 'u1')).toBe(false);
    expect(canManageMember('OWNER', 'ADMIN', 'u1', 'u2')).toBe(true);
    expect(canManageMember('OWNER', 'MEMBER', 'u1', 'u2')).toBe(true);

    expect(canManageMember('ADMIN', 'OWNER', 'u1', 'u2')).toBe(false);
    expect(canManageMember('ADMIN', 'ADMIN', 'u1', 'u2')).toBe(false);
    expect(canManageMember('ADMIN', 'MODERATOR', 'u1', 'u2')).toBe(true);
    expect(canManageMember('ADMIN', 'MEMBER', 'u1', 'u2')).toBe(true);

    expect(canManageMember('MODERATOR', 'MEMBER', 'u1', 'u2')).toBe(false);
    expect(canManageMember('MEMBER', 'MEMBER', 'u1', 'u2')).toBe(false);
    expect(canManageMember(null, 'MEMBER', 'u1', 'u2')).toBe(false);

    expect(getAssignableRoles('OWNER')).toEqual(['MEMBER', 'MODERATOR', 'ADMIN', 'OWNER']);
    expect(getAssignableRoles('ADMIN')).toEqual(['MEMBER', 'MODERATOR']);
    expect(getAssignableRoles('MODERATOR')).toEqual([]);
    expect(getAssignableRoles('MEMBER')).toEqual([]);
    expect(getAssignableRoles(null)).toEqual([]);
  });
});

describe('Phase 4 - Communities screens & components', () => {
  const mockPush = jest.fn();
  const mockReplace = jest.fn();
  const mockBack = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseRouter.mockReturnValue({
      push: mockPush,
      replace: mockReplace,
      back: mockBack,
      canGoBack: jest.fn(() => true),
      setParams: jest.fn(),
    } as unknown as ReturnType<typeof useRouter>);
    mockedUseLocalSearchParams.mockReturnValue({ id: 'comm-1' });

    mockedGetCommunityFeed.mockResolvedValue({ content: [], nextCursor: null, hasMore: false });
    mockedGetCommunityRanking.mockResolvedValue({
      content: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
    });
    mockedGetMyRankingPosition.mockResolvedValue({
      communityId: 'comm-1',
      rankingPeriodId: 'p1',
      userId: 'user-self',
      points: 120,
      position: 2,
      streakAtUpdate: 5,
    });
    mockedGetCommunityStreak.mockResolvedValue({
      communityId: 'comm-1',
      userId: 'user-self',
      currentStreak: 4,
      longestStreak: 10,
    });
    mockedListCommunityChallenges.mockResolvedValue([]);
    mockedListCommunityMembers.mockResolvedValue({
      content: [],
      page: 0,
      size: 50,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
    });
    mockedListJoinRequests.mockResolvedValue({
      content: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
    });
    mockedListReports.mockResolvedValue({
      content: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
    });
    mockedListAuditLogs.mockResolvedValue({
      content: [],
      page: 0,
      size: 30,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
    });
    mockedJoinCommunityResource.mockResolvedValue(undefined);
    mockedJoinCommunityApi.mockResolvedValue({
      communityId: 'comm-1',
      userId: 'user-self',
      username: 'rafael',
      name: 'Rafael Mandel',
      role: 'MEMBER',
      status: 'ACTIVE',
      joinedAt: '2025-01-10T00:00:00.000Z',
    });
  });

  it('Minhas Comunidades loads list and creates a new community via modal', async () => {
    mockedListMyCommunitiesPage.mockResolvedValue({
      content: [BASE_COMMUNITY],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });
    const createdCommunity: Community = {
      ...BASE_COMMUNITY,
      id: 'comm-new',
      name: 'Cálculo III',
      currentUserRole: 'OWNER',
      membersCount: 1,
    };
    mockedCreateCommunity.mockResolvedValue(createdCommunity);

    const { getByTestId, getByText } = renderWithProviders(<CommunitiesScreen />);

    await waitFor(() => {
      expect(getByText('Foco Medicina')).toBeTruthy();
    });

    fireEvent.press(getByTestId('new-community-button'));
    fireEvent.changeText(getByTestId('create-community-name-input'), 'Cálculo III');
    fireEvent.changeText(
      getByTestId('create-community-description-input'),
      'Integrais múltiplas toda semana',
    );
    fireEvent.press(getByTestId('create-community-submit'));

    await waitFor(() => {
      expect(mockedCreateCommunity).toHaveBeenCalledWith({
        name: 'Cálculo III',
        description: 'Integrais múltiplas toda semana',
        visibility: 'PUBLIC',
        timezone: 'America/Sao_Paulo',
      });
      expect(getByText('Cálculo III')).toBeTruthy();
    });
  });

  it('Explore screen handles search, filters, clear filters, and pagination', async () => {
    mockedListCommunities.mockResolvedValue({
      content: [{ ...BASE_COMMUNITY, currentUserRole: null }],
      page: 0,
      size: 12,
      totalElements: 24,
      totalPages: 2,
      hasNext: true,
    });

    const { getByTestId, getByText } = renderWithProviders(<ExploreScreen />);

    await waitFor(() => {
      expect(getByText('Foco Medicina')).toBeTruthy();
      expect(getByText('Página 1 de 2')).toBeTruthy();
    });

    fireEvent.changeText(getByTestId('explore-search-input'), 'medicina');
    fireEvent.press(getByTestId('explore-search-button'));

    await waitFor(() => {
      expect(mockedListCommunities).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'medicina' }),
        0,
        12,
      );
    });

    fireEvent.press(getByTestId('filter-visibility-PRIVATE'));
    fireEvent.press(getByTestId('filter-membership-NOT_JOINED'));
    fireEvent.press(getByTestId('filter-ranking-MONTHLY'));
    fireEvent.press(getByTestId('filter-sort-RECENT'));

    await waitFor(() => {
      expect(mockedListCommunities).toHaveBeenLastCalledWith(
        {
          search: 'medicina',
          visibility: 'PRIVATE',
          membership: 'NOT_JOINED',
          rankingType: 'MONTHLY',
          sort: 'RECENT',
        },
        0,
        12,
      );
    });

    fireEvent.press(getByTestId('pagination-next-button'));

    await waitFor(() => {
      expect(mockedListCommunities).toHaveBeenLastCalledWith(
        expect.objectContaining({ visibility: 'PRIVATE' }),
        1,
        12,
      );
      expect(getByText('Página 2 de 2')).toBeTruthy();
    });

    fireEvent.press(getByTestId('clear-filters-button'));

    await waitFor(() => {
      expect(mockedListCommunities).toHaveBeenLastCalledWith(
        {
          search: undefined,
          visibility: 'ALL',
          membership: 'ALL',
          rankingType: 'ALL',
          sort: 'MOST_MEMBERS',
        },
        0,
        12,
      );
    });
  });

  it('CommunityDetail gates tabs and settings button by role', async () => {
    const cases: Array<{
      role: CommunityRole;
      requests: boolean;
      moderation: boolean;
      settings: boolean;
    }> = [
      { role: 'MEMBER', requests: false, moderation: false, settings: false },
      { role: 'MODERATOR', requests: false, moderation: true, settings: false },
      { role: 'ADMIN', requests: true, moderation: true, settings: false },
      { role: 'OWNER', requests: true, moderation: true, settings: true },
    ];

    for (const testCase of cases) {
      mockedGetCommunityById.mockResolvedValue({
        ...BASE_COMMUNITY,
        currentUserRole: testCase.role,
      });

      const { queryByTestId, unmount } = renderWithProviders(<CommunityDetailScreen />);

      await waitFor(() => {
        expect(queryByTestId('community-tab-feed')).toBeTruthy();
      });

      expect(Boolean(queryByTestId('community-tab-requests'))).toBe(testCase.requests);
      expect(Boolean(queryByTestId('community-tab-moderation'))).toBe(testCase.moderation);
      expect(Boolean(queryByTestId('community-settings-button'))).toBe(testCase.settings);

      unmount();
    }
  });

  it('approves and rejects join requests on Requests tab', async () => {
    const pendingRequests: CommunityJoinRequest[] = [
      {
        id: 'req-1',
        communityId: 'comm-1',
        userId: 'user-a',
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'req-2',
        communityId: 'comm-1',
        userId: 'user-b',
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      },
    ];
    mockedGetCommunityById.mockResolvedValue({
      ...BASE_COMMUNITY,
      currentUserRole: 'ADMIN',
    });
    mockedListJoinRequests.mockResolvedValue({
      content: pendingRequests,
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
      hasNext: false,
    });
    mockedApproveJoinRequest.mockResolvedValue({ ...pendingRequests[0], status: 'APPROVED' });
    mockedRejectJoinRequest.mockResolvedValue({ ...pendingRequests[1], status: 'REJECTED' });

    const { getByTestId, queryByTestId } = renderWithProviders(<CommunityDetailScreen />);

    await waitFor(() => {
      expect(getByTestId('community-tab-requests')).toBeTruthy();
    });

    fireEvent.press(getByTestId('community-tab-requests'));

    await waitFor(() => {
      expect(getByTestId('join-request-req-1')).toBeTruthy();
      expect(getByTestId('join-request-req-2')).toBeTruthy();
    });

    fireEvent.press(getByTestId('approve-request-req-1'));
    await waitFor(() => {
      expect(mockedApproveJoinRequest).toHaveBeenCalledWith('comm-1', 'req-1');
      expect(queryByTestId('join-request-req-1')).toBeNull();
    });

    fireEvent.press(getByTestId('reject-request-req-2'));
    await waitFor(() => {
      expect(mockedRejectJoinRequest).toHaveBeenCalledWith('comm-1', 'req-2');
      expect(queryByTestId('join-request-req-2')).toBeNull();
    });
  });

  it('updates member role and removes member on Members tab', async () => {
    const members: CommunityMember[] = [
      {
        communityId: 'comm-1',
        userId: 'user-m1',
        username: 'bia',
        name: 'Bia Costa',
        role: 'MEMBER',
        status: 'ACTIVE',
        joinedAt: new Date().toISOString(),
      },
    ];
    mockedGetCommunityById.mockResolvedValue({
      ...BASE_COMMUNITY,
      currentUserRole: 'OWNER',
    });
    mockedListCommunityMembers.mockResolvedValue({
      content: members,
      page: 0,
      size: 50,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });
    mockedUpdateMemberRole.mockResolvedValue({ ...members[0], role: 'MODERATOR' });
    mockedRemoveCommunityMember.mockResolvedValue(undefined);

    const { getByTestId, queryByTestId } = renderWithProviders(<CommunityDetailScreen />);

    await waitFor(() => {
      expect(getByTestId('community-tab-members')).toBeTruthy();
    });

    fireEvent.press(getByTestId('community-tab-members'));

    await waitFor(() => {
      expect(getByTestId('member-row-user-m1')).toBeTruthy();
    });

    fireEvent.press(getByTestId('manage-role-user-m1'));
    fireEvent.press(getByTestId('assign-role-MODERATOR'));

    await waitFor(() => {
      expect(mockedUpdateMemberRole).toHaveBeenCalledWith('comm-1', 'user-m1', 'MODERATOR');
    });

    fireEvent.press(getByTestId('remove-member-user-m1'));

    await waitFor(() => {
      expect(mockedRemoveCommunityMember).toHaveBeenCalledWith('comm-1', 'user-m1');
      expect(queryByTestId('member-row-user-m1')).toBeNull();
    });
  });

  it('resolves and dismisses reports in CommunityModerationTab', async () => {
    const reports: Report[] = [
      {
        id: 'rep-1',
        reporterId: 'user-x',
        targetType: 'CHECKIN',
        targetId: 'post-1',
        reason: 'SPAM',
        description: 'Link suspeito',
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      },
    ];
    mockedListReports.mockResolvedValue({
      content: reports,
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });
    mockedResolveReport.mockResolvedValue({ ...reports[0], status: 'RESOLVED' });
    mockedDismissReport.mockResolvedValue({ ...reports[0], status: 'DISMISSED' });

    const { getByTestId } = renderWithProviders(
      <CommunityModerationTab communityId="comm-1" />,
    );

    await waitFor(() => {
      expect(getByTestId('report-card-rep-1')).toBeTruthy();
    });

    fireEvent.changeText(getByTestId('report-notes-rep-1'), 'Removido por spam');
    fireEvent.press(getByTestId('report-remove-rep-1'));

    await waitFor(() => {
      expect(mockedResolveReport).toHaveBeenCalledWith('rep-1', {
        action: 'REMOVE_CONTENT',
        notes: 'Removido por spam',
      });
    });

    fireEvent.press(getByTestId('report-dismiss-rep-1'));

    await waitFor(() => {
      expect(mockedDismissReport).toHaveBeenCalledWith('rep-1', {
        notes: 'Removido por spam',
      });
    });
  });

  it('creates and joins a challenge in CommunityChallengesTab', async () => {
    const existingChallenge: Challenge = {
      id: 'ch-1',
      creatorId: 'user-owner',
      communityId: 'comm-1',
      title: 'Desafio 5 check-ins',
      scope: 'INDIVIDUAL',
      metric: 'CHECKINS',
      targetValue: 5,
      startAt: new Date().toISOString(),
      endAt: new Date().toISOString(),
      status: 'ACTIVE',
      rewards: [{ id: 'rw-1', type: 'POINTS', value: 150 }],
      createdAt: new Date().toISOString(),
    };
    const createdChallenge: Challenge = {
      ...existingChallenge,
      id: 'ch-2',
      title: 'Ofensiva de 14 dias',
      metric: 'STREAK',
      targetValue: 14,
    };

    mockedGetMyChallengeProgress.mockRejectedValue(new Error('not joined'));
    mockedJoinChallenge.mockResolvedValue({
      challengeId: 'ch-1',
      userId: 'user-self',
      progress: 1,
      targetValue: 5,
      percentage: 20,
      completed: false,
      joinedAt: new Date().toISOString(),
    });
    mockedCreateCommunityChallenge.mockResolvedValue(createdChallenge);
    const onChallengesChange = jest.fn();

    const { getByTestId } = renderWithProviders(
      <CommunityChallengesTab
        communityId="comm-1"
        challenges={[existingChallenge]}
        userRole="ADMIN"
        loading={false}
        onChallengesChange={onChallengesChange}
      />,
    );

    await waitFor(() => {
      expect(getByTestId('join-challenge-ch-1')).toBeTruthy();
    });

    fireEvent.press(getByTestId('join-challenge-ch-1'));

    await waitFor(() => {
      expect(mockedJoinChallenge).toHaveBeenCalledWith('ch-1');
      expect(getByTestId('challenge-progress-ch-1')).toBeTruthy();
    });

    fireEvent.press(getByTestId('toggle-create-challenge-button'));
    fireEvent.changeText(getByTestId('challenge-title-input'), 'Ofensiva de 14 dias');
    fireEvent.press(getByTestId('challenge-metric-STREAK'));
    fireEvent.changeText(getByTestId('challenge-target-input'), '14');
    fireEvent.changeText(getByTestId('challenge-points-input'), '200');
    fireEvent.press(getByTestId('submit-create-challenge-button'));

    await waitFor(() => {
      expect(mockedCreateCommunityChallenge).toHaveBeenCalledWith('comm-1', {
        title: 'Ofensiva de 14 dias',
        description: undefined,
        scope: 'INDIVIDUAL',
        metric: 'STREAK',
        targetValue: 14,
        pointsReward: 200,
      });
      expect(onChallengesChange).toHaveBeenCalledWith([createdChallenge, existingChallenge]);
    });
  });

  it('saves community settings and toggles free days in CommunitySettingsModal', async () => {
    mockedGetCommunityFreeDays.mockResolvedValue([7]);
    mockedAddCommunityFreeDay.mockResolvedValue(undefined);
    mockedRemoveCommunityFreeDay.mockResolvedValue(undefined);
    const updatedCommunity: Community = {
      ...BASE_COMMUNITY,
      name: 'Foco Medicina 2026',
      visibility: 'PRIVATE',
      rankingType: 'MONTHLY',
    };
    mockedUpdateCommunity.mockResolvedValue(updatedCommunity);
    const onSaved = jest.fn();
    const onClose = jest.fn();

    const { getByTestId } = renderWithProviders(
      <CommunitySettingsModal
        visible
        community={{ ...BASE_COMMUNITY, currentUserRole: 'OWNER' }}
        onClose={onClose}
        onSaved={onSaved}
      />,
    );

    await waitFor(() => {
      expect(mockedGetCommunityFreeDays).toHaveBeenCalledWith('comm-1');
    });

    fireEvent.press(getByTestId('free-day-6'));
    await waitFor(() => {
      expect(mockedAddCommunityFreeDay).toHaveBeenCalledWith('comm-1', 6);
    });

    fireEvent.press(getByTestId('free-day-7'));
    await waitFor(() => {
      expect(mockedRemoveCommunityFreeDay).toHaveBeenCalledWith('comm-1', 7);
    });

    fireEvent.changeText(getByTestId('settings-name-input'), 'Foco Medicina 2026');
    fireEvent.press(getByTestId('settings-visibility-PRIVATE'));
    fireEvent.press(getByTestId('settings-ranking-MONTHLY'));
    fireEvent.press(getByTestId('settings-save-button'));

    await waitFor(() => {
      expect(mockedUpdateCommunity).toHaveBeenCalledWith('comm-1', {
        name: 'Foco Medicina 2026',
        description: BASE_COMMUNITY.description,
        visibility: 'PRIVATE',
        timezone: 'America/Sao_Paulo',
        rankingType: 'MONTHLY',
        removeImage: undefined,
        removeBanner: undefined,
      });
      expect(onSaved).toHaveBeenCalledWith(updatedCommunity);
      expect(onClose).toHaveBeenCalled();
    });
  });
});
