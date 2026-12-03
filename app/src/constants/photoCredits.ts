export interface PhotoCredit {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  readonly license: string;
  readonly source?: string;
}

/**
 * Crop and specimen photo credits sourced from `app/assets/images/crops/ATTRIBUTION.md`.
 * Entries are populated when photographic crop assets are added (#156).
 */
export const PHOTO_CREDITS: readonly PhotoCredit[] = [];
