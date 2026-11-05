import {
  analyzeScenario,
  archetypeFor,
  buildTeachableMoment,
  CATALOGS,
  dominantFlagType,
  gradeAnswer,
  isLearningComplete,
  isTokenExpired,
  parseBody,
  prioritizeFlags,
  recurringTypes,
  requiredFlagsToExplore,
  sanitizeEventMetadata,
  sanitizeLearningSettings,
  validateTeachableMoment,
  type LearningPath,
  type LearningState,
  type Locale,
  type MomentInput,
  type ScenarioInput,
  type TeachableMoment,
} from './index';

// The five system scenarios seeded by the product (api/src/db/database-seed.service.ts).
const SEEDED: Record<string, ScenarioInput> = {
  M365: { hasScenario: true, name: 'Microsoft 365 — Vérification de compte', category: 'Microsoft 365', difficulty: 'MEDIUM', subject: 'Action requise : votre mot de passe expire aujourd’hui', senderName: 'Support Microsoft 365', senderEmail: 'security-noreply@m1cr0soft-online.com', bodyHtml: '<p>Bonjour,</p><p>Votre mot de passe expire aujourd’hui. Pour éviter la suspension de votre compte, veuillez le renouveler immédiatement.</p><p>{{link}}</p>', authorRedFlags: ['Nom de domaine expéditeur trompeur (m1cr0soft-online.com)', 'Urgence artificielle ("aujourd’hui")', 'Demande de connexion via un lien externe'], hasLandingPage: true },
  INVOICE: { hasScenario: true, name: 'Finance — Facture à valider', category: 'Finance', difficulty: 'MEDIUM', subject: 'Facture en attente de validation - FAC-2026-0export', senderName: 'Service Comptabilité', senderEmail: 'compta@facturation-pro-service.com', bodyHtml: '<p>Bonjour,</p><p>Une facture est en attente de validation avant blocage du compte fournisseur. Merci de la consulter avant 17h.</p><p>{{link}}</p>', authorRedFlags: ['Expéditeur externe inhabituel pour la comptabilité', 'Délai très court ("avant 17h")'], hasLandingPage: false },
  HR: { hasScenario: true, name: 'RH — Règlement', category: 'RH', difficulty: 'MEDIUM', subject: 'Nouveau document RH à signer avant vendredi', senderName: 'Ressources Humaines', senderEmail: 'rh-documents@entreprise-portail-rh.com', bodyHtml: '<p>Bonjour,</p><p>Merci de consulter et signer le nouveau règlement intérieur avant vendredi via le portail sécurisé.</p><p>{{link}}</p>', authorRedFlags: ['Domaine externe imitant un portail RH'], hasLandingPage: true },
  IT: { hasScenario: true, name: 'IT — Mise à jour', category: 'IT', difficulty: 'MEDIUM', subject: 'Alerte : mise à jour de sécurité requise sur votre poste', senderName: 'Support Informatique', senderEmail: 'it-support@helpdesk-secure-update.com', bodyHtml: '<p>Bonjour,</p><p>Une vulnérabilité critique a été détectée sur votre poste. Installez le correctif immédiatement en suivant ce lien.</p><p>{{link}}</p>', authorRedFlags: ['Ton alarmiste ("vulnérabilité critique")'], hasLandingPage: false },
  GENERIC: { hasScenario: true, name: 'Général — Notification', category: 'Général', difficulty: 'MEDIUM', subject: 'Notification urgente concernant votre compte', senderName: 'Centre de notifications', senderEmail: 'notifications@alertes-compte-service.com', bodyHtml: '<p>Bonjour,</p><p>Une action est requise sur votre compte. Cliquez ici pour éviter toute interruption de service.</p><p>{{link}}</p>', authorRedFlags: ['Sentiment d’urgence non justifié'], hasLandingPage: false },
};

const moment = (scenario: ScenarioInput, over: Partial<MomentInput> = {}): { moment: TeachableMoment; keys: ReturnType<typeof buildTeachableMoment>['keys'] } =>
  buildTeachableMoment({ scenario, path: 'CLICKED', locale: 'fr', organizationName: 'Acme', firstName: 'Léa', lastName: 'Martin', campaignName: 'Camp', ...over });

const sourceOf = (s: ScenarioInput) => `${s.subject} ${s.senderName} ${s.senderEmail} ${parseBody(s.bodyHtml, { linkPlaceholder: '[lien de la simulation]' }).text}`.toLowerCase();

