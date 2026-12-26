import React, { useEffect, useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Camera, ImagePlus, Trash2, X } from 'lucide-react-native';
import type { UpdateUserData, User } from '@studywithus/shared/types';

import { Button, Input, Text } from '@/components/ui';
import { extractApiError } from '@/services/authService';
import {
  updateUserProfile,
  uploadUserAvatar,
  uploadUserBanner,
} from '@/services/userAccountService';
import { useTheme } from '@/theme';

export interface EditProfileModalProps {
  visible: boolean;
  user: User;
  onClose: () => void;
  onSaved: (updated: User) => void;
}

const BIRTH_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function getInitials(name?: string): string {
  const cleaned = name?.trim();
  if (!cleaned) {
    return 'SU';
  }
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function EditProfileModal({
  visible,
  user,
  onClose,
  onSaved,
}: EditProfileModalProps) {
  const { colors, radii, spacing } = useTheme();

  const [name, setName] = useState(user.name ?? '');
  const [institution, setInstitution] = useState(user.institution ?? '');
  const [course, setCourse] = useState(user.course ?? '');
  const [studyGoal, setStudyGoal] = useState(user.studyGoal ?? '');
  const [birthDate, setBirthDate] = useState(user.birthDate ?? '');
  const [bio, setBio] = useState(user.bio ?? '');

  const [pendingAvatarUri, setPendingAvatarUri] = useState<string | null>(null);
  const [pendingBannerUri, setPendingBannerUri] = useState<string | null>(null);
  const [removeBanner, setRemoveBanner] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      return;
    }
    setName(user.name ?? '');
    setInstitution(user.institution ?? '');
    setCourse(user.course ?? '');
    setStudyGoal(user.studyGoal ?? '');
    setBirthDate(user.birthDate ?? '');
    setBio(user.bio ?? '');
    setPendingAvatarUri(null);
    setPendingBannerUri(null);
    setRemoveBanner(false);
    setError(null);
  }, [user, visible]);

  const pickImage = async (target: 'avatar' | 'banner') => {
    setError(null);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError('Permita o acesso à galeria para escolher uma imagem.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: target === 'avatar' ? [1, 1] : [16, 9],
        quality: 0.9,
      });

      if (result.canceled || !result.assets?.[0]?.uri) {
        return;
      }

      const uri = result.assets[0].uri;
      if (target === 'avatar') {
        setPendingAvatarUri(uri);
      } else {
        setPendingBannerUri(uri);
        setRemoveBanner(false);
      }
    } catch {
      setError('Não foi possível abrir a galeria. Tente novamente.');
    }
  };

  const handleSave = async () => {
    if (saving) {
      return;
    }

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('O nome é obrigatório.');
      return;
    }

    const trimmedBirthDate = birthDate.trim();
    if (trimmedBirthDate && !BIRTH_DATE_REGEX.test(trimmedBirthDate)) {
      setError('Informe a data de nascimento no formato AAAA-MM-DD.');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      let latestUser: User = user;

      if (pendingAvatarUri) {
        latestUser = await uploadUserAvatar(pendingAvatarUri);
      }

      if (pendingBannerUri) {
        latestUser = await uploadUserBanner(pendingBannerUri);
      }

      const payload: UpdateUserData = {
        name: trimmedName,
        institution: institution.trim() || undefined,
        course: course.trim() || undefined,
        studyGoal: studyGoal.trim() || undefined,
        birthDate: trimmedBirthDate || undefined,
        bio: bio.trim() || undefined,
        ...(removeBanner && !pendingBannerUri ? { removeBanner: true } : {}),
      };

      latestUser = await updateUserProfile(payload);
      onSaved(latestUser);
      onClose();
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível salvar as alterações do perfil.',
      );
      setError(extracted.message);
    } finally {
      setSaving(false);
    }
  };

  const displayedBannerUri = removeBanner
    ? null
    : (pendingBannerUri ?? user.bannerUrl ?? null);
  const displayedAvatarUri = pendingAvatarUri ?? user.avatarUrl ?? null;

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
          <Pressable
            testID="edit-profile-close-button"
            accessibilityRole="button"
            accessibilityLabel="Fechar edição de perfil"
            disabled={saving}
            onPress={onClose}
            style={styles.headerIconButton}
          >
            <X size={22} color={colors.textMain} />
          </Pressable>
          <Text variant="h3">Editar perfil</Text>
          <Button
            testID="edit-profile-save-button"
            title="Salvar"
            size="sm"
            loading={saving}
            onPress={() => {
              void handleSave();
            }}
          />
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flexOne}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              padding: spacing.lg,
              gap: spacing.lg,
              paddingBottom: spacing['3xl'],
            }}
          >
            {error ? (
              <View
                testID="edit-profile-error"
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

            {/* Banner Picker */}
            <View style={{ gap: spacing.sm }}>
              <Text variant="label">Banner do perfil</Text>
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
                {displayedBannerUri ? (
                  <Image
                    source={{ uri: displayedBannerUri }}
                    style={styles.bannerImage}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={styles.bannerPlaceholder}>
                    <ImagePlus size={24} color={colors.textMuted} />
                    <Text variant="caption">Nenhum banner selecionado</Text>
                  </View>
                )}
              </View>
              <View style={[styles.mediaActionsRow, { gap: spacing.sm }]}>
                <Button
                  testID="edit-profile-pick-banner-button"
                  title="Escolher banner"
                  variant="secondary"
                  size="sm"
                  disabled={saving}
                  leftIcon={<ImagePlus size={14} color={colors.textMain} />}
                  onPress={() => {
                    void pickImage('banner');
                  }}
                />
                {displayedBannerUri || user.bannerUrl ? (
                  <Button
                    testID="edit-profile-remove-banner-button"
                    title={removeBanner ? 'Manter banner' : 'Remover banner'}
                    variant="ghost"
                    size="sm"
                    disabled={saving}
                    leftIcon={<Trash2 size={14} color={colors.primary} />}
                    onPress={() => {
                      if (pendingBannerUri) {
                        setPendingBannerUri(null);
                      } else {
                        setRemoveBanner((prev) => !prev);
                      }
                    }}
                  />
                ) : null}
              </View>
            </View>

            {/* Avatar Picker */}
            <View style={[styles.avatarSection, { gap: spacing.md }]}>
              <View
                style={[
                  styles.avatarPreview,
                  {
                    backgroundColor: colors.primaryLight,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                {displayedAvatarUri ? (
                  <Image
                    source={{ uri: displayedAvatarUri }}
                    style={styles.avatarImage}
                    resizeMode="cover"
                  />
                ) : (
                  <Text variant="h2" color={colors.primary}>
                    {getInitials(name || user.name)}
                  </Text>
                )}
              </View>
              <View style={{ flex: 1, gap: spacing.xs }}>
                <Text variant="label">Foto de perfil</Text>
                <Button
                  testID="edit-profile-pick-avatar-button"
                  title="Alterar foto"
                  variant="secondary"
                  size="sm"
                  disabled={saving}
                  leftIcon={<Camera size={14} color={colors.textMain} />}
                  onPress={() => {
                    void pickImage('avatar');
                  }}
                />
              </View>
            </View>

            {/* Fields */}
            <View style={{ gap: spacing.md }}>
              <Input
                testID="edit-profile-name-input"
                label="Nome *"
                value={name}
                onChangeText={setName}
                placeholder="Seu nome completo"
                autoCapitalize="words"
                editable={!saving}
              />

              <Input
                testID="edit-profile-institution-input"
                label="Instituição"
                value={institution}
                onChangeText={setInstitution}
                placeholder="Ex: USP, UNICAMP, Escola..."
                editable={!saving}
              />

              <Input
                testID="edit-profile-course-input"
                label="Curso"
                value={course}
                onChangeText={setCourse}
                placeholder="Ex: Ciência da Computação, Medicina..."
                editable={!saving}
              />

              <Input
                testID="edit-profile-study-goal-input"
                label="Objetivo de estudo"
                value={studyGoal}
                onChangeText={setStudyGoal}
                placeholder="Ex: Aprovação no ENEM, Residência..."
                editable={!saving}
              />

              <Input
                testID="edit-profile-birth-date-input"
                label="Data de nascimento"
                value={birthDate}
                onChangeText={setBirthDate}
                placeholder="AAAA-MM-DD"
                helperText="Formato: AAAA-MM-DD (ex: 2001-05-14)"
                autoCapitalize="none"
                editable={!saving}
              />

              <Input
                testID="edit-profile-bio-input"
                label="Bio"
                value={bio}
                onChangeText={setBio}
                placeholder="Conte um pouco sobre sua rotina de estudos..."
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                style={styles.bioInput}
                editable={!saving}
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  headerIconButton: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    borderWidth: 1,
  },
  bannerPreview: {
    height: 120,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
  bannerPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  mediaActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  avatarSection: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarPreview: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  bioInput: {
    minHeight: 96,
  },
});
