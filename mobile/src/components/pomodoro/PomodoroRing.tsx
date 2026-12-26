import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { BookOpen, Radio } from 'lucide-react-native';

import { Badge, Text } from '@/components/ui';
import {
  PHASE_LABELS,
  formatCountdown,
  type PomodoroPhase,
  type PomodoroStatus,
} from '@/services/pomodoroService';
import { useTheme } from '@/theme';

export interface PomodoroRingProps {
  phase: PomodoroPhase;
  status: PomodoroStatus;
  remainingSeconds: number;
  progress: number;
  completedFocusCycles: number;
  cyclesBeforeLongBreak: number;
  subject?: string | null;
  communityName?: string | null;
}

const RING_SIZE = 248;
const STROKE_WIDTH = 12;
const CENTER = RING_SIZE / 2;
const RADIUS = (RING_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const SCALE_ACTIVE = 1;
const SCALE_IDLE = 0.985;
const SCALE_EASING = Easing.bezier(0.23, 1, 0.32, 1);

export function PomodoroRing({
  phase,
  status,
  remainingSeconds,
  progress,
  completedFocusCycles,
  cyclesBeforeLongBreak,
  subject,
  communityName,
}: PomodoroRingProps) {
  const { colors, radii, spacing, typography } = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(status === 'running' ? SCALE_ACTIVE : SCALE_IDLE);

  useEffect(() => {
    const target = status === 'running' ? SCALE_ACTIVE : SCALE_IDLE;
    if (reducedMotion) {
      scale.value = target;
      return;
    }
    scale.value = withTiming(target, {
      duration: 260,
      easing: SCALE_EASING,
    });
  }, [reducedMotion, scale, status]);

  const animatedContainerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const clampedProgress = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const strokeDashoffset = CIRCUMFERENCE * (1 - clampedProgress);

  const phaseColor =
    phase === 'shortBreak'
      ? colors.success
      : phase === 'longBreak'
        ? colors.lilac
        : colors.primary;

  const badgeVariant =
    phase === 'shortBreak' ? 'success' : phase === 'longBreak' ? 'neutral' : 'primary';

  const safeTotalCycles = Math.max(1, cyclesBeforeLongBreak);
  const currentCycle =
    phase === 'focus'
      ? Math.min(Math.max(1, completedFocusCycles + 1), safeTotalCycles)
      : Math.min(Math.max(1, completedFocusCycles), safeTotalCycles);

  const formattedCountdown = formatCountdown(remainingSeconds);
  const trimmedSubject = subject?.trim() ?? '';
  const trimmedCommunity = communityName?.trim() ?? '';
  const contextLabel =
    trimmedSubject && trimmedCommunity
      ? `${trimmedSubject} · ${trimmedCommunity}`
      : trimmedSubject || trimmedCommunity;

  return (
    <View style={[styles.wrapper, { gap: spacing.md }]}>
      <Animated.View
        style={[
          styles.ringContainer,
          { width: RING_SIZE, height: RING_SIZE },
          animatedContainerStyle,
        ]}
        accessibilityRole="timer"
        accessibilityLabel={`${PHASE_LABELS[phase]}, ${formattedCountdown}, Ciclo ${currentCycle} de ${safeTotalCycles}`}
      >
        <Svg width={RING_SIZE} height={RING_SIZE} style={styles.svg}>
          <Circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            stroke={colors.border}
            strokeWidth={STROKE_WIDTH}
            fill="none"
          />
          <Circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            stroke={phaseColor}
            strokeWidth={STROKE_WIDTH}
            strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="none"
            transform={`rotate(-90 ${CENTER} ${CENTER})`}
          />
        </Svg>

        <View style={[styles.centerContent, { gap: spacing.xs + 2 }]}>
          <Badge
            label={PHASE_LABELS[phase]}
            variant={badgeVariant}
            style={
              phase === 'longBreak'
                ? {
                    backgroundColor: colors.lavenderSoft,
                    borderColor: colors.lilac,
                  }
                : undefined
            }
          />

          <Text
            testID="pomodoro-countdown"
            style={{
              fontFamily: typography.families.displayExtraBold,
              fontSize: 48,
              lineHeight: 54,
              letterSpacing: -1.2,
              fontVariant: ['tabular-nums'],
              color: colors.textMain,
            }}
          >
            {formattedCountdown}
          </Text>

          <Text variant="caption" color={colors.textMuted}>
            {`Ciclo ${currentCycle} de ${safeTotalCycles}`}
          </Text>

          <View style={styles.cycleDotsRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {Array.from({ length: safeTotalCycles }).map((_, index) => {
              const isCompleted = index < completedFocusCycles;
              const isActive = phase === 'focus' && index === completedFocusCycles;
              return (
                <View
                  key={`cycle-dot-${index}`}
                  style={[
                    styles.cycleDot,
                    {
                      borderRadius: radii.pill,
                      backgroundColor: isCompleted
                        ? phaseColor
                        : isActive
                          ? colors.lavender
                          : colors.borderStrong,
                    },
                  ]}
                />
              );
            })}
          </View>
        </View>
      </Animated.View>

      {contextLabel ? (
        <View
          style={[
            styles.infoPill,
            {
              backgroundColor: colors.bgSecondary,
              borderColor: colors.border,
              borderRadius: radii.pill,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.xs + 2,
            },
          ]}
        >
          <BookOpen size={14} color={colors.primary} />
          <Text variant="caption" color={colors.textMain} numberOfLines={1} style={styles.infoPillText}>
            {contextLabel}
          </Text>
        </View>
      ) : null}

      {status === 'running' ? (
        <View
          style={[
            styles.infoPill,
            {
              backgroundColor: colors.primaryLight,
              borderColor: colors.borderStrong,
              borderRadius: radii.pill,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.xs + 2,
            },
          ]}
          accessibilityLiveRegion="polite"
        >
          <Radio size={14} color={colors.primary} />
          <Text
            variant="caption"
            color={colors.primary}
            style={{ fontFamily: typography.families.sansSemiBold }}
          >
            Tela bloqueada / Dynamic Island ativo
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  svg: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  centerContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  cycleDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  cycleDot: {
    width: 8,
    height: 8,
  },
  infoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    maxWidth: '90%',
  },
  infoPillText: {
    flexShrink: 1,
  },
});
