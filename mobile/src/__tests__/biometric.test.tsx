import React from 'react';
import { AppState, Platform, Pressable, Text, type AppStateStatus } from 'react-native';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BiometricLockScreen } from '@/components/BiometricLockScreen';
import { BiometricProvider, useBiometric } from '@/context/BiometricContext';
import {
  authenticateWithBiometrics,
  getBiometricCapability,
} from '@/services/biometricService';
import { getBiometricEnabled } from '@/services/secureStorage';
import { ThemeProvider } from '@/theme';

function setPlatformOs(os: typeof Platform.OS): void {
  Object.defineProperty(Platform, 'OS', {
    value: os,
    configurable: true,
  });
}

function BiometricConsumer({
  onEnableResult,
  onUnlockResult,
}: {
  onEnableResult?: (ok: boolean) => void;
  onUnlockResult?: (ok: boolean) => void;
}) {
  const {
    capability,
    isEnabled,
    isLocked,
    isChecking,
    error,
    enableBiometric,
    disableBiometric,
    unlock,
  } = useBiometric();

  return (
    <>
      <Text testID="checking">{String(isChecking)}</Text>
      <Text testID="enabled">{String(isEnabled)}</Text>
      <Text testID="locked">{String(isLocked)}</Text>
      <Text testID="capability-label">{capability.label}</Text>
      <Text testID="error">{error ?? ''}</Text>
      <Pressable
        testID="enable-btn"
        onPress={() => {
          void enableBiometric().then((ok) => onEnableResult?.(ok));
        }}
      />
      <Pressable
        testID="disable-btn"
        onPress={() => {
          void disableBiometric();
        }}
      />
      <Pressable
        testID="unlock-btn"
        onPress={() => {
          void unlock().then((ok) => onUnlockResult?.(ok));
        }}
      />
    </>
  );
}

