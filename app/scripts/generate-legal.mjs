import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import legalPlugin from '../plugins/withLegalDocs.js';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(SCRIPT_DIR, '..');
const REPO_ROOT = path.resolve(APP_DIR, '..');
const DEFAULT_LEGAL_DIR = path.join(REPO_ROOT, 'docs', 'legal');
const DEFAULT_OUTPUT_PATH = path.join(APP_DIR, 'src', 'constants', 'generated', 'legal.json');

const { LEGAL_SOURCES, buildExpectedLegalData } = legalPlugin;

export async function formatLegalJson(data, outputPath = DEFAULT_OUTPUT_PATH) {
  const raw = `${JSON.stringify(data, null, 2)}\n`;
  try {
    const prettier = await import('prettier');
    const config = (await prettier.resolveConfig(outputPath)) ?? {};
    return await prettier.format(raw, { ...config, filepath: outputPath });
  } catch {
    return raw;
  }
}

export async function generateLegalFile({
  legalDir = DEFAULT_LEGAL_DIR,
  outputPath = DEFAULT_OUTPUT_PATH,
  check = false,
} = {}) {
  const data = buildExpectedLegalData(legalDir);
  const formatted = await formatLegalJson(data, outputPath);

  if (check) {
    if (!fs.existsSync(outputPath)) {
      throw new Error(
        `Generated legal JSON is missing: ${outputPath}. Run "corepack pnpm --dir app generate:legal".`,
      );
    }
    const existing = fs.readFileSync(outputPath, 'utf8').replace(/\r\n/g, '\n');
    const expected = formatted.replace(/\r\n/g, '\n');
    if (existing !== expected) {
      throw new Error(
        `Generated legal JSON is out of date: ${outputPath}. Run "corepack pnpm --dir app generate:legal".`,
      );
    }
    return data;
  }

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, formatted, 'utf8');
  return data;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const check = process.argv.includes('--check');
  try {
    const data = await generateLegalFile({ check });
    const summary = LEGAL_SOURCES.map(
      ({ doc, lang }) => `${doc}.${lang}: ${data[doc][lang].blocks.length} blocks`,
    ).join(', ');
    if (check) {
      process.stdout.write(`Legal JSON is up to date (${summary}).\n`);
    } else {
      process.stdout.write(
        `Generated ${path.relative(APP_DIR, DEFAULT_OUTPUT_PATH)} (${summary}).\n`,
      );
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`);
    process.exit(1);
  }
}
