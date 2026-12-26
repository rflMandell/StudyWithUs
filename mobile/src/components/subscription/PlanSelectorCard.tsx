import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { CheckCircle2, Circle } from 'lucide-react-native';
import type { PaywallPackageOption } from '@studywithus/shared/types';
import { formatBillingPeriodLabel } from '@studywithus/shared/utils';

import { Badge, Text } from '@/components/ui';
import { useTheme } from '@/theme';

export interface PlanSelectorCardProps {
  packages: PaywallPackageOption[];
  selectedIdentifier: string | null;
  onSelect: (pkg: PaywallPackageOption) => void;
  disabled?: boolean;
}

function getPlanTestId(pkg: PaywallPackageOption): string {
  if (pkg.billingPeriod === 'ANNUAL') {
    return 'paywall-plan-annual';
  }
  if (pkg.billingPeriod === 'MONTHLY') {
    return 'paywall-plan-monthly';
  }
  return `paywall-plan-${pkg.identifier}`;
}

export function PlanSelectorCard({
  packages,
  selectedIdentifier,
  onSelect,
  disabled = false,
}: PlanSelectorCardProps) {
  const { colors, radii, spacing, shadows } = useTheme();

  if (packages.length === 0) {
    return null;
  }

  return (
    <View
      accessibilityRole="radiogroup"
      style={{ gap: spacing.md }}
      testID="paywall-plan-selector"
    >
      {packages.map((pkg) => {
        const isSelected = pkg.identifier === selectedIdentifier;
        const isAnnual = pkg.billingPeriod === 'ANNUAL';
        const periodLabel = formatBillingPeriodLabel(pkg.billingPeriod);
        const periodSuffix =
          pkg.billingPeriod === 'ANNUAL'
            ? '/ano'
            : pkg.billingPeriod === 'MONTHLY'
              ? '/mês'
              : '';

        return (
          <Pressable
            key={pkg.identifier}
            testID={getPlanTestId(pkg)}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected, disabled }}
            accessibilityLabel={`${pkg.title}, ${pkg.priceString}${periodSuffix}`}
            disabled={disabled}
            onPress={() => onSelect(pkg)}
            style={({ pressed }) => [
              styles.card,
              {
                backgroundColor: isSelected ? colors.primaryLight : colors.bgCard,
                borderColor: isSelected ? colors.primary : colors.border,
                borderWidth: isSelected ? 2 : 1,
                borderRadius: radii.lg,
                padding: spacing.lg,
                opacity: disabled ? 0.6 : pressed ? 0.92 : 1,
              },
              isSelected ? shadows.sm : null,
            ]}
          >
            {isAnnual ? (
              <View style={[styles.badgesRow, { gap: spacing.xs, marginBottom: spacing.sm }]}>
                <Badge label="Mais vantajoso" variant="primary" />
                {pkg.savingsPercent ? (
                  <Badge
                    label={`Economize ${pkg.savingsPercent}%`}
                    variant="success"
                  />
                ) : null}
              </View>
            ) : null}

            <View style={styles.mainRow}>
              <View style={styles.radioWrap}>
                {isSelected ? (
                  <CheckCircle2 size={22} color={colors.primary} />
                ) : (
                  <Circle size={22} color={colors.textMuted} />
                )}
              </View>

              <View style={styles.planInfo}>
                <Text variant="h3" color={isSelected ? colors.primary : colors.textMain}>
                  {pkg.title || `Pro ${periodLabel}`}
                </Text>
                {pkg.introPriceLabel ? (
                  <Text variant="caption" color={colors.success}>
                    {pkg.introPriceLabel}
                  </Text>
                ) : pkg.monthlyEquivalentString ? (
                  <Text variant="caption">{pkg.monthlyEquivalentString}</Text>
                ) : (
                  <Text variant="caption">{`Cobrança ${periodLabel.toLowerCase()}`}</Text>
                )}
              </View>

              <View style={styles.priceWrap}>
                <Text
                  variant="tabular"
                  color={isSelected ? colors.primary : colors.textMain}
                  style={styles.priceText}
                >
                  {pkg.priceString}
                </Text>
                {periodSuffix ? (
                  <Text variant="caption">{periodSuffix}</Text>
                ) : null}
              </View>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  radioWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  planInfo: {
    flex: 1,
    gap: 2,
  },
  priceWrap: {
    alignItems: 'flex-end',
  },
  priceText: {
    fontSize: 18,
  },
});
