# HealthyCropping — Architecture & Technical Design

## 1. System Overview

**HealthyCropping** (`com.keylorpineda.healthycropping`) is a free (no ads or fees), MIT-licensed, offline-first Android decision-support system for smallholder farmers and field technicians in Costa Rica, prepared for commercial use (third-party license status and open legal review items are tracked in [`docs/COMMERCIAL_READINESS.md`](COMMERCIAL_READINESS.md)). Every core diagnostic workflow runs on the device without requiring network connectivity or a user account. Optional cloud features (accounts and sync, cited Gemini RAG explanations, weather risk, NDVI, and online map tiles) are gated by compile-time switches in `app/src/constants/features.ts` (all off by default) and, when enabled, are mediated exclusively through a stateless FastAPI backend (`api/`).

```mermaid
flowchart TB
    subgraph Android["Android Client (app/ - Expo Development Build)"]
        UI["UI Screens & Design System\n(NativeWind + Reanimated)"]
        Cam["Camera / Gallery Picker\n(expo-camera / expo-image-picker)"]
        Prep["Deterministic Preprocessing\n(224x224 resize -> jpeg-js RGB -> normalize)"]
        Gate["On-Device Photo Gate\n(TinyCLIP ViT-8M/16 int8, 8.9 MB)"]
        Reject["Retake Prompt\n(not saved, no history, no sync)"]
        TFLite["On-Device Disease Inference\n(react-native-fast-tflite + registry.json)"]
        SQLite["Offline Store & Sync Queue\n(expo-sqlite, client UUIDs)"]
        FBAuth["Firebase Auth Client\n(Email/Password ID Token, switch-gated)"]
    end

    subgraph Backend["Cloud Backend (api/ - FastAPI on Render)"]
        API["FastAPI Endpoints\n(Firebase Admin Token Auth + slowapi)"]
        RAG["Gemini RAG Engine\n(Local Index + google-genai + Cache)"]
        CloudSign["Cloudinary Signer\n(Per-user folder signature)"]
    end

    subgraph External["Managed Cloud Services"]
        Firestore[("Cloud Firestore\n(Admin SDK only; client rules deny all)")]
        Cloudinary[("Cloudinary Media Storage\n(users/{uid}/scans, max 1280px)")]
        Gemini["Google Gemini Flash API\n(Grounded RAG prompts, zero PII)"]
    end

    UI --> Cam --> Prep --> Gate
    Gate -- "rejected" --> Reject
    Gate -- "accepted" --> TFLite --> SQLite
    FBAuth -. "if accounts=1: Bearer <ID Token>" .-> API
    SQLite -. "if accounts=1: POST /scans/sync (idempotent)" .-> API
    UI -. "if explanations=1: POST /explanations" .-> API
    API --> Firestore
    API --> RAG --> Gemini
    API --> CloudSign
    SQLite -. "if accounts=1: Direct HTTPS Upload (signed params)" .-> Cloudinary
```

---

## 2. Monorepo Structure

```text
healthycropping/
├── AGENTS.md                   # Engineering rules and workflow (< 4,000 chars)
├── .github/                    # Workflows (ci.yml, release.yml), templates, CODEOWNERS, dependabot
├── ml/                         # Python 3.12 (uv) — Dataset pipeline, training, evaluation, TFLite export
│   ├── configs/                # Per-crop YAML configs (coffee.yaml, cacao.yaml, banana.yaml)
│   ├── scripts/                # Idempotent download_<dataset>.py and prepare_<crop>.py scripts
│   ├── notebooks/              # Google Colab training notebooks (1:1 parity with ml/src/)
│   ├── src/                    # Reusable library: preprocessing, deduplication, split, train, eval, export
│   ├── models/                 # Per-crop registry.json metadata (weights ignored in Git)
│   └── tests/                  # Pytest unit tests + shared preprocessing fixture generator
├── api/                        # Python 3.12 (uv) — FastAPI backend
│   ├── scripts/                # fetch_agronomic_docs.py and build_rag_index.py (RAG build steps)
│   ├── src/healthycropping_api/    # Routers, Pydantic v2 models, Firebase Admin auth, Firestore, RAG
│   └── tests/                  # Pytest + httpx suites including multi-tenant isolation tests
├── app/                        # Expo React Native (Android, pnpm)
│   └── src/
│       ├── app/                # Expo Router file-based navigation screens
│       ├── components/ui/      # Reusable design system primitives (no one-off styles)
│       ├── constants/          # Compile-time feature switches (features.ts) and attributions
│       ├── db/                 # expo-sqlite schema, repositories, local sync queue
│       ├── i18n/               # i18next locales (es default, en secondary)
│       ├── ml/                 # Image resize, jpeg-js decode, normalization, photo gate, TFLite runner
│       ├── services/           # API client, Firebase Auth wrapper, Cloudinary uploader, sync engine and triggers
│       ├── stores/             # Zustand state stores (preferences, auth session)
│       └── theme/              # Design tokens (colors, typography, spacing, radii, elevation, motion)
└── docs/                       # Project plans, reports, model cards, devlog, and Spanish setup guide
```

