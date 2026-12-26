import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type Href, useRouter } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Bell,
  BellOff,
  CheckCheck,
  Flame,
  Heart,
  MessageCircle,
  Settings,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react-native';
import type { InAppNotification } from '@studywithus/shared/types';

import { Badge, Button, Card, Text } from '@/components/ui';
import { useNotifications } from '@/context/NotificationContext';
import { extractApiError } from '@/services/authService';
import {
  isNotificationUnread,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  resolveInAppNotificationRoute,
} from '@/services/notificationService';
import { useTheme } from '@/theme';

type FilterMode = 'all' | 'unread';

const PAGE_SIZE = 20;

function formatRelativeDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);
  if (diffMinutes < 1) {
    return 'agora';
  }
  if (diffMinutes < 60) {
    return `${diffMinutes} min`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours} h`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) {
    return `${diffDays} d`;
  }
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

export default function NotificationsScreen() {
  const router = useRouter();
  const { colors, radii, spacing } = useTheme();
  const { decrementUnread, clearUnread, refreshUnreadCount } = useNotifications();

  const [filter, setFilter] = useState<FilterMode>('all');
  const [items, setItems] = useState<InAppNotification[]>([]);
  const [page, setPage] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPage = useCallback(
    async (
      targetPage: number,
      targetFilter: FilterMode,
      mode: 'initial' | 'refresh' | 'more',
    ) => {
      if (mode === 'initial') {
        setLoading(true);
      } else if (mode === 'refresh') {
        setRefreshing(true);
      } else {
        setLoadingMore(true);
      }
      setError(null);

      try {
        const response = await listNotifications(
          targetPage,
          PAGE_SIZE,
          targetFilter === 'unread',
        );
        const content = Array.isArray(response.content) ? response.content : [];
        setItems((prev) => (targetPage === 0 ? content : [...prev, ...content]));
        setPage(response.page ?? targetPage);
        setHasNext(Boolean(response.hasNext));
      } catch (err) {
        const extracted = extractApiError(
          err,
          'Não foi possível carregar as notificações.',
        );
        setError(extracted.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadPage(0, filter, 'initial');
  }, [filter, loadPage]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)' as Href);
    }
  };

  const handleRefresh = () => {
    void Promise.all([loadPage(0, filter, 'refresh'), refreshUnreadCount()]);
  };

  const handleLoadMore = () => {
    if (loadingMore || !hasNext) {
      return;
    }
    void loadPage(page + 1, filter, 'more');
  };

  const handleMarkAllRead = async () => {
    if (markingAll) {
      return;
    }
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        filter === 'unread'
          ? []
          : prev.map((item) => ({
              ...item,
              read: true,
              readAt: item.readAt ?? nowIso,
            })),
      );
      if (filter === 'unread') {
        setHasNext(false);
      }
      clearUnread();
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível marcar todas como lidas.',
      );
      setError(extracted.message);
    } finally {
      setMarkingAll(false);
    }
  };

  const handlePressNotification = async (item: InAppNotification) => {
    const wasUnread = isNotificationUnread(item);
    if (wasUnread) {
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        filter === 'unread'
          ? prev.filter((n) => n.id !== item.id)
          : prev.map((n) =>
              n.id === item.id ? { ...n, read: true, readAt: n.readAt ?? nowIso } : n,
            ),
      );
      decrementUnread();
      try {
        await markNotificationRead(item.id);
      } catch {
        // Optimistic update remains best-effort; refresh count safely later.
      }
    }

    const route = resolveInAppNotificationRoute(item);
    if (route) {
      router.push(route as Href);
    }
  };

  const renderIcon = (item: InAppNotification) => {
    const refType = (item.referenceType ?? '').toUpperCase();
    const type = (item.type ?? '').toUpperCase();
    const iconColor = colors.primary;

    if (type.includes('LIKE')) {
      return <Heart size={18} color={colors.danger} />;
    }
    if (refType === 'COMMENT' || type.includes('COMMENT')) {
      return <MessageCircle size={18} color={iconColor} />;
    }
    if (refType === 'FOLLOW_REQUEST' || refType === 'USER' || type.includes('FOLLOW')) {
      return <UserPlus size={18} color={iconColor} />;
    }
    if (refType === 'COMMUNITY' || type.includes('INVIT')) {
      return <Users size={18} color={iconColor} />;
    }
    if (refType === 'BADGE' || type.includes('BADGE')) {
      return <Award size={18} color={colors.warningText} />;
    }
    if (type === 'STREAK_RISK' || type.includes('STREAK')) {
      return <Flame size={18} color={colors.warningText} />;
    }
    if (refType === 'CHALLENGE' || refType === 'LEAGUE_SEASON' || type.includes('RANK')) {
      return <Trophy size={18} color={iconColor} />;
    }
    return <Bell size={18} color={iconColor} />;
  };

  const hasUnreadVisible = items.some(isNotificationUnread);

  return (
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      style={[styles.safeArea, { backgroundColor: colors.bgMain }]}
    >
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <View style={styles.headerLeft}>
          <Pressable
            testID="notifications-back-button"
            accessibilityRole="button"
            accessibilityLabel="Voltar"
            onPress={handleBack}
            style={[
              styles.iconButton,
              { backgroundColor: colors.bgSecondary, borderRadius: radii.pill },
            ]}
          >
            <ArrowLeft size={20} color={colors.textMain} />
          </Pressable>
          <Text variant="h2">Notificações</Text>
        </View>

        <Pressable
          testID="notifications-preferences-button"
          accessibilityRole="button"
          accessibilityLabel="Preferências de notificações"
          onPress={() => router.push('/(tabs)/settings' as Href)}
          style={[
            styles.iconButton,
            { backgroundColor: colors.bgSecondary, borderRadius: radii.pill },
          ]}
        >
          <Settings size={18} color={colors.textMain} />
        </Pressable>
      </View>

      {/* Filters & Mark All */}
      <View
        style={[
          styles.toolbar,
          {
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
            gap: spacing.sm,
          },
        ]}
      >
        <View
          style={[
            styles.filterRow,
            {
              backgroundColor: colors.bgSecondary,
              borderColor: colors.border,
              borderRadius: radii.md,
              padding: 4,
              gap: 4,
            },
          ]}
        >
          {(['all', 'unread'] as const).map((mode) => {
            const active = filter === mode;
            return (
              <Pressable
                key={mode}
                testID={`notifications-filter-${mode}`}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setFilter(mode)}
                style={[
                  styles.filterTab,
                  {
                    backgroundColor: active ? colors.bgCard : 'transparent',
                    borderRadius: radii.sm,
                    paddingVertical: spacing.xs + 2,
                    paddingHorizontal: spacing.md,
                  },
                ]}
              >
                <Text
                  variant="label"
                  color={active ? colors.primary : colors.textMuted}
                  style={{ fontSize: 13 }}
                >
                  {mode === 'all' ? 'Todas' : 'Não lidas'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Button
          testID="mark-all-read-button"
          title="Marcar todas como lidas"
          variant="ghost"
          size="sm"
          loading={markingAll}
          disabled={loading || (!hasUnreadVisible && filter === 'all')}
          leftIcon={<CheckCheck size={14} color={colors.primary} />}
          onPress={() => {
            void handleMarkAllRead();
          }}
        />
      </View>

      {/* Content */}
      {loading ? (
        <View style={[styles.centerState, { gap: spacing.sm }]}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text variant="bodyMuted">Carregando notificações...</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingBottom: spacing['2xl'],
            gap: spacing.sm,
            flexGrow: items.length === 0 ? 1 : undefined,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            error ? (
              <Card
                variant="secondary"
                accessibilityRole="alert"
                style={{
                  borderColor: colors.dangerBorder,
                  backgroundColor: colors.dangerLight,
                  marginBottom: spacing.sm,
                  gap: spacing.sm,
                }}
              >
                <View style={styles.errorRow}>
                  <AlertCircle size={18} color={colors.danger} />
                  <Text variant="caption" color={colors.dangerText} style={{ flex: 1 }}>
                    {error}
                  </Text>
                </View>
                <Button
                  title="Tentar novamente"
                  variant="secondary"
                  size="sm"
                  onPress={() => {
                    void loadPage(0, filter, 'initial');
                  }}
                />
              </Card>
            ) : null
          }
          renderItem={({ item }) => {
            const unread = isNotificationUnread(item);
            const relativeDate = formatRelativeDate(item.createdAt);

            return (
              <Pressable
                testID={`notification-item-${item.id}`}
                accessibilityRole="button"
                onPress={() => {
                  void handlePressNotification(item);
                }}
                style={({ pressed }) => [
                  styles.notificationCard,
                  {
                    backgroundColor: unread ? colors.primaryLight : colors.bgCard,
                    borderColor: unread ? colors.borderStrong : colors.border,
                    borderRadius: radii.md,
                    padding: spacing.md,
                    opacity: pressed ? 0.85 : 1,
                    gap: spacing.md,
                  },
                ]}
              >
                <View
                  style={[
                    styles.notificationIcon,
                    {
                      backgroundColor: unread ? colors.bgCard : colors.bgSecondary,
                      borderRadius: radii.sm,
                    },
                  ]}
                >
                  {renderIcon(item)}
                </View>

                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.notificationTitleRow}>
                    <Text
                      variant="label"
                      style={{ flex: 1 }}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                    {relativeDate ? (
                      <Text variant="caption">{relativeDate}</Text>
                    ) : null}
                  </View>
                  <Text variant="caption" color={colors.textMain}>
                    {item.body}
                  </Text>
                  {unread ? (
                    <Badge
                      label="Nova"
                      variant="primary"
                      style={{ marginTop: 2 }}
                    />
                  ) : null}
                </View>

                {unread ? (
                  <View
                    testID={`notification-unread-dot-${item.id}`}
                    style={[styles.unreadDot, { backgroundColor: colors.primary }]}
                  />
                ) : null}
              </Pressable>
            );
          }}
          ListEmptyComponent={
            !error ? (
              <View style={[styles.centerState, { gap: spacing.sm }]}>
                <View
                  style={[
                    styles.emptyIconCircle,
                    { backgroundColor: colors.bgSecondary, borderRadius: radii.pill },
                  ]}
                >
                  <BellOff size={28} color={colors.textMuted} />
                </View>
                <Text variant="h3" style={{ textAlign: 'center' }}>
                  {filter === 'unread'
                    ? 'Tudo em dia!'
                    : 'Nenhuma notificação por enquanto'}
                </Text>
                <Text variant="bodyMuted" style={{ textAlign: 'center' }}>
                  {filter === 'unread'
                    ? 'Você não possui notificações não lidas.'
                    : 'Quando alguém interagir com seus estudos, os avisos aparecerão aqui.'}
                </Text>
              </View>
            ) : null
          }
          ListFooterComponent={
            hasNext ? (
              <View style={{ paddingTop: spacing.md }}>
                <Button
                  testID="load-more-notifications-button"
                  title="Carregar mais"
                  variant="secondary"
                  fullWidth
                  loading={loadingMore}
                  onPress={handleLoadMore}
                />
              </View>
            ) : null
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolbar: {
    gap: 10,
  },
  filterRow: {
    flexDirection: 'row',
    borderWidth: 1,
  },
  filterTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  notificationCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
  },
  notificationIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  unreadDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 6,
  },
});
