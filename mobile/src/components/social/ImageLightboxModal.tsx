import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import Animated, {
  Easing,
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';

import { Text } from '@/components/ui';
import { useTheme } from '@/theme';

export interface ImageLightboxModalProps {
  visible: boolean;
  imageUrls: string[];
  initialIndex?: number;
  onClose: () => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.2;
const DISMISS_TRANSLATE_Y = 120;
const DISMISS_VELOCITY_Y = 900;

const SPRING_CONFIG = {
  duration: 300,
  dampingRatio: 0.8,
  reduceMotion: ReduceMotion.System,
};

function clampIndex(index: number, length: number): number {
  if (length <= 0) {
    return 0;
  }
  return Math.min(length - 1, Math.max(0, index));
}

export function ImageLightboxModal({
  visible,
  imageUrls,
  initialIndex = 0,
  onClose,
}: ImageLightboxModalProps) {
  const { spacing } = useTheme();
  const { width, height } = useWindowDimensions();
  const reducedMotion = useReducedMotion();

  const [activeIndex, setActiveIndex] = useState(() =>
    clampIndex(initialIndex, imageUrls.length),
  );

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);
  const backdropOpacity = useSharedValue(1);

  const timingConfig = useMemo(
    () => ({
      duration: reducedMotion ? 0 : 200,
      easing: Easing.out(Easing.ease),
      reduceMotion: ReduceMotion.System,
    }),
    [reducedMotion],
  );

  const resetTransform = useCallback(() => {
    scale.value = 1;
    savedScale.value = 1;
    translateX.value = 0;
    translateY.value = 0;
    savedTranslateX.value = 0;
    savedTranslateY.value = 0;
    backdropOpacity.value = 1;
  }, [
    backdropOpacity,
    savedScale,
    savedTranslateX,
    savedTranslateY,
    scale,
    translateX,
    translateY,
  ]);

  useEffect(() => {
    if (visible) {
      setActiveIndex(clampIndex(initialIndex, imageUrls.length));
      resetTransform();
    }
  }, [imageUrls.length, initialIndex, resetTransform, visible]);

  const safeIndex = clampIndex(activeIndex, imageUrls.length);
  const activeUrl = imageUrls[safeIndex];
  const hasMultiple = imageUrls.length > 1;
  const canGoPrev = safeIndex > 0;
  const canGoNext = safeIndex < imageUrls.length - 1;

  const handlePrev = useCallback(() => {
    setActiveIndex((current) => {
      const next = Math.max(0, current - 1);
      if (next !== current) {
        resetTransform();
      }
      return next;
    });
  }, [resetTransform]);

  const handleNext = useCallback(() => {
    setActiveIndex((current) => {
      const next = Math.min(Math.max(0, imageUrls.length - 1), current + 1);
      if (next !== current) {
        resetTransform();
      }
      return next;
    });
  }, [imageUrls.length, resetTransform]);

  const pinchGesture = Gesture.Pinch()
    .onStart(() => {
      savedScale.value = scale.value;
    })
    .onUpdate((event) => {
      const nextScale = savedScale.value * event.scale;
      scale.value = Math.min(MAX_SCALE, Math.max(MIN_SCALE, nextScale));
    })
    .onEnd(() => {
      if (scale.value <= 1.02) {
        scale.value = withSpring(1, SPRING_CONFIG);
        savedScale.value = 1;
        translateX.value = withSpring(0, SPRING_CONFIG);
        translateY.value = withSpring(0, SPRING_CONFIG);
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
        backdropOpacity.value = withTiming(1, timingConfig);
      } else {
        savedScale.value = scale.value;
        const maxOffsetX = (width * (scale.value - 1)) / 2;
        const maxOffsetY = (height * (scale.value - 1)) / 2;
        const clampedX = Math.min(maxOffsetX, Math.max(-maxOffsetX, translateX.value));
        const clampedY = Math.min(maxOffsetY, Math.max(-maxOffsetY, translateY.value));
        translateX.value = withSpring(clampedX, SPRING_CONFIG);
        translateY.value = withSpring(clampedY, SPRING_CONFIG);
        savedTranslateX.value = clampedX;
        savedTranslateY.value = clampedY;
      }
    });

  const doubleTapGesture = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (scale.value > 1.05) {
        scale.value = withSpring(1, SPRING_CONFIG);
        savedScale.value = 1;
        translateX.value = withSpring(0, SPRING_CONFIG);
        translateY.value = withSpring(0, SPRING_CONFIG);
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
        backdropOpacity.value = withTiming(1, timingConfig);
      } else {
        scale.value = withSpring(DOUBLE_TAP_SCALE, SPRING_CONFIG);
        savedScale.value = DOUBLE_TAP_SCALE;
      }
    });

  const panGesture = Gesture.Pan()
    .minDistance(6)
    .onStart(() => {
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    })
    .onUpdate((event) => {
      if (scale.value <= 1.01) {
        translateY.value = event.translationY;
        const progress = Math.min(1, Math.abs(event.translationY) / 300);
        backdropOpacity.value = Math.max(0.2, 1 - progress * 0.8);
      } else {
        const maxOffsetX = (width * (scale.value - 1)) / 2;
        const maxOffsetY = (height * (scale.value - 1)) / 2;
        translateX.value = Math.min(
          maxOffsetX,
          Math.max(-maxOffsetX, savedTranslateX.value + event.translationX),
        );
        translateY.value = Math.min(
          maxOffsetY,
          Math.max(-maxOffsetY, savedTranslateY.value + event.translationY),
        );
      }
    })
    .onEnd((event) => {
      if (scale.value <= 1.01) {
        if (
          Math.abs(event.translationY) > DISMISS_TRANSLATE_Y ||
          Math.abs(event.velocityY) > DISMISS_VELOCITY_Y
        ) {
          runOnJS(onClose)();
        } else {
          translateY.value = withSpring(0, SPRING_CONFIG);
          backdropOpacity.value = withTiming(1, timingConfig);
        }
      } else {
        savedTranslateX.value = translateX.value;
        savedTranslateY.value = translateY.value;
      }
    });

  const composedGesture = Gesture.Simultaneous(
    pinchGesture,
    panGesture,
    doubleTapGesture,
  );

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const imageStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  if (!visible || imageUrls.length === 0 || !activeUrl) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={styles.root}>
        <Animated.View style={[styles.backdrop, backdropStyle]} />

        <GestureDetector gesture={composedGesture}>
          <Animated.View style={[styles.imageWrapper, imageStyle]}>
            <Animated.Image
              source={{ uri: activeUrl }}
              style={{ width, height }}
              resizeMode="contain"
              accessibilityLabel={`Imagem ${safeIndex + 1} de ${imageUrls.length}`}
            />
          </Animated.View>
        </GestureDetector>

        <SafeAreaView
          edges={['top', 'bottom', 'left', 'right']}
          style={styles.controlsOverlay}
          pointerEvents="box-none"
        >
          <View
            style={[
              styles.topBar,
              { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
            ]}
          >
            {hasMultiple ? (
              <View style={styles.counterPill}>
                <Text
                  variant="label"
                  color="#ffffff"
                  testID="lightbox-counter"
                >
                  {`${safeIndex + 1} / ${imageUrls.length}`}
                </Text>
              </View>
            ) : (
              <View style={styles.controlSpacer} />
            )}

            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Fechar visualizador"
              hitSlop={8}
              style={styles.iconButton}
              testID="lightbox-close-button"
            >
              <X size={24} color="#ffffff" />
            </Pressable>
          </View>

          {hasMultiple ? (
            <View
              style={[
                styles.navRow,
                { paddingHorizontal: spacing.md },
              ]}
              pointerEvents="box-none"
            >
              <Pressable
                onPress={handlePrev}
                disabled={!canGoPrev}
                accessibilityRole="button"
                accessibilityLabel="Imagem anterior"
                accessibilityState={{ disabled: !canGoPrev }}
                hitSlop={8}
                style={[styles.iconButton, !canGoPrev ? styles.disabledButton : null]}
                testID="lightbox-prev-button"
              >
                <ChevronLeft size={26} color="#ffffff" />
              </Pressable>

              <Pressable
                onPress={handleNext}
                disabled={!canGoNext}
                accessibilityRole="button"
                accessibilityLabel="Próxima imagem"
                accessibilityState={{ disabled: !canGoNext }}
                hitSlop={8}
                style={[styles.iconButton, !canGoNext ? styles.disabledButton : null]}
                testID="lightbox-next-button"
              >
                <ChevronRight size={26} color="#ffffff" />
              </Pressable>
            </View>
          ) : null}

          <View style={styles.bottomSpacer} pointerEvents="none" />
        </SafeAreaView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.94)',
  },
  imageWrapper: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  controlsOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  counterPill: {
    minHeight: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlSpacer: {
    width: 44,
    height: 44,
  },
  iconButton: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledButton: {
    opacity: 0.35,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bottomSpacer: {
    height: 44,
  },
});