describe('biometricService', () => {
  const originalPlatformOs = Platform.OS;
  const hasHardwareMock = jest.mocked(LocalAuthentication.hasHardwareAsync);
  const isEnrolledMock = jest.mocked(LocalAuthentication.isEnrolledAsync);
  const supportedTypesMock = jest.mocked(LocalAuthentication.supportedAuthenticationTypesAsync);
  const authenticateMock = jest.mocked(LocalAuthentication.authenticateAsync);

  beforeEach(() => {
    jest.clearAllMocks();
    hasHardwareMock.mockResolvedValue(true);
    isEnrolledMock.mockResolvedValue(true);
    supportedTypesMock.mockResolvedValue([
      LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION,
    ]);
    authenticateMock.mockResolvedValue({ success: true });
  });

  afterEach(() => {
    setPlatformOs(originalPlatformOs);
  });

  describe('getBiometricCapability', () => {
    it('detects Face ID on iOS', async () => {
      setPlatformOs('ios');
      supportedTypesMock.mockResolvedValue([
        LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION,
      ]);

      const capability = await getBiometricCapability();
      expect(capability).toEqual({
        hasHardware: true,
        isEnrolled: true,
        isAvailable: true,
        types: [LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION],
        biometryType: 'face',
        label: 'Face ID',
      });
    });

    it('detects Touch ID on iOS', async () => {
      setPlatformOs('ios');
      supportedTypesMock.mockResolvedValue([
        LocalAuthentication.AuthenticationType.FINGERPRINT,
      ]);

      const capability = await getBiometricCapability();
      expect(capability.biometryType).toBe('fingerprint');
      expect(capability.label).toBe('Touch ID');
      expect(capability.isAvailable).toBe(true);
    });

    it('detects Impressão digital on Android', async () => {
      setPlatformOs('android');
      supportedTypesMock.mockResolvedValue([
        LocalAuthentication.AuthenticationType.FINGERPRINT,
      ]);

      const capability = await getBiometricCapability();
      expect(capability.biometryType).toBe('fingerprint');
      expect(capability.label).toBe('Impressão digital');
      expect(capability.isAvailable).toBe(true);
    });

    it('detects Iris authentication', async () => {
      supportedTypesMock.mockResolvedValue([LocalAuthentication.AuthenticationType.IRIS]);

      const capability = await getBiometricCapability();
      expect(capability.biometryType).toBe('iris');
      expect(capability.label).toBe('Íris');
      expect(capability.isAvailable).toBe(true);
    });

    it('returns unavailable when hardware is missing or not enrolled', async () => {
      hasHardwareMock.mockResolvedValueOnce(false);
      isEnrolledMock.mockResolvedValueOnce(false);
      supportedTypesMock.mockResolvedValueOnce([]);

      const noHardware = await getBiometricCapability();
      expect(noHardware.isAvailable).toBe(false);
      expect(noHardware.hasHardware).toBe(false);
      expect(noHardware.biometryType).toBe('none');
      expect(noHardware.label).toBe('Biometria');

      hasHardwareMock.mockResolvedValueOnce(true);
      isEnrolledMock.mockResolvedValueOnce(false);
      supportedTypesMock.mockResolvedValueOnce([
        LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION,
      ]);

      const notEnrolled = await getBiometricCapability();
      expect(notEnrolled.hasHardware).toBe(true);
      expect(notEnrolled.isEnrolled).toBe(false);
      expect(notEnrolled.isAvailable).toBe(false);
    });

    it('falls back to unavailable capability when native calls reject', async () => {
      hasHardwareMock.mockRejectedValue(new Error('Hardware probe failed'));

      const capability = await getBiometricCapability();
      expect(capability).toEqual({
        hasHardware: false,
        isEnrolled: false,
        isAvailable: false,
        types: [],
        biometryType: 'none',
        label: 'Biometria',
      });
    });
  });

  describe('authenticateWithBiometrics', () => {
    it('returns success when authentication succeeds', async () => {
      authenticateMock.mockResolvedValue({ success: true });

      const result = await authenticateWithBiometrics('Desbloqueie');
      expect(result).toEqual({ success: true });
      expect(authenticateMock).toHaveBeenCalledWith(
        expect.objectContaining({ promptMessage: 'Desbloqueie' }),
      );
    });

    it('returns cancelled when user cancels the prompt', async () => {
      authenticateMock.mockResolvedValue({ success: false, error: 'user_cancel' });

      const result = await authenticateWithBiometrics();
      expect(result.success).toBe(false);
      expect(result.cancelled).toBe(true);
      expect(result.error).toBe('Autenticação cancelada.');
    });

    it('returns failure error on authentication error or exception', async () => {
      authenticateMock.mockResolvedValueOnce({
        success: false,
        error: 'authentication_failed',
      });

      const failed = await authenticateWithBiometrics();
      expect(failed.success).toBe(false);
      expect(failed.cancelled).toBeUndefined();
      expect(failed.error).toBeTruthy();

      authenticateMock.mockRejectedValueOnce(new Error('Prompt crashed'));

      const thrown = await authenticateWithBiometrics();
      expect(thrown.success).toBe(false);
      expect(thrown.error).toBeTruthy();
    });
  });
});

