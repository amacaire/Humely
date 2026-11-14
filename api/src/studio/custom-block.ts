import { collectAssetIds, validateBlockDocument, type TemplateBlock } from '../common/template-compiler/block-schema';

/** A broken rule, in words for the user. The HTTP layer turns it into a 400; this module stays free of Nest so Jest can load it. */
export class ComponentRuleError extends Error {}

// Pure rules for an organisation's reusable components (Jest-testable: no database, no Nest runtime).

export const CUSTOM_BLOCK_KINDS = ['email', 'page', 'both'] as const;
export type CustomBlockKind = (typeof CUSTOM_BLOCK_KINDS)[number];
export const MAX_CUSTOM_BLOCKS_PER_ORG = 100;
export const MAX_BLOCKS_PER_COMPONENT = 20;

/** The blocks of a component, validated exactly like the blocks of a document (same schema, same limits, same link rules). */
export function validateComponentBlocks(input: unknown): { blocks: TemplateBlock[]; assetIds: string[] } {
  if (!Array.isArray(input) || input.length === 0) throw new ComponentRuleError('Un composant contient au moins un bloc.');
  if (input.length > MAX_BLOCKS_PER_COMPONENT) throw new ComponentRuleError(`Un composant contient ${MAX_BLOCKS_PER_COMPONENT} blocs au plus.`);
  let doc;
  try {
    doc = validateBlockDocument({ version: 1, blocks: input, designTokens: {} });
  } catch (error) {
    throw new ComponentRuleError((error as Error).message);
  }
  return { blocks: doc.blocks, assetIds: collectAssetIds(doc) };
}

export function normaliseComponentName(name: string): string {
  const n = name.replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!n) throw new ComponentRuleError('Donnez un nom au composant.');
  return n;
}

export function normaliseCategory(category: string | undefined): string {
  return (category ?? '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Général';
}

/** The name of a copy: « X (copie) », « X (copie 2) »… the first one not already taken, within the 80 characters. */
export function copyName(name: string, existing: Iterable<string>): string {
  const taken = new Set([...existing].map((n) => n.toLowerCase()));
  const root = name.replace(/ \(copie(?: \d+)?\)$/, '');
  for (let i = 1; i < 1000; i += 1) {
    const suffix = i === 1 ? ' (copie)' : ` (copie ${i})`;
    const candidate = `${root.slice(0, 80 - suffix.length)}${suffix}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return `${root.slice(0, 60)} (copie)`;
}
