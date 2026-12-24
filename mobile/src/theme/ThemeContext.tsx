import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

import {
  getThemeTokens,
  type ColorTokens,
  type ResolvedTheme,
  type ShadowTokens,
  type ThemeMode,
  type radii,
  type spacing,
  type typography,
} from './tokens';

export interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: ResolvedTheme;
  isDark: boolean;
  colors: ColorTokens;
  radii: typeof radii;
  spacing: typeof spacing;
  typography: typeof typography;
  shadows: ShadowTokens;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ThemeProviderProps {
  children: React.ReactNode;
  initialMode?: ThemeMode;
}

export function ThemeProvider({ children, initialMode = 'system' }: ThemeProviderProps) {
  const systemScheme = useColorScheme();
  const [theme, setThemeState] = useState<ThemeMode>(initialMode);

  const resolvedTheme: ResolvedTheme =
    theme === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : theme;

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((current) => {
      const currentResolved: ResolvedTheme =
        current === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : current;
      return currentResolved === 'dark' ? 'light' : 'dark';
    });
  }, [systemScheme]);

  const value = useMemo<ThemeContextValue>(() => {
    const tokens = getThemeTokens(resolvedTheme);
    return {
      theme,
      resolvedTheme,
      isDark: resolvedTheme === 'dark',
      colors: tokens.colors,
      radii: tokens.radii,
      spacing: tokens.spacing,
      typography: tokens.typography,
      shadows: tokens.shadows,
      setTheme,
      toggleTheme,
    };
  }, [resolvedTheme, setTheme, theme, toggleTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
