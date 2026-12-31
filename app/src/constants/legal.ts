import { type SupportedLanguage } from '@/i18n';

import rawLegal from './generated/legal.json';

export type LegalDocumentKey = 'privacy' | 'terms';

export type LegalBlockType = 'heading' | 'paragraph' | 'bullet';

export interface LegalBlock {
  readonly type: LegalBlockType;
  readonly text: string;
}

export interface LegalDocument {
  readonly title: string;
  readonly blocks: readonly LegalBlock[];
}

export type LegalBundle = Readonly<
  Record<LegalDocumentKey, Readonly<Record<SupportedLanguage, LegalDocument>>>
>;

export const SOURCE_CODE_URL = 'https://github.com/keylorpineda/healthycropping';

export const LEGAL_DOCUMENTS: LegalBundle = rawLegal as LegalBundle;

export function getLegalDocument(document: LegalDocumentKey, language: string): LegalDocument {
  const lang: SupportedLanguage = language.toLowerCase().startsWith('en') ? 'en' : 'es';
  return LEGAL_DOCUMENTS[document][lang];
}
