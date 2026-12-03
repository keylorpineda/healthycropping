import { PHOTO_CREDITS } from '../photoCredits';

describe('PHOTO_CREDITS', () => {
  it('lists the crop photos with unique ids and complete fields', () => {
    expect(PHOTO_CREDITS.length).toBeGreaterThanOrEqual(4);
    expect(new Set(PHOTO_CREDITS.map((c) => c.id)).size).toBe(PHOTO_CREDITS.length);
    for (const credit of PHOTO_CREDITS) {
      expect(credit.title).not.toBe('');
      expect(credit.author).not.toBe('');
      expect(credit.license).not.toBe('');
      expect(credit.source).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    }
  });
});
