import { PHOTO_CREDITS } from '../photoCredits';

const DATASET_SOURCES: Record<string, string> = {
  coffee: 'https://doi.org/10.17632/yy2k5y8mxg.1',
  banana: 'https://doi.org/10.5281/zenodo.7670326',
};

describe('PHOTO_CREDITS', () => {
  it('lists the crop photos with unique ids and complete fields', () => {
    expect(PHOTO_CREDITS.length).toBeGreaterThanOrEqual(4);
    expect(new Set(PHOTO_CREDITS.map((c) => c.id)).size).toBe(PHOTO_CREDITS.length);
    for (const credit of PHOTO_CREDITS) {
      expect(credit.title).not.toBe('');
      expect(credit.author).not.toBe('');
      expect(credit.license).not.toBe('');
      const datasetSource = DATASET_SOURCES[credit.id];
      if (datasetSource) {
        expect(credit.source).toBe(datasetSource);
        expect(credit.license).toBe('CC BY 4.0');
      } else {
        expect(credit.source).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      }
    }
  });
});
