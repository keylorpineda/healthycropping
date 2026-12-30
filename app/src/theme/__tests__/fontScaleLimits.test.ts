import { fontScaleLimits } from '../typography';

describe('fontScaleLimits (#212)', () => {
  it("never caps below Android's largest font scale, which cut labels on React Native 0.76", () => {
    for (const limit of Object.values(fontScaleLimits)) {
      expect(limit).toBeGreaterThan(2);
    }
  });
});
