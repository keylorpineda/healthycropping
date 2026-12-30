import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import {
  DATASET_ATTRIBUTIONS,
  FONT_ATTRIBUTIONS,
  ICON_ATTRIBUTIONS,
  MODEL_ATTRIBUTIONS,
  PACKAGE_LICENSES,
  PHOTO_ATTRIBUTIONS,
  SIL_OFL_1_1_TEXT,
} from '@/constants/attributions';
import { resetFeatureOverridesForTests, setFeatureOverridesForTests } from '@/constants/features';
import { PHOTO_CREDITS } from '@/constants/photoCredits';
import i18n from '@/i18n';
import { LicensesScreen } from '@/screens';
import { ThemeProvider } from '@/theme';

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

describe('LicensesScreen and attributions', () => {
  let fetchSpy: jest.SpyInstance;

  beforeEach(async () => {
    resetFeatureOverridesForTests();
    await i18n.changeLanguage('es');
    if (typeof globalThis.fetch !== 'function') {
      globalThis.fetch = jest.fn() as unknown as typeof fetch;
    }
    fetchSpy = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    resetFeatureOverridesForTests();
  });

  it('bundles valid generated licenses JSON without local paths or timestamps', () => {
    const raw = JSON.stringify(PACKAGE_LICENSES);
    expect(PACKAGE_LICENSES.packages.length).toBeGreaterThan(0);
    expect(raw).not.toMatch(/[A-Z]:\\\\|\/Users\/|\/home\//i);
    // Some license texts mention node_modules, so only the package metadata is checked for it.
    expect(JSON.stringify(PACKAGE_LICENSES.packages)).not.toContain('node_modules');
    expect(raw).not.toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);

    for (const pkg of PACKAGE_LICENSES.packages) {
      expect(PACKAGE_LICENSES.licenseTexts[pkg.licenseTextId]).toBeTruthy();
    }

    expect(MODEL_ATTRIBUTIONS).toHaveLength(1);
    expect(MODEL_ATTRIBUTIONS[0]).toMatchObject({
      name: 'TinyCLIP ViT-8M/16 (Text-3M, YFCC15M)',
      copyright: 'Copyright (c) Microsoft Corporation',
      license: 'MIT',
      url: 'https://github.com/microsoft/Cream/tree/main/TinyCLIP',
    });
    expect(MODEL_ATTRIBUTIONS[0]?.modifications).toMatch(
      /converted to TensorFlow Lite with fixed text descriptions/i,
    );
    expect(MODEL_ATTRIBUTIONS[0]?.licenseText).toContain(
      'Permission is hereby granted, free of charge',
    );

    expect(DATASET_ATTRIBUTIONS).toHaveLength(6);
    expect(PHOTO_ATTRIBUTIONS).toHaveLength(PHOTO_CREDITS.length);
    expect(FONT_ATTRIBUTIONS).toHaveLength(3);
    expect(ICON_ATTRIBUTIONS.length).toBeGreaterThanOrEqual(2);
  });

  it('gives every package a full license text, never a bare identifier', () => {
    for (const pkg of PACKAGE_LICENSES.packages) {
      expect((PACKAGE_LICENSES.licenseTexts[pkg.licenseTextId] ?? '').length).toBeGreaterThan(200);
    }
  });

  it('shows all sections offline, omits disabled services, and opens full license text on tap', () => {
    const onBack = jest.fn();
    renderWithTheme(<LicensesScreen onBack={onBack} />);

    expect(screen.getByTestId('licenses-title')).toHaveTextContent('Licencias y atribuciones');
    expect(screen.getByTestId('license-section-models')).toHaveTextContent('Modelos');
    expect(screen.getByTestId('license-item-model-tinyclip-vit-8m-16')).toHaveTextContent(
      /TinyCLIP ViT-8M\/16 \(Text-3M, YFCC15M\)/,
    );
    expect(screen.getByTestId('license-section-datasets')).toHaveTextContent('Conjuntos de datos');
    expect(screen.getByTestId('license-section-note-datasets')).toHaveTextContent(
      /redimensionaron/i,
    );
    expect(screen.getByTestId('license-section-photos')).toHaveTextContent('Fotografías');
    expect(screen.getByTestId('license-section-fonts')).toHaveTextContent('Tipografías');
    expect(screen.getByTestId('license-section-icons')).toHaveTextContent('Iconos');
    expect(screen.getByTestId('license-section-packages')).toHaveTextContent(
      'Bibliotecas de código abierto',
    );

    // Disabled services must not appear when their switches are OFF
    expect(screen.queryByTestId('license-section-services')).toBeNull();
    expect(screen.queryByText(/OpenStreetMap/i)).toBeNull();
    expect(screen.queryByText(/Copernicus/i)).toBeNull();
    expect(screen.queryByText(/Open-Meteo/i)).toBeNull();

    // All 6 training datasets and all photo credits moved from Settings are present
    for (const dataset of DATASET_ATTRIBUTIONS) {
      expect(screen.getByTestId(`license-item-${dataset.id}`)).toBeTruthy();
    }
    for (const photo of PHOTO_CREDITS) {
      expect(screen.getByTestId(`license-item-photo-${photo.id}`)).toBeTruthy();
    }

    // Tapping the TinyCLIP model opens its full MIT license text, copyright, URL, and note
    fireEvent.press(screen.getByTestId('license-item-model-tinyclip-vit-8m-16'));
    expect(screen.getByTestId('license-detail-license')).toHaveTextContent('MIT');
    expect(screen.getByTestId('license-detail-text')).toHaveTextContent(
      /Copyright \(c\) Microsoft Corporation/,
    );
    expect(screen.getByTestId('license-detail-text')).toHaveTextContent(
      /Permission is hereby granted, free of charge/,
    );
    fireEvent.press(screen.getByTestId('license-detail-sheet-close'));

    // Tapping a font opens full OFL 1.1 text
    fireEvent.press(screen.getByTestId('license-item-font-figtree'));
    expect(screen.getByTestId('license-detail-text')).toHaveTextContent(
      /SIL OPEN FONT LICENSE Version 1\.1/,
    );
    expect(screen.getByTestId('license-detail-text').props.children).toContain(SIL_OFL_1_1_TEXT);
    fireEvent.press(screen.getByTestId('license-detail-sheet-close'));

    // Tapping an open-source package opens its full bundled license text
    const firstPkg = PACKAGE_LICENSES.packages[0];
    expect(firstPkg).toBeDefined();
    if (!firstPkg) return;
    fireEvent.press(screen.getByTestId(`license-item-pkg-${firstPkg.name}@${firstPkg.version}`));
    expect(screen.getByTestId('license-detail-text').props.children).toBe(
      PACKAGE_LICENSES.licenseTexts[firstPkg.licenseTextId],
    );
    fireEvent.press(screen.getByTestId('license-detail-sheet-close'));

    fireEvent.press(screen.getByTestId('licenses-back-btn'));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('includes OSM, Copernicus, and Open-Meteo only when their switches are enabled', async () => {
    await i18n.changeLanguage('en');
    setFeatureOverridesForTests({ onlineMapTiles: true, ndvi: true, weather: true });

    renderWithTheme(<LicensesScreen />);

    expect(screen.getByTestId('licenses-title')).toHaveTextContent('Licenses and attributions');
    expect(screen.getByTestId('license-section-services')).toHaveTextContent('Data services');
    expect(screen.getByTestId('license-item-service-osm')).toHaveTextContent(/OpenStreetMap.*ODbL/);
    expect(screen.getByTestId('license-item-service-copernicus')).toHaveTextContent(
      /Copernicus Sentinel-2/,
    );
    expect(screen.getByTestId('license-item-service-open-meteo')).toHaveTextContent(
      /Open-Meteo.*CC BY 4\.0/,
    );
  });
});
