import { OfflineManager } from '@maplibre/maplibre-react-native';

import { FEATURES } from '@/constants/features';

/**
 * MapLibre style definitions for the plot map (#41, #220).
 *
 * When `FEATURES.onlineMapTiles` is enabled, OpenStreetMap raster tiles are loaded and
 * cached via MapLibre's ambient cache (never bulk-prefetched per OSM tile usage policy).
 * When disabled, a local solid-background style is used with zero remote URLs, glyphs,
 * sprites, or tile cache configuration.
 */
export const OSM_ATTRIBUTION = '© OpenStreetMap contributors';

export const OSM_STYLE = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution: OSM_ATTRIBUTION,
    },
  },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
} as const;

export interface OfflineMapStyle {
  readonly version: 8;
  readonly sources: Record<string, never>;
  readonly layers: readonly [
    {
      readonly id: 'background';
      readonly type: 'background';
      readonly paint: {
        readonly 'background-color': string;
      };
    },
  ];
}

/**
 * Builds a purely local MapLibre v8 style with a solid background color from the active
 * theme (light or dark) and zero remote sources, tiles, glyphs, or sprites.
 */
export function createOfflineMapStyle(backgroundColor: string): OfflineMapStyle {
  return {
    version: 8,
    sources: {},
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: {
          'background-color': backgroundColor,
        },
      },
    ],
  };
}

/** Room for the tiles of a few farms at field zoom levels. */
export const AMBIENT_CACHE_BYTES = 64 * 1024 * 1024;

/** Costa Rica, the first market; used when a plot has no point or boundary yet. */
export const DEFAULT_CENTER: [number, number] = [-84.1, 9.9];
export const DEFAULT_ZOOM = 7;
export const PLOT_ZOOM = 16;

let cacheConfigured: Promise<void> | null = null;

/** Sets the ambient tile cache size once per app run when online map tiles are enabled. */
export function configureTileCache(): Promise<void> {
  if (!FEATURES.onlineMapTiles) {
    return Promise.resolve();
  }
  if (!cacheConfigured) {
    cacheConfigured = OfflineManager.setMaximumAmbientCacheSize(AMBIENT_CACHE_BYTES).catch(
      () => undefined,
    );
  }
  return cacheConfigured;
}

/** Resets cached tile-cache initialization promise for unit tests. */
export function resetTileCacheForTests(): void {
  cacheConfigured = null;
}
