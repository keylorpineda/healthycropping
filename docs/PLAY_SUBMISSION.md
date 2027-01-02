# Google Play Submission Guide (HealthyCropping v1.1.0)

This guide covers submitting the offline-only Android beta of **HealthyCropping** (`com.keylorpineda.healthycropping`, version `1.1.0`) to Google Play Console. Every copy-paste block below matches the current build with all five online switches in `app/src/constants/features.ts` set to OFF.

Target API level: **36** (Android 16), required for new apps starting August 31, 2026:
https://support.google.com/googleplay/android-developer/answer/11926878

---

## 1. Before you start

Complete all blocking items before uploading to a public or closed Play track:

- **Legal texts**: The controller, contact, date and governing law are filled in the four files of `docs/legal/` (`#259`). After any change, have the texts reviewed by a lawyer, and run `corepack pnpm --dir app generate:legal`. See `docs/legal/README.md`. Release builds fail prebuild while any `[[COMPLETAR` marker remains (`app/plugins/withLegalDocs.js`).
- **Public privacy policy URL**: Host the finalized privacy policy at a public, non-geoblocked HTTPS web page (not a PDF and not editable by third parties; `docs/legal/README.md` explains the ready-made GitHub Pages workflow) and replace `[[COMPLETAR: URL publica]]` below.
- **Public support/contact email**: `jabarca840@gmail.com`, the same address as in the legal texts.
- **App signing key decision**: Decide between a Google-generated Play App Signing key or uploading your own signing key (see Section 8).
- **Third-party legal review**: Resolve the `DOUBTFUL` commercial-use items in `docs/COMMERCIAL_READINESS.md`, specifically the UNAB cacao dataset (ODbL 1.0 / Kaggle Terms) and the ImageNet-1K pretrained base weights.
- **Physical phone testing**: Install and test every screen in airplane mode on a real Android phone.

---

## 2. Create app

In Google Play Console -> **Create app**:

- **App name** (limit 30 chars): `HealthyCropping` (15 / 30)
- **Default language**: `Spanish (Latin America) - es-419`
- **App or game**: `App`
- **Free or paid**: `Free`

---

## 3. Store listing (`es-419` and `en-US`)

Class counts verified against `app/src/ml/models/*/registry.json`: 12 classes total (9 diseases or pests plus healthy per crop: coffee 6, cacao 3, banana 3).

- **Category**: `Tools` (do not use `Productivity`)
- **Suggested tags**: `Agriculture`, `Farming`, `Plant care` (pick the closest tags available in Play Console)
- **Contact email**: `jabarca840@gmail.com`
- **Website** (optional): `https://github.com/keylorpineda/healthycropping`

### Spanish (`es-419`, default)

**App name** (15 / 30 characters):

```text
HealthyCropping
```

**Short description** (78 / 80 characters):

```text
Diagnóstico sin conexión para café, cacao y banano. Datos solo en su teléfono.
```

**Full description** (1270 / 4000 characters):

```text
HealthyCropping es una aplicación gratuita y de código abierto para apoyar la revisión de café, cacao y banano directamente desde su teléfono, sin necesidad de conexión a internet.

Qué puede hacer con la aplicación:
- Evaluar 12 clases en total (9 enfermedades o plagas más estado sano por cultivo):
- Café (hoja): sano, roya, minador, cercospora, mancha parda y ácaro rojo.
- Cacao (mazorca): sano, moniliasis y mazorca negra.
- Banano (hoja): sano, sigatoka negra y marchitez por Fusarium.
- Guardar un historial local de diagnósticos con foto y fecha.
- Organizar fincas y lotes, marcar puntos o límites en un plano sin conexión y agregar la ubicación del escaneo de forma opcional.

Aviso importante:
HealthyCropping es una herramienta de apoyo en versión beta y se equivoca. Puede dar un resultado incorrecto, no reconocer una enfermedad o aceptar una foto de otro cultivo. No sustituye a un agrónomo ni a un laboratorio. Consulte siempre con un profesional antes de aplicar agroquímicos, arrancar plantas o tomar decisiones de gasto.

Privacidad y modelo libre:
Esta versión funciona sin conexión, sin cuentas, sin anuncios y sin compras. Sus fotos, fincas, lotes y diagnósticos quedan guardados solo en su teléfono. El código fuente es abierto bajo licencia MIT.
```

### English (`en-US`)

**App name** (15 / 30 characters):

```text
HealthyCropping
```

**Short description** (76 / 80 characters):

```text
Offline crop disease aid for coffee, cacao, and banana. Data stays on phone.
```

**Full description** (1200 / 4000 characters):

