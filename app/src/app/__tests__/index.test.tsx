import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as SQLite from 'expo-sqlite';

import { initDatabase, scansRepository } from '@/db';
import i18n from '@/i18n';
import { usePreferencesStore } from '@/stores/preferences';
import { ThemeProvider } from '@/theme';
import FarmsRoute from '../farms';
import HistoryRoute from '../history';
import IndexScreen from '../index';
import SettingsRoute from '../settings';

interface MockSQLiteModule {
  __mockDb: SQLite.SQLiteDatabase & { reset: () => void };
}

const mockSQLite = SQLite as unknown as MockSQLiteModule;
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();

// Mock expo-router
// The latest focus callback, so a test can simulate returning to the route.
let mockFocusEffect: (() => void) | undefined;

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => {
    mockFocusEffect = effect;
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

  it('opens the legal texts from the first-run onboarding (#236)', () => {
    renderWithTheme(<IndexScreen />);
    fireEvent.press(screen.getByTestId('onboarding-skip-btn'));
    fireEvent.press(screen.getByTestId('onboarding-terms-link'));
    fireEvent.press(screen.getByTestId('onboarding-privacy-link'));

    expect(mockPush.mock.calls).toEqual([['/terms'], ['/privacy']]);
  });

  it('shows a new scan on Home after the route regains focus (#178)', () => {
    mockSQLite.__mockDb.reset();
    initDatabase(mockSQLite.__mockDb);
    usePreferencesStore.getState().setHasCompletedOnboarding(true);
    renderWithTheme(<IndexScreen />);
    expect(screen.getByTestId('home-empty-state')).toBeTruthy();

    const scan = scansRepository.create({
      crop: 'coffee',
      predicted_class: 'leaf_rust',
      severity: 'watch',
      confidence: 0.88,
      threshold: 0.79,
      is_low_confidence: false,
      model_version: 'v0.1.0-coffee',
      local_photo_uri: 'file:///mock/rust_leaf.jpg',
    });
    act(() => mockFocusEffect?.());

    expect(screen.getByTestId(`home-scan-card-${scan.id}`)).toBeTruthy();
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
