import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONFIGURATION_PAGES } from '../components/settings/settings-nav';
import { attentionBySection, buildDiagnostic, summarize, type DiagnosticFacts } from './settings-diagnostic';

const all = () => true;
const base = (over: Partial<DiagnosticFacts> = {}): DiagnosticFacts => ({ can: all, locale: 'fr', ...over });
const byId = (facts: DiagnosticFacts, id: string) => buildDiagnostic(facts).find((i) => i.id === id);

describe('sending server', () => {
  it('says nothing about a fact it does not know (still loading, or not readable) — never a guess', () => {
    expect(buildDiagnostic(base())).toEqual([]);
    expect(byId(base({ can: () => false, smtp: null }), 'smtp')).toBeUndefined();
  });
  it('needs attention when there is none, when it was never tested, and when its last test failed', () => {
    expect(byId(base({ smtp: null }), 'smtp')?.state).toBe('attention');
    expect(byId(base({ smtp: { host: 'h', lastTestStatus: 'UNTESTED', lastTestedAt: null } }), 'smtp')?.state).toBe('attention');
    expect(byId(base({ smtp: { host: 'h', lastTestStatus: 'FAILED', lastTestedAt: '2026-11-01T10:00:00Z' } }), 'smtp')?.state).toBe('attention');
  });
  it('is in place once tested, and names the host', () => {
    const item = byId(base({ smtp: { host: 'smtp.example.com', lastTestStatus: 'SUCCESS', lastTestedAt: '2026-11-01T10:00:00Z' } }), 'smtp');
    expect(item?.state).toBe('ok');
    expect(item?.detail).toContain('smtp.example.com');
  });
});

describe('sending domain', () => {
  it('needs attention until verified', () => {
    for (const domain of [null, { domain: 'a.fr', status: 'NOT_CONFIGURED' as const }, { domain: 'a.fr', status: 'PENDING' as const }, { domain: 'a.fr', status: 'FAILED' as const }]) expect(byId(base({ domain }), 'domain')?.state).toBe('attention');
    expect(byId(base({ domain: { domain: 'a.fr', status: 'VERIFIED' } }), 'domain')?.state).toBe('ok');
  });
});

describe('advice is not a fault', () => {
  it('suggests MFA, a security contact and a retention without calling them problems', () => {
    const facts = base({ org: { requireMfa: false, contacts: {} }, privacy: { minGroupSize: 5, resultsRetentionMonths: null } });
    expect(byId(facts, 'mfa')?.state).toBe('advice');
    expect(byId(facts, 'contact')?.state).toBe('advice');
    expect(byId(facts, 'retention')?.state).toBe('advice');
  });
  it('is in place when they are set', () => {
    const facts = base({ org: { requireMfa: true, contacts: { securityContact: 'ssi@a.fr' } }, privacy: { minGroupSize: 5, resultsRetentionMonths: 12 } });
    expect(byId(facts, 'mfa')?.state).toBe('ok');
    expect(byId(facts, 'contact')?.detail).toBe('ssi@a.fr');
    expect(byId(facts, 'retention')?.state).toBe('ok');
  });
});

describe('subscription', () => {
  const sub = (over: object) => byId(base({ entitlements: { phase: 'TRIAL', trialDaysLeft: 14, effectivePlan: null, cancelAtPeriodEnd: false, currentPeriodEnd: null, ...over } }), 'subscription');
  it('a trial is advice until its last week, then needs attention', () => {
    expect(sub({ trialDaysLeft: 14 })?.state).toBe('advice');
    expect(sub({ trialDaysLeft: 7 })?.state).toBe('attention');
    expect(sub({ trialDaysLeft: 6 })?.title).toContain('6');
  });
  it('lapsed phases and a cancellation need attention; a live subscription is in place', () => {
    for (const phase of ['GRACE', 'READ_ONLY', 'EXPIRED']) expect(sub({ phase })?.state).toBe('attention');
    expect(sub({ phase: 'SUBSCRIBED', effectivePlan: 'PRO', cancelAtPeriodEnd: true, currentPeriodEnd: '2027-01-01T00:00:00Z' })?.state).toBe('attention');
    expect(sub({ phase: 'SUBSCRIBED', effectivePlan: 'PRO' })?.state).toBe('ok');
    expect(sub({ phase: 'SUBSCRIBED', effectivePlan: 'PRO' })?.title).toContain('Pro');
  });
});

