import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  AlertTriangle,
  CheckCircle2,
  Flame,
  LayoutGrid,
  RefreshCw,
  Timer,
} from 'lucide-react-native';
import type { User } from '@studywithus/shared/types';

import { Button, Card, Text } from '@/components/ui';
import { getTodayFocusedMinutes } from '@/services/pomodoroService';
import {
  buildWidgetSnapshot,
  getDailyGoalMinutes,
  loadWidgetSnapshot,
  setDailyGoalMinutes,
  syncWidgetSnapshot,
} from '@/services/widgetSyncService';
import { useTheme } from '@/theme';

export interface WidgetsPreviewCardProps {
  user: User | null;
  todayStudyMinutesOverride?: number;
}

const DAILY_GOAL_OPTIONS = [15, 30, 45, 60, 90] as const;

export function WidgetsPreviewCard({
  user,
  todayStudyMinutesOverride,
}: WidgetsPreviewCardProps) {
  const { colors, radii, spacing, typography, shadows } = useTheme();
  const [goalMinutes, setGoalMinutes] = useState<number>(() => getDailyGoalMinutes());
  const [todayFocusedMinutes] = useState<number>(() => getTodayFocusedMinutes());
  const [snapshot, setSnapshot] = useState(() => loadWidgetSnapshot());
  const [isSyncing, setIsSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const displayName = user?.name?.trim() || user?.username?.trim() || 'Estudante';
  const currentStreak = Math.max(0, user?.currentStreak ?? 0);
  const longestStreak = Math.max(currentStreak, user?.longestStreak ?? 0);
  const todayMinutes = Math.max(0, todayStudyMinutesOverride ?? todayFocusedMinutes);
  const remainingMinutes = Math.max(0, goalMinutes - todayMinutes);
  const completedToday = todayMinutes >= goalMinutes;
  const progressRatio = goalMinutes > 0 ? Math.min(1, todayMinutes / goalMinutes) : 0;
  const goalStatusLabel = completedToday ? 'Meta concluída' : `Faltam ${remainingMinutes} min`;

  const handleSelectGoal = (minutes: number) => {
    const saved = setDailyGoalMinutes(minutes);
    setGoalMinutes(saved);
    setSnapshot(
      buildWidgetSnapshot({
        userName: displayName,
        currentStreak,
        longestStreak,
        todayStudyMinutes: todayMinutes,
        dailyGoalMinutes: saved,
        completedToday: todayMinutes >= saved,
      }),
    );
    setFeedback(null);
  };

  const handleSyncNow = async () => {
    if (isSyncing) {
      return;
    }
    setIsSyncing(true);
    setFeedback(null);
    try {
      const result = await syncWidgetSnapshot(
        {
          userName: displayName,
          currentStreak,
          longestStreak,
          todayStudyMinutes: todayMinutes,
          dailyGoalMinutes: goalMinutes,
          completedToday,
        },
        { force: true },
      );
      setSnapshot(result.snapshot);
      setFeedback({
        kind: 'success',
        message: result.syncedNative
          ? 'Widgets sincronizados com a tela inicial.'
          : 'Resumo salvo localmente. Os widgets nativos atualizam automaticamente no build iOS/Android.',
      });
    } catch {
      setFeedback({
        kind: 'error',
        message: 'Não foi possível sincronizar os widgets agora. Tente novamente.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <Card style={{ gap: spacing.lg }}>
      <View style={styles.headerRow}>
        <View
          style={[
            styles.iconCircle,
            { backgroundColor: colors.primaryLight, borderRadius: radii.md },
          ]}
        >
          <LayoutGrid size={18} color={colors.primary} />
        </View>
        <View style={styles.rowText}>
          <Text variant="h3">Widgets na tela inicial</Text>
          <Text variant="caption">
            Prévia dos seus widgets compactos e médios com atalho rápido.
          </Text>
        </View>
      </View>

      {/* Previews */}
      <View style={{ gap: spacing.md }}>
        {/* Compact Widget (2x2) */}
        <View style={{ gap: spacing.xs }}>
          <Text variant="caption">Widget Compacto (2×2)</Text>
          <LinearGradient
            testID="widget-preview-compact"
            colors={colors.gradientPremium}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.compactWidget,
              {
                borderRadius: radii.lg,
                padding: spacing.md,
              },
              shadows.md,
            ]}
          >
            <View style={styles.widgetTopRow}>
              <View style={styles.widgetBadge}>
                <Flame size={14} color={colors.textInverse} />
                <Text
                  style={{
                    color: colors.textInverse,
                    fontFamily: typography.families.displayBold,
                    fontSize: typography.sizes.lg,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {`${currentStreak}`}
                </Text>
              </View>
              <Text
                style={{
                  color: 'rgba(255, 255, 255, 0.85)',
                  fontFamily: typography.families.sansSemiBold,
                  fontSize: 10,
                }}
              >
                dias
              </Text>
            </View>

            <View style={{ gap: 2 }}>
              <Text
                style={{
                  color: colors.textInverse,
                  fontFamily: typography.families.sansBold,
                  fontSize: typography.sizes.xs,
                }}
                numberOfLines={1}
              >
                {goalStatusLabel}
              </Text>
              <Text
                style={{
                  color: 'rgba(255, 255, 255, 0.8)',
                  fontFamily: typography.families.sansMedium,
                  fontSize: 11,
                  fontVariant: ['tabular-nums'],
                }}
                numberOfLines={1}
              >
                {`${todayMinutes}/${goalMinutes} min`}
              </Text>
            </View>
          </LinearGradient>
        </View>

        {/* Medium Widget (4x2) */}
        <View style={{ gap: spacing.xs }}>
          <Text variant="caption">Widget Médio (4×2)</Text>
          <LinearGradient
            testID="widget-preview-medium"
            colors={colors.gradientPremium}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.mediumWidget,
              {
                borderRadius: radii.lg,
                padding: spacing.lg,
                gap: spacing.md,
              },
              shadows.md,
            ]}
          >
            <View style={styles.mediumHeader}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  style={{
                    color: 'rgba(255, 255, 255, 0.82)',
                    fontFamily: typography.families.sansMedium,
                    fontSize: 11,
                  }}
                  numberOfLines={1}
                >
                  {`Olá, ${displayName}`}
                </Text>
                <Text
                  style={{
                    color: colors.textInverse,
                    fontFamily: typography.families.displayBold,
                    fontSize: typography.sizes.base,
                  }}
                  numberOfLines={1}
                >
                  {goalStatusLabel}
                </Text>
              </View>

              <View
                style={[
                  styles.streakPill,
                  {
                    borderRadius: radii.pill,
                    paddingHorizontal: spacing.sm + 2,
                    paddingVertical: spacing.xs,
                  },
                ]}
              >
                <Flame size={14} color={colors.textInverse} />
                <Text
                  style={{
                    color: colors.textInverse,
                    fontFamily: typography.families.displayBold,
                    fontSize: typography.sizes.sm,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {`${currentStreak}d`}
                </Text>
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <View style={styles.progressLabels}>
                <Text
                  style={{
                    color: 'rgba(255, 255, 255, 0.88)',
                    fontFamily: typography.families.sansMedium,
                    fontSize: 11,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {`${todayMinutes} de ${goalMinutes} min hoje`}
                </Text>
                <Text
                  style={{
                    color: colors.textInverse,
                    fontFamily: typography.families.sansSemiBold,
                    fontSize: 11,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {`${Math.round(progressRatio * 100)}%`}
                </Text>
              </View>

              <View
                style={[
                  styles.progressTrack,
                  { borderRadius: radii.pill },
                ]}
              >
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.round(progressRatio * 100)}%`,
                      borderRadius: radii.pill,
                      backgroundColor: completedToday ? colors.success : colors.textInverse,
                    },
                  ]}
                />
              </View>
            </View>

            <View style={[styles.actionsRow, { gap: spacing.sm }]}>
              <View
                style={[
                  styles.actionPill,
                  {
                    borderRadius: radii.pill,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.xs + 1,
                  },
                ]}
              >
                <Timer size={12} color={colors.textInverse} />
                <Text
                  style={{
                    color: colors.textInverse,
                    fontFamily: typography.families.sansSemiBold,
                    fontSize: typography.sizes.xs,
                  }}
                >
                  Pomodoro
                </Text>
              </View>

              <View
                style={[
                  styles.actionPill,
                  {
                    borderRadius: radii.pill,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.xs + 1,
                  },
                ]}
              >
                <CheckCircle2 size={12} color={colors.textInverse} />
                <Text
                  style={{
                    color: colors.textInverse,
                    fontFamily: typography.families.sansSemiBold,
                    fontSize: typography.sizes.xs,
                  }}
                >
                  Check-in
                </Text>
              </View>
            </View>
          </LinearGradient>
        </View>
      </View>

      {/* Daily goal selector */}
      <View style={{ gap: spacing.sm }}>
        <Text variant="label">Meta diária de estudo</Text>
        <View style={styles.goalChipsRow}>
          {DAILY_GOAL_OPTIONS.map((minutes) => {
            const isSelected = goalMinutes === minutes;
            return (
              <Pressable
                key={`goal-${minutes}`}
                testID={`widget-goal-option-${minutes}`}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`Meta diária de ${minutes} minutos`}
                onPress={() => handleSelectGoal(minutes)}
                style={[
                  styles.goalChip,
                  {
                    backgroundColor: isSelected ? colors.primaryLight : colors.bgSecondary,
                    borderColor: isSelected ? colors.primary : colors.border,
                    borderRadius: radii.pill,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.xs + 2,
                  },
                ]}
              >
                <Text
                  style={{
                    fontFamily: typography.families.sansSemiBold,
                    fontSize: typography.sizes.xs,
                    color: isSelected ? colors.primary : colors.textMain,
                  }}
                >
                  {`${minutes} min`}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {snapshot ? (
        <Text variant="caption" color={colors.textMuted}>
          Resumo pronto localmente para exibição nos widgets.
        </Text>
      ) : null}

      {feedback ? (
        <View
          testID="widget-sync-feedback"
          style={[
            styles.feedbackBanner,
            {
              backgroundColor:
                feedback.kind === 'success' ? colors.successLight : colors.dangerLight,
              borderColor: feedback.kind === 'success' ? colors.success : colors.dangerBorder,
              borderRadius: radii.md,
              padding: spacing.sm + 2,
            },
          ]}
          accessibilityLiveRegion="polite"
        >
          {feedback.kind === 'success' ? (
            <CheckCircle2 size={16} color={colors.success} />
          ) : (
            <AlertTriangle size={16} color={colors.danger} />
          )}
          <Text
            variant="caption"
            color={feedback.kind === 'success' ? colors.success : colors.dangerText}
            style={styles.feedbackText}
          >
            {feedback.message}
          </Text>
        </View>
      ) : null}

      <Button
        testID="sync-widgets-now-button"
        title="Sincronizar widgets agora"
        variant="secondary"
        fullWidth
        loading={isSyncing}
        leftIcon={<RefreshCw size={16} color={colors.textMain} />}
        onPress={() => {
          void handleSyncNow();
        }}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  compactWidget: {
    width: 152,
    height: 152,
    justifyContent: 'space-between',
  },
  widgetTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  widgetBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  mediumWidget: {
    width: '100%',
  },
  mediumHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  progressLabels: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressTrack: {
    width: '100%',
    height: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  goalChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  goalChip: {
    borderWidth: 1,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
  },
  feedbackText: {
    flex: 1,
  },
});
