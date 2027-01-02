# HealthyCropping — Costa Rican Field Validation Protocol & Results

This document specifies the real-world validation procedure and records empirical results for **HealthyCropping** (`com.keylorpineda.healthycropping`) using smartphone photos of Costa Rican coffee, cacao, and banana crops.

> [!IMPORTANT]
> **Status (2026-12-03): not run yet.** The protocol, the results template and the analyzer (`ml/scripts/analyze_field_validation.py`) are ready, but no Costa Rican field photo has been evaluated (`#38`, `#51`). Until sections 3 and 4 hold real results, the crop classifiers' reported metrics come from public datasets, and field accuracy and the confidence thresholds are unverified on Costa Rican photos.

---

## 1. Objectives

Public benchmark datasets (RoCoLe, BRACOL, CocoaMoniliaDataSet, UNAB, NM-AIST, BananaLSD) differ from real Costa Rican farms in phone camera sensors, background foliage, leaf moisture, and cultivar varieties (e.g., Costa Rican *Caturra*, *Catuaí*, and *Obatã* coffee cultivars; local Trinitario cacao clones; Cavendish banana). Field validation measures:
1. End-to-end on-device inference latency and offline reliability on an Android smartphone.
2. Agreement between on-device predictions and known reference conditions on Costa Rican field photos.
3. Calibration of the confidence threshold ("low confidence — retake the photo") on real-world and out-of-distribution captures.

---

## 2. Capture & Evaluation Procedure

1. **Test Device & Build**:
   - Physical Android smartphone running the standalone/development build of `com.keylorpineda.healthycropping` in **Airplane Mode** (verifying 100% offline execution).
2. **Sample Selection**:
   - Collect a validation set of real Costa Rican photos across the three target crops (**Coffee**, **Cacao**, **Banana**) covering healthy organs, primary disease classes, and challenging edge cases (wet leaves, harsh sunlight, off-angle framing).
   - Ensure no validation photo was present in any training or benchmark dataset.
3. **Standard Capture Protocol (Matching In-App Photo Tips)**:
   - **Coffee**: Center a single leaf filling `60–80%` of the frame; capture the **underside** when inspecting for *Hemileia vastatrix* (leaf rust) urediniospores, and upper/underside for *Cercospora* or leaf miner galleries. Avoid direct backlight.
   - **Cacao**: Frame a single attached pod at `20–40 cm` distance in diffuse shade so surface gibbosities, frost (*Monilia*), or dark brown lesions (*Phytophthora*) are clearly visible.
   - **Banana**: Frame the symptomatic leaf blade section against a clean background where necrotic streaks (*Black Sigatoka*) or marginal yellowing (*Fusarium*) are visible.
4. **Recorded Variables per Sample**:
   - Sample ID, Crop, Region/Canton in Costa Rica, Reference Condition, Lighting (`shade`, `direct_sun`, `overcast`, `wet`), Capture Source (`camera` vs. `gallery`), Predicted Class, Severity, Confidence (`%`), Status Badge (`healthy` / `watch` / `act_now` / `low_confidence`), Inference Latency (`ms`), and Notes.

### 2.1 Phone Benchmark, Not Field Validation (2026-12-31, `#75`, `#250`)

Measured with dataset photos picked from the gallery, not with plants in the field. HONOR WDY-LX3, Android 14, 6 GB RAM, arm64, airplane mode, 1.1.0 test build.

| Measure | Result | Target | Met |
|---|---|---|---|
| Model inference, 44 scans of the three crops | p50 199 ms, p95 255 ms, max 290 ms | < 300 ms | Yes |
| Photo gate, 51 scans | p50 1050 ms, p95 1310 ms | none set | n/a |
| Photo to result, total, 44 scans | p50 2.0 s, p95 2.4 s | none set | n/a |
| Cold start | 0.8 to 1.3 s | none set | n/a |
| Memory (PSS) over 45 scans in one session, before `#261` | grew from 286 to 413 MB | < 250 MB | No |
| Memory (PSS) after 30 scans in one session, after `#261` | 215 MB, no growth | < 250 MB | Yes |
| Highest peak during those 30 scans | 276 MB in 2 scans, 245 MB or less in the rest | < 250 MB | No |
| arm64 APK size | 78.4 MB | < 80 MB | Yes |

