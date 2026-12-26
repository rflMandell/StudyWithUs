import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import type { SubjectDistribution } from '@studywithus/shared/types';
import { formatStudyDuration } from '@studywithus/shared/utils';
import { BookOpen } from 'lucide-react-native';

import { Card, Text } from '@/components/ui';
import {
  SUBJECT_CHART_PALETTE,
  buildSubjectChartSegments,
  formatHoursCompact,
  formatSessionsLabel,
} from '@/services/analyticsService';
import { useTheme } from '@/theme';

export interface SubjectDistributionChartProps {
  subjects: SubjectDistribution[];
  isLoading?: boolean;
}

const CHART_SIZE = 180;
const STROKE_WIDTH = 22;
const ACTIVE_STROKE_WIDTH = 26;
const RADIUS = (CHART_SIZE - ACTIVE_STROKE_WIDTH) / 2;
const CENTER = CHART_SIZE / 2;

function formatPercent(value: number): string {
  if (!Number.isFinite(value) || value <= 0) {
    return '0%';
  }
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded)
    ? `${rounded}%`
    : `${rounded.toFixed(1).replace('.', ',')}%`;
}

export function SubjectDistributionChart({
  subjects,
  isLoading = false,
}: SubjectDistributionChartProps) {
  const { colors, radii, spacing, typography } = useTheme();
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const segments = useMemo(
    () => buildSubjectChartSegments(subjects, RADIUS),
    [subjects],
  );

  const totals = useMemo(() => {
    return subjects.reduce(
      (acc, item) => ({
        hours: acc.hours + (Number.isFinite(item.totalHours) ? item.totalHours : 0),
        sessions:
          acc.sessions +
          (Number.isFinite(item.sessionsCount) ? Math.trunc(item.sessionsCount) : 0),
      }),
      { hours: 0, sessions: 0 },
    );
  }, [subjects]);

  const activeSubject =
    selectedIndex !== null && selectedIndex >= 0 && selectedIndex < subjects.length
      ? subjects[selectedIndex]
      : null;

  const activeSegmentColor =
    selectedIndex !== null
      ? SUBJECT_CHART_PALETTE[selectedIndex % SUBJECT_CHART_PALETTE.length]
      : colors.primary;

  const handleToggleSubject = (index: number) => {
    setSelectedIndex((prev) => (prev === index ? null : index));
  };

  return (
    <Card style={{ gap: spacing.md }}>
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="h3">Distribuição por Matéria</Text>
          <Text variant="caption">
            Toque em uma matéria para destacar sua participação
          </Text>
        </View>
        {isLoading ? (
          <ActivityIndicator
            testID="subjects-loading-indicator"
            size="small"
            color={colors.primary}
          />
        ) : null}
      </View>

      {!isLoading && subjects.length === 0 ? (
        <View
          testID="subject-distribution-empty"
          style={[
            styles.emptyState,
            {
              backgroundColor: colors.bgSecondary,
              borderRadius: radii.md,
              padding: spacing.xl,
            },
          ]}
        >
          <View
            style={[
              styles.emptyIcon,
              { backgroundColor: colors.primaryLight, borderRadius: radii.pill },
            ]}
          >
            <BookOpen size={22} color={colors.primary} />
          </View>
          <Text variant="label" style={styles.centeredText}>
            Nenhuma matéria registrada ainda
          </Text>
          <Text variant="bodyMuted" style={styles.centeredText}>
            Adicione matérias aos seus check-ins de estudo para visualizar a distribuição aqui.
          </Text>
        </View>
      ) : subjects.length > 0 ? (
        <>
          <View style={styles.chartWrapper}>
            <View style={styles.donutContainer}>
              <Svg
                width={CHART_SIZE}
                height={CHART_SIZE}
                viewBox={`0 0 ${CHART_SIZE} ${CHART_SIZE}`}
                accessibilityLabel="Gráfico de rosca da distribuição por matéria"
                testID="subject-donut-svg"
              >
                <G rotation={-90} origin={`${CENTER}, ${CENTER}`}>
                  <Circle
                    cx={CENTER}
                    cy={CENTER}
                    r={RADIUS}
                    stroke={colors.bgSecondary}
                    strokeWidth={STROKE_WIDTH}
                    fill="transparent"
                  />
                  {segments.map((segment, index) => {
                    const isSelected = selectedIndex === index;
                    const isDimmed = selectedIndex !== null && !isSelected;
                    return (
                      <Circle
                        key={`${segment.subject}-${index}`}
                        cx={CENTER}
                        cy={CENTER}
                        r={RADIUS}
                        stroke={segment.color}
                        strokeWidth={isSelected ? ACTIVE_STROKE_WIDTH : STROKE_WIDTH}
                        strokeDasharray={segment.strokeDasharray}
                        strokeDashoffset={segment.strokeDashoffset}
                        strokeLinecap="butt"
                        strokeOpacity={isDimmed ? 0.35 : 1}
                        fill="transparent"
                      />
                    );
                  })}
                </G>
              </Svg>

              <View style={styles.donutCenter} testID="subject-donut-center">
                {activeSubject ? (
                  <>
                    <Text
                      variant="caption"
                      numberOfLines={2}
                      style={[styles.centeredText, { color: activeSegmentColor }]}
                    >
                      {activeSubject.subject}
                    </Text>
                    <Text
                      variant="h2"
                      style={[styles.tabularValue, styles.centeredText]}
                      numberOfLines={1}
                    >
                      {formatPercent(activeSubject.percentage)}
                    </Text>
                    <Text variant="caption" numberOfLines={1}>
                      {formatHoursCompact(activeSubject.totalHours)}
                    </Text>
                  </>
                ) : (
                  <>
                    <Text variant="caption">Total</Text>
                    <Text
                      variant="h2"
                      style={[styles.tabularValue, styles.centeredText]}
                      numberOfLines={1}
                    >
                      {formatHoursCompact(totals.hours)}
                    </Text>
                    <Text variant="caption" numberOfLines={1}>
                      {totals.sessions === 1 ? '1 sessão' : `${totals.sessions} sessões`}
                    </Text>
                  </>
                )}
              </View>
            </View>
          </View>

          <View style={styles.legendList}>
            {subjects.map((item, index) => {
              const color = SUBJECT_CHART_PALETTE[index % SUBJECT_CHART_PALETTE.length];
              const isSelected = selectedIndex === index;
              const clampedPercent = Number.isFinite(item.percentage)
                ? Math.max(0, Math.min(100, item.percentage))
                : 0;

              return (
                <Pressable
                  key={`${item.subject}-${index}`}
                  testID={`subject-row-${index}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`${item.subject}: ${formatPercent(item.percentage)}, ${formatStudyDuration(item.totalMinutes)}`}
                  onPress={() => handleToggleSubject(index)}
                  style={({ pressed }) => [
                    styles.legendRow,
                    {
                      backgroundColor: isSelected ? colors.primaryLight : colors.bgSecondary,
                      borderColor: isSelected ? color : colors.border,
                      borderRadius: radii.md,
                      padding: spacing.md,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <View style={styles.legendTopRow}>
                    <View style={styles.legendTitleGroup}>
                      <View
                        style={[
                          styles.colorDot,
                          { backgroundColor: color, borderRadius: radii.pill },
                        ]}
                      />
                      <Text
                        variant="label"
                        numberOfLines={1}
                        style={styles.subjectName}
                      >
                        {item.subject}
                      </Text>
                    </View>
                    <Text
                      variant="label"
                      style={[styles.tabularValue, { color: isSelected ? color : colors.textMain }]}
                    >
                      {formatPercent(item.percentage)}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.progressTrack,
                      { backgroundColor: colors.border, borderRadius: radii.pill },
                    ]}
                  >
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${clampedPercent}%`,
                          backgroundColor: color,
                          borderRadius: radii.pill,
                        },
                      ]}
                    />
                  </View>

                  <View style={styles.legendBottomRow}>
                    <Text variant="caption">
                      {formatStudyDuration(item.totalMinutes)} ({formatHoursCompact(item.totalHours)})
                    </Text>
                    <Text
                      variant="caption"
                      style={{ fontFamily: typography.families.sansMedium }}
                    >
                      {formatSessionsLabel(item.sessionsCount)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  emptyState: {
    alignItems: 'center',
    gap: 8,
  },
  emptyIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centeredText: {
    textAlign: 'center',
  },
  chartWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  donutContainer: {
    width: CHART_SIZE,
    height: CHART_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutCenter: {
    position: 'absolute',
    width: CHART_SIZE - ACTIVE_STROKE_WIDTH * 2 - 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  legendList: {
    gap: 8,
  },
  legendRow: {
    borderWidth: 1,
    gap: 8,
  },
  legendTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  legendTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  colorDot: {
    width: 10,
    height: 10,
  },
  subjectName: {
    flex: 1,
  },
  progressTrack: {
    height: 6,
    width: '100%',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
  legendBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  tabularValue: {
    fontVariant: ['tabular-nums'],
  },
});
