import React from 'react';
import { Appearance, type ColorSchemeName } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider, type ThemeMode } from '@/theme';
import HomeScreen from '../../app/index';

function renderHome(initialMode: ThemeMode = 'light') {
  return render(
    <SafeAreaProvider>
      <ThemeProvider initialMode={initialMode}>
        <HomeScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('HomeScreen', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders brand title and formatted metrics from @studywithus/shared', () => {
    const { getByText } = renderHome('light');

    expect(getByText('StudyWithUs')).toBeTruthy();
    expect(getByText('Mobile Foundation')).toBeTruthy();
    expect(getByText('12 dias')).toBeTruthy();
    expect(getByText('1.450 pts')).toBeTruthy();
    expect(getByText('320 XP')).toBeTruthy();
    expect(getByText('1h 35min')).toBeTruthy();
  });

  it('toggles between Light, Dark, and System themes and updates UI badge', () => {
    jest.spyOn(Appearance, 'getColorScheme').mockReturnValue('dark' as ColorSchemeName);

    const { getByTestId, getByText } = renderHome('light');

    expect(getByText('Ativo: Claro')).toBeTruthy();

    fireEvent.press(getByTestId('theme-toggle-button'));
    expect(getByText('Ativo: Escuro')).toBeTruthy();

    fireEvent.press(getByTestId('theme-option-light'));
    expect(getByText('Ativo: Claro')).toBeTruthy();

    fireEvent.press(getByTestId('theme-option-dark'));
    expect(getByText('Ativo: Escuro')).toBeTruthy();

    fireEvent.press(getByTestId('theme-option-system'));
    expect(getByText('Ativo: Escuro')).toBeTruthy();
  });

  it('shows live email validation feedback using shared validateEmail', () => {
    const { getByPlaceholderText, getByText, queryByText } = renderHome('light');
    const input = getByPlaceholderText('voce@studywithus.com');

    fireEvent.changeText(input, 'email-invalido');
    expect(getByText('Informe um e-mail válido.')).toBeTruthy();

    fireEvent.changeText(input, 'estudante@studywithus.com');
    expect(queryByText('Informe um e-mail válido.')).toBeNull();
    expect(getByText('E-mail válido!')).toBeTruthy();
  });
});
