// The register of public claims, made enforceable (docs/commercial/REGISTRE_AFFIRMATIONS_HUMELY.md). Three guards:
//  1. the public comparison table is bound to what each plan REALLY includes (api/src/commercial/catalog.ts): it can never say Essentiel has what it does not;
//  2. what is decided but not shipped may only be worded with the two sanctioned phrases, and never as a plain "included" check mark;
//  3. no marketing page carries a promise the founder excluded (refund guarantee, certification obtained, a DPA as a feature, "en production", the retired Académie plan).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AI_MONTHLY_REQUESTS, AVAILABILITY, PLAN_ENTITLEMENTS, PLAN_MARKETING, PLANNED_FEATURES, SENTINEL_AVAILABILITY } from './commercial/catalog';
import { FAQ_CATEGORIES } from './faq';
import { FEATURE_CATEGORIES } from './pricing';
import { isNotShippedYet } from '../components/marketing/IncludeMark';

const rows = FEATURE_CATEGORIES.flatMap((c) => c.rows);
const plan = (id: 'essentiel' | 'pro' | 'entreprise') => PLAN_ENTITLEMENTS[id];

describe('the public comparison table says what each plan really includes', () => {
  it('every row bound to a feature or a module matches the entitlements of Essentiel, of Pro and of Entreprise', () => {
    const bound = rows.filter((r) => r.feature || r.module);
    expect(bound.length).toBeGreaterThan(8);
    for (const r of bound) {
      for (const id of ['essentiel', 'pro', 'entreprise'] as const) {
        const has = r.feature ? (plan(id).features as readonly string[]).includes(r.feature) : (plan(id).modules as readonly string[]).includes(r.module!);
        const shown = r[id] === true || typeof r[id] === 'string';
        expect(shown, `« ${r.label} » : ${id}`).toBe(has);
      }
    }
  });
  it('the AI quota shown is the quota applied', () => {
    const ai = rows.find((r) => r.feature === 'ai.assistant')!;
    expect(ai.essentiel).toBe(`${AI_MONTHLY_REQUESTS.essentiel} requêtes par mois`);
    expect(ai.pro).toBe(`${AI_MONTHLY_REQUESTS.pro} requêtes par mois`);
    expect(PLAN_ENTITLEMENTS.essentiel.quotas['ai.requests'].MONTH).toBe(AI_MONTHLY_REQUESTS.essentiel);
    expect(PLAN_ENTITLEMENTS.pro.quotas['ai.requests'].MONTH).toBe(AI_MONTHLY_REQUESTS.pro);
    expect(ai.entreprise).toBe(`${AI_MONTHLY_REQUESTS.entreprise.toLocaleString('fr-FR')} requêtes par mois`);
    expect(PLAN_ENTITLEMENTS.entreprise.quotas['ai.requests'].MONTH).toBe(AI_MONTHLY_REQUESTS.entreprise);
  });
  it('Entreprise is a strict superset of Pro, and every Entreprise-only row is one the catalogue really gates', () => {
    for (const m of PLAN_ENTITLEMENTS.pro.modules) expect(PLAN_ENTITLEMENTS.entreprise.modules).toContain(m);
    for (const f of PLAN_ENTITLEMENTS.pro.features) expect(PLAN_ENTITLEMENTS.entreprise.features).toContain(f);
    const onlyEnterprise = rows.filter((r) => r.entreprise === true && r.pro === false);
    expect(onlyEnterprise.length).toBeGreaterThanOrEqual(2);
    for (const r of onlyEnterprise) expect(r.feature, `« ${r.label} » is sold as Entreprise-only: it must be bound to a gated feature`).toBeDefined();
  });
  it('what is not shipped carries a sanctioned wording, never a check mark', () => {
    const sentinel = rows.find((r) => r.label.startsWith('Humely Sentinel'))!;
    const vault = rows.find((r) => r.label.startsWith('Humely Vault'))!;
    expect(sentinel.pro).toBe(SENTINEL_AVAILABILITY);
    expect(vault.pro).toBe(PLANNED_FEATURES.vault.availability);
    for (const r of [sentinel, vault]) { expect(r.essentiel).toBe(false); expect(r.pro).not.toBe(true); expect(r.entreprise).toBe(r.pro); }
    const sso = rows.find((r) => r.label.startsWith('Authentification unique'))!;
    expect(sso).toMatchObject({ essentiel: false, pro: false, entreprise: PLANNED_FEATURES.sso.availability });
    expect(Object.values(AVAILABILITY).sort()).toEqual(['Bientôt', 'Disponible à la commercialisation']);
  });
  it('Vault and SSO are in no plan: nothing can switch on by accident', () => {
    for (const id of ['essentiel', 'pro', 'entreprise'] as const) {
      const all = [...PLAN_ENTITLEMENTS[id].features, ...PLAN_ENTITLEMENTS[id].modules] as string[];
      expect(all).not.toContain('vault');
      expect(all).not.toContain('sso');
    }
  });
  it('the plan cards say the same about Sentinel, Vault and SSO as the table', () => {
    expect(PLAN_MARKETING.pro.includes.join(' | ')).toContain(`sécurité des comptes Microsoft 365 : ${SENTINEL_AVAILABILITY.toLowerCase()}`);
    expect(PLAN_MARKETING.pro.includes.join(' | ')).toContain(`gestionnaire de mots de passe : ${AVAILABILITY.atLaunch.toLowerCase()}`);
    expect(PLAN_MARKETING.entreprise.includes.join(' | ')).toContain(`(SSO) : ${AVAILABILITY.soon.toLowerCase()}`);
  });
  it('an item that is not shipped is recognised as such, so it never gets the check mark of what is included', () => {
    for (const item of [...PLAN_MARKETING.pro.includes, ...PLAN_MARKETING.entreprise.includes]) {
      const notShipped = /sentinel|vault|sso/i.test(item);
      expect(isNotShippedYet(item), item).toBe(notShipped);
    }
  });
  it('three offers exist: the retired Académie plan is nowhere in the plans', () => {
    expect(Object.keys(PLAN_MARKETING).sort()).toEqual(['entreprise', 'essentiel', 'pro']);
  });
});

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? files(full) : /\.(tsx?|md)$/.test(name) ? [full] : [];
  });
}
const root = join(__dirname, '..');
/** Comments explain the rule ("never 'en production'"): they are not public text. */
const withoutComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const publicText = [...files(join(root, 'app/(marketing)')), ...files(join(root, 'components/marketing')), join(root, 'lib/faq.ts'), join(root, 'lib/pricing.ts'), join(root, 'lib/commercial/catalog.ts')]
  .filter((f) => !f.endsWith('.test.ts'))
  .map((file) => ({ file, text: withoutComments(readFileSync(file, 'utf8')) }));
