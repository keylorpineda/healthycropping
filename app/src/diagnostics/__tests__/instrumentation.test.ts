import * as ImageManipulator from 'expo-image-manipulator';
import * as SQLite from 'expo-sqlite';
import jpeg from 'jpeg-js';
import { loadTensorflowModel } from 'react-native-fast-tflite';

import { resetFeatureOverridesForTests, setFeatureOverridesForTests } from '@/constants/features';
import {
  closeDatabase,
  farmsRepository,
  getDatabase,
  plotsRepository,
  scansRepository,
} from '@/db';
import { diag } from '@/diagnostics';
import { resetLoadedModelsForTests, runInference } from '@/ml';
import { ApiError, createApiClient, type ApiClient, type RequestOptions } from '@/services/api';
import { ExplanationError, loadExplanation } from '@/services/explanations';
import { loadPlotNdvi } from '@/services/ndvi';
import { SyncInterruptedError, syncAll } from '@/services/sync';
import { loadWeatherRisk } from '@/services/weatherRisk';

jest.mock('@/services/auth', () => ({ getIdToken: jest.fn().mockResolvedValue(null) }));

const mockDb = (SQLite as unknown as { __mockDb: { reset: () => void } }).__mockDb;

/** A checkerboard: bright and sharp enough to pass the photo quality check (#198). */
function texturedRgba(): Uint8Array {
  const data = new Uint8Array(224 * 224 * 4);
  for (let i = 0; i < 224 * 224; i++) {
    const light = (((i % 224) >> 3) + (Math.floor(i / 224) >> 3)) % 2 === 0;
    data.fill(light ? 200 : 60, i * 4, i * 4 + 4);
  }
  return data;
}

function createBase64Jpeg(): string {
  const raw = texturedRgba();
  const encoded = jpeg.encode({ width: 224, height: 224, data: raw }, 50);
  return Buffer.from(encoded.data).toString('base64');
}

