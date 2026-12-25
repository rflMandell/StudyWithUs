import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import type { Community } from '@studywithus/shared/types';

import { Text } from '@/components/ui';
import type { FeedScope } from '@/services/feedService';
import { useTheme } from '@/theme';

export interface SubfeedBarProps {
  communities: Community[];
  activeScope: FeedScope;
  onSelectScope: (scope: FeedScope) => void;
  onPressMore?: () => void;
}

export function SubfeedBar({
  communities,
  activeScope,
  onSelectScope,
  onPressMore,
}: SubfeedBarProps) {
  const router = useRouter();
  const { colors, radii, spacing, typography } = useTheme();

  const visibleCommunities = communities.slice(0, 2);
  const hasMoreCommunities = communities.length > 2;

  const handleMorePress = () => {
    if (onPressMore) {
      onPressMore();
      return;
    }
    router.push('/(tabs)/communities');
  };

  return (
    <View style={styles.wrapper}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: spacing.lg, gap: spacing.sm },
        ]}
      >
        <Pressable
          testID="subfeed-tab-for-you"
          accessibilityRole="tab"
          accessibilityState={{ selected: activeScope === 'for-you' }}
          onPress={() => onSelectScope('for-you')}
          style={({ pressed }) => [
            styles.pill,
            {
              borderRadius: radii.pill,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.sm,
              backgroundColor:
                activeScope === 'for-you' ? colors.primarySolid : colors.bgSecondary,
              borderColor:
                activeScope === 'for-you' ? colors.primarySolid : colors.border,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <Text
            style={{
              fontFamily: typography.families.sansSemiBold,
              fontSize: typography.sizes.sm,
              color:
                activeScope === 'for-you' ? colors.textInverse : colors.textMain,
            }}
          >
            For you
          </Text>
        </Pressable>

        {visibleCommunities.map((community) => {
          const isSelected = activeScope === community.id;
          return (
            <Pressable
              key={community.id}
              testID={`subfeed-tab-${community.id}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: isSelected }}
              onPress={() => onSelectScope(community.id)}
              style={({ pressed }) => [
                styles.pill,
                {
                  borderRadius: radii.pill,
                  paddingHorizontal: spacing.lg,
                  paddingVertical: spacing.sm,
                  backgroundColor: isSelected
                    ? colors.primarySolid
                    : colors.bgSecondary,
                  borderColor: isSelected ? colors.primarySolid : colors.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                style={{
                  maxWidth: 160,
                  fontFamily: typography.families.sansSemiBold,
                  fontSize: typography.sizes.sm,
                  color: isSelected ? colors.textInverse : colors.textMain,
                }}
              >
                {community.name}
              </Text>
            </Pressable>
          );
        })}

        {hasMoreCommunities ? (
          <Pressable
            testID="subfeed-tab-more"
            accessibilityRole="button"
            accessibilityLabel="Ver todas as comunidades"
            onPress={handleMorePress}
            style={({ pressed }) => [
              styles.moreButton,
              {
                borderRadius: radii.pill,
                backgroundColor: colors.bgSecondary,
                borderColor: colors.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Plus size={18} color={colors.textMain} />
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  content: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  pill: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 36,
  },
  moreButton: {
    width: 36,
    height: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
