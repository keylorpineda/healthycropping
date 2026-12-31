<p align="center">
  <a href="https://github.com/keylorpineda/healthycropping/releases"><img src="docs/assets/readme/tab-download.svg" alt="Download (GitHub Releases)"></a>
  <a href="docs/MODEL_CARD.md"><img src="docs/assets/readme/tab-model-card.svg" alt="Model card"></a>
  <a href="docs/DATASETS.md"><img src="docs/assets/readme/tab-datasets.svg" alt="Datasets and licences"></a>
  <a href="docs/FIELD_VALIDATION.md"><img src="docs/assets/readme/tab-field.svg" alt="Field validation protocol"></a>
  <a href="docs/SETUP_SERVICES_ES.md"><img src="docs/assets/readme/tab-setup.svg" alt="Setup guide (Spanish)"></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/card-dark.svg">
  <img src="docs/assets/readme/card-light.svg" width="100%" alt="HealthyCropping, offline crop disease diagnosis for coffee, cacao and banana in Costa Rica. The full content of this card is available as text in the section below.">
</picture>

<p align="center">
  <a href="https://github.com/keylorpineda/healthycropping/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/keylorpineda/healthycropping/ci.yml?branch=develop&event=push&style=flat-square&label=CI" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-2D7A4F?style=flat-square" alt="MIT License"></a>
</p>

https://github.com/user-attachments/assets/18f831d2-b64c-44c4-a842-386354c3bce8

<p align="center"><sub>Sample photos in the video are AI-generated; the diagnoses are the app's real results. Voice by <a href="https://elevenlabs.io">ElevenLabs</a>, music by Ivan_Luzan (Pixabay). <a href="https://github.com/keylorpineda/healthycropping/releases/tag/media-v1.0.0">Full quality and credits</a></sub></p>

<details>
<summary><b>Read this page as text</b></summary>

## HealthyCropping

