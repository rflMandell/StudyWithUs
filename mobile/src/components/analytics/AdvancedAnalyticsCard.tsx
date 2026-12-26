import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { BarChart3, Scale, Sparkles, TrendingUp } from 'lucide-react-native';
import type {
  StudyHeatmapDay,
  StudySummary,
  SubjectDistribution,
} from '@studywithus/shared/types';
import { formatStudyDuration } from '@studywithus/shared/utils';

import { PremiumFeatureGate } from '@/components/subscription';
import { Badge, Card, Text } from '@/components/ui';
import { useTheme } from '@/theme';

export interface AdvancedAnalyticsCardProps {
  summary: StudySummary | null;
  heatmapDays: StudyHeatmapDay[];
  subjects: SubjectDistribution[];
  selectedDays?: number;
}

interface DerivedInsights {
  consistencyPercent: number;
  weeklyProjectionMinutes: number;
  topSubject: SubjectDistribution | null;
  balanceSuggestion: string;
}

function computeInsights(
  summary: StudySummary | null,
  heatmapDays: StudyHeatmapDay[],
  subjects: SubjectDistribution[],
  selectedDays: number,
): DerivedInsights {
  const activeHeatmapDays = heatmapDays.filter((day) => day.minutes > 0).length;
  const periodDays = Math.max(1, summary?.windowDays ?? selectedDays);

  const consistencyPercent = summary
    ? Math.max(0, Math.min(100, Math.round(summary.consistencyPercent)))
    : heatmapDays.length > 0
      ? Math.max(0, Math.min(100, Math.round((activeHeatmapDays / periodDays) * 100)))
      : 0;

  const dailyAverageMinutes = summary
    ? Math.max(0, summary.dailyAverageMinutes)
    : heatmapDays.length > 0
      ? heatmapDays.reduce((acc, day) => acc + Math.max(0, day.minutes), 0) /
        Math.max(1, heatmapDays.length)
      : 0;

  const weeklyProjectionMinutes = Math.round(dailyAverageMinutes * 7);

  const sortedSubjects = [...subjects].sort(
    (a, b) => b.totalMinutes - a.totalMinutes,
  );
  const topSubject = sortedSubjects[0] ?? null;
  const bottomSubject =
    sortedSubjects.length >= 2 ? sortedSubjects[sortedSubjects.length - 1] : null;

  let balanceSuggestion =
    'Registre suas sessões com matéria para receber sugestões de equilíbrio.';
  if (topSubject && bottomSubject) {
    const gap = Math.round(topSubject.percentage - bottomSubject.percentage);
    if (gap >= 30) {
      balanceSuggestion = `Você dedicou ${Math.round(topSubject.percentage)}% a ${topSubject.subject}. Reserve mais foco para ${bottomSubject.subject} (${Math.round(bottomSubject.percentage)}%) esta semana.`;
    } else {
      balanceSuggestion = `Ótimo equilíbrio entre ${topSubject.subject} e ${bottomSubject.subject}. Mantenha a distribuição constante.`;
    }
  } else if (topSubject) {
    balanceSuggestion = `Todo o seu foco recente está em ${topSubject.subject}. Considere adicionar outra matéria para diversificar sua rotina.`;
  }

  return {
    consistencyPercent,
    weeklyProjectionMinutes,
    topSubject,
    balanceSuggestion,
  };
}

export function AdvancedAnalyticsCard({
  summary,
  heatmapDays,
  subjects,
  selectedDays = 30,
}: AdvancedAnalyticsCardProps) {
  const { colors, radii, spacing } = useTheme();

  const insights = useMemo(
    () => computeInsights(summary, heatmapDays, subjects, selectedDays),
    [summary, heatmapDays, subjects, selectedDays],
  );

  const metricsGrid = (
    <View style={[styles.grid, { gap: spacing.sm }]}>
      <View
        style={[
          styles.metricTile,
          {
            backgroundColor: colors.bgSecondary,
            borderColor: colors.border,
            borderRadius: radii.md,
            padding: spacing.md,
          },
        ]}
      >
        <View style={styles.metricLabelRow}>
          <TrendingUp size={15} color={colors.primary} />
          <Text variant="caption">Consistência</Text>
        </View>
        <Text
          variant="tabular"
          testID="advanced-analytics-consistency"
          style={styles.metricValue}
        >
          {`${insights.consistencyPercent}%`}
        </Text>
      </View>

      <View
        style={[
          styles.metricTile,
          {
            backgroundColor: colors.bgSecondary,
            borderColor: colors.border,
            borderRadius: radii.md,
            padding: spacing.md,
          },
        ]}
      >
        <View style={styles.metricLabelRow}>
          <BarChart3 size={15} color={colors.primary} />
          <Text variant="caption">Projeção semanal</Text>
        </View>
        <Text
          variant="tabular"
          testID="advanced-analytics-projection"
          style={styles.metricValue}
        >
          {formatStudyDuration(insights.weeklyProjectionMinutes)}
        </Text>
      </View>
    </View>
  );

  return (
    <PremiumFeatureGate
      feature="advanced_analytics"
      source="analytics"
      title="Insights Avançados Pro"
      description="Desbloqueie índice de consistência, projeção semanal e sugestões inteligentes para equilibrar suas matérias."
      testID="advanced-analytics-gate"
      preview={metricsGrid}
    >
      <Card
        variant="elevated"
        testID="advanced-analytics-card"
        style={{ gap: spacing.md }}
      >
        <View style={styles.headerRow}>
          <View style={styles.titleRow}>
            <Sparkles size={18} color={colors.primary} />
            <Text variant="h3">Insights Avançados</Text>
          </View>
          <Badge label="PRO" variant="primary" />
        </View>

        {metricsGrid}

        <View
          style={[
            styles.suggestionBox,
            {
              backgroundColor: colors.primaryLight,
              borderColor: colors.borderStrong,
              borderRadius: radii.md,
              padding: spacing.md,
              gap: spacing.xs,
            },
          ]}
        >
          <View style={styles.metricLabelRow}>
            <Scale size={15} color={colors.primary} />
            <Text variant="label" color={colors.primary}>
              {insights.topSubject
                ? `Matéria em foco: ${insights.topSubject.subject}`
                : 'Sugestão de equilíbrio'}
            </Text>
          </View>
          <Text variant="caption" color={colors.textMain}>
            {insights.balanceSuggestion}
          </Text>
        </View>
      </Card>
    </PremiumFeatureGate>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  grid: {
    flexDirection: 'row',
  },
  metricTile: {
    flex: 1,
    borderWidth: 1,
    gap: 6,
  },
  metricLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metricValue: {
    fontSize: 20,
  },
  suggestionBox: {
    borderWidth: 1,
  },
});
