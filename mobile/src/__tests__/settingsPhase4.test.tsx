import React from 'react';
import { Linking } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import type { NotificationPreferences, User } from '@studywithus/shared/types';

import { AccountLifecycleCard } from '@/components/settings/AccountLifecycleCard';
import { LegalPoliciesModal } from '@/components/settings/LegalPoliciesModal';
import { AuthContext, type AuthContextValue } from '@/context/AuthContext';
import { BiometricContext, type BiometricContextValue } from '@/context/BiometricContext';
import {
  getNotificationPreferences,
  updateNotificationPreferences,
} from '@/services/notificationService';
import {
  changeAccountPassword,
  deactivateAccount,
  deleteAccountPermanently,
  updateAccountPrivacy,
} from '@/services/userAccountService';
import { ThemeProvider } from '@/theme';

import SettingsScreen from '../../app/(tabs)/settings';

jest.mock('@/services/notificationService', () => {
  const actual = jest.requireActual<typeof import('@/services/notificationService')>(
    '@/services/notificationService',
  );
  return {
    ...actual,
    getNotificationPreferences: jest.fn(),
    updateNotificationPreferences: jest.fn(),
  };
});

jest.mock('@/services/userAccountService', () => ({
  updateUserProfile: jest.fn(),
  uploadUserAvatar: jest.fn(),
  uploadUserBanner: jest.fn(),
  getUserCheckins: jest.fn(),
  updateAccountPrivacy: jest.fn(),
  changeAccountPassword: jest.fn(),
  deactivateAccount: jest.fn(),
  deleteAccountPermanently: jest.fn(),
}));

const mockedUseRouter = jest.mocked(useRouter);
const mockedGetPrefs = jest.mocked(getNotificationPreferences);
const mockedUpdatePrefs = jest.mocked(updateNotificationPreferences);
const mockedChangePassword = jest.mocked(changeAccountPassword);
const mockedUpdatePrivacy = jest.mocked(updateAccountPrivacy);
const mockedDeactivateAccount = jest.mocked(deactivateAccount);
const mockedDeleteAccountPermanently = jest.mocked(deleteAccountPermanently);

const DEFAULT_USER: User = {
  id: 'user-1',
  username: 'ana.silva',
  name: 'Ana Silva',
  email: 'ana@studywithus.app',
  isPrivate: false,
  globalRole: 'USER',
  status: 'ACTIVE',
  lifetimePoints: 500,
  createdAt: '2025-01-01T00:00:00.000Z',
};

const ALL_PREFS: NotificationPreferences = {
  commentsEnabled: true,
  likesEnabled: true,
  followsEnabled: true,
  rankingEnabled: true,
  challengeEnabled: true,
  invitationEnabled: true,
  reminderEnabled: true,
  streakEnabled: true,
};

function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: DEFAULT_USER,
    status: 'authenticated',
    isLoading: false,
    isAuthenticated: true,
    needsOnboarding: false,
    pendingDeepLink: null,
    login: jest.fn(),
    register: jest.fn(),
    loginWithOAuth: jest.fn(),
    logout: jest.fn(async () => undefined),
    refreshUser: jest.fn(async () => DEFAULT_USER),
    updateProfile: jest.fn(),
    completeOnboarding: jest.fn(),
    skipOnboarding: jest.fn(),
    setPendingDeepLink: jest.fn(),
    consumePendingDeepLink: jest.fn(() => null),
    ...overrides,
  };
}

function createBiometricValue(): BiometricContextValue {
  return {
    capability: {
      hasHardware: true,
      isEnrolled: true,
      isAvailable: true,
      types: [2],
      biometryType: 'face',
      label: 'Face ID',
    },
    isEnabled: false,
    isLocked: false,
    isChecking: false,
    isAuthenticating: false,
    error: null,
    enableBiometric: jest.fn(async () => true),
    disableBiometric: jest.fn(async () => undefined),
    unlock: jest.fn(async () => true),
    refreshCapability: jest.fn(),
    clearError: jest.fn(),
  };
}

