import { buildTeachableMoment, gradeAnswer, validateTeachableMoment, type MomentInput } from '../learning/engine';
import { DEFAULT_SIMULATION_DOMAIN, FORBIDDEN_REAL_DOMAINS, isForbiddenDomain, simulationAddress, simulationDomain } from './simulation-domain';
import { renderEmailHtml, renderEmailText } from './email-kit';
import { buildLibrary } from './registry';
import { DIFFICULTIES, LIBRARY_CATEGORIES } from './types';

const DOMAIN = DEFAULT_SIMULATION_DOMAIN;
const library = buildLibrary({ domain: DOMAIN });
const ALLOWED_VARIABLES = new Set(['first_name', 'last_name', 'company_name', 'campaign_name', 'campaign_date', 'link', 'email']);
const FORBIDDEN_VARIABLES = /\{\{\s*(password|real_token|token|secret)\s*\}\}/i;
const variablesIn = (text: string) => [...text.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/gi)].map((m) => m[1].toLowerCase());

const input = (t: (typeof library)[number], path: MomentInput['path'] = 'CLICKED'): MomentInput => ({
  scenario: { hasScenario: true, name: t.name, category: t.category, difficulty: t.difficulty, senderName: t.sender.name, senderEmail: simulationAddress(DOMAIN, t.sender.subdomain, t.sender.local), subject: t.email.subject, bodyHtml: renderEmailHtml(t.email), authorRedFlags: [], hasLandingPage: true },
  path, locale: 'fr', organizationName: 'Acme', firstName: 'Léa', lastName: 'Martin', campaignName: 'Test',
  curated: { ...t.curated, key: t.slug.replace(/[^a-z0-9]/gi, '').toUpperCase(), version: t.version, locale: 'fr', redFlags: t.curated.redFlags },
});

describe('simulation domain', () => {
  it('defaults to a reserved, never-resolvable domain and refuses real services', () => {
    expect(simulationDomain(undefined)).toBe(DEFAULT_SIMULATION_DOMAIN);
    expect(DEFAULT_SIMULATION_DOMAIN.endsWith('.example')).toBe(true);
    expect(simulationDomain('login.simulations.example')).toBe('login.simulations.example');
    for (const real of ['microsoft.com', 'sub.google.com', 'docusign.com', 'dropbox.com', 'salesforce.com']) {
      expect(isForbiddenDomain(real)).toBe(true);
      expect(simulationDomain(real)).toBe(DEFAULT_SIMULATION_DOMAIN);
    }
    expect(simulationDomain('not a host')).toBe(DEFAULT_SIMULATION_DOMAIN);
  });
  it('is configurable and flows into every sender address', () => {
    const custom = buildLibrary({ domain: 'sim.acme-security.example' });
    for (const t of custom) expect(simulationAddress('sim.acme-security.example', t.sender.subdomain, t.sender.local).endsWith('.sim.acme-security.example')).toBe(true);
  });
});

describe('library — catalogue', () => {
  it('ships exactly ten distinct, versioned templates', () => {
    expect(library).toHaveLength(10);
    expect(new Set(library.map((t) => t.slug)).size).toBe(10);
    expect(new Set(library.map((t) => t.name)).size).toBe(10);
    for (const t of library) expect(t.version).toBeGreaterThanOrEqual(1);
  });
  it('covers all four difficulty levels, most library categories and many motivations', () => {
    const counts = Object.fromEntries(DIFFICULTIES.map((d) => [d, library.filter((t) => t.difficulty === d).length]));
    for (const d of DIFFICULTIES) expect(counts[d]).toBeGreaterThanOrEqual(1);
    expect(new Set(library.map((t) => t.libraryCategory)).size).toBeGreaterThanOrEqual(6);
    for (const t of library) expect(LIBRARY_CATEGORIES).toContain(t.libraryCategory);
    expect(new Set(library.flatMap((t) => t.motivations)).size).toBeGreaterThanOrEqual(8);
  });
  it('does not rely on the same three clues everywhere (diverse red-flag vocabulary)', () => {
    const codes = new Set(library.flatMap((t) => t.curated.redFlags.map((f) => f.code)));
    expect(codes.size).toBeGreaterThanOrEqual(12);
    const withUrgency = library.filter((t) => t.curated.redFlags.some((f) => f.code === 'URGENCY')).length;
    expect(withUrgency).toBeLessThanOrEqual(3);
    for (const code of ['UNEXPECTED_DOCUMENT', 'AUTHORITY', 'TIMING', 'PROCESS', 'ATTACHMENT', 'LANGUAGE', 'UNEXPECTED_REQUEST']) expect(codes).toContain(code);
  });
  it('uses the tags the library filters on', () => {
    const tags = new Set(library.flatMap((t) => t.tags));
    for (const tag of ['identity', 'credential', 'finance', 'hr', 'document', 'cloud', 'social-engineering', 'link', 'sender']) expect(tags).toContain(tag);
  });
});

