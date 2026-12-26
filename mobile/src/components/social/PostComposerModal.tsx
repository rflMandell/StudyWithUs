import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Camera, Image as ImageIcon, Trash2, X } from 'lucide-react-native';
import type { Checkin, Community } from '@studywithus/shared/types';
import { generateUUID, validateCheckinCaption } from '@studywithus/shared/utils';

import { Button, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useOfflineSync } from '@/context/OfflineSyncContext';
import { extractApiError } from '@/services/authService';
import { createCheckin } from '@/services/checkinService';
import { uploadCheckinMedia, type UploadStage } from '@/services/mediaService';
import { persistLocalMedia } from '@/services/offlineMediaStore';
import { useTheme } from '@/theme';

import { NativeCameraModal } from './NativeCameraModal';

const MAX_CAPTION_LENGTH = 1000;

const STAGE_LABELS: Record<UploadStage | 'publishing', string> = {
  compressing: 'Comprimindo imagem...',
  requesting_url: 'Preparando envio...',
  uploading: 'Enviando foto...',
  confirming: 'Finalizando foto...',
  done: 'Foto pronta!',
  publishing: 'Publicando...',
};

export interface PostComposerModalProps {
  visible: boolean;
  communities: Community[];
  initialCommunityId?: string | null;
  initialImageUri?: string | null;
  initialImageFilename?: string | null;
  initialCaption?: string | null;
  initialSubject?: string | null;
  initialDurationMinutes?: number | null;
  onClose: () => void;
  onPublished?: (checkin: Checkin) => void;
  onQueuedOffline?: () => void;
}

function isTransientNetworkError(error: unknown): boolean {
  const { status } = extractApiError(error);
  return status === undefined || status >= 500 || status === 408 || status === 429;
}

