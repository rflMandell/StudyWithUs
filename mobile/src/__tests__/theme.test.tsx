import fs from 'fs';
import path from 'path';
import React from 'react';
import { Appearance, Pressable, Text, View, type ColorSchemeName } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';

import {
  ThemeProvider,
  darkColors,
  getThemeTokens,
  lightColors,
  useTheme,
  type ThemeMode,
} from '@/theme';

function ThemeProbe() {
  const { theme, resolvedTheme, isDark, colors, setTheme, toggleTheme } = useTheme();

  return (
    <View>
      <Text testID="theme-mode">{theme}</Text>
      <Text testID="resolved-theme">{resolvedTheme}</Text>
      <Text testID="is-dark">{String(isDark)}</Text>
      <Text testID="bg-main">{colors.bgMain}</Text>
      <Text testID="primary">{colors.primary}</Text>
      <Pressable testID="btn-toggle" onPress={toggleTheme} />
      <Pressable testID="btn-light" onPress={() => setTheme('light')} />
      <Pressable testID="btn-dark" onPress={() => setTheme('dark')} />
      <Pressable testID="btn-system" onPress={() => setTheme('system')} />
    </View>
  );
}

function renderWithTheme(initialMode?: ThemeMode) {
  return render(
    <ThemeProvider initialMode={initialMode}>
      <ThemeProbe />
    </ThemeProvider>,
  );
}

