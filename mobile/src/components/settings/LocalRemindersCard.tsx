import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { AlertTriangle, BellRing, CheckCircle2, Flame, Minus, Plus } from 'lucide-react-native';

import { Card, Text } from '@/components/ui';
import {
  formatTimeHHMM,
  hasCompletedGoalToday,
  loadStudyRemindersConfig,
  normalizeTime,
  updateStudyRemindersConfig,
  type StudyRemindersConfig,
  type StudyRemindersConfigPatch,
} from '@/services/studyReminderService';
import { useTheme } from '@/theme';

export interface LocalRemindersCardProps {
  currentStreak?: number;
}

interface TimePreset {
  label: string;
  hour: number;
  minute: number;
}

const DAILY_PRESETS: TimePreset[] = [
  { label: '08:00', hour: 8, minute: 0 },
  { label: '14:00', hour: 14, minute: 0 },
  { label: '19:00', hour: 19, minute: 0 },
  { label: '21:00', hour: 21, minute: 0 },
];

const STREAK_PRESETS: TimePreset[] = [
  { label: '20:00', hour: 20, minute: 0 },
  { label: '21:30', hour: 21, minute: 30 },
  { label: '22:30', hour: 22, minute: 30 },
];

export function LocalRemindersCard({ currentStreak }: LocalRemindersCardProps) {
  const { colors, radii, spacing, typography } = useTheme();
  const [config, setConfig] = useState<StudyRemindersConfig>(() => loadStudyRemindersConfig());
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [skippedToday, setSkippedToday] = useState<boolean>(() =>
    hasCompletedGoalToday(config.lastCompletedDateKey),
  );
  const [isUpdating, setIsUpdating] = useState(false);

  const applyPatch = async (patch: StudyRemindersConfigPatch, requestPermission: boolean) => {
    if (isUpdating) {
      return;
    }
    const previous = config;
    setConfig((prev) => ({ ...prev, ...patch }));
    setIsUpdating(true);

    try {
      const result = await updateStudyRemindersConfig(patch, {
        currentStreak,
        requestPermission,
      });
      setConfig(result.config);
      setSkippedToday(
        result.skippedTodayBecauseCompleted ||
          hasCompletedGoalToday(result.config.lastCompletedDateKey),
      );
      if (requestPermission && !result.permissionGranted) {
        setPermissionDenied(true);
      } else if (result.permissionGranted) {
        setPermissionDenied(false);
      }
    } catch {
      setConfig(previous);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDailyToggle = (enabled: boolean) => {
    void applyPatch({ dailyReminderEnabled: enabled }, enabled);
  };

  const handleDailyStep = (deltaMinutes: number) => {
    const next = normalizeTime(config.dailyReminderHour, config.dailyReminderMinute + deltaMinutes);
    void applyPatch(
      { dailyReminderHour: next.hour, dailyReminderMinute: next.minute },
      false,
    );
  };

  const handleDailyPreset = (preset: TimePreset) => {
    void applyPatch(
      { dailyReminderHour: preset.hour, dailyReminderMinute: preset.minute },
      false,
    );
  };

  const handleStreakToggle = (enabled: boolean) => {
    void applyPatch({ streakProtectionEnabled: enabled }, enabled);
  };

  const handleStreakStep = (deltaMinutes: number) => {
    const next = normalizeTime(
      config.streakProtectionHour,
      config.streakProtectionMinute + deltaMinutes,
    );
    void applyPatch(
      { streakProtectionHour: next.hour, streakProtectionMinute: next.minute },
      false,
    );
  };

  const handleStreakPreset = (preset: TimePreset) => {
    void applyPatch(
      { streakProtectionHour: preset.hour, streakProtectionMinute: preset.minute },
      false,
    );
  };

  const dailyTimeLabel = formatTimeHHMM(config.dailyReminderHour, config.dailyReminderMinute);
  const streakTimeLabel = formatTimeHHMM(config.streakProtectionHour, config.streakProtectionMinute);
  const goalCompletedToday = skippedToday || hasCompletedGoalToday(config.lastCompletedDateKey);

  const statusMessage = !config.streakProtectionEnabled
    ? 'Proteção de ofensiva pausada. Ative para receber um alerta preventivo antes do fim do dia.'
    : goalCompletedToday
      ? 'Meta de hoje concluída! O alerta preventivo foi adiado automaticamente para amanhã.'
      : `Alerta preventivo armado para hoje às ${streakTimeLabel}.`;

  return (
    <Card style={{ gap: spacing.lg }}>
      <View style={styles.headerRow}>
        <View
          style={[
            styles.iconCircle,
            { backgroundColor: colors.primaryLight, borderRadius: radii.md },
          ]}
        >
          <BellRing size={18} color={colors.primary} />
        </View>
        <View style={styles.rowText}>
          <Text variant="h3">Lembretes locais</Text>
          <Text variant="caption">
            Notificações agendadas no aparelho para manter seu ritmo.
          </Text>
        </View>
      </View>

      {/* Daily Reminder */}
      <View style={{ gap: spacing.sm }}>
        <View style={styles.toggleRow}>
          <View style={styles.rowText}>
            <Text variant="label">Lembrete diário de estudo</Text>
            <Text variant="caption">Aviso recorrente todos os dias no seu horário.</Text>
          </View>
          <Switch
            testID="local-reminder-daily-toggle"
            accessibilityLabel="Lembrete diário de estudo"
            value={config.dailyReminderEnabled}
            onValueChange={handleDailyToggle}
            trackColor={{
              false: colors.borderStrong,
              true: colors.primary,
            }}
            thumbColor={colors.textInverse}
          />
        </View>

        <View
          style={[
            styles.timeControlBox,
            {
              backgroundColor: colors.bgSecondary,
              borderColor: colors.border,
              borderRadius: radii.md,
              padding: spacing.md,
              gap: spacing.sm,
            },
          ]}
        >
          <View style={styles.stepperRow}>
            <Pressable
              testID="local-reminder-daily-minus"
              accessibilityRole="button"
              accessibilityLabel="Diminuir horário do lembrete diário em 15 minutos"
              onPress={() => handleDailyStep(-15)}
              style={[
                styles.stepButton,
                {
                  backgroundColor: colors.bgCard,
                  borderColor: colors.border,
                  borderRadius: radii.sm,
                },
              ]}
            >
              <Minus size={14} color={colors.textMain} />
              <Text variant="caption" color={colors.textMain}>
                15m
              </Text>
            </Pressable>

            <Text
              testID="local-reminder-daily-time"
              variant="tabular"
              style={styles.timeText}
            >
              {dailyTimeLabel}
            </Text>

            <Pressable
              testID="local-reminder-daily-plus"
              accessibilityRole="button"
              accessibilityLabel="Aumentar horário do lembrete diário em 15 minutos"
              onPress={() => handleDailyStep(15)}
              style={[
                styles.stepButton,
                {
                  backgroundColor: colors.bgCard,
                  borderColor: colors.border,
                  borderRadius: radii.sm,
                },
              ]}
            >
              <Plus size={14} color={colors.textMain} />
              <Text variant="caption" color={colors.textMain}>
                15m
              </Text>
            </Pressable>
          </View>

          <View style={styles.presetsRow}>
            {DAILY_PRESETS.map((preset) => {
              const isActive = preset.label === dailyTimeLabel;
              return (
                <Pressable
                  key={`daily-${preset.label}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                  accessibilityLabel={`Definir lembrete diário para ${preset.label}`}
                  onPress={() => handleDailyPreset(preset)}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: isActive ? colors.primaryLight : colors.bgCard,
                      borderColor: isActive ? colors.primary : colors.border,
                      borderRadius: radii.pill,
                      paddingHorizontal: spacing.sm + 2,
                      paddingVertical: spacing.xs,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: typography.families.sansSemiBold,
                      fontSize: typography.sizes.xs,
                      color: isActive ? colors.primary : colors.textMuted,
                    }}
                  >
                    {preset.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {/* Streak Protection */}
      <View
        style={{
          gap: spacing.sm,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.border,
          paddingTop: spacing.md,
        }}
      >
        <View style={styles.toggleRow}>
          <View style={styles.rowText}>
            <View style={styles.inlineTitleRow}>
              <Flame size={15} color={colors.primary} />
              <Text variant="label">Proteção de ofensiva</Text>
            </View>
            <Text variant="caption">
              Avisa antes da meia-noite apenas se você ainda não concluiu a meta.
            </Text>
          </View>
          <Switch
            testID="local-reminder-streak-toggle"
            accessibilityLabel="Proteção de ofensiva"
            value={config.streakProtectionEnabled}
            onValueChange={handleStreakToggle}
            trackColor={{
              false: colors.borderStrong,
              true: colors.primary,
            }}
            thumbColor={colors.textInverse}
          />
        </View>

        <View
          style={[
            styles.timeControlBox,
            {
              backgroundColor: colors.bgSecondary,
              borderColor: colors.border,
              borderRadius: radii.md,
              padding: spacing.md,
              gap: spacing.sm,
            },
          ]}
        >
          <View style={styles.stepperRow}>
            <Pressable
              testID="local-reminder-streak-minus"
              accessibilityRole="button"
              accessibilityLabel="Diminuir horário da proteção de ofensiva em 15 minutos"
              onPress={() => handleStreakStep(-15)}
              style={[
                styles.stepButton,
                {
                  backgroundColor: colors.bgCard,
                  borderColor: colors.border,
                  borderRadius: radii.sm,
                },
              ]}
            >
              <Minus size={14} color={colors.textMain} />
              <Text variant="caption" color={colors.textMain}>
                15m
              </Text>
            </Pressable>

            <Text
              testID="local-reminder-streak-time"
              variant="tabular"
              style={styles.timeText}
            >
              {streakTimeLabel}
            </Text>

            <Pressable
              testID="local-reminder-streak-plus"
              accessibilityRole="button"
              accessibilityLabel="Aumentar horário da proteção de ofensiva em 15 minutos"
              onPress={() => handleStreakStep(15)}
              style={[
                styles.stepButton,
                {
                  backgroundColor: colors.bgCard,
                  borderColor: colors.border,
                  borderRadius: radii.sm,
                },
              ]}
            >
              <Plus size={14} color={colors.textMain} />
              <Text variant="caption" color={colors.textMain}>
                15m
              </Text>
            </Pressable>
          </View>

          <View style={styles.presetsRow}>
            {STREAK_PRESETS.map((preset) => {
              const isActive = preset.label === streakTimeLabel;
              return (
                <Pressable
                  key={`streak-${preset.label}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                  accessibilityLabel={`Definir proteção de ofensiva para ${preset.label}`}
                  onPress={() => handleStreakPreset(preset)}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: isActive ? colors.primaryLight : colors.bgCard,
                      borderColor: isActive ? colors.primary : colors.border,
                      borderRadius: radii.pill,
                      paddingHorizontal: spacing.sm + 2,
                      paddingVertical: spacing.xs,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: typography.families.sansSemiBold,
                      fontSize: typography.sizes.xs,
                      color: isActive ? colors.primary : colors.textMuted,
                    }}
                  >
                    {preset.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {/* Smart status banner */}
      <View
        testID="local-reminder-status"
        style={[
          styles.banner,
          {
            backgroundColor: goalCompletedToday ? colors.successLight : colors.primaryLight,
            borderColor: goalCompletedToday ? colors.success : colors.borderStrong,
            borderRadius: radii.md,
            padding: spacing.sm + 2,
          },
        ]}
        accessibilityLiveRegion="polite"
      >
        {goalCompletedToday ? (
          <CheckCircle2 size={16} color={colors.success} />
        ) : (
          <BellRing size={16} color={colors.primary} />
        )}
        <Text
          variant="caption"
          color={goalCompletedToday ? colors.success : colors.primary}
          style={styles.bannerText}
        >
          {statusMessage}
        </Text>
      </View>

      {permissionDenied ? (
        <View
          testID="local-reminder-permission-warning"
          style={[
            styles.banner,
            {
              backgroundColor: colors.warningLight,
              borderColor: colors.warningBorder,
              borderRadius: radii.md,
              padding: spacing.sm + 2,
            },
          ]}
          accessibilityLiveRegion="polite"
        >
          <AlertTriangle size={16} color={colors.warningText} />
          <Text variant="caption" color={colors.warningText} style={styles.bannerText}>
            Permissão de notificações negada. Ative os alertas nas configurações do sistema para receber lembretes.
          </Text>
        </View>
      ) : null}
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
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  inlineTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  timeControlBox: {
    borderWidth: 1,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  stepButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
  },
  timeText: {
    textAlign: 'center',
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    borderWidth: 1,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
  },
  bannerText: {
    flex: 1,
  },
});
