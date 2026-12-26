import React from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Trash2,
  WifiOff,
} from 'lucide-react-native';

import { Badge, Text, type BadgeVariant } from '@/components/ui';
import { useOfflineSync } from '@/context/OfflineSyncContext';
import {
  OFFLINE_STATUS_LABELS,
  type OfflineAction,
  type OfflineActionStatus,
} from '@/services/offlineQueue';
import { useTheme } from '@/theme';

export interface OfflineQueueBannerProps {
  isOnline?: boolean;
  isSyncing?: boolean;
  actions?: OfflineAction[];
  onSyncNow?: () => void | Promise<void>;
  onRetry?: (id: string) => void | Promise<void>;
  onRemove?: (id: string) => void | Promise<void>;
  onClearPublished?: () => void;
  style?: StyleProp<ViewStyle>;
}

const ACTION_TYPE_LABELS: Record<OfflineAction['type'], string> = {
  CREATE_CHECKIN: 'Check-in',
  CREATE_COMMENT: 'Comentário',
  TOGGLE_POST_LIKE: 'Curtida no post',
  TOGGLE_COMMENT_LIKE: 'Curtida no comentário',
};

const STATUS_BADGE_VARIANTS: Record<OfflineActionStatus, BadgeVariant> = {
  pending: 'warning',
  syncing: 'primary',
  published: 'success',
  failed: 'danger',
};

function getActionSummary(action: OfflineAction): string {
  const baseLabel = ACTION_TYPE_LABELS[action.type];
  if (action.type === 'CREATE_CHECKIN' && action.payload.caption?.trim()) {
    return `${baseLabel}: ${action.payload.caption.trim()}`;
  }
  if (action.type === 'CREATE_COMMENT' && action.content.trim()) {
    return `${baseLabel}: ${action.content.trim()}`;
  }
  return baseLabel;
}

