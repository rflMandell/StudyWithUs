import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Award, Flame, Plus, Target, Trophy } from 'lucide-react-native';
import type {
  Challenge,
  ChallengeMetric,
  ChallengeParticipant,
  ChallengeStatus,
  CommunityRole,
} from '@studywithus/shared/types';

import { Badge, Button, Card, Input, Text, type BadgeVariant } from '@/components/ui';
import { extractApiError } from '@/services/authService';
import {
  canManageChallengesAndFreeDays,
  createCommunityChallenge,
  getMyChallengeProgress,
  joinChallenge,
} from '@/services/communityService';
import { useTheme } from '@/theme';

const STATUS_CONFIG: Record<ChallengeStatus, { label: string; variant: BadgeVariant }> = {
  ACTIVE: { label: 'Ativo', variant: 'success' },
  DRAFT: { label: 'Rascunho', variant: 'neutral' },
  COMPLETED: { label: 'Concluído', variant: 'primary' },
  CANCELLED: { label: 'Cancelado', variant: 'danger' },
};

const METRIC_LABELS: Record<ChallengeMetric, string> = {
  CHECKINS: 'Check-ins',
  STREAK: 'Dias de ofensiva',
};

export interface CommunityChallengesTabProps {
  communityId: string;
  challenges: Challenge[];
  userRole?: CommunityRole | null;
  loading: boolean;
  onChallengesChange: (next: Challenge[]) => void;
}

