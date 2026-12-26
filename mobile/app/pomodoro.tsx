import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BellRing,
  CheckCircle2,
  Clock,
  Flame,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
} from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Community } from '@studywithus/shared/types';

import {
  PomodoroCompletionCard,
  PomodoroConfigModal,
  PomodoroRing,
  type PomodoroCompletionFeedback,
} from '@/components/pomodoro';
import { PostComposerModal } from '@/components/social';
import { Button, Card, Input, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { usePomodoro } from '@/context/PomodoroContext';
import { getMyCommunities } from '@/services/feedService';
import {
  buildPomodoroCheckinPayload,
  type PomodoroConfig,
  type PomodoroPhase,
} from '@/services/pomodoroService';
import { useTheme } from '@/theme';

const PHASE_OPTIONS: ReadonlyArray<{ phase: PomodoroPhase; label: string }> = [
  { phase: 'focus', label: 'Foco' },
  { phase: 'shortBreak', label: 'Pausa curta' },
  { phase: 'longBreak', label: 'Pausa longa' },
];

export default function PomodoroScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    communityId?: string;
    subject?: string;
    autoStart?: string;
  }>();
  const queryClient = useQueryClient();
  const { user, refreshUser } = useAuth();
  const { colors, radii, spacing, typography } = useTheme();

  const {
    config,
    state,
    remainingSeconds,
    progress,
    todayStudyMinutes,
    isSubmittingCheckin,
    checkinFeedback,
    start,
    pause,
    resume,
    reset,
    skipPhase,
    finishFocusNow,
    selectPhase,
    setSubject,
    setCommunity,
    updateConfig,
    convertSessionToCheckin,
    dismissCompletedSession,
  } = usePomodoro();

  const [communities, setCommunities] = useState<Community[]>([]);
  const [configVisible, setConfigVisible] = useState(false);
  const [composerVisible, setComposerVisible] = useState(false);

  const appliedParamsRef = useRef(false);
  const appliedAutoStartRef = useRef(false);

  useEffect(() => {
    let active = true;

    async function loadCommunities() {
      try {
        const res = await getMyCommunities();
        if (active && Array.isArray(res.content)) {
          setCommunities(res.content);
        }
      } catch {
        // Silent catch keeps Pomodoro usable offline.
      }
    }

    void loadCommunities();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (appliedParamsRef.current) {
      return;
    }
    const rawSubject = typeof params.subject === 'string' ? params.subject.trim() : '';
    const rawCommunityId =
      typeof params.communityId === 'string' ? params.communityId.trim() : '';

    if (!rawSubject && !rawCommunityId) {
      return;
    }

    appliedParamsRef.current = true;
    if (rawSubject) {
      setSubject(rawSubject);
    }
    if (rawCommunityId) {
      setCommunity(rawCommunityId, null);
    }
  }, [params.communityId, params.subject, setCommunity, setSubject]);

  useEffect(() => {
    if (appliedAutoStartRef.current) {
      return;
    }
    if (params.autoStart === '1' && state.status === 'idle') {
      appliedAutoStartRef.current = true;
      start();
    }
  }, [params.autoStart, start, state.status]);

  const activeCommunityName = useMemo(() => {
    if (!state.communityId) {
      return null;
    }
    const matched = communities.find((c) => c.id === state.communityId);
    return matched?.name ?? state.communityName ?? null;
  }, [communities, state.communityId, state.communityName]);

  const elapsedSeconds = Math.max(0, state.durationSeconds - remainingSeconds);
  const canFinishEarly =
    state.phase === 'focus' &&
    (state.status === 'running' || state.status === 'paused') &&
    elapsedSeconds >= 60;

  const primaryLabel =
    state.status === 'running'
      ? 'Pausar'
      : state.status === 'paused'
        ? 'Retomar'
        : 'Iniciar';

  const handlePrimaryAction = useCallback(() => {
    if (state.status === 'running') {
      pause();
      return;
    }
    if (state.status === 'paused') {
      resume();
      return;
    }
    start();
  }, [pause, resume, start, state.status]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)' as Href);
    }
  }, [router]);

  const handleSaveConfig = useCallback(
    (next: PomodoroConfig) => {
      updateConfig(next);
      setConfigVisible(false);
    },
    [updateConfig],
  );

  const completionFeedback = useMemo<PomodoroCompletionFeedback | null>(() => {
    if (!checkinFeedback) {
      return null;
    }
    const kind =
      checkinFeedback.status === 'already_submitted'
        ? 'published'
        : checkinFeedback.status;
    return {
      kind,
      message: checkinFeedback.message,
    };
  }, [checkinFeedback]);

  const completedSession = state.lastCompletedSession;
  const completedPayload = useMemo(
    () => (completedSession ? buildPomodoroCheckinPayload(completedSession) : null),
    [completedSession],
  );

  const handleCustomizePublished = useCallback(() => {
    setComposerVisible(false);
    dismissCompletedSession();
    void queryClient.invalidateQueries({ queryKey: ['feed'] });
    void refreshUser().catch(() => undefined);
  }, [dismissCompletedSession, queryClient, refreshUser]);

  const handleCustomizeQueued = useCallback(() => {
    setComposerVisible(false);
    dismissCompletedSession();
  }, [dismissCompletedSession]);

  return (
    <SafeAreaView
      edges={['top', 'bottom', 'left', 'right']}
      style={[styles.safeArea, { backgroundColor: colors.bgMain }]}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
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
          <Pressable
            testID="pomodoro-back-button"
            accessibilityRole="button"
            accessibilityLabel="Voltar"
            onPress={handleBack}
            hitSlop={8}
            style={({ pressed }) => [
              styles.headerIconButton,
              {
                backgroundColor: colors.bgCard,
                borderColor: colors.border,
                borderRadius: radii.pill,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <ArrowLeft size={20} color={colors.textMain} />
          </Pressable>

          <Text variant="h3" numberOfLines={1} style={styles.headerTitle}>
            Pomodoro de Estudo
          </Text>

          <Pressable
            testID="pomodoro-open-config"
            accessibilityRole="button"
            accessibilityLabel="Configurações do Pomodoro"
            onPress={() => setConfigVisible(true)}
            hitSlop={8}
            style={({ pressed }) => [
              styles.headerIconButton,
              {
                backgroundColor: colors.bgCard,
                borderColor: colors.border,
                borderRadius: radii.pill,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <SlidersHorizontal size={18} color={colors.primary} />
          </Pressable>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scrollContent,
            { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing['3xl'] },
          ]}
        >
          {/* Phase Selector */}
          <View
            style={[
              styles.segmented,
              {
                backgroundColor: colors.bgSecondary,
                borderColor: colors.border,
                borderRadius: radii.md,
                padding: spacing.xs,
                gap: spacing.xs,
              },
            ]}
          >
            {PHASE_OPTIONS.map((option) => {
              const active = state.phase === option.phase;
              return (
                <Pressable
                  key={option.phase}
                  testID={`pomodoro-phase-${option.phase}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => selectPhase(option.phase)}
                  style={[
                    styles.segmentItem,
                    {
                      backgroundColor: active ? colors.bgCard : 'transparent',
                      borderColor: active ? colors.border : 'transparent',
                      borderRadius: radii.sm,
                      paddingVertical: spacing.sm,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      fontFamily: active
                        ? typography.families.sansSemiBold
                        : typography.families.sansMedium,
                      fontSize: typography.sizes.xs,
                      color: active ? colors.primary : colors.textMuted,
                    }}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Timer Ring */}
          <View style={styles.ringSection}>
            <PomodoroRing
              phase={state.phase}
              status={state.status}
              remainingSeconds={remainingSeconds}
              progress={progress}
              completedFocusCycles={state.completedFocusCycles}
              cyclesBeforeLongBreak={config.cyclesBeforeLongBreak}
              subject={state.subject}
              communityName={activeCommunityName}
            />
          </View>

          {/* Primary Controls */}
          <View style={{ gap: spacing.sm }}>
            <View style={[styles.controlsRow, { gap: spacing.sm }]}>
              <Pressable
                testID="pomodoro-reset-button"
                accessibilityRole="button"
                accessibilityLabel="Reiniciar ciclo"
                onPress={reset}
                style={({ pressed }) => [
                  styles.secondaryControlButton,
                  {
                    backgroundColor: colors.bgCard,
                    borderColor: colors.border,
                    borderRadius: radii.pill,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <RotateCcw size={20} color={colors.textMain} />
              </Pressable>

              <Button
                testID="pomodoro-primary-action"
                title={primaryLabel}
                variant="primary"
                size="lg"
                leftIcon={
                  state.status === 'running' ? (
                    <Pause size={18} color={colors.textInverse} />
                  ) : (
                    <Play size={18} color={colors.textInverse} />
                  )
                }
                onPress={handlePrimaryAction}
                style={styles.primaryControlButton}
              />

              <Pressable
                testID="pomodoro-skip-button"
                accessibilityRole="button"
                accessibilityLabel="Avançar para próxima fase"
                onPress={skipPhase}
                style={({ pressed }) => [
                  styles.secondaryControlButton,
                  {
                    backgroundColor: colors.bgCard,
                    borderColor: colors.border,
                    borderRadius: radii.pill,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <SkipForward size={20} color={colors.textMain} />
              </Pressable>
            </View>

            {canFinishEarly ? (
              <Button
                testID="pomodoro-finish-early-button"
                title="Concluir foco agora"
                variant="secondary"
                size="sm"
                fullWidth
                leftIcon={<CheckCircle2 size={16} color={colors.primary} />}
                onPress={() => {
                  finishFocusNow();
                }}
              />
            ) : null}
          </View>

          {/* Completion Card */}
          {completedSession ? (
            <PomodoroCompletionCard
              session={completedSession}
              isSubmitting={isSubmittingCheckin}
              feedback={completionFeedback}
              onOneTapCheckin={() => {
                void convertSessionToCheckin();
              }}
              onCustomizeCheckin={() => setComposerVisible(true)}
              onDismiss={dismissCompletedSession}
            />
          ) : null}

          {/* Session Context Card */}
          <Card variant="elevated" style={{ gap: spacing.md }}>
            <Text variant="h3">Contexto da sessão</Text>

            <Input
              testID="pomodoro-subject-input"
              label="Matéria ou foco"
              placeholder="Ex.: Cálculo II, Direito Civil, Inglês..."
              value={state.subject}
              onChangeText={setSubject}
              maxLength={100}
            />

            <View style={{ gap: spacing.xs }}>
              <Text variant="label">Comunidade</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: spacing.sm, paddingVertical: 2 }}
              >
                <Pressable
                  testID="pomodoro-community-independent"
                  accessibilityRole="radio"
                  accessibilityState={{ selected: state.communityId === null }}
                  onPress={() => setCommunity(null, null)}
                  style={[
                    styles.communityChip,
                    {
                      borderRadius: radii.pill,
                      backgroundColor:
                        state.communityId === null
                          ? colors.primarySolid
                          : colors.bgSecondary,
                      borderColor:
                        state.communityId === null
                          ? colors.primarySolid
                          : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: typography.sizes.xs,
                      fontFamily: typography.families.sansSemiBold,
                      color:
                        state.communityId === null
                          ? colors.textInverse
                          : colors.textMain,
                    }}
                  >
                    Independente
                  </Text>
                </Pressable>

                {communities.map((community) => {
                  const selected = state.communityId === community.id;
                  return (
                    <Pressable
                      key={community.id}
                      testID={`pomodoro-community-${community.id}`}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => setCommunity(community.id, community.name)}
                      style={[
                        styles.communityChip,
                        {
                          borderRadius: radii.pill,
                          backgroundColor: selected
                            ? colors.primarySolid
                            : colors.bgSecondary,
                          borderColor: selected ? colors.primarySolid : colors.border,
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={{
                          maxWidth: 160,
                          fontSize: typography.sizes.xs,
                          fontFamily: typography.families.sansSemiBold,
                          color: selected ? colors.textInverse : colors.textMain,
                        }}
                      >
                        {community.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          </Card>

          {/* Compact Today Summary Card */}
          <Card variant="secondary" style={{ gap: spacing.md }}>
            <View style={styles.summaryStatsRow}>
              <View style={styles.summaryStat}>
                <View
                  style={[
                    styles.summaryIconCircle,
                    {
                      backgroundColor: colors.primaryLight,
                      borderRadius: radii.sm,
                    },
                  ]}
                >
                  <Clock size={16} color={colors.primary} />
                </View>
                <View>
                  <Text variant="caption">Hoje</Text>
                  <Text variant="tabular" style={{ fontSize: typography.sizes.base }}>
                    {`${todayStudyMinutes} min`}
                  </Text>
                </View>
              </View>

              <View
                style={[styles.summaryDivider, { backgroundColor: colors.border }]}
              />

              <View style={styles.summaryStat}>
                <View
                  style={[
                    styles.summaryIconCircle,
                    {
                      backgroundColor: colors.warningLight,
                      borderRadius: radii.sm,
                    },
                  ]}
                >
                  <Flame size={16} color={colors.warningText} />
                </View>
                <View>
                  <Text variant="caption">Sequência</Text>
                  <Text variant="tabular" style={{ fontSize: typography.sizes.base }}>
                    {`${user?.currentStreak ?? 0}d`}
                  </Text>
                </View>
              </View>
            </View>

            <Button
              testID="pomodoro-reminders-shortcut"
              title="Configurar lembretes e widgets"
              variant="secondary"
              size="sm"
              fullWidth
              leftIcon={<BellRing size={15} color={colors.primary} />}
              onPress={() => router.push('/(tabs)/settings' as Href)}
            />
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>

      <PomodoroConfigModal
        visible={configVisible}
        config={config}
        onSave={handleSaveConfig}
        onClose={() => setConfigVisible(false)}
      />

      <PostComposerModal
        visible={composerVisible}
        communities={communities}
        initialCommunityId={completedSession?.communityId ?? state.communityId}
        initialCaption={completedPayload?.caption ?? null}
        initialSubject={completedSession?.subject ?? (state.subject.trim() || null)}
        initialDurationMinutes={completedSession?.durationMinutes ?? null}
        onClose={() => setComposerVisible(false)}
        onPublished={handleCustomizePublished}
        onQueuedOffline={handleCustomizeQueued}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    gap: 12,
  },
  headerIconButton: {
    width: 40,
    height: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
  },
  scrollContent: {
    flexGrow: 1,
  },
  segmented: {
    flexDirection: 'row',
    borderWidth: 1,
  },
  segmentItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    paddingHorizontal: 6,
  },
  ringSection: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryControlButton: {
    flex: 1,
  },
  secondaryControlButton: {
    width: 52,
    height: 52,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  communityChip: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  summaryStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  summaryStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  summaryIconCircle: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryDivider: {
    width: 1,
    height: 32,
  },
});
