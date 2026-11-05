// Pure module (Jest-testable): what the boot sync must do to make the database match the repository's help articles.
import type { HelpArticleSource } from './content';

/** A help-centre row as the sync reads it (global, ADMIN audience). */
export type HelpRow = { id: string; slug: string | null; title: string; summary: string | null; body: string; category: string; sortOrder: number; isActive: boolean };

/**
 * Articles that existed in databases before the help centre was versioned, written by hand in the admin UI: adopted by their
 * old title (same id — links and feedback are kept) instead of being duplicated next to their repository version.
 */
export const LEGACY_TITLES: Record<string, string[]> = {
  'niveaux-difficulte': ['Comprendre les niveaux de difficulté d\'un scénario', 'Comprendre les niveaux de difficulté d’un scénario'],
  'activer-cyber-league': ['Activer la Cyber League pour vos équipes'],
  'assigner-formation': ['Assigner une formation à vos employés'],
  'roles-et-permissions': ['Comprendre les rôles OWNER, ADMIN et ANALYST'],
  'envoi-automatique-rapports': ['Programmer l’envoi automatique de vos rapports', 'Programmer l\'envoi automatique de vos rapports'],
  'lire-risque-humain': ['Lire le tableau de bord du risque humain'],
};

export type SyncAction =
  | { kind: 'create'; source: HelpArticleSource; body: string }
  | { kind: 'update'; id: string; source: HelpArticleSource; body: string; adopt: boolean }
  | { kind: 'retire'; id: string; slug: string };

/**
 * `sanitize`: the same sanitiser every article body goes through, applied BEFORE comparing — so an article whose sanitised body
 * is already stored counts as unchanged and keeps its "mis à jour le" date. A repository article no longer in the list is
 * retired (made inactive, never deleted: its feedback stays). Articles written in the admin UI (no slug) are never touched,
 * except to be adopted by a legacy title.
 */
export function planHelpSync(sources: HelpArticleSource[], rows: HelpRow[], sanitize: (html: string) => string): SyncAction[] {
  const actions: SyncAction[] = [];
  const bySlug = new Map(rows.filter((r) => r.slug).map((r) => [r.slug!, r]));
  const adoptable = rows.filter((r) => !r.slug);
  const taken = new Set<string>();
  for (const source of sources) {
    const body = sanitize(source.body);
    const current = bySlug.get(source.slug);
    if (current) {
      const same = current.title === source.title && current.summary === source.summary && current.body === body && current.category === source.category && current.sortOrder === source.order && current.isActive;
      if (!same) actions.push({ kind: 'update', id: current.id, source, body, adopt: false });
      continue;
    }
    const legacy = adoptable.find((r) => !taken.has(r.id) && (LEGACY_TITLES[source.slug] ?? []).includes(r.title));
    if (legacy) {
      taken.add(legacy.id);
      actions.push({ kind: 'update', id: legacy.id, source, body, adopt: true });
    } else {
      actions.push({ kind: 'create', source, body });
    }
  }
  const slugs = new Set(sources.map((s) => s.slug));
  for (const row of rows) if (row.slug && !slugs.has(row.slug) && row.isActive) actions.push({ kind: 'retire', id: row.id, slug: row.slug });
  return actions;
}
