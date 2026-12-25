import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions, type CameraType, type FlashMode } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import {
  Camera,
  Image as ImageIcon,
  RefreshCw,
  X,
  Zap,
  ZapOff,
} from 'lucide-react-native';

import { Button, Card, Text } from '@/components/ui';
import { useTheme } from '@/theme';

export interface NativeCameraModalProps {
  visible: boolean;
  onClose: () => void;
  onPhotoSelected: (uri: string, filename?: string) => void;
}

const FLASH_CYCLE: readonly FlashMode[] = ['off', 'on', 'auto'];

const FLASH_LABELS: Record<FlashMode, string> = {
  off: 'Desativar flash',
  on: 'Flash ligado',
  auto: 'Flash automático',
};

export function NativeCameraModal({
  visible,
  onClose,
  onPhotoSelected,
}: NativeCameraModalProps) {
  const { colors, spacing, radii } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);

  const [facing, setFacing] = useState<CameraType>('back');
  const [flash, setFlash] = useState<FlashMode>('off');
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [capturedFilename, setCapturedFilename] = useState<string | undefined>(undefined);
  const [isCapturing, setIsCapturing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const resetPreview = useCallback(() => {
    setCapturedUri(null);
    setCapturedFilename(undefined);
    setIsCapturing(false);
    setErrorMessage(null);
  }, []);

  useEffect(() => {
    if (!visible) {
      resetPreview();
    }
  }, [resetPreview, visible]);

  const handleClose = useCallback(() => {
    resetPreview();
    onClose();
  }, [onClose, resetPreview]);

  const handleCycleFlash = useCallback(() => {
    setFlash((current) => {
      const currentIndex = FLASH_CYCLE.indexOf(current);
      const nextIndex = (currentIndex + 1) % FLASH_CYCLE.length;
      return FLASH_CYCLE[nextIndex] ?? 'off';
    });
  }, []);

  const handleFlipCamera = useCallback(() => {
    setFacing((current) => (current === 'back' ? 'front' : 'back'));
  }, []);

  const handlePickFromGallery = useCallback(async () => {
    setErrorMessage(null);
    try {
      const libraryPermission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!libraryPermission.granted) {
        setErrorMessage('Permita o acesso à galeria para escolher uma foto.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.9,
        allowsEditing: false,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      if (!asset?.uri) {
        return;
      }

      resetPreview();
      onPhotoSelected(asset.uri, asset.fileName ?? undefined);
    } catch {
      setErrorMessage('Não foi possível abrir a galeria agora. Tente novamente.');
    }
  }, [onPhotoSelected, resetPreview]);

  const handleCapture = useCallback(async () => {
    if (isCapturing || !cameraRef.current) {
      return;
    }

    setErrorMessage(null);
    setIsCapturing(true);
    try {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.9 });
      if (photo?.uri) {
        const derivedName = photo.uri.split('/').pop();
        setCapturedUri(photo.uri);
        setCapturedFilename(derivedName);
      }
    } catch {
      setErrorMessage('Não foi possível capturar a foto. Tente novamente.');
    } finally {
      setIsCapturing(false);
    }
  }, [isCapturing]);

  const handleRetake = useCallback(() => {
    resetPreview();
  }, [resetPreview]);

  const handleUsePhoto = useCallback(() => {
    if (!capturedUri) {
      return;
    }
    const uri = capturedUri;
    const filename = capturedFilename;
    resetPreview();
    onPhotoSelected(uri, filename);
  }, [capturedFilename, capturedUri, onPhotoSelected, resetPreview]);

  const renderPermissionState = () => (
    <SafeAreaView
      edges={['top', 'bottom', 'left', 'right']}
      style={[
        styles.permissionScreen,
        { backgroundColor: colors.bgMain, paddingHorizontal: spacing['2xl'] },
      ]}
    >
      <View style={styles.permissionTopBar}>
        <Pressable
          onPress={handleClose}
          accessibilityRole="button"
          accessibilityLabel="Fechar câmera"
          hitSlop={8}
          style={[
            styles.lightIconButton,
            { backgroundColor: colors.bgSecondary, borderRadius: radii.pill },
          ]}
          testID="camera-close-button"
        >
          <X size={22} color={colors.textMain} />
        </Pressable>
      </View>

      <View style={styles.permissionCenter}>
        <Card
          variant="elevated"
          style={[styles.permissionCard, { padding: spacing['2xl'], gap: spacing.lg }]}
        >
          <View
            style={[
              styles.permissionIconCircle,
              {
                backgroundColor: colors.primaryLight,
                borderColor: colors.borderStrong,
              },
            ]}
          >
            <Camera size={32} color={colors.primary} strokeWidth={1.75} />
          </View>

          <View style={{ gap: spacing.xs }}>
            <Text variant="h2" style={styles.centeredText}>
              Permissão de câmera
            </Text>
            <Text variant="bodyMuted" style={styles.centeredText}>
              Precisamos acessar sua câmera para registrar fotos dos seus check-ins de estudo.
            </Text>
          </View>

          {errorMessage ? (
            <Text variant="caption" color={colors.dangerText} style={styles.centeredText}>
              {errorMessage}
            </Text>
          ) : null}

          <View style={{ width: '100%', gap: spacing.md }}>
            <Button
              title="Permitir câmera"
              variant="primary"
              size="lg"
              fullWidth
              onPress={() => {
                void requestPermission();
              }}
              testID="camera-request-permission-button"
            />
            <Button
              title="Escolher da galeria"
              variant="secondary"
              size="md"
              fullWidth
              leftIcon={<ImageIcon size={18} color={colors.textMain} />}
              onPress={() => {
                void handlePickFromGallery();
              }}
              testID="camera-pick-gallery-fallback"
            />
          </View>
        </Card>
      </View>
    </SafeAreaView>
  );

  const renderPreviewState = (uri: string) => (
    <View style={styles.darkContainer}>
      <Image source={{ uri }} style={StyleSheet.absoluteFillObject} resizeMode="contain" />

      <SafeAreaView
        edges={['top', 'bottom', 'left', 'right']}
        style={styles.overlaySafeArea}
        pointerEvents="box-none"
      >
        <View style={[styles.topBar, { paddingHorizontal: spacing.lg, paddingTop: spacing.sm }]}>
          <Pressable
            onPress={handleClose}
            accessibilityRole="button"
            accessibilityLabel="Fechar câmera"
            hitSlop={8}
            style={styles.controlButton}
            testID="camera-close-button"
          >
            <X size={24} color="#ffffff" />
          </Pressable>
          <View style={styles.controlSpacer} />
        </View>

        <View
          style={[
            styles.previewActions,
            {
              paddingHorizontal: spacing['2xl'],
              paddingBottom: spacing.xl,
              gap: spacing.md,
            },
          ]}
        >
          <Button
            title="Tirar outra"
            variant="secondary"
            size="lg"
            style={styles.previewActionButton}
            onPress={handleRetake}
            testID="camera-retake-button"
          />
          <Button
            title="Usar foto"
            variant="primary"
            size="lg"
            style={styles.previewActionButton}
            onPress={handleUsePhoto}
            testID="camera-use-photo-button"
          />
        </View>
      </SafeAreaView>
    </View>
  );

  const renderCameraState = () => (
    <View style={styles.darkContainer}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFillObject}
        facing={facing}
        flash={flash}
      />

      <SafeAreaView
        edges={['top', 'bottom', 'left', 'right']}
        style={styles.overlaySafeArea}
        pointerEvents="box-none"
      >
        <View style={[styles.topBar, { paddingHorizontal: spacing.lg, paddingTop: spacing.sm }]}>
          <Pressable
            onPress={handleClose}
            accessibilityRole="button"
            accessibilityLabel="Fechar câmera"
            hitSlop={8}
            style={styles.controlButton}
            testID="camera-close-button"
          >
            <X size={24} color="#ffffff" />
          </Pressable>

          <View style={[styles.topRightControls, { gap: spacing.sm }]}>
            <Pressable
              onPress={handleCycleFlash}
              accessibilityRole="button"
              accessibilityLabel={FLASH_LABELS[flash]}
              hitSlop={8}
              style={styles.controlButton}
              testID="camera-flash-button"
            >
              {flash === 'off' ? (
                <ZapOff size={22} color="#ffffff" />
              ) : (
                <View style={styles.flashBadgeContainer}>
                  <Zap size={20} color="#fde047" />
                  {flash === 'auto' ? (
                    <Text style={styles.flashAutoLabel} accessibilityElementsHidden>
                      A
                    </Text>
                  ) : null}
                </View>
              )}
            </Pressable>

            <Pressable
              onPress={handleFlipCamera}
              accessibilityRole="button"
              accessibilityLabel="Trocar câmera"
              hitSlop={8}
              style={styles.controlButton}
              testID="camera-flip-button"
            >
              <RefreshCw size={22} color="#ffffff" />
            </Pressable>
          </View>
        </View>

        <View style={styles.bottomArea}>
          {errorMessage ? (
            <View
              style={[
                styles.errorBanner,
                {
                  borderRadius: radii.md,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                  marginBottom: spacing.md,
                },
              ]}
            >
              <Text variant="caption" color="#fecaca" style={styles.centeredText}>
                {errorMessage}
              </Text>
            </View>
          ) : null}

          <View
            style={[
              styles.bottomBar,
              { paddingHorizontal: spacing['2xl'], paddingBottom: spacing.xl },
            ]}
          >
            <Pressable
              onPress={() => {
                void handlePickFromGallery();
              }}
              accessibilityRole="button"
              accessibilityLabel="Escolher da galeria"
              hitSlop={8}
              style={styles.controlButton}
              testID="camera-gallery-button"
            >
              <ImageIcon size={24} color="#ffffff" />
            </Pressable>

            <Pressable
              onPress={() => {
                void handleCapture();
              }}
              disabled={isCapturing}
              accessibilityRole="button"
              accessibilityLabel="Tirar foto"
              accessibilityState={{ busy: isCapturing, disabled: isCapturing }}
              style={({ pressed }) => [
                styles.shutterOuter,
                {
                  opacity: isCapturing ? 0.6 : pressed ? 0.85 : 1,
                  transform: [{ scale: pressed && !isCapturing ? 0.94 : 1 }],
                },
              ]}
              testID="camera-shutter-button"
            >
              {isCapturing ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <View style={styles.shutterInner} />
              )}
            </Pressable>

            <View style={styles.controlSpacer} />
          </View>
        </View>
      </SafeAreaView>
    </View>
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      {!permission ? (
        <View style={styles.loadingScreen}>
          <ActivityIndicator size="large" color="#ffffff" />
        </View>
      ) : !permission.granted ? (
        renderPermissionState()
      ) : capturedUri ? (
        renderPreviewState(capturedUri)
      ) : (
        renderCameraState()
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  darkContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  loadingScreen: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlaySafeArea: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topRightControls: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  controlButton: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightIconButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlSpacer: {
    width: 44,
    height: 44,
  },
  flashBadgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  flashAutoLabel: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
    color: '#fde047',
  },
  bottomArea: {
    width: '100%',
    alignItems: 'center',
  },
  errorBanner: {
    marginHorizontal: 24,
    backgroundColor: 'rgba(127, 29, 29, 0.85)',
  },
  bottomBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#ffffff',
  },
  previewActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  previewActionButton: {
    flex: 1,
  },
  permissionScreen: {
    flex: 1,
  },
  permissionTopBar: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    paddingVertical: 8,
  },
  permissionCenter: {
    flex: 1,
    justifyContent: 'center',
  },
  permissionCard: {
    alignItems: 'center',
  },
  permissionIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centeredText: {
    textAlign: 'center',
  },
});