describe('Phase 3 diagnostics instrumentation', () => {
  let eventSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    resetLoadedModelsForTests();
    closeDatabase();
    mockDb.reset();
    getDatabase();

    eventSpy = jest.spyOn(diag, 'event').mockImplementation(() => undefined);
    warnSpy = jest.spyOn(diag, 'warn').mockImplementation(() => undefined);
    errorSpy = jest.spyOn(diag, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    resetFeatureOverridesForTests();
    eventSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('emits ml_preprocess, model_loaded (miss then hit with sha256), and ml_inference events', async () => {
    const base64Jpeg = createBase64Jpeg();
    (ImageManipulator.manipulateAsync as jest.Mock).mockResolvedValue({ base64: base64Jpeg });
    (loadTensorflowModel as jest.Mock).mockResolvedValue({
      run: jest.fn().mockResolvedValue([new Float32Array([0.05, 0.9, 0.05])]),
    });

    await runInference('file:///private/cacao_1.jpg', 'cacao');
    await runInference('file:///private/cacao_2.jpg', 'cacao');

    const preprocessEvents = eventSpy.mock.calls.filter(([name]) => name === 'ml_preprocess');
    expect(preprocessEvents).toHaveLength(2);
    expect(preprocessEvents[0]?.[1]).toMatchObject({
      target_width: 224,
      target_height: 224,
      resize_ms: expect.any(Number),
      decode_ms: expect.any(Number),
      normalize_ms: expect.any(Number),
      duration_ms: expect.any(Number),
    });

    const modelLoadedEvents = eventSpy.mock.calls.filter(([name]) => name === 'model_loaded');
    expect(modelLoadedEvents).toHaveLength(4);
    expect(modelLoadedEvents[0]?.[1]).toMatchObject({
      crop: 'photo_gate',
      cache_hit: false,
      model_sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    expect(modelLoadedEvents[1]?.[1]).toMatchObject({
      crop: 'cacao',
      cache_hit: false,
      model_sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    expect(modelLoadedEvents[2]?.[1]).toMatchObject({
      crop: 'photo_gate',
      cache_hit: true,
      model_sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    expect(modelLoadedEvents[3]?.[1]).toMatchObject({
      crop: 'cacao',
      cache_hit: true,
      model_sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
    });

    const inferenceEvents = eventSpy.mock.calls.filter(([name]) => name === 'ml_inference');
    expect(inferenceEvents).toHaveLength(2);
    expect(inferenceEvents[0]?.[1]).toMatchObject({
      crop: 'cacao',
      predicted_class: 'monilia',
      severity: 'watch',
      abstained: false,
      gate_ms: expect.any(Number),
      model_run_ms: expect.any(Number),
      preprocess_ms: expect.any(Number),
      top3: expect.arrayContaining([expect.objectContaining({ label: 'monilia' })]),
    });
    expect(JSON.stringify(inferenceEvents[0]?.[1])).not.toContain('cacao_1.jpg');
  });

  it('emits sync_start and sync_end with counts, retries, and no farm/plot names', async () => {
    const farm = farmsRepository.create({ name: 'Finca Secreta', region: 'Tarrazu' });
    const plot = plotsRepository.create({ farm_id: farm.id, name: 'Lote Privado', crop: 'coffee' });
    const scan = scansRepository.create({
      farm_id: farm.id,
      plot_id: plot.id,
      crop: 'coffee',
      predicted_class: 'leaf_rust',
      severity: 'actNow',
      confidence: 0.91,
      threshold: 0.79,
      is_low_confidence: false,
      model_version: 'v0.1.0-coffee-float16',
      local_photo_uri: 'file:///mock/documents/scans/1.jpg',
    });

    let farmPostAttempts = 0;
    const api: ApiClient = {
      isConfigured: true,
      request: jest.fn(async (path: string, options?: RequestOptions) => {
        if (path === '/farms' && options?.method === 'POST') {
          farmPostAttempts += 1;
          if (farmPostAttempts === 1) {
            throw new ApiError(409, 'already_exists');
          }
        }
        if (path === '/scans/sync') {
          return { results: [{ id: scan.id, status: 'created' }] } as never;
        }
        return {} as never;
      }),
    };
    const uploadPhoto = jest.fn(async (id: string) => `users/u1/scans/${id}`);

    const report = await syncAll({ api, uploadPhoto });
    expect(report).toEqual({ synced: 3, failed: 0, photosUploaded: 1 });

    expect(eventSpy).toHaveBeenCalledWith('sync_start', {
      item_count: 3,
      farms_count: 1,
      plots_count: 1,
      scans_count: 1,
    });

    const syncEndCall = eventSpy.mock.calls.find(([name]) => name === 'sync_end');
    expect(syncEndCall?.[1]).toMatchObject({
      ok: true,
      item_count: 3,
      synced: 3,
      failed: 0,
      photos_uploaded: 1,
      retries: 1,
      duration_ms: expect.any(Number),
    });
    const serialized = JSON.stringify(eventSpy.mock.calls);
    expect(serialized).not.toContain('Finca Secreta');
    expect(serialized).not.toContain('Lote Privado');
  });

  it('emits sync_end warning when sync is interrupted offline', async () => {
    farmsRepository.create({ name: 'Finca Offline', region: 'Cartago' });
    const api: ApiClient = {
      isConfigured: true,
      request: jest.fn().mockRejectedValue(new ApiError(0, 'network')),
    };

    await expect(syncAll({ api })).rejects.toBeInstanceOf(SyncInterruptedError);
    expect(warnSpy).toHaveBeenCalledWith(
      'sync_end',
      expect.objectContaining({
        ok: false,
        reason: 'offline',
        item_count: 1,
      }),
    );
  });

  it('emits http_request without query string coordinates and tracks 401 retry count', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ error: { code: 'expired' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ status: 'ok' }),
      });
    const getToken = jest.fn().mockResolvedValueOnce('tok-old').mockResolvedValueOnce('tok-new');

    const client = createApiClient({
      baseUrl: 'https://api.example.test',
      getToken,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await client.request('/plots/plot-99/weather-risk?latitude=9.93&longitude=-84.08');

    expect(eventSpy).toHaveBeenCalledWith(
      'http_request',
      expect.objectContaining({
        method: 'GET',
        endpoint: '/plots/plot-99/weather-risk',
        http_status: 200,
        retries: 1,
        ok: true,
        duration_ms: expect.any(Number),
      }),
    );
    expect(JSON.stringify(eventSpy.mock.calls)).not.toContain('9.93');
    expect(JSON.stringify(eventSpy.mock.calls)).not.toContain('-84.08');
  });

  it('emits rag_explanation, ndvi_load, and weather_risk_load events without coordinates', async () => {
    setFeatureOverridesForTests({
      weather: true,
      ndvi: true,
      accounts: true,
      explanations: true,
    });
    const offlineClient: ApiClient = {
      isConfigured: true,
      request: jest.fn().mockRejectedValue(new ApiError(0, 'network')),
    };

    await expect(
      loadExplanation(
        { crop: 'coffee', disease_class: 'leaf_rust', severity: 'actNow', language: 'es' },
        { client: offlineClient, isSignedIn: () => true, scanId: 'scan-42' },
      ),
    ).rejects.toBeInstanceOf(ExplanationError);

    expect(warnSpy).toHaveBeenCalledWith(
      'rag_explanation',
      expect.objectContaining({
        crop: 'coffee',
        disease_class: 'leaf_rust',
        scan_id: 'scan-42',
        success: false,
        error_type: 'offline',
        offline: true,
      }),
    );

    await expect(
      loadPlotNdvi(
        { id: 'plot-7', boundary_geojson: null, latitude: 9.81, longitude: -83.91 },
        { client: offlineClient, isSignedIn: () => true },
      ),
    ).rejects.toThrow('offline');

    expect(warnSpy).toHaveBeenCalledWith(
      'ndvi_load',
      expect.objectContaining({
        plot_id: 'plot-7',
        ok: false,
        cache_hit: false,
        error_type: 'offline',
      }),
    );

    await expect(
      loadWeatherRisk(
        { id: 'plot-7', latitude: 9.81, longitude: -83.91 },
        { client: offlineClient, isSignedIn: () => true },
      ),
    ).rejects.toThrow('offline');

    expect(warnSpy).toHaveBeenCalledWith(
      'weather_risk_load',
      expect.objectContaining({
        plot_id: 'plot-7',
        ok: false,
        cache_hit: false,
        error_type: 'offline',
      }),
    );

    const allLogged = JSON.stringify([
      ...eventSpy.mock.calls,
      ...warnSpy.mock.calls,
      ...errorSpy.mock.calls,
    ]);
    expect(allLogged).not.toContain('9.81');
    expect(allLogged).not.toContain('-83.91');
  });
});
