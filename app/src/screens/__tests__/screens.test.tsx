import React from 'react';
import { Alert, StyleSheet, type AlertButton } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as SQLite from 'expo-sqlite';

import { resetFeatureOverridesForTests, setFeatureOverridesForTests } from '@/constants/features';
import { initDatabase, scansRepository } from '@/db';
import i18n from '@/i18n';
import * as registry from '@/ml/registry';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';
import { useSyncStore } from '@/stores/sync';
import { lightColors, ThemeProvider } from '@/theme';
import { HomeScreen, OnboardingScreen, SettingsScreen } from '../index';

interface MockSQLiteModule {
  __mockDb: SQLite.SQLiteDatabase & { reset: () => void };
}

const mockSQLite = SQLite as unknown as MockSQLiteModule;

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

describe('Screen Suite: Onboarding, Home & Settings', () => {
  beforeEach(async () => {
    resetFeatureOverridesForTests();
    mockSQLite.__mockDb.reset();
    initDatabase(mockSQLite.__mockDb);
    usePreferencesStore.getState().resetPreferences();
    await i18n.changeLanguage('es');
  });

  afterEach(() => {
    resetFeatureOverridesForTests();
  });

  describe('OnboardingScreen', () => {
    it('renders slide 1 and navigates through 3 slides to disclaimer acceptance', () => {
      const onCompleteMock = jest.fn();
      renderWithTheme(
        <OnboardingScreen
          onComplete={onCompleteMock}
          onOpenTerms={jest.fn()}
          onOpenPrivacy={jest.fn()}
        />,
      );

      // Slide 1
      expect(screen.getByTestId('slide-1-title')).toHaveTextContent('Diagnóstico fuera de línea');
      expect(screen.getByTestId('onboarding-dots')).toBeTruthy();

      // Tap Next -> Slide 2
      const nextBtn = screen.getByTestId('onboarding-next-btn');
      fireEvent.press(nextBtn);
      expect(screen.getByTestId('slide-2-title')).toHaveTextContent(
        'Una orientación, no una certeza',
      );

      // Tap Next -> Slide 3 (Disclaimer)
      fireEvent.press(nextBtn);
      expect(screen.getByTestId('slide-3-title')).toHaveTextContent(
        'Herramienta de apoyo al productor',
      );
      expect(screen.getByTestId('onboarding-disclaimer-box')).toHaveTextContent(
        /no reemplaza el criterio/i,
      );

      // Start button is disabled until disclaimer is accepted
      const startBtn = screen.getByTestId('onboarding-start-btn');
      expect(startBtn.props.accessibilityState.disabled).toBe(true);

      // Check disclaimer checkbox
      const checkbox = screen.getByTestId('onboarding-disclaimer-checkbox');
      fireEvent.press(checkbox);

      // Now start button should be enabled
      expect(startBtn.props.accessibilityState.disabled).toBe(false);
      fireEvent.press(startBtn);

      expect(usePreferencesStore.getState().hasCompletedOnboarding).toBe(true);
      expect(onCompleteMock).toHaveBeenCalledTimes(1);
    });

    it('skip button jumps directly to final disclaimer slide', () => {
      renderWithTheme(<OnboardingScreen onOpenTerms={jest.fn()} onOpenPrivacy={jest.fn()} />);

      const skipBtn = screen.getByTestId('onboarding-skip-btn');
      fireEvent.press(skipBtn);

      expect(screen.getByTestId('slide-3-title')).toBeTruthy();
      expect(screen.getByTestId('onboarding-disclaimer-box')).toBeTruthy();
    });

    it('renders correctly in English when language is en', async () => {
      await i18n.changeLanguage('en');
      renderWithTheme(<OnboardingScreen onOpenTerms={jest.fn()} onOpenPrivacy={jest.fn()} />);

      expect(screen.getByTestId('slide-1-title')).toHaveTextContent('Offline Crop Diagnosis');
    });
  });

  describe('HomeScreen', () => {
    it('renders brand-only header, photographic crop selector, thumb-zone CTA, tab bar, and empty state', () => {
      const onSelectTabMock = jest.fn();
      const onScanMock = jest.fn();

      renderWithTheme(<HomeScreen onSelectTab={onSelectTabMock} onScan={onScanMock} />);

      // Brand-only header with no offline badges or tagline
      expect(screen.getByTestId('home-title')).toHaveTextContent('HealthyCropping');
      expect(screen.getByTestId('home-brand-badge')).toBeTruthy();
      expect(screen.queryByTestId('home-tagline')).toBeNull();
      expect(screen.queryByTestId('home-settings-btn')).toBeNull();
      expect(screen.queryByTestId('home-offline-badge')).toBeNull();
      expect(screen.queryByTestId('home-sync-pill')).toBeNull();
      expect(screen.queryByText(/En el teléfono/i)).toBeNull();
      expect(screen.queryByText(/Fuera de línea/i)).toBeNull();

      // Bottom tab bar replaces Home shortcut buttons
      expect(screen.getByTestId('bottom-tab-bar')).toBeTruthy();
      expect(screen.getByTestId('bottom-tab-bar-item-home').props.accessibilityState).toEqual({
        selected: true,
      });
      fireEvent.press(screen.getByTestId('bottom-tab-bar-item-settings'));
      expect(onSelectTabMock).toHaveBeenCalledWith('settings');

      // Crop selector tiles: Coffee is selected by default with check ring and plant-part sub-label
      const coffeeChip = screen.getByTestId('crop-chip-coffee');
      const cacaoChip = screen.getByTestId('crop-chip-cacao');
      const bananaChip = screen.getByTestId('crop-chip-banana');
      expect(coffeeChip.props.accessibilityRole).toBe('radio');
      expect(coffeeChip.props.accessibilityState).toEqual({
        selected: true,
        checked: true,
        disabled: false,
      });
      expect(cacaoChip.props.accessibilityState).toEqual({
        selected: false,
        checked: false,
        disabled: false,
      });
      expect(screen.getByTestId('crop-chip-coffee-check')).toBeTruthy();
      expect(screen.queryByTestId('crop-chip-cacao-check')).toBeNull();
      expect(screen.getByTestId('crop-chip-cacao-dim')).toBeTruthy();
      expect(coffeeChip).toHaveTextContent(/Café\s*Hoja/);
      expect(cacaoChip).toHaveTextContent(/Cacao\s*Mazorca/);
      expect(bananaChip).toHaveTextContent(/Banano\s*Hoja/);

      // Primary CTA reflects selected crop in Spanish
      const scanBtn = screen.getByTestId('home-scan-cta-btn');
      expect(scanBtn).toHaveTextContent(/Escanear hoja de café/);
      expect(scanBtn.props.accessibilityLabel).toBe('Escanear hoja de café');

      // Select Cacao -> CTA updates & triggers scan for cacao
      fireEvent.press(cacaoChip);
      expect(cacaoChip.props.accessibilityState.selected).toBe(true);
      expect(screen.getByTestId('crop-chip-cacao-check')).toBeTruthy();
      expect(scanBtn).toHaveTextContent(/Escanear mazorca de cacao/);
      expect(scanBtn.props.accessibilityLabel).toBe('Escanear mazorca de cacao');
      fireEvent.press(scanBtn);
      expect(onScanMock).toHaveBeenCalledWith('cacao');

      // Select Banana -> CTA updates & triggers scan for banana
      expect(bananaChip.props.accessibilityState.disabled).toBe(false);
      fireEvent.press(bananaChip);
      expect(bananaChip.props.accessibilityState.selected).toBe(true);
      expect(scanBtn).toHaveTextContent(/Escanear hoja de banano/);
      expect(scanBtn.props.accessibilityLabel).toBe('Escanear hoja de banano');
      fireEvent.press(scanBtn);
      expect(onScanMock).toHaveBeenLastCalledWith('banana');

      // Empty State
      expect(screen.getByTestId('home-empty-state')).toBeTruthy();

      // Agronomic Disclaimer present
      expect(screen.getByTestId('home-disclaimer-box')).toHaveTextContent(
        /no reemplaza el criterio/i,
      );
    });

    it('renders recent scan rows with 60x60 thumbnails, urgency dot, and tabular percentages', () => {
      const scan = scansRepository.create({
        crop: 'coffee',
        predicted_class: 'leaf_rust',
        severity: 'actNow',
        confidence: 0.94,
        threshold: 0.79,
        is_low_confidence: false,
        model_version: 'v0.1.0-coffee',
        local_photo_uri: 'file:///mock/rust_leaf.jpg',
      });
      const onOpenScanDetail = jest.fn();
      const onOpenHistory = jest.fn();

      renderWithTheme(
        <HomeScreen onOpenScanDetail={onOpenScanDetail} onOpenHistory={onOpenHistory} />,
      );

      expect(screen.getByTestId('home-recent-scans-title')).toHaveTextContent('Recientes');
      const row = screen.getByTestId(`home-scan-card-${scan.id}`);
      expect(row).toHaveTextContent(/Roya del café/);
      expect(row).toHaveTextContent(/Actuar ahora/);
      expect(screen.getByTestId(`home-scan-thumb-${scan.id}`)).toBeTruthy();
      expect(
        screen.getByTestId(`home-scan-dot-${scan.id}`, { includeHiddenElements: true }),
      ).toBeTruthy();

      const pct = screen.getByTestId(`home-scan-pct-${scan.id}`);
      expect(pct).toHaveTextContent('94%');
      const pctStyle = StyleSheet.flatten(pct.props.style);
      expect(pctStyle.color).toBe(lightColors.status.act.main);
      expect(pctStyle.fontVariant).toEqual(['tabular-nums']);

      fireEvent.press(row);
      expect(onOpenScanDetail).toHaveBeenCalledWith(scan.id);

      fireEvent.press(screen.getByTestId('home-view-history-btn'));
      expect(onOpenHistory).toHaveBeenCalledTimes(1);
    });

    it('reads the recent scans again when refreshKey changes (#178)', () => {
      const { rerender } = renderWithTheme(<HomeScreen refreshKey={1} />);
      expect(screen.getByTestId('home-empty-state')).toBeTruthy();
      fireEvent.press(screen.getByTestId('crop-chip-cacao'));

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
      rerender(
        <ThemeProvider>
          <HomeScreen refreshKey={2} />
        </ThemeProvider>,
      );

      expect(screen.queryByTestId('home-empty-state')).toBeNull();
      expect(screen.getByTestId(`home-scan-card-${scan.id}`)).toBeTruthy();
      // Refreshing does not remount Home, so the chosen crop survives the scan round trip.
      expect(screen.getByTestId('crop-chip-cacao').props.accessibilityState.selected).toBe(true);
    });

    it('disables crops without a bundled model and labels them as coming soon', () => {
      const spy = jest
        .spyOn(registry, 'isCropAvailable')
        .mockImplementation((crop) => crop !== 'banana');
      try {
        renderWithTheme(<HomeScreen />);
        const bananaChip = screen.getByTestId('crop-chip-banana');
        expect(bananaChip.props.accessibilityState.disabled).toBe(true);
        expect(bananaChip).toHaveTextContent(/Banano\s*Próximamente/);
        expect(bananaChip.props.accessibilityLabel).toBe('Banano, Próximamente');
        fireEvent.press(bananaChip);
        expect(bananaChip.props.accessibilityState.selected).toBe(false);
      } finally {
        spy.mockRestore();
      }
    });

    it('displays English copy and dynamic CTA labels when language is switched', async () => {
      await i18n.changeLanguage('en');
      renderWithTheme(<HomeScreen />);

      expect(screen.getByTestId('home-crop-selector-title')).toHaveTextContent(
        'Which crop are you checking?',
      );
      expect(screen.queryByTestId('home-offline-badge')).toBeNull();
      expect(screen.getByTestId('home-scan-cta-btn')).toHaveTextContent(/Scan coffee leaf/);

      fireEvent.press(screen.getByTestId('crop-chip-cacao'));
      expect(screen.getByTestId('home-scan-cta-btn')).toHaveTextContent(/Scan cacao pod/);

      fireEvent.press(screen.getByTestId('crop-chip-banana'));
      expect(screen.getByTestId('home-scan-cta-btn')).toHaveTextContent(/Scan banana leaf/);

      expect(screen.getByTestId('home-disclaimer-box')).toHaveTextContent(
        /does not replace the judgment/i,
      );
    });
  });

  describe('SettingsScreen', () => {
    it('allows changing theme and language preferences and links to licenses', async () => {
      const onBackMock = jest.fn();
      const onOpenLicenses = jest.fn();
      renderWithTheme(<SettingsScreen onBack={onBackMock} onOpenLicenses={onOpenLicenses} />);

      // Back button
      const backBtn = screen.getByTestId('settings-back-btn');
      fireEvent.press(backBtn);
      expect(onBackMock).toHaveBeenCalledTimes(1);

      // Switch theme to dark
      const darkChip = screen.getByTestId('theme-chip-dark');
      fireEvent.press(darkChip);
      expect(usePreferencesStore.getState().theme).toBe('dark');

      // Switch language to en
      const enChip = screen.getByTestId('lang-chip-en');
      fireEvent.press(enChip);
      expect(usePreferencesStore.getState().language).toBe('en');
      expect(i18n.language).toBe('en');

      // Model, Storage, and Licenses link displayed in English without filler
      expect(screen.getByTestId('settings-storage-title')).toHaveTextContent('Storage');
      expect(screen.getByTestId('settings-storage-description')).toHaveTextContent(/26 MB/);
      expect(screen.queryByText(/Local Storage/i)).toBeNull();
      expect(screen.getByTestId('settings-model-details')).toHaveTextContent(
        /MobileNetV3-Large Float16 \(Coffee v0\.1\.0, Cacao v0\.1\.1, Banana v0\.1\.0\)/,
      );
      expect(screen.queryByTestId('settings-photo-credits')).toBeNull();
      expect(screen.queryByTestId('settings-dataset-details')).toBeNull();

      const licensesBtn = screen.getByTestId('settings-licenses-btn');
      expect(licensesBtn).toHaveTextContent('Licenses and attributions');
      fireEvent.press(licensesBtn);
      expect(onOpenLicenses).toHaveBeenCalledTimes(1);

      // Disclaimer present
      expect(screen.getByTestId('settings-disclaimer-box')).toHaveTextContent(
        /does not replace the judgment/i,
      );
    });

    it('offers sign-in while signed out without local-mode filler', () => {
      setFeatureOverridesForTests({ accounts: true });
      useAuthStore.setState({ status: 'signedOut', user: null });
      const onSignIn = jest.fn();
      const onOpenLicenses = jest.fn();
      renderWithTheme(
        <SettingsScreen
          onSignIn={onSignIn}
          onManageAccount={jest.fn()}
          onOpenLicenses={onOpenLicenses}
        />,
      );

      expect(screen.getByTestId('settings-account-status')).toHaveTextContent(
        'Sin sesión iniciada. Inicia sesión para sincronizar tus fincas y diagnósticos.',
      );
      expect(screen.getByTestId('settings-storage-title')).toHaveTextContent('Almacenamiento');
      expect(screen.queryByText(/Almacenamiento local/i)).toBeNull();
      expect(screen.queryByText(/Local Storage/i)).toBeNull();
      expect(screen.queryByText(/Modo local activo/i)).toBeNull();
      expect(screen.getByTestId('settings-licenses-btn')).toHaveTextContent(
        'Licencias y atribuciones',
      );
      expect(screen.queryByTestId('settings-manage-account-btn')).toBeNull();
      fireEvent.press(screen.getByTestId('settings-sign-in-btn'));
      expect(onSignIn).toHaveBeenCalledTimes(1);
    });

    describe('signed-in account section', () => {
      const pressAlertButton = (style: AlertButton['style']) =>
        jest.spyOn(Alert, 'alert').mockImplementationOnce((_t, _m, buttons) => {
          (buttons as AlertButton[]).find((b) => b.style === style)?.onPress?.();
        });

      beforeEach(() => {
        setFeatureOverridesForTests({ accounts: true });
        useAuthStore.setState({
          status: 'signedIn',
          user: { uid: 'u1', email: 'ana@finca.cr', providers: ['password'] },
        });
        useSyncStore.setState({
          phase: 'synced',
          pendingCount: 2,
          lastSyncedAt: '2026-11-07T15:30:00.000Z',
          refreshPending: jest.fn(),
        });
      });

      it('shows the last sync time and pending changes', () => {
        renderWithTheme(<SettingsScreen />);
        expect(screen.getByTestId('settings-last-synced')).toHaveTextContent(
          /Última sincronización: .*2026/,
        );
        expect(screen.getByTestId('settings-pending-count')).toHaveTextContent(
          '2 cambios pendientes',
        );
      });

      it('says when nothing was synced yet', () => {
        useSyncStore.setState({ lastSyncedAt: null, pendingCount: 0 });
        renderWithTheme(<SettingsScreen />);
        expect(screen.getByTestId('settings-last-synced')).toHaveTextContent(
          'Aún no se ha sincronizado',
        );
        expect(screen.getByTestId('settings-pending-count')).toHaveTextContent(
          'Todo está sincronizado',
        );
      });

      it('runs a manual sync', () => {
        const requestSync = jest.fn(() => Promise.resolve());
        useSyncStore.setState({ requestSync });
        renderWithTheme(<SettingsScreen />);

        fireEvent.press(screen.getByTestId('settings-sync-now-btn'));
        expect(requestSync).toHaveBeenCalledTimes(1);
      });

      it('signs out only after confirmation', async () => {
        const signOut = jest.fn(() => Promise.resolve());
        useAuthStore.setState({ signOut });
        renderWithTheme(<SettingsScreen />);

        pressAlertButton('cancel');
        fireEvent.press(screen.getByTestId('settings-sign-out-btn'));
        expect(signOut).not.toHaveBeenCalled();

        pressAlertButton('destructive');
        fireEvent.press(screen.getByTestId('settings-sign-out-btn'));
        await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
      });
    });

    it('shows the signed-in email and links to account management', () => {
      setFeatureOverridesForTests({ accounts: true });
      useAuthStore.setState({
        status: 'signedIn',
        user: { uid: 'u1', email: 'ana@finca.cr', providers: ['password'] },
      });
      const onManageAccount = jest.fn();
      renderWithTheme(<SettingsScreen onSignIn={jest.fn()} onManageAccount={onManageAccount} />);

      expect(screen.getByTestId('settings-account-status')).toHaveTextContent(
        'Sesión iniciada como ana@finca.cr',
      );
      expect(screen.queryByTestId('settings-sign-in-btn')).toBeNull();
      fireEvent.press(screen.getByTestId('settings-manage-account-btn'));
      expect(onManageAccount).toHaveBeenCalledTimes(1);
    });
  });
});
