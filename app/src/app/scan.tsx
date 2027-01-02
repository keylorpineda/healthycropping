import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { AnalyzingOverlay } from '@/components/camera';
import { Toast } from '@/components/ui';
import { persistScanPhoto, plotsRepository, scansRepository } from '@/db';
import { diag } from '@/diagnostics';
import { getModelVersion, PHOTO_GATE_REGISTRY, runInference } from '@/ml';
import { type InferencePrediction } from '@/ml/types';
import { CameraScreen, PhotoRejectedScreen, ResultScreen } from '@/screens';
import { captureScanLocation, plotContaining } from '@/services/scanLocation';
import { overlay } from '@/theme';
import { type SupportedCrop } from '@/version';

function isUnderCacheDirectory(uri: string): boolean {
  const cacheDir = FileSystem.cacheDirectory;
  if (!cacheDir) {
    return false;
  }
  const prefix = cacheDir.endsWith('/') ? cacheDir : `${cacheDir}/`;
  if (!uri.startsWith(prefix) || uri.length <= prefix.length) {
    return false;
  }
  const relative = uri.slice(prefix.length);
  return !relative.split('/').includes('..');
}

function deleteCachedTempPhoto(uri: string): void {
  if (!isUnderCacheDirectory(uri)) {
    return;
  }
  void FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
}