describe('BiometricProvider', () => {
  const originalPlatformOs = Platform.OS;
  const hasHardwareMock = jest.mocked(LocalAuthentication.hasHardwareAsync);
  const isEnrolledMock = jest.mocked(LocalAuthentication.isEnrolledAsync);
  const supportedTypesMock = jest.mocked(LocalAuthentication.supportedAuthenticationTypesAsync);
  const authenticateMock = jest.mocked(LocalAuthentication.authenticateAsync);

  beforeEach(() => {
    jest.clearAllMocks();
    setPlatformOs('ios');
    hasHardwareMock.mockResolvedValue(true);
    isEnrolledMock.mockResolvedValue(true);
    supportedTypesMock.mockResolvedValue([
      LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION,
    ]);
    authenticateMock.mockResolvedValue({ success: true });
  });

  afterEach(() => {
    setPlatformOs(originalPlatformOs);
    jest.restoreAllMocks();
  });

  it('requires biometric prompt success before persisting setBiometricEnabled(true)', async () => {
    const onEnableResult = jest.fn<void, [boolean]>();
    authenticateMock.mockResolvedValueOnce({ success: false, error: 'user_cancel' });

    const { getByTestId } = render(
      <BiometricProvider isAuthenticated initialEnabled={false}>
        <BiometricConsumer onEnableResult={onEnableResult} />
      </BiometricProvider>,
    );

    await waitFor(() => expect(getByTestId('checking').props.children).toBe('false'));

    await act(async () => {
      fireEvent.press(getByTestId('enable-btn'));
    });

    await waitFor(() => expect(onEnableResult).toHaveBeenLastCalledWith(false));
    expect(getByTestId('enabled').props.children).toBe('false');
    expect(await getBiometricEnabled()).toBe(false);
    expect(getByTestId('error').props.children).toBe('Autenticação cancelada.');

    authenticateMock.mockResolvedValueOnce({ success: true });

    await act(async () => {
      fireEvent.press(getByTestId('enable-btn'));
    });

    await waitFor(() => expect(onEnableResult).toHaveBeenLastCalledWith(true));
    expect(getByTestId('enabled').props.children).toBe('true');
    expect(await getBiometricEnabled()).toBe(true);
    expect(getByTestId('error').props.children).toBe('');
  });

  it('fails cleanly when biometry is unavailable or not enrolled', async () => {
    const onEnableResult = jest.fn<void, [boolean]>();

    const { getByTestId } = render(
      <BiometricProvider isAuthenticated initialEnabled={false}>
        <BiometricConsumer onEnableResult={onEnableResult} />
      </BiometricProvider>,
    );

    await waitFor(() => expect(getByTestId('checking').props.children).toBe('false'));

    hasHardwareMock.mockResolvedValueOnce(false);
    isEnrolledMock.mockResolvedValueOnce(false);
    supportedTypesMock.mockResolvedValueOnce([]);

    await act(async () => {
      fireEvent.press(getByTestId('enable-btn'));
    });

    await waitFor(() => expect(onEnableResult).toHaveBeenLastCalledWith(false));
    expect(getByTestId('error').props.children).toBe(
      'Biometria não disponível neste dispositivo.',
    );
    expect(authenticateMock).not.toHaveBeenCalled();
    expect(await getBiometricEnabled()).toBe(false);

    hasHardwareMock.mockResolvedValueOnce(true);
    isEnrolledMock.mockResolvedValueOnce(false);
    supportedTypesMock.mockResolvedValueOnce([
      LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION,
    ]);

    await act(async () => {
      fireEvent.press(getByTestId('enable-btn'));
    });

    await waitFor(() =>
      expect(getByTestId('error').props.children).toBe(
        'Configure biometria nas definições do dispositivo primeiro.',
      ),
    );
    expect(authenticateMock).not.toHaveBeenCalled();
    expect(await getBiometricEnabled()).toBe(false);
  });

  it('locks on cold start when authenticated and initialEnabled is true', async () => {
    const { getByTestId } = render(
      <BiometricProvider isAuthenticated initialEnabled>
        <BiometricConsumer />
      </BiometricProvider>,
    );

    await waitFor(() => expect(getByTestId('checking').props.children).toBe('false'));
    expect(getByTestId('locked').props.children).toBe('true');
    expect(getByTestId('enabled').props.children).toBe('true');
  });

  it('locks on AppState background -> active and ignores inactive -> active', async () => {
    let appStateListener: ((state: AppStateStatus) => void) | undefined;
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_type, handler) => {
        appStateListener = handler;
        return { remove: jest.fn() };
      });

    const { getByTestId } = render(
      <BiometricProvider isAuthenticated initialEnabled>
        <BiometricConsumer />
      </BiometricProvider>,
    );

    await waitFor(() => expect(getByTestId('checking').props.children).toBe('false'));
    expect(getByTestId('locked').props.children).toBe('true');

    // Unlock first so we can verify transition behavior.
    await act(async () => {
      fireEvent.press(getByTestId('unlock-btn'));
    });
    await waitFor(() => expect(getByTestId('locked').props.children).toBe('false'));

    // Face ID prompts transition inactive -> active; must NOT lock.
    act(() => {
      appStateListener?.('inactive');
      appStateListener?.('active');
    });
    expect(getByTestId('locked').props.children).toBe('false');

    // Going to background and returning to active MUST lock.
    act(() => {
      appStateListener?.('background');
      appStateListener?.('active');
    });
    expect(getByTestId('locked').props.children).toBe('true');
  });

  it('clears persisted flag and unlocks when disableBiometric is called', async () => {
    const { getByTestId } = render(
      <BiometricProvider isAuthenticated initialEnabled>
        <BiometricConsumer />
      </BiometricProvider>,
    );

    await waitFor(() => expect(getByTestId('checking').props.children).toBe('false'));
    expect(getByTestId('locked').props.children).toBe('true');

    await act(async () => {
      fireEvent.press(getByTestId('disable-btn'));
    });

    await waitFor(() => expect(getByTestId('enabled').props.children).toBe('false'));
    expect(getByTestId('locked').props.children).toBe('false');
    expect(await getBiometricEnabled()).toBe(false);
  });

  it('unlocks and clears error when isAuthenticated becomes false', async () => {
    authenticateMock.mockResolvedValueOnce({ success: false, error: 'authentication_failed' });

    const { getByTestId, rerender } = render(
      <BiometricProvider isAuthenticated initialEnabled>
        <BiometricConsumer />
      </BiometricProvider>,
    );

    await waitFor(() => expect(getByTestId('checking').props.children).toBe('false'));

    await act(async () => {
      fireEvent.press(getByTestId('unlock-btn'));
    });

    await waitFor(() => expect(getByTestId('error').props.children).not.toBe(''));
    expect(getByTestId('locked').props.children).toBe('true');

    rerender(
      <BiometricProvider isAuthenticated={false} initialEnabled>
        <BiometricConsumer />
      </BiometricProvider>,
    );

    await waitFor(() => expect(getByTestId('locked').props.children).toBe('false'));
    expect(getByTestId('error').props.children).toBe('');
  });
});

