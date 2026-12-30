import { loadTensorflowModel } from 'react-native-fast-tflite';

import { type SupportedCrop } from '@/version';
import {
  evaluatePhotoGate,
  getModelResourceName,
  loadPhotoGateModel,
  MODEL_REGISTRIES,
  PHOTO_GATE_REGISTRY,
  resetLoadedModelsForTests,
  runPhotoGate,
  type TfliteRunner,
} from '../index';

describe('Photo gate (#230)', () => {
  const dummyTensor = new Float32Array(224 * 224 * 3);

  beforeEach(() => {
    jest.clearAllMocks();
    resetLoadedModelsForTests();
  });

  describe('registry', () => {
    it('defines the photo gate model metadata without registering it as a crop', () => {
      expect(PHOTO_GATE_REGISTRY.crop).toBe('photo_gate');
      expect(PHOTO_GATE_REGISTRY.version).toBe('0.1.0');
      expect(PHOTO_GATE_REGISTRY.model_file).toBe('photo_gate_v0.1.0_int8.tflite');
      expect(PHOTO_GATE_REGISTRY.model_sha256).toBe(
        'bfb4fd1bf763492770e23f562f4c65e34853225d60ada0c152fad749d5e08336',
      );
      expect(PHOTO_GATE_REGISTRY.model_size_bytes).toBe(8948336);
      expect(PHOTO_GATE_REGISTRY.quantization).toBe('int8');
      expect(PHOTO_GATE_REGISTRY.outputs).toEqual(['coffee', 'cacao', 'banana']);
      expect(PHOTO_GATE_REGISTRY.thresholds).toEqual({
        coffee: 0.4069,
        cacao: 0.0749,
        banana: 0.308,
      });
      expect(getModelResourceName(PHOTO_GATE_REGISTRY)).toBe('photo_gate_v0_1_0_int8');
      expect(Object.keys(MODEL_REGISTRIES)).not.toContain('photo_gate');
    });
  });

  describe('evaluatePhotoGate', () => {
    const cases: Array<{ crop: SupportedCrop; index: number; threshold: number }> = [
      { crop: 'coffee', index: 0, threshold: 0.4069 },
      { crop: 'cacao', index: 1, threshold: 0.0749 },
      { crop: 'banana', index: 2, threshold: 0.308 },
    ];

    it.each(cases)(
      'accepts $crop at its exact threshold ($threshold) and rejects just below it',
      ({ crop, index, threshold }) => {
        const atThreshold = [0, 0, 0];
        atThreshold[index] = threshold;
        expect(evaluatePhotoGate(crop, atThreshold)).toEqual({
          score: threshold,
          threshold,
          accepted: true,
        });

        const belowThreshold = [0.95, 0.95, 0.95];
        belowThreshold[index] = threshold - 0.0001;
        expect(evaluatePhotoGate(crop, belowThreshold)).toEqual({
          score: threshold - 0.0001,
          threshold,
          accepted: false,
        });
      },
    );

    it('throws when output length is not 3', () => {
      expect(() => evaluatePhotoGate('coffee', [0.9, 0.9])).toThrow(/dimension mismatch/i);
      expect(() => evaluatePhotoGate('cacao', [0.9, 0.9, 0.9, 0.9])).toThrow(/dimension mismatch/i);
      expect(() => evaluatePhotoGate('banana', [0.1, 0.85, 0.01, 0.02, 0.01, 0.01])).toThrow(
        /dimension mismatch/i,
      );
    });

    it('throws when any output score is NaN or infinite', () => {
      expect(() => evaluatePhotoGate('coffee', [Number.NaN, 0.5, 0.5])).toThrow(/non-finite/i);
      expect(() => evaluatePhotoGate('coffee', [0.9, Number.NaN, 0.5])).toThrow(/non-finite/i);
      expect(() => evaluatePhotoGate('cacao', [0.5, Number.POSITIVE_INFINITY, 0.5])).toThrow(
        /non-finite/i,
      );
      expect(() => evaluatePhotoGate('banana', [0.5, 0.5, Number.NEGATIVE_INFINITY])).toThrow(
        /non-finite/i,
      );
    });
  });

  describe('loadPhotoGateModel & caching', () => {
    it('loads the gate model once by raw resource name and reuses the cache on the second call', async () => {
      const model = { run: jest.fn() };
      const load = jest.fn().mockResolvedValue(model);

      const first = await loadPhotoGateModel(load);
      const second = await loadPhotoGateModel(load);

      expect(first).toBe(model);
      expect(second).toBe(model);
      expect(load).toHaveBeenCalledTimes(1);
      expect(load).toHaveBeenCalledWith({ url: 'photo_gate_v0_1_0_int8' });
    });

    it('throws on load failure and drops the cache so the next call retries', async () => {
      const model = { run: jest.fn() };
      const load = jest
        .fn()
        .mockRejectedValueOnce(new Error('gate missing'))
        .mockResolvedValue(model);

      await expect(loadPhotoGateModel(load)).rejects.toThrow('gate missing');
      await expect(loadPhotoGateModel(load)).resolves.toBe(model);
      expect(load).toHaveBeenCalledTimes(2);
    });
  });

  describe('runPhotoGate', () => {
    it('uses the cached bundled model across calls and returns { score, threshold, accepted }', async () => {
      const run = jest
        .fn()
        .mockResolvedValueOnce([new Float32Array([0.6, 0.02, 0.1])])
        .mockResolvedValueOnce([new Float32Array([0.1, 0.02, 0.1])]);
      (loadTensorflowModel as jest.Mock).mockResolvedValueOnce({ run });

      const first = await runPhotoGate(dummyTensor, 'coffee');
      const second = await runPhotoGate(dummyTensor, 'coffee');

      expect(loadTensorflowModel).toHaveBeenCalledTimes(1);
      expect(loadTensorflowModel).toHaveBeenCalledWith({ url: 'photo_gate_v0_1_0_int8' });
      expect(first.accepted).toBe(true);
      expect(first.threshold).toBe(0.4069);
      expect(first.score).toBeCloseTo(0.6, 5);
      expect(second.accepted).toBe(false);
      expect(second.score).toBeCloseTo(0.1, 5);
    });

    it('throws when the model fails to load or returns no output tensors', async () => {
      (loadTensorflowModel as jest.Mock).mockRejectedValueOnce(new Error('tflite load error'));
      await expect(runPhotoGate(dummyTensor, 'coffee')).rejects.toThrow('tflite load error');

      (loadTensorflowModel as jest.Mock).mockResolvedValueOnce({
        run: jest.fn().mockResolvedValue([]),
      });
      await expect(runPhotoGate(dummyTensor, 'coffee')).rejects.toThrow(
        /did not return any output/i,
      );
    });

    it('supports an injectable runner and fails closed on runner errors or invalid outputs', async () => {
      const failingRunner: TfliteRunner = {
        run: jest.fn().mockRejectedValue(new Error('runner exploded')),
      };
      await expect(runPhotoGate(dummyTensor, 'banana', failingRunner)).rejects.toThrow(
        'runner exploded',
      );

      const nanRunner: TfliteRunner = {
        run: jest.fn().mockResolvedValue([0.5, 0.5, Number.NaN]),
      };
      await expect(runPhotoGate(dummyTensor, 'banana', nanRunner)).rejects.toThrow(/non-finite/i);
    });
  });
});