export function PostComposerModal({
  visible,
  communities,
  initialCommunityId = null,
  initialImageUri = null,
  initialImageFilename = null,
  initialCaption = null,
  initialSubject = null,
  initialDurationMinutes = null,
  onClose,
  onPublished,
  onQueuedOffline,
}: PostComposerModalProps) {
  const { colors, radii, spacing, typography } = useTheme();
  const { user } = useAuth();
  const offlineSync = useOfflineSync();

  const [selectedCommunityId, setSelectedCommunityId] = useState<string | null>(
    initialCommunityId
  );
  const [caption, setCaption] = useState('');
  const [countsAsCheckin, setCountsAsCheckin] = useState(true);
  const [imageUri, setImageUri] = useState<string | null>(initialImageUri);
  const [imageFilename, setImageFilename] = useState<string | null>(initialImageFilename);
  const [cameraVisible, setCameraVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [stageLabel, setStageLabel] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const draftLoadedRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(generateUUID());
  const wasVisibleRef = useRef(false);

  const effectiveCountsAsCheckin =
    selectedCommunityId !== null ? true : countsAsCheckin;

  useEffect(() => {
    const justOpened = visible && !wasVisibleRef.current;
    wasVisibleRef.current = visible;

    if (!justOpened) {
      return;
    }

    setErrorMessage(null);
    setStageLabel(null);
    setIsSubmitting(false);
    idempotencyKeyRef.current = generateUUID();

    const hasInitialCaption =
      typeof initialCaption === 'string' && initialCaption.trim().length > 0;

    if (initialImageUri || hasInitialCaption) {
      setSelectedCommunityId(initialCommunityId);
      setImageUri(initialImageUri);
      setImageFilename(initialImageFilename);
      setCaption(hasInitialCaption ? initialCaption : '');
      setCountsAsCheckin(true);
      draftLoadedRef.current = true;
      return;
    }

    draftLoadedRef.current = false;
    setSelectedCommunityId(initialCommunityId);
    setImageUri(null);
    setImageFilename(null);
    setCaption('');
    setCountsAsCheckin(true);

    const draft = offlineSync.loadDraft();
    if (draft) {
      setCaption(draft.caption ?? '');
      setSelectedCommunityId(draft.communityId ?? null);
      setCountsAsCheckin(draft.countsAsCheckin);
      if (draft.localMediaUri) {
        setImageUri(draft.localMediaUri);
        setImageFilename(draft.localMediaUri.split('/').pop() ?? null);
      }
    }
    draftLoadedRef.current = true;
  }, [
    initialCaption,
    initialCommunityId,
    initialImageFilename,
    initialImageUri,
    offlineSync,
    visible,
  ]);

  useEffect(() => {
    if (!visible || !draftLoadedRef.current || isSubmitting) {
      return;
    }

    const timer = setTimeout(() => {
      if (!caption.trim() && !imageUri) {
        offlineSync.clearDraft();
        return;
      }
      offlineSync.saveDraft({
        caption,
        communityId: selectedCommunityId,
        countsAsCheckin: effectiveCountsAsCheckin,
        localMediaUri: imageUri,
      });
    }, 350);

    return () => {
      clearTimeout(timer);
    };
  }, [
    caption,
    effectiveCountsAsCheckin,
    imageUri,
    isSubmitting,
    offlineSync,
    selectedCommunityId,
    visible,
  ]);

  const resetLocalState = useCallback(() => {
    setCaption('');
    setImageUri(null);
    setImageFilename(null);
    setCountsAsCheckin(true);
    setSelectedCommunityId(initialCommunityId);
    setStageLabel(null);
    setErrorMessage(null);
    idempotencyKeyRef.current = generateUUID();
  }, [initialCommunityId]);

  const handleDiscardDraft = useCallback(() => {
    offlineSync.clearDraft();
    resetLocalState();
  }, [offlineSync, resetLocalState]);

  const handlePickGallery = useCallback(async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setErrorMessage('Permita o acesso à galeria para anexar uma foto.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.9,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        const asset = result.assets[0];
        setImageUri(asset.uri);
        setImageFilename(asset.fileName ?? null);
        setErrorMessage(null);
      }
    } catch {
      setErrorMessage('Não foi possível abrir a galeria.');
    }
  }, []);

  const handleCameraCapture = useCallback((uri: string, filename?: string) => {
    setCameraVisible(false);
    setImageUri(uri);
    setImageFilename(filename ?? null);
    setErrorMessage(null);
  }, []);

  const queuePostOffline = useCallback(async () => {
    let persistedUri: string | null = null;
    if (imageUri) {
      try {
        persistedUri = await persistLocalMedia(imageUri);
      } catch {
        persistedUri = imageUri;
      }
    }

    const selectedCommunityName = selectedCommunityId
      ? (communities.find((c) => c.id === selectedCommunityId)?.name ?? null)
      : null;

    const normalizedSubject =
      typeof initialSubject === 'string' && initialSubject.trim().length > 0
        ? initialSubject.trim()
        : undefined;
    const normalizedDurationMinutes =
      typeof initialDurationMinutes === 'number' &&
      Number.isFinite(initialDurationMinutes) &&
      initialDurationMinutes > 0
        ? Math.round(initialDurationMinutes)
        : undefined;

    offlineSync.enqueueCheckin({
      payload: {
        communityId: selectedCommunityId,
        caption: caption.trim(),
        countsAsCheckin: effectiveCountsAsCheckin,
        ...(normalizedSubject ? { subject: normalizedSubject } : {}),
        ...(normalizedDurationMinutes !== undefined
          ? { durationMinutes: normalizedDurationMinutes }
          : {}),
      },
      localMediaUri: persistedUri,
      author: {
        id: user?.id ?? '',
        username: user?.username,
        name: user?.name ?? 'Você',
        avatarUrl: user?.avatarUrl ?? null,
        level: user?.level,
        title: user?.activeTitle,
        avatarBorder: user?.activeAvatarBorder,
      },
      communityName: selectedCommunityName,
      idempotencyKey: idempotencyKeyRef.current,
    });

    offlineSync.clearDraft();
    Alert.alert(
      'Salvo na fila offline',
      'Salvo na fila offline — será publicado ao reconectar.'
    );
    resetLocalState();
    onQueuedOffline?.();
    onClose();
  }, [
    caption,
    communities,
    effectiveCountsAsCheckin,
    imageUri,
    initialDurationMinutes,
    initialSubject,
    offlineSync,
    onClose,
    onQueuedOffline,
    resetLocalState,
    selectedCommunityId,
    user,
  ]);

  const handleSubmit = useCallback(async () => {
    if (isSubmitting) {
      return;
    }

    const trimmedCaption = caption.trim();
    if (!trimmedCaption && !imageUri) {
      setErrorMessage('Adicione uma legenda ou uma foto para publicar.');
      return;
    }

    const validation = validateCheckinCaption(caption, MAX_CAPTION_LENGTH);
    if (!validation.valid) {
      setErrorMessage(validation.error ?? 'Legenda inválida.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      if (!offlineSync.isOnline) {
        await queuePostOffline();
        return;
      }

      let mediaKeys: string[] = [];
      if (imageUri) {
        const asset = await uploadCheckinMedia(
          imageUri,
          selectedCommunityId ?? undefined,
          (stage) => {
            setStageLabel(STAGE_LABELS[stage] ?? 'Enviando foto...');
          }
        );
        mediaKeys = [asset.storageKey];
      }

      const normalizedSubject =
        typeof initialSubject === 'string' && initialSubject.trim().length > 0
          ? initialSubject.trim()
          : undefined;
      const normalizedDurationMinutes =
        typeof initialDurationMinutes === 'number' &&
        Number.isFinite(initialDurationMinutes) &&
        initialDurationMinutes > 0
          ? Math.round(initialDurationMinutes)
          : undefined;

      setStageLabel(STAGE_LABELS.publishing);
      const created = await createCheckin(
        {
          communityId: selectedCommunityId,
          caption: trimmedCaption,
          mediaKeys,
          countsAsCheckin: effectiveCountsAsCheckin,
          ...(normalizedSubject ? { subject: normalizedSubject } : {}),
          ...(normalizedDurationMinutes !== undefined
            ? { durationMinutes: normalizedDurationMinutes }
            : {}),
        },
        idempotencyKeyRef.current
      );

      offlineSync.clearDraft();
      resetLocalState();
      onPublished?.(created);
      onClose();
    } catch (error) {
      if (isTransientNetworkError(error)) {
        try {
          await queuePostOffline();
          return;
        } catch {
          setErrorMessage('Não foi possível salvar seu post offline.');
        }
      } else {
        setErrorMessage(
          extractApiError(error, 'Não foi possível publicar seu post.').message
        );
      }
    } finally {
      setIsSubmitting(false);
      setStageLabel(null);
    }
  }, [
    caption,
    effectiveCountsAsCheckin,
    imageUri,
    initialDurationMinutes,
    initialSubject,
    isSubmitting,
    offlineSync,
    onClose,
    onPublished,
    queuePostOffline,
    resetLocalState,
    selectedCommunityId,
  ]);

  const hasContent = Boolean(caption.trim() || imageUri);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.container, { backgroundColor: colors.bgMain }]}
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
            testID="composer-close-button"
            accessibilityRole="button"
            accessibilityLabel="Fechar"
            onPress={onClose}
            hitSlop={8}
          >
            <X size={22} color={colors.textMain} />
          </Pressable>
          <Text variant="h3">Novo post</Text>
          {hasContent ? (
            <Pressable
              testID="composer-discard-draft-button"
              accessibilityRole="button"
              accessibilityLabel="Descartar rascunho"
              onPress={() => void handleDiscardDraft()}
              hitSlop={8}
            >
              <Trash2 size={18} color={colors.textMuted} />
            </Pressable>
          ) : (
            <View style={styles.headerSpacer} />
          )}
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scrollContent,
            { padding: spacing.lg, gap: spacing.lg },
          ]}
        >
          {!offlineSync.isOnline ? (
            <View
              testID="composer-offline-banner"
              style={[
                styles.offlineBanner,
                {
                  borderRadius: radii.md,
                  backgroundColor: colors.warningLight,
                  borderColor: colors.warningBorder,
                  padding: spacing.sm,
                },
              ]}
            >
              <Text variant="caption" color={colors.warningText}>
                Você está offline. Ao publicar, o post será salvo na fila local.
              </Text>
            </View>
          ) : null}

          <View style={{ gap: spacing.xs }}>
            <Text variant="label">Publicar em</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.sm, paddingVertical: 2 }}
            >
              <Pressable
                testID="composer-community-free"
                accessibilityRole="radio"
                accessibilityState={{ selected: selectedCommunityId === null }}
                onPress={() => setSelectedCommunityId(null)}
                style={[
                  styles.communityPill,
                  {
                    borderRadius: radii.pill,
                    backgroundColor:
                      selectedCommunityId === null
                        ? colors.primarySolid
                        : colors.bgSecondary,
                    borderColor:
                      selectedCommunityId === null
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
                      selectedCommunityId === null
                        ? colors.textInverse
                        : colors.textMain,
                  }}
                >
                  Post livre
                </Text>
              </Pressable>

              {communities.map((community) => {
                const isSelected = selectedCommunityId === community.id;
                return (
                  <Pressable
                    key={community.id}
                    testID={`composer-community-${community.id}`}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => {
                      setSelectedCommunityId(community.id);
                      setCountsAsCheckin(true);
                    }}
                    style={[
                      styles.communityPill,
                      {
                        borderRadius: radii.pill,
                        backgroundColor: isSelected
                          ? colors.primarySolid
                          : colors.bgSecondary,
                        borderColor: isSelected ? colors.primarySolid : colors.border,
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        maxWidth: 160,
                        fontSize: typography.sizes.xs,
                        fontFamily: typography.families.sansSemiBold,
                        color: isSelected ? colors.textInverse : colors.textMain,
                      }}
                    >
                      {community.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <View style={{ gap: spacing.xs }}>
            <TextInput
              testID="composer-caption-input"
              multiline
              maxLength={MAX_CAPTION_LENGTH + 50}
              value={caption}
              onChangeText={(text) => {
                setCaption(text);
                if (errorMessage) {
                  setErrorMessage(null);
                }
              }}
              placeholder="O que você estudou hoje? Compartilhe uma conquista, dúvida ou resumo..."
              placeholderTextColor={colors.textMuted}
              style={[
                styles.captionInput,
                {
                  borderRadius: radii.md,
                  borderColor:
                    caption.length > MAX_CAPTION_LENGTH ? colors.danger : colors.border,
                  backgroundColor: colors.bgSecondary,
                  color: colors.textMain,
                  fontFamily: typography.families.sansRegular,
                  fontSize: typography.sizes.base,
                  padding: spacing.md,
                },
              ]}
            />
            <Text
              variant="caption"
              color={
                caption.length > MAX_CAPTION_LENGTH ? colors.danger : colors.textMuted
              }
              style={styles.charCount}
            >
              {caption.length}/{MAX_CAPTION_LENGTH}
            </Text>
          </View>

          <View
            style={[
              styles.switchRow,
              {
                borderRadius: radii.md,
                backgroundColor: colors.bgSecondary,
                borderColor: colors.border,
                padding: spacing.md,
              },
            ]}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="label">Registrar como check-in (+10 pts)</Text>
              <Text variant="caption">
                {selectedCommunityId !== null
                  ? 'Posts em comunidade sempre contam como check-in.'
                  : 'Desative se quiser publicar apenas uma atualização livre.'}
              </Text>
            </View>
            <Switch
              testID="composer-checkin-switch"
              value={effectiveCountsAsCheckin}
              disabled={selectedCommunityId !== null || isSubmitting}
              onValueChange={setCountsAsCheckin}
              trackColor={{ false: colors.borderStrong, true: colors.primarySolid }}
              thumbColor={colors.textInverse}
            />
          </View>

          <View style={[styles.mediaButtonsRow, { gap: spacing.sm }]}>
            <Pressable
              testID="composer-camera-button"
              accessibilityRole="button"
              onPress={() => setCameraVisible(true)}
              style={({ pressed }) => [
                styles.mediaButton,
                {
                  borderRadius: radii.md,
                  borderColor: colors.border,
                  backgroundColor: pressed ? colors.primaryLight : colors.bgSecondary,
                },
              ]}
            >
              <Camera size={18} color={colors.primary} />
              <Text variant="label">Câmera</Text>
            </Pressable>

            <Pressable
              testID="composer-gallery-button"
              accessibilityRole="button"
              onPress={() => void handlePickGallery()}
              style={({ pressed }) => [
                styles.mediaButton,
                {
                  borderRadius: radii.md,
                  borderColor: colors.border,
                  backgroundColor: pressed ? colors.primaryLight : colors.bgSecondary,
                },
              ]}
            >
              <ImageIcon size={18} color={colors.primary} />
              <Text variant="label">Galeria</Text>
            </Pressable>
          </View>

          {imageUri ? (
            <View style={[styles.previewWrapper, { borderRadius: radii.md }]}>
              <Image
                source={{ uri: imageUri }}
                accessibilityLabel={
                  imageFilename ? `Foto anexada: ${imageFilename}` : 'Foto anexada'
                }
                style={[styles.previewImage, { borderRadius: radii.md }]}
                resizeMode="cover"
              />
              <Pressable
                testID="composer-remove-image"
                accessibilityRole="button"
                accessibilityLabel="Remover foto"
                onPress={() => {
                  setImageUri(null);
                  setImageFilename(null);
                }}
                style={[
                  styles.removeImageButton,
                  { backgroundColor: 'rgba(18, 13, 29, 0.72)' },
                ]}
              >
                <X size={16} color="#ffffff" />
              </Pressable>
            </View>
          ) : null}

          {stageLabel ? (
            <View
              testID="composer-stage-indicator"
              style={[styles.stageRow, { gap: spacing.sm }]}
            >
              <ActivityIndicator size="small" color={colors.primary} />
              <Text variant="caption" color={colors.primary}>
                {stageLabel}
              </Text>
            </View>
          ) : null}

          {errorMessage ? (
            <View
              testID="composer-error"
              style={[
                styles.errorBox,
                {
                  borderRadius: radii.sm,
                  backgroundColor: colors.dangerLight,
                  borderColor: colors.dangerBorder,
                  padding: spacing.sm,
                },
              ]}
            >
              <Text variant="caption" color={colors.dangerText}>
                {errorMessage}
              </Text>
            </View>
          ) : null}
        </ScrollView>

        <View
          style={[
            styles.footer,
            {
              borderTopColor: colors.border,
              padding: spacing.lg,
            },
          ]}
        >
          <Button
            testID="composer-submit-button"
            title={offlineSync.isOnline ? 'Publicar' : 'Salvar na fila offline'}
            fullWidth
            loading={isSubmitting}
            disabled={!hasContent || isSubmitting}
            onPress={() => void handleSubmit()}
          />
        </View>
      </KeyboardAvoidingView>

      <NativeCameraModal
        visible={cameraVisible}
        onClose={() => setCameraVisible(false)}
        onPhotoSelected={handleCameraCapture}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  headerSpacer: {
    width: 18,
  },
  scrollContent: {
    flexGrow: 1,
  },
  offlineBanner: {
    borderWidth: 1,
  },
  communityPill: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  captionInput: {
    borderWidth: 1,
    minHeight: 132,
    textAlignVertical: 'top',
  },
  charCount: {
    textAlign: 'right',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
  },
  mediaButtonsRow: {
    flexDirection: 'row',
  },
  mediaButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    paddingVertical: 12,
  },
  previewWrapper: {
    position: 'relative',
    overflow: 'hidden',
  },
  previewImage: {
    width: '100%',
    height: 220,
  },
  removeImageButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  errorBox: {
    borderWidth: 1,
  },
  footer: {
    borderTopWidth: 1,
  },
});
