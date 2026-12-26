import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type {
  BadgeCatalogItem,
  LeagueDivisionInfo,
  LeagueHistoryEntry,
  LeagueView,
  PagedResponse,
  PointTransaction,
  User,
  UserBadge,
  UserLevel,
  UserPointsSummary,
  UserStreak,
} from '@studywithus/shared/types';

import { AuthContext, type AuthContextValue } from '@/context/AuthContext';
import {
  DIVISION_META,
  equipCosmetics,
  getBadgeCatalog,
  getLeagueDivisions,
  getLeagueOutcomeMeta,
  getLeagueZoneMeta,
  getMyLeague,
  getMyLeagueHistory,
  getMyLevel,
  getPointsHistory,
  getPointsSummary,
  getPointTransactionLabel,
  getUserBadges,
  getUserStreak,
  mergeBadgesCatalog,
  mergeCosmeticsCatalog,
} from '@/services/gamificationService';
import { ThemeProvider } from '@/theme';

import GamificationScreen from '../../app/(tabs)/gamification';

jest.mock('@/services/gamificationService', () => {
  const actual = jest.requireActual('@/services/gamificationService');
  return {
    ...actual,
    getMyLeague: jest.fn(),
    getMyLeagueHistory: jest.fn(),
    getLeagueDivisions: jest.fn(),
    getMyLevel: jest.fn(),
    equipCosmetics: jest.fn(),
    getBadgeCatalog: jest.fn(),
    getUserBadges: jest.fn(),
    getUserStreak: jest.fn(),
    getPointsSummary: jest.fn(),
    getPointsHistory: jest.fn(),
  };
});

const mockedGetMyLeague = jest.mocked(getMyLeague);
const mockedGetMyLeagueHistory = jest.mocked(getMyLeagueHistory);
const mockedGetLeagueDivisions = jest.mocked(getLeagueDivisions);
const mockedGetMyLevel = jest.mocked(getMyLevel);
const mockedEquipCosmetics = jest.mocked(equipCosmetics);
const mockedGetBadgeCatalog = jest.mocked(getBadgeCatalog);
const mockedGetUserBadges = jest.mocked(getUserBadges);
const mockedGetUserStreak = jest.mocked(getUserStreak);
const mockedGetPointsSummary = jest.mocked(getPointsSummary);
const mockedGetPointsHistory = jest.mocked(getPointsHistory);
const mockedUseRouter = jest.mocked(useRouter);

const BASE_USER: User = {
  id: 'user-self-1',
  username: 'ana.silva',
  name: 'Ana Silva',
  email: 'ana@studywithus.app',
  status: 'ACTIVE',
  lifetimePoints: 1250,
  currentPoints: 145,
  currentStreak: 7,
  longestStreak: 21,
  level: 3,
  totalXp: 480,
  createdAt: '2025-01-01T00:00:00.000Z',
};

const MOCK_LEAGUE: LeagueView = {
  seasonId: 'season-1',
  weekKey: '2026-W52',
  poolId: 'pool-3',
  poolNumber: 3,
  currentDivision: 'GOLD',
  highestDivision: 'DIAMOND',
  myRank: 2,
  myWeeklyScore: 250,
  myZone: 'PROMOTION',
  poolSize: 30,
  promoteCount: 5,
  relegateCount: 5,
  leaderboard: [
    {
      rank: 1,
      userId: 'user-1',
      username: 'lucas.dev',
      name: 'Lucas Dev',
      weeklyScore: 310,
      zone: 'PROMOTION',
    },
    {
      rank: 2,
      userId: 'user-self-1',
      username: 'ana.silva',
      name: 'Ana Silva',
      weeklyScore: 250,
      zone: 'PROMOTION',
    },
    {
      rank: 15,
      userId: 'user-15',
      username: 'maria.med',
      name: 'Maria Med',
      weeklyScore: 120,
      zone: 'SAFE',
    },
    {
      rank: 28,
      userId: 'user-28',
      username: 'joao.eng',
      name: 'João Eng',
      weeklyScore: 20,
      zone: 'RELEGATION',
    },
  ],
};

const MOCK_HISTORY: LeagueHistoryEntry[] = [
  {
    id: 'hist-1',
    seasonId: 'season-0',
    weekKey: '2026-W51',
    poolId: 'pool-1',
    division: 'SILVER',
    nextDivision: 'GOLD',
    finalRank: 3,
    weeklyScore: 290,
    outcome: 'PROMOTED',
    recordedAt: '2026-12-20T00:00:00.000Z',
  },
];

