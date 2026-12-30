import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as SQLite from 'expo-sqlite';
import jpeg from 'jpeg-js';
import { loadTensorflowModel } from 'react-native-fast-tflite';

import { resetFeatureOverridesForTests, setFeatureOverridesForTests } from '@/constants/features';
import { initDatabase, scansRepository } from '@/db';
import * as photoStorage from '@/db/photoStorage';
import { diag } from '@/diagnostics';
import i18n from '@/i18n';
import { resetLoadedModelsForTests } from '@/ml';
import { HistoryScreen } from '@/screens';
import * as cloudinaryService from '@/services/cloudinary';
import * as explanationsService from '@/services/explanations';
import * as scanLocationService from '@/services/scanLocation';
import * as syncService from '@/services/sync';
import { useAuthStore } from '@/stores/auth';
import { useSyncStore } from '@/stores/sync';
import { ThemeProvider } from '@/theme';

import ScanScreen from '../scan';

let mockCameraCaptureUri = 'file:///mock/cache/Camera/rejected_cam.jpg';

jest.mock('expo-camera', () => {
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  const CameraView = ReactActual.forwardRef(
    (props: Record<string, unknown>, ref: React.ForwardedRef<unknown>) => {
      ReactActual.useImperativeHandle(ref, () => ({
        takePictureAsync: jest.fn().mockImplementation(() =>
          Promise.resolve({
            uri: mockCameraCaptureUri,
            width: 1080,
            height: 1920,
          }),
        ),
      }));
      return ReactActual.createElement(View, {
        ...props,
        testID: typeof props.testID === 'string' ? props.testID : 'camera-view',
      });
    },
  );

  return {
    CameraView,
    useCameraPermissions: () => [{ granted: true }, jest.fn().mockResolvedValue({ granted: true })],
  };
});

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack }),
  useLocalSearchParams: () => ({ crop: 'coffee' }),
}));

interface MockSQLiteModule {
  __mockDb: SQLite.SQLiteDatabase & { reset: () => void };
}

const mockSQLite = SQLite as unknown as MockSQLiteModule;

function texturedBase64Jpeg(): string {
  const data = new Uint8Array(224 * 224 * 4);
  for (let i = 0; i < 224 * 224; i++) {
    const light = (((i % 224) >> 3) + (Math.floor(i / 224) >> 3)) % 2 === 0;
    data.fill(light ? 200 : 60, i * 4, i * 4 + 4);
  }
  const encoded = jpeg.encode({ width: 224, height: 224, data }, 50);
  return Buffer.from(encoded.data).toString('base64');
}

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

