import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import type { StudySummary } from '@studywithus/shared/types';
import { formatStudyDuration } from '@studywithus/shared/utils';
import {
  CalendarCheck2,
  Clock,
  Flame,
  Layers,
  TrendingUp,
} from 'lucide-react-native';

import { Card, Text } from '@/components/ui';
import {
  SUMMARY_WINDOW_OPTIONS,
  formatHoursCompact,
} from '@/services/analyticsService';
import { useTheme } from '@/theme';

export interface StudySummaryGridProps {
  summary: StudySummary | null;
  selectedDays: number;
  onSelectDays: (days: number) => void;
  isLoading?: boolean;
}

export function StudySummaryGrid({
  summary,
  selectedDays,
  onSelectDays,
  isLoading = false,
}: StudySummaryGridProps) {
  const { colors, radii, spacing, typography } = useTheme();

  const totalHoursLabel = summary ? formatHoursCompact(summary.totalHours) : '—';
  const totalMinutesLabel = summary ? formatStudyDuration(summary.totalMinutes) : '—';
  const totalSessionsLabel = summary ? String(summary.totalSessions) : '—';
  const activeDaysLabel = summary ? String(summary.activeDays) : '—';
  const consistencyLabel = summary ? `${Math.round(summary.consistencyPercent)}%` : '—';
  const dailyAverageLabel = summary
    ? formatStudyDuration(summary.dailyAverageMinutes)
    : '—';

  const hoursTodayLabel = summary ? formatHoursCompact(summary.hoursToday) : '—';
  const hoursThisWeekLabel = summary ? formatHoursCompact(summary.hoursThisWeek) : '—';
  const hoursThisMonthLabel = summary ? formatHoursCompact(summary.hoursThisMonth) : '—';

  return (
    <View style={{ gap: spacing.md }}>
      <View style={styles.sectionHeader}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="h3">Resumo de Atividade</Text>
          <Text variant="caption">
            Visão geral do seu ritmo nos últimos {selectedDays} dias
          </Text>
        </View>
        {isLoading ? (
          <ActivityIndicator
            testID="summary-loading-indicator"
            size="small"
            color={colors.primary}
          />
        ) : null}
      </View>

      <View
        style={styles.chipsRow}
        accessibilityRole="tablist"
        accessibilityLabel="Período do resumo"
      >
        {SUMMARY_WINDOW_OPTIONS.map((days) => {
          const isSelected = selectedDays === days;
          return (
            <Pressable
              key={days}
              testID={`summary-window-${days}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${days} dias`}
              onPress={() => onSelectDays(days)}
              style={({ pressed }) => [
                styles.chip,
                {
                  borderRadius: radii.pill,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.xs + 3,
                  backgroundColor: isSelected ? colors.primarySolid : colors.bgSecondary,
                  borderColor: isSelected ? colors.primarySolid : colors.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text
                style={{
                  color: isSelected ? colors.textInverse : colors.textMain,
                  fontFamily: typography.families.sansSemiBold,
                  fontSize: typography.sizes.xs,
                  lineHeight: typography.lineHeights.xs,
                }}
              >
                {days} dias
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.kpiGrid, { gap: spacing.sm + 2 }]}>
        <Card
          variant="elevated"
          style={[styles.kpiCard, { borderColor: colors.borderStrong }]}
          testID="kpi-total-time"
        >
          <View style={styles.kpiTopRow}>
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: colors.primaryLight, borderRadius: radii.sm },
              ]}
            >
              <Clock size={16} color={colors.primary} />
            </View>
            <Text variant="caption" numberOfLines={1} style={styles.kpiLabel}>
              Tempo Total
            </Text>
          </View>
          <Text variant="h1" style={styles.tabularValue} numberOfLines={1}>
            {totalHoursLabel}
          </Text>
          <Text variant="caption" numberOfLines={1}>
            {totalMinutesLabel}
          </Text>
        </Card>

        <Card style={styles.kpiCard} testID="kpi-sessions">
          <View style={styles.kpiTopRow}>
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: colors.lavenderSoft, borderRadius: radii.sm },
              ]}
            >
              <Layers size={16} color={colors.primary} />
            </View>
            <Text variant="caption" numberOfLines={1} style={styles.kpiLabel}>
              Sessões
            </Text>
          </View>
          <Text variant="h1" style={styles.tabularValue} numberOfLines={1}>
            {totalSessionsLabel}
          </Text>
          <Text variant="caption" numberOfLines={1}>
            {summary && summary.totalSessions === 1 ? 'sessão concluída' : 'sessões concluídas'}
          </Text>
        </Card>

        <Card style={styles.kpiCard} testID="kpi-active-days">
          <View style={styles.kpiTopRow}>
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: colors.successLight, borderRadius: radii.sm },
              ]}
            >
              <CalendarCheck2 size={16} color={colors.success} />
            </View>
            <Text variant="caption" numberOfLines={1} style={styles.kpiLabel}>
              Dias Ativos
            </Text>
          </View>
          <Text variant="h1" style={styles.tabularValue} numberOfLines={1}>
            {activeDaysLabel}
          </Text>
          <Text variant="caption" numberOfLines={1}>
            de {summary?.windowDays ?? selectedDays} dias
          </Text>
        </Card>

        <Card style={styles.kpiCard} testID="kpi-consistency">
          <View style={styles.kpiTopRow}>
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: colors.warningLight, borderRadius: radii.sm },
              ]}
            >
              <Flame size={16} color={colors.warningText} />
            </View>
            <Text variant="caption" numberOfLines={1} style={styles.kpiLabel}>
              Consistência
            </Text>
          </View>
          <Text variant="h1" style={styles.tabularValue} numberOfLines={1}>
            {consistencyLabel}
          </Text>
          <Text variant="caption" numberOfLines={1}>
            frequência no período
          </Text>
        </Card>

        <Card
          style={[styles.kpiCardFull, { paddingVertical: spacing.md + 2 }]}
          testID="kpi-daily-average"
        >
          <View style={styles.kpiFullRow}>
            <View style={styles.kpiFullLeft}>
              <View
                style={[
                  styles.iconBadge,
                  { backgroundColor: colors.primaryLight, borderRadius: radii.sm },
                ]}
              >
                <TrendingUp size={16} color={colors.primary} />
              </View>
              <View style={{ gap: 2 }}>
                <Text variant="label">Média Diária</Text>
                <Text variant="caption">
                  Considerando o período de {summary?.windowDays ?? selectedDays} dias
                </Text>
              </View>
            </View>
            <Text
              variant="h2"
              style={[styles.tabularValue, { color: colors.primary }]}
              numberOfLines={1}
            >
              {dailyAverageLabel}
            </Text>
          </View>
        </Card>
      </View>

      <Card
        variant="secondary"
        style={[styles.comparativeCard, { paddingVertical: spacing.md }]}
        testID="summary-comparative-strip"
      >
        <View style={styles.comparativeRow}>
          <View style={styles.comparativeItem}>
            <Text variant="caption">Hoje</Text>
            <Text variant="tabular" numberOfLines={1}>
              {hoursTodayLabel}
            </Text>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderStrong }]} />

          <View style={styles.comparativeItem}>
            <Text variant="caption">Esta semana</Text>
            <Text variant="tabular" numberOfLines={1}>
              {hoursThisWeekLabel}
            </Text>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderStrong }]} />

          <View style={styles.comparativeItem}>
            <Text variant="caption">Este mês</Text>
            <Text variant="tabular" numberOfLines={1}>
              {hoursThisMonthLabel}
            </Text>
          </View>
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  kpiCard: {
    width: '48%',
    flexGrow: 1,
    gap: 6,
  },
  kpiCardFull: {
    width: '100%',
  },
  kpiTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  kpiLabel: {
    flex: 1,
  },
  iconBadge: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabularValue: {
    fontVariant: ['tabular-nums'],
  },
  kpiFullRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  kpiFullLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  comparativeCard: {
    width: '100%',
  },
  comparativeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  comparativeItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  divider: {
    width: 1,
    height: 30,
  },
});
