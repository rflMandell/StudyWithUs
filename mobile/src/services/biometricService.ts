import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

export type BiometryType = 'face' | 'fingerprint' | 'iris' | 'none';

export interface BiometricCapability {
  hasHardware: boolean;
  isEnrolled: boolean;
  isAvailable: boolean;
  types: LocalAuthentication.AuthenticationType[];
  biometryType: BiometryType;
  label: string;
}

export interface BiometricAuthResult {
  success: boolean;
  cancelled?: boolean;
  error?: string;
}

const CANCEL_ERRORS = new Set(['user_cancel', 'system_cancel', 'app_cancel']);

const UNAVAILABLE_CAPABILITY: BiometricCapability = {
  hasHardware: false,
  isEnrolled: false,
  isAvailable: false,
  types: [],
  biometryType: 'none',
  label: 'Biometria',
};

function resolveBiometryType(types: LocalAuthentication.AuthenticationType[]): BiometryType {
  if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
    return 'face';
  }
  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
    return 'fingerprint';
  }
  if (types.includes(LocalAuthentication.AuthenticationType.IRIS)) {
    return 'iris';
  }
  return 'none';
}

function getBiometryLabel(biometryType: BiometryType): string {
  switch (biometryType) {
    case 'face':
      return Platform.OS === 'ios' ? 'Face ID' : 'Reconhecimento facial';
    case 'fingerprint':
      return Platform.OS === 'ios' ? 'Touch ID' : 'Impressão digital';
    case 'iris':
      return 'Íris';
    case 'none':
      return 'Biometria';
  }
}

export async function getBiometricCapability(): Promise<BiometricCapability> {
  try {
    const [hasHardware, isEnrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);

    const biometryType = resolveBiometryType(types);
    const isAvailable = hasHardware && isEnrolled && types.length > 0;

    return {
      hasHardware,
      isEnrolled,
      isAvailable,
      types,
      biometryType,
      label: getBiometryLabel(biometryType),
    };
  } catch {
    return UNAVAILABLE_CAPABILITY;
  }
}

export async function authenticateWithBiometrics(
  promptMessage = 'Confirme sua identidade para continuar',
): Promise<BiometricAuthResult> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Cancelar',
      disableDeviceFallback: false,
      fallbackLabel: 'Usar senha do dispositivo',
    });

    if (result.success) {
      return { success: true };
    }

    if (CANCEL_ERRORS.has(result.error)) {
      return {
        success: false,
        cancelled: true,
        error: 'Autenticação cancelada.',
      };
    }

    return {
      success: false,
      error: 'Não foi possível verificar sua biometria. Tente novamente.',
    };
  } catch {
    return {
      success: false,
      error: 'Não foi possível verificar sua biometria. Tente novamente.',
    };
  }
}
