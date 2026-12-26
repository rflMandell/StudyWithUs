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
import { type Href, useRouter } from 'expo-router';
import { Crown, Globe, Lock, X } from 'lucide-react-native';
import type { Community, CommunityVisibility } from '@studywithus/shared/types';
import { validateCommunityName } from '@studywithus/shared/utils';

import { Button, Input, Text } from '@/components/ui';
import { extractApiError } from '@/services/authService';
import { createCommunity } from '@/services/communityService';
import { useTheme } from '@/theme';

const DEFAULT_TIMEZONE = 'America/Sao_Paulo';
const DESCRIPTION_MAX_LENGTH = 500;

export interface CreateCommunityModalProps {
  visible: boolean;
  onClose: () => void;
  onCreated: (community: Community) => void;
}

export function CreateCommunityModal({
  visible,
  onClose,
  onCreated,
}: CreateCommunityModalProps) {
  const router = useRouter();
  const { colors, radii, spacing } = useTheme();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<CommunityVisibility>('PUBLIC');
  const [timezone, setTimezone] = useState(DEFAULT_TIMEZONE);
  const [nameError, setNameError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isPaywallLimitError, setIsPaywallLimitError] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (visible) {
      setName('');
      setDescription('');
      setVisibility('PUBLIC');
      setTimezone(DEFAULT_TIMEZONE);
      setNameError(null);
      setSubmitError(null);
      setIsPaywallLimitError(false);
      setSubmitting(false);
    }
  }, [visible]);

  const handleSubmit = async () => {
    if (submitting) {
      return;
    }

    const validation = validateCommunityName(name);
    if (!validation.valid) {
      setNameError(validation.error ?? 'Nome inválido.');
      return;
    }

    setNameError(null);
    setSubmitError(null);
    setIsPaywallLimitError(false);
    setSubmitting(true);

    try {
      const trimmedDescription = description.trim();
      const created = await createCommunity({
        name: name.trim(),
        description: trimmedDescription.length > 0 ? trimmedDescription : undefined,
        visibility,
        timezone: timezone.trim() || DEFAULT_TIMEZONE,
      });
      onCreated(created);
      onClose();
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível criar a comunidade. Tente novamente.',
      );
      const lowerMessage = extracted.message.toLowerCase();
      const limitHit =
        extracted.code === 'PAYWALL_LIMIT_EXCEEDED' ||
        (extracted.status === 403 &&
          (lowerMessage.includes('limite') ||
            lowerMessage.includes('limit') ||
            lowerMessage.includes('premium') ||
            lowerMessage.includes('pro')));
      setIsPaywallLimitError(limitHit);
      setSubmitError(extracted.message);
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
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityLabel="Fechar modal"
        />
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
            <Text variant="h2">Nova comunidade</Text>
            <Pressable
              testID="create-community-close"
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
            contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.lg }}
            showsVerticalScrollIndicator={false}
          >
            <Input
              testID="create-community-name-input"
              label="Nome da comunidade"
              placeholder="Ex.: Maratona ENEM 2026"
              value={name}
              onChangeText={(value) => {
                setName(value);
                if (nameError) {
                  setNameError(null);
                }
              }}
              error={nameError ?? undefined}
              maxLength={80}
            />

            <View style={{ gap: spacing.xs }}>
              <Input
                testID="create-community-description-input"
                label="Descrição (opcional)"
                placeholder="Qual o objetivo desse grupo de estudos?"
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={3}
                maxLength={DESCRIPTION_MAX_LENGTH}
                style={styles.multilineInput}
                textAlignVertical="top"
              />
              <Text variant="caption" style={styles.charCount}>
                {description.length}/{DESCRIPTION_MAX_LENGTH}
              </Text>
            </View>

            <View style={{ gap: spacing.xs }}>
              <Text variant="label">Visibilidade</Text>
              <View style={[styles.toggleRow, { gap: spacing.sm }]}>
                <Pressable
                  testID="visibility-option-PUBLIC"
                  accessibilityRole="button"
                  accessibilityState={{ selected: visibility === 'PUBLIC' }}
                  onPress={() => setVisibility('PUBLIC')}
                  style={[
                    styles.toggleOption,
                    {
                      borderRadius: radii.md,
                      borderColor:
                        visibility === 'PUBLIC' ? colors.primary : colors.border,
                      backgroundColor:
                        visibility === 'PUBLIC'
                          ? colors.primaryLight
                          : colors.bgSecondary,
                      padding: spacing.md,
                      gap: spacing.xs,
                    },
                  ]}
                >
                  <View style={[styles.optionHeader, { gap: spacing.xs }]}>
                    <Globe
                      size={16}
                      color={
                        visibility === 'PUBLIC' ? colors.primary : colors.textMuted
                      }
                    />
                    <Text
                      variant="label"
                      color={
                        visibility === 'PUBLIC' ? colors.primary : colors.textMain
                      }
                    >
                      Pública
                    </Text>
                  </View>
                  <Text variant="caption">Qualquer estudante pode entrar</Text>
                </Pressable>

                <Pressable
                  testID="visibility-option-PRIVATE"
                  accessibilityRole="button"
                  accessibilityState={{ selected: visibility === 'PRIVATE' }}
                  onPress={() => setVisibility('PRIVATE')}
                  style={[
                    styles.toggleOption,
                    {
                      borderRadius: radii.md,
                      borderColor:
                        visibility === 'PRIVATE' ? colors.primary : colors.border,
                      backgroundColor:
                        visibility === 'PRIVATE'
                          ? colors.primaryLight
                          : colors.bgSecondary,
                      padding: spacing.md,
                      gap: spacing.xs,
                    },
                  ]}
                >
                  <View style={[styles.optionHeader, { gap: spacing.xs }]}>
                    <Lock
                      size={16}
                      color={
                        visibility === 'PRIVATE' ? colors.primary : colors.textMuted
                      }
                    />
                    <Text
                      variant="label"
                      color={
                        visibility === 'PRIVATE' ? colors.primary : colors.textMain
                      }
                    >
                      Privada
                    </Text>
                  </View>
                  <Text variant="caption">Exige aprovação para entrar</Text>
                </Pressable>
              </View>
            </View>

            <Input
              testID="create-community-timezone-input"
              label="Fuso horário"
              value={timezone}
              onChangeText={setTimezone}
              autoCapitalize="none"
              autoCorrect={false}
              helperText="Padrão: America/Sao_Paulo"
            />

            {submitError ? (
              <View
                accessibilityRole="alert"
                style={[
                  styles.errorBox,
                  {
                    backgroundColor: colors.dangerLight,
                    borderColor: colors.dangerBorder,
                    borderRadius: radii.md,
                    padding: spacing.md,
                    gap: spacing.sm,
                  },
                ]}
              >
                <Text variant="caption" color={colors.dangerText}>
                  {submitError}
                </Text>
                {isPaywallLimitError ? (
                  <Button
                    testID="create-community-upgrade-button"
                    title="Desbloquear comunidades ilimitadas"
                    variant="primary"
                    size="sm"
                    fullWidth
                    leftIcon={<Crown size={14} color={colors.textInverse} />}
                    onPress={() => {
                      onClose();
                      router.push('/paywall?source=communities' as Href);
                    }}
                  />
                ) : null}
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
                testID="create-community-submit"
                title="Criar comunidade"
                variant="primary"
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
    maxHeight: '88%',
    borderTopWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  multilineInput: {
    minHeight: 84,
  },
  charCount: {
    textAlign: 'right',
  },
  toggleRow: {
    flexDirection: 'row',
  },
  toggleOption: {
    flex: 1,
    borderWidth: 1.5,
  },
  optionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  errorBox: {
    borderWidth: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    marginTop: 4,
  },
  flexOne: {
    flex: 1,
  },
});
