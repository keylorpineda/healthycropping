import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import legal from '@/constants/generated/legal.json';

const SCRIPT = path.resolve(__dirname, '../../scripts/build-legal-site.mjs');

describe('build-legal-site (#254)', () => {
  let outputDir: string;

  beforeEach(() => {
    outputDir = fs.mkdtempSync(path.join(os.tmpdir(), 'legal-site-'));
  });

  afterEach(() => {
    fs.rmSync(outputDir, { recursive: true, force: true });
  });

  it('writes every legal text in both languages, with the Spanish policy as home page', () => {
    expect(spawnSync(process.execPath, [SCRIPT, outputDir]).status).toBe(0);

    const read = (file: string) => fs.readFileSync(path.join(outputDir, file), 'utf8');
    expect(read('privacy.html')).toContain(`<h1>${legal.privacy.es.title}</h1>`);
    expect(read('privacy-en.html')).toContain(`<h1>${legal.privacy.en.title}</h1>`);
    expect(read('terms.html')).toContain(`<h1>${legal.terms.es.title}</h1>`);
    expect(read('terms-en.html')).toContain(`<h1>${legal.terms.en.title}</h1>`);
    expect(read('index.html')).toBe(read('privacy.html'));
    expect(read('terms.html').match(/<(p|li|h2)>/g)).toHaveLength(
      legal.terms.es.blocks.length + 1,
    );
  });

  it('refuses to publish while a text is unfinished', () => {
    const unfinished = JSON.stringify(legal).includes('[[COMPLETAR');
    const { status } = spawnSync(process.execPath, [SCRIPT, outputDir, '--require-complete']);
    expect(status).toBe(unfinished ? 1 : 0);
  });
});
