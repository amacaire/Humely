import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { visibleGroups, NAV_GROUPS } from '../components/nav/nav-groups';
import { CONFIGURATION_ACCESS, CONFIGURATION_PAGES } from '../components/settings/settings-nav';
import { canAccessPath, requirementFor, satisfies } from './route-access';

const APP_DIR = join(__dirname, '..', 'app', '(app)');
const can = (...granted: string[]) => (p: string) => granted.includes(p);

/** Every page of the signed-in application, as the URL it answers to ([id] segments filled with a sample). */
function pages(dir = APP_DIR, base = ''): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return pages(full, `${base}/${name.replace(/^\[.+\]$/, 'sample-id')}`);
    return name === 'page.tsx' ? [base || '/'] : [];
  });
}
const PAGES = pages();

// The permission catalog of the API: a key written here that the API does not know could never be held by anyone.
const CATALOG = new Set([...readFileSync(join(__dirname, '..', '..', '..', 'api', 'src', 'auth', 'permissions.ts'), 'utf8').matchAll(/key: '([a-z_.]+)'/g)].map((m) => m[1]));
const ALL_KEYS = [...CATALOG].filter((k) => k.includes('.'));

describe('route access rules', () => {
  it('finds the pages of the app (the scan itself is not silently empty)', () => {
    expect(PAGES.length).toBeGreaterThan(100);
    expect(PAGES).toContain('/employees/sample-id');
  });

  it('gives EVERY page of the app a rule — a new page without one fails here, before it ships', () => {
    const unruled = PAGES.filter((p) => requirementFor(p) === null);
    expect(unruled).toEqual([]);
  });

  it('only names permissions that exist in the API catalog', () => {
    const named = new Set<string>();
    for (const page of PAGES) {
      const r = requirementFor(page);
      if (r && (r.kind === 'all' || r.kind === 'any')) r.keys.forEach((k) => named.add(k));
    }
    expect([...named].filter((k) => !CATALOG.has(k))).toEqual([]);
  });

  it('declares a permission on every menu entry and every configuration entry that is not personal', () => {
    expect(NAV_GROUPS.flatMap((g) => g.leaves).filter((l) => !l.permission).map((l) => l.href)).toEqual([]);
  });

  describe('the "Formation Only" member (training.view alone)', () => {
    const formationOnly = can('training.view');
    it('opens the training pages', () => {
      for (const path of ['/formations', '/formations/mes-cours', '/formations/reports', '/formations/some-course', '/training', '/training/some-course']) {
        expect(canAccessPath(path, formationOnly), path).toBe(true);
      }
    });
    it('opens what every member has: their account, the help, their notifications', () => {
      for (const path of ['/settings/account/profile', '/settings/account/security', '/help', '/help/some-article', '/notifications']) {
        expect(canAccessPath(path, formationOnly), path).toBe(true);
      }
    });
    it('does not open anything else — modules, dashboard, configuration, administration', () => {
      for (const path of ['/dashboard', '/campaigns', '/campaigns/new', '/campaigns/library', '/automatisation', '/programs', '/page-templates', '/email-templates', '/phishing-reports',
        '/employees', '/employees/groups', '/employees/import', '/employees/some-id', '/reports', '/reports/archive', '/risk', '/risk/employees', '/sentinel', '/gamification', '/achievements',
        '/knowledge-base', '/settings/organization', '/settings/organization/general', '/settings/organization/users', '/settings/organization/subscription',
        '/settings/smtp', '/settings/training', '/formations/create', '/admin', '/admin/commerce']) {
        expect(canAccessPath(path, formationOnly), path).toBe(false);
      }
    });
  });

  it('a member of several modules opens exactly those modules', () => {
    const member = can('campaigns.view', 'employees.view', 'groups.view');
    expect(canAccessPath('/campaigns', member)).toBe(true);
    expect(canAccessPath('/employees/groups', member)).toBe(true);
    expect(canAccessPath('/formations', member)).toBe(false);
    expect(canAccessPath('/reports', member)).toBe(false);
  });

  it('a member with no permission at all opens only the pages every member has', () => {
    const none = can();
    const open = PAGES.filter((p) => canAccessPath(p, none));
    expect(open.every((p) => /^\/(settings\/account|help|notifications|organizations)(\/|$)/.test(p))).toBe(true);
    expect(open).toContain('/settings/account/profile');
    expect(canAccessPath('/dashboard', none)).toBe(false);
  });

  it('holding the module is not enough for its "new" screen: creating needs its own right', () => {
    expect(canAccessPath('/campaigns/new', can('campaigns.view'))).toBe(false);
    expect(canAccessPath('/campaigns/new', can('campaigns.view', 'campaigns.create'))).toBe(true);
    expect(canAccessPath('/employees/import', can('employees.view'))).toBe(false);
    expect(canAccessPath('/employees/import', can('employees.view', 'employees.create'))).toBe(true);
    expect(canAccessPath('/formations/create', can('training.view'))).toBe(false);
  });

  it('an owner/admin holding every key opens every page of the organisation — and never the platform console', () => {
    const everything = can(...ALL_KEYS);
    for (const page of PAGES.filter((p) => !p.startsWith('/admin'))) expect(canAccessPath(page, everything), page).toBe(true);
    expect(canAccessPath('/admin', everything, false)).toBe(false);
  });

  it('Humely staff open everything, the console included', () => {
    for (const page of PAGES) expect(canAccessPath(page, can(), true), page).toBe(true);
  });

  it('the menu and the route agree: an entry is shown exactly when its page can be opened', () => {
    const subsets = [[], ['training.view'], ['campaigns.view', 'reports.view'], ['employees.view'], ['employees.view', 'groups.view'], ['risk.view'], ['risk.view', 'risk.individual.view'], ['gamification.view'], ['programs.view', 'training.view'], ALL_KEYS];
    for (const granted of subsets) {
      const c = can(...granted);
      const shown = new Set(visibleGroups(c).flatMap((g) => g.leaves.map((l) => l.href)));
      for (const leaf of NAV_GROUPS.flatMap((g) => g.leaves)) {
        expect(canAccessPath(leaf.href, c), `${leaf.href} with [${granted.join(', ')}]`).toBe(shown.has(leaf.href));
      }
    }
  });

  it('the configuration menu and the routes agree as well', () => {
    for (const granted of [[], ['users.view'], ['smtp.view'], ['organization.settings.manage'], ['administration.audit.view']]) {
      const c = can(...granted);
      for (const item of CONFIGURATION_PAGES) {
        expect(canAccessPath(item.href, c), `${item.href} with [${granted.join(', ')}]`).toBe(item.permission ? c(item.permission) : CONFIGURATION_ACCESS.some(c));
      }
    }
  });

  it('an address no rule knows is let through to the app\'s own 404 — the rules protect pages that exist', () => {
    expect(requirementFor('/definitely/not/a/page')).toBeNull();
    expect(canAccessPath('/definitely/not/a/page', can())).toBe(true);
    expect(requirementFor(null)).toBeNull();
  });

  it('ignores the query string, the hash and a trailing slash', () => {
    expect(canAccessPath('/campaigns?create=1&group=abc', can())).toBe(false);
    expect(canAccessPath('/campaigns/#top', can())).toBe(false);
    expect(canAccessPath('/campaigns/', can('campaigns.view'))).toBe(true);
  });

  it('an empty list of keys never opens a page', () => {
    expect(satisfies({ kind: 'all', keys: [] }, can('anything'))).toBe(false);
    expect(satisfies({ kind: 'any', keys: [] }, can('anything'))).toBe(false);
  });
});
