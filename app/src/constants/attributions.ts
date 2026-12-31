import { FEATURES, type FeatureName } from './features';
import rawLicenses from './generated/licenses.json';
import { PHOTO_CREDITS, type PhotoCredit } from './photoCredits';

export interface FontAttribution {
  readonly id: string;
  readonly name: string;
  readonly notice: string;
  readonly license: string;
  readonly url: string;
  readonly licenseText: string;
}

export interface IconAttribution {
  readonly id: string;
  readonly name: string;
  readonly author: string;
  readonly license: string;
  readonly url?: string;
  readonly licenseText: string;
}

export interface PhotoAttribution extends PhotoCredit {
  readonly modifications: string;
}

export interface ModelAttribution {
  readonly id: string;
  readonly name: string;
  readonly copyright: string;
  readonly license: string;
  readonly url: string;
  readonly modifications: string;
  readonly licenseText: string;
}

export interface DatasetAttribution {
  readonly id: string;
  readonly name: string;
  readonly crop: 'coffee' | 'cacao' | 'banana';
  readonly authors: string;
  readonly license: string;
  readonly url: string;
  readonly licenseUrl?: string;
  readonly modifications: string;
}

export interface ServiceAttribution {
  readonly id: string;
  readonly name: string;
  readonly attribution: string;
  readonly license: string;
  readonly url?: string;
  readonly licenseUrl?: string;
  readonly feature: FeatureName;
}

export interface GeneratedPackageLicense {
  readonly name: string;
  readonly version: string;
  readonly license: string;
  readonly author: string | null;
  readonly url: string | null;
  readonly licenseTextId: string;
}

export interface GeneratedLicensesBundle {
  readonly packages: readonly GeneratedPackageLicense[];
  readonly licenseTexts: Readonly<Record<string, string>>;
  readonly missingText: readonly string[];
}

/**
 * Verbatim SIL Open Font License 1.1 text bundled from `app/assets/fonts/OFL-*.txt`.
 */
export const SIL_OFL_1_1_TEXT = `This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
https://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.`;

const MIT_LICENSE_BODY = `Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

/** Bundled static font attributions sourced from `app/assets/fonts/OFL-*.txt`. */
export const FONT_ATTRIBUTIONS: readonly FontAttribution[] = [
  {
    id: 'font-bricolage-grotesque',
    name: 'Bricolage Grotesque',
    notice:
      'Copyright 2022 The Bricolage Grotesque Project Authors (https://github.com/ateliertriay/bricolage)',
    license: 'OFL-1.1',
    url: 'https://github.com/ateliertriay/bricolage',
    licenseText: `Copyright 2022 The Bricolage Grotesque Project Authors (https://github.com/ateliertriay/bricolage)\n\n${SIL_OFL_1_1_TEXT}`,
  },
  {
    id: 'font-figtree',
    name: 'Figtree',
    notice: 'Copyright 2022 The Figtree Project Authors (https://github.com/erikdkennedy/figtree)',
    license: 'OFL-1.1',
    url: 'https://github.com/erikdkennedy/figtree',
    licenseText: `Copyright 2022 The Figtree Project Authors (https://github.com/erikdkennedy/figtree)\n\n${SIL_OFL_1_1_TEXT}`,
  },
  {
    id: 'font-fraunces',
    name: 'Fraunces',
    notice:
      'Copyright 2018 The Fraunces Project Authors (https://github.com/undercasetype/Fraunces)',
    license: 'OFL-1.1',
    url: 'https://github.com/undercasetype/Fraunces',
    licenseText: `Copyright 2018 The Fraunces Project Authors (https://github.com/undercasetype/Fraunces)\n\n${SIL_OFL_1_1_TEXT}`,
  },
];

/** Icon sets and brand glyphs bundled in the app. */
export const ICON_ATTRIBUTIONS: readonly IconAttribution[] = [
  {
    id: 'icons-expo-vector-icons',
    name: '@expo/vector-icons (MaterialCommunityIcons)',
    author: 'Joel Arvidsson; 650 Industries',
    license: 'MIT',
    url: 'https://expo.github.io/vector-icons',
    licenseText: `The MIT License (MIT)\n\nCopyright (c) 2015 Joel Arvidsson\nCopyright (c) 2020 650 Industries\n\n${MIT_LICENSE_BODY}`,
  },
  {
    id: 'icons-healthycropping-brand',
    name: 'HealthyCropping brand & crop glyphs',
    author: 'Jefferson Abarca (@JAbarca74) and Keylor Pineda (@keylorpineda)',
    license: 'MIT',
    licenseText: `MIT License\n\nCopyright (c) 2026 Jefferson Abarca and Keylor Pineda\n\n${MIT_LICENSE_BODY}`,
  },
];

/** Crop and specimen photos reusing `PHOTO_CREDITS` and notes from `app/assets/images/crops/ATTRIBUTION.md`. */
export const PHOTO_ATTRIBUTIONS: readonly PhotoAttribution[] = PHOTO_CREDITS.map((credit) => ({
  ...credit,
  modifications:
    credit.id === 'coffee'
      ? 'Cropped, resized (longest edge 720 px) and recompressed as JPEG.'
      : credit.id === 'rust-leaf'
        ? 'Resized (longest edge 720 px) and recompressed as JPEG. The blurry example image is a resized and artificially blurred (Gaussian blur, radius 9) derivative under CC BY-SA 3.0.'
        : 'Resized (longest edge 720 px) and recompressed as JPEG.',
}));

