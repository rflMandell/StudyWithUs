import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  CloudOff,
  Sparkles,
  Users,
} from 'lucide-react-native';

import { Badge, Button, Card, Text } from '@/components/ui';
import type { CompletedPomodoroSession } from '@/services/pomodoroService';
import { useTheme } from '@/theme';

export interface PomodoroCompletionFeedback {
  kind: 'published' | 'queued' | 'error';
  message: string;
}

export interface PomodoroCompletionCardProps {
  session: CompletedPomodoroSession;
  isSubmitting: boolean;
  feedback?: PomodoroCompletionFeedback | null;
  onOneTapCheckin: () => void;
  onCustomizeCheckin: () => void;
  onDismiss: () => void;
}

export function PomodoroCompletionCard({
  session,
  isSubmitting,
  feedback = null,
  onOneTapCheckin,
  onCustomizeCheckin,
  onDismiss,
}: PomodoroCompletionCardProps) {
  const { colors, radii, spacing } = useTheme();

  const alreadySubmitted = session.checkinPublished || session.checkinQueuedOffline;
  const primaryTitle = session.checkinPublished
    ? 'Check-in publicado!'
    : session.checkinQueuedOffline
      ? 'Salvo na fila offline'
      : 'Registrar Check-in';

  const primaryIcon = session.checkinPublished ? (
    <CheckCircle2 size={16} color={colors.textInverse} />
  ) : session.checkinQueuedOffline ? (
    <CloudOff size={16} color={colors.textInverse} />
  ) : (
    <Sparkles size={16} color={colors.textInverse} />
  );

  const feedbackStyle =
    feedback?.kind === 'published'
      ? {
          bg: colors.successLight,
          border: colors.success,
          text: colors.success,
          icon: <CheckCircle2 size={16} color={colors.success} />,
        }
      : feedback?.kind === 'queued'
        ? {
            bg: colors.warningLight,
            border: colors.warningBorder,
            text: colors.warningText,
            icon: <CloudOff size={16} color={colors.warningText} />,
          }
        : feedback?.kind === 'error'
          ? {
              bg: colors.dangerLight,
              border: colors.dangerBorder,
              text: colors.dangerText,
              icon: <AlertTriangle size={16} color={colors.danger} />,
            }
          : null;

  return (
    <Card
      testID="pomodoro-completion-card"
      variant="elevated"
      style={{
        gap: spacing.md,
        borderColor: colors.borderStrong,
      }}
    >
      <View style={styles.headerRow}>
        <Badge
          label="Sessão concluída!"
          variant="success"
          icon={<Sparkles size={12} color={colors.success} />}
        />
      </View>

      <View style={{ gap: spacing.xs }}>
        <Text variant="h2">Mandou bem no foco!</Text>
        <Text variant="bodyMuted">
          {`Você completou ${session.durationMinutes} min de estudo focado. Registre seu progresso com um toque.`}
        </Text>
      </View>

      <View style={[styles.metaRow, { gap: spacing.sm }]}>
        <View
          style={[
            styles.metaChip,
            {
              backgroundColor: colors.bgSecondary,
              borderColor: colors.border,
              borderRadius: radii.pill,
              paddingHorizontal: spacing.sm + 2,
              paddingVertical: spacing.xs,
            },
          ]}
        >
          <Clock size={13} color={colors.primary} />
          <Text variant="caption" color={colors.textMain}>
            {`${session.durationMinutes} min`}
          </Text>
        </View>

        {session.subject ? (
          <View
            style={[
              styles.metaChip,
              {
                backgroundColor: colors.bgSecondary,
                borderColor: colors.border,
                borderRadius: radii.pill,
                paddingHorizontal: spacing.sm + 2,
                paddingVertical: spacing.xs,
              },
            ]}
          >
            <BookOpen size={13} color={colors.primary} />
            <Text variant="caption" color={colors.textMain} numberOfLines={1}>
              {session.subject}
            </Text>
          </View>
        ) : null}

        {session.communityName ? (
          <View
            style={[
              styles.metaChip,
              {
                backgroundColor: colors.bgSecondary,
                borderColor: colors.border,
                borderRadius: radii.pill,
                paddingHorizontal: spacing.sm + 2,
                paddingVertical: spacing.xs,
              },
            ]}
          >
            <Users size={13} color={colors.primary} />
            <Text variant="caption" color={colors.textMain} numberOfLines={1}>
              {session.communityName}
            </Text>
          </View>
        ) : null}
      </View>

      {feedback && feedbackStyle ? (
        <View
          testID="pomodoro-completion-feedback"
          style={[
            styles.feedbackBanner,
            {
              backgroundColor: feedbackStyle.bg,
              borderColor: feedbackStyle.border,
              borderRadius: radii.md,
              padding: spacing.sm + 2,
            },
          ]}
          accessibilityLiveRegion="polite"
        >
          {feedbackStyle.icon}
          <Text variant="caption" color={feedbackStyle.text} style={styles.feedbackText}>
            {feedback.message}
          </Text>
        </View>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <Button
          testID="pomodoro-one-tap-checkin"
          title={primaryTitle}
          variant="primary"
          fullWidth
          loading={isSubmitting}
          disabled={alreadySubmitted || isSubmitting}
          leftIcon={primaryIcon}
          onPress={onOneTapCheckin}
        />

        <View style={[styles.secondaryRow, { gap: spacing.sm }]}>
          <Button
            testID="pomodoro-edit-checkin"
            title="Personalizar post"
            variant="secondary"
            size="sm"
            disabled={isSubmitting}
            onPress={onCustomizeCheckin}
            style={styles.secondaryButton}
          />
          <Button
            testID="pomodoro-dismiss-completion"
            title="Agora não"
            variant="ghost"
            size="sm"
            disabled={isSubmitting}
            onPress={onDismiss}
            style={styles.secondaryButton}
          />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    maxWidth: '100%',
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
  secondaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  secondaryButton: {
    flex: 1,
  },
});