> [!NOTE]
> **In active development.** No public release is published yet on Google Play or GitHub Releases, and this build has not been tested on a physical phone. The first beta ships offline-only: without accounts, sync, cited explanations, weather risk, NDVI, or online map tiles. Today the app can be built from source (see [Run locally](#run-locally)).

Smallholder and medium-scale producers of coffee (*Coffea arabica*), cacao (*Theobroma cacao*) and banana (*Musa* spp.) in Costa Rica often work in mountain or rural plots with weak or no mobile signal. Spotting diseases early, such as coffee leaf rust (*Hemileia vastatrix*), cacao frosty pod rot (*Moniliophthora roreri*) or banana black Sigatoka (*Pseudocercospora fijiensis*), matters for timing controls, yet cloud-only tools fail when the connection drops.

**HealthyCropping** (`com.keylorpineda.healthycropping`) is a free, open-source (MIT source code), offline-first Android app with no ads or fees, prepared for commercial use (third-party license status and open legal review items are tracked in [`docs/COMMERCIAL_READINESS.md`](docs/COMMERCIAL_READINESS.md)). On the phone, an int8 `TinyCLIP ViT-8M/16` photo gate checks the image before float16 TensorFlow Lite crop models run, and SQLite stores scans, farms and plots so diagnosis works without a signal. Optional cloud features (accounts and sync, cited Gemini RAG explanations, weather risk, NDVI and online map tiles) are controlled by compile-time switches in `app/src/constants/features.ts` and are off by default; when all switches are off, the app makes no network calls.

> **Agronomic disclaimer**: HealthyCropping supports field decisions and **does not replace a certified agronomist or phytosanitary laboratory**. Always consult an agricultural professional before applying agrochemicals or removing plants.

### At a glance

| | |
| :--- | :--- |
| Crops | 3 (coffee, cacao, banana), one model each |
| Classes | 12 health and disease classes in total |
| Photo gate | `TinyCLIP ViT-8M/16` (Microsoft, MIT), int8 TFLite, `8.9 MB`, runs before the disease model |
| Model | `MobileNetV3-Large`, `224x224` RGB, float16 TFLite, about `6.1 MB` each |
| Default online features | Off by default (compile-time switches in `app/src/constants/features.ts`) |
| Network calls to diagnose | 0 |

### How a scan works

```mermaid
flowchart LR
    A["1. Photo\n(camera or gallery)"] --> B["2. 224x224 RGB\n(same math as training)"]
    B --> C["3. Photo gate\n(TinyCLIP int8, 8.9 MB)"]
    C -- "rejected" --> R["Retake\n(not saved or synced)"]
    C -- "accepted" --> D["4. TFLite float16\n(MobileNetV3)"]
    D --> E["5. Verdict\n(class, severity, confidence)"]
    E -. "optional, if enabled\nand online" .-> F["6. Advice\n(cited manuals, Gemini RAG)"]
```

1. **Crop selection**: the user picks coffee (leaf underside), cacao (pod) or banana (leaf) so the right model runs.
2. **Preprocessing**: the photo is resized to `224x224`, decoded to RGB and normalized exactly as in training. A shared fixture test proves the Python and React Native tensors match.
3. **Photo gate**: an on-device `TinyCLIP ViT-8M/16` int8 model (`8.9 MB`, Microsoft, MIT) checks the same tensor before the disease model runs. Rejected photos ask for a retake and are never saved, added to history or synced.
4. **On-device inference** with `react-native-fast-tflite`.
5. **Verdict**: if confidence is under the crop's calibrated threshold, the app asks for a new photo instead of guessing. Otherwise it shows the class, severity, confidence and one of `healthy`, `watch` or `act now`.
6. **Advice (optional, gated by build switches and online)**: only when the `accounts` and `explanations` switches in `app/src/constants/features.ts` are enabled and the phone is online, the backend retrieves passages from official manuals and Gemini explains next steps, citing source and section, and declines when the manuals do not cover the case. Explanations are stored for offline re-reading.

### The models

Numbers are for the exported float16 TFLite models on held-out test splits of public datasets. Real-field accuracy in Costa Rica is measured in Phase 8.

| Crop | Organ | Classes | Test accuracy | Test macro-F1 | Threshold | Documentation |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **Coffee** | Leaf (underside) | `healthy`, `leaf_rust`, `leaf_miner`, `cercospora`, `brown_leaf_spot`, `red_spider_mite` | `81.1%` | `0.72` | `0.79` | [Model card](docs/MODEL_CARD.md#2-coffee-leaf-model-coffee) |
| **Cacao** | Pod | `healthy`, `monilia`, `black_pod` | `89.3%` | `0.84` | `0.80` | [Model card](docs/MODEL_CARD.md#3-cacao-pod-model-cacao) |
| **Banana** | Leaf | `healthy`, `black_sigatoka`, `fusarium_wilt` | `97.5%` | `0.97` | `0.80` | [Model card](docs/MODEL_CARD.md#4-banana-leaf-model-banana) |

Coffee is under the `0.80` macro-F1 target: `cercospora` and `red_spider_mite` have about 20 test leaves each, so one leaf moves their F1 by several points. The analysis and every run, including failed attempts, are in [`docs/EXPERIMENTS.md`](docs/EXPERIMENTS.md).

| Crop | Confusion matrix (fine-tuned) | Grad-CAM |
| :--- | :--- | :--- |
| Coffee | <img src="docs/assets/confusion_matrices/coffee_finetuned.png" width="320" alt="Coffee confusion matrix"> | <img src="docs/assets/gradcam/coffee_gradcam.png" width="320" alt="Coffee Grad-CAM samples"> |
| Cacao | <img src="docs/assets/confusion_matrices/cacao_v0.1.1_finetuned.png" width="320" alt="Cacao confusion matrix"> | <img src="docs/assets/gradcam/cacao_gradcam.png" width="320" alt="Cacao Grad-CAM samples"> |
| Banana | <img src="docs/assets/confusion_matrices/banana_finetuned.png" width="320" alt="Banana confusion matrix"> | <img src="docs/assets/gradcam/banana_gradcam.png" width="320" alt="Banana Grad-CAM samples"> |

### Model metrics

Float16 TFLite results on held-out test splits (grouped by plant or tree, seed `42`, no group overlap). Full tables, abstention coverage and limitations are in [`docs/MODEL_CARD.md`](docs/MODEL_CARD.md).

| Crop | Test images | Accuracy | Macro-F1 | Per-class F1 |
| :--- | ---: | :---: | :---: | :--- |
| Coffee | `429` | `81.12%` | `0.7222` | `healthy` `0.8904`, `leaf_rust` `0.7877`, `leaf_miner` `0.7733`, `cercospora` `0.4898`, `brown_leaf_spot` `0.9709`, `red_spider_mite` `0.4211` |
| Cacao | `526` | `89.35%` | `0.8420` | `healthy` `0.9142`, `monilia` `0.8905`, `black_pod` `0.7213` |
| Banana | `200` | `97.50%` | `0.9731` | `healthy` `0.9839`, `black_sigatoka` `0.9780`, `fusarium_wilt` `0.9574` |

Confusion matrices for each crop are in the table above and stored in [`docs/assets/confusion_matrices/`](docs/assets/confusion_matrices/).

> [!NOTE]
> These numbers come from public datasets, not from photos taken by farmers. Field validation on real phone photos is pending (issues #38 and #51), so treat them as an upper bound on real-world performance.

### The verdict

| Stamp | Meaning |
| :--- | :--- |
| `healthy` | No action needed |
| `watch` | Early or mild signs |
| `act now` | Treat, or call a technician |
| `retake` | Confidence under the threshold; take a new photo |

### Screens

Release build of the v7 design on an Android 15 emulator, in Spanish (the default language).

| Home | Camera | Settings |
| :---: | :---: | :---: |
| <img src="docs/assets/screenshots/home.png" width="240" alt="Home: crop tiles for coffee, cacao and banana, recent scans and the scan button"> | <img src="docs/assets/screenshots/camera.png" width="240" alt="Camera: framing guide, photo tips, gallery, shutter and torch"> | <img src="docs/assets/screenshots/settings.png" width="240" alt="Settings: theme, language, scan location, storage and about"> |

Screenshots of a diagnosis result will be added with the field validation (#38), so they show a real farm photo.

### Where the project stands

Work follows the phases in [`docs/PLAN.md`](docs/PLAN.md):

| Phase | Milestone | Scope | Status |
| :--- | :--- | :--- | :--- |
| 0 | `v0.1.0` | Repository setup, community standards, CI | Done |
| 1 | `v0.1.0` | Coffee datasets, leakage-free split, baseline | Done |
| 2 | `v0.1.0` | Coffee fine-tuning, float16 export, preprocessing fixture | Done |
| 3 | `v0.2.0` | App shell, design system, onboarding, home, settings | Done |
| 4 | `v0.2.0` | Camera, on-device inference, result screen, offline history | Done |
| 5 | `v0.3.0` | Cacao and banana models, all three crops in the app | Done; on-device check pending |
| 6 | `v0.4.0` | FastAPI, Firebase auth, farm/plot/scan sync | Done |
| 7 | `v0.5.0` | Gemini RAG explanations with cited sources | Done |
| 8 | `v1.0.0` | Field validation, benchmarks, release preparation | In progress |

Plot maps, disease hotspots, weather risk alerts and Sentinel-2 NDVI are implemented behind compile-time switches (off by default in `app/src/constants/features.ts`); an additional Costa Rican crop remains planned (`v1.2.0`).

### What is inside

```text
healthycropping/
├── app/       # Expo React Native (Android, pnpm): on-device TFLite, SQLite, UI
├── api/       # Python 3.12 (uv): FastAPI, Firebase Admin, Cloudinary, RAG, weather
├── ml/        # Python 3.12 (uv): data, training, evaluation, TFLite export
└── docs/      # PLAN, ARCHITECTURE, DATASETS, MODEL_CARD, EXPERIMENTS, DEVLOG
```

| Workspace | Stack | Purpose |
| :--- | :--- | :--- |
| [`app/`](app/README.md) | React Native 0.81, Expo 54, TypeScript, SQLite, TFLite | Offline Android app |
| `api/` | Python 3.12, FastAPI, Firebase Admin, Cloudinary, Gemini | Token verification, sync, RAG advice, weather risk |
| `ml/` | Python 3.12, TensorFlow 2.18+, Pillow | Training, evaluation and float16 export |

The phone never talks to Firestore: it sends Firebase ID tokens to `api/`, and the Firestore rules deny all client access.

### Run locally

Prerequisites: Node.js 20+ and `pnpm` for the app (never `npm` or `yarn`), the Android SDK, Python 3.12 and `uv` for `api/` and `ml/`. Step-by-step service setup (Spanish): [`docs/SETUP_SERVICES_ES.md`](docs/SETUP_SERVICES_ES.md).

```bash
cd app && pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm start
```

```bash
cd api && uv sync --all-extras && uv run pytest && uv run uvicorn healthycropping_api.main:app --reload
```

```bash
cd ml && uv sync --all-extras && uv run ruff check . && uv run mypy src scripts tests && uv run pytest
```

The card above is generated from the model registries; rebuild it after a model or status change:

```bash
cd ml && uv run python scripts/build_readme_card.py
```

### Open Source Contributions & Community

Contributions are welcome. Please check our open issues and guidelines before opening a pull request:

- **Roadmap & Tasks**: https://github.com/keylorpineda/healthycropping/issues
- **Community Spotlight**: [GitHub Discussions Announcement](https://github.com/community/community/discussions/137746#discussioncomment-19118448)
- **Contributing Guidelines**: [`CONTRIBUTING.md`](CONTRIBUTING.md)
- **Architecture Overview**: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- **Legal Documents (Privacy Policy & Terms of Use)**: [`docs/legal/`](docs/legal/README.md)
- **Code of Conduct**: [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)

---

### Limitations

1. **Decision Support Only**: Visual symptoms cannot distinguish every microscopic pathogen strain or nutrient deficiency. Laboratory diagnostics remain necessary for high-impact interventions.
2. **Field Lighting Sensitivity**: Direct specular glare on wet foliage or extreme motion blur can reduce model confidence.
3. **Backend Cold Starts**: The optional FastAPI API runs on Render's free tier, which sleeps after 15 minutes of inactivity. Disease diagnosis and SQLite storage run fully offline on the phone and do not depend on it.
4. **Public Training Data**: Models are trained on public datasets whose cameras, cultivars and backgrounds differ from Costa Rican farms; real-field accuracy is unmeasured until field validation (Phase 8).
5. **Photo Gate Limits**: On held-out photos not used for tuning, the `TinyCLIP ViT-8M/16` int8 photo gate rejects non-plant photos at `100%` (coffee), `95.1%` (cacao) and `100%` (banana), while rejecting good photos at `1.2%` (coffee), `6.5%` (cacao, above the `5%` target) and `3.0%` (banana). Cross-crop separation is weak: it rejects only `11%` (coffee), `57%` (cacao) and `66%` (banana) of photos from other crops.
6. **Not Yet Tested on a Physical Phone**: This version has not been tested on a physical Android phone.

---

### Dataset Credits & Licenses

The MIT license in [`LICENSE`](LICENSE) applies **solely to the source code** in this repository. Training datasets remain under their respective upstream licenses documented in [`docs/DATASETS.md`](docs/DATASETS.md):

- **RoCoLe** (Coffee — Mendeley Data, DOI [`10.17632/c5yvn32dzg.2`](https://doi.org/10.17632/c5yvn32dzg.2))
- **BRACOL** (Coffee — Mendeley Data, DOI [`10.17632/yy2k5y8mxg.1`](https://doi.org/10.17632/yy2k5y8mxg.1))
- **CocoaMoniliaDataSet** (Cacao — Zenodo, DOI [`10.5281/zenodo.17156051`](https://doi.org/10.5281/zenodo.17156051), CC BY 4.0)
- **UNAB Cocoa Diseases** (Cacao — Kaggle `serranosebas/enfermedades-cacao-yolov4`)
- **Banana Leaves Imagery** (Banana — NM-AIST DSpace [`20.500.12479/3003`](https://dspace.nm-aist.ac.tz/handle/20.500.12479/3003); DOI [`10.1038/s41597-025-04456-4`](https://doi.org/10.1038/s41597-025-04456-4))
- **BananaLSD** (Banana — Mendeley Data, DOI [`10.17632/9tb7k297ff.1`](https://doi.org/10.17632/9tb7k297ff.1))

---

### Distribution and commercial use

**HealthyCropping** (`com.keylorpineda.healthycropping`) is free to use, with no advertisements or fees. Its source code is licensed under the MIT License ([`LICENSE`](LICENSE)), and the project is prepared for commercial use. Third-party datasets, pretrained weights, agronomic manuals and external services have their own terms, inventoried in [`docs/COMMERCIAL_READINESS.md`](docs/COMMERCIAL_READINESS.md). That inventory still has **DOUBTFUL** items pending legal counsel review (including the UNAB cacao dataset under ODbL 1.0 / Kaggle terms and ImageNet pretrained base weights), and optional online features (`accounts`, `explanations`, `weather`, `ndvi`, `onlineMapTiles`) remain off by default in `app/src/constants/features.ts`. With all switches off, the app runs completely offline with diagnosis, farms, plots and history.

Two distribution channels are planned, and neither is published yet:

- **Google Play**: Android App Bundle (`.aab`), starting with a closed test track.
- **GitHub Releases**: per-ABI Android `.apk` builds (`arm64-v8a` and `armeabi-v7a`) alongside the exported `.tflite` models. Most phones from 2019 on use `arm64-v8a`; older or 32-bit Android Go phones use `armeabi-v7a`.

The signing key and release version are not yet decided, and this version has not been tested on a physical phone.

---

### How to Cite

```bibtex
@software{pineda2026healthycropping,
  author       = {Abarca, Jefferson and Pineda, Keylor},
  title        = {{HealthyCropping: Offline-First Crop Disease Detection for Coffee, Cacao, and Banana}},
  year         = {2026},
  url          = {https://github.com/keylorpineda/healthycropping},
  version      = {0.1.0},
  license      = {MIT}
}
```

---

### Authors & Maintainers

- **Jefferson Abarca** — [@JAbarca74](https://github.com/JAbarca74)
- **Keylor Pineda** — [@keylorpineda](https://github.com/keylorpineda)

</details>
