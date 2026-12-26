import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Flag, X } from 'lucide-react-native';
import type { ReportTargetType } from '@studywithus/shared/types';

import { Button, Input, Text } from '@/components/ui';
import { extractApiError } from '@/services/authService';
import { createReport } from '@/services/communityService';
import { useTheme } from '@/theme';

const REPORT_REASONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'SPAM', label: 'Spam ou propaganda' },
  { value: 'HARASSMENT', label: 'Assédio ou ofensas' },
  { value: 'INAPPROPRIATE', label: 'Conteúdo inadequado' },
  { value: 'MISINFORMATION', label: 'Informação falsa' },
  { value: 'OTHER', label: 'Outro motivo' },
];

const TARGET_LABELS: Record<ReportTargetType, string> = {
  CHECKIN: 'publicação',
  COMMENT: 'comentário',
  COMMUNITY: 'comunidade',
  USER: 'usuário',
  MEDIA: 'mídia',
};

export interface ReportContentModalProps {
  visible: boolean;
  targetType: ReportTargetType;
  targetId: string;
  onClose: () => void;
  onSubmitted?: () => void;
}

export function ReportContentModal({
  visible,
  targetType,
  targetId,
  onClose,
  onSubmitted,
}: ReportContentModalProps) {
  const { colors, radii, spacing } = useTheme();

  const [reason, setReason] = useState<string>(REPORT_REASONS[0].value);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setReason(REPORT_REASONS[0].value);
      setDescription('');
      setSubmitting(false);
      setError(null);
    }
  }, [visible]);

  const handleSubmit = async () => {
    if (submitting || !targetId) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const trimmed = description.trim();
      await createReport({
        targetType,
        targetId,
        reason,
        description: trimmed.length > 0 ? trimmed : undefined,
      });
      onSubmitted?.();
      onClose();
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível enviar a denúncia. Tente novamente.',
      );
      setError(extracted.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.bgCard,
              borderTopLeftRadius: radii.lg,
              borderTopRightRadius: radii.lg,
              borderColor: colors.border,
              padding: spacing.lg,
              gap: spacing.md,
            },
          ]}
        >
          <View style={styles.header}>
            <View style={[styles.titleRow, { gap: spacing.sm }]}>
              <Flag size={20} color={colors.danger} />
              <Text variant="h3">Denunciar {TARGET_LABELS[targetType]}</Text>
            </View>
            <Pressable
              testID="report-modal-close"
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Fechar"
              hitSlop={8}
            >
              <X size={22} color={colors.textMuted} />
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.md }}
            showsVerticalScrollIndicator={false}
          >
            <View style={{ gap: spacing.xs }}>
              <Text variant="label">Motivo</Text>
              {REPORT_REASONS.map((option) => {
                const selected = reason === option.value;
                return (
                  <Pressable
                    key={option.value}
                    testID={`report-reason-${option.value}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setReason(option.value)}
                    style={[
                      styles.reasonRow,
                      {
                        borderRadius: radii.md,
                        borderColor: selected ? colors.primary : colors.border,
                        backgroundColor: selected
                          ? colors.primaryLight
                          : colors.bgSecondary,
                        paddingHorizontal: spacing.md,
                        paddingVertical: spacing.sm + 2,
                      },
                    ]}
                  >
                    <Text
                      variant="label"
                      color={selected ? colors.primary : colors.textMain}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Input
              testID="report-description-input"
              label="Detalhes adicionais (opcional)"
              placeholder="Descreva o problema para ajudar a moderação..."
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              maxLength={500}
              style={styles.multilineInput}
              textAlignVertical="top"
            />

            {error ? (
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
                  {error}
                </Text>
              </View>
            ) : null}

            <View style={[styles.actionsRow, { gap: spacing.sm }]}>
              <Button
                title="Cancelar"
                variant="secondary"
                onPress={onClose}
                style={styles.flexOne}
              />
              <Button
                testID="report-submit-button"
                title="Enviar denúncia"
                variant="danger"
                loading={submitting}
                onPress={() => {
                  void handleSubmit();
                }}
                style={styles.flexOne}
              />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(9, 7, 15, 0.55)',
  },
  sheet: {
    maxHeight: '85%',
    borderTopWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  reasonRow: {
    borderWidth: 1.5,
  },
  multilineInput: {
    minHeight: 80,
  },
  errorBox: {
    borderWidth: 1,
  },
  actionsRow: {
    flexDirection: 'row',
  },
  flexOne: {
    flex: 1,
  },
});
