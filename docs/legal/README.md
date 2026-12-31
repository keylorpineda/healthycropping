# Legal Documents (`docs/legal/`)

> [!IMPORTANT]
> **Lawyer review required.** These drafts document the technical behavior of the offline-only HealthyCropping build, but they are **not legal advice** and must be reviewed by a qualified attorney before publishing the app on Google Play or GitHub Releases.

## Source files

The four Markdown files in this folder are the single source of truth for both repository readers and the in-app Privacy Policy and Terms of Use screens:

- `privacy-policy.es.md` / `privacy-policy.en.md`
- `terms-of-use.es.md` / `terms-of-use.en.md`

Both languages must keep the exact same sections and block counts, and only a strict Markdown subset is allowed: `# title`, `## section`, plain paragraphs, and `- ` bullets (no tables, formatted links, bold/italic, code fences, or HTML; write URLs as plain text).

## Placeholders to fill before release

Every missing legal detail uses the same `[[COMPLETAR: ...]]` marker in both Spanish and English so prebuild verification can catch unfinished drafts reliably. The app owner / legal holder (`@keylorpineda`) must replace all placeholders below before cutting a public release:

| Placeholder | Files | Owner |
| :--- | :--- | :--- |
| `[[COMPLETAR: nombre legal del responsable]]` | `privacy-policy.*.md`, `terms-of-use.*.md` | App owner / legal holder |
| `[[COMPLETAR: direccion o pais]]` | `privacy-policy.*.md` | App owner / legal holder |
| `[[COMPLETAR: correo de privacidad]]` | `privacy-policy.*.md` | App owner / legal holder |
| `[[COMPLETAR: fecha de vigencia]]` | `privacy-policy.*.md`, `terms-of-use.*.md` | App owner / legal holder |
| `[[COMPLETAR: ley aplicable]]` | `terms-of-use.*.md` | App owner / legal holder (with legal counsel) |
| `[[COMPLETAR: correo de contacto]]` | `terms-of-use.*.md` | App owner / legal holder |

## Regenerating the in-app bundle

Whenever you edit any of the four `.md` files, regenerate `app/src/constants/generated/legal.json`:

```bash
corepack pnpm --dir app generate:legal
```

Or directly:

```bash
node app/scripts/generate-legal.mjs
```

To verify that `legal.json` is up to date without modifying files:

```bash
node app/scripts/generate-legal.mjs --check
```

## Public web page

Google Play needs the privacy policy at a public HTTPS address. `app/scripts/build-legal-site.mjs` builds a small static site from the same `legal.json` the app shows. To preview it:

```bash
node app/scripts/build-legal-site.mjs <output folder>
```

To publish it, once no `[[COMPLETAR` marker is left:

1. The repository owner sets **Settings > Pages > Source** to **GitHub Actions** (one time, admin only).
2. Run the **Legal Site** workflow by hand (`.github/workflows/legal-site.yml`). It fails if a text is unfinished.
3. The expected address is `https://keylorpineda.github.io/healthycropping/`. Open it without a session before using it in `docs/PLAY_SUBMISSION.md`.

## Release prebuild guard

`app/plugins/withLegalDocs.js` runs during `expo prebuild`. When `HEALTHYCROPPING_REQUIRE_LEGAL=1` (set automatically in `.github/workflows/release.yml` for tags and non-test manual release builds), prebuild fails if:

1. Any `docs/legal/*.md` file (other than `README.md`) or `app/src/constants/generated/legal.json` still contains `[[COMPLETAR`.
2. `app/src/constants/generated/legal.json` is missing or out of date with respect to `docs/legal/*.md`.

Without `HEALTHYCROPPING_REQUIRE_LEGAL=1`, the plugin logs a warning so local development and test builds continue to work.
