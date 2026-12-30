import React from 'react';
import { OfflineManager } from '@maplibre/maplibre-react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as SQLite from 'expo-sqlite';

import {
  configureTileCache,
  createOfflineMapStyle,
  resetTileCacheForTests,
} from '@/components/map';
import { resetFeatureOverridesForTests } from '@/constants/features';
import {
  type BoundaryPoint,
  farmsRepository,
  initDatabase,
  plotsRepository,
  scansRepository,
} from '@/db';
import i18n from '@/i18n';
import { FarmsScreen, HomeScreen, PlotDetailScreen, PlotMapScreen } from '@/screens';
import { apiClient } from '@/services/api';
import { loadPlotNdvi, ndviQueryClient } from '@/services/ndvi';
import { loadWeatherAlerts, loadWeatherRisk, weatherRiskQueryClient } from '@/services/weatherRisk';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';
import { darkColors, lightColors, ThemeProvider } from '@/theme';

interface MockSQLiteModule {
  __mockDb: SQLite.SQLiteDatabase & { reset: () => void };
}

const mockSQLite = SQLite as unknown as MockSQLiteModule;

const SQUARE: BoundaryPoint[] = [
  { latitude: 9.66, longitude: -84.023 },
  { latitude: 9.66, longitude: -84.022 },
  { latitude: 9.661, longitude: -84.022 },
  { latitude: 9.661, longitude: -84.023 },
];

function tapFeature(point: BoundaryPoint): GeoJSON.Feature<GeoJSON.Point> {
  return {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Point',
      coordinates: [point.longitude, point.latitude],
    },
  };
}

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

