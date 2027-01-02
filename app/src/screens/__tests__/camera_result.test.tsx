import React from 'react';
import { Linking, StyleSheet, type ViewStyle } from 'react-native';
import * as Reanimated from 'react-native-reanimated';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as SQLite from 'expo-sqlite';

import { AnalyzingOverlay, PhotoTipsSheet } from '@/components/camera';
import { resetFeatureOverridesForTests, setFeatureOverridesForTests } from '@/constants/features';
import { explanationsRepository, initDatabase } from '@/db';
import i18n from '@/i18n';
import { type InferencePrediction } from '@/ml/types';
import { CameraScreen, ResultScreen } from '@/screens';
import { lightColors, ThemeProvider, useReducedMotion } from '@/theme';

jest.mock('react-native-reanimated', () => {
  const actual =
    jest.requireActual<typeof import('react-native-reanimated')>('react-native-reanimated');
  return {
    __esModule: true,
    ...actual,
    default: actual.default,
    withRepeat: jest.fn(actual.withRepeat),
  };
});

jest.mock('@/theme', () => ({
  ...jest.requireActual('@/theme'),
  useReducedMotion: jest.fn(() => false),
}));

const mockedUseReducedMotion = useReducedMotion as jest.MockedFunction<typeof useReducedMotion>;

interface MockSQLiteModule {
  __mockDb: SQLite.SQLiteDatabase & { reset: () => void };
}

const mockSQLite = SQLite as unknown as MockSQLiteModule;

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

