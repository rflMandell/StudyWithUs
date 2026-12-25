import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Camera, Image as ImageIcon } from 'lucide-react-native';

import { Badge, Card, Text } from '@/components/ui';
import { useTheme } from '@/theme';

export interface InlineComposerCardProps {
  communityName?: string | null;
  userName?: string | null;
  hasDraft?: boolean;
  onOpenComposer: () => void;
  onOpenCamera: () => void;
  onPickGallery: () => void;
}

export function InlineComposerCard({
  communityName,
  userName,
  hasDraft = false,
  onOpenComposer,
  onOpenCamera,
  onPickGallery,
}: InlineComposerCardProps) {
  const { colors, radii, spacing, typography } = useTheme();

  const initial = userName?.trim().charAt(0).toUpperCase() || 'E';
  const placeholder = communityName
    ? `Compartilhe algo em ${communityName}...`
    : 'Compartilhe o que você está estudando...';

  return (
    <Card
      style={{
        padding: spacing.md,
        gap: spacing.sm,
      }}
    >
      <View style={[styles.topRow, { gap: spacing.sm }]}>
        <View
          style={[
            styles.avatar,
            {
              backgroundColor: colors.primaryLight,
              borderColor: colors.borderStrong,
            },
          ]}
        >
          <Text
            style={{
              color: colors.primary,
              fontFamily: typography.families.displayBold,
              fontSize: typography.sizes.sm,
            }}
          >
            {initial}
          </Text>
        </View>

        <Pressable
          testID="inline-composer-open"
          accessibilityRole="button"
          accessibilityLabel="Publicar"
          onPress={onOpenComposer}
          style={({ pressed }) => [
            styles.inputArea,
            {
              borderRadius: radii.pill,
              backgroundColor: colors.bgSecondary,
              borderColor: colors.border,
              paddingHorizontal: spacing.md,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <Text variant="bodyMuted" numberOfLines={1} style={styles.placeholder}>
            {placeholder}
          </Text>
        </Pressable>
      </View>

      <View style={styles.bottomRow}>
        <View style={[styles.actionsRow, { gap: spacing.xs }]}>
          <Pressable
            testID="inline-composer-camera"
            accessibilityRole="button"
            accessibilityLabel="Tirar foto"
            onPress={onOpenCamera}
            style={({ pressed }) => [
              styles.iconAction,
              {
                borderRadius: radii.pill,
                backgroundColor: pressed ? colors.primaryLight : colors.bgSecondary,
                borderColor: colors.border,
              },
            ]}
          >
            <Camera size={16} color={colors.primary} />
            <Text variant="caption" color={colors.textMain}>
              Câmera
            </Text>
          </Pressable>

          <Pressable
            testID="inline-composer-gallery"
            accessibilityRole="button"
            accessibilityLabel="Escolher foto da galeria"
            onPress={onPickGallery}
            style={({ pressed }) => [
              styles.iconAction,
              {
                borderRadius: radii.pill,
                backgroundColor: pressed ? colors.primaryLight : colors.bgSecondary,
                borderColor: colors.border,
              },
            ]}
          >
            <ImageIcon size={16} color={colors.primary} />
            <Text variant="caption" color={colors.textMain}>
              Galeria
            </Text>
          </Pressable>
        </View>

        {hasDraft ? <Badge label="Rascunho salvo" variant="warning" /> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputArea: {
    flex: 1,
    minHeight: 40,
    borderWidth: 1,
    justifyContent: 'center',
  },
  placeholder: {
    flexShrink: 1,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
});
