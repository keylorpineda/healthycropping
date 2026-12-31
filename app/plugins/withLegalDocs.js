/**
 * Expo config plugin: verify legal documents and the generated in-app bundle (#236).
 *
 * During `expo prebuild`, checks that:
 * 1. None of `../docs/legal/*.md` (excluding `README.md`) or
 *    `src/constants/generated/legal.json` contains an unresolved `[[COMPLETAR` placeholder.
 * 2. `src/constants/generated/legal.json` exists and matches the four legal Markdown files.
 *
 * Without `HEALTHYCROPPING_REQUIRE_LEGAL=1`, problems are logged as warnings so local
 * development and test builds continue to work. With `HEALTHYCROPPING_REQUIRE_LEGAL=1`
 * (set by `release.yml` for tags and non-test release builds), prebuild fails and lists
 * every offending file and placeholder.
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const PLACEHOLDER_TOKEN = '[[COMPLETAR';
const PLACEHOLDER_REGEX = /\[\[COMPLETAR[^\]]*\]\]/g;

const LEGAL_SOURCES = [
  { doc: 'privacy', lang: 'es', file: 'privacy-policy.es.md' },
  { doc: 'privacy', lang: 'en', file: 'privacy-policy.en.md' },
  { doc: 'terms', lang: 'es', file: 'terms-of-use.es.md' },
  { doc: 'terms', lang: 'en', file: 'terms-of-use.en.md' },
];

const UNSUPPORTED_INLINE_PATTERNS = [
  { label: 'formatted link', regex: /!?\[[^\]]+\]\([^)]+\)/ },
  { label: 'bold formatting', regex: /\*\*[^*]+\*\*|__[^_]+__/ },
  { label: 'italic formatting', regex: /(^|[\s(])(\*[^*\s][^*]*\*|_[^_\s][^_]*_)(?=$|[\s.,;:!?)]|$)/ },
  { label: 'inline code', regex: /`[^`]*`/ },
  { label: 'strikethrough formatting', regex: /~~[^~]+~~/ },
  { label: 'HTML tag', regex: /<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s[^>]*)?>/ },
];

function assertSupportedInlineText(text, sourceName, lineNumber) {
  for (const { label, regex } of UNSUPPORTED_INLINE_PATTERNS) {
    if (regex.test(text)) {
      throw new Error(`Unsupported Markdown (${label}) in ${sourceName}:${lineNumber}`);
    }
  }
}

/** Parses the strict legal Markdown subset into `{ title, blocks }`. */
function parseLegalMarkdown(markdown, sourceName = '<memory>') {
  const lines = String(markdown).replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  let title = null;
  const blocks = [];
  let paragraphLines = [];

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return;
    blocks.push({ type: 'paragraph', text: paragraphLines.join(' ') });
    paragraphLines = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (trimmed.length === 0) {
      flushParagraph();
      continue;
    }

    if (/^(?:```|~~~)/.test(trimmed)) {
      throw new Error(`Unsupported Markdown (code fence) in ${sourceName}:${lineNumber}`);
    }
    if (/^>/.test(trimmed)) {
      throw new Error(`Unsupported Markdown (blockquote) in ${sourceName}:${lineNumber}`);
    }
    if (/^([-*_])\s*\1\s*\1\s*$/.test(trimmed)) {
      throw new Error(`Unsupported Markdown (horizontal rule) in ${sourceName}:${lineNumber}`);
    }
    if (/^\|/.test(trimmed) || /\|.+\|/.test(trimmed)) {
      throw new Error(`Unsupported Markdown (table) in ${sourceName}:${lineNumber}`);
    }
    if (/^\d+\.\s+/.test(trimmed)) {
      throw new Error(`Unsupported Markdown (ordered list) in ${sourceName}:${lineNumber}`);
    }
    if (/^[*+]\s+/.test(trimmed)) {
      throw new Error(
        `Unsupported Markdown (bullet marker must be "- ") in ${sourceName}:${lineNumber}`,
      );
    }
    if (/^\s+-\s+/.test(rawLine)) {
      throw new Error(`Unsupported Markdown (nested list) in ${sourceName}:${lineNumber}`);
    }
    if (/^#{3,}/.test(trimmed)) {
      throw new Error(
        `Unsupported Markdown (heading deeper than ##) in ${sourceName}:${lineNumber}`,
      );
    }

    if (/^#\s+/.test(rawLine)) {
      flushParagraph();
      if (title !== null || blocks.length > 0) {
        throw new Error(
          `Unsupported Markdown (duplicate or misplaced # title) in ${sourceName}:${lineNumber}`,
        );
      }
      const text = rawLine.replace(/^#\s+/, '').trim();
      if (!text) {
        throw new Error(`Empty # title in ${sourceName}:${lineNumber}`);
      }
      assertSupportedInlineText(text, sourceName, lineNumber);
      title = text;
      continue;
    }

    if (/^##\s+/.test(rawLine)) {
      flushParagraph();
      if (title === null) {
        throw new Error(`Section heading before # title in ${sourceName}:${lineNumber}`);
      }
      const text = rawLine.replace(/^##\s+/, '').trim();
      if (!text) {
        throw new Error(`Empty ## heading in ${sourceName}:${lineNumber}`);
      }
      assertSupportedInlineText(text, sourceName, lineNumber);
      blocks.push({ type: 'heading', text });
      continue;
    }

    if (/^#/.test(trimmed)) {
      throw new Error(`Unsupported Markdown (malformed heading) in ${sourceName}:${lineNumber}`);
    }

    if (/^-\s+/.test(rawLine)) {
      flushParagraph();
      if (title === null) {
        throw new Error(`List item before # title in ${sourceName}:${lineNumber}`);
      }
      const text = rawLine.replace(/^-\s+/, '').trim();
      if (!text) {
        throw new Error(`Empty bullet item in ${sourceName}:${lineNumber}`);
      }
      assertSupportedInlineText(text, sourceName, lineNumber);
      blocks.push({ type: 'bullet', text });
      continue;
    }

    if (title === null) {
      throw new Error(`Content before # title in ${sourceName}:${lineNumber}`);
    }

    assertSupportedInlineText(trimmed, sourceName, lineNumber);
    paragraphLines.push(trimmed);
  }

  flushParagraph();

  if (title === null) {
    throw new Error(`Missing # title in ${sourceName}`);
  }

  return { title, blocks };
}

/** Finds all `[[COMPLETAR...]]` markers (or unclosed `[[COMPLETAR` tokens) in `content`. */
function findPlaceholders(content) {
  if (!content.includes(PLACEHOLDER_TOKEN)) {
    return [];
  }
  const matches = content.match(PLACEHOLDER_REGEX);
  if (matches && matches.length > 0) {
    return Array.from(new Set(matches));
  }
  return [PLACEHOLDER_TOKEN];
}

/** Builds the expected structured legal object from the four `.md` files in `legalDir`. */
function buildExpectedLegalData(legalDir) {
  const result = {
    privacy: { es: null, en: null },
    terms: { es: null, en: null },
  };

  for (const { doc, lang, file } of LEGAL_SOURCES) {
    const filePath = path.join(legalDir, file);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Missing legal Markdown file: ${filePath}`);
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    result[doc][lang] = parseLegalMarkdown(raw, file);
  }

  return result;
}

/**
 * Inspects `docs/legal/*.md` (excluding `README.md`) and `legal.json`.
 * Returns `{ problems, placeholders, isStale }`; warns or throws depending on `strict`.
 */
function checkLegalDocs({ legalDir, legalJsonPath, strict = false, log = console }) {
  const problems = [];
  const placeholders = [];
  let isStale = false;

  if (!fs.existsSync(legalDir)) {
    problems.push(`Missing legal docs directory: ${legalDir}`);
  } else {
    const mdFiles = fs
      .readdirSync(legalDir, { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isFile() &&
          entry.name.toLowerCase().endsWith('.md') &&
          entry.name.toLowerCase() !== 'readme.md',
      )
      .map((entry) => entry.name)
      .sort();

    for (const fileName of mdFiles) {
      const fullPath = path.join(legalDir, fileName);
      const content = fs.readFileSync(fullPath, 'utf8');
      for (const marker of findPlaceholders(content)) {
        placeholders.push({ file: `docs/legal/${fileName}`, marker });
        problems.push(`Unresolved placeholder in docs/legal/${fileName}: ${marker}`);
      }
    }
  }

  if (!fs.existsSync(legalJsonPath)) {
    isStale = true;
    problems.push(
      `Missing generated legal JSON: ${legalJsonPath} (run "corepack pnpm --dir app generate:legal")`,
    );
  } else {
    const rawJson = fs.readFileSync(legalJsonPath, 'utf8');
    for (const marker of findPlaceholders(rawJson)) {
      placeholders.push({ file: 'app/src/constants/generated/legal.json', marker });
      problems.push(
        `Unresolved placeholder in app/src/constants/generated/legal.json: ${marker}`,
      );
    }

    if (fs.existsSync(legalDir)) {
      try {
        const expected = buildExpectedLegalData(legalDir);
        const actual = JSON.parse(rawJson);
        if (JSON.stringify(actual) !== JSON.stringify(expected)) {
          isStale = true;
          problems.push(
            'app/src/constants/generated/legal.json is out of date with docs/legal/*.md (run "corepack pnpm --dir app generate:legal")',
          );
        }
      } catch (error) {
        isStale = true;
        const detail = error instanceof Error ? error.message : String(error);
        problems.push(`Failed to validate legal.json against docs/legal/*.md: ${detail}`);
      }
    }
  }

  if (problems.length > 0) {
    const message = `[withLegalDocs] Legal document check failed:\n- ${problems.join('\n- ')}`;
    if (strict) {
      throw new Error(message);
    }
    log.warn(message);
  }

  return { problems, placeholders, isStale };
}

function withLegalDocs(config) {
  return withDangerousMod(config, [
    'android',
    (modConfig) => {
      const appRoot = modConfig.modRequest.projectRoot;
      const repoRoot = path.resolve(appRoot, '..');
      checkLegalDocs({
        legalDir: path.join(repoRoot, 'docs', 'legal'),
        legalJsonPath: path.join(appRoot, 'src', 'constants', 'generated', 'legal.json'),
        strict: process.env.HEALTHYCROPPING_REQUIRE_LEGAL === '1',
      });
      return modConfig;
    },
  ]);
}

module.exports = withLegalDocs;
module.exports.PLACEHOLDER_TOKEN = PLACEHOLDER_TOKEN;
module.exports.LEGAL_SOURCES = LEGAL_SOURCES;
module.exports.parseLegalMarkdown = parseLegalMarkdown;
module.exports.findPlaceholders = findPlaceholders;
module.exports.buildExpectedLegalData = buildExpectedLegalData;
module.exports.checkLegalDocs = checkLegalDocs;
