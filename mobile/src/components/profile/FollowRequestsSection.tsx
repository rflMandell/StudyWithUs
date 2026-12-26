import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { UserPlus } from 'lucide-react-native';
import type { FollowRequestItem } from '@studywithus/shared/types';

import { Badge, Button, Card, Text } from '@/components/ui';
import { useTheme } from '@/theme';

export interface FollowRequestsSectionProps {
  requests: FollowRequestItem[];
  onAccept: (requestId: string) => Promise<void>;
  onReject: (requestId: string) => Promise<void>;
}

function getInitials(name?: string | null): string {
  const cleaned = (name ?? '').trim();
  if (!cleaned) {
    return 'SU';
  }
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function FollowRequestsSection({
  requests,
  onAccept,
  onReject,
}: FollowRequestsSectionProps) {
  const { colors, radii, spacing } = useTheme();
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [actionType, setActionType] = useState<'accept' | 'reject' | null>(null);

  if (requests.length === 0) {
    return null;
  }

  const handleAction = async (requestId: string, kind: 'accept' | 'reject') => {
    if (processingId) {
      return;
    }
    setProcessingId(requestId);
    setActionType(kind);
    try {
      if (kind === 'accept') {
        await onAccept(requestId);
      } else {
        await onReject(requestId);
      }
    } finally {
      setProcessingId(null);
      setActionType(null);
    }
  };

  return (
    <Card testID="follow-requests-section" variant="elevated" style={{ gap: spacing.md }}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <UserPlus size={18} color={colors.primary} />
          <Text variant="h3">Solicitações para seguir</Text>
        </View>
        <Badge label={String(requests.length)} variant="primary" />
      </View>

      <View style={{ gap: spacing.sm }}>
        {requests.map((item) => {
          const displayName = item.requesterName || item.name || item.requesterUsername || item.username || 'Estudante';
          const displayUsername = item.requesterUsername || item.username || '';
          const avatarUrl = item.requesterAvatarUrl ?? item.avatarUrl ?? null;
          const isProcessingThis = processingId === item.id;

          return (
            <View
              key={item.id}
              testID={`follow-request-item-${item.id}`}
              style={[
                styles.requestRow,
                {
                  backgroundColor: colors.bgSecondary,
                  borderColor: colors.border,
                  borderRadius: radii.md,
                  padding: spacing.md,
                  gap: spacing.sm,
                },
              ]}
            >
              <View style={styles.identityRow}>
                <View
                  style={[
                    styles.avatar,
                    {
                      backgroundColor: colors.primaryLight,
                      borderColor: colors.borderStrong,
                    },
                  ]}
                >
                  {avatarUrl ? (
                    <Image
                      source={{ uri: avatarUrl }}
                      style={styles.avatarImage}
                      resizeMode="cover"
                    />
                  ) : (
                    <Text variant="label" color={colors.primary}>
                      {getInitials(displayName)}
                    </Text>
                  )}
                </View>

                <View style={styles.identityText}>
                  <Text variant="label" numberOfLines={1}>
                    {displayName}
                  </Text>
                  {displayUsername ? (
                    <Text variant="caption" numberOfLines={1}>
                      {`@${displayUsername}`}
                    </Text>
                  ) : null}
                </View>
              </View>

              <View style={[styles.actionsRow, { gap: spacing.sm }]}>
                <Button
                  testID={`accept-follow-request-${item.id}`}
                  title="Aceitar"
                  variant="primary"
                  size="sm"
                  loading={isProcessingThis && actionType === 'accept'}
                  disabled={processingId !== null && !isProcessingThis}
                  style={styles.actionButton}
                  onPress={() => {
                    void handleAction(item.id, 'accept');
                  }}
                />
                <Button
                  testID={`reject-follow-request-${item.id}`}
                  title="Recusar"
                  variant="secondary"
                  size="sm"
                  loading={isProcessingThis && actionType === 'reject'}
                  disabled={processingId !== null && !isProcessingThis}
                  style={styles.actionButton}
                  onPress={() => {
                    void handleAction(item.id, 'reject');
                  }}
                />
              </View>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  requestRow: {
    borderWidth: 1,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  identityText: {
    flex: 1,
    gap: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionButton: {
    flex: 1,
  },
});
