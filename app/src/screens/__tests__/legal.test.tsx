import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { Linking, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as SQLite from 'expo-sqlite';

import { LEGAL_DOCUMENTS, SOURCE_CODE_URL, type LegalDocumentKey } from '@/constants/legal';
import { initDatabase } from '@/db';
import i18n from '@/i18n';
import { LegalScreen, OnboardingScreen, SettingsScreen } from '@/screens';
import { usePreferencesStore } from '@/stores/preferences';
import { ThemeProvider } from '@/theme';

import OnboardingRoute from '../../app/onboarding';

const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: jest.fn(),
  }),
}));

interface MockSQLiteModule {
  __mockDb: SQLite.SQLiteDatabase & { reset: () => void };
}

const mockSQLite = SQLite as unknown as MockSQLiteModule;

const APP_DIR = path.resolve(__dirname, '..', '..', '..');
const REPO_ROOT = path.resolve(APP_DIR, '..');
const LEGAL_DIR = path.join(REPO_ROOT, 'docs', 'legal');
const GENERATOR_SCRIPT = path.join(APP_DIR, 'scripts', 'generate-legal.mjs');

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

describe('Legal documents, LegalScreen, Settings links, and Onboarding links (#236)', () => {
  let fetchSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockSQLite.__mockDb.reset();
    initDatabase(mockSQLite.__mockDb);
    usePreferencesStore.getState().resetPreferences();
    await i18n.changeLanguage('es');

    if (typeof globalThis.fetch !== 'function') {
      globalThis.fetch = jest.fn() as unknown as typeof fetch;
    }
    fetchSpy = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('has all four legal documents with identical section counts and block structure in es and en', () => {
    const docs: readonly LegalDocumentKey[] = ['privacy', 'terms'];
    for (const doc of docs) {
      const esDoc = LEGAL_DOCUMENTS[doc].es;
      const enDoc = LEGAL_DOCUMENTS[doc].en;

      expect(esDoc.title.length).toBeGreaterThan(0);
      expect(enDoc.title.length).toBeGreaterThan(0);
      expect(esDoc.blocks.length).toBeGreaterThan(0);
      expect(esDoc.blocks.length).toBe(enDoc.blocks.length);

      const esTypes = esDoc.blocks.map((block) => block.type);
      const enTypes = enDoc.blocks.map((block) => block.type);
      expect(esTypes).toEqual(enTypes);

      const esHeadings = esDoc.blocks.filter((block) => block.type === 'heading');
      const enHeadings = enDoc.blocks.filter((block) => block.type === 'heading');
      expect(esHeadings.length).toBeGreaterThan(0);
      expect(esHeadings.length).toBe(enHeadings.length);
    }
  });

  it('keeps generated legal.json up to date with docs/legal/*.md', () => {
    const result = spawnSync(process.execPath, [GENERATOR_SCRIPT, '--check'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/Legal JSON is up to date/);
  });

  it('contains no promises of switched-off online features, emojis, or long dashes in legal texts', () => {
    const forbiddenFeaturePatterns: readonly { label: string; regex: RegExp }[] = [
      { label: 'sync/sincroniz', regex: /\bsync\b|sincroniz/i },
      { label: 'Gemini', regex: /gemini/i },
      { label: 'Open-Meteo', regex: /open-meteo/i },
      { label: 'weather/clima', regex: /\bweather\b|\bclima\b/i },
      { label: 'NDVI', regex: /\bndvi\b/i },
      { label: 'Sentinel', regex: /sentinel/i },
      { label: 'Earth Engine', regex: /earth engine/i },
      { label: 'OpenStreetMap', regex: /openstreetmap/i },
      { label: 'Cloudinary', regex: /cloudinary/i },
      { label: 'Firebase', regex: /firebase/i },
      { label: 'explanations/explicaciones', regex: /explicaciones con ia|ai explanations/i },
      { label: 'long dash', regex: /[\u2014\u2013]/ },
      { label: 'emoji', regex: /\p{Extended_Pictographic}/u },
    ];

    const files = [
      'privacy-policy.es.md',
      'privacy-policy.en.md',
      'terms-of-use.es.md',
      'terms-of-use.en.md',
    ];

    for (const file of files) {
      const content = fs.readFileSync(path.join(LEGAL_DIR, file), 'utf8');
      const violations = forbiddenFeaturePatterns
        .filter(({ regex }) => regex.test(content))
        .map(({ label }) => label);
      expect({ file, violations }).toEqual({ file, violations: [] });
    }
  });

  it('renders LegalScreen offline in es and en with header roles and selectable text', async () => {
    const onBack = jest.fn();
    const { rerender } = renderWithTheme(<LegalScreen document="privacy" onBack={onBack} />);

    expect(screen.getByTestId('legal-title')).toHaveTextContent('Política de privacidad');
    expect(screen.getByTestId('legal-heading-0').props.accessibilityRole).toBe('header');
    expect(screen.getByTestId('legal-block-1').props.selectable).toBe(true);

    fireEvent.press(screen.getByTestId('legal-back-btn'));
    expect(onBack).toHaveBeenCalledTimes(1);

    await act(async () => {
      await i18n.changeLanguage('en');
    });
    rerender(
      <ThemeProvider>
        <LegalScreen document="privacy" onBack={onBack} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('legal-title')).toHaveTextContent('Privacy Policy');

    rerender(
      <ThemeProvider>
        <LegalScreen document="terms" onBack={onBack} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('legal-title')).toHaveTextContent('Terms of Use');

    await act(async () => {
      await i18n.changeLanguage('es');
    });
    rerender(
      <ThemeProvider>
        <LegalScreen document="terms" onBack={onBack} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('legal-title')).toHaveTextContent('Términos de uso');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('shows Settings About buttons in order and falls back to visible URL if source link fails', async () => {
    const onOpenPrivacy = jest.fn();
    const onOpenTerms = jest.fn();
    const onOpenLicenses = jest.fn();
    const openUrlSpy = jest.spyOn(Linking, 'openURL').mockResolvedValueOnce(undefined);

    const rendered = renderWithTheme(
      <SettingsScreen
        onOpenPrivacy={onOpenPrivacy}
        onOpenTerms={onOpenTerms}
        onOpenLicenses={onOpenLicenses}
      />,
    );

    const json = JSON.stringify(rendered.toJSON());
    const privacyIdx = json.indexOf('"settings-privacy-btn"');
    const termsIdx = json.indexOf('"settings-terms-btn"');
    const licensesIdx = json.indexOf('"settings-licenses-btn"');
    const sourceIdx = json.indexOf('"settings-source-btn"');

    expect(privacyIdx).toBeGreaterThan(-1);
    expect(termsIdx).toBeGreaterThan(privacyIdx);
    expect(licensesIdx).toBeGreaterThan(termsIdx);
    expect(sourceIdx).toBeGreaterThan(licensesIdx);

    fireEvent.press(screen.getByTestId('settings-privacy-btn'));
    expect(onOpenPrivacy).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByTestId('settings-terms-btn'));
    expect(onOpenTerms).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByTestId('settings-licenses-btn'));
    expect(onOpenLicenses).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByTestId('settings-source-btn'));
    await waitFor(() => expect(openUrlSpy).toHaveBeenCalledWith(SOURCE_CODE_URL));
    expect(screen.queryByTestId('settings-source-url-fallback')).toBeNull();

    // When Linking.openURL fails, display the URL as selectable text.
    openUrlSpy.mockRejectedValueOnce(new Error('No browser available'));
    fireEvent.press(screen.getByTestId('settings-source-btn'));
    await waitFor(() => {
      const fallback = screen.getByTestId('settings-source-url-fallback');
      expect(fallback).toHaveTextContent(SOURCE_CODE_URL, { exact: false });
      expect(fallback.props.selectable).toBe(true);
    });

    openUrlSpy.mockRestore();
  });

  it('shows updated onboarding checkbox copy and >=48dp Terms and Privacy links using router.push', async () => {
    const onOpenTerms = jest.fn();
    const onOpenPrivacy = jest.fn();

    const { unmount } = renderWithTheme(
      <OnboardingScreen onOpenTerms={onOpenTerms} onOpenPrivacy={onOpenPrivacy} />,
    );

    fireEvent.press(screen.getByTestId('onboarding-skip-btn'));
    expect(screen.getByTestId('onboarding-disclaimer-checkbox')).toHaveTextContent(
      'Entiendo el aviso agronómico y acepto los términos de uso',
    );

    const termsLink = screen.getByTestId('onboarding-terms-link');
    const privacyLink = screen.getByTestId('onboarding-privacy-link');
    expect(StyleSheet.flatten(termsLink.props.style).minHeight).toBeGreaterThanOrEqual(48);
    expect(StyleSheet.flatten(privacyLink.props.style).minHeight).toBeGreaterThanOrEqual(48);

    fireEvent.press(termsLink);
    fireEvent.press(privacyLink);
    expect(onOpenTerms).toHaveBeenCalledTimes(1);
    expect(onOpenPrivacy).toHaveBeenCalledTimes(1);

    await act(async () => {
      await i18n.changeLanguage('en');
    });
    expect(screen.getByTestId('onboarding-disclaimer-checkbox')).toHaveTextContent(
      'I understand the agronomic notice and accept the terms of use',
    );
    unmount();

    // Verify OnboardingRoute pushes legal screens (never replaces) so slide 3 and checkbox survive.
    renderWithTheme(<OnboardingRoute />);
    fireEvent.press(screen.getByTestId('onboarding-skip-btn'));
    fireEvent.press(screen.getByTestId('onboarding-disclaimer-checkbox'));
    fireEvent.press(screen.getByTestId('onboarding-terms-link'));
    fireEvent.press(screen.getByTestId('onboarding-privacy-link'));

    expect(mockPush).toHaveBeenCalledWith('/terms');
    expect(mockPush).toHaveBeenCalledWith('/privacy');
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByTestId('slide-3-title')).toBeTruthy();
    expect(
      screen.getByTestId('onboarding-disclaimer-checkbox').props.accessibilityState.checked,
    ).toBe(true);
  });
});
