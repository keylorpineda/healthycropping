import { loadTensorflowModel, type TensorflowModel } from 'react-native-fast-tflite';

import { diag } from '@/diagnostics';
import { formatModelVersion, getModelResourceName } from './registry';
import { type BaseModelRegistry } from './types';

/**
 * Model source for `react-native-fast-tflite`. A value without `://` is resolved on Android
 * as a raw resource name, which `app/plugins/withTfliteModels.js` bundles at prebuild.
 */
export function getModelSource(registry: Pick<BaseModelRegistry, 'model_file'>): { url: string } {
  return { url: getModelResourceName(registry) };
}

/**
 * Loaded interpreters keyed by registry `crop` key (crop models and `photo_gate`). Loading a
 * multi-MB model on every scan cost hundreds of milliseconds on the emulator (#75); a failed
 * load is dropped so the next scan retries.
 */
const loadedModels = new Map<string, Promise<TensorflowModel>>();

export function loadCachedModel(
  registry: BaseModelRegistry,
  load: typeof loadTensorflowModel = loadTensorflowModel,
): Promise<TensorflowModel> {
  const key = registry.crop;
  const modelVersion = formatModelVersion(registry);
  const modelSha256 = typeof registry.model_sha256 === 'string' ? registry.model_sha256 : null;

  const cached = loadedModels.get(key);
  if (cached) {
    diag.event('model_loaded', {
      crop: key,
      model_version: modelVersion,
      model_sha256: modelSha256,
      cache_hit: true,
      duration_ms: 0,
    });
    return cached;
  }

  const loadStart = Date.now();
  const loading = load(getModelSource(registry));
  loadedModels.set(key, loading);
  loading.then(
    () => {
      diag.event('model_loaded', {
        crop: key,
        model_version: modelVersion,
        model_sha256: modelSha256,
        cache_hit: false,
        duration_ms: Math.max(0, Date.now() - loadStart),
      });
    },
    (error: unknown) => {
      loadedModels.delete(key);
      diag.error('model_load_error', error, {
        crop: key,
        model_version: modelVersion,
        model_sha256: modelSha256,
        duration_ms: Math.max(0, Date.now() - loadStart),
      });
    },
  );
  return loading;
}

/** Test-only: forget all loaded models (crops and photo gate). */
export function resetLoadedModelsForTests(): void {
  loadedModels.clear();
}