---

## 3. Machine Learning & On-Device Inference Pipeline

### 3.1 One-Model-Per-Crop Architecture
Rather than training a single multi-crop classifier where cross-crop visual similarities (e.g., necrotic spots on coffee vs. banana leaves) degrade precision, the user selects the target crop (**Coffee**, **Cacao**, or **Banana**) before scanning, and the app loads the corresponding float16 `.tflite` model (`< 10 MB` each) defined in `registry.json`.

| Crop | Target Organ | Classes | Architecture | Input |
| :--- | :--- | :--- | :--- | :--- |
| **Coffee** | Leaf (underside preferred) | `healthy`, `leaf_rust` (+ severity), `leaf_miner`, `cercospora`, `brown_leaf_spot`, `red_spider_mite` | `MobileNetV3-Large` | `224x224x3` RGB |
| **Cacao** | Pod (fruit) | `healthy`, `monilia` (stages), `black_pod` (*Phytophthora*) | `MobileNetV3-Large` | `224x224x3` RGB |
| **Banana** | Leaf | `healthy`, `black_sigatoka`, `fusarium_wilt` | `MobileNetV3-Large` | `224x224x3` RGB |

### 3.2 Deterministic Cross-Platform Preprocessing
To prevent train/serve skew between Python (`Pillow` / `TensorFlow`) and React Native (`app/src/ml/`), both environments implement the exact same pipeline:
1. **EXIF Orientation & Center/Resize**: Normalize orientation and resize to `224x224`. Orientation must be applied before the resize: Android portrait photos are usually stored landscape with EXIF orientation `6`. Python uses `ImageOps.exif_transpose`. In the app, `expo-image-manipulator` decodes the photo through `expo-image-loader` (Glide), which applies EXIF orientation, so the resized JPEG it returns is upright and has no orientation tag; `jpeg-js` ignores EXIF and must only ever see that output. `ml/fixtures/exif_orientation_6.jpg` (with `exif_orientation_fixture.json`, regenerated by `ml/scripts/build_exif_fixture.py`) checks both sides.
2. **RGB Byte Extraction**: Decode JPEG into contiguous `Uint8` RGB channel order (`[R, G, B]`, dropping alpha if RGBA from `jpeg-js`).
3. **Normalization**: Convert `Uint8` `[0, 255]` to `Float32` using the normalization parameters recorded in the crop's `registry.json`.
4. **Shared Fixture Verification**: `ml/tests/` generates a canonical test image + expected `Float32` tensor JSON fixture, and `app/src/ml/__tests__/` asserts element-wise equality against that fixture.

### 3.3 On-Device Photo Gate (`#230`)
Before the crop disease classifier runs, `app/src/ml/photoGate.ts` executes `TinyCLIP ViT-8M/16` (Microsoft, MIT license), quantized to int8 (`8.9 MB`, `photo_gate_v0.1.0_int8.tflite`), on the preprocessed `224x224` RGB tensor:
- **Fail-closed rejection**: If the selected crop's score is below its calibrated threshold, the app asks the user to retake the photo. A rejected photo is never saved to SQLite, never added to History, and never synced.
- **Measured held-out performance** (photos not used for threshold tuning):
  - Non-plant rejection / good-photo false rejection: coffee `100%` / `1.2%`, cacao `95.1%` / `6.5%` (misses the `5%` target), banana `100%` / `3.0%`.
  - Cross-crop separation is weak: rejects `11%` (coffee), `57%` (cacao), and `66%` (banana) of photos from other crops.
- **Device status**: This version has not yet been tested on a physical Android phone.

---

## 4. Offline-First Storage & Synchronization (`expo-sqlite`)