const MOCK_DIVISIONS: LeagueDivisionInfo[] = [
  {
    division: 'BRONZE',
    tier: 1,
    displayName: 'Bronze',
    maxPoolSize: 30,
    promoteTopN: 7,
    relegateBottomN: 0,
  },
  {
    division: 'GOLD',
    tier: 3,
    displayName: 'Ouro',
    maxPoolSize: 30,
    promoteTopN: 5,
    relegateBottomN: 5,
  },
  {
    division: 'MASTER',
    tier: 5,
    displayName: 'Mestre',
    maxPoolSize: 30,
    promoteTopN: 0,
    relegateBottomN: 5,
  },
];

const MOCK_LEVEL: UserLevel = {
  userId: 'user-self-1',
  level: 3,
  totalXp: 480,
  currentLevelXp: 180,
  nextLevelXp: 300,
  progressPercent: 60,
  activeTitle: 'TITLE_CALOURO',
  activeAvatarBorder: 'BORDER_NONE',
  unlockedCosmetics: [
    { code: 'TITLE_CALOURO', displayName: 'Calouro', type: 'TITLE', unlockedAtLevel: 1 },
    { code: 'BORDER_NONE', displayName: 'Sem Borda', type: 'AVATAR_BORDER', unlockedAtLevel: 1 },
    {
      code: 'TITLE_ESTUDANTE_DEDICADO',
      displayName: 'Estudante Dedicado',
      type: 'TITLE',
      unlockedAtLevel: 2,
    },
    { code: 'BORDER_BRONZE', displayName: 'Borda Bronze', type: 'AVATAR_BORDER', unlockedAtLevel: 2 },
    {
      code: 'TITLE_EXPLORADOR_SABER',
      displayName: 'Explorador do Saber',
      type: 'TITLE',
      unlockedAtLevel: 3,
    },
    { code: 'BORDER_SILVER', displayName: 'Borda Prata', type: 'AVATAR_BORDER', unlockedAtLevel: 3 },
  ],
};

const MOCK_BADGE_CATALOG: BadgeCatalogItem[] = [
  {
    id: 'badge-locked-1',
    name: 'Maratonista',
    description: 'Mantenha uma sequência de 30 dias seguidos.',
    createdAt: '2025-01-01T00:00:00.000Z',
  },
  {
    id: 'badge-earned-1',
    name: 'Primeiro Passo',
    description: 'Complete seu primeiro check-in de estudo.',
    createdAt: '2025-01-01T00:00:00.000Z',
  },
];

const MOCK_EARNED_BADGES: UserBadge[] = [
  {
    badgeId: 'badge-earned-1',
    name: 'Primeiro Passo',
    description: 'Complete seu primeiro check-in de estudo.',
    awardedAt: '2026-12-15T12:00:00.000Z',
  },
];

const MOCK_STREAK: UserStreak = {
  userId: 'user-self-1',
  currentStreak: 7,
  longestStreak: 21,
  lastActivityDate: '2026-12-25T15:00:00.000Z',
};

const MOCK_POINTS_SUMMARY: UserPointsSummary = {
  userId: 'user-self-1',
  currentPoints: 145,
  lifetimePoints: 1250,
};

const MOCK_POINTS_PAGE_0: PagedResponse<PointTransaction> = {
  content: [
    {
      id: 'tx-1',
      userId: 'user-self-1',
      amount: 10,
      type: 'CHECKIN',
      createdAt: '2026-12-26T01:00:00.000Z',
    },
    {
      id: 'tx-2',
      userId: 'user-self-1',
      amount: -10,
      type: 'REVERSAL',
      createdAt: '2026-12-25T20:00:00.000Z',
      reversedAt: '2026-12-25T21:00:00.000Z',
    },
  ],
  page: 0,
  size: 20,
  totalElements: 3,
  totalPages: 2,
  hasNext: true,
};

const MOCK_POINTS_PAGE_1: PagedResponse<PointTransaction> = {
  content: [
    {
      id: 'tx-3',
      userId: 'user-self-1',
      amount: 50,
      type: 'CHALLENGE',
      createdAt: '2026-12-24T12:00:00.000Z',
    },
  ],
  page: 1,
  size: 20,
  totalElements: 3,
  totalPages: 2,
  hasNext: false,
};

