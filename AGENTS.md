# AGENTS.md — HealthyCropping Guide

## Summary
**HealthyCropping** (`com.keylorpineda.healthycropping`) is a free (no ads/fees), MIT, offline-first Android app prepared for commercial use (pending items in `docs/COMMERCIAL_READINESS.md`). Runs on-device photo gate + TFLite models (coffee, cacao, banana) and SQLite; cloud switches off by default (`features.ts`). Planned (unpublished): Play (AAB), GitHub Releases (APK). Does not replace an agronomist.
Authors: **Jefferson Abarca** (`@JAbarca74`) and **Keylor Pineda** (`@keylorpineda`, repo owner).

## Layout
```text
healthycropping/
├── AGENTS.md      # Rules & workflow (< 4,000 chars)
├── .github/       # Community files, templates, CI/release workflows
├── ml/            # Python 3.12 (uv): data, training, eval, TFLite export
├── api/           # Python 3.12 (uv): FastAPI, Firebase Admin, Cloudinary, RAG
├── app/           # Expo React Native (Android, pnpm): TFLite, SQLite, UI
└── docs/          # PLAN, ARCHITECTURE, DATASETS, MODEL_CARD, EXPERIMENTS, DEVLOG, SETUP_SERVICES_ES
```

## Commands
- **App (`app/`, pnpm only)**: `pnpm install` | `pnpm lint` | `pnpm format:check` | `pnpm typecheck` | `pnpm test`
- **API (`api/`, uv + Python 3.12)**: `cd api && uv sync --all-extras && uv run ruff check . && uv run ruff format --check . && uv run mypy src tests && uv run pytest`
- **ML (`ml/`, uv + Python 3.12)**: `cd ml && uv sync --all-extras && uv run ruff check . && uv run ruff format --check . && uv run mypy src scripts tests && uv run pytest`

## Conventions
- **Commits**: Conventional Commits (`<type>(<scope>): <imperative summary, lowercase, no period>`).
- **Branches**: `develop` is default (protected, PR + green CI + 1 approval). Work branches `<type>/<id>-<slug>` from `develop`, rebase-merged (`--rebase`). `main` holds releases only (`chore(release): vX.Y.Z` PR from `develop`, `--squash`, tag `vX.Y.Z`).
- **Python**: Python 3.12, strict `mypy`, `ruff`, `pytest`.
- **App**: TypeScript `strict`, ESLint, Prettier, Jest + RNTL. Tokens only in `app/src/theme/`; UI primitives only in `app/src/components/ui/`. UI i18n: `es` default, `en` secondary.

## Non-Negotiables
1. **Language**: English everywhere (code, comments, commits, issues, PRs, docs, filenames) **except** `docs/SETUP_SERVICES_ES.md`, `docs/legal/*.es.md`, and `es-419` texts in `docs/PLAY_SUBMISSION.md`.
2. **Git Identity**: Each author commits with their own local git identity (`Jefferson Abarca` or `Keylor Pineda`). Never change git config, use another identity, or add AI co-author trailers.
3. **Tooling**: **pnpm only** for JS (`node-linker=hoisted` in `.npmrc`), never `npm`/`yarn`. **uv only** for `ml/` and `api/`.
4. **No Leakage**: Perceptual-hash deduplication across sources; 70/15/15 stratified split grouped by `group_id` (plant/tree), seed `42`.
5. **Identical Preprocessing**: Python training/export and `app/src/ml/` must output identical 224x224 RGB normalized tensors (shared fixture test).
6. **Firestore Boundary**: App sends Firebase ID tokens to `api/` and **never** touches Firestore directly; Firestore rules deny all client access.
7. **No Secrets/Data/Weights in Git**: Never read, print, or commit `.env`, `service-account*.json`, `google-services.json`, `kaggle.json`, keystores, `ml/data/`, or `*.tflite`/`*.keras`/`*.h5`.
8. **Issue & Branch Flow**: Every task has an issue (`[Phase N] Imperative summary`, 1 `type:`, >=1 `area:`, 1 `priority:`, Milestone `vX.Y.Z`, Project board). *In progress* -> branch from `develop` -> PR to `develop` (`Closes #N`) -> approval (`@keylorpineda` / `@JAbarca74`) -> green CI -> rebase-merge -> *Done*.

## Workflow
1. One phase at a time, in order (`docs/PLAN.md`).
2. Work issue by issue on its branch from `develop`; run lint, typecheck, and tests; fix root causes (never disable rules or skip tests).
3. Verify each "Done when"; tick `docs/PLAN.md`; update `docs/DEVLOG.md` and `CHANGELOG.md`; never force-push `develop` or `main`.