```text
HealthyCropping is a free, open-source app that helps review coffee, cacao, and banana crops directly on your phone without an internet connection.

What you can do with the app:
- Screen 12 classes in total (9 diseases or pests plus healthy per crop):
- Coffee (leaf): healthy, leaf rust, leaf miner, cercospora, brown leaf spot, and red spider mite.
- Cacao (pod): healthy, frosty pod rot (monilia), and black pod rot.
- Banana (leaf): healthy, black Sigatoka, and Fusarium wilt.
- Keep a local history of diagnoses with photos and dates.
- Organize farms and plots, mark points or boundaries on an offline plan, and optionally save scan location.

Important notice:
HealthyCropping is a beta support aid and makes mistakes. It can give an incorrect result, fail to recognize a disease, or accept a photo of another crop. It does not replace an agronomist or a laboratory. Always consult a qualified specialist before applying agrochemicals, removing plants, or making spending decisions.

Privacy and open source:
This version works offline with no accounts, no ads, and no purchases. Your photos, farms, plots, and diagnoses stay only on your phone. The source code is open under the MIT License.
```

---

## 4. Graphics

| Asset | Google Play requirement | Repo source / status |
| :--- | :--- | :--- |
| App icon | 512 x 512 px, 32-bit PNG, max 1024 KB | `docs/assets/play/icon-512.png` |
| Feature graphic | 1024 x 500 px, JPEG or 24-bit PNG (no alpha) | `docs/assets/play/feature-graphic-es-419.png` and `docs/assets/play/feature-graphic-en-US.png` |
| Phone screenshots | 2 to 8 screenshots, 320 to 3840 px per side, long side at most twice the short side (JPEG or 24-bit PNG) | `docs/assets/play/es-419-1-home.png` to `docs/assets/play/es-419-7-settings.png` (1080 x 2160 px) |

Upload the screenshots in their numbered order. They come from the v1.1.0 offline build on an Android 16 emulator, in Spanish. The diagnoses are real results of the app on dataset photos. English screenshots are optional.

Not included: the camera screen. The emulator shows a synthetic scene there, so take that one on a real phone. Do not use `docs/assets/screenshots/`: those files are 360 px wide and older.