describe('archetype', () => {
  it('maps scenario categories to a teaching archetype', () => {
    expect(archetypeFor('Microsoft 365')).toBe('M365');
    expect(archetypeFor('Finance')).toBe('INVOICE');
    expect(archetypeFor('RH')).toBe('HR');
    expect(archetypeFor('IT')).toBe('IT');
    expect(archetypeFor('Général')).toBe('GENERIC');
    expect(archetypeFor(null)).toBe('GENERIC');
  });
});

describe('red-flag analysis — contextual, never invented', () => {
  it('Microsoft 365 scenario: sender, look-alike domain vs. the real one, urgency, login request, link, login page', () => {
    const { moment: m } = moment(SEEDED.M365);
    const types = m.redFlags.map((f) => f.type);
    expect(types).toEqual(expect.arrayContaining(['SENDER', 'DOMAIN', 'URGENCY', 'REQUEST', 'LINK', 'DESTINATION', 'AUTHORITY', 'LANGUAGE', 'CONTEXT']));
    const domain = m.redFlags.find((f) => f.type === 'DOMAIN')!;
    expect(domain.comparison).toEqual({ actual: 'm1cr0soft-online.com', expected: 'microsoft.com' });
    expect(domain.severity).toBe('HIGH');
    expect(m.redFlags.find((f) => f.type === 'REQUEST')!.requestKind).toBe('LOGIN');
  });

  it('every analysed flag cites a verbatim substring of the real message (no invented element) — all seeded scenarios, both languages', () => {
    for (const locale of ['fr', 'en'] as Locale[]) {
      for (const scenario of Object.values(SEEDED)) {
        const source = sourceOf(scenario);
        const { moment: m } = moment(scenario, { locale });
        for (const flag of m.redFlags.filter((f) => f.source === 'ANALYSIS')) {
          if (flag.evidence) expect(source).toContain(flag.evidence.toLowerCase());
          if (flag.target.text && flag.target.field !== 'link') expect(source).toContain(flag.target.text.toLowerCase());
        }
      }
    }
  });

  it('only shows an "expected domain" for a recognised brand; unknown brands get a neutral verification prompt', () => {
    const hr = moment(SEEDED.HR).moment.redFlags.find((f) => f.type === 'DOMAIN')!;
    expect(hr.comparison).toBeUndefined();
    expect(hr.evidence).toBe('entreprise-portail-rh.com');
    for (const key of ['INVOICE', 'IT', 'GENERIC']) expect(moment(SEEDED[key]).moment.redFlags.some((f) => f.type === 'DOMAIN' && !f.comparison)).toBe(true);
  });

  it('does not flag the real domain of a recognised brand', () => {
    const legit: ScenarioInput = { ...SEEDED.M365, senderEmail: 'no-reply@accounts.microsoft.com', authorRedFlags: [] };
    expect(moment(legit).moment.redFlags.some((f) => f.type === 'DOMAIN')).toBe(false);
  });

  it('without a sender (e-mail-template campaign) there is no sender/domain hotspot — nothing is made up', () => {
    const noSender: ScenarioInput = { hasScenario: true, subject: 'Facture fournisseur en attente', bodyHtml: '<p>Bonjour {{first_name}},</p><p>Une facture est en attente. Merci de la consulter.</p><p>{{link}}</p>', hasLandingPage: false };
    const flags = moment(noSender).moment.redFlags;
    expect(flags.some((f) => f.type === 'SENDER' || f.type === 'DOMAIN')).toBe(false);
    expect(flags.some((f) => f.type === 'LINK')).toBe(true);
  });

  it('does not claim urgency when the message has none, nor a generic greeting when it is personalised', () => {
    const calm: ScenarioInput = { hasScenario: true, subject: 'Compte rendu', senderName: 'Léa', senderEmail: 'lea@exemple.fr', bodyHtml: '<p>Bonjour {{first_name}},</p><p>Voici le compte rendu de la réunion.</p>', hasLandingPage: false };
    const types = moment(calm).moment.redFlags.map((f) => f.type);
    expect(types).not.toContain('URGENCY');
    expect(types).not.toContain('LANGUAGE');
    expect(types).not.toContain('LINK');
  });

  it('detects urgency and requests in English content too', () => {
    const en: ScenarioInput = { hasScenario: true, category: 'IT', subject: 'Your account will be suspended', senderName: 'IT Support', senderEmail: 'it@helpdesk-login-portal.com', bodyHtml: '<p>Dear customer,</p><p>Please sign in within 24 hours to verify your password.</p><p>{{link}}</p>', hasLandingPage: true };
    const types = moment(en, { locale: 'en' }).moment.redFlags.map((f) => f.type);
    expect(types).toEqual(expect.arrayContaining(['URGENCY', 'REQUEST', 'LANGUAGE', 'AUTHORITY']));
  });

  it('keeps the scenario author’s notes verbatim, without duplicating what was already analysed', () => {
    const { moment: m } = moment(SEEDED.M365);
    const author = m.redFlags.filter((f) => f.source === 'AUTHOR');
    expect(author.map((f) => f.description)).toContain('Demande de connexion via un lien externe');
    expect(author.map((f) => f.description)).not.toContain('Nom de domaine expéditeur trompeur (m1cr0soft-online.com)');
  });

  it('never shows a link destination that is not real: the link is explained, not fabricated', () => {
    const link = moment(SEEDED.M365).moment.redFlags.find((f) => f.type === 'LINK')!;
    expect(link.explanation).toMatch(/serveur de simulation/);
    expect(JSON.stringify(link)).not.toMatch(/https?:\/\//);
  });

  it('is deterministic', () => {
    expect(moment(SEEDED.IT)).toEqual(moment(SEEDED.IT));
  });
});

describe('content quality per scenario (learning objectives, red flags, actions, quiz)', () => {
  for (const [name, scenario] of Object.entries(SEEDED)) {
    for (const locale of ['fr', 'en'] as Locale[]) {
      it(`${name}/${locale} meets the minimum content bar and validates`, () => {
        const { moment: m } = moment(scenario, { locale });
        expect(m.learningObjectives.length).toBeGreaterThanOrEqual(1);
        expect(m.redFlags.filter((f) => f.source === 'ANALYSIS').length).toBeGreaterThanOrEqual(2);
        expect(m.actions.steps.length).toBeGreaterThanOrEqual(2);
        expect(m.quiz.length).toBeGreaterThanOrEqual(2);
        expect(m.contentVersion).toMatch(/^PHISHING_(M365|INVOICE|HR|IT|GENERIC)_V1$/);
        const report = validateTeachableMoment(m);
        expect(report.issues.filter((i) => i.level === 'error')).toEqual([]);
        expect(report.ok).toBe(true);
      });
    }
  }

  it('uses the scenario’s own archetype-specific content, not the generic one, when a context is available', () => {
    expect(moment(SEEDED.INVOICE).moment.quiz[1].stem).toMatch(/facture/i);
    expect(moment(SEEDED.HR).moment.quiz[1].stem).toMatch(/RH/);
    expect(moment(SEEDED.M365).moment.contentVersion).toBe('PHISHING_M365_V1');
    expect(moment(SEEDED.INVOICE).moment.learningObjectives).not.toEqual(moment(SEEDED.M365).moment.learningObjectives);
  });

  it('falls back to a qualitative generic experience when there is no scenario', () => {
    const { moment: m } = moment({ hasScenario: false, hasLandingPage: false });
    expect(m.scenario.present).toBe(false);
    expect(m.contentVersion).toBe('PHISHING_GENERIC_V1');
    expect(m.redFlags.map((f) => f.type)).toEqual(['SENDER', 'DOMAIN', 'LINK', 'URGENCY', 'REQUEST', 'CONTEXT']);
    expect(m.redFlags.every((f) => f.evidence === undefined && f.target.field === 'none')).toBe(true);
    expect(validateTeachableMoment(m).ok).toBe(true);
  });

  it('flags invalid content: dangling selector, missing quiz, bad version', () => {
    const { moment: m } = moment(SEEDED.M365);
    const broken: TeachableMoment = { ...m, contentVersion: 'v1', quiz: [m.quiz[0]], redFlags: [...m.redFlags, { ...m.redFlags[0], id: 'sender-9', target: { field: 'sender', text: 'inconnu@nulle-part.example' } }] };
    const codes = validateTeachableMoment(broken).issues.map((i) => i.code);
    expect(codes).toEqual(expect.arrayContaining(['VERSION', 'QUIZ', 'SELECTOR']));
  });
});

describe('message replay is text only (XSS)', () => {
  it('turns hostile HTML into plain text segments', () => {
    const hostile: ScenarioInput = { hasScenario: true, subject: 'Test', senderName: 'X', senderEmail: 'x@y.example', bodyHtml: '<script>alert(1)</script><img src=x onerror="alert(2)"><p onclick="steal()">Bonjour <b>vous</b></p><a href="javascript:alert(3)">Cliquez ici</a> <iframe src="https://evil.example"></iframe>', hasLandingPage: false };
    const { moment: m } = moment(hostile);
    const json = JSON.stringify(m.scenario);
    for (const bad of ['<script', 'alert(', 'onerror', 'onclick', 'javascript:', '<iframe', 'evil.example']) expect(json).not.toContain(bad);
    expect(m.scenario.body.flat().some((s) => s.kind === 'link' && s.text === 'Cliquez ici')).toBe(true);
    expect(m.scenario.body.flat().every((s) => !/[<>]/.test(s.text))).toBe(true);
  });

  it('personalises with the real first name, never with an e-mail address', () => {
    const scenario: ScenarioInput = { hasScenario: true, subject: 'S', bodyHtml: '<p>Bonjour {{first_name}} {{last_name}} — {{email}} — {{company_name}}</p>', hasLandingPage: false };
    const text = parseBody(scenario.bodyHtml, { firstName: 'Léa', lastName: 'Martin', companyName: 'Acme', linkPlaceholder: '[lien]' }).text;
    expect(text).toContain('Bonjour Léa Martin');
    expect(text).toContain('Acme');
    expect(text).not.toContain('@');
  });

  it('anchors hotspots on real phrases; a phrase that is not in the body is never anchored', () => {
    const { moment: m } = moment(SEEDED.M365);
    const marks = m.scenario.body.flat().filter((s) => s.kind === 'mark');
    expect(marks.length).toBeGreaterThan(0);
    for (const flag of m.redFlags.filter((f) => f.target.field === 'body')) expect(marks.some((s) => s.kind === 'mark' && s.flagId === flag.id)).toBe(true);
    const linkSegment = m.scenario.body.flat().find((s) => s.kind === 'link');
    expect(linkSegment && linkSegment.kind === 'link' && linkSegment.flagId).toBeTruthy();
  });
});

describe('learning paths follow the behaviour actually observed', () => {
  const build = (path: LearningPath, over: Partial<MomentInput> = {}) => moment(SEEDED.M365, { path, ...over }).moment;

  it('CLICKED: says the link was opened — never that credentials were given', () => {
    const m = build('CLICKED');
    expect(m.pathMessage.lead).toMatch(/ouvert le lien/);
    expect(JSON.stringify(m.pathMessage)).not.toMatch(/identifiants|mot de passe|informations dans le formulaire/);
    expect(m.timeline.map((t) => t.title)).toContain('Vous ouvrez le lien');
  });

  it('CREDENTIAL: acknowledges the attempt in the simulated form and gives password-reuse advice — never a duplicate of the general "nothing is kept" reassurance shown to everyone', () => {
    const m = build('CREDENTIAL');
    expect(m.pathMessage.lead).toMatch(/tenté de transmettre des informations dans le formulaire simulé/);
    expect(m.pathMessage.notice).toMatch(/mot de passe/);
  });

  it('DETECTED: positive reinforcement, and the timeline shows reporting instead of clicking', () => {
    const m = build('DETECTED');
    expect(m.pathMessage.title).toBe('Bien joué.');
    expect(m.timeline.map((t) => t.title)).not.toContain('Vous ouvrez le lien');
    expect(m.timeline.map((t) => t.title).join(' ')).toMatch(/signalez/i);
    expect(m.insight).toMatch(/Continuez à signaler/);
  });

  it('the login-page step only appears when the campaign really had a landing page and the link was opened', () => {
    expect(build('CLICKED').timeline.map((t) => t.title)).toContain('Une page de connexion apparaît');
    expect(moment({ ...SEEDED.M365, hasLandingPage: false }, { path: 'CLICKED' }).moment.timeline.map((t) => t.title)).not.toContain('Une page de connexion apparaît');
    expect(build('VIEWED').timeline.map((t) => t.title)).not.toContain('Une page de connexion apparaît');
  });

  it('English content mirrors the French structure', () => {
    const fr = build('CLICKED');
    const en = build('CLICKED', { locale: 'en' });
    expect(en.redFlags.map((f) => f.id)).toEqual(fr.redFlags.map((f) => f.id));
    expect(en.reveal.title).toBe(CATALOGS.en.reveal.title);
    expect(en.redFlags[0].label).not.toBe(fr.redFlags[0].label);
  });
});

describe('quiz — graded server-side', () => {
  const { moment: m, keys } = moment(SEEDED.M365);

  it('the public quiz never carries the correct answers or explanations', () => {
    for (const q of m.quiz) expect(Object.keys(q).sort()).toEqual(['id', 'kind', 'options', 'stem']);
    expect(JSON.stringify(m.quiz)).not.toMatch(/correct|explanation/i);
  });

  it('grades exact sets and rejects malformed answers', () => {
    const first = keys.find((k) => k.questionId === 'first-check')!;
    expect(gradeAnswer(first, [1], 4)).toEqual({ valid: true, correct: true });
    expect(gradeAnswer(first, [0], 4)).toEqual({ valid: true, correct: false });
    const transfer = keys.find((k) => k.questionId === 'transfer')!;
    expect(gradeAnswer(transfer, [3, 2, 1, 0], 5).correct).toBe(true);
    expect(gradeAnswer(transfer, [0, 1, 2], 5).correct).toBe(false);
    expect(gradeAnswer(transfer, [0, 1, 2, 3, 4], 5).correct).toBe(false);
    for (const bad of [[], [9], [-1], [1, 1], ['a' as unknown as number], [1.5]]) expect(gradeAnswer(first, bad, 4).valid).toBe(false);
  });

  it('every question has feedback for both outcomes', () => {
    for (const k of keys) {
      expect(k.explanationCorrect.length).toBeGreaterThan(10);
      expect(k.explanationIncorrect.length).toBeGreaterThan(10);
    }
  });
});

describe('completion is not "page loaded"', () => {
  const ids = ['first-check', 'situation', 'transfer'];
  const base: LearningState = { revealViewed: true, started: true, flagsExplored: [], answers: {} };
  const answered = Object.fromEntries(ids.map((id) => [id, { correct: true }]));

  it('needs reveal + enough red flags explored + the whole quiz', () => {
    expect(isLearningComplete({ ...base, revealViewed: false, flagsExplored: ['a', 'b'], answers: answered }, 5, ids)).toBe(false);
    expect(isLearningComplete({ ...base, flagsExplored: ['a'], answers: answered }, 5, ids)).toBe(false);
    expect(isLearningComplete({ ...base, flagsExplored: ['a', 'b'], answers: { 'first-check': { correct: true } } }, 5, ids)).toBe(false);
    expect(isLearningComplete({ ...base, flagsExplored: ['a', 'b'], answers: answered }, 5, ids)).toBe(true);
  });

  it('counts a repeated exploration once, and needs only what exists on a simple scenario', () => {
    expect(isLearningComplete({ ...base, flagsExplored: ['a', 'a', 'a'], answers: answered }, 5, ids)).toBe(false);
    expect(requiredFlagsToExplore(1)).toBe(1);
    expect(requiredFlagsToExplore(0)).toBe(0);
    expect(isLearningComplete({ ...base, flagsExplored: ['a'], answers: answered }, 1, ids)).toBe(true);
  });
});

describe('token expiry', () => {
  const now = new Date('2026-09-19T00:00:00Z');
  it('expires after the TTL from the campaign start', () => {
    expect(isTokenExpired(new Date('2026-09-10T00:00:00Z'), now, 180)).toBe(false);
    expect(isTokenExpired(new Date('2026-01-01T00:00:00Z'), now, 180)).toBe(true);
    expect(isTokenExpired(null, now, 180)).toBe(false);
  });
});

describe('learning events keep no free text (privacy)', () => {
  it('drops everything outside the whitelist, whatever the client sends', () => {
    const meta = sanitizeEventMetadata('RED_FLAG_EXPLORED', { flagId: 'domain-1', password: 'hunter2', note: 'my secret', nested: { password: 'x' } });
    expect(meta).toEqual({ flagId: 'domain-1' });
    expect(JSON.stringify(meta)).not.toContain('hunter2');
  });

  it('rejects unsafe strings and out-of-range numbers', () => {
    expect(sanitizeEventMetadata('RED_FLAG_VIEWED', { flagId: 'x'.repeat(200) })).toEqual({});
    expect(sanitizeEventMetadata('RED_FLAG_VIEWED', { flagId: 'a b<script>' })).toEqual({});
    expect(sanitizeEventMetadata('SPOT_COMPLETED', { found: 3, total: 4 })).toEqual({ found: 3, total: 4 });
    expect(sanitizeEventMetadata('SPOT_COMPLETED', { found: -1, total: 1e9 })).toEqual({});
    expect(sanitizeEventMetadata('QUIZ_ANSWERED', { questionId: 'first-check', correct: 'yes' })).toEqual({ questionId: 'first-check' });
    expect(sanitizeEventMetadata('LEARNING_COMPLETED', null)).toEqual({});
    expect(sanitizeEventMetadata('LEARNING_COMPLETED', ['a'])).toEqual({});
  });
});

describe('organisation branding and reporting instructions', () => {
  it('accepts a legible colour and rejects one that breaks contrast', () => {
    expect(sanitizeLearningSettings({ primaryColor: '#4f46e5' }).settings.primaryColor).toBe('#4f46e5');
    expect(sanitizeLearningSettings({ primaryColor: '#ffff00' }).errors[0]).toMatch(/contraste/);
    expect(sanitizeLearningSettings({ primaryColor: 'red' }).errors[0]).toMatch(/hexadécimale/);
    expect(sanitizeLearningSettings({ primaryColor: '#4F46E5' }).settings.primaryColor).toBe('#4f46e5');
  });

  it('validates the reporting method, strips markup/control characters and caps lengths', () => {
    expect(sanitizeLearningSettings({ reportingMethod: 'FORWARD' }).settings.reportingMethod).toBe('FORWARD');
    expect(sanitizeLearningSettings({ reportingMethod: 'FAX' }).errors).toHaveLength(1);
    const cleaned = sanitizeLearningSettings({ securityTeamContact: '<b>security@acme.example</b>' }).settings.securityTeamContact;
    expect(cleaned).toBe('bsecurity@acme.example/b');
    expect(sanitizeLearningSettings({ reportInstructions: 'x'.repeat(301) }).errors[0]).toMatch(/300/);
    expect(sanitizeLearningSettings({ unknown: 'field', primaryColor: undefined }).settings).toEqual({});
  });

  it('never invents a reporting address: the default instruction has none, an organisation contact is used verbatim', () => {
    const def = moment(SEEDED.M365).moment.actions;
    expect(def.steps[def.steps.length - 1]).not.toMatch(/@/);
    expect(def.reporting).toEqual({ method: null, contact: null, instructions: null });
    const custom = moment(SEEDED.M365, { settings: { reportingMethod: 'FORWARD', securityTeamContact: 'security@acme.example', primaryColor: '#4f46e5' } }).moment;
    expect(custom.actions.steps[custom.actions.steps.length - 1]).toContain('security@acme.example');
    expect(custom.brand.primaryColor).toBe('#4f46e5');
  });
});

describe('adaptive learning', () => {
  it('teaches first the flag type the person has met before, and words it as a point of attention (not a judgement)', () => {
    const base = moment(SEEDED.M365).moment.redFlags;
    const adapted = moment(SEEDED.M365, { previousDominantTypes: ['URGENCY'] }).moment;
    expect(adapted.redFlags[0].type).toBe('URGENCY');
    expect(base[0].type).not.toBe('URGENCY');
    expect(adapted.insight).toMatch(/revient dans vos apprentissages/);
    expect(adapted.insight).not.toMatch(/échou|à risque/i);
  });

  it('recurrence needs two earlier sessions; the author’s notes stay last', () => {
    expect(recurringTypes(['DOMAIN', 'URGENCY', 'DOMAIN', null])).toEqual(['DOMAIN']);
    const flags = moment(SEEDED.M365).moment.redFlags;
    expect(prioritizeFlags(flags, [])[flags.length - 1].source).toBe('AUTHOR');
    expect(dominantFlagType(flags)).not.toBeNull();
  });
});

describe('tone', () => {
  it('never uses blaming wording in any locale', () => {
    const banned = /vous vous êtes fait avoir|erreur grave|utilisateur à risque|vous avez échoué|mis votre entreprise en danger|you failed|serious mistake|you put your company/i;
    for (const locale of ['fr', 'en'] as Locale[]) {
      for (const path of ['DETECTED', 'CREDENTIAL', 'CLICKED', 'VIEWED'] as LearningPath[]) {
        expect(JSON.stringify(moment(SEEDED.M365, { locale, path }).moment)).not.toMatch(banned);
      }
    }
  });

  it('analyzeScenario is usable on its own', () => {
    const flags = analyzeScenario({ senderEmail: 'a@b-service-portail.com', bodyText: 'Merci de vous connecter immédiatement', hasLink: false, hasLandingPage: false, personalized: true }, CATALOGS.fr);
    expect(flags.map((f) => f.type)).toEqual(expect.arrayContaining(['SENDER', 'DOMAIN', 'URGENCY', 'REQUEST']));
  });
});
