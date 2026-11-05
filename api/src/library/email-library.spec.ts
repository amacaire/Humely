import { DEFAULT_SIMULATION_DOMAIN, FORBIDDEN_REAL_DOMAINS } from './simulation-domain';
import { LANDING_BASE_CSS } from './landing-css';
import { buildEmailLibrary } from './email-library';
import { buildLibrary } from './registry';

const ctx = { domain: DEFAULT_SIMULATION_DOMAIN };
const emails = buildEmailLibrary(ctx);
const scenarios = new Map(buildLibrary(ctx).map((t) => [t.slug, t]));
const ALLOWED = new Set(['first_name', 'last_name', 'company_name', 'campaign_name', 'campaign_date', 'link', 'email']);

describe('e-mail template library', () => {
  it('ships ten distinct e-mail templates, one per landing-page template', () => {
    expect(emails).toHaveLength(10);
    expect(new Set(emails.map((e) => e.slug)).size).toBe(10);
    expect(new Set(emails.map((e) => e.name)).size).toBe(10);
    expect(new Set(emails.map((e) => e.scenarioSlug))).toEqual(new Set(scenarios.keys()));
  });
});

describe.each(emails.map((e) => [e.slug, e] as const))('e-mail template %s', (_slug, e) => {
  const scenario = scenarios.get(e.scenarioSlug)!;
  it('is coherent with its landing page: same simulated brand and colour, same category', () => {
    expect(e.brand).toEqual(scenario.email.brand);
    expect(e.category).toBe(scenario.category);
    expect(`${LANDING_BASE_CSS}${scenario.landing.body}`.toLowerCase()).toContain(e.brand.color.toLowerCase());
    expect(e.html).toContain(e.brand.name);
  });
  it('has the classic structure: brand wordmark, divider, one centred button, grey footer', () => {
    expect(e.html).toMatch(/font-size:32px/);
    expect(e.html).toMatch(/height:2px;background-color:#d4d4d4/);
    expect(e.html).toMatch(/text-align:center[^>]*><a href="\{\{link\}\}"[^>]*font-size:18px/);
    expect(e.html).toMatch(/background-color:#c8c8c8/);
    expect(e.html).toMatch(/Bonjour \{\{first_name\}\},/);
  });
  it('is safe and sanitizer-proof: tracking placeholder only, no external resource, allowed variables, single-value CSS', () => {
    expect(e.html).not.toMatch(/<script|javascript:|https?:\/\/|<img|<iframe|onerror=|onclick=/i);
    const hrefs = [...e.html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    expect(hrefs.length).toBeGreaterThanOrEqual(2);
    expect(hrefs.every((h) => h === '{{link}}')).toBe(true);
    for (const v of [...e.html.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/gi)].map((m) => m[1].toLowerCase())) expect(ALLOWED.has(v)).toBe(true);
    expect(e.html).not.toMatch(/\{\{\s*(password|real_token|token|secret)\s*\}\}/i);
    expect(e.html).not.toMatch(/(?:padding|margin):[^;"]*\d+px \d+/);
    for (const real of FORBIDDEN_REAL_DOMAINS) expect((e.html + e.subject + e.name).toLowerCase()).not.toContain(real);
  });
  it('reads as a real notification, not a caricature', () => {
    expect(e.subject.length).toBeGreaterThan(15);
    expect(e.subject.length).toBeLessThanOrEqual(255);
    expect(e.name.length).toBeLessThanOrEqual(255);
    expect(`${e.subject} ${e.html}`).not.toMatch(/URGENT ?!|!!!|cher utilisateur|cliquez ici/i);
    expect(e.html.replace(/<[^>]+>/g, ' ').length).toBeGreaterThan(350);
  });
});