describe('directories', () => {
  it('advises connecting one, flags one that needs a new sign-in, and counts the connected', () => {
    expect(byId(base({ directories: { connected: 0, failing: 0 } }), 'directory')?.state).toBe('advice');
    expect(byId(base({ directories: { connected: 2, failing: 1 } }), 'directory')?.state).toBe('attention');
    expect(byId(base({ directories: { connected: 2, failing: 0 } }), 'directory')?.state).toBe('ok');
  });
});

describe('directories are read honestly', () => {
  it('flags a connected directory where nobody was imported, instead of calling it in place', () => {
    const item = byId(base({ directories: { connected: 1, failing: 0, toFinish: 1, imported: 0 } }), 'directory');
    expect(item?.state).toBe('attention');
    expect(item?.action).toBe('Choisir les collaborateurs');
  });
  it('lets a failing directory win over one to finish, and says how many people are imported when all is well', () => {
    expect(byId(base({ directories: { connected: 2, failing: 1, toFinish: 1 } }), 'directory')?.title).toContain('demande');
    expect(byId(base({ directories: { connected: 1, failing: 0, toFinish: 0, imported: 128 } }), 'directory')?.detail).toContain('128');
    expect(byId(base({ directories: { connected: 1, failing: 0, toFinish: 0, imported: 0 } }), 'directory')?.detail).toContain('Aucun collaborateur');
  });
});

describe('every line is actionable', () => {
  const everything = () => buildDiagnostic(base({
    smtp: null, domain: null, org: { requireMfa: false }, privacy: { minGroupSize: 5, resultsRetentionMonths: null }, directories: { connected: 0, failing: 0 },
    entitlements: { phase: 'TRIAL', trialDaysLeft: 3, effectivePlan: null, cancelAtPeriodEnd: false, currentPeriodEnd: null },
  }));
  it('gives each line the label of the button that fixes it', () => {
    const items = everything();
    expect(items.length).toBeGreaterThanOrEqual(6);
    for (const item of items) expect(item.action.length, item.id).toBeGreaterThan(3);
  });
  it('words what to do like the product does', () => {
    const byIdLabel = Object.fromEntries(everything().map((i) => [i.id, i.action]));
    expect(byIdLabel).toMatchObject({ domain: 'Configurer mon domaine', mfa: 'Configurer l’authentification', contact: 'Ajouter un contact', retention: 'Gérer la conservation', directory: 'Connecter un annuaire' });
  });
  it('leads to a field that really exists on the page it opens', () => {
    for (const item of everything()) {
      if (!item.anchor) continue;
      const file = `src/app/(app)${item.href}/page.tsx`;
      expect(existsSync(file), file).toBe(true);
      const dirs = item.href === '/settings/organization/integrations' ? 'src/components/integrations/hub' : null;
      const source = [readFileSync(file, 'utf8'), ...(dirs ? readdirSync(dirs).map((n) => readFileSync(`${dirs}/${n}`, 'utf8')) : [])].join('\n');
      const found = [`id="${item.anchor}"`, `id='${item.anchor}'`, `'${item.anchor}'`, `"${item.anchor}"`].some((needle) => source.includes(needle));
      expect(found, `#${item.anchor} is not in ${file} (${item.id})`).toBe(true);
    }
  });
});

describe('permissions and summaries', () => {
  it('shows a member only what their permissions let them read', () => {
    const facts = base({ can: (p) => p === 'smtp.view', smtp: null, domain: null, org: { requireMfa: false }, directories: { connected: 0, failing: 0 } });
    expect(buildDiagnostic(facts).map((i) => i.id)).toEqual(['smtp']);
  });
  it('counts what needs attention per section, and in total', () => {
    const items = buildDiagnostic(base({ smtp: null, domain: null, org: { requireMfa: true, contacts: { securityContact: 'x' } } }));
    expect(attentionBySection(items)).toEqual({ simulations: 2 });
    expect(summarize(items)).toEqual({ attention: 2, advice: 0, ok: 2 });
  });
  it('only leads to pages that exist in the menu', () => {
    const facts = base({ smtp: null, domain: null, org: { requireMfa: false }, entitlements: { phase: 'TRIAL', trialDaysLeft: 3, effectivePlan: null, cancelAtPeriodEnd: false, currentPeriodEnd: null }, privacy: { minGroupSize: 5, resultsRetentionMonths: null }, directories: { connected: 0, failing: 0 } });
    const hrefs = new Set(CONFIGURATION_PAGES.map((p) => p.href));
    for (const item of buildDiagnostic(facts)) expect(hrefs.has(item.href), item.id).toBe(true);
  });
});