describe('ScanScreen photo gate integration (#230)', () => {
  let fetchSpy: jest.SpyInstance;
  let persistSpy: jest.SpyInstance;
  let syncAllSpy: jest.SpyInstance;
  let uploadSpy: jest.SpyInstance;
  let explanationSpy: jest.SpyInstance;
  let diagEventSpy: jest.SpyInstance;
  let locationSpy: jest.SpyInstance;
  let requestSyncMock: jest.Mock;

  beforeEach(async () => {
    jest.clearAllMocks();
    resetLoadedModelsForTests();
    resetFeatureOverridesForTests();
    // Prove the gate blocks persistence/sync/explanations even when all switches are ON.
    setFeatureOverridesForTests({ accounts: true, explanations: true });

    mockSQLite.__mockDb.reset();
    initDatabase(mockSQLite.__mockDb);
    await i18n.changeLanguage('es');

    useAuthStore.setState({
      status: 'signedIn',
      user: { uid: 'u1', email: 'ana@finca.cr', providers: ['password'] },
    });
    requestSyncMock = jest.fn(() => Promise.resolve());
    useSyncStore.setState({
      phase: 'idle',
      pendingCount: 0,
      lastSyncedAt: null,
      requestSync: requestSyncMock,
      refreshPending: jest.fn(),
    });

    if (typeof globalThis.fetch !== 'function') {
      globalThis.fetch = jest.fn() as unknown as typeof fetch;
    }
    fetchSpy = jest.spyOn(globalThis, 'fetch');
    persistSpy = jest.spyOn(photoStorage, 'persistScanPhoto');
    syncAllSpy = jest.spyOn(syncService, 'syncAll');
    uploadSpy = jest.spyOn(cloudinaryService, 'uploadScanPhoto');
    explanationSpy = jest.spyOn(explanationsService, 'loadExplanation');
    diagEventSpy = jest.spyOn(diag, 'event').mockImplementation(() => undefined);
    locationSpy = jest
      .spyOn(scanLocationService, 'captureScanLocation')
      .mockResolvedValue({ latitude: 9.6611, longitude: -84.0225 });

    const base64 = texturedBase64Jpeg();
    (ImageManipulator.manipulateAsync as jest.Mock).mockResolvedValue({
      uri: 'file:///mock/manipulated.jpg',
      base64,
      width: 224,
      height: 224,
    });

    mockCameraCaptureUri = 'file:///mock/cache/Camera/rejected_cam.jpg';
  });

  afterEach(() => {
    fetchSpy?.mockRestore();
    persistSpy?.mockRestore();
    syncAllSpy?.mockRestore();
    uploadSpy?.mockRestore();
    explanationSpy?.mockRestore();
    diagEventSpy?.mockRestore();
    locationSpy?.mockRestore();
    resetFeatureOverridesForTests();
    resetLoadedModelsForTests();
  });

  function mockRejectedGate(scores: [number, number, number] = [0.08, 0.01, 0.02]): void {
    (loadTensorflowModel as jest.Mock).mockImplementation((source?: { url?: string }) => {
      if (source?.url === 'photo_gate_v0_1_0_int8') {
        return Promise.resolve({
          run: jest.fn().mockResolvedValue([new Float32Array(scores)]),
        });
      }
      throw new Error(`Disease model should not be loaded when gate rejects: ${source?.url}`);
    });
  }

  it('rejects a camera photo without saving, syncing, uploading, explaining or fetching, deletes cache file, and retakes to camera', async () => {
    mockRejectedGate([0.08, 0.01, 0.02]);

    const { unmount } = renderWithTheme(<ScanScreen />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('camera-shutter-btn'));
    });

    expect(await screen.findByTestId('scan-rejected-screen')).toBeTruthy();
    expect(screen.getByTestId('photo-rejected-title')).toHaveTextContent(
      'No distinguimos una hoja de café',
    );
    expect(screen.queryByTestId('scan-result-screen')).toBeNull();

    // Nothing persisted, synced, uploaded, explained, or fetched.
    expect(scansRepository.getAll()).toEqual([]);
    expect(persistSpy).not.toHaveBeenCalled();
    expect(syncAllSpy).not.toHaveBeenCalled();
    expect(requestSyncMock).not.toHaveBeenCalled();
    expect(uploadSpy).not.toHaveBeenCalled();
    expect(explanationSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();

    // Diagnostic event logged without URI or coordinates.
    const rejectedEvent = diagEventSpy.mock.calls.find(([name]) => name === 'scan_rejected');
    expect(rejectedEvent?.[1]).toEqual({
      crop: 'coffee',
      reason: 'notCrop',
      gate_score: expect.closeTo(0.08, 5),
      gate_threshold: 0.4069,
    });
    const serialized = JSON.stringify(rejectedEvent?.[1]);
    expect(serialized).not.toContain('rejected_cam.jpg');
    expect(serialized).not.toContain('9.6611');
    expect(serialized).not.toContain('-84.0225');

    // Retake returns to the camera and cleans up the temporary cache photo.
    fireEvent.press(screen.getByTestId('photo-rejected-retake-btn'));
    expect(screen.getByTestId('scan-camera-screen')).toBeTruthy();
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith(
      'file:///mock/cache/Camera/rejected_cam.jpg',
      { idempotent: true },
    );
    unmount();

    // History remains empty.
    renderWithTheme(
      <HistoryScreen onBack={jest.fn()} onOpenScanDetail={jest.fn()} onScanNew={jest.fn()} />,
    );
    expect(screen.getByTestId('history-empty-state')).toBeTruthy();
  });

  it('rejects a gallery photo without saving, syncing, uploading, explaining or fetching, never deletes the gallery URI, and retakes to camera', async () => {
    mockRejectedGate([0.05, 0.01, 0.01]);
    const galleryUri = 'content://media/external/images/42';
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: galleryUri, width: 800, height: 600 }],
    });

    const { unmount } = renderWithTheme(<ScanScreen />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('camera-gallery-btn'));
    });

    expect(await screen.findByTestId('scan-rejected-screen')).toBeTruthy();
    expect(scansRepository.getAll()).toEqual([]);
    expect(persistSpy).not.toHaveBeenCalled();
    expect(syncAllSpy).not.toHaveBeenCalled();
    expect(requestSyncMock).not.toHaveBeenCalled();
    expect(uploadSpy).not.toHaveBeenCalled();
    expect(explanationSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('photo-rejected-retake-btn'));
    expect(screen.getByTestId('scan-camera-screen')).toBeTruthy();
    // Gallery photo outside cacheDirectory must never be deleted.
    expect(FileSystem.deleteAsync).not.toHaveBeenCalled();
    unmount();

    renderWithTheme(
      <HistoryScreen onBack={jest.fn()} onOpenScanDetail={jest.fn()} onScanNew={jest.fn()} />,
    );
    expect(screen.getByTestId('history-empty-state')).toBeTruthy();
  });

  it('deletes a temporary picker cache file when a gallery pick was copied into cacheDirectory', async () => {
    mockRejectedGate([0.05, 0.01, 0.01]);
    const pickerCacheUri = 'file:///mock/cache/ImagePicker/cropped.jpg';
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: pickerCacheUri, width: 800, height: 600 }],
    });

    renderWithTheme(<ScanScreen />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('camera-gallery-btn'));
    });

    expect(await screen.findByTestId('scan-rejected-screen')).toBeTruthy();
    fireEvent.press(screen.getByTestId('photo-rejected-retake-btn'));

    expect(FileSystem.deleteAsync).toHaveBeenCalledWith(pickerCacheUri, { idempotent: true });
  });

  it('fails closed with the error toast and stays on camera when the gate cannot load', async () => {
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    (loadTensorflowModel as jest.Mock).mockRejectedValueOnce(new Error('gate failed to load'));

    try {
      renderWithTheme(<ScanScreen />);

      await act(async () => {
        fireEvent.press(screen.getByTestId('camera-shutter-btn'));
      });

      await waitFor(() => {
        expect(screen.getByTestId('scan-camera-screen')).toBeTruthy();
      });
      expect(screen.getByTestId('scan-error-toast')).toBeTruthy();
      expect(screen.queryByTestId('scan-result-screen')).toBeNull();
      expect(screen.queryByTestId('scan-rejected-screen')).toBeNull();
      expect(scansRepository.getAll()).toEqual([]);
      expect(persistSpy).not.toHaveBeenCalled();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('ignores a stale rejection when the user cancelled during analyzing and deletes its cache file', async () => {
    let finishGate: (value: [Float32Array]) => void = () => {
      throw new Error('gate run did not start');
    };
    const gatePromise = new Promise<[Float32Array]>((resolve) => {
      finishGate = resolve;
    });

    (loadTensorflowModel as jest.Mock).mockResolvedValueOnce({
      run: jest.fn().mockReturnValue(gatePromise),
    });

    renderWithTheme(<ScanScreen />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('camera-shutter-btn'));
    });

    expect(screen.getByTestId('scan-analyzing-overlay')).toBeTruthy();
    fireEvent.press(screen.getByTestId('scan-analyzing-overlay-cancel-btn'));
    expect(screen.getByTestId('scan-camera-screen')).toBeTruthy();

    await act(async () => {
      finishGate([new Float32Array([0.01, 0.01, 0.01])]);
    });

    expect(screen.getByTestId('scan-camera-screen')).toBeTruthy();
    expect(screen.queryByTestId('scan-rejected-screen')).toBeNull();
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith(
      'file:///mock/cache/Camera/rejected_cam.jpg',
      { idempotent: true },
    );
  });
});