function renderSettings(authOverrides: Partial<AuthContextValue> = {}) {
  const authValue = createAuthValue(authOverrides);
  const view = render(
    <SafeAreaProvider>
      <ThemeProvider initialMode="light">
        <AuthContext.Provider value={authValue}>
          <BiometricContext.Provider value={createBiometricValue()}>
            <SettingsScreen />
          </BiometricContext.Provider>
        </AuthContext.Provider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return { ...view, authValue };
}

describe('SettingsScreen Phase 4', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseRouter.mockReturnValue({
      push: jest.fn(),
      replace: jest.fn(),
      back: jest.fn(),
      canGoBack: jest.fn(() => true),
      setParams: jest.fn(),
    } as unknown as ReturnType<typeof useRouter>);
    mockedGetPrefs.mockResolvedValue(ALL_PREFS);
    mockedUpdatePrefs.mockImplementation(async (next) => ({
      ...ALL_PREFS,
      ...next,
    }));
  });

  it('validates and submits password change', async () => {
    mockedChangePassword.mockResolvedValueOnce(undefined);
    const { getByTestId, getByText } = renderSettings();

    fireEvent.changeText(getByTestId('current-password-input'), 'oldpass123');
    fireEvent.changeText(getByTestId('new-password-input'), 'short');
    fireEvent.changeText(getByTestId('confirm-password-input'), 'short');
    fireEvent.press(getByTestId('change-password-button'));

    await waitFor(() => {
      expect(getByTestId('password-error')).toBeTruthy();
      expect(getByText('A nova senha deve ter pelo menos 8 caracteres.')).toBeTruthy();
    });

    fireEvent.changeText(getByTestId('new-password-input'), 'newpass123');
    fireEvent.changeText(getByTestId('confirm-password-input'), 'different123');
    fireEvent.press(getByTestId('change-password-button'));

    await waitFor(() => {
      expect(getByText('A nova senha e a confirmação não coincidem.')).toBeTruthy();
    });

    fireEvent.changeText(getByTestId('confirm-password-input'), 'newpass123');
    fireEvent.press(getByTestId('change-password-button'));

    await waitFor(() => {
      expect(mockedChangePassword).toHaveBeenCalledWith({
        currentPassword: 'oldpass123',
        newPassword: 'newpass123',
        confirmPassword: 'newpass123',
      });
      expect(getByTestId('password-success')).toBeTruthy();
    });
  });

  it('toggles account privacy and handles HTTP 429 cooldown cleanly', async () => {
    mockedUpdatePrivacy
      .mockResolvedValueOnce({ ...DEFAULT_USER, isPrivate: true })
      .mockRejectedValueOnce({ response: { status: 429 } });

    const { getByTestId, getByText } = renderSettings();

    fireEvent.press(getByTestId('privacy-private-button'));

    await waitFor(() => {
      expect(mockedUpdatePrivacy).toHaveBeenCalledWith(true);
      expect(getByText('Sua conta agora é Privada.')).toBeTruthy();
    });

    fireEvent.press(getByTestId('privacy-public-button'));

    await waitFor(() => {
      expect(getByTestId('privacy-error')).toBeTruthy();
      expect(
        getByText(
          'Limite atingido: a privacidade só pode ser alterada 1 vez a cada 10 minutos.',
        ),
      ).toBeTruthy();
    });
  });

  it('renders all 8 notification preference switches and saves updates', async () => {
    const { getByTestId } = renderSettings();

    await waitFor(() => {
      expect(mockedGetPrefs).toHaveBeenCalledTimes(1);
    });

    const keys = [
      'commentsEnabled',
      'likesEnabled',
      'followsEnabled',
      'rankingEnabled',
      'challengeEnabled',
      'invitationEnabled',
      'reminderEnabled',
      'streakEnabled',
    ] as const;

    keys.forEach((key) => {
      expect(getByTestId(`notif-pref-${key}`)).toBeTruthy();
    });

    fireEvent(getByTestId('notif-pref-likesEnabled'), 'valueChange', false);
    fireEvent(getByTestId('notif-pref-followsEnabled'), 'valueChange', false);
    fireEvent.press(getByTestId('save-notification-prefs-button'));

    await waitFor(() => {
      expect(mockedUpdatePrefs).toHaveBeenCalledWith(
        expect.objectContaining({
          likesEnabled: false,
          followsEnabled: false,
          commentsEnabled: true,
          streakEnabled: true,
        }),
      );
      expect(getByTestId('notif-prefs-success')).toBeTruthy();
    });
  });

  it('opens LegalPoliciesModal and switches across all 4 tabs', async () => {
    const { getByTestId, getByText } = renderSettings();

    fireEvent.press(getByTestId('open-legal-policies-button'));

    await waitFor(() => {
      expect(getByTestId('legal-policy-title').props.children).toBe('Termos de Uso');
    });

    fireEvent.press(getByTestId('legal-tab-privacy'));
    expect(getByTestId('legal-policy-title').props.children).toBe(
      'Política de Privacidade',
    );

    fireEvent.press(getByTestId('legal-tab-cookies'));
    expect(getByTestId('legal-policy-title').props.children).toBe(
      'Política de Cookies e Armazenamento Local',
    );

    fireEvent.press(getByTestId('legal-tab-lgpd'));
    expect(getByTestId('legal-policy-title').props.children).toBe(
      'Diretrizes da Comunidade e LGPD',
    );
    expect(getByText('Conformidade: Lei 13.709/2018')).toBeTruthy();
  });

  it('deactivates account after inline confirmation and logs out', async () => {
    const logout = jest.fn(async () => undefined);
    mockedDeactivateAccount.mockResolvedValueOnce(undefined);

    const { getByTestId } = renderSettings({ logout });

    fireEvent.press(getByTestId('deactivate-account-button'));
    fireEvent.press(getByTestId('confirm-deactivate-button'));

    await waitFor(() => {
      expect(mockedDeactivateAccount).toHaveBeenCalledTimes(1);
      expect(logout).toHaveBeenCalledTimes(1);
    });
  });

  it('requires typing EXCLUIR before permanently deleting account and logging out', async () => {
    const logout = jest.fn(async () => undefined);
    mockedDeleteAccountPermanently.mockResolvedValueOnce(undefined);

    const { getByTestId } = renderSettings({ logout });

    fireEvent.press(getByTestId('delete-account-button'));

    const confirmBtn = getByTestId('confirm-delete-account-button');
    expect(confirmBtn.props.accessibilityState?.disabled).toBe(true);

    fireEvent.changeText(getByTestId('delete-account-confirm-input'), 'excluir');
    fireEvent.press(confirmBtn);

    await waitFor(() => {
      expect(mockedDeleteAccountPermanently).toHaveBeenCalledTimes(1);
      expect(logout).toHaveBeenCalledTimes(1);
    });
  });

  it('shows active subscription warning and clears local data on permanent delete', async () => {
    const onAccountEnded = jest.fn(async () => undefined);
    const onManageSubscription = jest.fn();
    const onClearLocalData = jest.fn(async () => undefined);
    mockedDeleteAccountPermanently.mockResolvedValueOnce(undefined);

    const { getByTestId } = render(
      <SafeAreaProvider>
        <ThemeProvider initialMode="light">
          <AccountLifecycleCard
            isPremium
            onManageSubscription={onManageSubscription}
            onClearLocalData={onClearLocalData}
            onAccountEnded={onAccountEnded}
          />
        </ThemeProvider>
      </SafeAreaProvider>,
    );

    fireEvent.press(getByTestId('delete-account-button'));
    expect(getByTestId('delete-account-subscription-warning')).toBeTruthy();

    fireEvent.press(getByTestId('delete-account-manage-subscription-button'));
    expect(onManageSubscription).toHaveBeenCalledTimes(1);

    fireEvent.changeText(getByTestId('delete-account-confirm-input'), 'EXCLUIR');
    fireEvent.press(getByTestId('confirm-delete-account-button'));

    await waitFor(() => {
      expect(mockedDeleteAccountPermanently).toHaveBeenCalledTimes(1);
      expect(onClearLocalData).toHaveBeenCalledTimes(1);
      expect(onAccountEnded).toHaveBeenCalledTimes(1);
    });
  });

  it('syncs LegalPoliciesModal initialTab, displays IAP terms, and opens external HTTPS URL', async () => {
    const openUrlSpy = jest
      .spyOn(Linking, 'openURL')
      .mockResolvedValueOnce(true);

    const { getByTestId, getByText, rerender } = render(
      <SafeAreaProvider>
        <ThemeProvider initialMode="light">
          <LegalPoliciesModal
            visible
            initialTab="privacy"
            onClose={jest.fn()}
          />
        </ThemeProvider>
      </SafeAreaProvider>,
    );

    expect(getByTestId('legal-policy-title').props.children).toBe(
      'Política de Privacidade',
    );

    rerender(
      <SafeAreaProvider>
        <ThemeProvider initialMode="light">
          <LegalPoliciesModal
            visible={false}
            initialTab="terms"
            onClose={jest.fn()}
          />
        </ThemeProvider>
      </SafeAreaProvider>,
    );

    rerender(
      <SafeAreaProvider>
        <ThemeProvider initialMode="light">
          <LegalPoliciesModal
            visible
            initialTab="terms"
            onClose={jest.fn()}
          />
        </ThemeProvider>
      </SafeAreaProvider>,
    );

    await waitFor(() => {
      expect(getByTestId('legal-policy-title').props.children).toBe('Termos de Uso');
    });

    expect(getByText(/renovada automaticamente/i)).toBeTruthy();

    fireEvent.press(getByTestId('legal-open-external-url'));
    expect(openUrlSpy).toHaveBeenCalledWith('https://studywithus.app/terms');
    openUrlSpy.mockRestore();
  });
});
