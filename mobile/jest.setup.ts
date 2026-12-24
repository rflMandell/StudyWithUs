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
