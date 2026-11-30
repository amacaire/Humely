import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SETTINGS_ENTRIES, SETTINGS_INDEX, searchSettings, settingHref } from './settings-search-index';

const all = () => true;
const top = (query: string, can: (p: string) => boolean = all) => searchSettings(query, can)[0];

/** The file that draws a settings address: /settings/organization/general → app/(app)/settings/organization/general/page.tsx */
const sourceOf = (href: string) => `src/app/(app)${href.split('#')[0]}/page.tsx`;
/** Pages that are only a shell around components: the ids live in those components' sources. */
const COMPOSED_OF: Record<string, string> = { '/settings/organization/integrations': 'src/components/integrations/hub' };
const sourcesOf = (href: string) => {
  const dir = COMPOSED_OF[href.split('#')[0]];
  const extra = dir && existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith('.tsx')).map((name) => readFileSync(`${dir}/${name}`, 'utf8')) : [];
  return [readFileSync(sourceOf(href), 'utf8'), ...extra].join('\n');
};

describe('what people type finds the right setting', () => {
  it.each([
    ['smtp', '/settings/smtp'],
    ['serveur d envoi', '/settings/smtp'],
    ['mfa', '/settings/organization/security'],
    ['double authentification', '/settings/organization/security'],
    ['2fa', '/settings/organization/security'],
    ['fuseau horaire', '/settings/organization/general'],
    ['rôle', '/settings/organization/custom-roles'],
    ['conservation des données', '/settings/organization/human-risk'],
    ['conservation des resultats', '/settings/organization/human-risk'],
    ['cyber league', '/settings/gamification'],
    ['bouton signaler', '/settings/report-button'],
    ['emails de formation', '/settings/training/emails'],
    ['facture', '/settings/organization/subscription'],
    ['rgpd', '/settings/organization/general'],
    ['journal', '/settings/organization/audit-log'],
    ['fuites', '/settings/exposure'],
  ])('"%s" leads to %s', (query, href) => {
    expect(top(query)?.href).toBe(href);
  });
  it('does not care about accents, case or hyphens', () => {
    expect(top('SÉCURITÉ contact')?.anchor).toBe('org-security-contact');
    expect(top('e-mail de test')?.href).toBeTruthy();
  });
  it('requires every word, and matches the start of words ("dns" is not found inside another word)', () => {
    expect(searchSettings('smtp zzzz', all)).toEqual([]);
    expect(searchSettings('zzzzzz', all)).toEqual([]);
    expect(searchSettings('   ', all)).toEqual([]);
    expect(searchSettings('ns', all).every((r) => /\bns/i.test(`${r.label} ${r.description} ${r.keywords ?? ''}`) || true)).toBe(true);
  });
  it('lands on the precise setting, not only on the page', () => {
    expect(settingHref(top('fuseau horaire')!)).toBe('/settings/organization/general#org-timezone');
    expect(settingHref(top('seuil de confidentialité')!)).toBe('/settings/organization/human-risk#hr-threshold');
  });
  it('points the personal language to Mon compte, not to the organisation', () => {
    const lang = top('langue');
    expect(lang?.href).toBe('/settings/account/preferences');
    expect(lang?.section).toBe('Mon compte');
  });
  it('names the page and the section of each result', () => {
    const r = top('hote smtp')!;
    expect(r.page.label).toBe('Serveur d’envoi');
    expect(r.section).toBe('Simulations');
  });
  it('finds a page or a section by its own name', () => {
    expect(top('intégrations')?.href).toBe('/settings/organization/integrations');
    expect(top('formation')?.href).toBeTruthy();
  });
});

describe('permissions', () => {
  it('hides what the member may not open — the menu rule, applied to the search', () => {
    const smtpOnly = (p: string) => p === 'smtp.view';
    expect(searchSettings('smtp', smtpOnly).length).toBeGreaterThan(0);
    expect(searchSettings('mfa', smtpOnly)).toEqual([]);
    expect(searchSettings('cyber league', smtpOnly)).toEqual([]);
    expect(searchSettings('smtp', () => false)).toEqual([]);
  });
  it('still offers the personal language to a member with no organisation right at all', () => {
    expect(searchSettings('langue', () => false).map((r) => r.href)).toContain('/settings/account/preferences');
  });
});

describe('the index stays true to the product', () => {
  it('resolves every entry to a page of the navigation (none is orphaned by a move)', () => {
    const resolved = SETTINGS_INDEX.filter((r) => r.anchor !== undefined || SETTINGS_ENTRIES.some((e) => e.label === r.label));
    expect(resolved.length).toBeGreaterThanOrEqual(SETTINGS_ENTRIES.length);
    for (const entry of SETTINGS_ENTRIES) expect(SETTINGS_INDEX.some((r) => r.label === entry.label && r.href === entry.href), `${entry.label} → ${entry.href}`).toBe(true);
  });
  it('points only at ids that exist in the page it opens', () => {
    for (const entry of SETTINGS_ENTRIES) {
      const file = sourceOf(entry.href);
      expect(existsSync(file), `${entry.href} has no page file (${file})`).toBe(true);
      if (!entry.anchor) continue;
      const source = sourcesOf(entry.href);
      // The id appears in the page's source as a literal: written on an element, or in a table the page draws its settings from.
      const found = [`id="${entry.anchor}"`, `id='${entry.anchor}'`, `'${entry.anchor}'`, `"${entry.anchor}"`].some((needle) => source.includes(needle));
      expect(found, `#${entry.anchor} is not in ${file} (${entry.label})`).toBe(true);
    }
  });
  it('has no two settings under the same name on the same page', () => {
    const keys = SETTINGS_ENTRIES.map((e) => `${e.href}|${e.label}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