export default function ScanScreen(): React.JSX.Element {
  const router = useRouter();
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ crop?: SupportedCrop }>();
  const crop: SupportedCrop = params.crop || 'coffee';

  const [status, setStatus] = useState<'camera' | 'analyzing' | 'result' | 'rejected'>('camera');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [prediction, setPrediction] = useState<InferencePrediction | null>(null);
  const [scanId, setScanId] = useState<string | null>(null);
  const [notice, setNotice] = useState<'captureFailed' | 'analysisFailed' | 'photoNotSaved' | null>(
    null,
  );
  const captureVersion = useRef(0);
  const pendingRejectedTempUri = useRef<string | null>(null);

  const cleanupRejectedTempPhoto = useCallback(() => {
    const uri = pendingRejectedTempUri.current;
    pendingRejectedTempUri.current = null;
    if (uri) {
      deleteCachedTempPhoto(uri);
    }
  }, []);

  useEffect(() => () => cleanupRejectedTempPhoto(), [cleanupRejectedTempPhoto]);

  const handlePhotoCaptured = async (uri: string) => {
    cleanupRejectedTempPhoto();
    const version = ++captureVersion.current;
    setImageUri(uri);
    setPrediction(null);
    setScanId(null);
    setStatus('analyzing');
    // Started alongside inference so a GPS fix does not delay the result (#77).
    const gpsStart = Date.now();
    const locating = captureScanLocation();

    try {
      const result = await runInference(uri, crop);
      // The user cancelled or retook while inference was running.
      if (version !== captureVersion.current) {
        if (result.rejected) {
          deleteCachedTempPhoto(uri);
        }
        return;
      }

      // Off-crop photo rejected by the on-device photo gate (#230): never persist, sync,
      // upload, ask for explanations, or keep a location.
      if (result.rejected) {
        pendingRejectedTempUri.current = uri;
        setPrediction(null);
        setScanId(null);
        setStatus('rejected');
        diag.event('scan_rejected', {
          crop,
          reason: result.reason,
          gate_score: result.gateScore,
          gate_threshold: result.gateThreshold ?? PHOTO_GATE_REGISTRY.thresholds[crop],
        });
        return;
      }

      setPrediction(result);
      setStatus('result');

      // The model's answer for an unusable photo means nothing, so it never reaches history (#198).
      if (result.qualityIssue) {
        diag.event('scan_rejected', { crop, quality_issue: result.qualityIssue });
        return;
      }

      // Copy the photo out of the volatile camera cache before persisting the scan
      let persistentUri = uri;
      const photoSaveStart = Date.now();
      let photoSavedOk = true;
      try {
        persistentUri = await persistScanPhoto(uri);
      } catch (error) {
        photoSavedOk = false;
        // The cache copy is wiped on the next launch, so history will show no photo for it.
        if (version === captureVersion.current) setNotice('photoNotSaved');
        console.error('Failed to persist scan photo', error);
      }
      diag.event('scan_photo_save', {
        crop,
        ok: photoSavedOk,
        duration_ms: Math.max(0, Date.now() - photoSaveStart),
      });

      // Opt-in point; a scan inside exactly one boundary of this crop is filed under that plot.
      const location = await locating;
      const gpsDurationMs = Math.max(0, Date.now() - gpsStart);
      const plot = location ? plotContaining(location, crop, plotsRepository.getAll()) : null;
      diag.event('scan_gps', {
        crop,
        gps_fix: location !== null,
        plot_matched: plot !== null,
        duration_ms: gpsDurationMs,
      });

      // Persist scan to SQLite offline database
      const dbSaveStart = Date.now();
      const scan = scansRepository.create({
        farm_id: plot?.farm_id ?? null,
        plot_id: plot?.id ?? null,
        latitude: location?.latitude ?? null,
        longitude: location?.longitude ?? null,
        crop,
        predicted_class: result.predictedClass,
        severity: result.severity,
        confidence: result.confidence,
        threshold: result.threshold,
        is_low_confidence: result.isLowConfidence,
        model_version: getModelVersion(crop),
        local_photo_uri: persistentUri,
        explanation_json: JSON.stringify({
          probabilities: result.probabilities,
          inferenceTimeMs: result.inferenceTimeMs,
          modelRunMs: result.modelRunMs,
        }),
      });
      diag.event('scan_db_save', {
        crop,
        scan_id: scan.id,
        farm_id: plot?.farm_id ?? null,
        plot_id: plot?.id ?? null,
        duration_ms: Math.max(0, Date.now() - dbSaveStart),
      });

      const top3 = Object.entries(result.probabilities)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([label, prob]) => ({ label, prob }));
      diag.event('scan_result', {
        scan_id: scan.id,
        crop,
        predicted_class: result.predictedClass,
        severity: result.severity,
        confidence: result.confidence,
        threshold: result.threshold,
        abstained: result.isLowConfidence,
        top3,
        inference_ms: result.inferenceTimeMs,
        model_run_ms: result.modelRunMs ?? null,
        gps_fix: location !== null,
        farm_id: plot?.farm_id ?? null,
        plot_id: plot?.id ?? null,
      });

      // A GPS fix can finish after a retake. Keep the saved scan, but never attach
      // its id to a newer result that is currently being shown.
      if (version === captureVersion.current) setScanId(scan.id);
    } catch (error) {
      diag.error('scan_pipeline_error', error, { crop });
      console.error('On-device inference failed', error);
      if (version === captureVersion.current) {
        setNotice('analysisFailed');
        setStatus('camera');
      }
    }
  };

  const handleRetake = () => {
    cleanupRejectedTempPhoto();
    if (status === 'analyzing') {
      diag.event('scan_result_action', {
        action: 'cancel_analyzing',
        crop,
        scan_id: scanId,
      });
    }
    captureVersion.current += 1;
    setImageUri(null);
    setPrediction(null);
    setScanId(null);
    setStatus('camera');
  };

  const handleDone = () => {
    cleanupRejectedTempPhoto();
    captureVersion.current += 1;
    router.back();
  };

  return (
    <View style={styles.container}>
      <Toast
        visible={notice !== null}
        message={notice ? t(`camera.${notice}`) : ''}
        variant={notice === 'photoNotSaved' ? 'warning' : 'error'}
        durationMs={4000}
        onDismiss={() => setNotice(null)}
        testID="scan-error-toast"
      />

      {status === 'camera' && (
        <CameraScreen
          crop={crop}
          onPhotoCaptured={handlePhotoCaptured}
          onCaptureFailed={() => setNotice('captureFailed')}
          onClose={() => router.back()}
          testID="scan-camera-screen"
        />
      )}

      {status === 'analyzing' && (
        <AnalyzingOverlay
          imageUri={imageUri ?? undefined}
          crop={crop}
          onCancel={handleRetake}
          testID="scan-analyzing-overlay"
        />
      )}

      {status === 'rejected' && imageUri && (
        <PhotoRejectedScreen
          crop={crop}
          imageUri={imageUri}
          onRetake={handleRetake}
          onBack={handleDone}
          testID="scan-rejected-screen"
        />
      )}

      {status === 'result' && prediction && imageUri && (
        <ResultScreen
          imageUri={imageUri}
          prediction={prediction}
          scanId={scanId}
          onRetake={handleRetake}
          onDone={handleDone}
          testID="scan-result-screen"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: overlay.cameraBackground,
  },
});