describe.each(library.map((t) => [t.slug, t] as const))('template %s', (_slug, t) => {
  const emailHtml = renderEmailHtml(t.email);
  const emailText = renderEmailText(t.email);

  it('has a complete identity and 1–3 learning objectives', () => {
    for (const value of [t.name, t.description, t.category, t.objective, t.targetAudience]) expect(value.length).toBeGreaterThan(5);
    expect(t.objective.length).toBeLessThanOrEqual(60);
    expect(t.learningObjectiveKeys.length).toBeGreaterThanOrEqual(1);
    expect(t.learningObjectiveKeys.length).toBeLessThanOrEqual(3);
    expect(t.curated.learningObjectives.length).toBeGreaterThanOrEqual(1);
    expect(t.curated.learningObjectives.length).toBeLessThanOrEqual(3);
    expect(t.estimatedMinutes).toBeGreaterThan(0);
  });

  it('has a realistic e-mail: preheader, plain-text alternative, professional tone, sender on the simulation domain', () => {
    expect(t.email.preheader.length).toBeGreaterThan(20);
    expect(t.email.paragraphs.join(' ').length).toBeGreaterThan(150);
    expect(emailText.length).toBeGreaterThan(100);
    expect(emailText).toContain('{{link}}');
    expect(`${t.email.subject} ${emailText}`).not.toMatch(/URGENT ?!|!!!|cher utilisateur|cliquez ici/i);
    expect(simulationAddress(DOMAIN, t.sender.subdomain, t.sender.local)).toMatch(/@[a-z0-9-]+\.humely-simulation\.example$/);
  });

  it('e-mail HTML is safe: no script, no external link, only the tracking placeholder, allowed variables only', () => {
    expect(emailHtml).not.toMatch(/<script|javascript:|onerror=|onclick=/i);
    const hrefs = [...emailHtml.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    expect(hrefs.length).toBeGreaterThanOrEqual(1);
    expect(hrefs.every((h) => h === '{{link}}')).toBe(true);
    expect(emailHtml).not.toMatch(/https?:\/\//i);
    expect(emailHtml + t.landing.body).not.toMatch(FORBIDDEN_VARIABLES);
    for (const v of variablesIn(emailHtml + emailText + t.landing.body)) expect(ALLOWED_VARIABLES.has(v)).toBe(true);
    // Only single-value CSS lengths survive the platform sanitizer: no shorthand with several values.
    expect(emailHtml).not.toMatch(/(?:padding|margin):[^;"]*\d+px \d+/);
  });

  it('landing page is a self-contained simulator: form, password field, no script, no external resource, no field name', () => {
    const body = t.landing.body;
    expect(body).toContain('class="hx-page');
    expect(body).toMatch(/<form\b/);
    expect(body).toMatch(/type="password"/);
    expect(body).toMatch(/type="submit"/);
    expect(body).not.toMatch(/<script|<iframe|javascript:|https?:\/\/|<link\b|@import|url\(/i);
    expect(body).not.toMatch(/<input[^>]*\sname=/i);
    // The platform sanitizer only keeps allow-listed single-value inline styles.
    expect(body).not.toMatch(/style="[^"]*(?:padding|margin):[^;"]*\d+px \d+/);
    expect(body).not.toMatch(/style="[^"]*(?:justify-content|align-items|grid|flex-)/);
    expect([...body.matchAll(/href="([^"]*)"/g)].every((m) => m[1] === '#')).toBe(true);
    for (const real of FORBIDDEN_REAL_DOMAINS) expect((emailHtml + body + t.email.subject).toLowerCase()).not.toContain(real);
  });

  it('has 3–6 structured red flags, each tied to a precise element, with some subtle ones', () => {
    const flags = t.curated.redFlags;
    const inEmail = flags.filter((f) => f.where === 'email');
    expect(inEmail.length).toBeGreaterThanOrEqual(3);
    expect(flags.length).toBeLessThanOrEqual(6);
    for (const f of flags) {
      for (const v of [f.label, f.description, f.explanation, f.recommendedAction]) expect(v.length).toBeGreaterThan(10);
      if (f.where === 'email') expect(f.target.field === 'link' || Boolean(f.target.text)).toBe(true);
    }
    expect(flags.some((f) => f.subtle)).toBe(true);
    expect(new Set(flags.map((f) => f.code)).size).toBe(flags.length);
  });

  it('teachable moment is built from the curated content and passes the content validator (all clues anchored)', () => {
    for (const path of ['CLICKED', 'CREDENTIAL', 'DETECTED', 'VIEWED'] as const) {
      const { moment } = buildTeachableMoment(input(t, path));
      const report = validateTeachableMoment(moment);
      expect(report.issues.filter((i) => i.level === 'error')).toEqual([]);
      expect(moment.redFlags).toHaveLength(t.curated.redFlags.length);
      expect(moment.contentVersion).toMatch(/^PHISHING_[A-Z0-9]+_V\d+$/);
      expect(moment.learned.length).toBeLessThanOrEqual(3);
      expect(moment.recommendation).toBe(t.curated.recommendation);
    }
  });

  it('body flags really are anchored in the replayed message and the preheader is not part of it', () => {
    const { moment } = buildTeachableMoment(input(t));
    const text = moment.scenario.body.flat().map((s) => s.text).join(' ');
    expect(text).not.toContain(t.email.preheader);
    for (const f of moment.redFlags.filter((x) => x.target.field === 'body')) expect(moment.scenario.body.flat().some((s) => s.kind === 'mark' && s.flagId === f.id)).toBe(true);
  });

  it('quiz has 2–3 questions with valid answer keys, graded server-side and never leaked to the client payload', () => {
    expect(t.curated.quiz.length).toBeGreaterThanOrEqual(2);
    expect(t.curated.quiz.length).toBeLessThanOrEqual(3);
    const { moment, keys } = buildTeachableMoment(input(t));
    expect(new Set(t.curated.quiz.map((q) => q.stem)).size).toBe(t.curated.quiz.length);
    for (const q of t.curated.quiz) {
      expect(q.options.length).toBeGreaterThanOrEqual(3);
      expect(q.correct.length).toBeGreaterThanOrEqual(1);
      expect(q.correct.every((c) => c >= 0 && c < q.options.length)).toBe(true);
      if (q.kind === 'single') expect(q.correct).toHaveLength(1);
      const key = keys.find((k) => k.questionId === q.id)!;
      expect(gradeAnswer(key, q.correct, q.options.length)).toEqual({ valid: true, correct: true });
    }
    expect(JSON.stringify(moment.quiz)).not.toMatch(/correct|explanation/i);
  });

  it('declares only Human Risk Engine signals and a retest', () => {
    const engine = ['EXPOSED', 'OPENED', 'CLICKED', 'LANDING_VISITED', 'CREDENTIAL_INTERACTION', 'ATTACHMENT_INTERACTION', 'QR_INTERACTION', 'SMISHING_INTERACTION', 'VISHING_INTERACTION', 'REPORTED', 'TRAINING_ASSIGNED', 'TRAINING_COMPLETED'];
    for (const s of t.riskSignals) expect(engine).toContain(s);
    expect(t.riskSignals).toContain('CREDENTIAL_INTERACTION');
    expect(t.riskSignals).toContain('REPORTED');
    expect(t.retest.afterDays).toBeGreaterThan(0);
    expect(DIFFICULTIES).toContain(t.retest.recommendedDifficulty);
    expect(t.qualityScore).toBeGreaterThanOrEqual(75);
  });
});
