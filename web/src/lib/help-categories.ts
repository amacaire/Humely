// The help centre's categories, in display order — identical to api/src/knowledge-base/help-center/categories.ts (parity test).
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

/** The first steps: shown first, as a numbered path. */
export const START_CATEGORY: HelpCategory = 'Prise en main';
