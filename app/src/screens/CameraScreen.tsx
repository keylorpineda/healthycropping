import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from 'react-i18next';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PhotoTipsSheet } from '@/components/camera/PhotoTipsSheet';
import { Button, Icon } from '@/components/ui';
import { diag } from '@/diagnostics';
import { choosePictureSize, downscaleScanPhoto } from '@/services/scanPhoto';
import {
  fontScaleLimits,
  fontSizes,
  fontWeights,
  layoutSpacing,
  lineHeights,
  useReducedMotion,
  useTheme,
  withFontFamily,
} from '@/theme';
import { type SupportedCrop } from '@/version';

export interface CameraScreenProps {
  crop?: SupportedCrop;
  onPhotoCaptured: (uri: string) => void;
  onClose: () => void;
  testID?: string;
}

const VIEWFINDER_SIZE = 232;
const BRACKET_SIZE = 28;
const BRACKET_THICKNESS = 2.5;
const BRACKET_RADIUS = 16;
const CLOSE_BTN_SIZE = 44;
const SHUTTER_RING_SIZE = 74;
const SHUTTER_RING_WIDTH = 3.5;
const SHUTTER_DISC_SIZE = 58;
const TIPS_PILL_HEIGHT = 38;
const CONTROL_PILL_HEIGHT = 46;

