import * as ImageManipulator from 'expo-image-manipulator';
import jpeg from 'jpeg-js';

import { runInference } from '../inference';
import { isRejectedPhoto } from '../photoGate';
import { assessPhotoQuality } from '../photoQuality';
import { normalizeRgbTensor } from '../preprocess';
import { type ModelNormalizationConfig } from '../types';

const SIZE = 224;
const NORMALIZATION: ModelNormalizationConfig = {
  mean: [127.5, 127.5, 127.5],
  std: [127.5, 127.5, 127.5],
};

function tensorFrom(gray: (x: number, y: number) => number): Float32Array {
  const rgb = new Uint8Array(SIZE * SIZE * 3);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      rgb.fill(gray(x, y), (y * SIZE + x) * 3, (y * SIZE + x) * 3 + 3);
    }
  }
  return normalizeRgbTensor(rgb, SIZE, SIZE, NORMALIZATION);
}

const assess = (gray: (x: number, y: number) => number) =>
  assessPhotoQuality(tensorFrom(gray), SIZE, SIZE, NORMALIZATION);

const checkerboard = (x: number, y: number) => ((x >> 3) + (y >> 3)) % 2 === 0;

describe('assessPhotoQuality (#198)', () => {
  it('accepts a photo with light and detail', () => {
    const quality = assess((x, y) => (checkerboard(x, y) ? 200 : 60));

    expect(quality.issue).toBeNull();
    expect(quality.brightness).toBeCloseTo(130, 0);
  });

  it('rejects a black photo as too dark', () => {
    expect(assess(() => 6).issue).toBe('tooDark');
  });

  it('rejects a dark photo even when it has detail', () => {
    expect(assess((x, y) => (checkerboard(x, y) ? 30 : 0)).issue).toBe('tooDark');
  });

  it('rejects a photo with too many burnt-out pixels even when it has detail (#261)', () => {
    expect(assess((x, y) => (checkerboard(x, y) ? 255 : 120)).issue).toBe('tooBright');
    expect(assess(() => 255).issue).toBe('tooBright');
  });

  it('accepts a leaf on a bright background that is not burnt out', () => {
    expect(assess((x, y) => (checkerboard(x, y) ? 245 : 120)).issue).toBeNull();
  });

  it('rejects a photo without edges as too blurry', () => {
    expect(assess((x) => 60 + Math.round(x / 2)).issue).toBe('tooBlurry');
  });
});

describe('runInference with an unusable photo (#198)', () => {
  it.each(['coffee', 'cacao', 'banana'] as const)(
    'asks for a retake of a black %s photo even if the model is confident',
    async (crop) => {
      const black = jpeg.encode(
        { width: SIZE, height: SIZE, data: new Uint8Array(SIZE * SIZE * 4) },
        90,
      );
      (ImageManipulator.manipulateAsync as jest.Mock).mockResolvedValueOnce({
        base64: Buffer.from(black.data).toString('base64'),
      });
      const classes = crop === 'coffee' ? 6 : 3;
      const run = jest.fn().mockResolvedValue([1, ...new Array<number>(classes - 1).fill(0)]);
      const gateRun = jest.fn().mockResolvedValue([0, 0, 0]);

      const result = await runInference('file:///test/black.jpg', crop, { run }, { run: gateRun });

      expect(gateRun).not.toHaveBeenCalled();
      expect(isRejectedPhoto(result)).toBe(false);
      if (isRejectedPhoto(result)) throw new Error('Expected low-confidence quality prediction');
      expect(result.confidence).toBe(1);
      expect(result.isLowConfidence).toBe(true);
      expect(result.qualityIssue).toBe('tooDark');
      expect(result.severity).toBe('watch');
    },
  );
});
