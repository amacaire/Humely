// Pure helpers behind the access-rights screens (users, roles). No React, no fetch — unit-tested.
//
// The UI never edits "grants" and "revokes" directly: it edits the DESIRED effective permission set,
// and `toGrantsRevokes` derives the two arrays the API stores relative to the role's baseline. That
// is what lets the screens speak in levels per module (Aucun / Consulter / Gérer) instead of ~50
// checkboxes whose meaning (inherited? added? removed?) the person had to reconstruct themselves.

export type PermissionCategory = { key: string; icon: string; label: string; permissions: Array<{ key: string; label: string }> };
export type Catalog = { catalog: PermissionCategory[]; roleDefaults: Record<string, string[]> };
export type Level = 'none' | 'view' | 'manage' | 'custom';

/** Read-only keys that make up the "Consulter" level of a module. Person-level data
 * (`*.individual.view`, `*.detailed.view`) is deliberately NOT part of it: seeing named individual
 * results is a more sensitive decision than seeing the module, so it comes with "Gérer" (or a
 * fine-grained adjustment), never silently with "Consulter". */
export function isConsultKey(key: string): boolean {
  if (key.includes('.individual.') || key.includes('.detailed.')) return false;
  return key.endsWith('.view') || key === 'templates.use_library';
}

export function consultKeys(category: PermissionCategory): string[] {
  return category.permissions.map((p) => p.key).filter(isConsultKey);
}

export function levelOf(category: PermissionCategory, effective: Set<string>): Level {
  const keys = category.permissions.map((p) => p.key);
  const held = keys.filter((k) => effective.has(k));
  if (held.length === 0) return 'none';
  if (held.length === keys.length) return 'manage';
  const consult = consultKeys(category);
  if (consult.length > 0 && held.length === consult.length && consult.every((k) => effective.has(k))) return 'view';
  return 'custom';
}

/** Levels actually offered for a module: "Consulter" only when the module has read-only keys AND
 * "Consulter" differs from "Gérer" (a module with a single settings key is just on/off). */
export function levelsFor(category: PermissionCategory): Level[] {
  const consult = consultKeys(category);
  return consult.length > 0 && consult.length < category.permissions.length ? ['none', 'view', 'manage'] : ['none', 'manage'];
}

/** Applies a level to one module. `editable` = keys the acting person may touch (they can only
 * hand out or take away what they hold themselves); every other key keeps its current state. */
export function applyLevel(category: PermissionCategory, level: Exclude<Level, 'custom'>, effective: Set<string>, editable?: Set<string>): Set<string> {
  const next = new Set(effective);
  const target = new Set(level === 'none' ? [] : level === 'view' ? consultKeys(category) : category.permissions.map((p) => p.key));
  for (const { key } of category.permissions) {
    if (editable && !editable.has(key)) continue;
    if (target.has(key)) next.add(key);
    else next.delete(key);
  }
  return next;
}

/** What the API stores for a person: additions to and removals from the role's own baseline. */
export function toGrantsRevokes(baseline: string[], desired: Set<string>): { grants: string[]; revokes: string[] } {
  const base = new Set(baseline);
  return {
    grants: [...desired].filter((k) => !base.has(k)).sort(),
    revokes: [...base].filter((k) => !desired.has(k)).sort(),
  };
}

export function effectiveFrom(baseline: string[], grants: string[], revokes: string[]): Set<string> {
  const set = new Set(baseline);
  for (const k of grants) set.add(k);
  for (const k of revokes) set.delete(k);
  return set;
}

/** Plain-language one-liner of what a permission set allows, module by module. */
export function summarize(catalog: PermissionCategory[], effective: Set<string>): { manage: string[]; view: string[]; partial: string[] } {
  const out = { manage: [] as string[], view: [] as string[], partial: [] as string[] };
  for (const category of catalog) {
    const level = levelOf(category, effective);
    if (level === 'manage') out.manage.push(category.label);
    else if (level === 'view') out.view.push(category.label);
    else if (level === 'custom') out.partial.push(category.label);
  }
  return out;
}

export function sameSet(a: Iterable<string>, b: Iterable<string>): boolean {
  const left = new Set(a);
  const right = new Set(b);
  return left.size === right.size && [...left].every((k) => right.has(k));
}