- **Local Tables**:
  - `farms`: `id` (client UUID v4), `name`, `region`, `altitude_m`, `created_at`, `updated_at`, `deleted_at`, `sync_status` (`pending` | `synced` | `failed`).
  - `plots`: `id` (client UUID v4), `farm_id`, `name`, `crop`, `area_ha`, `latitude`, `longitude` (optional WGS84 point, both or neither), `created_at`, `updated_at`, `deleted_at`, `sync_status`.
  - `scans`: `id` (client UUID v4), `farm_id` (nullable), `plot_id` (nullable), `crop`, `predicted_class`, `severity`, `confidence`, `status` (`healthy` | `watch` | `act_now`), `model_version`, `local_photo_uri`, `cloudinary_public_id` (nullable), `explanation_json` (nullable), `scanned_at`, `updated_at`, `deleted_at`, `sync_status`.
  - `weather_risks`: `id` (plot id), `latitude`, `longitude`, `response_json`, `fetched_at`; the latest `GET /plots/{id}/weather-risk` answer per plot, reused for 3 hours and shown offline (device-only, never synced).
- **Idempotent Sync**:
  - Every entity is assigned a deterministic client-generated UUID v4 at creation time.
  - `POST /scans/sync` upserts records keyed by `(ownerUid, client_uuid)` so retrying a batch request after a dropped rural mobile connection never creates duplicate records.

---

## 5. Security & Data Boundaries

1. **Zero Direct Firestore Access from the App**:
   - The Android client uses Firebase Auth strictly to obtain an authenticated `idToken`.
   - `app/src/services/api.ts` attaches `Authorization: Bearer <idToken>` only when a user is signed in; diagnosis, history and local farms never require an account.
   - `firestore.rules` denies all client reads and writes (`allow read, write: if false;`).
   - All data operations go through `api/` using the Firebase Admin SDK, where every Firestore document stores `ownerUid` and every query filters by the verified caller `uid`.
2. **Signed Cloudinary Uploads**:
   - The client requests short-lived signed upload parameters from `api/`, resizes the photo locally to a maximum dimension of `1280 px`, uploads directly to `users/{uid}/scans/`, and sends only the resulting `public_id` to `api/`.
3. **Privacy-Preserving RAG (`POST /explanations`)**:
   - Prompts to Gemini include only `(crop, predicted_class, severity, language)` and retrieved passages from official technical manuals (e.g., ICAFE).
   - User names, email addresses, farm names, and coordinates are never included in LLM prompts.
   - Responses are cached by `(crop, class, severity, language)` and rate-limited to `20 requests/user/hour`.

---

## 6. Pinned Toolchain & SDK Matrix

*(Updated as native modules are installed in Phase 3 and Phase 4)*

| Layer | Package / Tool | Version / Pin Policy | Notes |
| :--- | :--- | :--- | :--- |
| **Node.js** | Node LTS | `24.18.0` (`.nvmrc`) | Pinned for local dev and GitHub Actions |
| **Package Manager (JS)** | `pnpm` | `11.17.0` (`packageManager`) | Configured with `node-linker=hoisted` in `.npmrc` |
| **Package Manager (Py)** | `uv` | `>=0.6` (`Python 3.12`) | Independent lockfiles in `api/uv.lock` and `ml/uv.lock` |
| **App Framework** | Expo SDK (Dev Build) | `expo@~54.0.38` | Managed workflow with custom native build (`com.keylorpineda.healthycropping`) |
| **React & React Native** | React / React Native | `react@19.1.0`, `react-native@0.81.5` | New Architecture enabled (`newArchEnabled: true`) |
| **Navigation & Routing** | Expo Router | `expo-router@~6.0.24` | File-based routing rooted at `src/app` |
| **Animation & Gestures** | Reanimated / Gestures | `react-native-reanimated@~4.1.7`, `react-native-worklets@0.5.1`, `react-native-gesture-handler@~2.28.0` | 60/120 fps native driver interactions |
| **Native UI Primitives** | Screens / Safe Area | `react-native-screens@~4.16.0`, `react-native-safe-area-context@5.6.2` | Native fragment containers and inset handling |
| **Hardware & Media** | Haptics / Image / Locale | `expo-haptics@~15.0.8`, `expo-image@~3.0.11`, `expo-localization@~17.0.9` | Tactile feedback, SDWebImage/Glide caching, system locale detection |
| **State Management** | Zustand | `zustand@^5.0.15` | Lightweight reactive store for preferences and app state |
| **Internationalization** | i18next / react-i18next | `i18next@^24.2.3`, `react-i18next@^15.7.4` | Spanish (`es`) default, English (`en`) secondary |
| **Testing** | Jest / Testing Library | `jest-expo@~54.0.18`, `@testing-library/react-native@^13.3.3` | Unit and component testing with native mocks |
| **Camera & Capture** | `expo-camera`, `expo-image-picker` | `expo-camera@~17.0.10`, `expo-image-picker@~17.0.11` | Custom camera viewfinder with framing guide, shutter haptics, and gallery picker fallback |
| **Image Manipulation** | `expo-image-manipulator` | `expo-image-manipulator@~14.0.8` | 224x224 RGB image resizing and cropping for on-device inference |
| **Image Decoding** | `jpeg-js` | `jpeg-js@^0.4.4` | Raw RGB pixel decoding from compressed JPEG byte buffers |
| **On-Device ML** | `react-native-fast-tflite` | `react-native-fast-tflite@2.0.0` | Zero-copy JSI Float32Array TFLite model execution |
| **Local Database** | `expo-sqlite`, `expo-crypto` | `expo-sqlite@~16.0.10`, `expo-crypto@~15.0.9` | Offline persistence for farms, plots, scans, and sync queue with client UUID v4 |
| **Backend Framework** | `fastapi` + `pydantic` | `fastapi >=0.115`, `pydantic >=2.10` | Hosted on Render free tier (documenting ~30–50s cold starts) |