export function CommunityChallengesTab({
  communityId,
  challenges,
  userRole,
  loading,
  onChallengesChange,
}: CommunityChallengesTabProps) {
  const { colors, radii, spacing } = useTheme();
  const canCreate = canManageChallengesAndFreeDays(userRole);

  const [progressByChallenge, setProgressByChallenge] = useState<
    Record<string, ChallengeParticipant | null>
  >({});
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  // Create form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [metric, setMetric] = useState<ChallengeMetric>('CHECKINS');
  const [targetValueText, setTargetValueText] = useState('7');
  const [pointsRewardText, setPointsRewardText] = useState('100');
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadProgress() {
      const results = await Promise.all(
        challenges.map(async (challenge) => {
          try {
            const progress = await getMyChallengeProgress(challenge.id);
            return [challenge.id, progress] as const;
          } catch {
            return [challenge.id, null] as const;
          }
        }),
      );
      if (!cancelled) {
        const nextMap: Record<string, ChallengeParticipant | null> = {};
        for (const [id, value] of results) {
          nextMap[id] = value;
        }
        setProgressByChallenge(nextMap);
      }
    }

    if (challenges.length > 0) {
      void loadProgress();
    } else {
      setProgressByChallenge({});
    }

    return () => {
      cancelled = true;
    };
  }, [challenges]);

  const handleJoin = async (challengeId: string) => {
    if (joiningId) {
      return;
    }
    setJoiningId(challengeId);
    setFeedbackError(null);

    try {
      const participant = await joinChallenge(challengeId);
      setProgressByChallenge((prev) => ({
        ...prev,
        [challengeId]: participant,
      }));
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível participar deste desafio.',
      );
      setFeedbackError(extracted.message);
    } finally {
      setJoiningId(null);
    }
  };

  const handleCreateChallenge = async () => {
    if (creating) {
      return;
    }
    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 3) {
      setFormError('O título deve ter pelo menos 3 caracteres.');
      return;
    }
    const parsedTarget = Number.parseInt(targetValueText.trim(), 10);
    if (!Number.isFinite(parsedTarget) || parsedTarget < 1) {
      setFormError('A meta deve ser um número maior ou igual a 1.');
      return;
    }
    const parsedPoints = pointsRewardText.trim()
      ? Number.parseInt(pointsRewardText.trim(), 10)
      : 0;
    if (pointsRewardText.trim() && (!Number.isFinite(parsedPoints) || parsedPoints < 0)) {
      setFormError('A recompensa em pontos deve ser um número válido.');
      return;
    }

    setFormError(null);
    setCreating(true);

    try {
      const created = await createCommunityChallenge(communityId, {
        title: trimmedTitle,
        description: description.trim() || undefined,
        scope: 'INDIVIDUAL',
        metric,
        targetValue: parsedTarget,
        pointsReward: parsedPoints > 0 ? parsedPoints : undefined,
      });
      onChallengesChange([created, ...challenges]);
      setTitle('');
      setDescription('');
      setTargetValueText('7');
      setPointsRewardText('100');
      setMetric('CHECKINS');
      setShowCreateForm(false);
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível criar o desafio. Tente novamente.',
      );
      setFormError(extracted.message);
    } finally {
      setCreating(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.centered, { paddingVertical: spacing['2xl'], gap: spacing.sm }]}>
        <ActivityIndicator size="small" color={colors.primary} />
        <Text variant="bodyMuted">Carregando desafios...</Text>
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.md }} testID="community-challenges-tab">
      {canCreate ? (
        <View style={{ gap: spacing.sm }}>
          <Button
            testID="toggle-create-challenge-button"
            title={showCreateForm ? 'Fechar formulário' : 'Novo desafio'}
            variant={showCreateForm ? 'secondary' : 'primary'}
            leftIcon={<Plus size={16} color={showCreateForm ? colors.textMain : colors.textInverse} />}
            onPress={() => {
              setShowCreateForm((prev) => !prev);
              setFormError(null);
            }}
          />

          {showCreateForm ? (
            <Card variant="secondary" style={{ gap: spacing.md }} testID="create-challenge-form">
              <Text variant="h3">Criar desafio</Text>

              <Input
                testID="challenge-title-input"
                label="Título"
                placeholder="Ex.: 7 dias seguidos de estudo"
                value={title}
                onChangeText={setTitle}
                maxLength={200}
              />

              <Input
                testID="challenge-description-input"
                label="Descrição (opcional)"
                placeholder="Explique as regras do desafio"
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={2}
                maxLength={1000}
                style={{ minHeight: 68 }}
                textAlignVertical="top"
              />

              <View style={{ gap: spacing.xs }}>
                <Text variant="label">Métrica</Text>
                <View style={[styles.metricRow, { gap: spacing.sm }]}>
                  {(['CHECKINS', 'STREAK'] as const).map((option) => {
                    const selected = metric === option;
                    return (
                      <Pressable
                        key={option}
                        testID={`challenge-metric-${option}`}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => setMetric(option)}
                        style={[
                          styles.metricOption,
                          {
                            borderRadius: radii.md,
                            borderColor: selected ? colors.primary : colors.border,
                            backgroundColor: selected
                              ? colors.primaryLight
                              : colors.bgCard,
                            paddingVertical: spacing.sm,
                            paddingHorizontal: spacing.md,
                          },
                        ]}
                      >
                        <Text
                          variant="label"
                          color={selected ? colors.primary : colors.textMain}
                        >
                          {METRIC_LABELS[option]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={[styles.metricRow, { gap: spacing.sm }]}>
                <View style={styles.flexOne}>
                  <Input
                    testID="challenge-target-input"
                    label="Meta"
                    value={targetValueText}
                    onChangeText={setTargetValueText}
                    keyboardType="number-pad"
                  />
                </View>
                <View style={styles.flexOne}>
                  <Input
                    testID="challenge-points-input"
                    label="Pontos (recompensa)"
                    value={pointsRewardText}
                    onChangeText={setPointsRewardText}
                    keyboardType="number-pad"
                  />
                </View>
              </View>

              {formError ? (
                <Text variant="caption" color={colors.dangerText} accessibilityRole="alert">
                  {formError}
                </Text>
              ) : null}

              <Button
                testID="submit-create-challenge-button"
                title="Publicar desafio"
                variant="primary"
                loading={creating}
                onPress={() => {
                  void handleCreateChallenge();
                }}
              />
            </Card>
          ) : null}
        </View>
      ) : null}

      {feedbackError ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.errorBox,
            {
              backgroundColor: colors.dangerLight,
              borderColor: colors.dangerBorder,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          <Text variant="caption" color={colors.dangerText}>
            {feedbackError}
          </Text>
        </View>
      ) : null}

      {challenges.length === 0 ? (
        <Card variant="secondary" style={[styles.centered, { gap: spacing.xs }]}>
          <Target size={24} color={colors.textMuted} />
          <Text variant="label">Nenhum desafio ativo</Text>
          <Text variant="bodyMuted" style={styles.centeredText}>
            {canCreate
              ? 'Crie o primeiro desafio para engajar os membros!'
              : 'Aguarde os administradores lançarem novos desafios.'}
          </Text>
        </Card>
      ) : (
        <View style={{ gap: spacing.md }}>
          {challenges.map((challenge) => {
            const statusCfg = STATUS_CONFIG[challenge.status] ?? STATUS_CONFIG.ACTIVE;
            const progress = progressByChallenge[challenge.id] ?? null;
            const pct = progress
              ? Math.min(100, Math.max(0, Math.round(progress.percentage)))
              : 0;
            const isActive = challenge.status === 'ACTIVE';

            return (
              <Card
                key={challenge.id}
                testID={`challenge-card-${challenge.id}`}
                variant="elevated"
                style={{ gap: spacing.sm }}
              >
                <View style={[styles.cardHeader, { gap: spacing.sm }]}>
                  <Text variant="h3" style={styles.flexOne}>
                    {challenge.title}
                  </Text>
                  <Badge label={statusCfg.label} variant={statusCfg.variant} />
                </View>

                {challenge.description ? (
                  <Text variant="bodyMuted">{challenge.description}</Text>
                ) : null}

                <View style={[styles.metaRow, { gap: spacing.sm }]}>
                  <Badge
                    label={`${METRIC_LABELS[challenge.metric]}: ${challenge.targetValue}`}
                    variant="neutral"
                    icon={
                      challenge.metric === 'STREAK' ? (
                        <Flame size={12} color={colors.warningText} />
                      ) : (
                        <Target size={12} color={colors.primary} />
                      )
                    }
                  />
                  {challenge.rewards.map((reward) => (
                    <Badge
                      key={reward.id}
                      label={
                        reward.type === 'POINTS'
                          ? `+${reward.value ?? 0} pts`
                          : 'Insígnia'
                      }
                      variant="primary"
                      icon={
                        reward.type === 'POINTS' ? (
                          <Trophy size={12} color={colors.primary} />
                        ) : (
                          <Award size={12} color={colors.primary} />
                        )
                      }
                    />
                  ))}
                </View>

                {progress ? (
                  <View
                    testID={`challenge-progress-${challenge.id}`}
                    style={{ gap: spacing.xs, marginTop: spacing.xs }}
                  >
                    <View style={styles.progressHeader}>
                      <Text variant="caption">
                        {progress.completed ? 'Concluído!' : 'Seu progresso'}
                      </Text>
                      <Text variant="label" color={progress.completed ? colors.success : colors.primary}>
                        {progress.progress}/{progress.targetValue} ({pct}%)
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.progressTrack,
                        {
                          backgroundColor: colors.bgSecondary,
                          borderRadius: radii.pill,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.progressFill,
                          {
                            width: `${pct}%`,
                            backgroundColor: progress.completed
                              ? colors.success
                              : colors.primary,
                            borderRadius: radii.pill,
                          },
                        ]}
                      />
                    </View>
                  </View>
                ) : isActive ? (
                  <Button
                    testID={`join-challenge-${challenge.id}`}
                    title="Participar"
                    variant="primary"
                    size="sm"
                    loading={joiningId === challenge.id}
                    onPress={() => {
                      void handleJoin(challenge.id);
                    }}
                    style={{ marginTop: spacing.xs }}
                  />
                ) : null}
              </Card>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centeredText: {
    textAlign: 'center',
  },
  metricRow: {
    flexDirection: 'row',
  },
  metricOption: {
    flex: 1,
    alignItems: 'center',
    borderWidth: 1.5,
  },
  flexOne: {
    flex: 1,
  },
  errorBox: {
    borderWidth: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressTrack: {
    height: 8,
    width: '100%',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
});