describe('theme tokens and ThemeProvider', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('matches exact light and dark color tokens from frontend/src/index.css', () => {
    const cssPath = path.resolve(__dirname, '../../../frontend/src/index.css');
    const cssContent = fs.readFileSync(cssPath, 'utf8');
    const [rootBlock, darkBlock] = cssContent.split('[data-theme="dark"]');

    expect(rootBlock).toContain(`--bg-main: ${lightColors.bgMain};`);
    expect(rootBlock).toContain(`--bg-card: ${lightColors.bgCard};`);
    expect(rootBlock).toContain(`--bg-secondary: ${lightColors.bgSecondary};`);
    expect(rootBlock).toContain(`--bg-secondary-hover: ${lightColors.bgSecondaryHover};`);
    expect(rootBlock).toContain(`--border: ${lightColors.border};`);
    expect(rootBlock).toContain(`--border-strong: ${lightColors.borderStrong};`);
    expect(rootBlock).toContain(`--text-main: ${lightColors.textMain};`);
    expect(rootBlock).toContain(`--text-muted: ${lightColors.textMuted};`);
    expect(rootBlock).toContain(`--primary: ${lightColors.primary};`);
    expect(rootBlock).toContain(`--primary-hover: ${lightColors.primaryHover};`);
    expect(rootBlock).toContain(`--primary-solid: ${lightColors.primarySolid};`);
    expect(rootBlock).toContain(`--primary-solid-hover: ${lightColors.primarySolidHover};`);
    expect(rootBlock).toContain(`--primary-light: ${lightColors.primaryLight};`);
    expect(rootBlock).toContain(`--lilac: ${lightColors.lilac};`);
    expect(rootBlock).toContain(`--lavender: ${lightColors.lavender};`);
    expect(rootBlock).toContain(`--lavender-soft: ${lightColors.lavenderSoft};`);
    expect(rootBlock).toContain(`--danger: ${lightColors.danger};`);
    expect(rootBlock).toContain(`--danger-light: ${lightColors.dangerLight};`);
    expect(rootBlock).toContain(`--danger-text: ${lightColors.dangerText};`);
    expect(rootBlock).toContain(`--danger-border: ${lightColors.dangerBorder};`);
    expect(rootBlock).toContain(`--success: ${lightColors.success};`);
    expect(rootBlock).toContain(`--success-light: ${lightColors.successLight};`);
    expect(rootBlock).toContain(`--warning-light: ${lightColors.warningLight};`);
    expect(rootBlock).toContain(`--warning-text: ${lightColors.warningText};`);
    expect(rootBlock).toContain(`--warning-border: ${lightColors.warningBorder};`);

    expect(darkBlock).toContain(`--bg-main: ${darkColors.bgMain};`);
    expect(darkBlock).toContain(`--bg-card: ${darkColors.bgCard};`);
    expect(darkBlock).toContain(`--bg-secondary: ${darkColors.bgSecondary};`);
    expect(darkBlock).toContain(`--bg-secondary-hover: ${darkColors.bgSecondaryHover};`);
    expect(darkBlock).toContain(`--border: ${darkColors.border};`);
    expect(darkBlock).toContain(`--border-strong: ${darkColors.borderStrong};`);
    expect(darkBlock).toContain(`--text-main: ${darkColors.textMain};`);
    expect(darkBlock).toContain(`--text-muted: ${darkColors.textMuted};`);
    expect(darkBlock).toContain(`--primary: ${darkColors.primary};`);
    expect(darkBlock).toContain(`--primary-hover: ${darkColors.primaryHover};`);
    expect(darkBlock).toContain(`--primary-solid: ${darkColors.primarySolid};`);
    expect(darkBlock).toContain(`--primary-solid-hover: ${darkColors.primarySolidHover};`);
    expect(darkBlock).toContain(`--primary-light: ${darkColors.primaryLight};`);
    expect(darkBlock).toContain(`--lilac: ${darkColors.lilac};`);
    expect(darkBlock).toContain(`--lavender: ${darkColors.lavender};`);
    expect(darkBlock).toContain(`--lavender-soft: ${darkColors.lavenderSoft};`);
    expect(darkBlock).toContain(`--danger: ${darkColors.danger};`);
    expect(darkBlock).toContain(`--danger-light: ${darkColors.dangerLight};`);
    expect(darkBlock).toContain(`--danger-text: ${darkColors.dangerText};`);
    expect(darkBlock).toContain(`--danger-border: ${darkColors.dangerBorder};`);
    expect(darkBlock).toContain(`--success: ${darkColors.success};`);
    expect(darkBlock).toContain(`--success-light: ${darkColors.successLight};`);
    expect(darkBlock).toContain(`--warning-light: ${darkColors.warningLight};`);
    expect(darkBlock).toContain(`--warning-text: ${darkColors.warningText};`);
    expect(darkBlock).toContain(`--warning-border: ${darkColors.warningBorder};`);
  });

  it('returns matching token bundles from getThemeTokens', () => {
    expect(getThemeTokens('light').colors).toEqual(lightColors);
    expect(getThemeTokens('dark').colors).toEqual(darkColors);
  });

  it('respects initialMode and updates via setTheme and toggleTheme', () => {
    const { getByTestId } = renderWithTheme('light');

    expect(getByTestId('theme-mode').props.children).toBe('light');
    expect(getByTestId('resolved-theme').props.children).toBe('light');
    expect(getByTestId('is-dark').props.children).toBe('false');
    expect(getByTestId('bg-main').props.children).toBe(lightColors.bgMain);

    fireEvent.press(getByTestId('btn-toggle'));

    expect(getByTestId('theme-mode').props.children).toBe('dark');
    expect(getByTestId('resolved-theme').props.children).toBe('dark');
    expect(getByTestId('is-dark').props.children).toBe('true');
    expect(getByTestId('bg-main').props.children).toBe(darkColors.bgMain);
    expect(getByTestId('primary').props.children).toBe(darkColors.primary);

    fireEvent.press(getByTestId('btn-light'));

    expect(getByTestId('resolved-theme').props.children).toBe('light');
    expect(getByTestId('bg-main').props.children).toBe(lightColors.bgMain);

    fireEvent.press(getByTestId('btn-dark'));
    expect(getByTestId('resolved-theme').props.children).toBe('dark');
  });

  it('resolves system color scheme when theme mode is system', () => {
    jest.spyOn(Appearance, 'getColorScheme').mockReturnValue('dark' as ColorSchemeName);

    const { getByTestId } = renderWithTheme('system');

    expect(getByTestId('theme-mode').props.children).toBe('system');
    expect(getByTestId('resolved-theme').props.children).toBe('dark');
    expect(getByTestId('is-dark').props.children).toBe('true');
    expect(getByTestId('bg-main').props.children).toBe(darkColors.bgMain);

    fireEvent.press(getByTestId('btn-toggle'));
    expect(getByTestId('theme-mode').props.children).toBe('light');
    expect(getByTestId('resolved-theme').props.children).toBe('light');

    fireEvent.press(getByTestId('btn-system'));
    expect(getByTestId('theme-mode').props.children).toBe('system');
    expect(getByTestId('resolved-theme').props.children).toBe('dark');
  });

  it('throws when useTheme is called outside ThemeProvider', () => {
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<ThemeProbe />)).toThrow('useTheme must be used within a ThemeProvider');

    consoleErrorSpy.mockRestore();
  });
});
