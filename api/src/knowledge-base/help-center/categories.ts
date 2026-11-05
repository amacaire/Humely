// Pure module: the help centre's categories — a CLOSED list, in display order. Mirrors the product's own areas (nav-groups.ts)
// so an article sits where the reader would look for the feature. web/src/lib/help-categories.ts must stay identical (parity
// test). An admin-written help article must use one of them (AdminKnowledgeBase DTO).
export const HELP_CATEGORIES = [
  'Prise en main',
  'Campagnes',
  'Formations',
  'Risque humain',
  'Rapports',
  'Cyber League',
  'Organisation',
  'Compte & sécurité',
] as const;
export type HelpCategory = (typeof HELP_CATEGORIES)[number];

export const isHelpCategory = (value: unknown): value is HelpCategory => typeof value === 'string' && (HELP_CATEGORIES as readonly string[]).includes(value);

/** Position of a category in the list (unknown ones last) — the help centre lists articles in this order. */
export const helpCategoryRank = (category: string) => {
  const i = (HELP_CATEGORIES as readonly string[]).indexOf(category);
  return i === -1 ? HELP_CATEGORIES.length : i;
};
