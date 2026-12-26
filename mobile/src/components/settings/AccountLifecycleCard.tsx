import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AlertTriangle, PauseCircle, Trash2 } from 'lucide-react-native';

import { Button, Card, Input, Text } from '@/components/ui';
import { extractApiError } from '@/services/authService';
import {
  deactivateAccount,
  deleteAccountPermanently,
} from '@/services/userAccountService';
import { useTheme } from '@/theme';

export interface AccountLifecycleCardProps {
  onAccountEnded: () => Promise<void>;
  isPremium?: boolean;
  onManageSubscription?: () => void;
  onClearLocalData?: () => Promise<void>;
}

export function AccountLifecycleCard({
  onAccountEnded,
  isPremium = false,
  onManageSubscription,
  onClearLocalData,
}: AccountLifecycleCardProps) {
  const { colors, radii, spacing } = useTheme();

  const [showDeactivateConfirm, setShowDeactivateConfirm] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const [deactivateError, setDeactivateError] = useState<string | null>(null);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const canConfirmDelete = deleteConfirmText.trim().toUpperCase() === 'EXCLUIR';

  const handleConfirmDeactivate = async () => {
    if (deactivating) {
      return;
    }
    setDeactivating(true);
    setDeactivateError(null);
    try {
      await deactivateAccount();
      await onAccountEnded();
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível desativar a conta. Tente novamente.',
      );
      setDeactivateError(extracted.message);
      setDeactivating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (deleting) {
      return;
    }
    if (!canConfirmDelete) {
      setDeleteError('Digite EXCLUIR para confirmar a exclusão permanente.');
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccountPermanently();
      await onClearLocalData?.();
      await onAccountEnded();
    } catch (err) {
      const extracted = extractApiError(
        err,
        'Não foi possível excluir a conta permanentemente. Tente novamente.',
      );
      setDeleteError(extracted.message);
      setDeleting(false);
    }
  };

  return (
    <Card
      variant="elevated"
      style={{
        gap: spacing.lg,
        borderColor: colors.dangerBorder,
      }}
    >
      <View style={styles.sectionHeader}>
        <AlertTriangle size={18} color={colors.danger} />
        <Text variant="h3" color={colors.dangerText}>
          Zona de Perigo
        </Text>
      </View>

      {/* Deactivate Account */}
      <View style={{ gap: spacing.sm }}>
        <View style={styles.itemHeader}>
          <PauseCircle size={16} color={colors.textMain} />
          <Text variant="label">Desativar conta</Text>
        </View>
        <Text variant="caption">
          Seu perfil ficará oculto temporariamente até você entrar novamente. Seus
          dados e conquistas serão preservados.
        </Text>

        {!showDeactivateConfirm ? (
          <Button
            testID="deactivate-account-button"
            title="Desativar conta"
            variant="secondary"
            fullWidth
            onPress={() => {
              setDeactivateError(null);
              setShowDeactivateConfirm(true);
            }}
          />
        ) : (
          <View
            style={[
              styles.confirmBox,
              {
                backgroundColor: colors.warningLight,
                borderColor: colors.warningBorder,
                borderRadius: radii.md,
                padding: spacing.md,
                gap: spacing.sm,
              },
            ]}
          >
            <Text variant="caption" color={colors.warningText}>
              Tem certeza que deseja desativar sua conta? Você será desconectado
              imediatamente.
            </Text>
            {deactivateError ? (
              <Text variant="caption" color={colors.dangerText} accessibilityRole="alert">
                {deactivateError}
              </Text>
            ) : null}
            <View style={[styles.confirmActions, { gap: spacing.sm }]}>
              <Button
                testID="confirm-deactivate-button"
                title="Confirmar desativação"
                variant="danger"
                size="sm"
                loading={deactivating}
                style={styles.flexOne}
                onPress={() => {
                  void handleConfirmDeactivate();
                }}
              />
              <Button
                title="Cancelar"
                variant="secondary"
                size="sm"
                disabled={deactivating}
                onPress={() => {
                  setShowDeactivateConfirm(false);
                  setDeactivateError(null);
                }}
              />
            </View>
          </View>
        )}
      </View>

      <View style={[styles.divider, { backgroundColor: colors.border }]} />

      {/* Permanent Delete Account */}
      <View style={{ gap: spacing.sm }}>
        <View style={styles.itemHeader}>
          <Trash2 size={16} color={colors.danger} />
          <Text variant="label" color={colors.dangerText}>
            Excluir conta permanentemente
          </Text>
        </View>
        <Text variant="caption">
          Esta ação é irreversível. Todos os seus check-ins, comentários,
          seguidores e pontuações serão removidos para sempre.
        </Text>

        {!showDeleteConfirm ? (
          <Button
            testID="delete-account-button"
            title="Excluir conta permanentemente"
            variant="danger"
            fullWidth
            onPress={() => {
              setDeleteError(null);
              setDeleteConfirmText('');
              setShowDeleteConfirm(true);
            }}
          />
        ) : (
          <View
            style={[
              styles.confirmBox,
              {
                backgroundColor: colors.dangerLight,
                borderColor: colors.dangerBorder,
                borderRadius: radii.md,
                padding: spacing.md,
                gap: spacing.sm,
              },
            ]}
          >
            {isPremium ? (
              <View
                testID="delete-account-subscription-warning"
                style={[
                  styles.confirmBox,
                  {
                    backgroundColor: colors.warningLight,
                    borderColor: colors.warningBorder,
                    borderRadius: radii.sm,
                    padding: spacing.sm,
                    gap: spacing.xs,
                  },
                ]}
              >
                <Text variant="caption" color={colors.warningText}>
                  Você possui uma assinatura StudyWithUs Pro ativa. Excluir sua
                  conta não cancela automaticamente a renovação na App Store ou
                  Google Play.
                </Text>
                {onManageSubscription ? (
                  <Button
                    testID="delete-account-manage-subscription-button"
                    title="Gerenciar assinatura na loja"
                    variant="secondary"
                    size="sm"
                    onPress={onManageSubscription}
                  />
                ) : null}
              </View>
            ) : null}
            <Text variant="caption" color={colors.dangerText}>
              Para confirmar, digite EXCLUIR no campo abaixo:
            </Text>
            <Input
              testID="delete-account-confirm-input"
              value={deleteConfirmText}
              onChangeText={(value) => {
                setDeleteConfirmText(value);
                setDeleteError(null);
              }}
              placeholder="EXCLUIR"
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!deleting}
            />
            {deleteError ? (
              <Text variant="caption" color={colors.dangerText} accessibilityRole="alert">
                {deleteError}
              </Text>
            ) : null}
            <View style={[styles.confirmActions, { gap: spacing.sm }]}>
              <Button
                testID="confirm-delete-account-button"
                title="Excluir para sempre"
                variant="danger"
                size="sm"
                loading={deleting}
                disabled={!canConfirmDelete || deleting}
                style={styles.flexOne}
                onPress={() => {
                  void handleConfirmDelete();
                }}
              />
              <Button
                title="Cancelar"
                variant="secondary"
                size="sm"
                disabled={deleting}
                onPress={() => {
                  setShowDeleteConfirm(false);
                  setDeleteConfirmText('');
                  setDeleteError(null);
                }}
              />
            </View>
          </View>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  confirmBox: {
    borderWidth: 1,
  },
  confirmActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flexOne: {
    flex: 1,
  },
  divider: {
    height: 1,
    width: '100%',
  },
});
