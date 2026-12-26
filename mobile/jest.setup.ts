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

let mockNotificationIdCounter = 0;
const mockScheduledNotifications = new Map<
  string,
  { identifier: string; content: Record<string, unknown>; trigger: unknown }
>();

jest.mock('expo-notifications', () => ({
  AndroidImportance: {
    DEFAULT: 3,
    HIGH: 4,
  },
  SchedulableTriggerInputTypes: {
    CALENDAR: 'calendar',
    DAILY: 'daily',
    WEEKLY: 'weekly',
    MONTHLY: 'monthly',
    YEARLY: 'yearly',
    DATE: 'date',
    TIME_INTERVAL: 'timeInterval',
  },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getBadgeCountAsync: jest.fn(async () => 0),
  setBadgeCountAsync: jest.fn(async () => true),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  getDevicePushTokenAsync: jest.fn(async () => ({ type: 'fcm', data: 'mock-push-token' })),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  scheduleNotificationAsync: jest.fn(
    async (request: {
      identifier?: string;
      content?: Record<string, unknown>;
      trigger?: unknown;
    }) => {
      mockNotificationIdCounter += 1;
      const identifier = request?.identifier ?? `mock-notif-${mockNotificationIdCounter}`;
      mockScheduledNotifications.set(identifier, {
        identifier,
        content: request?.content ?? {},
        trigger: request?.trigger ?? null,
      });
      return identifier;
    },
  ),
  cancelScheduledNotificationAsync: jest.fn(async (identifier: string) => {
    mockScheduledNotifications.delete(identifier);
  }),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => {
    mockScheduledNotifications.clear();
  }),
  getAllScheduledNotificationsAsync: jest.fn(async () =>
    Array.from(mockScheduledNotifications.values()),
  ),
  dismissNotificationAsync: jest.fn(async () => undefined),
  __resetMockScheduledNotifications: () => {
    mockScheduledNotifications.clear();
    mockNotificationIdCounter = 0;
  },
  __getMockScheduledNotifications: () => mockScheduledNotifications,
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

// Phase 3 mocks: SQLite, NetInfo, Camera, ImagePicker, ImageManipulator, FileSystem, Haptics, GestureHandler, Reanimated
const mockSqliteMemory = new Map<string, string>();

jest.mock('expo-sqlite', () => ({
  openDatabaseSync: jest.fn(() => ({
    execSync: jest.fn((sql: string) => {
      if (/delete\s+from\s+kv_store/i.test(sql) || /drop\s+table/i.test(sql)) {
        mockSqliteMemory.clear();
      }
    }),
    runSync: jest.fn((sql: string, ...params: unknown[]) => {
      const normalized = sql.toLowerCase();
      if (normalized.includes('insert') || normalized.includes('replace')) {
        const key = String(params[0] ?? '');
        const value = String(params[1] ?? '');
        mockSqliteMemory.set(key, value);
      } else if (normalized.includes('delete from kv_store where key')) {
        mockSqliteMemory.delete(String(params[0] ?? ''));
      } else if (normalized.includes('delete from kv_store')) {
        mockSqliteMemory.clear();
      }
      return { changes: 1, lastInsertRowId: 1 };
    }),
    getFirstSync: jest.fn((sql: string, ...params: unknown[]) => {
      if (sql.toLowerCase().includes('from kv_store where key')) {
        const key = String(params[0] ?? '');
        if (!mockSqliteMemory.has(key)) {
          return null;
        }
        return { key, value: mockSqliteMemory.get(key) ?? '' };
      }
      return null;
    }),
    getAllSync: jest.fn((sql: string) => {
      if (sql.toLowerCase().includes('from kv_store')) {
        return Array.from(mockSqliteMemory.entries()).map(([key, value]) => ({
          key,
          value,
        }));
      }
      return [];
    }),
    closeSync: jest.fn(),
  })),
  __resetMockSqlite: () => {
    mockSqliteMemory.clear();
  },
  __getMockSqlite: () => mockSqliteMemory,
}));

type MockNetInfoState = {
  isConnected: boolean | null;
  isInternetReachable: boolean | null;
  type: string;
};

let mockNetInfoState: MockNetInfoState = {
  isConnected: true,
  isInternetReachable: true,
  type: 'wifi',
};
const mockNetInfoListeners = new Set<(state: MockNetInfoState) => void>();

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    fetch: jest.fn(async () => ({ ...mockNetInfoState })),
    addEventListener: jest.fn((listener: (state: MockNetInfoState) => void) => {
      mockNetInfoListeners.add(listener);
      return () => {
        mockNetInfoListeners.delete(listener);
      };
    }),
    __setMockNetInfoState: (partial: Partial<MockNetInfoState>) => {
      mockNetInfoState = { ...mockNetInfoState, ...partial };
      mockNetInfoListeners.forEach((listener) => listener({ ...mockNetInfoState }));
    },
    __getMockNetInfoState: () => ({ ...mockNetInfoState }),
  },
  fetch: jest.fn(async () => ({ ...mockNetInfoState })),
  addEventListener: jest.fn((listener: (state: MockNetInfoState) => void) => {
    mockNetInfoListeners.add(listener);
    return () => {
      mockNetInfoListeners.delete(listener);
    };
  }),
  __setMockNetInfoState: (partial: Partial<MockNetInfoState>) => {
    mockNetInfoState = { ...mockNetInfoState, ...partial };
    mockNetInfoListeners.forEach((listener) => listener({ ...mockNetInfoState }));
  },
  __getMockNetInfoState: () => ({ ...mockNetInfoState }),
}));

