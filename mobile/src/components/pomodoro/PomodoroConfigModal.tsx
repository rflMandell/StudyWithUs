import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Minus, Plus, SlidersHorizontal, X } from 'lucide-react-native';

import { Button, Card, Text } from '@/components/ui';
import {
  POMODORO_PRESETS,
  getMatchingPresetId,
  normalizePomodoroConfig,
  type PomodoroConfig,
} from '@/services/pomodoroService';
import { useTheme } from '@/theme';

export interface PomodoroConfigModalProps {
  visible: boolean;
  config: PomodoroConfig;
  onSave: (next: PomodoroConfig) => void;
  onClose: () => void;
}

type NumericField =
  | 'focusMinutes'
  | 'shortBreakMinutes'
  | 'longBreakMinutes'
  | 'cyclesBeforeLongBreak';

interface StepperRowConfig {
  field: NumericField;
  label: string;
  helper: string;
  step: number;
  unit: string;
  testIdPrefix: string;
}

const STEPPER_ROWS: StepperRowConfig[] = [
  {
    field: 'focusMinutes',
    label: 'Tempo de foco',
    helper: 'Duração de cada bloco de estudo',
    step: 5,
    unit: 'min',
    testIdPrefix: 'pomodoro-focus',
  },
  {
    field: 'shortBreakMinutes',
    label: 'Pausa curta',
    helper: 'Descanso rápido entre ciclos de foco',
    step: 1,
    unit: 'min',
    testIdPrefix: 'pomodoro-short-break',
  },
  {
    field: 'longBreakMinutes',
    label: 'Pausa longa',
    helper: 'Descanso maior ao completar uma rodada',
    step: 5,
    unit: 'min',
    testIdPrefix: 'pomodoro-long-break',
  },
  {
    field: 'cyclesBeforeLongBreak',
    label: 'Ciclos até pausa longa',
    helper: 'Quantidade de blocos de foco por rodada',
    step: 1,
    unit: 'ciclos',
    testIdPrefix: 'pomodoro-cycles',
  },
];