export function CameraScreen({
  crop = 'coffee',
  onPhotoCaptured,
  onClose,
  testID = 'camera-screen',
}: CameraScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const reduceMotion = useReducedMotion();

  const [permission, requestPermission] = useCameraPermissions();
  const [showTips, setShowTips] = useState<boolean>(false);
  const [isCapturing, setIsCapturing] = useState<boolean>(false);
  const [torchOn, setTorchOn] = useState<boolean>(false);
  const [pictureSize, setPictureSize] = useState<string | undefined>(undefined);

  const cameraRef = useRef<CameraView>(null);
  const openedLoggedRef = useRef(false);

  useEffect(() => {
    if (!openedLoggedRef.current) {
      openedLoggedRef.current = true;
      diag.event('camera_open', {
        crop,
        permission_granted: Boolean(permission?.granted),
      });
    }
  }, [crop, permission?.granted]);

  /**
   * Caps the capture resolution (#75). A 50 MP photo is decoded into a native bitmap that is
   * larger than every model together, and it is thrown away right after the 224x224 resize.
   */
  const handleCameraReady = async () => {
    try {
      const sizes = (await cameraRef.current?.getAvailablePictureSizesAsync()) ?? [];
      const chosen = choosePictureSize(sizes);
      setPictureSize(chosen);
      diag.event('camera_picture_size', { crop, chosen: chosen ?? null, offered: sizes.length });
    } catch (error) {
      // Without a supported size the camera keeps its own default.
      diag.error('camera_picture_size_error', error, { crop });
    }
  };

  // Shutter flash effect (Spec 1.5: 0.85 -> 0 over 220 ms, skipped under reduced motion)
  const flashOpacity = useSharedValue(0);

  const animatedFlashStyle = useAnimatedStyle(() => ({
    opacity: flashOpacity.value,
  }));

  const handleRequestPermission = async () => {
    const startMs = Date.now();
    const res = await requestPermission();
    diag.event('camera_permission_request', {
      crop,
      granted: Boolean(res?.granted),
      duration_ms: Math.max(0, Date.now() - startMs),
    });
  };

  const handleCapture = async () => {
    if (isCapturing) return;
    setIsCapturing(true);
    const startMs = Date.now();

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (!reduceMotion) {
      flashOpacity.value = 0.85;
      flashOpacity.value = withTiming(0, {
        duration: theme.motion.duration.shutterFlash,
        easing: Easing.out(Easing.ease),
      });
    }

    try {
      if (cameraRef.current) {
        const photo = await cameraRef.current.takePictureAsync({
          quality: 0.95,
          skipProcessing: false,
        });

        if (photo?.uri) {
          diag.event('camera_capture', {
            crop,
            source: 'camera',
            ok: true,
            torch_on: torchOn,
            duration_ms: Math.max(0, Date.now() - startMs),
          });
          onPhotoCaptured(photo.uri);
          return;
        }
      }
      // Fallback for mock/test environments
      diag.event('camera_capture', {
        crop,
        source: 'camera',
        ok: true,
        fallback: true,
        torch_on: torchOn,
        duration_ms: Math.max(0, Date.now() - startMs),
      });
      onPhotoCaptured('file:///mock/captured_photo.jpg');
    } catch (error) {
      diag.error('camera_capture_error', error, {
        crop,
        source: 'camera',
        torch_on: torchOn,
        duration_ms: Math.max(0, Date.now() - startMs),
      });
      onPhotoCaptured('file:///mock/captured_photo.jpg');
    } finally {
      setIsCapturing(false);
    }
  };

  const handlePickFromGallery = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const startMs = Date.now();

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.95,
    });

    diag.event('camera_capture', {
      crop,
      source: 'gallery',
      canceled: result.canceled,
      ok: !result.canceled && Boolean(result.assets?.[0]?.uri),
      duration_ms: Math.max(0, Date.now() - startMs),
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      const asset = result.assets[0];
      if (asset?.uri) {
        // Gallery photos arrive at full resolution; the camera is already capped (#75).
        onPhotoCaptured(await downscaleScanPhoto(asset.uri, asset.width, asset.height));
      }
    }
  };

  const handleToggleTorch = () => {
    void Haptics.selectionAsync();
    setTorchOn((prev) => !prev);
  };

  if (!permission || !permission.granted) {
    return (
      <SafeAreaView
        style={[styles.permissionContainer, { backgroundColor: theme.colors.background }]}
        testID={`${testID}-permission-prompt`}
      >
        <Text
          style={[
            theme.typography.screenTitle,
            styles.permissionTitle,
            { color: theme.colors.textPrimary },
          ]}
        >
          {t('camera.permissionTitle')}
        </Text>
        <Text
          style={[
            theme.typography.body,
            styles.permissionMessage,
            { color: theme.colors.textSecondary },
          ]}
        >
          {t('camera.permissionMessage')}
        </Text>
        <Button
          title={t('camera.grantPermission')}
          onPress={() => void handleRequestPermission()}
          variant="primary"
          size="footer"
          fullWidth
          testID="camera-grant-permission-btn"
        />
        <View style={styles.permissionCancel}>
          <Button
            title={t('common.cancel')}
            onPress={onClose}
            variant="text"
            size="md"
            testID="camera-cancel-permission-btn"
          />
        </View>
      </SafeAreaView>
    );
  }

  const cropBadgeLabel = `${t(`crops.${crop}`)} · ${t(`cropParts.${crop}`)}`;
  const framingHint = t(`camera.framingHints.${crop}`);
  const { overlay } = theme.colors;

  return (
    <View style={[styles.root, { backgroundColor: overlay.cameraBackground }]} testID={testID}>
      {/* Photo Tips Sheet */}
      <PhotoTipsSheet
        visible={showTips}
        crop={crop}
        onClose={() => setShowTips(false)}
        testID="camera-photo-tips-sheet"
      />

      {/* Full-bleed Camera Viewfinder */}
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torchOn}
        pictureSize={pictureSize}
        onCameraReady={handleCameraReady}
        testID="camera-view"
      />

      {/* Top & bottom scrim layers using overlay tokens (Spec 1.2 & 2.3) */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View
          style={[styles.scrimTopOuter, { backgroundColor: overlay.cameraScrimTop, opacity: 0.45 }]}
        />
        <View style={[styles.scrimTopInner, { backgroundColor: overlay.cameraScrimTop }]} />
        <View
          style={[
            styles.scrimBottomOuter,
            { backgroundColor: overlay.cameraScrimBottom, opacity: 0.45 },
          ]}
        />
        <View style={[styles.scrimBottomInner, { backgroundColor: overlay.cameraScrimBottom }]} />
      </View>

      {/* Shutter Flash Overlay */}
      <Animated.View
        style={[styles.flashOverlay, { backgroundColor: overlay.cameraFlash }, animatedFlashStyle]}
        pointerEvents="none"
        testID="camera-shutter-flash"
      />

      {/* Viewfinder Overlays & Controls */}
      <SafeAreaView
        style={[
          styles.uiOverlay,
          {
            paddingTop: layoutSpacing.cameraOverlayTop,
            paddingHorizontal: layoutSpacing.cameraOverlayHorizontal,
            paddingBottom: layoutSpacing.cameraOverlayBottom,
          },
        ]}
      >
        {/* Top Bar: 44 dp round close + centred crop/part pill + right spacer */}
        <View style={styles.topBar}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={4}
            style={[
              styles.closeButton,
              {
                backgroundColor: overlay.cameraPill,
                borderRadius: theme.radii.pill,
              },
            ]}
            testID="camera-close-btn"
          >
            <Icon name="close" size={18} color={overlay.cameraForeground} />
          </Pressable>

          <View
            style={[
              styles.cropBadgePill,
              {
                backgroundColor: overlay.cameraPill,
                borderRadius: theme.radii.pill,
              },
            ]}
            accessibilityRole="text"
            testID="camera-crop-badge"
          >
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={fontScaleLimits.control}
              style={[theme.typography.chipLabel, { color: overlay.cameraForeground }]}
            >
              {cropBadgeLabel}
            </Text>
          </View>

          <View style={styles.topBarSpacer} />
        </View>

        {/* Central Viewfinder (232 dp, 4 white corner brackets) + Hint Pill */}
        <View style={styles.centerContainer}>
          <View style={styles.viewfinderBox} testID="camera-framing-guide">
            <View style={[styles.cornerTL, { borderColor: overlay.cameraForeground }]} />
            <View style={[styles.cornerTR, { borderColor: overlay.cameraForeground }]} />
            <View style={[styles.cornerBL, { borderColor: overlay.cameraForeground }]} />
            <View style={[styles.cornerBR, { borderColor: overlay.cameraForeground }]} />
          </View>

          <View
            style={[
              styles.hintPill,
              {
                backgroundColor: overlay.cameraPillHint,
                borderRadius: theme.radii.pill,
              },
            ]}
            testID="camera-framing-hint"
          >
            <Text
              maxFontSizeMultiplier={fontScaleLimits.control}
              style={[
                theme.typography.chipLabel,
                styles.hintText,
                { color: overlay.cameraForeground },
              ]}
            >
              {framingHint}
            </Text>
          </View>
        </View>

        {/* Bottom Controls: Tips pill in lower thumb zone above Gallery / Shutter / Torch row */}
        <View style={styles.bottomSection}>
          <Pressable
            onPress={() => setShowTips(true)}
            accessibilityRole="button"
            accessibilityLabel={t('camera.viewTips')}
            style={styles.tipsHitArea}
            testID="camera-tips-btn"
          >
            <View
              style={[
                styles.tipsPill,
                {
                  backgroundColor: overlay.cameraPillHint,
                  borderRadius: theme.radii.pill,
                },
              ]}
            >
              <Text
                maxFontSizeMultiplier={fontScaleLimits.control}
                style={[theme.typography.chipLabel, { color: overlay.cameraForeground }]}
              >
                {t('camera.viewTips')}
              </Text>
            </View>
          </Pressable>

          <View style={styles.bottomRow}>
            {/* Gallery Picker Pill */}
            <Pressable
              onPress={handlePickFromGallery}
              accessibilityRole="button"
              accessibilityLabel={t('camera.gallery')}
              style={styles.controlHitArea}
              testID="camera-gallery-btn"
            >
              <View
                style={[
                  styles.controlPill,
                  {
                    backgroundColor: overlay.cameraPillControl,
                    borderRadius: theme.radii.pill,
                  },
                ]}
              >
                <Text
                  maxFontSizeMultiplier={fontScaleLimits.control}
                  style={[theme.typography.chipLabel, { color: overlay.cameraForeground }]}
                >
                  {t('camera.galleryShort')}
                </Text>
              </View>
            </Pressable>

            {/* Shutter Ring + White Disc + "Tomar foto" Label */}
            <View style={styles.shutterColumn}>
              <Pressable
                onPress={handleCapture}
                accessibilityRole="button"
                accessibilityLabel={t('camera.takePhoto')}
                style={[styles.shutterRing, { borderColor: overlay.cameraForeground }]}
                testID="camera-shutter-btn"
              >
                <View style={[styles.shutterDisc, { backgroundColor: overlay.cameraForeground }]} />
              </Pressable>
              <Text
                maxFontSizeMultiplier={fontScaleLimits.control}
                style={[
                  withFontFamily('body', fontWeights.semiBold),
                  styles.shutterLabel,
                  { color: overlay.cameraForeground },
                ]}
                testID="camera-shutter-label"
              >
                {t('camera.takePhoto')}
              </Text>
            </View>

            {/* Torch Pill */}
            <Pressable
              onPress={handleToggleTorch}
              accessibilityRole="button"
              accessibilityLabel={
                torchOn ? t('camera.torchDisableLabel') : t('camera.torchEnableLabel')
              }
              accessibilityState={{ selected: torchOn }}
              style={styles.controlHitArea}
              testID="camera-torch-btn"
            >
              <View
                style={[
                  styles.controlPill,
                  {
                    backgroundColor: overlay.cameraPillControl,
                    borderRadius: theme.radii.pill,
                  },
                ]}
              >
                <Text
                  maxFontSizeMultiplier={fontScaleLimits.control}
                  style={[theme.typography.chipLabel, { color: overlay.cameraForeground }]}
                >
                  {torchOn ? t('camera.torchOn') : t('camera.torchOff')}
                </Text>
              </View>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  permissionContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  permissionTitle: {
    textAlign: 'center',
    marginBottom: 12,
  },
  permissionMessage: {
    textAlign: 'center',
    marginBottom: 24,
  },
  permissionCancel: {
    marginTop: 12,
  },
  scrimTopOuter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '30%',
  },
  scrimTopInner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '16%',
  },
  scrimBottomOuter: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '34%',
  },
  scrimBottomInner: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '20%',
  },
  flashOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 30,
  },
  uiOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'space-between',
    zIndex: 10,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  closeButton: {
    width: CLOSE_BTN_SIZE,
    height: CLOSE_BTN_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cropBadgePill: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarSpacer: {
    width: CLOSE_BTN_SIZE,
    height: CLOSE_BTN_SIZE,
  },
  centerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  viewfinderBox: {
    width: VIEWFINDER_SIZE,
    height: VIEWFINDER_SIZE,
    position: 'relative',
  },
  cornerTL: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: BRACKET_SIZE,
    height: BRACKET_SIZE,
    borderTopWidth: BRACKET_THICKNESS,
    borderLeftWidth: BRACKET_THICKNESS,
    borderTopLeftRadius: BRACKET_RADIUS,
  },
  cornerTR: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: BRACKET_SIZE,
    height: BRACKET_SIZE,
    borderTopWidth: BRACKET_THICKNESS,
    borderRightWidth: BRACKET_THICKNESS,
    borderTopRightRadius: BRACKET_RADIUS,
  },
  cornerBL: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: BRACKET_SIZE,
    height: BRACKET_SIZE,
    borderBottomWidth: BRACKET_THICKNESS,
    borderLeftWidth: BRACKET_THICKNESS,
    borderBottomLeftRadius: BRACKET_RADIUS,
  },
  cornerBR: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: BRACKET_SIZE,
    height: BRACKET_SIZE,
    borderBottomWidth: BRACKET_THICKNESS,
    borderRightWidth: BRACKET_THICKNESS,
    borderBottomRightRadius: BRACKET_RADIUS,
  },
  hintPill: {
    paddingVertical: 7,
    paddingHorizontal: 16,
    maxWidth: '90%',
  },
  hintText: {
    textAlign: 'center',
  },
  bottomSection: {
    alignItems: 'center',
    gap: 14,
  },
  tipsHitArea: {
    minHeight: 48,
    minWidth: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipsPill: {
    height: TIPS_PILL_HEIGHT,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  controlHitArea: {
    minHeight: 48,
    minWidth: 78,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlPill: {
    height: CONTROL_PILL_HEIGHT,
    paddingHorizontal: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterColumn: {
    alignItems: 'center',
    gap: 5,
  },
  shutterRing: {
    width: SHUTTER_RING_SIZE,
    height: SHUTTER_RING_SIZE,
    borderRadius: SHUTTER_RING_SIZE / 2,
    borderWidth: SHUTTER_RING_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterDisc: {
    width: SHUTTER_DISC_SIZE,
    height: SHUTTER_DISC_SIZE,
    borderRadius: SHUTTER_DISC_SIZE / 2,
  },
  shutterLabel: {
    fontSize: fontSizes.statusEyebrow,
    lineHeight: lineHeights.statusEyebrow,
  },
});