describe('Camera, Photo Tips, Analyzing & Result Screens', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    resetFeatureOverridesForTests();
    mockedUseReducedMotion.mockReturnValue(false);
    mockSQLite.__mockDb.reset();
    initDatabase(mockSQLite.__mockDb);
    await i18n.changeLanguage('es');
  });

  afterEach(() => {
    resetFeatureOverridesForTests();
  });

  describe('PhotoTipsSheet', () => {
    it('renders tips for coffee crop with Cerrar text button and closes on Entendido', () => {
      const onCloseMock = jest.fn();
      renderWithTheme(<PhotoTipsSheet visible={true} crop="coffee" onClose={onCloseMock} />);

      expect(screen.getByTestId('photo-tips-sheet-title')).toHaveTextContent('Consejos para Café');
      expect(screen.getByTestId('photo-tips-sheet-close')).toHaveTextContent('Cerrar');
      expect(screen.getByTestId('photo-tips-sheet-tip-1')).toHaveTextContent(
        /enfoque el envés de la hoja/i,
      );

      const confirmBtn = screen.getByTestId('photo-tips-sheet-confirm-btn');
      expect(confirmBtn).toHaveTextContent('Entendido');
      fireEvent.press(confirmBtn);
      expect(onCloseMock).toHaveBeenCalledTimes(1);
    });

    it('renders tips for cacao crop', () => {
      renderWithTheme(<PhotoTipsSheet visible={true} crop="cacao" onClose={jest.fn()} />);
      expect(screen.getByTestId('photo-tips-sheet-tip-1')).toHaveTextContent(
        /fotografíe la mazorca completa/i,
      );
    });

    it('renders tips for banana crop', () => {
      renderWithTheme(<PhotoTipsSheet visible={true} crop="banana" onClose={jest.fn()} />);
      expect(screen.getByTestId('photo-tips-sheet-tip-1')).toHaveTextContent(
        /capture las estrías y manchas/i,
      );
    });
  });

  describe('AnalyzingOverlay', () => {
    it('renders full-bleed photo, light wash, frosted pill with 3-piece mark, and Cancelar without percentages or offline badges', () => {
      const onCancel = jest.fn();
      renderWithTheme(
        <AnalyzingOverlay imageUri="file:///test/leaf.jpg" crop="coffee" onCancel={onCancel} />,
      );

      expect(screen.getByTestId('analyzing-overlay')).toBeTruthy();
      expect(screen.getByTestId('analyzing-overlay-image')).toBeTruthy();
      expect(screen.getByTestId('analyzing-overlay-light-wash')).toBeTruthy();
      expect(screen.getByTestId('analyzing-overlay-pill')).toBeTruthy();
      expect(
        screen.getByTestId('analyzing-overlay-mark-pillar', { includeHiddenElements: true }),
      ).toBeTruthy();
      expect(
        screen.getByTestId('analyzing-overlay-mark-seed', { includeHiddenElements: true }),
      ).toBeTruthy();
      expect(
        screen.getByTestId('analyzing-overlay-mark-leaf', { includeHiddenElements: true }),
      ).toBeTruthy();

      expect(screen.getByTestId('analyzing-overlay-title')).toHaveTextContent('Revisando su hoja…');
      expect(screen.queryByTestId('analyzing-overlay-scan-line')).toBeNull();
      expect(screen.queryByText(/%/)).toBeNull();
      expect(screen.queryByText(/En el teléfono/i)).toBeNull();
      expect(screen.queryByText(/Sin conexión/i)).toBeNull();
      expect(screen.queryByText(/Local/i)).toBeNull();

      const cancelBtn = screen.getByTestId('analyzing-overlay-cancel-btn');
      expect(cancelBtn).toHaveTextContent('Cancelar');
      fireEvent.press(cancelBtn);
      expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it('uses pod copy for cacao in es and en', async () => {
      const { rerender } = renderWithTheme(
        <AnalyzingOverlay imageUri="file:///test/pod.jpg" crop="cacao" />,
      );
      expect(screen.getByTestId('analyzing-overlay-title')).toHaveTextContent(
        'Revisando su mazorca…',
      );

      await act(async () => {
        await i18n.changeLanguage('en');
      });
      rerender(
        <ThemeProvider>
          <AnalyzingOverlay imageUri="file:///test/pod.jpg" crop="cacao" />
        </ThemeProvider>,
      );
      expect(screen.getByTestId('analyzing-overlay-title')).toHaveTextContent('Checking your pod…');
    });

    it('stays static and visible without loops under reduced motion', () => {
      mockedUseReducedMotion.mockReturnValue(true);
      (Reanimated.withRepeat as jest.Mock).mockClear();

      renderWithTheme(<AnalyzingOverlay imageUri="file:///test/leaf.jpg" crop="coffee" />);

      expect(Reanimated.withRepeat).not.toHaveBeenCalled();

      for (const piece of ['pillar', 'seed', 'leaf']) {
        const node = screen.getByTestId(`analyzing-overlay-mark-${piece}`, {
          includeHiddenElements: true,
        });
        const style = StyleSheet.flatten(node.props.style) as ViewStyle;
        expect(style.opacity).toBe(1);
        expect(style.transform).toEqual([{ scale: 1 }]);
      }
    });
  });

  describe('CameraScreen', () => {
    it('renders crop/part badge, viewfinder, framing hint, >= 48 dp tips trigger, torch toggle, and controls', () => {
      const onPhotoCaptured = jest.fn();
      const onClose = jest.fn();

      renderWithTheme(
        <CameraScreen crop="coffee" onPhotoCaptured={onPhotoCaptured} onClose={onClose} />,
      );

      expect(screen.getByTestId('camera-crop-badge')).toHaveTextContent('Café · Hoja');
      expect(screen.getByTestId('camera-framing-guide')).toBeTruthy();
      expect(screen.getByTestId('camera-framing-hint')).toHaveTextContent(
        'Centre una sola hoja a 15–20 cm',
      );
      expect(screen.getByTestId('camera-shutter-label')).toHaveTextContent('Tomar foto');

      // Tips trigger exists in lower thumb zone with >= 48 dp hit target
      const tipsBtn = screen.getByTestId('camera-tips-btn');
      expect(tipsBtn).toHaveTextContent('Ver consejos de foto');
      const tipsStyle = StyleSheet.flatten(tipsBtn.props.style) as ViewStyle;
      expect(tipsStyle.minHeight).toBeGreaterThanOrEqual(48);

      fireEvent.press(tipsBtn);
      expect(screen.getByTestId('camera-photo-tips-sheet-title')).toHaveTextContent(
        'Consejos para Café',
      );

      // Dismiss Tips Sheet
      const tipsConfirmBtn = screen.getByTestId('camera-photo-tips-sheet-confirm-btn');
      fireEvent.press(tipsConfirmBtn);

      // Toggle Torch
      const torchBtn = screen.getByTestId('camera-torch-btn');
      expect(torchBtn).toHaveTextContent('Luz: no');
      expect(screen.getByTestId('camera-view').props.enableTorch).toBe(false);
      fireEvent.press(torchBtn);
      expect(torchBtn).toHaveTextContent('Luz: sí');
      expect(screen.getByTestId('camera-view').props.enableTorch).toBe(true);

      // Close button
      const closeBtn = screen.getByTestId('camera-close-btn');
      fireEvent.press(closeBtn);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('renders cacao and banana crop badges and framing hints', () => {
      const { rerender } = renderWithTheme(
        <CameraScreen crop="cacao" onPhotoCaptured={jest.fn()} onClose={jest.fn()} />,
      );
      expect(screen.getByTestId('camera-crop-badge')).toHaveTextContent('Cacao · Mazorca');
      expect(screen.getByTestId('camera-framing-hint')).toHaveTextContent(
        'Encuadre la mazorca completa',
      );

      rerender(
        <ThemeProvider>
          <CameraScreen crop="banana" onPhotoCaptured={jest.fn()} onClose={jest.fn()} />
        </ThemeProvider>,
      );
      expect(screen.getByTestId('camera-crop-badge')).toHaveTextContent('Banano · Hoja');
      expect(screen.getByTestId('camera-framing-hint')).toHaveTextContent(
        'Encuadre las manchas de la hoja',
      );
    });

    it('captures photo when shutter button is pressed', async () => {
      const onPhotoCaptured = jest.fn();
      renderWithTheme(
        <CameraScreen crop="coffee" onPhotoCaptured={onPhotoCaptured} onClose={jest.fn()} />,
      );

      const shutterBtn = screen.getByTestId('camera-shutter-btn');
      await act(async () => {
        fireEvent.press(shutterBtn);
      });

      expect(onPhotoCaptured).toHaveBeenCalledWith('file:///mock/captured_photo.jpg');
    });

    it.each([
      ['throws', () => Promise.reject(new Error('camera busy'))],
      ['returns no photo', () => Promise.resolve(undefined)],
    ])('reports a failure and never analyzes a photo when the camera %s', async (_case, take) => {
      const camera = jest.requireMock<{ CameraView: unknown }>('expo-camera');
      const original = camera.CameraView;
      camera.CameraView = React.forwardRef(function FailingCamera(
        _props: object,
        ref: React.ForwardedRef<unknown>,
      ) {
        React.useImperativeHandle(ref, () => ({ takePictureAsync: take }));
        return null;
      });
      const onPhotoCaptured = jest.fn();
      const onCaptureFailed = jest.fn();
      try {
        renderWithTheme(
          <CameraScreen
            onPhotoCaptured={onPhotoCaptured}
            onCaptureFailed={onCaptureFailed}
            onClose={jest.fn()}
          />,
        );
        await act(async () => {
          fireEvent.press(screen.getByTestId('camera-shutter-btn'));
        });
      } finally {
        camera.CameraView = original;
      }
      expect(onCaptureFailed).toHaveBeenCalledTimes(1);
      expect(onPhotoCaptured).not.toHaveBeenCalled();
    });

    it('offers the phone settings and the gallery when camera access is blocked', async () => {
      const camera = jest.requireMock<{ useCameraPermissions: unknown }>('expo-camera');
      const original = camera.useCameraPermissions;
      const request = jest.fn();
      camera.useCameraPermissions = () => [{ granted: false, canAskAgain: false }, request];
      const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
      const onPhotoCaptured = jest.fn();
      try {
        renderWithTheme(<CameraScreen onPhotoCaptured={onPhotoCaptured} onClose={jest.fn()} />);
        const button = screen.getByTestId('camera-grant-permission-btn');
        expect(button).toHaveTextContent('Abrir ajustes');
        fireEvent.press(button);
        await act(async () => {
          fireEvent.press(screen.getByTestId('camera-permission-gallery-btn'));
        });
      } finally {
        camera.useCameraPermissions = original;
      }
      expect(openSettings).toHaveBeenCalledTimes(1);
      expect(request).not.toHaveBeenCalled();
      expect(onPhotoCaptured).toHaveBeenCalledTimes(1);
      openSettings.mockRestore();
    });

    it('picks photo from gallery when gallery button is pressed', async () => {
      const onPhotoCaptured = jest.fn();
      renderWithTheme(
        <CameraScreen crop="coffee" onPhotoCaptured={onPhotoCaptured} onClose={jest.fn()} />,
      );

      const galleryBtn = screen.getByTestId('camera-gallery-btn');
      expect(galleryBtn).toHaveTextContent('Galería');
      await act(async () => {
        fireEvent.press(galleryBtn);
      });

      expect(onPhotoCaptured).toHaveBeenCalledWith('file:///mock/gallery_photo.jpg');
    });
  });

  describe('ResultScreen', () => {
    const mockConfidentPrediction: InferencePrediction = {
      crop: 'coffee',
      predictedClass: 'leaf_rust',
      confidence: 0.94,
      threshold: 0.79,
      isLowConfidence: false,
      severity: 'actNow',
      probabilities: {
        healthy: 0.01,
        leaf_rust: 0.94,
        leaf_miner: 0.02,
        cercospora: 0.01,
        brown_leaf_spot: 0.01,
        red_spider_mite: 0.01,
      },
      rawProbabilities: [0.01, 0.94, 0.02, 0.01, 0.01, 0.01],
      inferenceTimeMs: 45,
    };

    const mockLowConfidencePrediction: InferencePrediction = {
      crop: 'coffee',
      predictedClass: 'leaf_rust',
      confidence: 0.62,
      threshold: 0.79,
      isLowConfidence: true,
      severity: 'watch',
      probabilities: {
        healthy: 0.15,
        leaf_rust: 0.62,
        leaf_miner: 0.1,
        cercospora: 0.05,
        brown_leaf_spot: 0.05,
        red_spider_mite: 0.03,
      },
      rawProbabilities: [0.15, 0.62, 0.1, 0.05, 0.05, 0.03],
      inferenceTimeMs: 48,
    };

    it('renders confident prediction without Local/Sin conexion pills, with collapsible possibilities, disclaimer, and footer callbacks', () => {
      const onRetake = jest.fn();
      const onDone = jest.fn();

      renderWithTheme(
        <ResultScreen
          imageUri="file:///mock/captured_photo.jpg"
          prediction={mockConfidentPrediction}
          onRetake={onRetake}
          onDone={onDone}
        />,
      );

      expect(screen.getByTestId('result-header-title')).toHaveTextContent('Diagnóstico');
      expect(screen.getByTestId('result-crop-label')).toHaveTextContent('Café');
      expect(screen.queryByText(/· Local/i)).toBeNull();
      expect(screen.queryByText(/Sin conexión/i)).toBeNull();
      expect(screen.queryByText(/100% Fuera de línea/i)).toBeNull();

      expect(screen.getByTestId('result-disease-name')).toHaveTextContent('Roya del café');
      expect(screen.getByTestId('result-scientific-name')).toHaveTextContent('Hemileia vastatrix');
      expect(screen.getByTestId('result-status-badge')).toHaveTextContent('Requiere atención');
      expect(screen.getByTestId('result-confidence-meter')).toBeTruthy();
      expect(screen.getByTestId('result-confidence-meter-label')).toHaveTextContent(
        'Seguridad alta',
      );
      const pctNode = screen.getByTestId('result-confidence-meter-percentage');
      expect(pctNode).toHaveTextContent('94%');
      expect(StyleSheet.flatten(pctNode.props.style)).toMatchObject({
        color: lightColors.status.act.main,
        fontVariant: ['tabular-nums'],
      });

      expect(screen.getByTestId('result-advice-text')).toHaveTextContent(
        /consulte inmediatamente las recomendaciones oficiales/i,
      );

      // Collapsible other possibilities hidden initially, expands on press
      expect(screen.queryByTestId('result-possibilities-list')).toBeNull();
      fireEvent.press(screen.getByTestId('result-possibilities-toggle'));
      const possibilities = screen.getByTestId('result-possibilities-list');
      expect(possibilities).toHaveTextContent(/Roya del café/);
      expect(possibilities).toHaveTextContent(/94%/);
      expect(possibilities).toHaveTextContent(/Minador de la hoja/);

      expect(screen.getByTestId('result-disclaimer-box')).toHaveTextContent(
        /no reemplaza el criterio de un agrónomo/i,
      );

      // Fixed footer callbacks
      const retakeBtn = screen.getByTestId('result-retake-btn');
      expect(retakeBtn).toHaveTextContent('Repetir');
      fireEvent.press(retakeBtn);
      expect(onRetake).toHaveBeenCalledTimes(1);

      const doneBtn = screen.getByTestId('result-done-btn');
      expect(doneBtn).toHaveTextContent('Finalizar');
      fireEvent.press(doneBtn);
      expect(onDone).toHaveBeenCalledTimes(1);
    });

    it('renders Gemini RAG explanation with interactive citations and disclaimer', async () => {
      setFeatureOverridesForTests({ accounts: true, explanations: true });
      explanationsRepository.save(
        {
          crop: 'coffee',
          disease_class: 'leaf_rust',
          severity: 'actNow',
          language: 'es',
        },
        JSON.stringify({
          crop: 'coffee',
          disease_class: 'leaf_rust',
          severity: 'actNow',
          language: 'es',
          covered: true,
          summary: 'La roya del café requiere monitoreo inmediato.',
          next_steps: ['Confirme polvo naranja en el envés de hojas maduras.'],
          citations: [
            {
              source_title: 'Guía técnica de caficultura',
              publisher: 'ICAFE',
              year: 2020,
              section: 'Roya',
              first_page: 40,
              last_page: 42,
              url: 'https://example.org/icafe.pdf',
            },
          ],
          declined_reason: null,
        }),
      );

      renderWithTheme(
        <ResultScreen
          imageUri="file:///mock/captured_photo.jpg"
          prediction={mockConfidentPrediction}
          onRetake={jest.fn()}
          onDone={jest.fn()}
        />,
      );

      expect(await screen.findByTestId('result-explanation-summary')).toHaveTextContent(
        'La roya del café requiere monitoreo inmediato.',
      );
      const citation = screen.getByTestId('result-explanation-citation-0');
      expect(citation).toHaveTextContent('ICAFE · Roya');
      fireEvent.press(citation);
      expect(screen.getByTestId('result-explanation-citation-0-details')).toHaveTextContent(
        /Guía técnica de caficultura/,
      );
      expect(screen.getByTestId('result-disclaimer-box')).toHaveTextContent(
        /no reemplaza el criterio de un agrónomo/i,
      );
    });

    it('blames the photo only for a quality issue and talks about pods for cacao', () => {
      renderWithTheme(
        <ResultScreen
          imageUri="file:///mock/captured_photo.jpg"
          prediction={{ ...mockLowConfidencePrediction, crop: 'cacao', qualityIssue: 'tooBlurry' }}
          onRetake={jest.fn()}
          onDone={jest.fn()}
        />,
      );
      expect(screen.getByTestId('result-low-confidence-title')).toHaveTextContent(
        'La foto salió poco clara',
      );
      expect(screen.getByTestId('result-low-confidence-step-1')).toHaveTextContent(
        /Encuadre la mazorca completa.*Que la mazorca ocupe/,
      );
    });

    it('renders low-confidence visual comparison, 3 unboxed steps, and footer callbacks', () => {
      const onRetake = jest.fn();
      const onDone = jest.fn();

      renderWithTheme(
        <ResultScreen
          imageUri="file:///mock/captured_photo.jpg"
          prediction={mockLowConfidencePrediction}
          onRetake={onRetake}
          onDone={onDone}
        />,
      );

      expect(screen.getByTestId('result-header-title')).toHaveTextContent('Resultado');
      expect(screen.getByTestId('result-crop-label')).toHaveTextContent('Café');
      expect(screen.getByTestId('result-low-confidence-title')).toHaveTextContent(
        'No estamos seguros del resultado',
      );
      expect(screen.getByTestId('result-low-confidence-subtitle')).toHaveTextContent(
        'La foto no alcanza para dar una respuesta confiable. Tome otra así:',
      );

      expect(screen.getByTestId('result-comparison-bad-caption')).toHaveTextContent(
        'Muy lejos o movida',
      );
      expect(screen.getByTestId('result-comparison-good-caption')).toHaveTextContent(
        'Cerca y enfocada',
      );

      expect(screen.getByTestId('result-low-confidence-step-1')).toHaveTextContent(
        /01.*Acérquese a 15–20 cm/,
      );
      expect(screen.getByTestId('result-low-confidence-step-2')).toHaveTextContent(
        /02.*Busque luz natural pareja/,
      );
      expect(screen.getByTestId('result-low-confidence-step-3')).toHaveTextContent(
        /03.*Mantenga firme un segundo/,
      );

      const retakeBtn = screen.getByTestId('result-low-confidence-retake-btn');
      expect(retakeBtn).toHaveTextContent('Tomar otra foto');
      fireEvent.press(retakeBtn);
      expect(onRetake).toHaveBeenCalledTimes(1);

      const homeBtn = screen.getByTestId('result-low-confidence-home-btn');
      expect(homeBtn).toHaveTextContent('Volver al inicio');
      fireEvent.press(homeBtn);
      expect(onDone).toHaveBeenCalledTimes(1);
    });

    it('renders English text properly when locale is changed to en', async () => {
      await i18n.changeLanguage('en');

      const { rerender } = renderWithTheme(
        <ResultScreen
          imageUri="file:///mock/captured_photo.jpg"
          prediction={mockConfidentPrediction}
          onRetake={jest.fn()}
          onDone={jest.fn()}
        />,
      );

      expect(screen.getByTestId('result-header-title')).toHaveTextContent('Diagnosis');
      expect(screen.getByTestId('result-disease-name')).toHaveTextContent('Coffee leaf rust');
      expect(screen.getByTestId('result-scientific-name')).toHaveTextContent('Hemileia vastatrix');
      expect(screen.getByTestId('result-status-badge')).toHaveTextContent('Needs attention');

      rerender(
        <ThemeProvider>
          <ResultScreen
            imageUri="file:///mock/captured_photo.jpg"
            prediction={mockLowConfidencePrediction}
            onRetake={jest.fn()}
            onDone={jest.fn()}
          />
        </ThemeProvider>,
      );

      expect(screen.getByTestId('result-low-confidence-title')).toHaveTextContent(
        'We are not sure about the result',
      );
      expect(screen.getByTestId('result-comparison-bad-caption')).toHaveTextContent(
        'Too far or blurry',
      );
      expect(screen.getByTestId('result-comparison-good-caption')).toHaveTextContent(
        'Close and focused',
      );
    });

    it('withholds result-explanation while scanId is null and renders it when scanId is omitted', async () => {
      setFeatureOverridesForTests({ accounts: true, explanations: true });
      const { unmount } = renderWithTheme(
        <ResultScreen
          imageUri="file:///mock/captured_photo.jpg"
          prediction={mockConfidentPrediction}
          scanId={null}
          onRetake={jest.fn()}
          onDone={jest.fn()}
        />,
      );

      expect(screen.queryByTestId('result-explanation')).toBeNull();
      unmount();

      renderWithTheme(
        <ResultScreen
          imageUri="file:///mock/captured_photo.jpg"
          prediction={mockConfidentPrediction}
          onRetake={jest.fn()}
          onDone={jest.fn()}
        />,
      );

      expect(await screen.findByTestId('result-explanation')).toBeTruthy();
    });
  });
});