function createAuthValue(overrides?: Partial<AuthContextValue>): AuthContextValue {
  return {
    user: BASE_USER,
    status: 'authenticated',
    isLoading: false,
    isAuthenticated: true,
    needsOnboarding: false,
    pendingDeepLink: null,
    login: jest.fn(),
    register: jest.fn(),
    loginWithOAuth: jest.fn(),
    logout: jest.fn(),
    refreshUser: jest.fn(async () => BASE_USER),
    updateProfile: jest.fn(),
    completeOnboarding: jest.fn(),
    skipOnboarding: jest.fn(),
    setPendingDeepLink: jest.fn(),
    consumePendingDeepLink: jest.fn(() => null),
    ...overrides,
  };
}

function renderScreen(authOverrides?: Partial<AuthContextValue>) {
  const authValue = createAuthValue(authOverrides);
  const rendered = render(
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthContext.Provider value={authValue}>
          <GamificationScreen />
        </AuthContext.Provider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  return { ...rendered, authValue };
}

describe('gamificationService pure helpers', () => {
  it('maps division metadata for all divisions', () => {
    expect(DIVISION_META.BRONZE.label).toBe('Bronze');
    expect(DIVISION_META.SILVER.tier).toBe(2);
    expect(DIVISION_META.GOLD.label).toBe('Ouro');
    expect(DIVISION_META.DIAMOND.label).toBe('Diamante');
    expect(DIVISION_META.MASTER.tier).toBe(5);
  });

  it('returns correct league zone meta', () => {
    expect(getLeagueZoneMeta('PROMOTION').label).toBe('Zona de Promoção');
    expect(getLeagueZoneMeta('SAFE').label).toBe('Zona Segura');
    expect(getLeagueZoneMeta('RELEGATION').label).toBe('Zona de Rebaixamento');
  });

  it('returns correct league outcome meta', () => {
    expect(getLeagueOutcomeMeta('PROMOTED').label).toBe('Promovido');
    expect(getLeagueOutcomeMeta('STAYED').label).toBe('Mantido');
    expect(getLeagueOutcomeMeta('RELEGATED').label).toBe('Rebaixado');
  });

  it('returns PT-BR labels for point transaction types', () => {
    expect(getPointTransactionLabel('CHECKIN')).toBe('Check-in');
    expect(getPointTransactionLabel('CHALLENGE')).toBe('Desafio');
    expect(getPointTransactionLabel('BONUS')).toBe('Bônus');
    expect(getPointTransactionLabel('REVERSAL')).toBe('Estorno');
    expect(getPointTransactionLabel('ADMIN_ADJUSTMENT')).toBe('Ajuste Admin');
  });

  it('merges badges catalog placing unlocked first and preserving extra earned badges', () => {
    const merged = mergeBadgesCatalog(MOCK_BADGE_CATALOG, [
      ...MOCK_EARNED_BADGES,
      {
        badgeId: 'badge-extra-1',
        name: 'Badge Secreta',
        description: 'Conquistada em evento especial.',
        awardedAt: '2026-12-20T00:00:00.000Z',
      },
    ]);

    expect(merged).toHaveLength(3);
    expect(merged[0].id).toBe('badge-earned-1');
    expect(merged[0].unlocked).toBe(true);
    expect(merged[0].awardedAt).toBe('2026-12-15T12:00:00.000Z');
    expect(merged[1].id).toBe('badge-extra-1');
    expect(merged[1].unlocked).toBe(true);
    expect(merged[2].id).toBe('badge-locked-1');
    expect(merged[2].unlocked).toBe(false);
    expect(merged[2].awardedAt).toBeUndefined();
  });

  it('merges cosmetics catalog separating titles and borders with unlock flags', () => {
    const merged = mergeCosmeticsCatalog(3, MOCK_LEVEL.unlockedCosmetics);
    const calouro = merged.titles.find((item) => item.code === 'TITLE_CALOURO');
    const explorador = merged.titles.find((item) => item.code === 'TITLE_EXPLORADOR_SABER');
    const lenda = merged.titles.find((item) => item.code === 'TITLE_LENDA_ESTUDOS');
    const silver = merged.borders.find((item) => item.code === 'BORDER_SILVER');
    const aurora = merged.borders.find((item) => item.code === 'BORDER_AURORA');

    expect(calouro?.unlocked).toBe(true);
    expect(explorador?.unlocked).toBe(true);
    expect(lenda?.unlocked).toBe(false);
    expect(silver?.unlocked).toBe(true);
    expect(aurora?.unlocked).toBe(false);
  });
});

describe('GamificationScreen', () => {
  const pushMock = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseRouter.mockReturnValue({
      push: pushMock,
      replace: jest.fn(),
      back: jest.fn(),
      canGoBack: jest.fn(() => true),
      setParams: jest.fn(),
    } as never);

    mockedGetMyLeague.mockResolvedValue(MOCK_LEAGUE);
    mockedGetMyLeagueHistory.mockResolvedValue(MOCK_HISTORY);
    mockedGetLeagueDivisions.mockResolvedValue(MOCK_DIVISIONS);
    mockedGetMyLevel.mockResolvedValue(MOCK_LEVEL);
    mockedEquipCosmetics.mockImplementation(async (data) => ({
      ...MOCK_LEVEL,
      activeTitle: data.title ?? MOCK_LEVEL.activeTitle,
      activeAvatarBorder: data.avatarBorder ?? MOCK_LEVEL.activeAvatarBorder,
    }));
    mockedGetBadgeCatalog.mockResolvedValue(MOCK_BADGE_CATALOG);
    mockedGetUserBadges.mockResolvedValue(MOCK_EARNED_BADGES);
    mockedGetUserStreak.mockResolvedValue(MOCK_STREAK);
    mockedGetPointsSummary.mockResolvedValue(MOCK_POINTS_SUMMARY);
    mockedGetPointsHistory.mockResolvedValue(MOCK_POINTS_PAGE_0);
  });

  it('navigates to /analytics when tapping Analytics shortcut', async () => {
    const { getByTestId } = renderScreen();
    await waitFor(() => expect(getByTestId('league-summary-card')).toBeTruthy());

    fireEvent.press(getByTestId('open-analytics-button'));
    expect(pushMock).toHaveBeenCalledWith('/analytics');
  });

  it('renders league tab with pool info, divisions, zones, user highlight, and expandables', async () => {
    const { getByTestId, getByText, queryByTestId } = renderScreen();

    await waitFor(() => expect(getByTestId('league-summary-card')).toBeTruthy());

    expect(getByText('Pool #3 (30/30)')).toBeTruthy();
    expect(getByText('Liga Ouro')).toBeTruthy();
    expect(getByText('Recorde: Diamante')).toBeTruthy();
    expect(getByText('Semana 2026-W52')).toBeTruthy();
    expect(getByTestId('league-zone-header-PROMOTION')).toBeTruthy();
    expect(getByTestId('league-zone-header-SAFE')).toBeTruthy();
    expect(getByTestId('league-zone-header-RELEGATION')).toBeTruthy();
    expect(getByText('Você')).toBeTruthy();
    expect(getByTestId('league-row-user-self-1')).toBeTruthy();

    // Expand history
    expect(queryByTestId('league-history-list')).toBeNull();
    fireEvent.press(getByTestId('league-history-toggle'));
    expect(getByTestId('league-history-list')).toBeTruthy();
    expect(getByText('Promovido')).toBeTruthy();

    // Expand divisions
    expect(queryByTestId('league-divisions-list')).toBeNull();
    fireEvent.press(getByTestId('league-divisions-toggle'));
    expect(getByTestId('league-divisions-list')).toBeTruthy();
    expect(getByTestId('league-division-item-BRONZE')).toBeTruthy();
    expect(getByTestId('league-division-item-GOLD')).toBeTruthy();
    expect(getByTestId('league-division-item-MASTER')).toBeTruthy();
  });

  it('shows error card and retries loading league on failure', async () => {
    mockedGetMyLeague.mockRejectedValueOnce(new Error('Network error'));
    const { getByTestId } = renderScreen();

    await waitFor(() => expect(getByTestId('gamification-error-card')).toBeTruthy());

    fireEvent.press(getByTestId('gamification-retry-button'));
    await waitFor(() => expect(getByTestId('league-summary-card')).toBeTruthy());
  });

  it('renders XP & Cosméticos tab, equips unlocked title and border, ignores locked items', async () => {
    const { getByTestId, getByText, authValue } = renderScreen();

    await waitFor(() => expect(getByTestId('league-summary-card')).toBeTruthy());

    fireEvent.press(getByTestId('gamification-tab-level'));
    await waitFor(() => expect(getByTestId('level-summary-card')).toBeTruthy());

    expect(getByTestId('xp-progress-values').props.children).toBe('180 XP / 300 XP');
    expect(getByTestId('xp-progress-percent').props.children).toBe('60%');
    expect(getByText('480 XP')).toBeTruthy();

    // Equip unlocked title
    fireEvent.press(getByTestId('cosmetic-title-TITLE_ESTUDANTE_DEDICADO'));
    await waitFor(() => {
      expect(mockedEquipCosmetics).toHaveBeenCalledWith({
        title: 'TITLE_ESTUDANTE_DEDICADO',
      });
    });
    expect(authValue.refreshUser).toHaveBeenCalled();

    // Equip unlocked border
    fireEvent.press(getByTestId('cosmetic-border-BORDER_SILVER'));
    await waitFor(() => {
      expect(mockedEquipCosmetics).toHaveBeenCalledWith({
        avatarBorder: 'BORDER_SILVER',
      });
    });

    // Attempt to press locked title & border -> should not call equipCosmetics again
    const callsBefore = mockedEquipCosmetics.mock.calls.length;
    const lockedTitle = getByTestId('cosmetic-title-TITLE_LENDA_ESTUDOS');
    const lockedBorder = getByTestId('cosmetic-border-BORDER_AURORA');
    expect(lockedTitle.props.accessibilityState.disabled).toBe(true);
    expect(lockedBorder.props.accessibilityState.disabled).toBe(true);
    fireEvent.press(lockedTitle);
    fireEvent.press(lockedBorder);
    expect(mockedEquipCosmetics).toHaveBeenCalledTimes(callsBefore);
  });

  it('renders Badges tab with filters and unlocked dates vs locked state', async () => {
    const { getByTestId, getByText, queryByTestId } = renderScreen();

    await waitFor(() => expect(getByTestId('league-summary-card')).toBeTruthy());

    fireEvent.press(getByTestId('gamification-tab-badges'));
    await waitFor(() => expect(getByTestId('badges-grid')).toBeTruthy());

    expect(getByTestId('badge-card-badge-earned-1')).toBeTruthy();
    expect(getByTestId('badge-card-badge-locked-1')).toBeTruthy();
    expect(getByText('Conquistada em 15/12/2026')).toBeTruthy();
    expect(getByText('Bloqueada')).toBeTruthy();

    // Filter: Conquistadas
    fireEvent.press(getByTestId('badges-filter-UNLOCKED'));
    expect(getByTestId('badge-card-badge-earned-1')).toBeTruthy();
    expect(queryByTestId('badge-card-badge-locked-1')).toBeNull();

    // Filter: Bloqueadas
    fireEvent.press(getByTestId('badges-filter-LOCKED'));
    expect(queryByTestId('badge-card-badge-earned-1')).toBeNull();
    expect(getByTestId('badge-card-badge-locked-1')).toBeTruthy();

    // Filter: Todas
    fireEvent.press(getByTestId('badges-filter-ALL'));
    expect(getByTestId('badge-card-badge-earned-1')).toBeTruthy();
    expect(getByTestId('badge-card-badge-locked-1')).toBeTruthy();
  });

  it('renders Streaks & Pontos tab with streak stats, points summary, history, and pagination', async () => {
    mockedGetPointsHistory
      .mockResolvedValueOnce(MOCK_POINTS_PAGE_0)
      .mockResolvedValueOnce(MOCK_POINTS_PAGE_1);

    const { getByTestId, getByText, queryByTestId } = renderScreen();

    await waitFor(() => expect(getByTestId('league-summary-card')).toBeTruthy());

    fireEvent.press(getByTestId('gamification-tab-streaks'));
    await waitFor(() => expect(getByTestId('streak-summary-card')).toBeTruthy());

    expect(getByTestId('current-streak-value').props.children).toBe('7 dias');
    expect(getByTestId('longest-streak-value').props.children).toBe('21 dias');
    expect(getByText('Última atividade: 25/12/2026')).toBeTruthy();

    expect(getByTestId('current-points-value').props.children).toBe('145 pts');
    expect(getByTestId('lifetime-points-value').props.children).toBe('1.250 pts');
    expect(getByTestId('points-milestone-label').props.children).toBe('45/100 pts');

    expect(getByText('Check-in')).toBeTruthy();
    expect(getByText('+10 pts')).toBeTruthy();
    expect(getByText('Estorno')).toBeTruthy();
    expect(getByText('Estornado')).toBeTruthy();
    expect(getByText('-10 pts')).toBeTruthy();

    // Load more transactions
    fireEvent.press(getByTestId('load-more-points-button'));
    await waitFor(() => expect(getByTestId('point-tx-tx-3')).toBeTruthy());
    expect(getByText('Desafio')).toBeTruthy();
    expect(getByText('+50 pts')).toBeTruthy();
    expect(mockedGetPointsHistory).toHaveBeenLastCalledWith(1, 20);
    expect(queryByTestId('load-more-points-button')).toBeNull();
  });
});