jest.mock('expo-camera', () => {
  const ReactActual = require('react') as typeof import('react');
  const { View: RNView } = require('react-native') as typeof import('react-native');

  const CameraView = ReactActual.forwardRef(
    (
      { children, style, testID, ...rest }: ViewProps & { facing?: string; flash?: string },
      ref: React.ForwardedRef<{ takePictureAsync: jest.Mock }>,
    ) => {
      ReactActual.useImperativeHandle(ref, () => ({
        takePictureAsync: jest.fn(async () => ({
          uri: 'file:///mock-cache/camera-photo.jpg',
          width: 1920,
          height: 1080,
        })),
      }));
      return ReactActual.createElement(
        RNView,
        { style, testID: testID ?? 'mock-camera-view', ...rest },
        children,
      );
    },
  );
  CameraView.displayName = 'CameraView';

  return {
    CameraView,
    useCameraPermissions: jest.fn(() => [
      { granted: true, canAskAgain: true, status: 'granted', expires: 'never' },
      jest.fn(async () => ({ granted: true, canAskAgain: true, status: 'granted', expires: 'never' })),
    ]),
  };
});

jest.mock('expo-image-picker', () => ({
  MediaTypeOptions: {
    All: 'All',
    Videos: 'Videos',
    Images: 'Images',
  },
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({
    granted: true,
    status: 'granted',
    canAskAgain: true,
    expires: 'never',
  })),
  launchImageLibraryAsync: jest.fn(async () => ({
    canceled: false,
    assets: [
      {
        uri: 'file:///mock-cache/gallery-photo.jpg',
        width: 1600,
        height: 1200,
        fileName: 'gallery-photo.jpg',
        mimeType: 'image/jpeg',
        fileSize: 512000,
      },
    ],
  })),
}));

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: {
    JPEG: 'jpeg',
    PNG: 'png',
    WEBP: 'webp',
  },
  manipulateAsync: jest.fn(async (uri: string, _actions?: unknown[], options?: { format?: string }) => {
    const ext = options?.format === 'jpeg' ? 'jpg' : options?.format === 'png' ? 'png' : 'webp';
    const nextUri = uri.replace(/\.[^/.]+$/, '') + `-optimized.${ext}`;
    return {
      uri: nextUri,
      width: 1280,
      height: 720,
    };
  }),
}));

const mockFileSystemMemory = new Map<string, { size: number; isDirectory?: boolean }>();

jest.mock('expo-file-system', () => ({
  documentDirectory: 'file:///mock-docs/',
  cacheDirectory: 'file:///mock-cache/',
  FileSystemUploadType: {
    BINARY_CONTENT: 0,
    MULTIPART: 1,
  },
  getInfoAsync: jest.fn(async (uri: string) => {
    const entry = mockFileSystemMemory.get(uri);
    if (!entry) {
      return { exists: false, uri, isDirectory: false };
    }
    return {
      exists: true,
      uri,
      size: entry.size,
      isDirectory: Boolean(entry.isDirectory),
    };
  }),
  makeDirectoryAsync: jest.fn(async (uri: string) => {
    mockFileSystemMemory.set(uri, { size: 0, isDirectory: true });
  }),
  copyAsync: jest.fn(async ({ from, to }: { from: string; to: string }) => {
    const source = mockFileSystemMemory.get(from);
    mockFileSystemMemory.set(to, { size: source?.size ?? 1024, isDirectory: false });
  }),
  deleteAsync: jest.fn(async (uri: string) => {
    mockFileSystemMemory.delete(uri);
  }),
  uploadAsync: jest.fn(async () => ({
    status: 200,
    body: '',
    headers: {},
    mimeType: 'image/webp',
  })),
  __resetMockFileSystem: () => {
    mockFileSystemMemory.clear();
  },
  __setMockFile: (uri: string, size = 1024, isDirectory = false) => {
    mockFileSystemMemory.set(uri, { size, isDirectory });
  },
  __getMockFileSystem: () => mockFileSystemMemory,
}));

jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: {
    Light: 'light',
    Medium: 'medium',
    Heavy: 'heavy',
    Rigid: 'rigid',
    Soft: 'soft',
  },
  NotificationFeedbackType: {
    Success: 'success',
    Warning: 'warning',
    Error: 'error',
  },
  impactAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
}));