export function PomodoroConfigModal({
  visible,
  config,
  onSave,
  onClose,
}: PomodoroConfigModalProps) {
  const { colors, radii, spacing, typography } = useTheme();
  const [draft, setDraft] = useState<PomodoroConfig>(() => normalizePomodoroConfig(config));

  useEffect(() => {
    if (visible) {
      setDraft(normalizePomodoroConfig(config));
    }
  }, [config, visible]);

  const activePresetId = getMatchingPresetId(draft);

  const handleApplyPreset = (presetConfig: Pick<
    PomodoroConfig,
    'focusMinutes' | 'shortBreakMinutes' | 'longBreakMinutes' | 'cyclesBeforeLongBreak'
  >) => {
    setDraft((prev) =>
      normalizePomodoroConfig({
        ...prev,
        ...presetConfig,
      }),
    );
  };

  const handleStep = (field: NumericField, delta: number) => {
    setDraft((prev) =>
      normalizePomodoroConfig({
        ...prev,
        [field]: prev[field] + delta,
      }),
    );
  };

  const handleSave = () => {
    onSave(normalizePomodoroConfig(draft));
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView
        edges={['top', 'bottom', 'left', 'right']}
        style={[styles.safeArea, { backgroundColor: colors.bgMain }]}
      >
        <View
          style={[
            styles.header,
            {
              borderBottomColor: colors.border,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.md,
            },
          ]}
        >
          <View style={styles.headerTitleRow}>
            <SlidersHorizontal size={20} color={colors.primary} />
            <Text variant="h3">Configurar Pomodoro</Text>
          </View>
          <Pressable
            testID="pomodoro-config-close"
            accessibilityRole="button"
            accessibilityLabel="Fechar configurações do Pomodoro"
            onPress={onClose}
            style={styles.closeButton}
          >
            <X size={22} color={colors.textMain} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.lg,
          }}
        >
          <View style={{ gap: spacing.sm }}>
            <Text variant="label">Ritmos sugeridos</Text>
            <View style={[styles.presetsRow, { gap: spacing.sm }]}>
              {POMODORO_PRESETS.map((preset) => {
                const isSelected = activePresetId === preset.id;
                return (
                  <Pressable
                    key={preset.id}
                    testID={`pomodoro-preset-${preset.id}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`Preset ${preset.label}`}
                    onPress={() => handleApplyPreset(preset.config)}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: isSelected ? colors.primaryLight : colors.bgSecondary,
                        borderColor: isSelected ? colors.primary : colors.border,
                        borderRadius: radii.md,
                        paddingVertical: spacing.sm + 2,
                        paddingHorizontal: spacing.sm,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: isSelected ? colors.primary : colors.textMain,
                        fontFamily: typography.families.sansSemiBold,
                        fontSize: typography.sizes.xs,
                      }}
                      numberOfLines={1}
                    >
                      {preset.label}
                    </Text>
                    <Text
                      variant="caption"
                      color={isSelected ? colors.primary : colors.textMuted}
                      numberOfLines={2}
                      style={styles.presetDescription}
                    >
                      {preset.description}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Card variant="secondary" style={{ gap: spacing.md }}>
            {STEPPER_ROWS.map((row, index) => {
              const value = draft[row.field];
              return (
                <View
                  key={row.field}
                  style={[
                    styles.stepperRow,
                    index < STEPPER_ROWS.length - 1
                      ? {
                          borderBottomWidth: StyleSheet.hairlineWidth,
                          borderBottomColor: colors.border,
                          paddingBottom: spacing.md,
                        }
                      : null,
                  ]}
                >
                  <View style={styles.rowText}>
                    <Text variant="label">{row.label}</Text>
                    <Text variant="caption">{row.helper}</Text>
                  </View>
                  <View style={styles.stepperControls}>
                    <Pressable
                      testID={`${row.testIdPrefix}-minus`}
                      accessibilityRole="button"
                      accessibilityLabel={`Diminuir ${row.label}`}
                      onPress={() => handleStep(row.field, -row.step)}
                      style={[
                        styles.stepperButton,
                        {
                          backgroundColor: colors.bgCard,
                          borderColor: colors.border,
                          borderRadius: radii.sm,
                        },
                      ]}
                    >
                      <Minus size={16} color={colors.textMain} />
                    </Pressable>
                    <Text
                      variant="tabular"
                      testID={`${row.testIdPrefix}-value`}
                      style={[styles.stepperValue, { fontSize: typography.sizes.sm }]}
                    >
                      {`${value} ${row.unit === 'ciclos' && value === 1 ? 'ciclo' : row.unit}`}
                    </Text>
                    <Pressable
                      testID={`${row.testIdPrefix}-plus`}
                      accessibilityRole="button"
                      accessibilityLabel={`Aumentar ${row.label}`}
                      onPress={() => handleStep(row.field, row.step)}
                      style={[
                        styles.stepperButton,
                        {
                          backgroundColor: colors.bgCard,
                          borderColor: colors.border,
                          borderRadius: radii.sm,
                        },
                      ]}
                    >
                      <Plus size={16} color={colors.textMain} />
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </Card>

          <Card variant="secondary" style={{ gap: spacing.md }}>
            <View style={styles.switchRow}>
              <View style={styles.rowText}>
                <Text variant="label">Iniciar pausa automaticamente</Text>
                <Text variant="caption">
                  Começa a pausa assim que o bloco de foco terminar.
                </Text>
              </View>
              <Switch
                testID="pomodoro-autostart-switch"
                accessibilityLabel="Iniciar pausa automaticamente"
                value={draft.autoStartBreak}
                onValueChange={(value) => {
                  setDraft((prev) => ({ ...prev, autoStartBreak: value }));
                }}
                trackColor={{
                  false: colors.borderStrong,
                  true: colors.primary,
                }}
                thumbColor={colors.textInverse}
              />
            </View>

            <View
              style={[
                styles.switchRow,
                {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.border,
                  paddingTop: spacing.md,
                },
              ]}
            >
              <View style={styles.rowText}>
                <Text variant="label">Resposta tátil (haptics)</Text>
                <Text variant="caption">
                  Vibra ao iniciar, pausar e concluir um ciclo.
                </Text>
              </View>
              <Switch
                testID="pomodoro-haptics-switch"
                accessibilityLabel="Resposta tátil (haptics)"
                value={draft.hapticsEnabled}
                onValueChange={(value) => {
                  setDraft((prev) => ({ ...prev, hapticsEnabled: value }));
                }}
                trackColor={{
                  false: colors.borderStrong,
                  true: colors.primary,
                }}
                thumbColor={colors.textInverse}
              />
            </View>
          </Card>
        </ScrollView>

        <View
          style={[
            styles.footer,
            {
              borderTopColor: colors.border,
              backgroundColor: colors.bgCard,
              padding: spacing.lg,
              gap: spacing.sm,
            },
          ]}
        >
          <Button
            testID="pomodoro-config-cancel"
            title="Cancelar"
            variant="secondary"
            onPress={onClose}
            style={styles.footerButton}
          />
          <Button
            testID="pomodoro-config-save"
            title="Salvar ajustes"
            variant="primary"
            onPress={handleSave}
            style={styles.footerButton}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  closeButton: {
    padding: 6,
  },
  presetsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  presetChip: {
    flex: 1,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  presetDescription: {
    textAlign: 'center',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepperButton: {
    width: 34,
    height: 34,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValue: {
    minWidth: 58,
    textAlign: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  footer: {
    flexDirection: 'row',
    borderTopWidth: 1,
  },
  footerButton: {
    flex: 1,
  },
});
