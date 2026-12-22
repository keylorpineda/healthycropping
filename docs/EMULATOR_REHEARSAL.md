# Emulator Rehearsal (v1.0.0)

Dry run of the phone-dependent test issues on the Android emulator, done on 2026-12-22 so the real-phone session is faster and its commands are already proven.

> **This is NOT field validation.** Nothing here closes #184, #187, #188 or #75. Those issues need a real phone. Emulator numbers (latency, memory) say nothing about a phone: the emulator runs x86_64 on a PC CPU, with no GPU delegate and a virtual camera.

## Setup used

| Item | Value |
|------|-------|
| Emulator | AVD `HealthyCrop_Pixel` (Pixel 7, Android 15 / API 35, x86_64, 1080x2400, 4 GB RAM) |
| App | `com.keylorpineda.healthycropping` 1.0.0 (versionCode 100000), release build, x86_64 only, all 3 models bundled (coffee v0.1.0, cacao v0.1.1, banana v0.1.0), 69.5 MB |
| Source | `develop` at `32b2925` |
| Account / API | None. There is no `app/.env`, so sign-in, sync and the RAG explanation were NOT available |
| Photos | Dataset photos (RoCoLe, BRACOL, cocoa-monilia, UNAB) and generated photos from the launch video, pushed to `/sdcard/Pictures/hc/` and picked from the Gallery (the emulator camera is a virtual scene) |
| Connectivity | Airplane mode was ON for the whole session unless a section says otherwise |

Build used for the emulator (the phone needs the ARM build from `FIELD_TESTING.md` section 1 instead):

```powershell
cd app
$env:EXPO_NO_METRO_WORKSPACE_ROOT = "1"; $env:HEALTHYCROPPING_REQUIRE_MODELS = "1"; $env:CMAKE_VERSION = "3.31.6"
pnpm exec expo prebuild --platform android --no-install
git checkout -- package.json          # prebuild adds an "ios" script; revert it
cd android
.\gradlew assembleRelease -x lint -x test -PreactNativeArchitectures=x86_64
```

UI automation notes (Android 15 emulator): the Gallery button opens the system Photo Picker, then a crop screen (tap **CROP**) before the scan runs. `adb shell uiautomator dump` works on the release build, so buttons can be found by text instead of fixed coordinates. `adb shell run-as` does **not** work (release build is not debuggable), so files in the app sandbox cannot be pulled.

---

## #184 Field diagnostics logging and export

### What was tested

| Step | Result |
|------|--------|
| Live logcat: `adb logcat -s ReactNativeJS:V` | Works. `[HCDIAG] {json}` lines appear for `startup_*`, `session_start` (device model, Android 15, app 1.0.0, model versions and SHA-256, `net_connected:false`), `ml_inference`, `scan_rejected`, `screen_leave`, `app_background`, `js_stall`. |
| Hidden block: Settings, About, tap the version 5 times | Works. The *Diagnostics* card appears with the record switch, **Exportar registros** and **Borrar registros**. It hides again after leaving Settings, so repeat the 5 taps each time. |
| Export logs | The Android share sheet opened with `healthycropping-diagnostics-<epoch>.jsonl` ("Sharing 1 file"; targets were Quick Share, Drive, Gmail). The file content itself could not be opened (see below). |
| Force close, then reopen | The next session logged `previous_session_crash_suspected` (warn) with `prev_session_id`, `prev_last_event` and `prev_updated_at`, before its `session_start`. |
| Delete logs | Confirmation dialog (Cancelar / Eliminar), then "Registros borrados." Exporting right after shows "Todavía no hay registros para exportar." |
| Record switch off | The switch reads `checked=false` after toggling, and navigating between tabs produced **0** `[HCDIAG]` lines in logcat. Turning it back on resumed the lines (`screen_leave`, `app_background`). |

### Defects

None found.

### Not tested

- **Contents of the exported file.** `run-as` is unavailable and the emulator has no useful share target. The same JSON lines were read from logcat instead. On the phone, share the file to yourself (Drive, Gmail or WhatsApp) and open it.
- A real crash (native or JS). Only a force-stop was simulated; the marker logic is the same.

### Repeat on the phone

```powershell
adb logcat -c
adb logcat -s ReactNativeJS:V | findstr HCDIAG
```

1. Open the app, go to Settings, tap the version 5 times, press **Exportar registros**, send the file to yourself.
2. Force close: `adb shell am force-stop com.keylorpineda.healthycropping`, reopen, then check for the crash marker:
   ```powershell
   adb logcat -d -s ReactNativeJS:V | findstr previous_session_crash_suspected
   ```
3. Reveal the block again and try **Borrar registros** and the record switch.
4. Save a raw copy for the devlog: `adb logcat -d -s ReactNativeJS:V *:E > logcat.txt`

---

## #187 Offline scan, sync and explanation after reconnecting

### What was tested

Airplane mode on (`adb shell cmd connectivity airplane-mode enable`), three scans from the Gallery (coffee, cacao, banana), then airplane mode off (`... airplane-mode disable`) and Wi-Fi/cellular back.

| Check | Result |
|-------|--------|
| Scan works with no network | Yes. Coffee: leaf miner 90%, cacao: healthy 54% (below the 0.80 threshold, so it asks to retake), banana: black Sigatoka 100%. `ml_inference` logged `model_run_ms` 62 to 112 ms on the emulator. |
| Scans are saved offline | History showed 3 records, each with crop, class, severity, confidence and time. Rejected photos (too dark) are NOT saved, by design. |
| After reconnecting | The History still shows exactly **3** records, no duplicates, same order. Logcat recorded three `net_change` events (`cellular` not reachable, `cellular` reachable, `wifi` reachable). |
| Explanation card, no connection | The card shows "Las explicaciones no están disponibles en esta versión de la app." and logcat shows `rag_explanation` with `error_type: "notConfigured"`, `offline: false`. This is the "no API configured" path, **not** the offline path. |

### Defects

None found in what could be exercised.

### Not tested (and why)

- **Real sync.** There is no account and no `app/.env`, so sign-in and the push/pull sync never ran. Whether pending scans upload exactly once after reconnecting is **unverified**.
- **The RAG explanation with sources**, both online and its clear offline message ("You are offline. Connect to the internet to load the explanation; ..." in `en.json`, key `explanation.offline`). This build has no `EXPO_PUBLIC_API_URL`, so the app reports `notConfigured` before it checks connectivity. The offline message and the offline copy of a saved explanation need a build with the public API config (issue "Pass the public app configuration to the release build") and a signed-in user.
- Sync conflict handling, token refresh, and recovery from a connection that drops mid-request.

### Repeat on the phone

Use the release APK that includes the public API config and an account.

1. Airplane mode on: `adb shell cmd connectivity airplane-mode enable` (or the quick settings tile). Scan one photo of each crop, finish each, confirm History shows them.
2. Open a scan and read the "Explicación con fuentes oficiales" card. Expected: the clear offline message, not a spinner that never ends.
3. Airplane mode off: `adb shell cmd connectivity airplane-mode disable`. Wait 30 seconds, then:
   - Open the same scan, the explanation should load and then stay available offline.
   - History must keep the same number of records (no duplicates).
   - Check the account on the server side that each scan arrived once.
4. Evidence: `adb logcat -d -s ReactNativeJS:V | findstr "net_change rag_explanation sync"`.
