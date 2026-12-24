import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { type Href, useRouter } from 'expo-router';
import {
  BookOpen,
  ChevronRight,
  Flame,
  Moon,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  User as UserIcon,
  Users,
} from 'lucide-react-native';
import { formatPoints, formatStreak, formatXp } from '@studywithus/shared/utils';

import { Badge, Card, ScreenContainer, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/theme';

interface QuickShortcut {
  id: string;
  label: string;
  subtitle: string;
  href: Href;
  icon: React.ReactNode;
}

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { isDark, colors, radii, spacing, toggleTheme } = useTheme();

  const subtitle =
    user?.course || user?.institution || 'Pronto para sua próxima sessão de estudo?';

  const shortcuts: QuickShortcut[] = [
    {
      id: 'communities',
      label: 'Comunidades',
      subtitle: 'Acesse grupos e atalhos',
      href: '/(tabs)/communities' as Href,
      icon: <Users size={18} color={colors.primary} />,
    },
    {
      id: 'profile',
      label: 'Perfil',
      subtitle: 'Progresso e informações',
      href: '/(tabs)/profile' as Href,
      icon: <UserIcon size={18} color={colors.primary} />,
    },
    {
      id: 'two-factor',
      label: 'Segurança 2FA',
      subtitle: 'Gerenciar autenticação TOTP',
      href: '/security/two-factor' as Href,
      icon: <ShieldCheck size={18} color={colors.primary} />,
    },
    {
      id: 'settings',
      label: 'Ajustes',
      subtitle: 'Tema, biometria e sessão',
      href: '/(tabs)/settings' as Href,
      icon: <Settings size={18} color={colors.primary} />,
    },
  ];

  return (
    <ScreenContainer>
      {/* Header */}
      <View style={[styles.headerRow, { gap: spacing.md }]}>
        <View style={styles.headerText}>
          <Badge
            label="StudyWithUs"
            variant="primary"
            icon={<BookOpen size={12} color={colors.primary} />}
          />
          <Text variant="display" style={{ marginTop: spacing.sm }}>
            {`Olá, ${user?.name ?? 'estudante'}`}
          </Text>
          <Text variant="bodyMuted" style={{ marginTop: spacing.xs }}>
            {subtitle}
          </Text>
        </View>

        <Pressable
          testID="theme-toggle-button"
          accessibilityRole="button"
          accessibilityLabel="Alternar tema claro e escuro"
          onPress={toggleTheme}
          style={({ pressed }) => [
            styles.iconToggle,
            {
              backgroundColor: colors.bgSecondary,
              borderColor: colors.border,
              borderRadius: radii.pill,
              opacity: pressed ? 0.8 : 1,
              transform: [{ scale: pressed ? 0.95 : 1 }],
            },
          ]}
        >
          {isDark ? (
            <Sun size={20} color={colors.primary} />
          ) : (
            <Moon size={20} color={colors.primary} />
          )}
        </Pressable>
      </View>

      {/* Premium Summary Card */}
      <Card variant="premium">
        <View style={[styles.premiumHeader, { marginBottom: spacing.md }]}>
          <View style={styles.rowCenter}>
            <Sparkles size={18} color="#f5f2ff" />
            <Text variant="h3" color="#ffffff">
              Resumo de Estudo
            </Text>
          </View>
          <View style={[styles.streakPill, { borderRadius: radii.pill }]}>
            <Flame size={14} color="#fde68a" />
            <Text variant="caption" color="#ffffff" style={{ fontWeight: '700' }}>
              {formatStreak(user?.currentStreak ?? 0)}
            </Text>
          </View>
        </View>

        <View style={[styles.metricsGrid, { gap: spacing.sm }]}>
          <View style={[styles.metricTile, { borderRadius: radii.md, padding: spacing.md }]}>
            <Text variant="caption" color="rgba(255,255,255,0.78)">
              Pontos
            </Text>
            <Text variant="tabular" color="#ffffff" style={{ marginTop: 2 }}>
              {formatPoints(user?.lifetimePoints ?? 0)}
            </Text>
          </View>

          <View style={[styles.metricTile, { borderRadius: radii.md, padding: spacing.md }]}>
            <Text variant="caption" color="rgba(255,255,255,0.78)">
              Experiência
            </Text>
            <Text variant="tabular" color="#ffffff" style={{ marginTop: 2 }}>
              {formatXp(user?.totalXp ?? 0)}
            </Text>
          </View>
        </View>
      </Card>

      {/* Quick Shortcuts */}
      <Card variant="elevated">
        <Text variant="h3" style={{ marginBottom: spacing.md }}>
          Atalhos rápidos
        </Text>
        <View style={{ gap: spacing.sm }}>
          {shortcuts.map((item) => (
            <Pressable
              key={item.id}
              testID={`home-shortcut-${item.id}`}
              accessibilityRole="button"
              onPress={() => router.push(item.href)}
              style={({ pressed }) => [
                styles.shortcutRow,
                {
                  backgroundColor: pressed ? colors.bgSecondaryHover : colors.bgSecondary,
                  borderColor: colors.border,
                  borderRadius: radii.md,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.md,
                },
              ]}
            >
              <View
                style={[
                  styles.shortcutIcon,
                  {
                    backgroundColor: colors.primaryLight,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                {item.icon}
              </View>
              <View style={styles.shortcutText}>
                <Text variant="label">{item.label}</Text>
                <Text variant="caption">{item.subtitle}</Text>
              </View>
              <ChevronRight size={18} color={colors.textMuted} />
            </Pressable>
          ))}
        </View>
      </Card>

      {/* Roadmap Preview */}
      <Card variant="secondary">
        <View style={[styles.rowCenter, { marginBottom: spacing.xs }]}>
          <Badge label="Em breve" variant="neutral" />
        </View>
        <Text variant="bodyMuted">
          Feed unificado, câmera nativa e fila offline chegam na Fase 3.
        </Text>
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  headerText: {
    flex: 1,
  },
  iconToggle: {
    width: 44,
    height: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  premiumHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  metricsGrid: {
    flexDirection: 'row',
  },
  metricTile: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  shortcutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 12,
  },
  shortcutIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutText: {
    flex: 1,
    gap: 2,
  },
});
