import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import {
  authenticateWithBiometrics,
  getBiometricCapability,
  type BiometricCapability,
} from '@/services/biometricService';
import { getBiometricEnabled, setBiometricEnabled } from '@/services/secureStorage';

const DEFAULT_CAPABILITY: BiometricCapability = {
  hasHardware: false,
  isEnrolled: false,
  isAvailable: false,
  types: [],
  biometryType: 'none',
  label: 'Biometria',
};

export interface BiometricContextValue {
  capability: BiometricCapability;
  isEnabled: boolean;
  isLocked: boolean;
  isChecking: boolean;
  isAuthenticating: boolean;
  error: string | null;
  enableBiometric: () => Promise<boolean>;
  disableBiometric: () => Promise<void>;
  unlock: () => Promise<boolean>;
  refreshCapability: () => Promise<BiometricCapability>;
  clearError: () => void;
}

export interface BiometricProviderProps {
  children: React.ReactNode;
  isAuthenticated: boolean;
  initialEnabled?: boolean;
}

export const BiometricContext = createContext<BiometricContextValue | null>(null);

export function BiometricProvider({
  children,
  isAuthenticated,
  initialEnabled,
}: BiometricProviderProps) {
  const [capability, setCapability] = useState<BiometricCapability>(DEFAULT_CAPABILITY);
  const [isEnabled, setIsEnabled] = useState<boolean>(initialEnabled ?? false);
  const [isLocked, setIsLocked] = useState<boolean>(Boolean(initialEnabled && isAuthenticated));
  const [isChecking, setIsChecking] = useState<boolean>(true);
  const [isAuthenticating, setIsAuthenticating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const isEnabledRef = useRef<boolean>(isEnabled);
  const isAuthenticatedRef = useRef<boolean>(isAuthenticated);
  const isAuthenticatingRef = useRef<boolean>(false);
  const lastAppStateRef = useRef<AppStateStatus>(AppState.currentState);

  useEffect(() => {
    isEnabledRef.current = isEnabled;
  }, [isEnabled]);

  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
    if (!isAuthenticated) {
      setIsLocked(false);
      setError(null);
    }
  }, [isAuthenticated]);

  const refreshCapability = useCallback(async (): Promise<BiometricCapability> => {
    const cap = await getBiometricCapability();
    setCapability(cap);
    return cap;
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      try {
        const [cap, storedEnabled] = await Promise.all([
          getBiometricCapability(),
          initialEnabled !== undefined ? Promise.resolve(initialEnabled) : getBiometricEnabled(),
        ]);

        if (cancelled) {
          return;
        }

        setCapability(cap);
        setIsEnabled(storedEnabled);
        isEnabledRef.current = storedEnabled;

        if (storedEnabled && isAuthenticatedRef.current) {
          setIsLocked(true);
        }
      } finally {
        if (!cancelled) {
          setIsChecking(false);
        }
      }
    }

    void hydrate();

    return () => {
      cancelled = true;
    };
  }, [initialEnabled]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      const previousState = lastAppStateRef.current;
      lastAppStateRef.current = nextState;

      // Only lock on background -> active; Face ID prompts transition inactive -> active.
      if (
        previousState === 'background' &&
        nextState === 'active' &&
        isEnabledRef.current &&
        isAuthenticatedRef.current
      ) {
        setIsLocked(true);
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const enableBiometric = useCallback(async (): Promise<boolean> => {
    if (isAuthenticatingRef.current) {
      return false;
    }

    setError(null);
    const cap = await refreshCapability();

    if (!cap.isAvailable) {
      setError(
        cap.hasHardware && !cap.isEnrolled
          ? 'Configure biometria nas definições do dispositivo primeiro.'
          : 'Biometria não disponível neste dispositivo.',
      );
      return false;
    }

    isAuthenticatingRef.current = true;
    setIsAuthenticating(true);

    try {
      const result = await authenticateWithBiometrics(
        'Confirme sua identidade para ativar o bloqueio biométrico',
      );

      if (!result.success) {
        setError(result.error ?? 'Não foi possível verificar sua biometria. Tente novamente.');
        return false;
      }

      await setBiometricEnabled(true);
      setIsEnabled(true);
      isEnabledRef.current = true;
      setError(null);
      return true;
    } finally {
      isAuthenticatingRef.current = false;
      setIsAuthenticating(false);
    }
  }, [refreshCapability]);

  const disableBiometric = useCallback(async (): Promise<void> => {
    await setBiometricEnabled(false);
    setIsEnabled(false);
    isEnabledRef.current = false;
    setIsLocked(false);
    setError(null);
  }, []);

  const unlock = useCallback(async (): Promise<boolean> => {
    if (isAuthenticatingRef.current) {
      return false;
    }

    isAuthenticatingRef.current = true;
    setIsAuthenticating(true);
    setError(null);

    try {
      const result = await authenticateWithBiometrics('Desbloqueie o StudyWithUs');

      if (result.success) {
        setIsLocked(false);
        setError(null);
        return true;
      }

      setError(result.error ?? 'Falha na autenticação.');
      return false;
    } finally {
      isAuthenticatingRef.current = false;
      setIsAuthenticating(false);
    }
  }, []);

  const value = useMemo<BiometricContextValue>(
    () => ({
      capability,
      isEnabled,
      isLocked,
      isChecking,
      isAuthenticating,
      error,
      enableBiometric,
      disableBiometric,
      unlock,
      refreshCapability,
      clearError,
    }),
    [
      capability,
      isEnabled,
      isLocked,
      isChecking,
      isAuthenticating,
      error,
      enableBiometric,
      disableBiometric,
      unlock,
      refreshCapability,
      clearError,
    ],
  );

  return <BiometricContext.Provider value={value}>{children}</BiometricContext.Provider>;
}

export function useBiometric(): BiometricContextValue {
  const context = useContext(BiometricContext);
  if (!context) {
    throw new Error('useBiometric must be used within a BiometricProvider');
  }
  return context;
}
