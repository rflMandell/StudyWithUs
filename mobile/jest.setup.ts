import type { ReactNode } from 'react';
import type { ViewProps } from 'react-native';

jest.mock('expo-font', () => ({
  useFonts: jest.fn(() => [true, null]),
  loadAsync: jest.fn(() => Promise.resolve()),
  isLoaded: jest.fn(() => true),
}));

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve(true)),
  hideAsync: jest.fn(() => Promise.resolve(true)),
}));

jest.mock('expo-linear-gradient', () => {
  const ReactActual = require('react') as typeof import('react');
  const { View: RNView } = require('react-native') as typeof import('react-native');

  const LinearGradient = ({
    children,
    style,
    testID,
    ...rest
  }: ViewProps & { colors?: readonly string[]; start?: unknown; end?: unknown }) =>
    ReactActual.createElement(RNView, { style, testID, ...rest }, children);

  return { LinearGradient };
});

jest.mock('expo-status-bar', () => ({
  StatusBar: () => null,
}));

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: jest.fn(() => {
    const { Appearance } = require('react-native') as typeof import('react-native');
    return Appearance.getColorScheme() ?? 'light';
  }),
}));

jest.mock('react-native-safe-area-context', () => {
  const ReactActual = require('react') as typeof import('react');
  const { View: RNView } = require('react-native') as typeof import('react-native');
  const inset = { top: 0, right: 0, bottom: 0, left: 0 };
  const frame = { x: 0, y: 0, width: 390, height: 844 };
  const SafeAreaInsetsContext = ReactActual.createContext(inset);
  const SafeAreaFrameContext = ReactActual.createContext(frame);

  return {
    SafeAreaProvider: ({ children }: { children: ReactNode }) =>
      ReactActual.createElement(
        SafeAreaFrameContext.Provider,
        { value: frame },
        ReactActual.createElement(SafeAreaInsetsContext.Provider, { value: inset }, children),
      ),
    SafeAreaView: ({ children, style, ...rest }: ViewProps) =>
      ReactActual.createElement(RNView, { style, ...rest }, children),
    SafeAreaInsetsContext,
    SafeAreaFrameContext,
    useSafeAreaInsets: () => inset,
    useSafeAreaFrame: () => frame,
    initialWindowMetrics: { frame, insets: inset },
  };
});

// Phase 2 mocks: SecureStore, LocalAuthentication, AppleAuth, AuthSession, WebBrowser, Crypto, Notifications, Clipboard, Linking, Router
const mockSecureStoreMemory = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY',
  AFTER_FIRST_UNLOCK: 'AFTER_FIRST_UNLOCK',
  ALWAYS: 'ALWAYS',
  WHEN_UNLOCKED: 'WHEN_UNLOCKED',
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
  isAvailableAsync: jest.fn(async () => true),
  getItemAsync: jest.fn(async (key: string) => mockSecureStoreMemory.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStoreMemory.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureStoreMemory.delete(key);
  }),
  __resetMockStore: () => {
    mockSecureStoreMemory.clear();
  },
  __getMockStore: () => mockSecureStoreMemory,
}));

jest.mock('expo-local-authentication', () => ({
  AuthenticationType: {
    FINGERPRINT: 1,
    FACIAL_RECOGNITION: 2,
    IRIS: 3,
  },
  SecurityLevel: {
    NONE: 0,
    SECRET: 1,
    BIOMETRIC_WEAK: 2,
    BIOMETRIC_STRONG: 3,
  },
  hasHardwareAsync: jest.fn(async () => true),
  isEnrolledAsync: jest.fn(async () => true),
  supportedAuthenticationTypesAsync: jest.fn(async () => [2]),
  authenticateAsync: jest.fn(async () => ({ success: true })),
}));

