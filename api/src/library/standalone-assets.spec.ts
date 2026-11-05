import { LANDING_BASE_CSS } from './landing-css';
import { DEFAULT_SIMULATION_DOMAIN, FORBIDDEN_REAL_DOMAINS } from './simulation-domain';
import { buildMicrosoft365Standalone } from './standalone-assets';

const { page, email } = buildMicrosoft365Standalone({ domain: DEFAULT_SIMULATION_DOMAIN });
const ALLOWED = new Set(['first_name', 'last_name', 'company_name', 'campaign_name', 'campaign_date', 'link', 'email']);

describe('standalone Microsoft 365 landing page', () => {
  it('is a Humely simulator page with the Microsoft-style look (four coloured squares, sign-in card, footer links)', () => {
    expect(page.body).toContain('class="hx-page hx-t-msft"');
    expect(page.body).toContain('hx-mark4 msft');
    expect(page.body).toMatch(/Se connecter/);
    expect(page.body).toMatch(/Conditions d’utilisation/);
    expect(LANDING_BASE_CSS).toMatch(/hx-mark4\.msft i:nth-child\(1\)\{background:#f25022\}/);
    expect(LANDING_BASE_CSS).toContain('#0067b6');
  });
  it('has a form with email + password + submit, no named field, no script, no external resource, no real domain', () => {
    expect(page.body).toMatch(/<form\b/);
    expect(page.body).toMatch(/type="email"/);
    expect(page.body).toMatch(/type="password"/);
    expect(page.body).toMatch(/type="submit"/);
    expect(page.body).not.toMatch(/<input[^>]*\sname=/i);
    expect(page.body).not.toMatch(/<script|<iframe|javascript:|https?:\/\/|<link\b|@import|url\(/i);
    expect([...page.body.matchAll(/href="([^"]*)"/g)].every((m) => m[1] === '#')).toBe(true);
    for (const real of FORBIDDEN_REAL_DOMAINS) expect(page.body.toLowerCase()).not.toContain(real);
    expect(page.body).not.toMatch(/style="[^"]*(?:padding|margin):[^;"]*\d+px \d+/);
  });
  it('keeps the historical name (so existing campaigns and lists keep working) and only allowed variables', () => {
    expect(page.name).toBe('Connexion Microsoft 365');
    for (const m of page.body.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/gi)) expect(ALLOWED.has(m[1].toLowerCase())).toBe(true);
  });
});

describe('standalone Microsoft 365 e-mail', () => {
  it('uses the classic layout and Microsoft blue, is coherent with the page', () => {
    expect(email.html).toContain('#0067b6');
    expect(email.html).toMatch(/font-size:32px/);
    expect(email.html).toMatch(/text-align:center[^>]*><a href="\{\{link\}\}"[^>]*font-size:18px/);
    expect(email.category).toBe(page.category);
    expect(email.subject).toBe('Action requise : votre mot de passe expire aujourd’hui');
  });
  it('is safe: tracking placeholder only, no external resource, sender on the simulation domain', () => {
    expect(email.html).not.toMatch(/<script|javascript:|https?:\/\/|<img|<iframe/i);
    expect([...email.html.matchAll(/href="([^"]*)"/g)].every((m) => m[1] === '{{link}}')).toBe(true);
    expect(email.senderEmail.endsWith(`.${DEFAULT_SIMULATION_DOMAIN}`)).toBe(true);
    for (const real of FORBIDDEN_REAL_DOMAINS) expect((email.html + email.senderEmail).toLowerCase()).not.toContain(real);
    expect(email.html).not.toMatch(/URGENT ?!|!!!|cher utilisateur|cliquez ici/i);
    for (const m of email.html.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/gi)) expect(ALLOWED.has(m[1].toLowerCase())).toBe(true);
  });
});
