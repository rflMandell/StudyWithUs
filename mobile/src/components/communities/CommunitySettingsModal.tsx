import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { CalendarDays, Camera, Globe, Lock, Trash2, X } from 'lucide-react-native';
import type { Community, CommunityVisibility } from '@studywithus/shared/types';
import { validateCommunityName } from '@studywithus/shared/utils';

import { Button, Input, Text } from '@/components/ui';
import { extractApiError } from '@/services/authService';
import {
  addCommunityFreeDay,
  getCommunityFreeDays,
  removeCommunityFreeDay,
  updateCommunity,
  uploadCommunityBanner,
  uploadCommunityCover,
} from '@/services/communityService';
import { useTheme } from '@/theme';

const DESCRIPTION_MAX_LENGTH = 500;

const COMMON_TIMEZONES = [
  'America/Sao_Paulo',
  'America/Manaus',
  'America/Fortaleza',
  'America/Recife',
  'America/Belem',
  'America/Cuiaba',
  'America/New_York',
  'Europe/Lisbon',
  'UTC',
] as const;

const RANKING_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'WEEKLY', label: 'Semanal' },
  { value: 'MONTHLY', label: 'Mensal' },
  { value: 'ALL_TIME', label: 'Geral' },
];

const WEEK_DAYS: ReadonlyArray<{ day: number; label: string }> = [
  { day: 1, label: 'Seg' },
  { day: 2, label: 'Ter' },
  { day: 3, label: 'Qua' },
  { day: 4, label: 'Qui' },
  { day: 5, label: 'Sex' },
  { day: 6, label: 'Sáb' },
  { day: 7, label: 'Dom' },
];

export interface CommunitySettingsModalProps {
  visible: boolean;
  community: Community;
  onClose: () => void;
  onSaved: (updated: Community) => void;
}

