import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import {
  AlertCircle,
  CheckCircle2,
  Fingerprint,
  Flame,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react-native';

import {
  Badge,
  Button,
  Card,
  Input,
  ScreenContainer,
  Text,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useBiometric } from '@/context/BiometricContext';
import { extractApiError } from '@/services/authService';
import { useTheme } from '@/theme';

type OnboardingStep = 0 | 1 | 2;

const TOTAL_STEPS = 3;

export default function OnboardingScreen() {
  const { user, updateProfile, completeOnboarding, skipOnboarding } = useAuth();
  const {
    capability,
    isEnabled,
    isAuthenticating,
    error: biometricError,
    enableBiometric,
    clearError,
  } = useBiometric();
  const { colors, radii, spacing } = useTheme();

  const [step, setStep] = useState<OnboardingStep>(0);
  const [institution, setInstitution] = useState(user?.institution ?? '');
  const [course, setCourse] = useState(user?.course ?? '');
  const [studyGoal, setStudyGoal] = useState(user?.studyGoal ?? '');
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [finishing, setFinishing] = useState(false);

  const handleSkip = async () => {
    setFinishing(true);
    try {
      await skipOnboarding();
    } finally {
      setFinishing(false);
    }
  };

  const handleBack = () => {
    setProfileError(null);
    clearError();
    if (step === 1) setStep(0);
    if (step === 2) setStep(1);
  };

  const handleNext = async () => {
    if (step === 0) {
      setStep(1);
      return;
    }

    if (step === 1) {
      setProfileError(null);
      const trimmedInstitution = institution.trim();
      const trimmedCourse = course.trim();
      const trimmedGoal = studyGoal.trim();

      if (trimmedInstitution || trimmedCourse || trimmedGoal) {
        setSavingProfile(true);
        try {
          await updateProfile({
            ...(trimmedInstitution ? { institution: trimmedInstitution } : {}),
            ...(trimmedCourse ? { course: trimmedCourse } : {}),
            ...(trimmedGoal ? { studyGoal: trimmedGoal } : {}),
          });
        } catch (error) {
          const parsed = extractApiError(
            error,
            'Não foi possível salvar seu perfil. Tente novamente.',
          );
          setProfileError(parsed.message);
          return;
        } finally {
          setSavingProfile(false);
        }
      }

      clearError();
      setStep(2);
    }
  };

  const handleComplete = async () => {
    setFinishing(true);
    try {
      await completeOnboarding();
    } finally {
      setFinishing(false);
    }
  };

  const BiometricIcon = capability.biometryType === 'face' ? ScanFace : Fingerprint;

  const features = [
    {
      icon: Users,
      title: 'Comunidades & Check-ins',
      description: 'Estude em grupo, registre sessões diárias e compartilhe progresso.',
    },
    {
      icon: Flame,
      title: 'Streaks & Gamificação',
      description: 'Mantenha consistência, ganhe pontos e acompanhe sua evolução.',
    },
    {
      icon: ShieldCheck,
      title: 'Segurança com Biometria',
      description: 'Proteja seu acesso no dispositivo com bloqueio rápido e seguro.',
    },
  ];

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: colors.bgMain }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenContainer contentContainerStyle={{ flexGrow: 1, gap: spacing.xl }}>
        <View style={[styles.topBar, { gap: spacing.md }]}>
          <View style={[styles.progressRow, { gap: spacing.xs }]}>
            {Array.from({ length: TOTAL_STEPS }).map((_, index) => {
              const active = index <= step;
              return (
                <View
                  key={index}
                  style={[
                    styles.progressSegment,
                    {
                      backgroundColor: active ? colors.primary : colors.bgSecondary,
                      borderRadius: radii.pill,
                    },
                  ]}
                />
              );
            })}
          </View>

          <Button
            title="Pular"
            variant="ghost"
            size="sm"
            disabled={savingProfile || finishing}
            onPress={() => {
              void handleSkip();
            }}
            testID="onboarding-skip-button"
          />
        </View>

        {step === 0 ? (
          <View style={[styles.stepContent, { gap: spacing.xl }]}>
            <View style={{ gap: spacing.md }}>
              <View
                style={[
                  styles.heroIconCircle,
                  {
                    backgroundColor: colors.primaryLight,
                    borderColor: colors.borderStrong,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <Sparkles size={32} color={colors.primary} />
              </View>
              <Text variant="display">Bem-vindo ao StudyWithUs</Text>
              <Text variant="bodyMuted">
                Tudo pronto para transformar sua rotina de estudos com foco e consistência.
              </Text>
            </View>

            <View style={{ gap: spacing.md }}>
              {features.map((feature) => {
                const Icon = feature.icon;
                return (
                  <Card
                    key={feature.title}
                    variant="secondary"
                    style={[styles.featureCard, { gap: spacing.md }]}
                  >
                    <View
                      style={[
                        styles.featureIconBadge,
                        {
                          backgroundColor: colors.primaryLight,
                          borderColor: colors.borderStrong,
                          borderRadius: radii.md,
                        },
                      ]}
                    >
                      <Icon size={20} color={colors.primary} />
                    </View>
                    <View style={styles.flex}>
                      <Text variant="label">{feature.title}</Text>
                      <Text variant="caption" style={{ marginTop: 2 }}>
                        {feature.description}
                      </Text>
                    </View>
                  </Card>
                );
              })}
            </View>

            <View style={styles.footerSpacer}>
              <Button
                title="Continuar"
                variant="primary"
                size="lg"
                fullWidth
                disabled={finishing}
                onPress={() => {
                  void handleNext();
                }}
                testID="onboarding-next-button"
              />
            </View>
          </View>
        ) : null}

        {step === 1 ? (
          <View style={[styles.stepContent, { gap: spacing.lg }]}>
            <View style={{ gap: spacing.sm }}>
              <Badge label="Etapa 2 de 3" variant="primary" />
              <Text variant="h1">Personalize seu perfil</Text>
              <Text variant="bodyMuted">
                Esses dados são opcionais e ajudam você a encontrar comunidades.
              </Text>
            </View>

            {profileError ? (
              <View
                accessibilityRole="alert"
                testID="onboarding-error"
                style={[
                  styles.alertBox,
                  {
                    backgroundColor: colors.dangerLight,
                    borderColor: colors.dangerBorder,
                    borderRadius: radii.md,
                    padding: spacing.md,
                    gap: spacing.sm,
                  },
                ]}
              >
                <AlertCircle size={18} color={colors.dangerText} />
                <Text
                  variant="bodyMuted"
                  color={colors.dangerText}
                  style={styles.flex}
                >
                  {profileError}
                </Text>
              </View>
            ) : null}

            <View style={{ gap: spacing.md }}>
              <Input
                label="Instituição"
                placeholder="Ex.: USP, Unicamp, ENEM"
                value={institution}
                onChangeText={(text) => {
                  setInstitution(text);
                  if (profileError) setProfileError(null);
                }}
                editable={!savingProfile}
                returnKeyType="next"
                testID="onboarding-institution-input"
              />

              <Input
                label="Curso ou área de estudo"
                placeholder="Ex.: Ciência da Computação, Medicina"
                value={course}
                onChangeText={(text) => {
                  setCourse(text);
                  if (profileError) setProfileError(null);
                }}
                editable={!savingProfile}
                returnKeyType="next"
                testID="onboarding-course-input"
              />

              <Input
                label="Meta de estudo"
                placeholder="Ex.: 2 horas por dia"
                value={studyGoal}
                onChangeText={(text) => {
                  setStudyGoal(text);
                  if (profileError) setProfileError(null);
                }}
                editable={!savingProfile}
                returnKeyType="done"
                testID="onboarding-goal-input"
              />
            </View>

            <View style={[styles.footerSpacer, styles.actionRow, { gap: spacing.md }]}>
              <Button
                title="Voltar"
                variant="secondary"
                size="lg"
                disabled={savingProfile || finishing}
                onPress={handleBack}
                style={styles.flex}
                testID="onboarding-back-button"
              />
              <Button
                title="Continuar"
                variant="primary"
                size="lg"
                loading={savingProfile}
                disabled={finishing}
                onPress={() => {
                  void handleNext();
                }}
                style={styles.flex}
                testID="onboarding-next-button"
              />
            </View>
          </View>
        ) : null}

        {step === 2 ? (
          <View style={[styles.stepContent, { gap: spacing.xl }]}>
            <View style={{ gap: spacing.md }}>
              <View
                style={[
                  styles.heroIconCircle,
                  {
                    backgroundColor: isEnabled ? colors.successLight : colors.primaryLight,
                    borderColor: isEnabled ? colors.success : colors.borderStrong,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <BiometricIcon
                  size={32}
                  color={isEnabled ? colors.success : colors.primary}
                />
              </View>
              <Badge label="Etapa 3 de 3" variant="primary" />
              <Text variant="h1">Proteja sua conta</Text>
              <Text variant="bodyMuted">
                Adicione uma camada extra de proteção ao abrir o aplicativo no seu dispositivo.
              </Text>
            </View>

            {capability.isAvailable ? (
              <Card variant="secondary" style={{ gap: spacing.md }}>
                {isEnabled ? (
                  <View style={{ gap: spacing.sm }}>
                    <Badge
                      label={`${capability.label} ativo`}
                      variant="success"
                      icon={<CheckCircle2 size={14} color={colors.success} />}
                    />
                    <Text variant="bodyMuted">
                      Seu aplicativo está protegido com {capability.label}. Você pode alterar essa preferência a qualquer momento em Ajustes.
                    </Text>
                  </View>
                ) : (
                  <View style={{ gap: spacing.md }}>
                    <Text variant="bodyMuted">
                      Use {capability.label} para desbloquear o StudyWithUs com rapidez sempre que voltar para o app.
                    </Text>
                    <Button
                      title={`Ativar ${capability.label}`}
                      variant="secondary"
                      size="lg"
                      fullWidth
                      loading={isAuthenticating}
                      disabled={finishing}
                      onPress={() => {
                        void enableBiometric();
                      }}
                      leftIcon={<BiometricIcon size={18} color={colors.primary} />}
                      testID="onboarding-enable-biometric-button"
                    />
                  </View>
                )}

                {biometricError ? (
                  <View
                    accessibilityRole="alert"
                    testID="onboarding-biometric-error"
                    style={[
                      styles.alertBox,
                      {
                        backgroundColor: colors.dangerLight,
                        borderColor: colors.dangerBorder,
                        borderRadius: radii.md,
                        padding: spacing.md,
                        gap: spacing.sm,
                      },
                    ]}
                  >
                    <AlertCircle size={18} color={colors.dangerText} />
                    <Text
                      variant="caption"
                      color={colors.dangerText}
                      style={styles.flex}
                    >
                      {biometricError}
                    </Text>
                  </View>
                ) : null}
              </Card>
            ) : (
              <Card variant="secondary" style={{ gap: spacing.sm }}>
                <Badge label="Indisponível no momento" variant="neutral" />
                <Text variant="label">Biometria não configurada</Text>
                <Text variant="bodyMuted">
                  {capability.hasHardware && !capability.isEnrolled
                    ? 'Nenhuma biometria está cadastrada neste dispositivo. Você pode configurar nas definições do aparelho e ativar depois em Ajustes.'
                    : 'Este dispositivo não oferece suporte a autenticação biométrica no momento. Você poderá conferir essa opção depois em Ajustes.'}
                </Text>
              </Card>
            )}

            <View style={[styles.footerSpacer, styles.actionRow, { gap: spacing.md }]}>
              <Button
                title="Voltar"
                variant="secondary"
                size="lg"
                disabled={isAuthenticating || finishing}
                onPress={handleBack}
                style={styles.flex}
                testID="onboarding-back-button"
              />
              <Button
                title="Começar a estudar"
                variant="primary"
                size="lg"
                loading={finishing}
                disabled={isAuthenticating}
                onPress={() => {
                  void handleComplete();
                }}
                style={[styles.flex, { flexGrow: 1.4 }]}
                testID="onboarding-complete-button"
              />
            </View>
          </View>
        ) : null}
      </ScreenContainer>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  progressSegment: {
    flex: 1,
    height: 6,
  },
  stepContent: {
    flex: 1,
  },
  heroIconCircle: {
    width: 64,
    height: 64,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureCard: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  featureIconBadge: {
    width: 44,
    height: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
  },
  footerSpacer: {
    marginTop: 'auto',
    paddingTop: 8,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
