import fs from 'fs';
import os from 'os';
import path from 'path';

interface LegalDocsPlugin {
  (config: Record<string, unknown>): Record<string, unknown>;
  PLACEHOLDER_TOKEN: string;
  parseLegalMarkdown: (
    markdown: string,
    sourceName?: string,
  ) => { title: string; blocks: Array<{ type: string; text: string }> };
  findPlaceholders: (content: string) => string[];
  buildExpectedLegalData: (legalDir: string) => Record<string, unknown>;
  checkLegalDocs: (options: {
    legalDir: string;
    legalJsonPath: string;
    strict?: boolean;
    log?: { warn: (msg: string) => void };
  }) => {
    problems: string[];
    placeholders: Array<{ file: string; marker: string }>;
    isStale: boolean;
  };
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const plugin = require('../withLegalDocs') as LegalDocsPlugin;
const { parseLegalMarkdown, buildExpectedLegalData, checkLegalDocs } = plugin;

const CLEAN_DOCS: Record<string, string> = {
  'privacy-policy.es.md':
    '# Política de privacidad\n\n## Resumen\n\nFunciona sin conexión.\n\n- Sin cuentas.\n',
  'privacy-policy.en.md':
    '# Privacy Policy\n\n## Summary\n\nWorks offline.\n\n- No accounts.\n',
  'terms-of-use.es.md':
    '# Términos de uso\n\n## Uso\n\nHerramienta de apoyo.\n\n- Sin garantía.\n',
  'terms-of-use.en.md':
    '# Terms of Use\n\n## Usage\n\nSupport tool.\n\n- No warranty.\n',
};

function writeFixture(
  root: string,
  overrides: Record<string, string> = {},
  writeJson = true,
): { legalDir: string; legalJsonPath: string } {
  const legalDir = path.join(root, 'docs', 'legal');
  const legalJsonPath = path.join(root, 'app', 'src', 'constants', 'generated', 'legal.json');
  fs.mkdirSync(legalDir, { recursive: true });
  fs.mkdirSync(path.dirname(legalJsonPath), { recursive: true });

  const files = { ...CLEAN_DOCS, ...overrides };
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(legalDir, name), content, 'utf8');
  }

  if (writeJson) {
    const data = buildExpectedLegalData(legalDir);
    fs.writeFileSync(legalJsonPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  }

  return { legalDir, legalJsonPath };
}

describe('withLegalDocs config plugin', () => {
  let root: string;
  const log = { warn: jest.fn() };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-legal-'));
    log.warn.mockClear();
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('exports the config plugin as the default function', () => {
    expect(typeof plugin).toBe('function');
  });

  it('passes silently in strict mode when docs have no placeholders and legal.json is up to date', () => {
    const { legalDir, legalJsonPath } = writeFixture(root, {
      // README.md documents placeholders and must be ignored by the check.
      'README.md': '# Legal docs\n\nReplace [[COMPLETAR: nombre legal del responsable]].\n',
    });

    const result = checkLegalDocs({ legalDir, legalJsonPath, strict: true, log });

    expect(result.problems).toEqual([]);
    expect(result.placeholders).toEqual([]);
    expect(result.isStale).toBe(false);
    expect(log.warn).not.toHaveBeenCalled();
  });

  it('warns by default and throws in strict mode when a legal .md or legal.json has placeholders', () => {
    const { legalDir, legalJsonPath } = writeFixture(root, {
      'privacy-policy.es.md':
        '# Política de privacidad\n\n## Responsable\n\nContacto: [[COMPLETAR: correo de privacidad]].\n',
    });

    const warnResult = checkLegalDocs({ legalDir, legalJsonPath, strict: false, log });
    expect(warnResult.placeholders).toEqual([
      { file: 'docs/legal/privacy-policy.es.md', marker: '[[COMPLETAR: correo de privacidad]]' },
      {
        file: 'app/src/constants/generated/legal.json',
        marker: '[[COMPLETAR: correo de privacidad]]',
      },
    ]);
    expect(log.warn).toHaveBeenCalledWith(
      expect.stringContaining('docs/legal/privacy-policy.es.md'),
    );
    expect(log.warn).toHaveBeenCalledWith(
      expect.stringContaining('[[COMPLETAR: correo de privacidad]]'),
    );

    expect(() => checkLegalDocs({ legalDir, legalJsonPath, strict: true, log })).toThrow(
      /docs\/legal\/privacy-policy\.es\.md[\s\S]*\[\[COMPLETAR: correo de privacidad\]\]/,
    );
  });

  it('warns by default and throws in strict mode when legal.json is stale', () => {
    const { legalDir, legalJsonPath } = writeFixture(root);
    fs.writeFileSync(
      path.join(legalDir, 'terms-of-use.en.md'),
      '# Terms of Use\n\n## Usage\n\nUpdated paragraph.\n',
      'utf8',
    );

    const warnResult = checkLegalDocs({ legalDir, legalJsonPath, strict: false, log });
    expect(warnResult.isStale).toBe(true);
    expect(log.warn).toHaveBeenCalledWith(expect.stringMatching(/out of date/i));

    expect(() => checkLegalDocs({ legalDir, legalJsonPath, strict: true, log })).toThrow(
      /out of date/i,
    );
  });

  it('warns by default and throws in strict mode when legal.json is missing', () => {
    const { legalDir, legalJsonPath } = writeFixture(root, {}, false);

    const warnResult = checkLegalDocs({ legalDir, legalJsonPath, strict: false, log });
    expect(warnResult.isStale).toBe(true);
    expect(log.warn).toHaveBeenCalledWith(expect.stringMatching(/Missing generated legal JSON/));

    expect(() => checkLegalDocs({ legalDir, legalJsonPath, strict: true, log })).toThrow(
      /Missing generated legal JSON/,
    );
  });

  it('rejects unsupported Markdown syntax', () => {
    expect(() =>
      parseLegalMarkdown('# Title\n\n## Section\n\nSee [site](https://example.com).\n', 't.md'),
    ).toThrow(/formatted link/);
    expect(() =>
      parseLegalMarkdown('# Title\n\n## Section\n\n**Bold text**\n', 't.md'),
    ).toThrow(/bold formatting/);
    expect(() =>
      parseLegalMarkdown('# Title\n\n## Section\n\n| A | B |\n', 't.md'),
    ).toThrow(/table/);
    expect(() =>
      parseLegalMarkdown('# Title\n\n### Deep heading\n\nText.\n', 't.md'),
    ).toThrow(/heading deeper than ##/);
    expect(() =>
      parseLegalMarkdown('# Title\n\n## Section\n\n<b>HTML</b>\n', 't.md'),
    ).toThrow(/HTML tag/);
  });
});