export function CommunitySettingsModal({
  visible,
  community,
  onClose,
  onSaved,
}: CommunitySettingsModalProps) {
  const { colors, radii, spacing } = useTheme();

  const [name, setName] = useState(community.name);
  const [description, setDescription] = useState(community.description ?? '');
  const [visibility, setVisibility] = useState<CommunityVisibility>(community.visibility);
  const [timezone, setTimezone] = useState(community.timezone || 'America/Sao_Paulo');
  const [rankingType, setRankingType] = useState(community.rankingType || 'WEEKLY');

  const [localCoverUri, setLocalCoverUri] = useState<string | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [localBannerUri, setLocalBannerUri] = useState<string | null>(null);
  const [removeBanner, setRemoveBanner] = useState(false);

  const [freeDays, setFreeDays] = useState<number[]>([]);
  const [togglingDay, setTogglingDay] = useState<number | null>(null);

  const [nameError, setNameError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const timezoneOptions = useMemo(() => {
    const current = community.timezone?.trim();
    if (current && !(COMMON_TIMEZONES as readonly string[]).includes(current)) {
      return [current, ...COMMON_TIMEZONES];
    }
    return [...COMMON_TIMEZONES];
  }, [community.timezone]);

  useEffect(() => {
    if (!visible) {
      return;
    }
    setName(community.name);
    setDescription(community.description ?? '');
    setVisibility(community.visibility);
    setTimezone(community.timezone || 'America/Sao_Paulo');
    setRankingType(community.rankingType || 'WEEKLY');
    setLocalCoverUri(null);
    setRemoveImage(false);
    setLocalBannerUri(null);
    setRemoveBanner(false);
    setNameError(null);
    setSubmitError(null);
    setSaving(false);

    let cancelled = false;
    void (async () => {
      try {
        const days = await getCommunityFreeDays(community.id);
        if (!cancelled) {
          setFreeDays(days);
        }
      } catch {
        if (!cancelled) {
          setFreeDays([]);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [visible, community]);

  const pickImage = async (target: 'cover' | 'banner') => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setSubmitError('Permissão para acessar a galeria negada.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: target === 'cover' ? [1, 1] : [16, 9],
        quality: 0.9,
      });

      if (!result.canceled && result.assets[0]?.uri) {
        const uri = result.assets[0].uri;
        if (target === 'cover') {
          setLocalCoverUri(uri);
          setRemoveImage(false);
        } else {
          setLocalBannerUri(uri);
          setRemoveBanner(false);
        }
      }
    } catch {
      setSubmitError('Não foi possível selecionar a imagem.');
    }
  };

  const handleToggleFreeDay = async (day: number) => {
    if (togglingDay !== null) {
      return;
    }
    setTogglingDay(day);
    setSubmitError(null);

    const isSelected = freeDays.includes(day);
    try {
      if (isSelected) {
        await removeCommunityFreeDay(community.id, day);
        setFreeDays((prev) => prev.filter((item) => item !== day));
      } else {
        await addCommunityFreeDay(community.id, day);
        setFreeDays((prev) => [...prev, day].sort((a, b) => a - b));
      }
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível atualizar os dias livres.',
      );
      setSubmitError(extracted.message);
    } finally {
      setTogglingDay(null);
    }
  };

  const handleSave = async () => {
    if (saving) {
      return;
    }
    const validation = validateCommunityName(name);
    if (!validation.valid) {
      setNameError(validation.error ?? 'Nome inválido.');
      return;
    }

    setNameError(null);
    setSubmitError(null);
    setSaving(true);

    try {
      let updated = await updateCommunity(community.id, {
        name: name.trim(),
        description: description.trim(),
        visibility,
        timezone,
        rankingType,
        removeImage: removeImage || undefined,
        removeBanner: removeBanner || undefined,
      });

      if (localCoverUri) {
        updated = await uploadCommunityCover(community.id, localCoverUri);
      }
      if (localBannerUri) {
        updated = await uploadCommunityBanner(community.id, localBannerUri);
      }

      onSaved(updated);
      onClose();
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível salvar as configurações da comunidade.',
      );
      setSubmitError(extracted.message);
    } finally {
      setSaving(false);
    }
  };

  const previewBanner = removeBanner ? null : localBannerUri ?? community.bannerUrl;
  const previewCover = removeImage ? null : localCoverUri ?? community.imageUrl;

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
            <Text variant="h2">Configurações</Text>
            <Pressable
              testID="settings-modal-close"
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
            contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xl }}
            showsVerticalScrollIndicator={false}
          >
            {/* Banner & Cover */}
            <View style={{ gap: spacing.sm }}>
              <Text variant="label">Banner</Text>
              <View
                style={[
                  styles.bannerPreview,
                  {
                    backgroundColor: colors.bgSecondary,
                    borderColor: colors.border,
                    borderRadius: radii.md,
                  },
                ]}
              >
                {previewBanner ? (
                  <Image
                    source={{ uri: previewBanner }}
                    style={styles.fullSize}
                    resizeMode="cover"
                  />
                ) : (
                  <Text variant="caption">Sem banner</Text>
                )}
              </View>
              <View style={[styles.inlineRow, { gap: spacing.sm }]}>
                <Button
                  testID="pick-banner-button"
                  title="Alterar banner"
                  variant="secondary"
                  size="sm"
                  leftIcon={<Camera size={14} color={colors.textMain} />}
                  onPress={() => {
                    void pickImage('banner');
                  }}
                />
                {previewBanner ? (
                  <Button
                    testID="remove-banner-button"
                    title="Remover"
                    variant="ghost"
                    size="sm"
                    leftIcon={<Trash2 size={14} color={colors.danger} />}
                    textStyle={{ color: colors.danger }}
                    onPress={() => {
                      setLocalBannerUri(null);
                      setRemoveBanner(true);
                    }}
                  />
                ) : null}
              </View>
            </View>

            <View style={{ gap: spacing.sm }}>
              <Text variant="label">Foto de capa</Text>
              <View style={[styles.inlineRow, { gap: spacing.md }]}>
                <View
                  style={[
                    styles.coverPreview,
                    {
                      backgroundColor: colors.bgSecondary,
                      borderColor: colors.border,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  {previewCover ? (
                    <Image
                      source={{ uri: previewCover }}
                      style={styles.fullSize}
                      resizeMode="cover"
                    />
                  ) : (
                    <Text variant="caption">Sem capa</Text>
                  )}
                </View>
                <View style={{ gap: spacing.xs }}>
                  <Button
                    testID="pick-cover-button"
                    title="Alterar capa"
                    variant="secondary"
                    size="sm"
                    leftIcon={<Camera size={14} color={colors.textMain} />}
                    onPress={() => {
                      void pickImage('cover');
                    }}
                  />
                  {previewCover ? (
                    <Button
                      testID="remove-cover-button"
                      title="Remover capa"
                      variant="ghost"
                      size="sm"
                      leftIcon={<Trash2 size={14} color={colors.danger} />}
                      textStyle={{ color: colors.danger }}
                      onPress={() => {
                        setLocalCoverUri(null);
                        setRemoveImage(true);
                      }}
                    />
                  ) : null}
                </View>
              </View>
            </View>

            {/* Name & description */}
            <Input
              testID="settings-name-input"
              label="Nome da comunidade"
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
                testID="settings-description-input"
                label="Descrição"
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

            {/* Visibility */}
            <View style={{ gap: spacing.xs }}>
              <Text variant="label">Visibilidade</Text>
              <View style={[styles.inlineRow, { gap: spacing.sm }]}>
                {(['PUBLIC', 'PRIVATE'] as const).map((option) => {
                  const selected = visibility === option;
                  return (
                    <Pressable
                      key={option}
                      testID={`settings-visibility-${option}`}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setVisibility(option)}
                      style={[
                        styles.chipOption,
                        styles.flexOne,
                        {
                          borderRadius: radii.md,
                          borderColor: selected ? colors.primary : colors.border,
                          backgroundColor: selected
                            ? colors.primaryLight
                            : colors.bgSecondary,
                          paddingVertical: spacing.sm + 2,
                          gap: spacing.xs,
                        },
                      ]}
                    >
                      {option === 'PUBLIC' ? (
                        <Globe
                          size={15}
                          color={selected ? colors.primary : colors.textMuted}
                        />
                      ) : (
                        <Lock
                          size={15}
                          color={selected ? colors.primary : colors.textMuted}
                        />
                      )}
                      <Text
                        variant="label"
                        color={selected ? colors.primary : colors.textMain}
                      >
                        {option === 'PUBLIC' ? 'Pública' : 'Privada'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Ranking type */}
            <View style={{ gap: spacing.xs }}>
              <Text variant="label">Tipo de ranking</Text>
              <View style={[styles.wrapRow, { gap: spacing.xs }]}>
                {RANKING_OPTIONS.map((option) => {
                  const selected = rankingType === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      testID={`settings-ranking-${option.value}`}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setRankingType(option.value)}
                      style={[
                        styles.pillOption,
                        {
                          borderRadius: radii.pill,
                          borderColor: selected ? colors.primary : colors.border,
                          backgroundColor: selected
                            ? colors.primaryLight
                            : colors.bgSecondary,
                          paddingHorizontal: spacing.md,
                          paddingVertical: spacing.xs + 2,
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
            </View>

            {/* Timezone */}
            <View style={{ gap: spacing.xs }}>
              <Text variant="label">Fuso horário</Text>
              <View style={[styles.wrapRow, { gap: spacing.xs }]}>
                {timezoneOptions.map((tz) => {
                  const selected = timezone === tz;
                  return (
                    <Pressable
                      key={tz}
                      testID={`settings-timezone-${tz}`}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setTimezone(tz)}
                      style={[
                        styles.pillOption,
                        {
                          borderRadius: radii.pill,
                          borderColor: selected ? colors.primary : colors.border,
                          backgroundColor: selected
                            ? colors.primaryLight
                            : colors.bgSecondary,
                          paddingHorizontal: spacing.md,
                          paddingVertical: spacing.xs + 2,
                        },
                      ]}
                    >
                      <Text
                        variant="caption"
                        color={selected ? colors.primary : colors.textMain}
                      >
                        {tz}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Free days */}
            <View style={{ gap: spacing.xs }}>
              <View style={[styles.inlineRow, { gap: spacing.xs }]}>
                <CalendarDays size={16} color={colors.primary} />
                <Text variant="label">Dias Livres</Text>
              </View>
              <Text variant="caption">
                Dias em que a ofensiva não é quebrada mesmo sem check-in.
              </Text>
              <View style={[styles.wrapRow, { gap: spacing.xs }]}>
                {WEEK_DAYS.map((item) => {
                  const selected = freeDays.includes(item.day);
                  const busy = togglingDay === item.day;
                  return (
                    <Pressable
                      key={item.day}
                      testID={`free-day-${item.day}`}
                      accessibilityRole="button"
                      accessibilityState={{ selected, disabled: busy }}
                      disabled={busy}
                      onPress={() => {
                        void handleToggleFreeDay(item.day);
                      }}
                      style={[
                        styles.dayChip,
                        {
                          borderRadius: radii.md,
                          borderColor: selected ? colors.primary : colors.border,
                          backgroundColor: selected
                            ? colors.primary
                            : colors.bgSecondary,
                          opacity: busy ? 0.6 : 1,
                        },
                      ]}
                    >
                      <Text
                        variant="label"
                        color={selected ? colors.textInverse : colors.textMain}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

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
                  },
                ]}
              >
                <Text variant="caption" color={colors.dangerText}>
                  {submitError}
                </Text>
              </View>
            ) : null}

            <View style={[styles.inlineRow, { gap: spacing.sm }]}>
              <Button
                title="Cancelar"
                variant="secondary"
                onPress={onClose}
                style={styles.flexOne}
              />
              <Button
                testID="settings-save-button"
                title="Salvar alterações"
                variant="primary"
                loading={saving}
                onPress={() => {
                  void handleSave();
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
    maxHeight: '92%',
    borderTopWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bannerPreview: {
    height: 96,
    width: '100%',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  coverPreview: {
    width: 68,
    height: 68,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fullSize: {
    width: '100%',
    height: '100%',
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  multilineInput: {
    minHeight: 80,
  },
  charCount: {
    textAlign: 'right',
  },
  chipOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  pillOption: {
    borderWidth: 1.5,
  },
  dayChip: {
    minWidth: 46,
    paddingVertical: 10,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  errorBox: {
    borderWidth: 1,
  },
  flexOne: {
    flex: 1,
  },
});