---

## 7. Compile-Time Feature Switches

Optional online capabilities are controlled by five compile-time flags in [`app/src/constants/features.ts`](../app/src/constants/features.ts). Every switch defaults to **off** and turns on only when its `EXPO_PUBLIC_FEATURE_*` environment variable equals `"1"`:

| Switch | Environment variable | Default | Notes |
| :--- | :--- | :--- | :--- |
| `accounts` | `EXPO_PUBLIC_FEATURE_ACCOUNTS` | Off | Enables sign-in, account screens, Firebase Auth, and cloud sync. |
| `explanations` | `EXPO_PUBLIC_FEATURE_EXPLANATIONS` | Off | Enables cited Gemini RAG explanations; requires `accounts` to also be `"1"`. |
| `weather` | `EXPO_PUBLIC_FEATURE_WEATHER` | Off | Enables weather risk cards and alerts. |
| `ndvi` | `EXPO_PUBLIC_FEATURE_NDVI` | Off | Enables Sentinel-2 NDVI history on Plot Detail. |
| `onlineMapTiles` | `EXPO_PUBLIC_FEATURE_MAP_TILES` | Off | Enables online map tiles; when off, plots render on a plain local map. |

When a switch is off, its buttons and UI entry points are hidden, its routes are inactive, and the app makes no network calls for it. With all five switches off, the app works completely offline for diagnosis (photo gate and crop models), farms, plots, and history:

- **No `INTERNET` permission in offline release builds (`#235`)**: `app/plugins/withOfflineBuild.js` always excludes unused ML Kit, `datatransport`, and Firebase Gradle dependencies pulled in by `expo-camera` (keeping matching ProGuard `-dontwarn` rules). When all five switches are off at prebuild time, it writes a managed `android/app/src/release/AndroidManifest.xml` with `<uses-permission android:name="android.permission.INTERNET" tools:node="remove"/>` while leaving debug builds (Metro) and `ACCESS_NETWORK_STATE` untouched. `.github/scripts/verify_android_artifact.py` enforces these guarantees on release APKs and AABs (with `--offline` in `.github/workflows/release.yml` when all switches are off).
- **No Android cloud backup (`#235`)**: `app/app.json` sets `android.allowBackup: false` so Android Auto Backup does not copy local SQLite records or scan photos to cloud storage.
- **Physical deletion of soft-deleted local records (`#235`)**: Because soft-deleted tombstones (`deleted_at`) are never synced when `accounts` is off, `purgeDeletedRecords()` in `app/src/services/localCleanup.ts` runs once at startup (sequentially after `retryPendingPhotoCleanup()`) to delete tombstoned `scans`, `plots`, and `farms`, orphaned `scan_explanations`, and unreferenced scan photos while preserving in-session undo.

---

## 8. Planned Distribution Channels

Two distribution channels are planned, and neither is published yet:
1. **Google Play**: Android App Bundle (`.aab`), planned to start on a closed test track.
2. **GitHub Releases**: Per-ABI Android `.apk` builds (`arm64-v8a` and `armeabi-v7a`) alongside the exported `.tflite` model artifacts.

The release signing key and version number are not yet decided, and this version has not been tested on a physical Android phone. Commercial licensing status and open legal review items (`DOUBTFUL` items) are tracked in [`docs/COMMERCIAL_READINESS.md`](COMMERCIAL_READINESS.md).