/** Pages that quote a forbidden sentence precisely to say Humely never says it (the conformity pages' "what we do not promise" lists). */
const QUOTES_WHAT_IT_NEVER_SAYS = ['app/(marketing)/conformite/page.tsx'];
/** The legal pages carry visible, amber "to complete" markers (<Todo>) for what is not final yet: a DPA named there is a placeholder, not a feature. */
const dpaOutsideTodo = (text: string) => text.split('\n').filter((line) => /\bDPA\b/.test(line) && !line.includes('<Todo>')).length > 0;

describe('no public page carries a promise the founder excluded', () => {
  const banned: Array<[string, RegExp]> = [
    ['a refund guarantee (no refund on a started period)', /satisfait ou rembours|remboursement garanti|rembours[ée]s? (sous|dans) \d+ jours/i],
    ['"en production" for something not shipped', /\ben production\b/i],
    ['a certification Humely does not hold', /\b(certifié|certifiée|certified)\b[^.]{0,30}(ISO|SOC|HDS)|Humely (est|est désormais) certifi/i],
    ['the retired Académie plan, sold as an offer', /offre Acad[ée]mie|plan Acad[ée]mie|Acad[ée]mie seule|Essayer Acad[ée]mie/i],
    ['a conformity guarantee', /vous serez conforme|garantit la conformit|conformit[ée] garantie/i],
  ];
  for (const [what, pattern] of banned) {
    it(`never says: ${what}`, () => {
      const hits = publicText.filter((f) => !QUOTES_WHAT_IT_NEVER_SAYS.some((q) => f.file.endsWith(q)) && pattern.test(f.text)).map((f) => f.file.replace(root, ''));
      expect(hits).toEqual([]);
    });
  }
  it('never lists a DPA as a feature before it exists and is ready to sign (only as a visible placeholder on a legal page)', () => {
    expect(publicText.filter((f) => dpaOutsideTodo(f.text)).map((f) => f.file.replace(root, ''))).toEqual([]);
  });
  it('the FAQ promises no hosting place, no support channel, no certification (decisions still open)', () => {
    const all = FAQ_CATEGORIES.flatMap((c) => c.entries).map((e) => `${e.q} ${e.a}`).join(' ');
    expect(all).not.toMatch(/h[ée]berg[ée]es? (en|à|dans)|datacenter|SOC ?2|ISO 27001 certifi/i);
  });
  it('Sentinel is never offered as a trial or a purchase while it is only "Disponible à la commercialisation"', () => {
    const page = publicText.find((f) => f.file.endsWith('produits/sentinel/page.tsx'))!;
    expect(page.text).toContain('SENTINEL_AVAILABILITY');
    expect(page.text).not.toMatch(/Essayer Sentinel|href="\/signup"/);
  });
});
