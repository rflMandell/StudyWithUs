import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { type Href, useRouter } from 'expo-router';
import { AlertCircle, BarChart3, Trophy } from 'lucide-react-native';
import type {
  BadgeCatalogItem,
  EquipCosmeticData,
  LeagueDivisionInfo,
  LeagueHistoryEntry,
  LeagueView,
  PointTransaction,
  UserBadge,
  UserLevel,
  UserPointsSummary,
  UserStreak,
} from '@studywithus/shared/types';

import {
  BadgesShowcase,
  LeagueLeaderboardCard,
  LevelCosmeticsCard,
  StreakAndPointsCard,
} from '@/components/gamification';
import { Button, Card, ScreenContainer, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useSubscription } from '@/context/SubscriptionContext';
import {
  equipCosmetics,
  getBadgeCatalog,
  getLeagueDivisions,
  getMyLeague,
  getMyLeagueHistory,
  getMyLevel,
  getPointsHistory,
  getPointsSummary,
  getUserBadges,
  getUserStreak,
} from '@/services/gamificationService';
import { useTheme } from '@/theme';

export type GamificationTabId = 'leagues' | 'level' | 'badges' | 'streaks';

const TABS: Array<{ id: GamificationTabId; label: string }> = [
  { id: 'leagues', label: 'Ligas' },
  { id: 'level', label: 'XP & Cosméticos' },
  { id: 'badges', label: 'Badges' },
  { id: 'streaks', label: 'Streaks & Pontos' },
];

const POINTS_PAGE_SIZE = 20;

