import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import type {
  StudyHeatmapDay,
  StudySummary,
  SubjectDistribution,
} from '@studywithus/shared/types';
import { AlertCircle, ArrowLeft, RefreshCw } from 'lucide-react-native';

import {
  AdvancedAnalyticsCard,
  StudyHeatmapChart,
  StudySummaryGrid,
  SubjectDistributionChart,
} from '@/components/analytics';
import { Button, Card, ScreenContainer, Text } from '@/components/ui';
import {
  getStudyHeatmap,
  getStudySummary,
  getSubjectDistribution,
} from '@/services/analyticsService';
import { useTheme } from '@/theme';

const DEFAULT_SUMMARY_DAYS = 30;

export default function AnalyticsScreen() {
  const router = useRouter();
  const { colors, radii, spacing } = useTheme();

  const [selectedDays, setSelectedDays] = useState<number>(DEFAULT_SUMMARY_DAYS);
  const [selectedYear, setSelectedYear] = useState<number | undefined>(undefined);

  const [summary, setSummary] = useState<StudySummary | null>(null);
  const [heatmapDays, setHeatmapDays] = useState<StudyHeatmapDay[]>([]);
  const [subjects, setSubjects] = useState<SubjectDistribution[]>([]);

  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isSummaryLoading, setIsSummaryLoading] = useState(false);
  const [isHeatmapLoading, setIsHeatmapLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const summaryReqIdRef = useRef(0);
  const heatmapReqIdRef = useRef(0);
  const subjectsReqIdRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadAll = useCallback(
    async (days: number, year: number | undefined, mode: 'initial' | 'refresh' = 'initial') => {
      const sReqId = ++summaryReqIdRef.current;
      const hReqId = ++heatmapReqIdRef.current;
      const subReqId = ++subjectsReqIdRef.current;

      if (mode === 'initial') {
        setIsInitialLoading(true);
      } else {
        setIsRefreshing(true);
      }
      setErrorMessage(null);

      const [summaryRes, heatmapRes, subjectsRes] = await Promise.allSettled([
        getStudySummary(days),
        getStudyHeatmap(year),
        getSubjectDistribution(),
      ]);

      if (!isMountedRef.current) {
        return;
      }

      let failedCount = 0;

      if (summaryRes.status === 'fulfilled') {
        if (sReqId === summaryReqIdRef.current) {
          setSummary(summaryRes.value);
        }
      } else {
        failedCount += 1;
      }

      if (heatmapRes.status === 'fulfilled') {
        if (hReqId === heatmapReqIdRef.current) {
          setHeatmapDays(heatmapRes.value);
        }
      } else {
        failedCount += 1;
      }

      if (subjectsRes.status === 'fulfilled') {
        if (subReqId === subjectsReqIdRef.current) {
          setSubjects(subjectsRes.value);
        }
      } else {
        failedCount += 1;
      }

      if (failedCount === 3) {
        setErrorMessage('Não foi possível carregar suas análises de estudo. Tente novamente.');
      } else if (failedCount > 0) {
        setErrorMessage('Alguns dados de análise não puderam ser atualizados.');
      }

      setIsInitialLoading(false);
      setIsRefreshing(false);
    },
    [],
  );

  useEffect(() => {
    void loadAll(DEFAULT_SUMMARY_DAYS, undefined, 'initial');
  }, [loadAll]);

  const handleSelectDays = useCallback(async (days: number) => {
    setSelectedDays(days);
    const reqId = ++summaryReqIdRef.current;
    setIsSummaryLoading(true);
    setErrorMessage(null);

    try {
      const data = await getStudySummary(days);
      if (isMountedRef.current && reqId === summaryReqIdRef.current) {
        setSummary(data);
      }
    } catch {
      if (isMountedRef.current && reqId === summaryReqIdRef.current) {
        setErrorMessage('Não foi possível atualizar o resumo de atividade.');
      }
    } finally {
      if (isMountedRef.current && reqId === summaryReqIdRef.current) {
        setIsSummaryLoading(false);
      }
    }
  }, []);

  const handleSelectYear = useCallback(async (year: number | undefined) => {
    setSelectedYear(year);
    const reqId = ++heatmapReqIdRef.current;
    setIsHeatmapLoading(true);
    setErrorMessage(null);

    try {
      const data = await getStudyHeatmap(year);
      if (isMountedRef.current && reqId === heatmapReqIdRef.current) {
        setHeatmapDays(data);
      }
    } catch {
      if (isMountedRef.current && reqId === heatmapReqIdRef.current) {
        setErrorMessage('Não foi possível atualizar o mapa de consistência.');
      }
    } finally {
      if (isMountedRef.current && reqId === heatmapReqIdRef.current) {
        setIsHeatmapLoading(false);
      }
    }
  }, []);

  const handleRefresh = useCallback(() => {
    void loadAll(selectedDays, selectedYear, 'refresh');
  }, [loadAll, selectedDays, selectedYear]);

  const handleRetry = useCallback(() => {
    void loadAll(selectedDays, selectedYear, 'initial');
  }, [loadAll, selectedDays, selectedYear]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)' as Href);
    }
  }, [router]);

  const hasAnyData = summary !== null || heatmapDays.length > 0 || subjects.length > 0;

  return (
    <ScreenContainer
      scrollViewProps={{
        refreshControl: (
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        ),
      }}
    >
      <View style={styles.header}>
        <Pressable
          testID="analytics-back-button"
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          hitSlop={8}
          onPress={handleBack}
          style={({ pressed }) => [
            styles.backButton,
            {
              backgroundColor: colors.bgSecondary,
              borderColor: colors.border,
              borderRadius: radii.md,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <ArrowLeft size={20} color={colors.textMain} />
        </Pressable>

        <View style={styles.headerText}>
          <Text variant="h1">Analytics de Estudo</Text>
          <Text variant="bodyMuted">
            Acompanhe seu ritmo, consistência e matérias
          </Text>
        </View>
      </View>

      {errorMessage ? (
        <View
          testID="analytics-error-banner"
          style={[
            styles.errorBanner,
            {
              backgroundColor: colors.dangerLight,
              borderColor: colors.dangerBorder,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          <View style={styles.errorRow}>
            <AlertCircle size={18} color={colors.dangerText} />
            <Text variant="bodyMuted" color={colors.dangerText} style={styles.errorText}>
              {errorMessage}
            </Text>
          </View>
          <Button
            testID="analytics-retry-button"
            title="Tentar novamente"
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw size={14} color={colors.textMain} />}
            onPress={handleRetry}
          />
        </View>
      ) : null}

      {isInitialLoading && !hasAnyData ? (
        <Card testID="analytics-loading" style={styles.loadingCard}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text variant="bodyMuted">Carregando suas análises de estudo...</Text>
        </Card>
      ) : (
        <View style={{ gap: spacing.lg }}>
          <StudySummaryGrid
            summary={summary}
            selectedDays={selectedDays}
            onSelectDays={handleSelectDays}
            isLoading={isSummaryLoading}
          />

          <StudyHeatmapChart
            days={heatmapDays}
            selectedYear={selectedYear}
            onSelectYear={handleSelectYear}
            isLoading={isHeatmapLoading}
          />

          <SubjectDistributionChart
            subjects={subjects}
            isLoading={isInitialLoading && subjects.length === 0}
          />

          <AdvancedAnalyticsCard
            summary={summary}
            heatmapDays={heatmapDays}
            subjects={subjects}
            selectedDays={selectedDays}
          />
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  errorBanner: {
    borderWidth: 1,
    gap: 10,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorText: {
    flex: 1,
  },
  loadingCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 12,
  },
});
