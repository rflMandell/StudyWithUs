import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { useTheme } from '@/theme';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  title: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export function Button({
  title,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  leftIcon,
  fullWidth = false,
  style,
  textStyle,
  accessibilityRole = 'button',
  ...rest
}: ButtonProps) {
  const { colors, radii, spacing, typography, shadows } = useTheme();
  const isDisabled = disabled || loading;

  const sizeConfig: Record<ButtonSize, { paddingVertical: number; paddingHorizontal: number; fontSize: number; minHeight: number }> = {
    sm: { paddingVertical: spacing.xs + 2, paddingHorizontal: spacing.md, fontSize: typography.sizes.xs, minHeight: 34 },
    md: { paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.lg, fontSize: typography.sizes.sm, minHeight: 44 },
    lg: { paddingVertical: spacing.md + 2, paddingHorizontal: spacing.xl, fontSize: typography.sizes.base, minHeight: 52 },
  };

  const currentSize = sizeConfig[size];

  const textColor =
    variant === 'primary' || variant === 'danger'
      ? colors.textInverse
      : variant === 'secondary'
        ? colors.textMain
        : colors.primary;

  const containerBorder: ViewStyle =
    variant === 'secondary'
      ? { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bgSecondary }
      : variant === 'danger'
        ? { backgroundColor: colors.danger }
        : variant === 'ghost'
          ? { backgroundColor: 'transparent' }
          : {};

  const content = (
    <View style={styles.content}>
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <>
          {leftIcon ? <View style={styles.icon}>{leftIcon}</View> : null}
          <Text
            style={[
              {
                color: textColor,
                fontFamily: typography.families.sansSemiBold,
                fontSize: currentSize.fontSize,
              },
              textStyle,
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
        </>
      )}
    </View>
  );

  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      style={({ pressed }) => [
        fullWidth ? styles.fullWidth : styles.selfStart,
        {
          borderRadius: radii.md,
          opacity: isDisabled ? 0.55 : pressed ? 0.9 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.97 : 1 }],
        },
        variant === 'primary' && !isDisabled ? shadows.glow : null,
        style,
      ]}
      {...rest}
    >
      {({ pressed }) =>
        variant === 'primary' ? (
          <LinearGradient
            colors={colors.gradientBrand}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.base,
              {
                minHeight: currentSize.minHeight,
                paddingVertical: currentSize.paddingVertical,
                paddingHorizontal: currentSize.paddingHorizontal,
                borderRadius: radii.md,
              },
            ]}
          >
            {content}
          </LinearGradient>
        ) : (
          <View
            style={[
              styles.base,
              containerBorder,
              variant === 'secondary' && pressed ? { backgroundColor: colors.bgSecondaryHover } : null,
              variant === 'ghost' && pressed ? { backgroundColor: colors.primaryLight } : null,
              {
                minHeight: currentSize.minHeight,
                paddingVertical: currentSize.paddingVertical,
                paddingHorizontal: currentSize.paddingHorizontal,
                borderRadius: radii.md,
              },
            ]}
          >
            {content}
          </View>
        )
      }
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fullWidth: {
    width: '100%',
  },
  selfStart: {
    alignSelf: 'flex-start',
  },
  base: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