export function OfflineQueueBanner(props: OfflineQueueBannerProps) {
  const sync = useOfflineSync();
  const { colors, radii, spacing, typography } = useTheme();

  const isOnline = props.isOnline ?? sync.isOnline;
  const isSyncing = props.isSyncing ?? sync.isSyncing;
  const actions = props.actions ?? sync.actions;
  const onSyncNow = props.onSyncNow ?? (() => sync.syncNow(true));
  const onRetry = props.onRetry ?? sync.retryAction;
  const onRemove = props.onRemove ?? sync.removeAction;
  const onClearPublished = props.onClearPublished ?? sync.clearPublished;

  if (isOnline && actions.length === 0) {
    return null;
  }

  let pendingCount = 0;
  let syncingCount = 0;
  let failedCount = 0;
  let publishedCount = 0;

  for (const action of actions) {
    if (action.status === 'pending') {
      pendingCount += 1;
    } else if (action.status === 'syncing') {
      syncingCount += 1;
    } else if (action.status === 'failed') {
      failedCount += 1;
    } else if (action.status === 'published') {
      publishedCount += 1;
    }
  }

  const headerBackground = !isOnline
    ? colors.warningLight
    : failedCount > 0
      ? colors.dangerLight
      : publishedCount > 0 && pendingCount === 0 && syncingCount === 0
        ? colors.successLight
        : colors.primaryLight;

  const headerBorder = !isOnline
    ? colors.warningBorder
    : failedCount > 0
      ? colors.dangerBorder
      : publishedCount > 0 && pendingCount === 0 && syncingCount === 0
        ? colors.success
        : colors.borderStrong;

  const headerTextColor = !isOnline
    ? colors.warningText
    : failedCount > 0
      ? colors.dangerText
      : publishedCount > 0 && pendingCount === 0 && syncingCount === 0
        ? colors.success
        : colors.primary;

  const statusText = !isOnline
    ? 'Sem conexão — ações salvas na fila offline'
    : syncingCount > 0 || isSyncing
      ? OFFLINE_STATUS_LABELS.syncing
      : failedCount > 0
        ? OFFLINE_STATUS_LABELS.failed
        : pendingCount > 0
          ? OFFLINE_STATUS_LABELS.pending
          : OFFLINE_STATUS_LABELS.published;

  return (
    <View
      testID="offline-queue-banner"
      style={[
        styles.container,
        {
          backgroundColor: colors.bgCard,
          borderColor: headerBorder,
          borderRadius: radii.md,
        },
        props.style,
      ]}
    >
      <View
        style={[
          styles.header,
          {
            backgroundColor: headerBackground,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
            gap: spacing.sm,
          },
        ]}
      >
        <View style={styles.headerLeft}>
          {!isOnline ? (
            <WifiOff size={16} color={headerTextColor} />
          ) : failedCount > 0 ? (
            <AlertCircle size={16} color={headerTextColor} />
          ) : syncingCount > 0 || isSyncing ? (
            <RefreshCw size={16} color={headerTextColor} />
          ) : pendingCount > 0 ? (
            <RefreshCw size={16} color={headerTextColor} />
          ) : (
            <CheckCircle2 size={16} color={headerTextColor} />
          )}
          <Text
            testID="offline-queue-status-text"
            style={{
              color: headerTextColor,
              fontFamily: typography.families.sansSemiBold,
              fontSize: typography.sizes.xs,
              lineHeight: typography.lineHeights.xs,
              flexShrink: 1,
            }}
          >
            {statusText}
          </Text>
        </View>

        <View style={styles.headerActions}>
          {isOnline && pendingCount > 0 ? (
            <Pressable
              testID="offline-sync-now"
              accessibilityRole="button"
              accessibilityLabel="Sincronizar agora"
              onPress={() => {
                void onSyncNow();
              }}
              style={({ pressed }) => [
                styles.headerButton,
                {
                  borderColor: headerBorder,
                  borderRadius: radii.sm,
                  paddingHorizontal: spacing.sm,
                  paddingVertical: spacing.xs,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <RefreshCw size={12} color={headerTextColor} />
              <Text
                style={{
                  color: headerTextColor,
                  fontFamily: typography.families.sansSemiBold,
                  fontSize: typography.sizes.xs,
                }}
              >
                Sincronizar agora
              </Text>
            </Pressable>
          ) : null}

          {publishedCount > 0 ? (
            <Pressable
              testID="offline-clear-published"
              accessibilityRole="button"
              accessibilityLabel="Limpar"
              onPress={onClearPublished}
              style={({ pressed }) => [
                styles.headerButton,
                {
                  borderColor: headerBorder,
                  borderRadius: radii.sm,
                  paddingHorizontal: spacing.sm,
                  paddingVertical: spacing.xs,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Text
                style={{
                  color: headerTextColor,
                  fontFamily: typography.families.sansSemiBold,
                  fontSize: typography.sizes.xs,
                }}
              >
                Limpar
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {actions.length > 0 ? (
        <View style={[styles.list, { padding: spacing.md, gap: spacing.sm }]}>
          {actions.map((action) => {
            const label = OFFLINE_STATUS_LABELS[action.status];
            const variant = STATUS_BADGE_VARIANTS[action.status];

            return (
              <View
                key={action.id}
                testID={`offline-action-row-${action.id}`}
                style={[
                  styles.itemRow,
                  {
                    backgroundColor: colors.bgSecondary,
                    borderColor: colors.border,
                    borderRadius: radii.sm,
                    padding: spacing.sm,
                    gap: spacing.xs,
                  },
                ]}
              >
                <View style={styles.itemTopRow}>
                  <Text
                    variant="caption"
                    numberOfLines={1}
                    style={[styles.itemSummary, { color: colors.textMain }]}
                  >
                    {getActionSummary(action)}
                  </Text>
                  <Badge
                    testID={`offline-action-status-${action.id}`}
                    label={label}
                    variant={variant}
                    icon={
                      action.status === 'failed' ? (
                        <AlertCircle size={12} color={colors.dangerText} />
                      ) : action.status === 'published' ? (
                        <CheckCircle2 size={12} color={colors.success} />
                      ) : (
                        <RefreshCw
                          size={12}
                          color={
                            action.status === 'syncing'
                              ? colors.primary
                              : colors.warningText
                          }
                        />
                      )
                    }
                  />
                </View>

                {action.status === 'failed' && action.lastError ? (
                  <Text
                    variant="caption"
                    numberOfLines={2}
                    style={{ color: colors.dangerText }}
                  >
                    {action.lastError}
                  </Text>
                ) : null}

                {action.status === 'failed' ? (
                  <View style={styles.itemActions}>
                    <Pressable
                      testID={`offline-retry-${action.id}`}
                      accessibilityRole="button"
                      accessibilityLabel="Tentar novamente"
                      onPress={() => {
                        void onRetry(action.id);
                      }}
                      style={({ pressed }) => [
                        styles.actionButton,
                        {
                          backgroundColor: colors.primaryLight,
                          borderColor: colors.borderStrong,
                          borderRadius: radii.sm,
                          paddingHorizontal: spacing.sm,
                          paddingVertical: spacing.xs,
                          opacity: pressed ? 0.75 : 1,
                        },
                      ]}
                    >
                      <RefreshCw size={12} color={colors.primary} />
                      <Text
                        style={{
                          color: colors.primary,
                          fontFamily: typography.families.sansSemiBold,
                          fontSize: typography.sizes.xs,
                        }}
                      >
                        Tentar novamente
                      </Text>
                    </Pressable>

                    <Pressable
                      testID={`offline-remove-${action.id}`}
                      accessibilityRole="button"
                      accessibilityLabel="Descartar"
                      onPress={() => {
                        void onRemove(action.id);
                      }}
                      style={({ pressed }) => [
                        styles.actionButton,
                        {
                          backgroundColor: colors.dangerLight,
                          borderColor: colors.dangerBorder,
                          borderRadius: radii.sm,
                          paddingHorizontal: spacing.sm,
                          paddingVertical: spacing.xs,
                          opacity: pressed ? 0.75 : 1,
                        },
                      ]}
                    >
                      <Trash2 size={12} color={colors.dangerText} />
                      <Text
                        style={{
                          color: colors.dangerText,
                          fontFamily: typography.families.sansSemiBold,
                          fontSize: typography.sizes.xs,
                        }}
                      >
                        Descartar
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 160,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
  },
  list: {
    flexDirection: 'column',
  },
  itemRow: {
    borderWidth: 1,
  },
  itemTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemSummary: {
    flex: 1,
    fontWeight: '600',
  },
  itemActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
  },
});