describe('commercial switches (all OFF by default)', () => {
  let fetchSpy: jest.SpyInstance;
  let apiRequestSpy: jest.SpyInstance;

  beforeEach(async () => {
    resetFeatureOverridesForTests();
    resetTileCacheForTests();
    delete process.env.EXPO_PUBLIC_FEATURE_WEATHER;
    delete process.env.EXPO_PUBLIC_FEATURE_NDVI;
    delete process.env.EXPO_PUBLIC_FEATURE_MAP_TILES;

    mockSQLite.__mockDb.reset();
    initDatabase(mockSQLite.__mockDb);
    usePreferencesStore.getState().resetPreferences();
    useAuthStore.setState({
      status: 'signedIn',
      user: { uid: 'u1', email: 'ana@finca.cr', providers: ['password'] },
    });
    weatherRiskQueryClient.clear();
    ndviQueryClient.clear();
    await i18n.changeLanguage('es');

    (OfflineManager.setMaximumAmbientCacheSize as jest.Mock).mockClear();
    if (typeof globalThis.fetch !== 'function') {
      globalThis.fetch = jest.fn() as unknown as typeof fetch;
    }
    fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({}),
    } as Response);
    apiRequestSpy = jest.spyOn(apiClient, 'request');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    apiRequestSpy.mockRestore();
    weatherRiskQueryClient.clear();
    ndviQueryClient.clear();
    resetFeatureOverridesForTests();
    resetTileCacheForTests();
  });

  it('produces a local map style without any "http" URLs in light and dark themes', () => {
    const lightStyle = createOfflineMapStyle(lightColors.surfaceSubtle);
    const darkStyle = createOfflineMapStyle(darkColors.surfaceSubtle);

    expect(JSON.stringify(lightStyle)).not.toContain('http');
    expect(JSON.stringify(darkStyle)).not.toContain('http');
    expect(lightStyle.sources).toEqual({});
    expect(darkStyle.sources).toEqual({});
    expect(lightStyle.layers[0].paint['background-color']).toBe(lightColors.surfaceSubtle);
    expect(darkStyle.layers[0].paint['background-color']).toBe(darkColors.surfaceSubtle);
    expect(lightStyle.layers[0].paint['background-color']).not.toBe(
      darkStyle.layers[0].paint['background-color'],
    );
  });

  it('renders Home, PlotDetail, and PlotMap without weather/NDVI UI or any network/tile calls', async () => {
    const farm = farmsRepository.create({ name: 'Finca Aquiares', region: 'Turrialba' });
    const plot = plotsRepository.create({
      farm_id: farm.id,
      name: 'Lote Norte',
      crop: 'coffee',
      latitude: 9.66,
      longitude: -84.023,
      boundary: SQUARE,
    });
    scansRepository.create({
      farm_id: farm.id,
      plot_id: plot.id,
      crop: 'coffee',
      predicted_class: 'leaf_rust',
      severity: 'actNow',
      confidence: 0.91,
      threshold: 0.79,
      is_low_confidence: false,
      model_version: '0.1.0',
      local_photo_uri: 'file:///mock/rust.jpg',
      latitude: 9.6605,
      longitude: -84.0225,
    });

    // 1. HomeScreen
    const home = renderWithTheme(<HomeScreen onOpenPlot={jest.fn()} />);
    expect(screen.queryByTestId('weather-alert-banner')).toBeNull();
    expect(screen.queryByText(/Open-Meteo/i)).toBeNull();
    expect(screen.queryByText(/riesgo climático/i)).toBeNull();
    expect(screen.queryByText(/NDVI/i)).toBeNull();
    home.unmount();

    // 2. PlotDetailScreen
    const detail = renderWithTheme(<PlotDetailScreen plotId={plot.id} onOpenMap={jest.fn()} />);
    expect(screen.queryByTestId('weather-risk-card')).toBeNull();
    expect(screen.queryByTestId('ndvi-card')).toBeNull();
    expect(screen.queryByText(/Riesgo de enfermedades por el clima/i)).toBeNull();
    expect(screen.queryByText(/Vigor satelital/i)).toBeNull();
    expect(screen.queryByText(/Open-Meteo/i)).toBeNull();
    expect(screen.queryByText(/Copernicus/i)).toBeNull();
    expect(screen.queryByText(/OpenStreetMap/i)).toBeNull();
    expect(screen.queryByTestId('plot-detail-map-attribution')).toBeNull();

    // Map still renders boundary, hotspots, offline notice, and local style without http
    expect(screen.getByTestId('plot-detail-map')).toBeTruthy();
    expect(screen.getByTestId('plot-detail-hotspots')).toBeTruthy();
    expect(screen.getByTestId('plot-detail-map-offline-notice')).toHaveTextContent(
      'Mapa sin imagen de fondo: se muestran su parcela y sus diagnósticos',
    );
    const detailMapStyle = screen.getByTestId('plot-detail-map-view').props.mapStyle;
    expect(JSON.stringify(detailMapStyle)).not.toContain('http');
    expect(detailMapStyle.layers[0].paint['background-color']).toBe(lightColors.surfaceSubtle);
    detail.unmount();

    // 3. PlotMapScreen (also verify dark theme local background and drawing still work)
    usePreferencesStore.getState().setTheme('dark');
    const onDone = jest.fn();
    const mapScreen = renderWithTheme(<PlotMapScreen plotId={plot.id} onDone={onDone} />);
    expect(screen.queryByText(/OpenStreetMap/i)).toBeNull();
    expect(screen.queryByTestId('plot-map-attribution')).toBeNull();
    expect(screen.getByTestId('plot-map-offline-notice')).toHaveTextContent(
      'Mapa sin imagen de fondo: se muestran su parcela y sus diagnósticos',
    );
    const editorMapView = screen.getByTestId('plot-map-view');
    expect(JSON.stringify(editorMapView.props.mapStyle)).not.toContain('http');
    expect(editorMapView.props.mapStyle.layers[0].paint['background-color']).toBe(
      darkColors.surfaceSubtle,
    );

    fireEvent(editorMapView, 'press', tapFeature({ latitude: 9.662, longitude: -84.0225 }));
    expect(screen.getByTestId('plot-map-count')).toHaveTextContent('5 puntos');
    fireEvent.press(screen.getByTestId('plot-map-save-btn'));
    expect(onDone).toHaveBeenCalledTimes(1);
    mapScreen.unmount();

    // 4. FarmsScreen helper text does not promise weather risk when weather is OFF
    const farms = renderWithTheme(<FarmsScreen onOpenPlot={jest.fn()} />);
    fireEvent.press(screen.getByTestId(`add-plot-btn-${farm.id}`));
    expect(screen.getByTestId('new-plot-location-hint')).not.toHaveTextContent(/clima|weather/i);
    farms.unmount();

    // 5. Direct service calls still make ZERO network or tile cache calls
    await expect(loadWeatherRisk(plot)).rejects.toThrow('notConfigured');
    await expect(loadWeatherAlerts([plot])).resolves.toEqual([]);
    await expect(loadPlotNdvi(plot)).rejects.toThrow('notConfigured');
    await configureTileCache();

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(apiRequestSpy).not.toHaveBeenCalled();
    expect(OfflineManager.setMaximumAmbientCacheSize).not.toHaveBeenCalled();
  });
});
