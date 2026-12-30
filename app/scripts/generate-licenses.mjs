import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(SCRIPT_DIR, '..');
const REPO_ROOT = path.resolve(APP_DIR, '..');
const OUTPUT_PATH = path.join(APP_DIR, 'src', 'constants', 'generated', 'licenses.json');

const LICENSE_FILE_PATTERN = /^(licen[sc]e|copying|unlicense)(\.[a-z0-9_-]+)?$/i;
const NOTICE_FILE_PATTERN = /^notice(\.[a-z0-9_-]+)?$/i;

function compareAscii(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function normalizeAuthor(author) {
  if (!author) return null;
  if (typeof author === 'string') {
    const trimmed = author.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof author === 'object' && typeof author.name === 'string') {
    const trimmed = author.name.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

function normalizeUrl(raw) {
  if (!raw) return null;
  let value = null;
  if (typeof raw === 'string') {
    value = raw.trim();
  } else if (typeof raw === 'object' && typeof raw.url === 'string') {
    value = raw.url.trim();
  }
  if (!value) return null;
  value = value.replace(/^git\+/, '').replace(/\.git$/i, '');
  if (value.startsWith('git://github.com/')) {
    value = value.replace(/^git:\/\//, 'https://');
  } else if (value.startsWith('github:')) {
    value = `https://github.com/${value.slice('github:'.length)}`;
  }
  if (/^https?:\/\//i.test(value)) {
    return value;
  }
  return null;
}

function readPackageJson(dir) {
  if (!dir) return null;
  const pkgPath = path.join(dir, 'package.json');
  if (!fs.existsSync(pkgPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  } catch {
    return null;
  }
}

function resolvePackageDir(name, candidatePaths, appDir = APP_DIR, repoRoot = REPO_ROOT) {
  for (const candidate of candidatePaths) {
    if (typeof candidate === 'string' && candidate.length > 0 && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  const fallbacks = [
    path.join(appDir, 'node_modules', ...name.split('/')),
    path.join(repoRoot, 'node_modules', ...name.split('/')),
  ];
  for (const dir of fallbacks) {
    if (fs.existsSync(dir)) {
      return dir;
    }
  }
  return null;
}

function readLicenseAndNoticeText(packageDir) {
  if (!packageDir || !fs.existsSync(packageDir)) return null;
  let entries;
  try {
    entries = fs.readdirSync(packageDir, { withFileTypes: true });
  } catch {
    return null;
  }

  const licenseFiles = [];
  const noticeFiles = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (LICENSE_FILE_PATTERN.test(entry.name)) {
      licenseFiles.push(entry.name);
    } else if (NOTICE_FILE_PATTERN.test(entry.name)) {
      noticeFiles.push(entry.name);
    }
  }

  licenseFiles.sort(compareAscii);
  noticeFiles.sort(compareAscii);
  const selected = [...licenseFiles, ...noticeFiles];
  if (selected.length === 0) return null;

  const chunks = [];
  for (const fileName of selected) {
    try {
      const text = fs
        .readFileSync(path.join(packageDir, fileName), 'utf8')
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .trim();
      if (text.length > 0) {
        chunks.push(text);
      }
    } catch {
      // Ignore unreadable individual files and continue checking others.
    }
  }

  if (chunks.length === 0) return null;
  return chunks.join('\n\n---\n\n');
}

function textIdFor(text, prefix = 'license') {
  const digest = createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 12);
  return `${prefix}-${digest}`;
}

function spdxIdFor(spdx) {
  const slug = spdx
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `spdx-${slug || 'unknown'}`;
}

/**
 * Transforms `pnpm licenses list --prod --json` output into a deterministic,
 * deduplicated payload free of dates or local filesystem paths.
 */
export function buildLicensesData(pnpmOutput, { appDir = APP_DIR, repoRoot = REPO_ROOT } = {}) {
  const seenPackages = new Map();
  const textsById = new Map();
  const missingSet = new Set();

  for (const [groupLicense, entries] of Object.entries(pnpmOutput)) {
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) {
      if (!entry || typeof entry.name !== 'string') continue;
      const versions = Array.isArray(entry.versions)
        ? entry.versions
        : typeof entry.version === 'string'
          ? [entry.version]
          : ['unknown'];
      const paths = Array.isArray(entry.paths)
        ? entry.paths
        : typeof entry.path === 'string'
          ? [entry.path]
          : [];

      versions.forEach((version, index) => {
        const key = `${entry.name}@${version}`;
        if (seenPackages.has(key)) return;

        const candidatePaths = [];
        if (paths[index]) candidatePaths.push(paths[index]);
        for (const p of paths) {
          if (p && !candidatePaths.includes(p)) candidatePaths.push(p);
        }

        const pkgDir = resolvePackageDir(entry.name, candidatePaths, appDir, repoRoot);
        const pkgJson = readPackageJson(pkgDir);

        const license =
          (typeof entry.license === 'string' && entry.license.trim()) ||
          (typeof groupLicense === 'string' && groupLicense.trim()) ||
          'UNKNOWN';

        const author = normalizeAuthor(entry.author) ?? normalizeAuthor(pkgJson?.author);
        const url =
          normalizeUrl(entry.homepage) ??
          normalizeUrl(entry.repository) ??
          normalizeUrl(pkgJson?.homepage) ??
          normalizeUrl(pkgJson?.repository);

        const fullText = readLicenseAndNoticeText(pkgDir);
        let licenseTextId;
        if (fullText) {
          licenseTextId = textIdFor(fullText);
          if (!textsById.has(licenseTextId)) {
            textsById.set(licenseTextId, fullText);
          }
        } else {
          licenseTextId = spdxIdFor(license);
          if (!textsById.has(licenseTextId)) {
            textsById.set(licenseTextId, license);
          }
          missingSet.add(key);
        }

        seenPackages.set(key, {
          name: entry.name,
          version: String(version),
          license,
          author,
          url,
          licenseTextId,
        });
      });
    }
  }

  const packages = Array.from(seenPackages.values()).sort(
    (a, b) => compareAscii(a.name, b.name) || compareAscii(a.version, b.version),
  );

  fillStandardTexts(textsById);

  const licenseTexts = {};
  for (const id of Array.from(textsById.keys()).sort(compareAscii)) {
    licenseTexts[id] = textsById.get(id);
  }

  const missingText = Array.from(missingSet).sort(compareAscii);

  return {
    packages,
    licenseTexts,
    missingText,
  };
}

const MIT_TEXT = `MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

const BSD_3_TEXT = `BSD 3-Clause License

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.`;

/**
 * Packages published without a license file fall back to the standard text of the license they
 * declare. No copyright line is made up; the screen shows the declared author separately.
 */
function fillStandardTexts(textsById) {
  const apacheText = Array.from(textsById.keys())
    .sort(compareAscii)
    .map((id) => textsById.get(id))
    .find(
      (text) =>
        /^\s*Apache License/.test(text) &&
        text.includes('[yyyy] [name of copyright owner]') &&
        /limitations under the License\.\s*$/.test(text),
    );
  const standard = {
    'spdx-mit': MIT_TEXT,
    'spdx-bsd-3-clause': BSD_3_TEXT,
    'spdx-apache-2-0': apacheText,
  };
  for (const id of textsById.keys()) {
    if (!id.startsWith('spdx-')) continue;
    if (!standard[id]) throw new Error(`No standard license text for "${id}"`);
    textsById.set(id, standard[id]);
  }
}

function runPnpmLicenses(appDir = APP_DIR) {
  const attempts = [
    { command: 'pnpm', args: ['licenses', 'list', '--prod', '--json'] },
    { command: 'corepack', args: ['pnpm', 'licenses', 'list', '--prod', '--json'] },
  ];

  let lastError = 'pnpm command failed';
  for (const attempt of attempts) {
    const result = spawnSync(attempt.command, attempt.args, {
      cwd: appDir,
      encoding: 'utf8',
      shell: process.platform === 'win32',
      maxBuffer: 64 * 1024 * 1024,
    });

    if (result.status === 0 && result.stdout && result.stdout.trim().length > 0) {
      const parsed = JSON.parse(result.stdout);
      if (parsed && typeof parsed === 'object' && !('error' in parsed)) {
        return parsed;
      }
      lastError = result.stdout.trim();
      continue;
    }

    lastError = (result.stderr || result.stdout || result.error?.message || lastError).trim();
  }

  throw new Error(`Failed to execute "pnpm licenses list --prod --json": ${lastError}`);
}

async function formatJsonOutput(data, outputPath) {
  const raw = `${JSON.stringify(data, null, 2)}\n`;
  try {
    const prettier = await import('prettier');
    const config = (await prettier.resolveConfig(outputPath)) ?? {};
    return await prettier.format(raw, { ...config, filepath: outputPath });
  } catch {
    return raw;
  }
}

export async function generateLicensesFile({
  appDir = APP_DIR,
  repoRoot = REPO_ROOT,
  outputPath = OUTPUT_PATH,
} = {}) {
  const raw = runPnpmLicenses(appDir);
  const data = buildLicensesData(raw, { appDir, repoRoot });
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const formatted = await formatJsonOutput(data, outputPath);
  fs.writeFileSync(outputPath, formatted, 'utf8');
  return data;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const data = await generateLicensesFile();
  process.stdout.write(
    `Generated ${path.relative(APP_DIR, OUTPUT_PATH)} (${data.packages.length} packages, ${Object.keys(data.licenseTexts).length} unique texts, ${data.missingText.length} packages without a license file).\n`,
  );
}
