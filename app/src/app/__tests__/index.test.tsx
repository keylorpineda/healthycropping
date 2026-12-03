import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import i18n from '@/i18n';
import { usePreferencesStore } from '@/stores/preferences';
import { ThemeProvider } from '@/theme';
import FarmsRoute from '../farms';
import HistoryRoute from '../history';
import IndexScreen from '../index';
import SettingsRoute from '../settings';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();

// Mock expo-router
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(effect, [effect]);
  },
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: mockBack,
  }),
}));

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

describe('IndexScreen (App Entrypoint / Router Dispatcher)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    usePreferencesStore.getState().resetPreferences();
    usePreferencesStore.setState({ hydrated: true });
    await i18n.changeLanguage('es');
  });

  it('renders OnboardingScreen by default for first-time users', () => {
    expect(usePreferencesStore.getState().hasCompletedOnboarding).toBe(false);
    renderWithTheme(<IndexScreen />);

    expect(screen.getByTestId('onboarding-screen')).toBeTruthy();
    expect(screen.getByTestId('slide-1-title')).toHaveTextContent('Diagnóstico fuera de línea');
  });

  it('renders HomeScreen once onboarding has been completed', () => {
    usePreferencesStore.getState().setHasCompletedOnboarding(true);
    renderWithTheme(<IndexScreen />);

    expect(screen.getByTestId('home-screen')).toBeTruthy();
    expect(screen.getByTestId('home-title')).toHaveTextContent('HealthyCropping');
    expect(screen.getByTestId('home-crop-selector-title')).toHaveTextContent(
      '¿Qué cultivo vas a revisar?',
    );
    expect(screen.getByTestId('home-scan-cta-btn')).toHaveTextContent(/Escanear hoja de café/);
    expect(screen.getByTestId('home-scan-cta-btn').props.accessibilityLabel).toBe(
      'Escanear hoja de café',
    );
    expect(screen.getByTestId('bottom-tab-bar')).toBeTruthy();
    expect(screen.getByTestId('home-disclaimer-box')).toHaveTextContent(
      /no reemplaza el criterio/i,
    );
  });

  it('updates rendered Home copy when language changes to English', async () => {
    usePreferencesStore.getState().setHasCompletedOnboarding(true);
    await i18n.changeLanguage('en');
    renderWithTheme(<IndexScreen />);

    expect(screen.getByTestId('home-title')).toHaveTextContent('HealthyCropping');
    expect(screen.getByTestId('home-crop-selector-title')).toHaveTextContent(
      'Which crop are you checking?',
    );
    expect(screen.getByTestId('home-scan-cta-btn')).toHaveTextContent(/Scan coffee leaf/);
    expect(screen.getByTestId('home-scan-cta-btn').props.accessibilityLabel).toBe(
      'Scan coffee leaf',
    );
    expect(screen.getByTestId('home-disclaimer-box')).toHaveTextContent(
      /does not replace the judgment/i,
    );
  });

  it('renders neither onboarding nor home before preferences are hydrated', () => {
    usePreferencesStore.setState({ hydrated: false, hasCompletedOnboarding: false });
    renderWithTheme(<IndexScreen />);

    expect(screen.queryByTestId('onboarding-screen')).toBeNull();
    expect(screen.queryByTestId('home-screen')).toBeNull();
  });

  it('navigates between main tabs via router.replace from all 4 root routes', () => {
    usePreferencesStore.getState().setHasCompletedOnboarding(true);

    const home = renderWithTheme(<IndexScreen />);
    fireEvent.press(screen.getByTestId('bottom-tab-bar-item-farms'));
    expect(mockReplace).toHaveBeenCalledWith('/farms');
    fireEvent.press(screen.getByTestId('bottom-tab-bar-item-history'));
    expect(mockReplace).toHaveBeenCalledWith('/history');
    fireEvent.press(screen.getByTestId('bottom-tab-bar-item-settings'));
    expect(mockReplace).toHaveBeenCalledWith('/settings');
    mockReplace.mockClear();
    fireEvent.press(screen.getByTestId('bottom-tab-bar-item-home'));
    expect(mockReplace).not.toHaveBeenCalled();
    home.unmount();

    const farms = renderWithTheme(<FarmsRoute />);
    fireEvent.press(screen.getByTestId('bottom-tab-bar-item-home'));
    expect(mockReplace).toHaveBeenCalledWith('/');
    farms.unmount();

    mockReplace.mockClear();
    const history = renderWithTheme(<HistoryRoute />);
    fireEvent.press(screen.getByTestId('bottom-tab-bar-item-settings'));
    expect(mockReplace).toHaveBeenCalledWith('/settings');
    history.unmount();

    mockReplace.mockClear();
    const settings = renderWithTheme(<SettingsRoute />);
    fireEvent.press(screen.getByTestId('bottom-tab-bar-item-history'));
    expect(mockReplace).toHaveBeenCalledWith('/history');
    settings.unmount();
  });
});
