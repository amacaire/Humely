// The one place that says what a URL of the signed-in application needs. Pure (Vitest-testable), and built from the very data that draws the menus —
// so a page can never be reachable by link while hidden in the menu, nor shown in the menu while its API refuses it.
//
// Sources, in this order of precision (the longest matching address wins):
//   1. every entry of the product menu (nav-groups.ts) and of the Configuration menu (settings-nav.ts) — the permission each already declares;
//   2. EXTRA_RULES below, for the pages that are in no menu (the "new" and "import" screens, the dashboard, the portfolio…).
//
// This is a FRONT-END convenience and a courtesy (a clear "Accès réservé" instead of a page that cannot load). It is never the protection:
// the API re-checks every call (PermissionsGuard, deny by default). The test src/lib/route-access.test.ts lists every page of the app and fails when one has no rule.

import { NAV_GROUPS } from '../components/nav/nav-groups';
import { ACCOUNT_NAV, CONFIGURATION_ACCESS, CONFIGURATION_PAGES } from '../components/settings/settings-nav';

export type Requirement =
  | { kind: 'member' } // any signed-in member of the organisation
  | { kind: 'all'; keys: string[] }
  | { kind: 'any'; keys: string[] }
  | { kind: 'platform' }; // Humely staff only

type Rule = { prefix?: string; pattern?: RegExp; requirement: Requirement };

const need = (...keys: string[]): Requirement => ({ kind: 'all', keys });
const MEMBER: Requirement = { kind: 'member' };

/** Pages that belong to no menu, each with the permission its API requires. */
const EXTRA_RULES: Rule[] = [
  { prefix: '/dashboard', requirement: need('analytics.view') },
  // Creating needs more than looking: the entry points of the "new" screens, before the form is shown.
  { prefix: '/campaigns/new', requirement: need('campaigns.create') },
  { prefix: '/email-templates/new', requirement: need('templates.create') },
  { prefix: '/page-templates/new', requirement: need('templates.create') },
  { prefix: '/employees/import', requirement: need('employees.create') },
  { prefix: '/formations/create', requirement: need('training.create') },
  { prefix: '/programs/new', requirement: need('programs.create') },
  { prefix: '/knowledge-base/new', requirement: need('knowledge_base.create') },
  { prefix: '/settings/organization/users/new', requirement: need('users.create') },
  { prefix: '/knowledge-base', requirement: need('knowledge_base.view') },
  // The preview of the post-simulation page reads the scenario library.
  { prefix: '/learning-preview', requirement: need('templates.view') },
  // The cabinet portfolio (resellers): bounded by the caller's portfolio memberships on the server, not by an organisation role.
  { prefix: '/organizations', requirement: MEMBER },
  { prefix: '/help', requirement: MEMBER },
  { prefix: '/notifications', requirement: MEMBER },
  { prefix: '/admin', requirement: { kind: 'platform' } },
  // Configuration: the home and any section not listed below need at least one configuration right (the section's own check applies on top).
  { prefix: '/settings', requirement: { kind: 'any', keys: CONFIGURATION_ACCESS } },
  { prefix: '/settings/account', requirement: MEMBER },
];

function buildRules(): Rule[] {
  const rules: Rule[] = [...EXTRA_RULES];
  for (const leaf of NAV_GROUPS.flatMap((g) => g.leaves)) {
    // A leaf without a permission would be open to every role: it gets NO rule here, which the access test reports as an error.
    if (!leaf.permission) continue;
    const requirement = need(leaf.permission);
    for (const prefix of [leaf.href, ...(leaf.alsoActiveFor ?? [])]) rules.push({ prefix, requirement });
    for (const pattern of leaf.alsoActivePatterns ?? []) rules.push({ pattern, requirement });
  }
  for (const item of CONFIGURATION_PAGES) {
    // A configuration page that names no permission of its own (the overview) is for whoever may open at least one configuration page — never every member.
    const requirement: Requirement = item.permission ? need(item.permission) : { kind: 'any', keys: CONFIGURATION_ACCESS };
    for (const prefix of [item.href, ...(item.alsoActiveOn ?? [])]) rules.push({ prefix, requirement });
  }
  for (const item of ACCOUNT_NAV) rules.push({ prefix: item.href, requirement: MEMBER });
  return rules;
}

const RULES = buildRules();
const PATTERN_WEIGHT = 10_000;
const owns = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

/** What this URL needs, or null when no rule knows it (a 404, or a page the access test would have flagged). Query string and hash are ignored. */
export function requirementFor(pathname: string | null | undefined): Requirement | null {
  if (!pathname) return null;
  const path = pathname.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  let best: { weight: number; requirement: Requirement } | null = null;
  for (const rule of RULES) {
    const weight = rule.pattern ? (rule.pattern.test(path) ? PATTERN_WEIGHT : -1) : rule.prefix && owns(path, rule.prefix) ? rule.prefix.length : -1;
    if (weight >= 0 && (!best || weight > best.weight)) best = { weight, requirement: rule.requirement };
  }
  return best?.requirement ?? null;
}

export type Can = (permission: string) => boolean;

export function satisfies(requirement: Requirement, can: Can, isPlatformAdmin = false): boolean {
  if (requirement.kind === 'member') return true;
  if (requirement.kind === 'platform') return isPlatformAdmin;
  // Humely staff hold every right of every organisation (the server grants it too: PermissionsGuard).
  if (isPlatformAdmin) return true;
  if (requirement.kind === 'all') return requirement.keys.length > 0 && requirement.keys.every(can);
  return requirement.keys.some(can);
}

/**
 * May this member open this URL? An address no rule knows is allowed through (the app answers 404): the protection of a page that exists is
 * the rule written for it, enforced by the access test; the protection of its DATA is the API.
 */
export function canAccessPath(pathname: string | null | undefined, can: Can, isPlatformAdmin = false): boolean {
  const requirement = requirementFor(pathname);
  return requirement === null ? true : satisfies(requirement, can, isPlatformAdmin);
}
