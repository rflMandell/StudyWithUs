import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import type { StudyHeatmapDay } from '@studywithus/shared/types';
import { formatStudyDuration } from '@studywithus/shared/utils';
import { CalendarDays } from 'lucide-react-native';

import { Card, Text } from '@/components/ui';
import {
  buildHeatmapGrid,
  formatPtBrDate,
  formatSessionsLabel,
  getHeatmapIntensityColor,
} from '@/services/analyticsService';
import { useTheme } from '@/theme';

export interface StudyHeatmapChartProps {
  days: StudyHeatmapDay[];
  selectedYear?: number;
  onSelectYear: (year: number | undefined) => void;
  isLoading?: boolean;
}

const WEEKDAY_LABELS = ['', 'Seg', '', 'Qua', '', 'Sex', ''] as const;
const INTENSITY_LEVELS = [0, 1, 2, 3, 4] as const;
const CELL_SIZE = 14;
const CELL_GAP = 3;
const COLUMN_WIDTH = CELL_SIZE + CELL_GAP;

export function StudyHeatmapChart({
  days,
  selectedYear,
  onSelectYear,
  isLoading = false,
}: StudyHeatmapChartProps) {
  const { colors, radii, resolvedTheme, spacing, typography } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const currentYear = useMemo(() => new Date().getUTCFullYear(), []);
  const previousYear = currentYear - 1;

  const yearOptions = useMemo(
    () => [
      { label: 'Últimos 365 dias', value: undefined as number | undefined, testID: 'heatmap-year-rolling' },
      { label: String(currentYear), value: currentYear, testID: `heatmap-year-${currentYear}` },
      { label: String(previousYear), value: previousYear, testID: `heatmap-year-${previousYear}` },
    ],
    [currentYear, previousYear],
  );

  const weeks = useMemo(
    () => buildHeatmapGrid(days, selectedYear),
    [days, selectedYear],
  );

  const [selectedDay, setSelectedDay] = useState<StudyHeatmapDay | null>(null);
  const scrollViewRef = useRef<ScrollView | null>(null);

  useEffect(() => {
    setSelectedDay(null);
  }, [selectedYear]);

  const handleSelectCell = (day: StudyHeatmapDay) => {
    setSelectedDay((prev) => (prev?.date === day.date ? null : day));
  };

  return (
    <Card style={{ gap: spacing.md }}>
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="h3">Mapa de Consistência</Text>
          <Text variant="caption">
            Toque em um dia para ver os detalhes da sessão
          </Text>
        </View>
        {isLoading ? (
          <ActivityIndicator
            testID="heatmap-loading-indicator"
            size="small"
            color={colors.primary}
          />
        ) : null}
      </View>

      <View
        style={styles.chipsRow}
        accessibilityRole="tablist"
        accessibilityLabel="Período do mapa de consistência"
      >
        {yearOptions.map((option) => {
          const isSelected = selectedYear === option.value;
          return (
            <Pressable
              key={option.testID}
              testID={option.testID}
              accessibilityRole="tab"
              accessibilityState={{ selected: isSelected }}
              onPress={() => onSelectYear(option.value)}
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
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.heatmapFrame}>
        <View style={styles.weekdayAxis}>
          <View style={styles.monthHeaderSpacer} />
          {WEEKDAY_LABELS.map((label, idx) => (
            <View key={`weekday-${idx}`} style={styles.weekdayLabelCell}>
              <Text
                variant="caption"
                style={[styles.weekdayText, { color: colors.textMuted }]}
              >
                {label}
              </Text>
            </View>
          ))}
        </View>

        <ScrollView
          ref={scrollViewRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          testID="heatmap-scroll-view"
        >
          <View style={styles.weeksRow}>
            {weeks.map((week) => (
              <View key={`week-${week.weekIndex}`} style={styles.weekColumn}>
                <View style={styles.monthHeaderCell}>
                  {week.monthLabel ? (
                    <Text
                      variant="caption"
                      numberOfLines={1}
                      style={[styles.monthText, { color: colors.textMuted }]}
                    >
                      {week.monthLabel}
                    </Text>
                  ) : null}
                </View>

                <View style={styles.weekCellsColumn}>
                  {week.days.map((cell, dayIndex) => {
                    if (!cell) {
                      return (
                        <View
                          key={`empty-${week.weekIndex}-${dayIndex}`}
                          style={styles.emptySlot}
                        />
                      );
                    }

                    const isSelected = selectedDay?.date === cell.date;
                    const bgColor = getHeatmapIntensityColor(cell.intensityLevel, isDark);
                    const formattedDate = formatPtBrDate(cell.date);
                    const accessibilitySummary =
                      cell.sessionsCount > 0 || cell.minutes > 0
                        ? `${formattedDate}: ${formatStudyDuration(cell.minutes)}, ${formatSessionsLabel(cell.sessionsCount)}`
                        : `${formattedDate}: Nenhuma sessão registrada`;

                    return (
                      <Pressable
                        key={cell.date}
                        testID={`heatmap-cell-${cell.date}`}
                        accessibilityRole="button"
                        accessibilityLabel={accessibilitySummary}
                        accessibilityState={{ selected: isSelected }}
                        hitSlop={4}
                        onPress={() => handleSelectCell(cell)}
                        style={[
                          styles.cell,
                          {
                            backgroundColor: bgColor,
                            borderColor: isSelected ? colors.textMain : 'transparent',
                            borderWidth: isSelected ? 1.5 : 0,
                          },
                        ]}
                      />
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      </View>

      <View style={styles.legendRow} accessibilityLabel="Legenda de intensidade">
        <Text variant="caption">Menos</Text>
        <View style={styles.legendSwatches}>
          {INTENSITY_LEVELS.map((level) => (
            <View
              key={`legend-${level}`}
              style={[
                styles.legendSwatch,
                {
                  backgroundColor: getHeatmapIntensityColor(level, isDark),
                  borderColor: colors.border,
                },
              ]}
            />
          ))}
        </View>
        <Text variant="caption">Mais</Text>
      </View>

      {selectedDay ? (
        <View
          testID="heatmap-selected-detail"
          style={[
            styles.detailPanel,
            {
              backgroundColor: colors.bgSecondary,
              borderColor: colors.borderStrong,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          <View style={styles.detailHeader}>
            <CalendarDays size={16} color={colors.primary} />
            <Text variant="label">{formatPtBrDate(selectedDay.date)}</Text>
          </View>
          <View style={styles.detailMeta}>
            <Text variant="body" style={{ fontFamily: typography.families.sansSemiBold }}>
              {selectedDay.minutes > 0 ? formatStudyDuration(selectedDay.minutes) : '0 min'}
            </Text>
            <Text variant="bodyMuted">
              {selectedDay.sessionsCount === 0 && selectedDay.minutes === 0
                ? 'Nenhuma sessão registrada'
                : formatSessionsLabel(selectedDay.sessionsCount)}
            </Text>
          </View>
        </View>
      ) : (
        <View
          style={[
            styles.detailHint,
            {
              backgroundColor: colors.bgSecondary,
              borderRadius: radii.md,
              paddingVertical: spacing.sm,
              paddingHorizontal: spacing.md,
            },
          ]}
        >
          <Text variant="caption">
            Selecione qualquer quadrinho acima para consultar o tempo estudado naquele dia.
          </Text>
        </View>
      )}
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
  heatmapFrame: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  weekdayAxis: {
    width: 26,
    gap: CELL_GAP,
  },
  monthHeaderSpacer: {
    height: 16,
  },
  weekdayLabelCell: {
    height: CELL_SIZE,
    justifyContent: 'center',
  },
  weekdayText: {
    fontSize: 10,
    lineHeight: 12,
  },
  scrollContent: {
    paddingRight: 8,
  },
  weeksRow: {
    flexDirection: 'row',
    gap: CELL_GAP,
  },
  weekColumn: {
    width: CELL_SIZE,
    gap: CELL_GAP,
  },
  monthHeaderCell: {
    height: 16,
    width: COLUMN_WIDTH,
    overflow: 'visible',
    justifyContent: 'center',
  },
  monthText: {
    fontSize: 10,
    lineHeight: 12,
    width: 30,
  },
  weekCellsColumn: {
    gap: CELL_GAP,
  },
  emptySlot: {
    width: CELL_SIZE,
    height: CELL_SIZE,
  },
  cell: {
    width: CELL_SIZE,
    height: CELL_SIZE,
    borderRadius: 3,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  legendSwatches: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendSwatch: {
    width: 12,
    height: 12,
    borderRadius: 3,
    borderWidth: 0.5,
  },
  detailPanel: {
    borderWidth: 1,
    gap: 6,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  detailHint: {
    alignItems: 'center',
  },
});