jest.mock('expo-apple-authentication', () => {
  const ReactActual = require('react') as typeof import('react');
  const { Pressable, Text: RNText } = require('react-native') as typeof import('react-native');

  return {
    AppleAuthenticationScope: {
      FULL_NAME: 0,
      EMAIL: 1,
    },
    AppleAuthenticationButtonType: {
      SIGN_IN: 0,
      CONTINUE: 1,
      SIGN_UP: 2,
    },
    AppleAuthenticationButtonStyle: {
      WHITE: 0,
      WHITE_OUTLINE: 1,
      BLACK: 2,
    },
    isAvailableAsync: jest.fn(async () => true),
    signInAsync: jest.fn(async () => ({
      identityToken: 'mock-apple-id-token',
      fullName: { givenName: 'Ana', familyName: 'Silva' },
      email: 'ana@studywithus.com',
      user: 'apple-user-123',
    })),
    AppleAuthenticationButton: ({
      onPress,
      testID,
    }: {
      onPress?: () => void;
      testID?: string;
    }) =>
      ReactActual.createElement(
        Pressable,
        { onPress, testID: testID ?? 'apple-auth-button', accessibilityRole: 'button' },
        ReactActual.createElement(RNText, null, 'Continuar com Apple'),
      ),
  };
});

jest.mock('expo-auth-session', () => ({
  ResponseType: {
    Code: 'code',
    Token: 'token',
    IdToken: 'id_token',
  },
  makeRedirectUri: jest.fn(() => 'studywithus://oauthredirect'),
  useAuthRequest: jest.fn(() => [null, null, jest.fn(async () => ({ type: 'dismiss' }))]),
}));

jest.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: jest.fn(() => ({ type: 'success' })),
  openAuthSessionAsync: jest.fn(async () => ({ type: 'dismiss' })),
}));

jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => '00000000-0000-4000-8000-000000000000'),
  digestStringAsync: jest.fn(async (_alg: string, value: string) => value),
  CryptoDigestAlgorithm: {
    SHA256: 'SHA-256',
  },
}));

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  getDevicePushTokenAsync: jest.fn(async () => ({ type: 'fcm', data: 'mock-push-token' })),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => true),
  getStringAsync: jest.fn(async () => ''),
}));

jest.mock('expo-linking', () => ({
  getInitialURL: jest.fn(async () => null),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  createURL: jest.fn((path: string) => `studywithus://${path.replace(/^\//, '')}`),
  parse: jest.fn((url: string) => ({
    scheme: url.startsWith('https://') ? 'https' : 'studywithus',
    hostname: null,
    path: url.replace(/^[a-z]+:\/\//, '').split('?')[0] ?? '',
    queryParams: {},
  })),
  openURL: jest.fn(async () => true),
}));

jest.mock('expo-router', () => {
  const ReactActual = require('react') as typeof import('react');
  const { Pressable, View: RNView } = require('react-native') as typeof import('react-native');

  const router = {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    setParams: jest.fn(),
  };

  return {
    useRouter: jest.fn(() => router),
    useSegments: jest.fn(() => []),
    usePathname: jest.fn(() => '/'),
    useLocalSearchParams: jest.fn(() => ({})),
    Link: ({
      children,
      href,
      asChild,
      ...rest
    }: {
      children: ReactNode;
      href?: string;
      asChild?: boolean;
    }) =>
      asChild
        ? ReactActual.createElement(ReactActual.Fragment, null, children)
        : ReactActual.createElement(
            Pressable,
            { onPress: () => router.push(href), ...rest },
            children,
          ),
    Redirect: ({ href }: { href: string }) =>
      ReactActual.createElement(RNView, { testID: `redirect-${href}` }),
    Stack: Object.assign(
      ({ children }: { children?: ReactNode }) => ReactActual.createElement(RNView, null, children),
      { Screen: () => null },
    ),
    Tabs: Object.assign(
      ({ children }: { children?: ReactNode }) => ReactActual.createElement(RNView, null, children),
      { Screen: () => null },
    ),
    __mockRouter: router,
  };
});

beforeEach(() => {
  mockSecureStoreMemory.clear();
});