Photo credits (CC BY 4.0, dataset test split): cacao pods from CocoaMoniliaDataSet (Alvarado Molina et al., 2025, https://doi.org/10.5281/zenodo.17156051); banana leaf from Banana Leaves Imagery (Mduma and Elinisa, 2023, https://doi.org/10.5281/zenodo.7670326). Add this block at the end of the store description, so the credit travels with the images:

```text
Fotos de las capturas (recortadas), con licencia CC BY 4.0: https://creativecommons.org/licenses/by/4.0/
- CocoaMoniliaDataSet, Alvarado Molina et al., 2025: https://doi.org/10.5281/zenodo.17156051
- Banana Imagery Dataset - Tanzania, Mduma y Elinisa, 2023: https://doi.org/10.5281/zenodo.7670326
```

```text
Screenshot photos (cropped), licensed under CC BY 4.0: https://creativecommons.org/licenses/by/4.0/
- CocoaMoniliaDataSet, Alvarado Molina et al., 2025: https://doi.org/10.5281/zenodo.17156051
- Banana Imagery Dataset - Tanzania, Mduma and Elinisa, 2023: https://doi.org/10.5281/zenodo.7670326
```

Rules for visual assets:

- Screenshots must NOT show any switched-off feature (accounts, sync pills, cited AI explanations, weather risk cards/banners, NDVI charts, or online OpenStreetMap tiles).
- **AI-generated content declaration**: Only mark the AI-generated media declaration if an uploaded graphic, screenshot, or promo video contains AI-generated imagery. The sample crop photos in the repository launch video are AI-generated, so do NOT upload that video to Google Play without declaring it as AI-generated.

---

## 5. App content (answer by answer)

- **Privacy policy URL**: `[[COMPLETAR: URL publica]]`
  Must be publicly accessible over HTTPS, with no geoblocking, not a PDF file, and not editable by third parties.
- **Ads**: `No, my app does not contain ads`
- **App access**: `All functionality in my app is available without any access restrictions`
- **Target audience**: `18 and over` (adults working in agriculture; not directed at minors)
- **Content rating (IARC)**:
  - Category: `Utility, Productivity, Communication, or Other`
  - Violence, sexuality, controlled substances, gambling, digital purchases, user-to-user interaction, sharing location with other users: `No` to all
- **Data safety**: See Section 6 (`No` data collected or shared)
- **Government apps**: `No`
- **Financial features**: `My app doesn't provide any financial features`
- **Health**: `My app does not have any health features` (plant health only, not human health)
- **News**: `No`
- **Advertising ID**: `No` (verify with `aapt2 dump permissions` that the built AAB does not declare `com.google.android.gms.permission.AD_ID`)

---

## 6. Data safety

Answer to **"Does your app collect or share any of the required user data types?"**: **`No`**.

Justification under Google Play's Data safety definition (https://support.google.com/googleplay/android-developer/answer/10787469): Google defines "collect" as transmitting data off the user's device. Data processed and stored exclusively on the device does not need to be declared as collected.

| Data category | Stored on phone | Leaves the phone | Notes |
| :--- | :---: | :---: | :--- |
| Crop photos (camera or gallery) | Yes (accepted scans) | No | Temporary copies, rejected photos included, are deleted at the next launch; no upload occurs |
| Location (optional scan coordinates, plot coordinates) | Yes (only if user enables/enters) | No | Off by default; never transmitted |
| Farm and plot records | Yes | No | Stored in local SQLite (`allowBackup: false`) |
| Technical diagnostic log | Yes (up to 5 files x 2 MB) | No (manual user export only) | No photos, names, or coordinates; only shared if the user explicitly exports it |

Third-party libraries and build hygiene:

- ML Kit barcode scanning, `play-services-code-scanner`, `camera-mlkit-vision`, `datatransport`, `com.google.firebase`, and `com.google.android.odml` native Gradle dependencies are excluded from the build by `app/plugins/withOfflineBuild.js` and verified absent by `.github/scripts/verify_android_artifact.py`.
- `@react-native-google-signin/google-signin` and `firebase` JS SDK exist in source code but remain inactive while `EXPO_PUBLIC_FEATURE_ACCOUNTS` is off (`app/src/constants/features.ts`).
- Offline release builds remove `android.permission.INTERNET` from the merged release manifest (`app/plugins/withOfflineBuild.js`), verified by `--offline` in `.github/scripts/verify_android_artifact.py`.

**Critical warning**: If any compile-time feature switch in `app/src/constants/features.ts` (`accounts`, `explanations`, `weather`, `ndvi`, or `onlineMapTiles`) is turned ON in a future build, this Data safety form and the Privacy Policy are immediately invalid and must be updated before publishing.

---

## 7. Permissions

The last column records the check of the local 1.1.0 test build. Repeat it on the signed AAB before upload using `aapt2 dump permissions healthycropping-<ref>-play.aab`.

| Permission | Expected in AAB | Purpose | Test build |
| :--- | :---: | :--- | :--- |
| `android.permission.CAMERA` | Yes | Take crop photos for on-device screening | Matches |
| `android.permission.ACCESS_COARSE_LOCATION` | Yes | Optional scan geotagging (off by default, while in use only) | Matches |
| `android.permission.ACCESS_FINE_LOCATION` | Yes | Optional scan geotagging (off by default, while in use only) | Matches |
| `android.permission.ACCESS_NETWORK_STATE` | Yes | Read connectivity state (`@react-native-community/netinfo` and MapLibre); sends nothing | Matches |
| `android.permission.ACCESS_WIFI_STATE` | Yes | Read connectivity state (`@react-native-community/netinfo`); sends nothing | Matches |
| `android.permission.VIBRATE` | Yes | Haptic feedback on buttons (`expo-haptics`) | Matches |
| `com.keylorpineda.healthycropping.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | Yes | Standard AndroidX internal broadcast protection | Matches |
| `android.permission.INTERNET` | **No** (stripped) | Removed in offline release builds by `withOfflineBuild.js` | Matches |
| `android.permission.READ_EXTERNAL_STORAGE` | **No** (blocked) | Blocked in `app/app.json` | Matches |
| `android.permission.WRITE_EXTERNAL_STORAGE` | **No** (blocked) | Blocked in `app/app.json` | Matches |
| `android.permission.READ_PHONE_STATE` | **No** (blocked) | Blocked in `app/app.json` | Matches |
| `android.permission.RECORD_AUDIO` | **No** (blocked) | Blocked in `app/app.json` | Matches |
| `android.permission.SYSTEM_ALERT_WINDOW` | **No** (blocked) | Blocked in `app/app.json` | Matches |
| `com.google.android.gms.permission.AD_ID` | **No** | Must be absent to declare Advertising ID = No | Matches |

---

## 8. App signing (Play App Signing)

Reference: https://support.google.com/googleplay/android-developer/answer/9842756

Google Play requires Play App Signing for new apps. These are the options for the app signing key:

1. **Let Google generate and manage the app signing key** (Play generates the signing key; you sign AABs with an upload key).
2. **Export and upload your own existing app signing key** to Google Play.
3. **Let Google generate the key and share the APK it signs**: download the signed universal APK from Play Console and attach that file to GitHub Releases, so both channels have the same signature. The APKs built by `release.yml` carry the upload key and must not be published in that case.

Key consequences and constraints:

- **Cross-channel updates**: Users who install the APK from GitHub Releases and later switch to Google Play (or vice versa) can update in place only if both channels are signed with the exact same app signing key. If Google generates a different key, users switching channels must uninstall and reinstall (losing local data).
- **One-time deadline**: Uploading your own app signing key can only be chosen before publishing to an open testing or production track.
- **Upload key**: Google recommends using a separate upload key from the app signing key.
- **Status**: Signing key choice is a pending decision of the project owner. Do not commit keystores or passwords to git.

---

## 9. Closed testing

Reference: https://support.google.com/googleplay/android-developer/answer/14151465

Personal Google Play developer accounts created after November 13, 2023 must run a closed test with at least **12 testers opted in continuously for 14 days** before applying for production access.

Recommended release order:

1. Upload the signed AAB (`versionCode` `101003`) to **Internal testing** first and verify install and launch on your own phone.
2. Promote or upload to **Closed testing**, invite at least 12 testers (aim for 15 to 20 for margin), and collect feedback over 14 consecutive days.
3. Apply for production access after the 14-day period and once all blockers in Section 1 are resolved.

### Tester invitation message (`es-419`)

```text
Hola, le invito a probar la versión beta sin conexión de HealthyCropping en Android. La app ayuda a revisar fotos de café, cacao y banano directamente en el teléfono, sin internet y sin cuenta. Es una herramienta de apoyo en pruebas y puede equivocarse; no sustituye a un agrónomo. Por favor manténgala instalada durante los 14 días de prueba y comparta cualquier fallo o sugerencia.
```

### Tester invitation message (`en-US`)

```text
Hello, you are invited to test the offline beta of HealthyCropping on Android. The app helps screen photos of coffee, cacao, and banana directly on your phone, without internet or an account. It is a beta support aid and can make mistakes; it does not replace an agronomist. Please keep it installed for the 14-day test window and share any bugs or feedback.
```

### Release notes (`es-419`, 339 / 500 characters)

```text
Primera versión beta sin conexión de HealthyCropping (v1.1.0):
- Revisión en el teléfono para café, cacao y banano (12 clases).
- Filtro local de fotos antes del diagnóstico.
- Historial, fincas, lotes y plano sin conexión guardados solo en el teléfono.
- Política de privacidad, términos de uso y licencias disponibles sin red en Ajustes.
```

### Release notes (`en-US`, 315 / 500 characters)

```text
First offline-only beta of HealthyCropping (v1.1.0):
- On-device screening for coffee, cacao, and banana (12 classes).
- Local photo filter before running the crop model.
- History, farms, plots, and offline plan stored only on your phone.
- Privacy policy, terms of use, and licenses available offline in Settings.
```

---

## 10. `versionCode` mapping

`app/plugins/withReleaseSigning.js` computes the base code `(major * 10000 + minor * 100 + patch) * 10`, and `app/plugins/withApkSize.js` adds the channel/ABI digit. For version `1.1.0`:

| Artifact | Gradle flag | `versionCode` |
| :--- | :--- | :---: |
| `armeabi-v7a` APK (GitHub Releases) | `-Phealthycropping.abiSplits=true` | `101001` |
| `arm64-v8a` APK (GitHub Releases) | `-Phealthycropping.abiSplits=true` | `101002` |
| Google Play AAB | `-Phealthycropping.playBundle=true` | `101003` |

Every new upload to Google Play Console must have a strictly higher `versionCode` than all previous uploads across all tracks.

---

## 11. Final checklist

- [ ] All `[[COMPLETAR: ...]]` markers replaced in `docs/legal/*.md` and `docs/PLAY_SUBMISSION.md`, reviewed by a lawyer, and `node app/scripts/generate-legal.mjs --check` passes.
- [ ] Public privacy policy URL is live over HTTPS, accessible globally, non-PDF, and read-only.
- [ ] `docs/COMMERCIAL_READINESS.md` `DOUBTFUL` items (UNAB cacao dataset, ImageNet weights) reviewed and cleared.
- [ ] Release workflow ran without `test_build` (so `HEALTHYCROPPING_REQUIRE_LEGAL=1` passed) and produced signed AAB + APKs + `r8-mapping` + `SHA256SUMS.txt`.
- [ ] `aapt2 dump permissions` on the AAB matches Section 7 (`INTERNET` and `AD_ID` absent; checked again on the signed AAB).
- [ ] `verify_android_artifact.py --offline` passed (4 TFLite models verified by SHA-256, 16 KB page alignment, no ML Kit / `datatransport` / Firebase, no `INTERNET`).
- [ ] Manual test in airplane mode passed on a real Android phone.
- [ ] Graphics uploaded (512x512 icon, 1024x500 feature graphic without alpha, 2 to 8 offline screenshots; no unflagged AI media).
- [ ] Play App Signing key decision made and configured before first open/production release.
- [ ] Internal testing verified; closed testing running with at least 12 testers for 14 consecutive days.
