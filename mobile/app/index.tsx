import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BookOpen, Flame, Monitor, Moon, Sparkles, Sun } from 'lucide-react-native';
import {
  formatPoints,
  formatStreak,
  formatStudyDuration,
  formatXp,
  validateEmail,
} from '@studywithus/shared/utils';

import { Badge, Button, Card, Input, ScreenContainer, Text } from '@/components/ui';
import { useTheme, type ThemeMode } from '@/theme';

const THEME_OPTIONS: { mode: ThemeMode; label: string }[] = [
  { mode: 'light', label: 'Claro' },
  { mode: 'dark', label: 'Escuro' },
  { mode: 'system', label: 'Sistema' },
];

export default function HomeScreen() {
  const { theme, resolvedTheme, isDark, colors, radii, spacing, setTheme, toggleTheme } =
    useTheme();
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);

  const emailValidation = useMemo(() => validateEmail(email), [email]);
  const showEmailError = emailTouched && !emailValidation.valid;

  const renderThemeIcon = (mode: ThemeMode, color: string) => {
    if (mode === 'light') {
      return <Sun size={15} color={color} />;
    }
    if (mode === 'dark') {
      return <Moon size={15} color={color} />;
    }
    return <Monitor size={15} color={color} />;
  };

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
            Mobile Foundation
          </Text>
          <Text variant="bodyMuted" style={{ marginTop: spacing.xs }}>
            Design System roxo/lilás com Expo SDK 52 e pacotes compartilhados.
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

      {/* Theme Mode Selector + Active Status */}
      <Card variant="elevated">
        <View style={[styles.cardHeader, { marginBottom: spacing.md }]}>
          <Text variant="h3">Aparência</Text>
          <Badge
            testID="resolved-theme-badge"
            label={`Ativo: ${resolvedTheme === 'dark' ? 'Escuro' : 'Claro'}`}
            variant={resolvedTheme === 'dark' ? 'primary' : 'neutral'}
          />
        </View>

        <View
          style={[
            styles.segmented,
            {
              backgroundColor: colors.bgSecondary,
              borderColor: colors.border,
              borderRadius: radii.md,
              padding: spacing.xs,
              gap: spacing.xs,
            },
          ]}
        >
          {THEME_OPTIONS.map((option) => {
            const active = theme === option.mode;
            const iconColor = active ? colors.primary : colors.textMuted;
            return (
              <Pressable
                key={option.mode}
                testID={`theme-option-${option.mode}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setTheme(option.mode)}
                style={[
                  styles.segmentItem,
                  {
                    backgroundColor: active ? colors.bgCard : 'transparent',
                    borderColor: active ? colors.border : 'transparent',
                    borderRadius: radii.sm,
                    paddingVertical: spacing.sm,
                  },
                ]}
              >
                {renderThemeIcon(option.mode, iconColor)}
                <Text
                  variant="label"
                  color={active ? colors.textMain : colors.textMuted}
                  style={{ fontSize: 13 }}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      {/* Premium Gradient Card with @studywithus/shared Formatters */}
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
              {formatStreak(12)}
            </Text>
          </View>
        </View>

        <View style={[styles.metricsGrid, { gap: spacing.sm }]}>
          <View style={[styles.metricTile, { borderRadius: radii.md, padding: spacing.md }]}>
            <Text variant="caption" color="rgba(255,255,255,0.78)">
              Pontos
            </Text>
            <Text variant="tabular" color="#ffffff" style={{ marginTop: 2 }}>
              {formatPoints(1450)}
            </Text>
          </View>

          <View style={[styles.metricTile, { borderRadius: radii.md, padding: spacing.md }]}>
            <Text variant="caption" color="rgba(255,255,255,0.78)">
              Experiência
            </Text>
            <Text variant="tabular" color="#ffffff" style={{ marginTop: 2 }}>
              {formatXp(320)}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.metricTile,
            {
              borderRadius: radii.md,
              padding: spacing.md,
              marginTop: spacing.sm,
            },
          ]}
        >
          <Text variant="caption" color="rgba(255,255,255,0.78)">
            Sessão de hoje
          </Text>
          <Text variant="tabular" color="#ffffff" style={{ marginTop: 2 }}>
            {formatStudyDuration(95)}
          </Text>
        </View>
      </Card>

      {/* Design System Showcase */}
      <Card>
        <Text variant="h3" style={{ marginBottom: spacing.md }}>
          Componentes UI
        </Text>

        <Text variant="caption" style={{ marginBottom: spacing.sm }}>
          Botões
        </Text>
        <View style={[styles.wrapRow, { gap: spacing.sm, marginBottom: spacing.lg }]}>
          <Button
            title="Continuar"
            variant="primary"
            leftIcon={<Sparkles size={15} color={colors.textInverse} />}
            onPress={() => {}}
          />
          <Button title="Secundário" variant="secondary" onPress={() => {}} />
          <Button title="Ghost" variant="ghost" onPress={() => {}} />
        </View>

        <Text variant="caption" style={{ marginBottom: spacing.sm }}>
          Badges
        </Text>
        <View style={[styles.wrapRow, { gap: spacing.sm, marginBottom: spacing.lg }]}>
          <Badge label="Primary" variant="primary" />
          <Badge label="Success" variant="success" />
          <Badge label="Warning" variant="warning" />
          <Badge label="Danger" variant="danger" />
        </View>

        <Input
          label="Validar e-mail (shared)"
          placeholder="voce@studywithus.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            if (!emailTouched) {
              setEmailTouched(true);
            }
          }}
          onBlur={() => setEmailTouched(true)}
          error={showEmailError ? emailValidation.error : undefined}
          helperText={
            emailTouched && emailValidation.valid
              ? 'E-mail válido!'
              : 'Validação em tempo real via @studywithus/shared/utils.'
          }
        />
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
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  segmented: {
    flexDirection: 'row',
    borderWidth: 1,
  },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    gap: 6,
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
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
});
