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
    title: 'Coffea arabica-fruit and leaves-Enchanting Floral Gardens of Kula-Maui',
    author: 'Forest and Kim Starr',
    license: 'CC BY 2.0',
    source:
      'https://commons.wikimedia.org/wiki/File:Coffea_arabica-fruit_and_leaves-Enchanting_Floral_Gardens_of_Kula-Maui.jpg',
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
    title: 'Banana leaf green',
    author: 'Jon Sullivan',
    license: 'Public domain',
    source: 'https://commons.wikimedia.org/wiki/File:Banana_leaf_green.jpg',
  },
  {
    id: 'rust-leaf',
    title: 'Hemileia vastatrix - coffee leaf rust',
    author: 'Smartse',
    license: 'CC BY-SA 3.0',
    source: 'https://commons.wikimedia.org/wiki/File:Hemileia_vastatrix_-_coffee_leaf_rust.jpg',
  },
];