describe('BiometricLockScreen', () => {
  const originalPlatformOs = Platform.OS;
  const authenticateMock = jest.mocked(LocalAuthentication.authenticateAsync);
  const supportedTypesMock = jest.mocked(LocalAuthentication.supportedAuthenticationTypesAsync);

  beforeEach(() => {
    jest.clearAllMocks();
    setPlatformOs('ios');
    supportedTypesMock.mockResolvedValue([
      LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION,
    ]);
    authenticateMock.mockResolvedValue({ success: true });
  });

  afterEach(() => {
    setPlatformOs(originalPlatformOs);
  });

  function renderLockScreen(props: { userName?: string | null; onLogout: () => void }) {
    return render(
      <SafeAreaProvider>
        <ThemeProvider initialMode="light">
          <BiometricProvider isAuthenticated initialEnabled>
            <BiometricConsumer />
            <BiometricLockScreen userName={props.userName} onLogout={props.onLogout} />
          </BiometricProvider>
        </ThemeProvider>
      </SafeAreaProvider>,
    );
  }

  it('renders greeting, capability label, and unlocks on button press', async () => {
    const onLogout = jest.fn();
    const { getByText, getByTestId } = renderLockScreen({ userName: 'Ana', onLogout });

    await waitFor(() => expect(getByText('Desbloquear com Face ID')).toBeTruthy());
    expect(getByText('Olá, Ana. Confirme sua identidade para continuar.')).toBeTruthy();

    await act(async () => {
      fireEvent.press(getByTestId('biometric-unlock-button'));
    });

    await waitFor(() => expect(getByTestId('locked').props.children).toBe('false'));
    expect(authenticateMock).toHaveBeenCalledTimes(1);
    expect(onLogout).not.toHaveBeenCalled();
  });

  it('displays alert error on failure and allows retry', async () => {
    authenticateMock
      .mockResolvedValueOnce({ success: false, error: 'authentication_failed' })
      .mockResolvedValueOnce({ success: true });

    const { UNSAFE_getByProps, getByTestId, getByText } = renderLockScreen({ onLogout: jest.fn() });

    await waitFor(() => expect(getByText('Desbloquear com Face ID')).toBeTruthy());
    expect(getByText('Confirme sua identidade para continuar.')).toBeTruthy();

    await act(async () => {
      fireEvent.press(getByTestId('biometric-unlock-button'));
    });

    await waitFor(() => expect(UNSAFE_getByProps({ accessibilityRole: 'alert' })).toBeTruthy());
    const alertCard = UNSAFE_getByProps({ accessibilityRole: 'alert' });
    expect(
      within(alertCard).getByText('Não foi possível verificar sua biometria. Tente novamente.'),
    ).toBeTruthy();
    expect(getByTestId('locked').props.children).toBe('true');

    await act(async () => {
      fireEvent.press(getByTestId('biometric-unlock-button'));
    });

    await waitFor(() => expect(getByTestId('locked').props.children).toBe('false'));
    expect(authenticateMock).toHaveBeenCalledTimes(2);
  });

  it('invokes onLogout when logout button is pressed', async () => {
    const onLogout = jest.fn();
    const { getByTestId } = renderLockScreen({ userName: 'Ana', onLogout });

    await waitFor(() => expect(getByTestId('biometric-logout-button')).toBeTruthy());

    fireEvent.press(getByTestId('biometric-logout-button'));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });
});