Results of 30 dataset photos, 10 per crop. They come from the training sources (coffee photos are enlarged from the data report), so this says nothing about field accuracy:

| Crop | Correct | Asked for another photo | Wrong |
|---|---|---|---|
| Coffee | 7 | 3 | 0 |
| Banana | 10 | 0 | 0 |
| Cacao | 6 | 4 | 0 |

Bad photos, five per crop (blurred, dark, overexposed, too far, not a plant): 14 of 15 asked for another photo. An overexposed pod with moniliasis was shown as healthy at 95%; with `#261` it asks for another photo.

Memory measured again later the same day over longer runs, polling `dumpsys meminfo` every 0.3 s:

| Run | Scans | Peak PSS before the photo-size cap | Peak PSS after it | Target |
|---|---|---|---|---|
| Camera, photos taken with the phone, crops in rotation | 8 | 356 MB | 228 MB, and 209 MB on a repeat | < 250 MB |
| Gallery, 224x224 dataset photos, all three crops | 45 | 287 MB | 287 MB | < 250 MB |

The camera was the real problem: a full-resolution capture is decoded into a native bitmap larger
than every model together. Capping the capture at a 1600 px long edge (`#75`,
`app/src/services/scanPhoto.ts`) removes 128 MB of the peak and brings real use under the budget.

The gallery run is unchanged because those photos are already 224x224, so there is nothing to cap.
Its 287 MB peak is a different cause: memory sits at 210 MB with one crop and climbs about 10 MB
per crop switch, and each spike lands while a crop model is loading (coffee, the largest, reaches
240 to 287 MB). Loading an `fp16` model expands it to `fp32` in memory. Lowering that needs `int8`
crop models, which is a model export task, not an app fix.

---

## 3. Field Validation Results Table *(Populated in Phase 8)*

Record one row per photo in a copy of [`field_validation/results_template.csv`](field_validation/results_template.csv) (UTF-8; keep the photos and the filled CSV out of Git if they show people or farm locations). Allowed values:

- `crop`: `coffee`, `cacao`, `banana`.
- `reference_condition`: one of the crop's model labels in `ml/models/<crop>/registry.json`, or `other` for a photo outside the model's classes (another disease, wrong organ, not a crop). `other` rows measure how often the threshold rejects out-of-scope photos.
- `predicted_class`, `severity`, `status`: as shown by the app; `status` is `healthy`, `watch`, `act_now` or `low_confidence`.
- `confidence`: between `0` and `1` (the app shows a percentage; divide by 100).
- `lighting`: `shade`, `direct_sun`, `overcast`, `wet`. `capture_source`: `camera`, `gallery`. `latency_ms` may be empty.

Then generate the tables for section 4:

```bash
cd ml && uv run python scripts/analyze_field_validation.py --csv path/to/results.csv --out path/to/summary.md
```

The script rejects unknown values and duplicate sample IDs with the line number, and flags samples whose recorded `low_confidence` status disagrees with the registry threshold (a sign the phone runs a different model build).

| Sample ID | Crop | Region (CR) | Lighting | Reference Condition | Predicted Class | Severity | Confidence | Status | Latency (ms) | Outcome / Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `CR-COF-01` | Coffee | *Pending (Phase 8)* | *Pending* | *Pending* | *Pending* | *Pending* | *Pending* | *Pending* | *Pending* | *Pending* |
| `CR-CAC-01` | Cacao | *Pending (Phase 8)* | *Pending* | *Pending* | *Pending* | *Pending* | *Pending* | *Pending* | *Pending* | *Pending* |
| `CR-BAN-01` | Banana | *Pending (Phase 8)* | *Pending* | *Pending* | *Pending* | *Pending* | *Pending* | *Pending* | *Pending* | *Pending* |

---

## 4. Aggregate Summary & Failure Mode Analysis *(Populated in Phase 8)*

- **Coffee Summary**: *To be completed in Phase 8.*
- **Cacao Summary**: *To be completed in Phase 8.*
- **Banana Summary**: *To be completed in Phase 8.*
- **Observed Failure Modes & Mitigations**: *To be completed in Phase 8.*