/** Pretrained third-party models bundled in the app. */
export const MODEL_ATTRIBUTIONS: readonly ModelAttribution[] = [
  {
    id: 'model-tinyclip-vit-8m-16',
    name: 'TinyCLIP ViT-8M/16 (Text-3M, YFCC15M)',
    copyright: 'Copyright (c) Microsoft Corporation',
    license: 'MIT',
    url: 'https://github.com/microsoft/Cream/tree/main/TinyCLIP',
    modifications: 'Converted to TensorFlow Lite with fixed text descriptions.',
    licenseText: `MIT License\n\nCopyright (c) Microsoft Corporation\n\n${MIT_LICENSE_BODY}`,
  },
];

/**
 * Six training datasets from `docs/DATASETS.md` with verified licenses, links,
 * and processing notes (all training images were resized; only two example photos ship with the app).
 */
export const DATASET_ATTRIBUTIONS: readonly DatasetAttribution[] = [
  {
    id: 'dataset-rocole',
    name: 'RoCoLe',
    crop: 'coffee',
    authors: 'Parraga-Alava, J., Cusme, K., Loor, A., & Santander, E. (2019)',
    license: 'CC BY 4.0',
    url: 'https://doi.org/10.17632/c5yvn32dzg.2',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    modifications:
      'Photos were EXIF-transposed and resized to 224x224 RGB for model training; original images are not redistributed.',
  },
  {
    id: 'dataset-bracol',
    name: 'BRACOL',
    crop: 'coffee',
    authors: 'Krohling, R. A., Esgario, J. G. M., & Ventura, J. A. (2019)',
    license: 'CC BY 4.0',
    url: 'https://doi.org/10.17632/yy2k5y8mxg.1',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    modifications:
      'Whole-leaf photos were EXIF-transposed and resized to 224x224 RGB for model training. One cropped and resized photo is shown in the app as an example; the rest are not redistributed.',
  },
  {
    id: 'dataset-cocoa-monilia',
    name: 'CocoaMoniliaDataSet',
    crop: 'cacao',
    authors:
      'Alvarado Molina, J. F., Restrepo-Arias, J. F., Velásquez, D., Branch Bedoya, J. W., & Maiza, M. (2025)',
    license: 'CC BY 4.0',
    url: 'https://doi.org/10.5281/zenodo.17156051',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    modifications:
      'Photos were EXIF-transposed and resized to 224x224 RGB for model training; original images are not redistributed.',
  },
  {
    id: 'dataset-unab-cacao',
    name: 'UNAB Cocoa Diseases',
    crop: 'cacao',
    authors:
      'Heredia Gómez, J. F., & Serrano, S. (2020), Universidad Autónoma de Bucaramanga (UNAB)',
    license: 'ODbL v1.0 / © Original Authors',
    url: 'https://www.kaggle.com/datasets/serranosebas/enfermedades-cacao-yolov4',
    licenseUrl: 'https://opendatacommons.org/licenses/odbl/1.0/',
    modifications:
      'Pods were cropped from labeled YOLOv4 bounding boxes and resized to 224x224 RGB for model training; original images are not redistributed.',
  },
  {
    id: 'dataset-banana-tanzania',
    name: 'Banana Leaves Imagery (Banana Imagery Dataset - Tanzania)',
    crop: 'banana',
    authors: 'Mduma, N., & Elinisa, C. (2023)',
    license: 'CC BY 4.0',
    url: 'https://doi.org/10.5281/zenodo.7670326',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    modifications:
      'Photos were EXIF-transposed and resized to 224x224 RGB for model training. One resized photo is shown in the app as an example; the rest are not redistributed.',
  },
  {
    id: 'dataset-bananalsd',
    name: 'BananaLSD',
    crop: 'banana',
    authors:
      'Arman, S. E., Bhuiyan, M. A. B., Abdullah, H. M., Islam, S., Chowdhury, T. T., & Hossain, M. A. (2023)',
    license: 'CC BY 4.0',
    url: 'https://doi.org/10.17632/9tb7k297ff.1',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    modifications:
      'OriginalSet photos were EXIF-transposed and resized to 224x224 RGB for model training; original images are not redistributed.',
  },
];

/**
 * External data-service attributions gated by compile-time feature switches.
 * OSM, Copernicus Sentinel-2, and Open-Meteo are included only when their switch is ON.
 */
export function getServiceAttributions(): ServiceAttribution[] {
  const items: ServiceAttribution[] = [];

  if (FEATURES.onlineMapTiles) {
    items.push({
      id: 'service-osm',
      name: 'OpenStreetMap',
      attribution: '© OpenStreetMap contributors',
      license: 'ODbL',
      url: 'https://www.openstreetmap.org/copyright',
      feature: 'onlineMapTiles',
    });
  }

  if (FEATURES.ndvi) {
    items.push({
      id: 'service-copernicus',
      name: 'Copernicus Sentinel-2',
      attribution:
        'Contains modified Copernicus Sentinel data, processed with Google Earth Engine.',
      license: 'COPERNICUS/S2_SR_HARMONIZED',
      feature: 'ndvi',
    });
  }

  if (FEATURES.weather) {
    items.push({
      id: 'service-open-meteo',
      name: 'Open-Meteo',
      attribution: 'Weather data by Open-Meteo.com (CC BY 4.0)',
      license: 'CC BY 4.0',
      url: 'https://open-meteo.com/',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
      feature: 'weather',
    });
  }

  return items;
}

export const PACKAGE_LICENSES: GeneratedLicensesBundle = rawLicenses as GeneratedLicensesBundle;

/** Resolves the bundled full license text for a generated package entry. */
export function getPackageLicenseText(pkg: GeneratedPackageLicense): string {
  return PACKAGE_LICENSES.licenseTexts[pkg.licenseTextId] ?? pkg.license;
}
