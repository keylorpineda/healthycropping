/**
 * Builds the public web page of the legal texts (#254) from the same JSON the app shows, so the
 * policy on Google Play and the one in the app cannot differ. Uses only Node, no dependencies.
 *
 * Usage: node app/scripts/build-legal-site.mjs <output dir> [--require-complete]
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const LEGAL_JSON = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../src/constants/generated/legal.json',
);

const PAGES = [
  { file: 'privacy.html', doc: 'privacy', lang: 'es' },
  { file: 'privacy-en.html', doc: 'privacy', lang: 'en' },
  { file: 'terms.html', doc: 'terms', lang: 'es' },
  { file: 'terms-en.html', doc: 'terms', lang: 'en' },
];

const STYLE = `:root{color-scheme:light dark}
body{max-width:42rem;margin:0 auto;padding:1.5rem 1rem 4rem;font:1rem/1.6 system-ui,sans-serif;
background:#faf9f6;color:#121513;overflow-wrap:anywhere}
h1{line-height:1.2}h2{margin-top:2rem;font-size:1.2rem}a{color:#125b41}nav{display:flex;flex-wrap:wrap;gap:1rem}
@media(prefers-color-scheme:dark){body{background:#121513;color:#f1efea}a{color:#5fd0a5}}`;

export function escapeHtml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderBlocks(blocks) {
  const html = [];
  let inList = false;
  for (const { type, text } of blocks) {
    if (inList && type !== 'bullet') {
      html.push('</ul>');
      inList = false;
    }
    if (type === 'bullet') {
      if (!inList) html.push('<ul>');
      inList = true;
      html.push(`<li>${escapeHtml(text)}</li>`);
    } else if (type === 'heading') {
      html.push(`<h2>${escapeHtml(text)}</h2>`);
    } else if (type === 'paragraph') {
      html.push(`<p>${escapeHtml(text)}</p>`);
    } else {
      throw new Error(`Unknown legal block type: ${type}`);
    }
  }
  if (inList) html.push('</ul>');
  return html.join('\n');
}

function renderPage(legal, { file, doc, lang }) {
  const { title, blocks } = legal[doc][lang];
  const links = PAGES.filter((page) => page.file !== file)
    .map(
      (page) =>
        `<a href="${page.file}" lang="${page.lang}">${escapeHtml(legal[page.doc][page.lang].title)}</a>`,
    )
    .join('\n');
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} - HealthyCropping</title>
<style>${STYLE}</style>
</head>
<body>
<nav>${links}</nav>
<main>
<h1>${escapeHtml(title)}</h1>
<p>HealthyCropping</p>
${renderBlocks(blocks)}
</main>
</body>
</html>
`;
}

/** Returns the site as `{ [file name]: html }`; the home page is the Spanish privacy policy. */
export function buildLegalSite(legal, { requireComplete = false } = {}) {
  if (requireComplete && JSON.stringify(legal).includes('[[COMPLETAR')) {
    throw new Error('The legal texts still have [[COMPLETAR ...]] markers; fill docs/legal first.');
  }
  const site = Object.fromEntries(PAGES.map((page) => [page.file, renderPage(legal, page)]));
  return { ...site, 'index.html': site['privacy.html'] };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const args = process.argv.slice(2);
  const outputDir = args.find((arg) => !arg.startsWith('--'));
  try {
    if (!outputDir) throw new Error('Usage: build-legal-site.mjs <output dir> [--require-complete]');
    const legal = JSON.parse(fs.readFileSync(LEGAL_JSON, 'utf8'));
    const site = buildLegalSite(legal, { requireComplete: args.includes('--require-complete') });
    fs.mkdirSync(outputDir, { recursive: true });
    for (const [file, html] of Object.entries(site)) {
      fs.writeFileSync(path.join(outputDir, file), html, 'utf8');
    }
    process.stdout.write(`Wrote ${Object.keys(site).length} pages to ${outputDir}\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  }
}
