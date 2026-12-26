import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  BarChart3,
  Palette,
  Sparkles,
  Timer,
  Users,
  type LucideIcon,
} from 'lucide-react-native';

import { Text } from '@/components/ui';
import { useTheme } from '@/theme';

interface BenefitItem {
  key: string;
  title: string;
  description: string;
  Icon: LucideIcon;
}

const BENEFITS: readonly BenefitItem[] = [
  {
    key: 'analytics',
    title: 'Insights avançados de estudo',
    description:
      'Índice de consistência, projeção semanal e sugestões de equilíbrio entre matérias.',
    Icon: BarChart3,
  },
  {
    key: 'cosmetics',
    title: 'Cosméticos exclusivos Pro',
    description:
      'Títulos e bordas de avatar especiais para destacar seu perfil na comunidade.',
    Icon: Palette,
  },
  {
    key: 'communities',
    title: 'Comunidades ilimitadas',
    description:
      'Crie quantos grupos de estudo quiser sem as limitações do plano gratuito.',
    Icon: Users,
  },
  {
    key: 'pomodoro',
    title: 'Presets personalizados de Pomodoro',
    description:
      'Configure ciclos de foco e pausa sob medida para a sua rotina acadêmica.',
    Icon: Timer,
  },
  {
    key: 'experience',
    title: 'Evolução contínua sem limites',
    description:
      'Acesso prioritário a novos recursos Pro e apoio direto à plataforma.',
    Icon: Sparkles,
  },
] as const;

export interface PaywallBenefitListProps {
  testID?: string;
}

export function PaywallBenefitList({
  testID = 'paywall-benefit-list',
}: PaywallBenefitListProps) {
  const { colors, radii, spacing } = useTheme();

  return (
    <View testID={testID} style={{ gap: spacing.md }}>
      {BENEFITS.map(({ key, title, description, Icon }) => (
        <View
          key={key}
          testID={`paywall-benefit-${key}`}
          style={[styles.row, { gap: spacing.md }]}
        >
          <View
            style={[
              styles.iconBox,
              {
                backgroundColor: colors.primaryLight,
                borderColor: colors.borderStrong,
                borderRadius: radii.md,
              },
            ]}
          >
            <Icon size={20} color={colors.primary} />
          </View>
          <View style={styles.textContainer}>
            <Text variant="label">{title}</Text>
            <Text variant="caption">{description}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  iconBox: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  textContainer: {
    flex: 1,
    gap: 2,
  },
});
