import React from 'react';
import { View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { useTheme } from '@/theme';

export type CardVariant = 'default' | 'elevated' | 'secondary' | 'premium';

export interface CardProps extends ViewProps {
  variant?: CardVariant;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

export function Card({ variant = 'default', style, children, ...rest }: CardProps) {
  const { colors, radii, spacing, shadows } = useTheme();

  if (variant === 'premium') {
    return (
      <LinearGradient
        colors={colors.gradientPremium}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          {
            borderRadius: radii.lg,
            padding: spacing.xl,
          },
          shadows.glow,
          style,
        ]}
        {...rest}
      >
        {children}
      </LinearGradient>
    );
  }

  const variantStyle: ViewStyle =
    variant === 'elevated'
      ? {
          backgroundColor: colors.bgCard,
          borderWidth: 1,
          borderColor: colors.border,
          ...shadows.md,
        }
      : variant === 'secondary'
        ? {
            backgroundColor: colors.bgSecondary,
            borderWidth: 1,
            borderColor: colors.border,
          }
        : {
            backgroundColor: colors.bgCard,
            borderWidth: 1,
            borderColor: colors.border,
            ...shadows.sm,
          };

  return (
    <View
      style={[
        {
          borderRadius: radii.lg,
          padding: spacing.lg,
        },
        variantStyle,
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}
