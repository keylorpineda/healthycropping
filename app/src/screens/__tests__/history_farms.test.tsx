import React from 'react';
import { Alert, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as SQLite from 'expo-sqlite';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { farmsRepository, initDatabase, plotsRepository, scansRepository } from '@/db';
import i18n from '@/i18n';
import { FarmsScreen, HistoryScreen, ScanDetailScreen } from '@/screens';
import { layoutSpacing, lightColors, ThemeProvider } from '@/theme';

interface MockSQLiteModule {
  __mockDb: SQLite.SQLiteDatabase & { reset: () => void };
}

const mockSQLite = SQLite as unknown as MockSQLiteModule;

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

describe('History, ScanDetail, and Farms Screens', () => {
  beforeEach(async () => {
    mockSQLite.__mockDb.reset();
    initDatabase(mockSQLite.__mockDb);
    await i18n.changeLanguage('es');
  });

  describe('HistoryScreen', () => {
    it('renders empty state when no scans exist', () => {
      const onScanNew = jest.fn();
      renderWithTheme(<HistoryScreen onScanNew={onScanNew} />);

      expect(screen.getByTestId('history-title')).toHaveTextContent('Historial');
      expect(screen.getByTestId('history-empty-state')).toBeTruthy();
      expect(screen.getByTestId('history-count-badge')).toHaveTextContent('0 registros');

      const scanBtn = screen.getByText('Escanear cultivo');
      fireEvent.press(scanBtn);
      expect(onScanNew).toHaveBeenCalledWith('coffee');
    });

    it('renders list of scans, filters by crop and severity, and supports delete with undo', async () => {
      // Seed a coffee scan and a cacao scan
      const scanCoffee = scansRepository.create({
        crop: 'coffee',
        predicted_class: 'leaf_rust',
        severity: 'actNow',
        confidence: 0.92,
        threshold: 0.79,
        is_low_confidence: false,
        model_version: 'v0.1.0-coffee-mobilenetv3large-float16',
        local_photo_uri: 'file:///mock/coffee_rust.jpg',
      });

      const scanCacao = scansRepository.create({
        crop: 'cacao',
        predicted_class: 'monilia',
        severity: 'watch',
        confidence: 0.85,
        threshold: 0.75,
        is_low_confidence: false,
        model_version: 'v0.1.0-cacao',
        local_photo_uri: 'file:///mock/cacao_monilia.jpg',
      });

      const onOpenScanDetail = jest.fn();
      renderWithTheme(<HistoryScreen onOpenScanDetail={onOpenScanDetail} />);

      expect(screen.getByTestId('history-count-badge')).toHaveTextContent('2 registros');
      expect(screen.getByTestId(`scan-item-${scanCoffee.id}`)).toBeTruthy();
      expect(screen.getByTestId(`scan-item-${scanCacao.id}`)).toBeTruthy();

      // Tap on coffee item -> opens scan detail
      fireEvent.press(screen.getByTestId(`scan-item-${scanCoffee.id}`));
      expect(onOpenScanDetail).toHaveBeenCalledWith(scanCoffee.id);

      // Filter by Cacao
      const cacaoFilter = screen.getByTestId('filter-crop-cacao');
      fireEvent.press(cacaoFilter);

      expect(screen.getByTestId(`scan-item-${scanCacao.id}`)).toBeTruthy();
      expect(screen.queryByTestId(`scan-item-${scanCoffee.id}`)).toBeNull();

      // Reset to All crops
      fireEvent.press(screen.getByTestId('filter-crop-all'));
      expect(screen.getByTestId(`scan-item-${scanCoffee.id}`)).toBeTruthy();

      // Delete coffee scan
      const deleteBtn = screen.getByTestId(`delete-scan-btn-${scanCoffee.id}`);
      fireEvent.press(deleteBtn);

      // Undo Toast should appear
      expect(screen.getByTestId('history-undo-toast')).toBeTruthy();
      expect(scansRepository.getAll().length).toBe(1);

      // Tap Undo in Toast
      const undoBtn = screen.getByText('Deshacer');
      fireEvent.press(undoBtn);

      // Scan should be restored
      expect(scansRepository.getAll().length).toBe(2);
      expect(screen.getByTestId(`scan-item-${scanCoffee.id}`)).toBeTruthy();
    });

    it('renders hairline rows with thumbnail, StatusDot, urgency label, tabular %, chevron, and chip toggle states', () => {
      const scanWithPhoto = scansRepository.create({
        crop: 'coffee',
        predicted_class: 'leaf_rust',
        severity: 'actNow',
        confidence: 0.94,
        threshold: 0.79,
        is_low_confidence: false,
        model_version: 'v0.1.0-coffee',
        local_photo_uri: 'file:///mock/coffee_rust.jpg',
      });
      const scanWithoutPhoto = scansRepository.create({
        crop: 'cacao',
        predicted_class: 'monilia',
        severity: 'watch',
        confidence: 0.81,
        threshold: 0.75,
        is_low_confidence: false,
        model_version: 'v0.1.0-cacao',
        local_photo_uri: '',
      });

      renderWithTheme(<HistoryScreen />);

      // Row with real photo: thumbnail, dot, urgency label, tabular colored %, chevron
      expect(screen.getByTestId(`history-scan-thumb-${scanWithPhoto.id}`)).toBeTruthy();
      expect(
        screen.getByTestId(`history-scan-dot-${scanWithPhoto.id}`, { includeHiddenElements: true }),
      ).toBeTruthy();
      expect(screen.getByTestId(`history-scan-status-${scanWithPhoto.id}`)).toHaveTextContent(
        'Actuar ahora',
      );
      const pct = screen.getByTestId(`history-scan-pct-${scanWithPhoto.id}`);
      expect(pct).toHaveTextContent('94%');
      const pctStyle = StyleSheet.flatten(pct.props.style);
      expect(pctStyle.color).toBe(lightColors.status.act.main);
      expect(pctStyle.fontVariant).toEqual(['tabular-nums']);
      expect(
        screen.getByTestId(`history-scan-chevron-${scanWithPhoto.id}`, {
          includeHiddenElements: true,
        }),
      ).toBeTruthy();

      // Row without photo falls back to tonal placeholder
      expect(
        screen.getByTestId(`history-scan-placeholder-${scanWithoutPhoto.id}`, {
          includeHiddenElements: true,
        }),
      ).toBeTruthy();

      // Filter chips toggle clear active vs inactive states
      const pillStyle = (id: string) =>
        StyleSheet.flatten(screen.getByTestId(`${id}-pill`).props.style);
      const allChip = screen.getByTestId('filter-crop-all');
      const coffeeChip = screen.getByTestId('filter-crop-coffee');
      expect(allChip.props.accessibilityState.selected).toBe(true);
      expect(coffeeChip.props.accessibilityState.selected).toBe(false);
      expect(pillStyle('filter-crop-all').backgroundColor).toBe(lightColors.textPrimary);
      expect(pillStyle('filter-crop-coffee').backgroundColor).toBe(lightColors.tonal);

      fireEvent.press(coffeeChip);
      expect(coffeeChip.props.accessibilityState.selected).toBe(true);
      expect(allChip.props.accessibilityState.selected).toBe(false);
      expect(pillStyle('filter-crop-coffee').backgroundColor).toBe(lightColors.textPrimary);
      expect(pillStyle('filter-crop-all').backgroundColor).toBe(lightColors.tonal);
    });
  });

  describe('ScanDetailScreen', () => {
    it('renders scan details, assigns farm and plot, and allows deletion', () => {
      const farm = farmsRepository.create({
        name: 'Finca Aquiares',
        region: 'Turrialba',
      });
      const plot = plotsRepository.create({
        farm_id: farm.id,
        name: 'Lote Esperanza',
        crop: 'coffee',
      });

      const scan = scansRepository.create({
        crop: 'coffee',
        predicted_class: 'leaf_rust',
        severity: 'actNow',
        confidence: 0.94,
        threshold: 0.79,
        is_low_confidence: false,
        model_version: 'v0.1.0-coffee-mobilenetv3large-float16',
        local_photo_uri: 'file:///mock/coffee_rust.jpg',
        explanation_json: JSON.stringify({
          probabilities: { leaf_rust: 0.94, healthy: 0.06 },
          inferenceTimeMs: 142,
        }),
      });

      const onBack = jest.fn();
      renderWithTheme(<ScanDetailScreen scanId={scan.id} onBack={onBack} />);

      expect(screen.getByTestId('scan-detail-inference-time')).toHaveTextContent(
        'Tiempo del modelo en el teléfono: 142 ms',
      );

      expect(screen.getByTestId('scan-detail-title')).toHaveTextContent('Detalle del diagnóstico');
      expect(screen.getByTestId('scan-detail-crop-label')).toHaveTextContent('Café');
      expect(screen.queryByText(/Sin conexión/i)).toBeNull();
      expect(screen.queryByText(/· Local/i)).toBeNull();
      expect(screen.getByTestId('scan-detail-disease-name')).toHaveTextContent('Roya del café');
      expect(screen.getByTestId('scan-detail-scientific-name')).toHaveTextContent(
        'Hemileia vastatrix',
      );
      expect(screen.getByTestId('scan-detail-location-text')).toHaveTextContent(
        'Sin finca asignada',
      );

      // Open assign sheet
      const assignBtn = screen.getByTestId('scan-detail-assign-btn');
      fireEvent.press(assignBtn);

      expect(screen.getByTestId('assign-location-sheet')).toBeTruthy();

      // Select farm and plot
      fireEvent.press(screen.getByTestId(`select-farm-${farm.id}`));
      fireEvent.press(screen.getByTestId(`select-plot-${plot.id}`));

      // Confirm assignment
      const confirmBtn = screen.getByTestId('confirm-location-btn');
      fireEvent.press(confirmBtn);

      // Location card should now display assigned farm and plot
      expect(screen.getByTestId('scan-detail-location-text')).toHaveTextContent(
        'Finca Aquiares • Lote Esperanza',
      );

      // Delete scan
      const deleteBtn = screen.getByTestId('scan-detail-delete-btn');
      fireEvent.press(deleteBtn);

      expect(scansRepository.getById(scan.id)?.deleted_at).not.toBeNull();
      expect(onBack).toHaveBeenCalled();
    });
  });

  describe('FarmsScreen', () => {
    it('explains a missing field, uses Spanish placeholders and a singular plot count (#213)', () => {
      renderWithTheme(<FarmsScreen onBack={jest.fn()} />);
      fireEvent.press(screen.getByTestId('header-add-farm-btn'));

      expect(screen.getByTestId('new-farm-name-input').props.placeholder).toBe(
        'Ej. Finca El Cafetal',
      );
      expect(screen.queryByTestId('new-farm-required-error')).toBeNull();

      fireEvent.changeText(screen.getByTestId('new-farm-name-input'), 'Finca Sola');
      fireEvent.press(screen.getByTestId('submit-new-farm-btn'));
      expect(screen.getByTestId('new-farm-required-error')).toBeTruthy();
      expect(farmsRepository.getAll().length).toBe(0);

      fireEvent.changeText(screen.getByTestId('new-farm-region-input'), 'Turrialba');
      fireEvent.press(screen.getByTestId('submit-new-farm-btn'));
      const farm = farmsRepository.getAll()[0];
      expect(farm).toBeDefined();
      if (!farm) return;

      fireEvent.press(screen.getByTestId(`add-plot-btn-${farm.id}`));
      fireEvent.press(screen.getByTestId('submit-new-plot-btn'));
      expect(screen.getByTestId('new-plot-required-error')).toBeTruthy();
      fireEvent.changeText(screen.getByTestId('new-plot-name-input'), 'Lote Uno');
      fireEvent.press(screen.getByTestId('submit-new-plot-btn'));

      expect(screen.getByText('1 lote')).toBeTruthy();
      expect(screen.queryByText('1 lotes')).toBeNull();
    });

    it('creates farm, adds plots, and manages them', () => {
      const onBack = jest.fn();
      renderWithTheme(<FarmsScreen onBack={onBack} />);

      expect(screen.getByTestId('farms-title')).toHaveTextContent('Fincas');
      expect(screen.getByTestId('farms-empty-state')).toBeTruthy();

      // Tap Add Farm
      const addFarmHeaderBtn = screen.getByTestId('header-add-farm-btn');
      fireEvent.press(addFarmHeaderBtn);

      // Fill in farm details
      fireEvent.changeText(screen.getByTestId('new-farm-name-input'), 'Hacienda Sonora');
      fireEvent.changeText(screen.getByTestId('new-farm-region-input'), 'Alajuela, Poás');
      fireEvent.changeText(screen.getByTestId('new-farm-altitude-input'), '1,300 m');

      // Submit farm
      fireEvent.press(screen.getByTestId('submit-new-farm-btn'));

      const farms = farmsRepository.getAll();
      expect(farms.length).toBe(1);
      const firstFarm = farms[0];
      expect(firstFarm).toBeDefined();
      if (!firstFarm) return;
      expect(firstFarm.altitude_m).toBe(1300);
      const farmId = firstFarm.id;

      expect(screen.getByTestId(`farm-name-${farmId}`)).toHaveTextContent('Hacienda Sonora');

      // Add a plot to this farm
      const addPlotBtn = screen.getByTestId(`add-plot-btn-${farmId}`);
      fireEvent.press(addPlotBtn);

      fireEvent.changeText(screen.getByTestId('new-plot-name-input'), 'Lote Geisha');
      fireEvent.press(screen.getByTestId('plot-crop-coffee'));
      fireEvent.changeText(screen.getByTestId('new-plot-area-input'), '4,2');

      fireEvent.press(screen.getByTestId('submit-new-plot-btn'));

      const plots = plotsRepository.getByFarm(farmId);
      expect(plots.length).toBe(1);
      const firstPlot = plots[0];
      expect(firstPlot).toBeDefined();
      if (!firstPlot) return;
      expect(screen.getByTestId(`plot-name-${firstPlot.id}`)).toHaveTextContent('Lote Geisha');
      expect(screen.getByTestId(`plot-area-${firstPlot.id}`)).toHaveTextContent('4.2 ha');

      // Delete the plot
      const deletePlotBtn = screen.getByTestId(`delete-plot-${firstPlot.id}`);
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
      fireEvent.press(deletePlotBtn);
      expect(alertSpy).toHaveBeenCalledWith(
        'Eliminar lote',
        'Confirmar Lote Geisha?',
        expect.any(Array),
      );
      expect(plotsRepository.getByFarm(farmId).length).toBe(1);

      const confirm = alertSpy.mock.calls[0]?.[2]?.find((b) => b.style === 'destructive');
      act(() => confirm?.onPress?.());
      expect(plotsRepository.getByFarm(farmId).length).toBe(0);
      alertSpy.mockRestore();
    });

    it('saves an optional plot location and rejects half a location', () => {
      const farm = farmsRepository.create({ name: 'Finca Aquiares', region: 'Turrialba' });
      renderWithTheme(<FarmsScreen />);

      fireEvent.press(screen.getByTestId(`add-plot-btn-${farm.id}`));
      fireEvent.changeText(screen.getByTestId('new-plot-name-input'), 'Lote Alto');
      fireEvent.changeText(screen.getByTestId('new-plot-latitude-input'), '9.6611');
      fireEvent.press(screen.getByTestId('submit-new-plot-btn'));

      expect(plotsRepository.getByFarm(farm.id)).toHaveLength(0);
      expect(screen.getByTestId('new-plot-location-hint')).toHaveTextContent(
        'Ingrese latitud y longitud, o deje ambas vacías.',
      );

      fireEvent.changeText(screen.getByTestId('new-plot-longitude-input'), '-84,0225');
      fireEvent.press(screen.getByTestId('submit-new-plot-btn'));

      const [plot] = plotsRepository.getByFarm(farm.id);
      expect(plot?.latitude).toBe(9.6611);
      expect(plot?.longitude).toBe(-84.0225);
    });

    it('renders New Farm floating action button above the tab bar with list bottom clearance', () => {
      farmsRepository.create({ name: 'Finca Aquiares', region: 'Turrialba' });
      const bottomInset = 24;

      render(
        <SafeAreaInsetsContext.Provider value={{ top: 0, right: 0, bottom: bottomInset, left: 0 }}>
          <ThemeProvider>
            <FarmsScreen />
          </ThemeProvider>
        </SafeAreaInsetsContext.Provider>,
      );

      const fab = screen.getByTestId('header-add-farm-btn');
      expect(fab.props.accessibilityRole).toBe('button');
      expect(fab.props.accessibilityLabel).toBe('Nueva finca');

      const fabStyle = StyleSheet.flatten(fab.props.style);
      expect(fabStyle.position).toBe('absolute');
      expect(fabStyle.minHeight).toBeGreaterThanOrEqual(48);
      expect(fabStyle.minWidth).toBeGreaterThanOrEqual(48);
      expect(fabStyle.bottom).toBe(layoutSpacing.bottomBarHeight + bottomInset + 16);

      const list = screen.getByTestId('farms-list');
      const contentStyle = StyleSheet.flatten(list.props.contentContainerStyle);
      expect(contentStyle.paddingBottom).toBeGreaterThanOrEqual(88);
    });
  });
});
