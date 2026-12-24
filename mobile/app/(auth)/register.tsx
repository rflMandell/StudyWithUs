import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import {
  validateEmail,
  validateName,
  validatePassword,
  validateUsername,
} from '@studywithus/shared/utils';
import { AlertCircle, Eye, EyeOff } from 'lucide-react-native';

import { SocialAuthButtons } from '@/components/SocialAuthButtons';
import { Badge, Button, Input, ScreenContainer, Text } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { extractApiError } from '@/services/authService';
import { useTheme } from '@/theme';

type FieldName = 'name' | 'username' | 'email' | 'password' | 'confirmPassword';
type FieldErrors = Partial<Record<FieldName, string>>;
type TouchedFields = Partial<Record<FieldName, boolean>>;

export default function RegisterScreen() {
  const router = useRouter();
  const { register } = useAuth();
  const { colors, radii, spacing } = useTheme();

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<TouchedFields>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validateSingleField = (
    field: FieldName,
    values: {
      name: string;
      username: string;
      email: string;
      password: string;
      confirmPassword: string;
    },
  ): string | undefined => {
    switch (field) {
      case 'name': {
        const result = validateName(values.name);
        return result.valid ? undefined : result.error;
      }
      case 'username': {
        const result = validateUsername(values.username);
        return result.valid ? undefined : result.error;
      }
      case 'email': {
        const result = validateEmail(values.email);
        return result.valid ? undefined : result.error;
      }
      case 'password': {
        const result = validatePassword(values.password);
        return result.valid ? undefined : result.error;
      }
      case 'confirmPassword': {
        if (!values.confirmPassword) {
          return 'Confirme sua senha.';
        }
        return values.confirmPassword === values.password
          ? undefined
          : 'As senhas não conferem.';
      }
    }
  };

  const currentValues = { name, username, email, password, confirmPassword };

  const handleFieldChange = (field: FieldName, value: string) => {
    const nextValues = { ...currentValues, [field]: value };

    if (field === 'name') setName(value);
    if (field === 'username') setUsername(value);
    if (field === 'email') setEmail(value);
    if (field === 'password') setPassword(value);
    if (field === 'confirmPassword') setConfirmPassword(value);

    if (errorMessage) {
      setErrorMessage(null);
    }

    if (touched[field]) {
      setFieldErrors((prev) => ({
        ...prev,
        [field]: validateSingleField(field, nextValues),
        ...(field === 'password' && touched.confirmPassword
          ? { confirmPassword: validateSingleField('confirmPassword', nextValues) }
          : {}),
      }));
    } else if (field === 'password' && touched.confirmPassword) {
      setFieldErrors((prev) => ({
        ...prev,
        confirmPassword: validateSingleField('confirmPassword', nextValues),
      }));
    }
  };

  const handleFieldBlur = (field: FieldName) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    setFieldErrors((prev) => ({
      ...prev,
      [field]: validateSingleField(field, currentValues),
    }));
  };

  const handleSubmit = async () => {
    setErrorMessage(null);

    const fields: FieldName[] = [
      'name',
      'username',
      'email',
      'password',
      'confirmPassword',
    ];
    const nextTouched: TouchedFields = {
      name: true,
      username: true,
      email: true,
      password: true,
      confirmPassword: true,
    };
    const nextErrors: FieldErrors = {};
    let hasError = false;

    for (const field of fields) {
      const error = validateSingleField(field, currentValues);
      if (error) {
        nextErrors[field] = error;
        hasError = true;
      }
    }

    setTouched(nextTouched);
    setFieldErrors(nextErrors);

    if (hasError) {
      return;
    }

    setSubmitting(true);
    try {
      await register({
        name: name.trim(),
        username: username.trim(),
        email: email.trim(),
        password,
      });
    } catch (error) {
      const parsed = extractApiError(error);
      setErrorMessage(parsed.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: colors.bgMain }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenContainer contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: spacing.lg }}>
        <View style={{ gap: spacing.sm }}>
          <Badge label="StudyWithUs" variant="primary" />
          <Text variant="display">Criar conta</Text>
          <Text variant="bodyMuted">
            Comece a organizar seus estudos em comunidade.
          </Text>
        </View>

        {errorMessage ? (
          <View
            accessibilityRole="alert"
            testID="register-error"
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
              style={{ flex: 1 }}
            >
              {errorMessage}
            </Text>
          </View>
        ) : null}

        <View style={{ gap: spacing.md }}>
          <Input
            label="Nome completo"
            placeholder="Ana Silva"
            value={name}
            onChangeText={(text) => handleFieldChange('name', text)}
            onBlur={() => handleFieldBlur('name')}
            error={fieldErrors.name}
            autoCapitalize="words"
            autoComplete="name"
            returnKeyType="next"
            editable={!submitting}
            testID="register-name-input"
          />

          <Input
            label="Nome de usuário"
            placeholder="ana.silva"
            value={username}
            onChangeText={(text) => handleFieldChange('username', text)}
            onBlur={() => handleFieldBlur('username')}
            error={fieldErrors.username}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            returnKeyType="next"
            editable={!submitting}
            testID="register-username-input"
          />

          <Input
            label="E-mail"
            placeholder="voce@studywithus.com"
            value={email}
            onChangeText={(text) => handleFieldChange('email', text)}
            onBlur={() => handleFieldBlur('email')}
            error={fieldErrors.email}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            returnKeyType="next"
            editable={!submitting}
            testID="register-email-input"
          />

          <View>
            <Text variant="label" style={{ marginBottom: spacing.xs + 2 }}>
              Senha
            </Text>
            <View style={styles.passwordFieldWrapper}>
              <Input
                placeholder="Mínimo 8 caracteres"
                accessibilityLabel="Senha"
                value={password}
                onChangeText={(text) => handleFieldChange('password', text)}
                onBlur={() => handleFieldBlur('password')}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="new-password"
                returnKeyType="next"
                editable={!submitting}
                style={[
                  { paddingRight: 48 },
                  fieldErrors.password ? { borderColor: colors.danger } : null,
                ]}
                testID="register-password-input"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                hitSlop={8}
                onPress={() => setShowPassword((prev) => !prev)}
                style={styles.passwordToggle}
                testID="register-toggle-password"
              >
                {showPassword ? (
                  <EyeOff size={20} color={colors.textMuted} />
                ) : (
                  <Eye size={20} color={colors.textMuted} />
                )}
              </Pressable>
            </View>
            {fieldErrors.password ? (
              <Text
                variant="caption"
                color={colors.dangerText}
                accessibilityRole="alert"
                style={{ marginTop: spacing.xs }}
              >
                {fieldErrors.password}
              </Text>
            ) : null}
          </View>

          <Input
            label="Confirmar senha"
            placeholder="Repita sua senha"
            value={confirmPassword}
            onChangeText={(text) => handleFieldChange('confirmPassword', text)}
            onBlur={() => handleFieldBlur('confirmPassword')}
            error={fieldErrors.confirmPassword}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            returnKeyType="done"
            editable={!submitting}
            onSubmitEditing={() => {
              void handleSubmit();
            }}
            testID="register-confirm-password-input"
          />

          <Button
            title="Criar conta"
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            onPress={() => {
              void handleSubmit();
            }}
            style={{ marginTop: spacing.xs }}
            testID="register-submit-button"
          />
        </View>

        <SocialAuthButtons
          mode="register"
          disabled={submitting}
          onError={(msg) => setErrorMessage(msg)}
        />

        <View style={styles.footerRow}>
          <Text variant="bodyMuted">Já tem uma conta? </Text>
          <Pressable
            accessibilityRole="link"
            hitSlop={6}
            onPress={() => router.push('/(auth)/login' as Href)}
            testID="register-login-link"
          >
            <Text variant="label" color={colors.primary}>
              Entrar
            </Text>
          </Pressable>
        </View>
      </ScreenContainer>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
  },
  passwordFieldWrapper: {
    position: 'relative',
    justifyContent: 'center',
  },
  passwordToggle: {
    position: 'absolute',
    right: 0,
    top: 0,
    height: 46,
    width: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 4,
  },
});
