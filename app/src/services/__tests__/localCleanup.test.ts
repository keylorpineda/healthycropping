import * as FileSystem from 'expo-file-system/legacy';
import * as SQLite from 'expo-sqlite';

import { resetFeatureOverridesForTests, setFeatureOverridesForTests } from '@/constants/features';
import {
  explanationsRepository,
  farmsRepository,
  initDatabase,
  plotsRepository,
  scansRepository,
  type ExplanationKey,
} from '@/db';
import { diag } from '@/diagnostics';
import { clearTemporaryPhotos, purgeDeletedRecords } from '../localCleanup';

interface MockSQLiteModule {
  __mockDb: SQLite.SQLiteDatabase & { reset: () => void };
}

const mockSQLite = SQLite as unknown as MockSQLiteModule;

const EXPLANATION_KEY: ExplanationKey = {
  crop: 'coffee',
  disease_class: 'leaf_rust',
  severity: 'actNow',
  language: 'es',
};

function seedSoftDeletedAndLiveData() {
  const liveFarm = farmsRepository.create({ name: 'Finca Viva', region: 'Tarrazú' });
  const deletedFarm = farmsRepository.create({ name: 'Finca Borrada', region: 'Turrialba' });

  const livePlot = plotsRepository.create({
    farm_id: liveFarm.id,
    name: 'Lote Vivo',
    crop: 'coffee',
  });
  const deletedPlot = plotsRepository.create({
    farm_id: liveFarm.id,
    name: 'Lote Borrado',
    crop: 'cacao',
  });

  const liveScan = scansRepository.create({
    farm_id: liveFarm.id,
    plot_id: livePlot.id,
    crop: 'coffee',
    predicted_class: 'leaf_rust',
    severity: 'actNow',
    confidence: 0.92,
    threshold: 0.79,
    is_low_confidence: false,
    model_version: '0.1.0',
    local_photo_uri: 'file:///mock/documents/scans/live.jpg',
  });
  const deletedScan = scansRepository.create({
    farm_id: liveFarm.id,
    plot_id: livePlot.id,
    crop: 'coffee',
    predicted_class: 'leaf_rust',
    severity: 'actNow',
    confidence: 0.9,
    threshold: 0.79,
    is_low_confidence: false,
    model_version: '0.1.0',
    local_photo_uri: 'file:///mock/documents/scans/deleted.jpg',
  });

  explanationsRepository.linkToScan(liveScan.id, EXPLANATION_KEY, '{"summary":"live"}');
  explanationsRepository.linkToScan(deletedScan.id, EXPLANATION_KEY, '{"summary":"deleted"}');
  explanationsRepository.linkToScan('missing-scan-id', EXPLANATION_KEY, '{"summary":"orphan"}');

  scansRepository.delete(deletedScan.id);
  plotsRepository.delete(deletedPlot.id);
  farmsRepository.delete(deletedFarm.id);

  (FileSystem.getInfoAsync as jest.Mock).mockResolvedValue({ exists: true });
  (FileSystem.readDirectoryAsync as jest.Mock).mockResolvedValue([
    'live.jpg',
    'deleted.jpg',
    'orphan.jpg',
  ]);

  return { liveFarm, deletedFarm, livePlot, deletedPlot, liveScan, deletedScan };
}

describe('purgeDeletedRecords (#235)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetFeatureOverridesForTests();
    delete process.env.EXPO_PUBLIC_FEATURE_ACCOUNTS;
    mockSQLite.__mockDb.reset();
    initDatabase(mockSQLite.__mockDb);
  });

  afterEach(() => {
    resetFeatureOverridesForTests();
  });

  it('does nothing when FEATURES.accounts is enabled', async () => {
    setFeatureOverridesForTests({ accounts: true });
    const { deletedFarm, deletedPlot, deletedScan } = seedSoftDeletedAndLiveData();

    await purgeDeletedRecords();

    expect(scansRepository.getById(deletedScan.id)).not.toBeNull();
    expect(plotsRepository.getById(deletedPlot.id)).not.toBeNull();
    expect(farmsRepository.getById(deletedFarm.id)).not.toBeNull();
    expect(explanationsRepository.getForScan(deletedScan.id)).not.toBeNull();
    expect(explanationsRepository.getForScan('missing-scan-id')).not.toBeNull();
    expect(FileSystem.deleteAsync).not.toHaveBeenCalled();
  });

  it('purges soft-deleted rows, orphaned scan_explanations, and orphan photos while keeping live data when accounts is off', async () => {
    const { liveFarm, deletedFarm, livePlot, deletedPlot, liveScan, deletedScan } =
      seedSoftDeletedAndLiveData();

    await purgeDeletedRecords();

    expect(scansRepository.getById(deletedScan.id)).toBeNull();
    expect(plotsRepository.getById(deletedPlot.id)).toBeNull();
    expect(farmsRepository.getById(deletedFarm.id)).toBeNull();
    expect(explanationsRepository.getForScan(deletedScan.id)).toBeNull();
    expect(explanationsRepository.getForScan('missing-scan-id')).toBeNull();

    expect(scansRepository.getById(liveScan.id)).not.toBeNull();
    expect(plotsRepository.getById(livePlot.id)).not.toBeNull();
    expect(farmsRepository.getById(liveFarm.id)).not.toBeNull();
    expect(explanationsRepository.getForScan(liveScan.id)).not.toBeNull();

    const deletedPaths = (FileSystem.deleteAsync as jest.Mock).mock.calls.map(
      (call: unknown[]) => call[0],
    );
    expect(deletedPaths).toEqual([
      'file:///mock/documents/scans/deleted.jpg',
      'file:///mock/documents/scans/orphan.jpg',
    ]);
  });

  it('logs errors via diag.error and never throws when cleanup fails', async () => {
    seedSoftDeletedAndLiveData();
    const diagSpy = jest.spyOn(diag, 'error').mockImplementation(() => undefined);
    (FileSystem.readDirectoryAsync as jest.Mock).mockRejectedValueOnce(new Error('disk error'));

    try {
      await expect(purgeDeletedRecords()).resolves.toBeUndefined();
      expect(diagSpy).toHaveBeenCalledWith('local_cleanup_error', expect.any(Error));
    } finally {
      diagSpy.mockRestore();
    }
  });
});

describe('clearTemporaryPhotos', () => {
  it('deletes only the camera, picker and resizer cache folders', async () => {
    (FileSystem.deleteAsync as jest.Mock).mockClear();
    await clearTemporaryPhotos();

    const paths = (FileSystem.deleteAsync as jest.Mock).mock.calls.map(
      (call: unknown[]) => call[0],
    );
    expect(paths).toEqual([
      'file:///mock/cache/Camera/',
      'file:///mock/cache/ImagePicker/',
      'file:///mock/cache/ImageManipulator/',
    ]);
  });

  it('logs a failure and never throws', async () => {
    const diagSpy = jest.spyOn(diag, 'error').mockImplementation(() => undefined);
    (FileSystem.deleteAsync as jest.Mock).mockRejectedValueOnce(new Error('disk error'));

    try {
      await expect(clearTemporaryPhotos()).resolves.toBeUndefined();
      expect(diagSpy).toHaveBeenCalledWith('temp_photo_cleanup_error', expect.any(Error));
    } finally {
      diagSpy.mockRestore();
    }
  });
});