export default function GamificationScreen() {
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const { isPremium } = useSubscription();
  const { colors, radii, spacing, typography } = useTheme();
  const mountedRef = useRef(true);

  const [activeTab, setActiveTab] = useState<GamificationTabId>('leagues');
  const [refreshing, setRefreshing] = useState(false);

  const [loadingTab, setLoadingTab] = useState<Record<GamificationTabId, boolean>>({
    leagues: false,
    level: false,
    badges: false,
    streaks: false,
  });
  const [errorTab, setErrorTab] = useState<Record<GamificationTabId, string | null>>({
    leagues: null,
    level: null,
    badges: null,
    streaks: null,
  });
  const loadedTabsRef = useRef<Set<GamificationTabId>>(new Set());

  // Leagues state
  const [league, setLeague] = useState<LeagueView | null>(null);
  const [leagueHistory, setLeagueHistory] = useState<LeagueHistoryEntry[]>([]);
  const [divisions, setDivisions] = useState<LeagueDivisionInfo[]>([]);

  // Level & cosmetics state
  const [userLevel, setUserLevel] = useState<UserLevel | null>(null);
  const [isEquipping, setIsEquipping] = useState(false);

  // Badges state
  const [badgeCatalog, setBadgeCatalog] = useState<BadgeCatalogItem[]>([]);
  const [earnedBadges, setEarnedBadges] = useState<UserBadge[]>([]);

  // Streaks & points state
  const [streak, setStreak] = useState<UserStreak | null>(null);
  const [pointsSummary, setPointsSummary] = useState<UserPointsSummary | null>(null);
  const [transactions, setTransactions] = useState<PointTransaction[]>([]);
  const [pointsPage, setPointsPage] = useState(0);
  const [pointsHasNext, setPointsHasNext] = useState(false);
  const [loadingMorePoints, setLoadingMorePoints] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadTabData = useCallback(
    async (tab: GamificationTabId, options?: { silent?: boolean }) => {
      if (!options?.silent) {
        setLoadingTab((prev) => ({ ...prev, [tab]: true }));
      }
      setErrorTab((prev) => ({ ...prev, [tab]: null }));

      try {
        if (tab === 'leagues') {
          const [leagueData, historyData, divisionsData] = await Promise.all([
            getMyLeague(),
            getMyLeagueHistory().catch(() => [] as LeagueHistoryEntry[]),
            getLeagueDivisions().catch(() => [] as LeagueDivisionInfo[]),
          ]);
          if (!mountedRef.current) return;
          setLeague(leagueData);
          setLeagueHistory(historyData);
          setDivisions(divisionsData);
        } else if (tab === 'level') {
          const levelData = await getMyLevel();
          if (!mountedRef.current) return;
          setUserLevel(levelData);
        } else if (tab === 'badges') {
          const [catalogData, earnedData] = await Promise.all([
            getBadgeCatalog(),
            user?.id ? getUserBadges(user.id) : Promise.resolve([] as UserBadge[]),
          ]);
          if (!mountedRef.current) return;
          setBadgeCatalog(catalogData);
          setEarnedBadges(earnedData);
        } else if (tab === 'streaks') {
          const [streakData, summaryData, historyData] = await Promise.all([
            getUserStreak(),
            getPointsSummary(),
            getPointsHistory(0, POINTS_PAGE_SIZE),
          ]);
          if (!mountedRef.current) return;
          setStreak(streakData);
          setPointsSummary(summaryData);
          setTransactions(historyData.content);
          setPointsPage(historyData.page);
          setPointsHasNext(historyData.hasNext);
        }

        loadedTabsRef.current.add(tab);
      } catch {
        if (!mountedRef.current) return;
        const message =
          tab === 'leagues'
            ? 'Não foi possível carregar sua liga semanal.'
            : tab === 'level'
              ? 'Não foi possível carregar seu nível e cosméticos.'
              : tab === 'badges'
                ? 'Não foi possível carregar as badges.'
                : 'Não foi possível carregar sua sequência e pontos.';
        setErrorTab((prev) => ({ ...prev, [tab]: message }));
      } finally {
        if (mountedRef.current && !options?.silent) {
          setLoadingTab((prev) => ({ ...prev, [tab]: false }));
        }
      }
    },
    [user?.id]
  );

  useEffect(() => {
    if (!loadedTabsRef.current.has(activeTab)) {
      void loadTabData(activeTab);
    }
  }, [activeTab, loadTabData]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadTabData(activeTab, { silent: true });
    } finally {
      if (mountedRef.current) {
        setRefreshing(false);
      }
    }
  }, [activeTab, loadTabData]);

  const handleEquipCosmetic = useCallback(
    async (data: EquipCosmeticData) => {
      if (isEquipping) {
        return;
      }
      setIsEquipping(true);
      try {
        const updatedLevel = await equipCosmetics(data);
        if (mountedRef.current) {
          setUserLevel(updatedLevel);
        }
        try {
          await refreshUser();
        } catch {
          // Keep updated level state even if background user refresh fails.
        }
      } catch {
        Alert.alert(
          'Erro ao equipar',
          'Não foi possível atualizar seu cosmético agora. Tente novamente.'
        );
      } finally {
        if (mountedRef.current) {
          setIsEquipping(false);
        }
      }
    },
    [isEquipping, refreshUser]
  );

  const handleLoadMorePoints = useCallback(async () => {
    if (loadingMorePoints || !pointsHasNext) {
      return;
    }
    setLoadingMorePoints(true);
    try {
      const nextPage = await getPointsHistory(pointsPage + 1, POINTS_PAGE_SIZE);
      if (!mountedRef.current) return;
      setTransactions((prev) => {
        const existingIds = new Set(prev.map((item) => item.id));
        const uniqueNew = nextPage.content.filter((item) => !existingIds.has(item.id));
        return [...prev, ...uniqueNew];
      });
      setPointsPage(nextPage.page);
      setPointsHasNext(nextPage.hasNext);
    } catch {
      Alert.alert(
        'Erro ao carregar histórico',
        'Não foi possível carregar mais movimentações de pontos.'
      );
    } finally {
      if (mountedRef.current) {
        setLoadingMorePoints(false);
      }
    }
  }, [loadingMorePoints, pointsHasNext, pointsPage]);

  const handleOpenAnalytics = useCallback(() => {
    router.push('/analytics' as Href);
  }, [router]);

  const isLoading = loadingTab[activeTab];
  const currentError = errorTab[activeTab];

  return (
    <ScreenContainer
      scrollViewProps={{
        refreshControl: (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void handleRefresh();
            }}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        ),
      }}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="h1">Ligas & Conquistas</Text>
          <Text variant="bodyMuted">
            Acompanhe sua evolução, cosméticos e recompensas
          </Text>
        </View>
        <Button
          title="Analytics"
          variant="secondary"
          size="sm"
          leftIcon={<BarChart3 size={15} color={colors.primary} />}
          onPress={handleOpenAnalytics}
          testID="open-analytics-button"
        />
      </View>

      {/* Segmented Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          styles.tabsContainer,
          {
            backgroundColor: colors.bgSecondary,
            borderColor: colors.border,
            borderRadius: radii.md,
            padding: spacing.xs,
            gap: spacing.xs,
          },
        ]}
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setActiveTab(tab.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              testID={`gamification-tab-${tab.id}`}
              style={[
                styles.tabButton,
                {
                  backgroundColor: isActive ? colors.bgCard : 'transparent',
                  borderColor: isActive ? colors.borderStrong : 'transparent',
                  borderRadius: radii.sm,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                style={{
                  color: isActive ? colors.primary : colors.textMuted,
                  fontFamily: isActive
                    ? typography.families.sansSemiBold
                    : typography.families.sansMedium,
                  fontSize: typography.sizes.xs,
                }}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Tab Content */}
      {isLoading ? (
        <View style={styles.loadingState} testID="gamification-loading">
          <ActivityIndicator size="large" color={colors.primary} />
          <Text variant="bodyMuted">Carregando...</Text>
        </View>
      ) : currentError ? (
        <Card variant="default" testID="gamification-error-card">
          <View style={styles.errorBox}>
            <AlertCircle size={28} color={colors.danger} />
            <Text variant="label" style={{ textAlign: 'center' }}>
              {currentError}
            </Text>
            <Button
              title="Tentar novamente"
              variant="secondary"
              onPress={() => {
                void loadTabData(activeTab);
              }}
              testID="gamification-retry-button"
            />
          </View>
        </Card>
      ) : activeTab === 'leagues' ? (
        league ? (
          <LeagueLeaderboardCard
            league={league}
            history={leagueHistory}
            divisions={divisions}
            currentUserId={user?.id}
          />
        ) : (
          <Card variant="default" testID="gamification-leagues-empty">
            <View style={styles.emptyBox}>
              <Trophy size={28} color={colors.textMuted} />
              <Text variant="label">Você ainda não está em uma liga esta semana.</Text>
              <Text variant="caption" style={{ textAlign: 'center' }}>
                Faça seu primeiro check-in para entrar em um pool semanal e disputar a promoção.
              </Text>
            </View>
          </Card>
        )
      ) : activeTab === 'level' ? (
        userLevel ? (
          <LevelCosmeticsCard
            userLevel={userLevel}
            userName={user?.name}
            avatarUrl={user?.avatarUrl}
            isEquipping={isEquipping}
            isPremium={isPremium}
            onOpenPaywall={() => router.push('/paywall?source=cosmetics' as Href)}
            onEquip={handleEquipCosmetic}
          />
        ) : (
          <Card variant="default" testID="gamification-level-empty">
            <View style={styles.emptyBox}>
              <Text variant="label">Dados de nível indisponíveis.</Text>
            </View>
          </Card>
        )
      ) : activeTab === 'badges' ? (
        <BadgesShowcase catalog={badgeCatalog} earned={earnedBadges} />
      ) : (
        <StreakAndPointsCard
          streak={streak}
          pointsSummary={pointsSummary}
          transactions={transactions}
          hasNext={pointsHasNext}
          loadingMore={loadingMorePoints}
          onLoadMore={() => {
            void handleLoadMorePoints();
          }}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  tabsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    minWidth: '100%',
  },
  tabButton: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingState: {
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  errorBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    gap: 12,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    gap: 8,
  },
});
