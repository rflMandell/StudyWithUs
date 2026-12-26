import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  type ListRenderItem,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import {
  AlertCircle,
  BarChart3,
  Bell,
  BookOpen,
  Flame,
  Moon,
  Plus,
  RefreshCw,
  Sparkles,
  Sun,
  Timer,
  Trophy,
} from 'lucide-react-native';
import type { Checkin, FeedItem } from '@studywithus/shared/types';
import { formatPoints, formatStreak, formatXp } from '@studywithus/shared/utils';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  FeedPostCard,
  ImageLightboxModal,
  InlineComposerCard,
  NativeCameraModal,
  OfflineQueueBanner,
  PostComposerModal,
  SubfeedBar,
} from '@/components/social';
import { Badge, Button, Card, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationContext';
import { useOfflineSync } from '@/context/OfflineSyncContext';
import { usePomodoro } from '@/context/PomodoroContext';
import { type FeedDisplayItem, useFeed } from '@/hooks/useFeed';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';
import { toggleCheckinLike } from '@/services/checkinService';
import type { FeedScope } from '@/services/feedService';
import { formatCountdown } from '@/services/pomodoroService';
import { markDailyGoalCompleted } from '@/services/studyReminderService';
import { syncWidgetSnapshot } from '@/services/widgetSyncService';
import { useTheme } from '@/theme';

interface LightboxState {
  visible: boolean;
  urls: string[];
  index: number;
}

export default function HomeScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ compose?: string; communityId?: string }>();
  const queryClient = useQueryClient();
  const { user, refreshUser } = useAuth();
  const { isDark, colors, radii, spacing, toggleTheme } = useTheme();
  const { unreadCount } = useNotifications();
  const offlineSync = useOfflineSync();
  const pomodoro = usePomodoro();

  const [activeScope, setActiveScope] = useState<FeedScope>('for-you');
  const [hasNewPosts, setHasNewPosts] = useState(false);

  const [composerVisible, setComposerVisible] = useState(false);
  const [composerInitialCommunityId, setComposerInitialCommunityId] = useState<
    string | null
  >(null);
  const [composerImageUri, setComposerImageUri] = useState<string | null>(null);
  const [composerImageFilename, setComposerImageFilename] = useState<string | null>(null);
  const [quickCameraVisible, setQuickCameraVisible] = useState(false);
  const handledComposeParamRef = useRef(false);

  useEffect(() => {
    if (params.compose !== '1' || handledComposeParamRef.current) {
      return;
    }
    handledComposeParamRef.current = true;
    const rawCommunityId =
      typeof params.communityId === 'string' ? params.communityId.trim() : '';
    setComposerInitialCommunityId(rawCommunityId.length > 0 ? rawCommunityId : null);
    setComposerVisible(true);
  }, [params.communityId, params.compose]);

  const [likeOverrides, setLikeOverrides] = useState<
    Record<string, { liked: boolean; count: number }>
  >({});
  const [lightbox, setLightbox] = useState<LightboxState>({
    visible: false,
    urls: [],
    index: 0,
  });

  const feed = useFeed(activeScope);

  const activeCommunity = useMemo(
    () =>
      activeScope === 'for-you'
        ? null
        : feed.communities.find((c) => c.id === activeScope) ?? null,
    [activeScope, feed.communities],
  );

  const latestServerItemId = useMemo(() => {
    const firstServer = feed.items.find((item) => !item.offlineStatus);
    return firstServer?.id ?? null;
  }, [feed.items]);

  const handleRefresh = useCallback(async () => {
    setHasNewPosts(false);
    setLikeOverrides({});
    await feed.refresh();
  }, [feed]);

  useRealtimeSync({
    activeScope,
    latestFeedItemId: latestServerItemId,
    onNewPostsDetected: useCallback(() => {
      setHasNewPosts(true);
    }, []),
    onForegroundSync: useCallback(() => {
      void feed.refresh();
    }, [feed]),
  });

  const handleSelectScope = useCallback((nextScope: FeedScope) => {
    setActiveScope(nextScope);
    setHasNewPosts(false);
  }, []);

  const handleOpenComposer = useCallback((uri?: string | null, filename?: string | null) => {
    setComposerInitialCommunityId(null);
    setComposerImageUri(uri ?? null);
    setComposerImageFilename(filename ?? null);
    setComposerVisible(true);
  }, []);

  const handleQuickGallery = useCallback(async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Permissão necessária',
          'Permita o acesso à galeria para anexar uma foto no seu check-in.',
        );
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.9,
        allowsEditing: false,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        handleOpenComposer(result.assets[0].uri, result.assets[0].fileName ?? undefined);
      }
    } catch {
      Alert.alert('Erro ao abrir galeria', 'Não foi possível selecionar uma imagem.');
    }
  }, [handleOpenComposer]);

  const handleQuickCameraPhoto = useCallback(
    (uri: string, filename?: string) => {
      setQuickCameraVisible(false);
      handleOpenComposer(uri, filename);
    },
    [handleOpenComposer],
  );

  const handlePublished = useCallback(
    (checkin: Checkin) => {
      const optimisticFromServer: FeedItem = {
        id: checkin.id,
        userId: checkin.userId,
        authorUsername: checkin.authorUsername ?? user?.username,
        authorName: checkin.authorName ?? user?.name,
        authorAvatarUrl: checkin.authorAvatarUrl ?? user?.avatarUrl ?? null,
        authorLevel: checkin.authorLevel ?? user?.level,
        authorTitle: checkin.authorTitle ?? user?.activeTitle,
        authorAvatarBorder: checkin.authorAvatarBorder ?? user?.activeAvatarBorder,
        communityId: checkin.communityId ?? null,
        communityName: checkin.communityName ?? activeCommunity?.name ?? null,
        caption: checkin.caption ?? '',
        mediaKeys: checkin.mediaKeys ?? [],
        mediaUrls: checkin.mediaUrls ?? [],
        commentsCount: checkin.commentsCount ?? 0,
        likesCount: checkin.likesCount ?? 0,
        likedByCurrentUser: checkin.likedByCurrentUser ?? false,
        countsAsCheckin: checkin.countsAsCheckin ?? true,
        createdAt: checkin.createdAt,
      };
      feed.prependServerItem(optimisticFromServer);
      void queryClient.invalidateQueries({ queryKey: ['feed'] });
      if (checkin.countsAsCheckin !== false) {
        const nextStreak = (user?.currentStreak ?? 0) + 1;
        void refreshUser();
        void markDailyGoalCompleted({ currentStreak: nextStreak }).catch(() => undefined);
        void syncWidgetSnapshot({
          userName: user?.name ?? 'Estudante',
          currentStreak: nextStreak,
          longestStreak: user?.longestStreak ?? 0,
          todayStudyMinutes: pomodoro.todayStudyMinutes,
          completedToday: true,
        }).catch(() => undefined);
      }
      setHasNewPosts(false);
    },
    [
      activeCommunity?.name,
      feed,
      pomodoro.todayStudyMinutes,
      queryClient,
      refreshUser,
      user,
    ],
  );

  const handleToggleLike = useCallback(
    async (item: FeedItem) => {
      if (item.id.startsWith('offline-')) {
        return;
      }

      const currentOverride = likeOverrides[item.id];
      const prevLiked = currentOverride?.liked ?? Boolean(item.likedByCurrentUser);
      const prevCount = currentOverride?.count ?? (item.likesCount ?? 0);
      const nextLiked = !prevLiked;
      const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));

      setLikeOverrides((prev) => ({
        ...prev,
        [item.id]: { liked: nextLiked, count: nextCount },
      }));

      if (!offlineSync.isOnline) {
        offlineSync.enqueuePostLike({
          checkinId: item.id,
          desiredLiked: nextLiked,
        });
        return;
      }

      try {
        const res = await toggleCheckinLike(item.id);
        setLikeOverrides((prev) => ({
          ...prev,
          [item.id]: { liked: res.liked, count: res.likesCount },
        }));
      } catch (err) {
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (!status) {
          offlineSync.enqueuePostLike({
            checkinId: item.id,
            desiredLiked: nextLiked,
          });
          return;
        }
        setLikeOverrides((prev) => ({
          ...prev,
          [item.id]: { liked: prevLiked, count: prevCount },
        }));
      }
    },
    [likeOverrides, offlineSync],
  );

  const handlePressPost = useCallback(
    (postId: string) => {
      if (postId.startsWith('offline-')) {
        return;
      }
      router.push(`/posts/${encodeURIComponent(postId)}` as Href);
    },
    [router],
  );

  const handlePressAuthor = useCallback(
    (usernameOrId: string) => {
      router.push(`/u/${encodeURIComponent(usernameOrId)}` as Href);
    },
    [router],
  );

  const handlePressCommunity = useCallback(
    (communityId: string) => {
      router.push(`/communities/${encodeURIComponent(communityId)}` as Href);
    },
    [router],
  );

  const handlePressImage = useCallback((urls: string[], index: number) => {
    setLightbox({ visible: true, urls, index });
  }, []);

  const handleLoadMore = useCallback(() => {
    if (feed.hasMore && !feed.isFetchingNextPage && !feed.isLoading) {
      void feed.fetchNextPage();
    }
  }, [feed]);

  const draft = offlineSync.loadDraft();
  const hasDraft = Boolean(draft && (draft.caption.trim().length > 0 || draft.localMediaUri));

  const subtitle =
    user?.course || user?.institution || 'Pronto para sua próxima sessão de estudo?';

  const renderItem: ListRenderItem<FeedDisplayItem> = useCallback(
    ({ item }) => {
      const override = likeOverrides[item.id];
      const displayItem: FeedDisplayItem = override
        ? {
            ...item,
            likedByCurrentUser: override.liked,
            likesCount: override.count,
          }
        : item;

      return (
        <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.md }}>
          <FeedPostCard
            item={displayItem}
            offlineStatus={displayItem.offlineStatus}
            offlineError={displayItem.offlineError}
            onPressPost={handlePressPost}
            onPressAuthor={handlePressAuthor}
            onPressCommunity={handlePressCommunity}
            onPressImage={handlePressImage}
            onToggleLike={(target) => {
              void handleToggleLike(target);
            }}
            onRetryOffline={
              displayItem.offlineActionId
                ? () => {
                    void offlineSync.retryAction(displayItem.offlineActionId!);
                  }
                : undefined
            }
          />
        </View>
      );
    },
    [
      handlePressAuthor,
      handlePressCommunity,
      handlePressImage,
      handlePressPost,
      handleToggleLike,
      likeOverrides,
      offlineSync,
      spacing.lg,
      spacing.md,
    ],
  );

  const listHeader = (
    <View style={[styles.headerContainer, { paddingHorizontal: spacing.lg, gap: spacing.md }]}>
      {/* Compact Greeting & Metrics Header */}
      <View style={[styles.headerRow, { gap: spacing.md }]}>
        <View style={styles.headerText}>
          <Badge
            label="StudyWithUs"
            variant="primary"
            icon={<BookOpen size={12} color={colors.primary} />}
          />
          <Text variant="h1" style={{ marginTop: spacing.xs }}>
            {`Olá, ${user?.name ?? 'estudante'}`}
          </Text>
          <Text variant="caption" numberOfLines={1}>
            {subtitle}
          </Text>
        </View>

        <View style={[styles.headerActions, { gap: spacing.sm }]}>
          <Pressable
            testID="notifications-button"
            accessibilityRole="button"
            accessibilityLabel={
              unreadCount > 0
                ? `Notificações, ${unreadCount} não lidas`
                : 'Notificações'
            }
            onPress={() => router.push('/notifications' as Href)}
            style={({ pressed }) => [
              styles.iconToggle,
              {
                backgroundColor: colors.bgCard,
                borderColor: colors.border,
                borderRadius: radii.pill,
                opacity: pressed ? 0.8 : 1,
                transform: [{ scale: pressed ? 0.95 : 1 }],
              },
            ]}
          >
            <Bell size={20} color={colors.primary} />
            {unreadCount > 0 ? (
              <View
                testID="notifications-badge"
                style={[
                  styles.unreadBadge,
                  {
                    backgroundColor: colors.danger,
                    borderColor: colors.bgCard,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <Text variant="caption" color="#ffffff" style={styles.unreadBadgeText}>
                  {unreadCount > 99 ? '99+' : String(unreadCount)}
                </Text>
              </View>
            ) : null}
          </Pressable>

          <Pressable
            testID="theme-toggle-button"
            accessibilityRole="button"
            accessibilityLabel="Alternar tema claro e escuro"
            onPress={toggleTheme}
            style={({ pressed }) => [
              styles.iconToggle,
              {
                backgroundColor: colors.bgCard,
                borderColor: colors.border,
                borderRadius: radii.pill,
                opacity: pressed ? 0.8 : 1,
                transform: [{ scale: pressed ? 0.95 : 1 }],
              },
            ]}
          >
            {isDark ? (
              <Sun size={20} color={colors.primary} />
            ) : (
              <Moon size={20} color={colors.primary} />
            )}
          </Pressable>
        </View>
      </View>

      {/* Metrics Strip */}
      <View style={[styles.metricsRow, { gap: spacing.sm }]}>
        <Pressable
          testID="metric-streak-pill"
          accessibilityRole="button"
          accessibilityLabel="Abrir ligas e conquistas"
          onPress={() => router.push('/(tabs)/gamification' as Href)}
          style={({ pressed }) => [
            styles.metricPill,
            {
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
              borderRadius: radii.pill,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Flame size={14} color={colors.warningText} />
          <Text variant="caption" style={styles.metricValue}>
            {formatStreak(user?.currentStreak ?? 0)}
          </Text>
        </Pressable>

        <Pressable
          testID="metric-points-pill"
          accessibilityRole="button"
          accessibilityLabel="Ver pontuação nas ligas"
          onPress={() => router.push('/(tabs)/gamification' as Href)}
          style={({ pressed }) => [
            styles.metricPill,
            {
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
              borderRadius: radii.pill,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Trophy size={14} color={colors.primary} />
          <Text variant="caption" style={styles.metricValue}>
            {formatPoints(user?.lifetimePoints ?? 0)}
          </Text>
        </Pressable>

        <Pressable
          testID="metric-xp-pill"
          accessibilityRole="button"
          accessibilityLabel="Ver experiência e cosméticos"
          onPress={() => router.push('/(tabs)/gamification' as Href)}
          style={({ pressed }) => [
            styles.metricPill,
            {
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
              borderRadius: radii.pill,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Sparkles size={14} color={colors.lilac} />
          <Text variant="caption" style={styles.metricValue}>
            {formatXp(user?.totalXp ?? 0)}
          </Text>
        </Pressable>

        <Pressable
          testID="metric-analytics-pill"
          accessibilityRole="button"
          accessibilityLabel="Abrir analytics de estudo"
          onPress={() => router.push('/analytics' as Href)}
          style={({ pressed }) => [
            styles.metricPill,
            {
              backgroundColor: colors.primaryLight,
              borderColor: colors.borderStrong,
              borderRadius: radii.pill,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <BarChart3 size={14} color={colors.primary} />
          <Text variant="caption" color={colors.primary} style={styles.metricValue}>
            Analytics
          </Text>
        </Pressable>

        <Pressable
          testID="metric-pomodoro-pill"
          accessibilityRole="button"
          accessibilityLabel={
            pomodoro.state.status === 'running'
              ? `Abrir Pomodoro, ${pomodoro.state.phase === 'focus' ? 'Foco' : 'Pausa'} ${formatCountdown(pomodoro.remainingSeconds)}`
              : 'Abrir Pomodoro de estudo'
          }
          onPress={() => router.push('/pomodoro' as Href)}
          style={({ pressed }) => [
            styles.metricPill,
            {
              backgroundColor:
                pomodoro.state.status === 'running'
                  ? colors.primarySolid
                  : colors.primaryLight,
              borderColor:
                pomodoro.state.status === 'running'
                  ? colors.primarySolid
                  : colors.borderStrong,
              borderRadius: radii.pill,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Timer
            size={14}
            color={
              pomodoro.state.status === 'running'
                ? colors.textInverse
                : colors.primary
            }
          />
          <Text
            variant="caption"
            color={
              pomodoro.state.status === 'running'
                ? colors.textInverse
                : colors.primary
            }
            style={styles.metricValue}
          >
            {pomodoro.state.status === 'running'
              ? `${pomodoro.state.phase === 'focus' ? 'Foco' : 'Pausa'} ${formatCountdown(pomodoro.remainingSeconds)}`
              : 'Pomodoro'}
          </Text>
        </Pressable>
      </View>

      {/* Subfeed Tabs */}
      <SubfeedBar
        communities={feed.communities}
        activeScope={activeScope}
        onSelectScope={handleSelectScope}
      />

      {/* Offline Queue Status Banner */}
      <OfflineQueueBanner />

      {/* New Posts Realtime Banner */}
      {hasNewPosts ? (
        <Pressable
          testID="new-posts-banner"
          accessibilityRole="button"
          accessibilityLabel="Você possui novos posts! Atualizar feed"
          onPress={() => {
            void handleRefresh();
          }}
          style={({ pressed }) => [
            styles.newPostsBanner,
            {
              backgroundColor: colors.primarySolid,
              borderRadius: radii.pill,
              paddingVertical: spacing.sm,
              paddingHorizontal: spacing.lg,
              opacity: pressed ? 0.9 : 1,
            },
          ]}
        >
          <RefreshCw size={14} color="#ffffff" />
          <Text variant="label" color="#ffffff">
            Você possui novos posts! Atualizar feed
          </Text>
        </Pressable>
      ) : null}

      {/* Inline Composer Card */}
      <InlineComposerCard
        communityName={activeCommunity?.name ?? null}
        userName={user?.name ?? null}
        hasDraft={hasDraft}
        onOpenComposer={() => handleOpenComposer()}
        onOpenCamera={() => setQuickCameraVisible(true)}
        onPickGallery={() => {
          void handleQuickGallery();
        }}
      />
    </View>
  );

  const listEmpty = feed.isLoading ? (
    <View style={[styles.stateBox, { paddingHorizontal: spacing.lg, gap: spacing.sm }]}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text variant="bodyMuted">Carregando feed...</Text>
    </View>
  ) : feed.isError ? (
    <View style={{ paddingHorizontal: spacing.lg }}>
      <Card
        variant="secondary"
        style={[
          styles.errorCard,
          {
            backgroundColor: colors.dangerLight,
            borderColor: colors.dangerBorder,
            gap: spacing.sm,
          },
        ]}
      >
        <AlertCircle size={24} color={colors.danger} />
        <Text variant="label" color={colors.dangerText}>
          Não foi possível carregar o feed
        </Text>
        <Text variant="caption" color={colors.dangerText} style={styles.centeredText}>
          Verifique sua conexão e tente novamente.
        </Text>
        <Button
          testID="feed-retry-button"
          title="Tentar novamente"
          variant="primary"
          size="sm"
          onPress={() => {
            void handleRefresh();
          }}
        />
      </Card>
    </View>
  ) : (
    <View style={{ paddingHorizontal: spacing.lg }}>
      <Card variant="secondary" style={[styles.emptyCard, { gap: spacing.sm }]}>
        <Text variant="h3" style={styles.centeredText}>
          Nenhuma atividade por aqui ainda
        </Text>
        <Text variant="bodyMuted" style={styles.centeredText}>
          Publique o primeiro check-in de estudo para inaugurar este feed!
        </Text>
        <Button
          testID="empty-feed-compose-button"
          title="Criar check-in"
          variant="primary"
          size="sm"
          onPress={() => handleOpenComposer()}
        />
      </Card>
    </View>
  );

  const listFooter =
    feed.items.length > 0 ? (
      <View style={[styles.footerBox, { paddingHorizontal: spacing.lg }]}>
        {feed.isFetchingNextPage ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : feed.hasMore ? (
          <Button
            testID="load-more-feed-button"
            title="Carregar mais atividades"
            variant="secondary"
            size="sm"
            onPress={handleLoadMore}
          />
        ) : (
          <Text variant="caption" style={styles.centeredText}>
            Você chegou ao fim do feed.
          </Text>
        )}
      </View>
    ) : null;

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.safeArea, { backgroundColor: colors.bgMain }]}
    >
      <FlatList
        testID="feed-list"
        data={feed.items}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        ListFooterComponent={listFooter}
        contentContainerStyle={{ paddingTop: spacing.md, paddingBottom: spacing['3xl'] + 48 }}
        onEndReachedThreshold={0.4}
        onEndReached={handleLoadMore}
        refreshControl={
          <RefreshControl
            refreshing={feed.isRefreshing}
            onRefresh={() => {
              void handleRefresh();
            }}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      />

      {/* Quick Floating Action Button */}
      <Pressable
        testID="feed-fab-compose"
        accessibilityRole="button"
        accessibilityLabel="Criar novo check-in"
        onPress={() => handleOpenComposer()}
        style={({ pressed }) => [
          styles.fab,
          {
            backgroundColor: colors.primarySolid,
            borderRadius: radii.pill,
            opacity: pressed ? 0.9 : 1,
            transform: [{ scale: pressed ? 0.94 : 1 }],
          },
        ]}
      >
        <Plus size={24} color="#ffffff" />
      </Pressable>

      {/* Post Composer Modal */}
      <PostComposerModal
        visible={composerVisible}
        communities={feed.communities}
        initialCommunityId={composerInitialCommunityId ?? activeCommunity?.id ?? null}
        initialImageUri={composerImageUri}
        initialImageFilename={composerImageFilename}
        onClose={() => {
          setComposerVisible(false);
          setComposerInitialCommunityId(null);
          setComposerImageUri(null);
          setComposerImageFilename(null);
        }}
        onPublished={handlePublished}
        onQueuedOffline={() => {
          setComposerVisible(false);
          setComposerInitialCommunityId(null);
          setComposerImageUri(null);
          setComposerImageFilename(null);
        }}
      />

      {/* Quick Native Camera Modal */}
      <NativeCameraModal
        visible={quickCameraVisible}
        onClose={() => setQuickCameraVisible(false)}
        onPhotoSelected={handleQuickCameraPhoto}
      />

      {/* Fullscreen Image Lightbox */}
      <ImageLightboxModal
        visible={lightbox.visible}
        imageUrls={lightbox.urls}
        initialIndex={lightbox.index}
        onClose={() => setLightbox((prev) => ({ ...prev, visible: false }))}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerContainer: {
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  headerText: {
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconToggle: {
    width: 44,
    height: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 12,
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  metricPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
  },
  metricValue: {
    fontWeight: '600',
  },
  newPostsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    alignSelf: 'center',
  },
  stateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  errorCard: {
    alignItems: 'center',
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  centeredText: {
    textAlign: 'center',
  },
  footerBox: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#5b21b6',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
});
