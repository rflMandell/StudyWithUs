import React, { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { type Href, useRouter } from 'expo-router';
import { Crown, Lock } from 'lucide-react-native';
import type { PremiumFeatureKey } from '@studywithus/shared/types';

import { Badge, Button, Card, Text } from '@/components/ui';
import {
  useSubscription,
  type PaywallSource,
} from '@/context/SubscriptionContext';
import { useTheme } from '@/theme';

export interface PremiumFeatureGateProps {
  feature: PremiumFeatureKey;
  title: string;
  description: string;
  source: PaywallSource;
  children: ReactNode;
  preview?: ReactNode;
  testID?: string;
  onUnlockPress?: () => void;
}

export function PremiumFeatureGate({
  feature,
  title,
  description,
  source,
  children,
  preview,
  testID = 'premium-feature-gate',
  onUnlockPress,
}: PremiumFeatureGateProps) {
  const router = useRouter();
  const { hasFeature } = useSubscription();
  const { colors, radii, spacing } = useTheme();

  if (hasFeature(feature)) {
    return <>{children}</>;
  }

  const handleUnlock = () => {
    if (onUnlockPress) {
      onUnlockPress();
      return;
    }
    router.push(`/paywall?source=${source}` as Href);
  };

  return (
    <Card
      variant="elevated"
      testID={testID}
      style={[
        styles.container,
        {
          borderColor: colors.borderStrong,
          gap: spacing.md,
        },
      ]}
    >
      {preview ? (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.previewWrap, { borderRadius: radii.md }]}
        >
          {preview}
        </View>
      ) : null}

      <View style={[styles.content, { gap: spacing.sm }]}>
        <Badge
          label="Recurso Pro"
          variant="primary"
          icon={<Crown size={12} color={colors.primary} />}
        />

        <View style={styles.titleRow}>
          <View
            style={[
              styles.lockIconBox,
              {
                backgroundColor: colors.primaryLight,
                borderRadius: radii.sm,
              },
            ]}
          >
            <Lock size={18} color={colors.primary} />
          </View>
          <Text variant="h3" style={styles.flexOne}>
            {title}
          </Text>
        </View>

        <Text variant="bodyMuted">{description}</Text>

        <View style={{ marginTop: spacing.xs }}>
          <Button
            testID={`${testID}-unlock-button`}
            title="Desbloquear com Pro"
            variant="primary"
            fullWidth
            leftIcon={<Crown size={16} color={colors.textInverse} />}
            onPress={handleUnlock}
          />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
  },
  previewWrap: {
    opacity: 0.35,
    overflow: 'hidden',
  },
  content: {
    width: '100%',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  lockIconBox: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexOne: {
    flex: 1,
  },
});
