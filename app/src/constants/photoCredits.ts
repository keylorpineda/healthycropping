export interface PhotoCredit {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  readonly license: string;
  readonly source?: string;
}

/**
 * Crop and specimen photo credits sourced from `app/assets/images/crops/ATTRIBUTION.md`.
 * The blurry example image is a derivative of the rust leaf photo and shares its credit.
 */
export const PHOTO_CREDITS: readonly PhotoCredit[] = [
  {
    id: 'coffee',
    title: 'BRACOL, whole-leaf image 629',
    author: 'Krohling, R. A., Esgario, J. G. M., & Ventura, J. A.',
    license: 'CC BY 4.0',
    source: 'https://doi.org/10.17632/yy2k5y8mxg.1',
  },
  {
    id: 'cacao',
    title: 'Cacao pods',
    author: 'FranHogan',
    license: 'CC BY-SA 4.0',
    source: 'https://commons.wikimedia.org/wiki/File:Cacao_pods.jpg',
  },
  {
    id: 'banana',
    title: 'Banana Imagery Dataset - Tanzania, image HEALTHY_398',
    author: 'Mduma, N., & Elinisa, C.',
    license: 'CC BY 4.0',
    source: 'https://doi.org/10.5281/zenodo.7670326',
  },
  {
    id: 'rust-leaf',
    title: 'Hemileia vastatrix - coffee leaf rust',
    author: 'Smartse',
    license: 'CC BY-SA 3.0',
    source: 'https://commons.wikimedia.org/wiki/File:Hemileia_vastatrix_-_coffee_leaf_rust.jpg',
  },
];