jest.mock('react-native-gesture-handler', () => {
  const ReactActual = require('react') as typeof import('react');
  const { View: RNView } = require('react-native') as typeof import('react-native');

  const createMockGesture = () => {
    const gesture: Record<string, unknown> = {};
    const chain = () => gesture;
    gesture.onStart = chain;
    gesture.onUpdate = chain;
    gesture.onEnd = chain;
    gesture.onFinalize = chain;
    gesture.onBegin = chain;
    gesture.numberOfTaps = chain;
    gesture.minDistance = chain;
    gesture.maxPointers = chain;
    gesture.enabled = chain;
    gesture.activeOffsetX = chain;
    gesture.activeOffsetY = chain;
    gesture.failOffsetX = chain;
    gesture.failOffsetY = chain;
    return gesture;
  };

  return {
    GestureHandlerRootView: ({ children, style, ...rest }: ViewProps) =>
      ReactActual.createElement(RNView, { style, ...rest }, children),
    GestureDetector: ({ children }: { children: ReactNode }) =>
      ReactActual.createElement(ReactActual.Fragment, null, children),
    Gesture: {
      Pinch: createMockGesture,
      Pan: createMockGesture,
      Tap: createMockGesture,
      Simultaneous: createMockGesture,
      Race: createMockGesture,
      Exclusive: createMockGesture,
    },
  };
});

jest.mock('react-native-reanimated', () => {
  const ReactActual = require('react') as typeof import('react');
  const { Image: RNImage, View: RNView } = require('react-native') as typeof import('react-native');

  const Animated = {
    View: ReactActual.forwardRef<React.ElementRef<typeof RNView>, ViewProps>((props, ref) =>
      ReactActual.createElement(RNView, { ...props, ref }),
    ),
    Image: ReactActual.forwardRef<React.ElementRef<typeof RNImage>, Record<string, unknown>>(
      (props, ref) =>
        ReactActual.createElement(RNImage, Object.assign({}, props, { ref }) as never),
    ),
    createAnimatedComponent: <T,>(Component: T) => Component,
  };

  return {
    __esModule: true,
    default: Animated,
    View: Animated.View,
    Image: Animated.Image,
    useSharedValue: <T,>(initialValue: T) =>
      ReactActual.useRef<{ value: T }>({ value: initialValue }).current,
    useAnimatedStyle: (updater: () => Record<string, unknown>) => updater(),
    withSpring: <T,>(toValue: T) => toValue,
    withTiming: <T,>(toValue: T) => toValue,
    runOnJS: <T extends (...args: never[]) => unknown>(fn: T) => fn,
    useReducedMotion: jest.fn(() => false),
    ReduceMotion: {
      System: 'system',
      Always: 'always',
      Never: 'never',
    },
    Easing: {
      bezier: () => (value: number) => value,
      ease: (value: number) => value,
      linear: (value: number) => value,
      inOut: (fn: (value: number) => number) => fn,
      out: (fn: (value: number) => number) => fn,
    },
  };
});

jest.mock('react-native-svg', () => {
  const ReactActual = require('react') as typeof import('react');
  const { Text: RNText, View: RNView } = require('react-native') as typeof import('react-native');

  const createSvgComponent =
    (displayName: string) =>
    ({ children, ...rest }: Record<string, unknown> & { children?: ReactNode }) =>
      ReactActual.createElement(
        RNView,
        Object.assign({ accessibilityLabel: rest.accessibilityLabel }, rest, {
          'data-svg': displayName,
        }) as never,
        children,
      );

  const createSvgTextComponent =
    (displayName: string) =>
    ({ children, ...rest }: Record<string, unknown> & { children?: ReactNode }) =>
      ReactActual.createElement(
        RNText,
        Object.assign({}, rest, { 'data-svg': displayName }) as never,
        children,
      );

  const Svg = createSvgComponent('Svg');

  return {
    __esModule: true,
    default: Svg,
    Svg,
    G: createSvgComponent('G'),
    Rect: createSvgComponent('Rect'),
    Circle: createSvgComponent('Circle'),
    Ellipse: createSvgComponent('Ellipse'),
    Path: createSvgComponent('Path'),
    Line: createSvgComponent('Line'),
    Polyline: createSvgComponent('Polyline'),
    Polygon: createSvgComponent('Polygon'),
    Defs: createSvgComponent('Defs'),
    LinearGradient: createSvgComponent('LinearGradient'),
    Stop: createSvgComponent('Stop'),
    Text: createSvgTextComponent('Text'),
    TSpan: createSvgTextComponent('TSpan'),
  };
});

beforeEach(() => {
  mockSecureStoreMemory.clear();
  mockSqliteMemory.clear();
  mockFileSystemMemory.clear();
  mockScheduledNotifications.clear();
  mockNotificationIdCounter = 0;
  mockNetInfoState = {
    isConnected: true,
    isInternetReachable: true,
    type: 'wifi',
  };
  mockNetInfoListeners.clear();
});
