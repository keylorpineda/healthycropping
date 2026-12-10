# Field Testing Guide

How to test the HealthyCropping Android build on a real phone before the `v1.0.0` release. Each section maps to a GitHub issue labeled `type: test` in milestone `v1.0.0 — Field Validation & Release`.

## 0. Known blocker

The banana model (`banana_v0.1.0_fp16.tflite`) is not in the `models-v0.1.0` pre-release yet. Without it, test coffee and cacao only. Download the weights with `gh release download models-v0.1.0` and place each file in `ml/models/<crop>/`.

## 1. Build the test APK (Windows)

Requirements: JDK 17 (`JAVA_HOME`), Android SDK with `adb` on `PATH`, Node and pnpm (`corepack`). Start from an up-to-date `develop`.

```powershell
git switch develop; git pull
corepack pnpm install
cd app
$env:EXPO_NO_METRO_WORKSPACE_ROOT = "1"
$env:HEALTHYCROPPING_REQUIRE_MODELS = "0"   # set to "1" once all three models exist
corepack pnpm exec expo prebuild --platform android --no-install --clean
cd android
.\gradlew assembleRelease -x lint -x test -PreactNativeArchitectures=arm64-v8a,armeabi-v7a
```

Output: `app/android/app/build/outputs/apk/release/app-release.apk`. Note its size.

If `corepack pnpm` fails with a deps-status error, call the binaries in `../node_modules/.bin/` directly.

## 2. Install on the phone

1. Enable Developer options and USB debugging, connect with a data cable, accept the USB debugging prompt.
2. `adb devices` must list the phone as `device`.
3. `adb install -r app/android/app/build/outputs/apk/release/app-release.apk`
4. Turn on airplane mode, then open the app. It must reach onboarding or home without Metro or network.

## 3. Read the diagnostics

The app records timings, errors and device state to local JSONL files. Nothing leaves the phone unless you export it. No coordinates, tokens, emails, farm names or photo content are stored.

- Live: `adb logcat -c` then `adb logcat -s ReactNativeJS:V | findstr HCDIAG`
- Export from the app: Settings, About, tap the version 5 times, then use Export logs (share sheet). The same hidden block has the record toggle and Delete logs.
- Save logcat: `adb logcat -d -s ReactNativeJS:V *:E > logcat.txt`

## 4. Test scenarios

Run in airplane mode unless stated.

| # | Scenario | Expected |
|---|----------|----------|
| 1 | Install and cold start | Reaches onboarding or home, no crash |
| 2 | Scan coffee and banana photos | Result with class, severity, confidence, latency |
| 3 | Bad photos (blur, backlight) | Low-confidence screen asks to retake, no false certainty |
| 4 | Export logs | Share sheet opens, file contains session and scan events |
| 5 | Force-close then reopen | Next session logs `previous_session_crash_suspected` |
| 6 | Reconnect to network | Sync and RAG explanation complete, errors logged if not |
| 7 | Light and dark themes | All screens readable, tap targets at least 48 dp |
| 8 | 10 consecutive scans per crop (cold, then hot) | Latency target below 300 ms for `modelRunMs`; record RAM |

Memory after several scans: `adb shell dumpsys meminfo com.keylorpineda.healthycropping`. Targets: under 250 MB RAM, APK under 80 MB (ARM only).

Screenshots: `adb exec-out screencap -p > capture.png`

## 5. Field day checklist

Before leaving:
- Phone charged, more than 1 GB free, APK installed, airplane mode on, brightness high.
- Copy `docs/field_validation/results_template.csv`, one row per photo.
- Decide each plant's real condition before photographing (ideally confirmed by an agronomist).

Per crop and per condition (healthy, diseased, doubtful):
- Follow the in-app photo tips.
- Vary light: shade, direct sun, overcast, wet leaf. Note it in the sheet.
- Include deliberately bad photos to calibrate low confidence.
- Write down what the screen showed: result, confidence, time, whether it asked for a retake.

## 6. After the test

1. Export logs from the app and save logcat.
2. Fill the results table in `docs/FIELD_VALIDATION.md`.
3. Open an issue for each defect found, with the log lines and steps to reproduce.
4. Record benchmark numbers in `docs/DEVLOG.md`.

## 7. Known risks to watch

- `expo-sharing` is a new native dependency: confirm the export share sheet works on the device.
- The log flush rewrites the active file instead of appending.
- Errors thrown by the theme provider bypass the error boundary and appear only through the global handler.
- Per-screen error attribution in any analysis is inferred from the last opened screen.
