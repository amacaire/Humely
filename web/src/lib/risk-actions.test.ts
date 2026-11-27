import { describe, expect, it } from 'vitest';
import type { ActionItem } from './risk';
import { actionsOf, detectedText, gapBetweenStartAndEnd, observationAndReason, peopleText, priorityDistribution, siblingNote, splitItems, splitVerification, synthesisSentence } from './risk-actions';

const item = (over: Partial<ActionItem> = {}): ActionItem => ({
  key: 'X', nature: 'BEHAVIOR', source: 'RULE', code: 'X', title: 'T', reason: 'R', action: { type: 'CREATE_TRAINING', label: 'Lancer une micro-formation phishing', href: '/formations' }, expectedOutcome: 'E', why: 'W', howToKnow: 'H', behavior: 'recognize',
  programHref: '/programs?create=1&preset=recognize', affected: 1, affectedHidden: false, population: 24, priority: { score: 25, band: 'MEDIUM', factors: { severity: 0.5, impact: 0.5, confidence: 0.5, reach: 0.5 } }, recommendationId: 'r1', createdAt: null, reviewHref: '/risk/employees?rule=X', ...over,
});

describe('synthesis', () => {
  const bands = { CRITICAL: 0, HIGH: 0, MEDIUM: 3, LOW: 6 };
  it('keeps the four levels and the real total', () => {
    const d = priorityDistribution(bands);
    expect(d.total).toBe(9);
    expect(d.segments.map((s) => s.band)).toEqual(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']);
    expect(d.segments[2].share).toBeCloseTo(1 / 3);
    expect(priorityDistribution({ CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 }).segments.every((s) => s.share === 0)).toBe(true);
  });
  it('says where the urgent ones are and how many are good news', () => {
    const items = [item(), item({ nature: 'POSITIVE' }), item({ nature: 'POSITIVE' })];
    expect(synthesisSentence(bands, items)).toBe('Aucune action critique ou élevée : 7 à traiter, 2 bonnes nouvelles à consolider.');
    expect(synthesisSentence({ CRITICAL: 1, HIGH: 2, MEDIUM: 0, LOW: 0 }, [item(), item(), item()])).toBe('3 actions critiques ou élevées : 3 à traiter.');
    expect(synthesisSentence({ CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 }, [])).toBe('Rien ne justifie d’agir pour le moment.');
  });
  it('keeps good news apart and the server order inside each part', () => {
    const a = item({ key: 'a' }); const b = item({ key: 'b', nature: 'POSITIVE' }); const c = item({ key: 'c' });
    const s = splitItems([a, b, c]);
    expect(s.toDo.map((i) => i.key)).toEqual(['a', 'c']);
    expect(s.consolidate.map((i) => i.key)).toEqual(['b']);
  });
});

describe('people and dates', () => {
  it('quotes « n sur N », or the absence of a figure', () => {
    expect(peopleText(item({ affected: 17 }), 5)).toEqual({ short: '17 sur 24', long: '17 personnes sur 24' });
    expect(peopleText(item({ affected: 1 }), 5)?.long).toBe('1 personne sur 24');
    expect(peopleText(item({ affected: null, affectedHidden: true }), 5)).toEqual({ short: '< 5', long: 'Moins de 5 personnes' });
    expect(peopleText(item({ affected: null, affectedHidden: false }), 5)).toBeNull();
  });
  it('dates the detection in words', () => {
    const now = new Date('2026-11-25T12:00:00Z').getTime();
    expect(detectedText(null, now)).toBeNull();
    expect(detectedText('2026-11-25T08:00:00Z', now)).toBe('Détectée aujourd’hui');
    expect(detectedText('2026-11-24T08:00:00Z', now)).toBe('Détectée hier');
    expect(detectedText('2026-11-10T08:00:00Z', now)).toBe('Détectée il y a 15 jours');
    expect(detectedText('2026-09-20T08:00:00Z', now)).toBe('Détectée il y a 2 mois');
  });
});

describe('observationAndReason — never the same sentence twice, never a lost one', () => {
  const justification = 'Saisir ses identifiants sur une fausse page de connexion est le comportement le plus lourd du modèle (poids 45 contre 25 pour un clic).';
  it('rebuilds the observation of a combination from what the rule tests, and shows the justification once', () => {
    const r = observationAndReason(item({ source: 'COMBINATION', code: 'REPEATED_CREDENTIAL_EXPOSURE', reason: `1 personne concernée. ${justification}`, why: justification }), 5);
    expect(r.observed).toBe('1 personne a saisi ses identifiants sur une fausse page de connexion et a interagi au moins 2 fois avec des simulations sur 90 jours.');
    expect(r.why).toBe(justification);
    expect(r.observed).not.toContain('poids 45');
  });
  it('agrees with the count and never names a hidden one', () => {
    const many = observationAndReason(item({ source: 'COMBINATION', code: 'NO_REMEDIATION_AFTER_FAILURE', reason: '6 personnes concernées. J', why: 'J', affected: 6 }), 5);
    expect(many.observed).toBe('6 personnes ont interagi avec une simulation sur 90 jours sans avoir terminé de formation depuis.');
    const hidden = observationAndReason(item({ source: 'COMBINATION', code: 'INTERACTION_WITHOUT_REPORTING', reason: 'Moins. J', why: 'J', affected: null, affectedHidden: true }), 5);
    expect(hidden.observed.startsWith('Moins de 5 personnes interagissent')).toBe(true);
  });
  it('keeps a rule\'s own texts as they are (and drops a trailing repetition)', () => {
    expect(observationAndReason(item({ reason: '1 personne a interagi au moins 2 fois.', why: 'Les interactions se répètent.' }), 5)).toEqual({ observed: '1 personne a interagi au moins 2 fois.', why: 'Les interactions se répètent.' });
    expect(observationAndReason(item({ reason: 'Même phrase.', why: 'Même phrase.' }), 5)).toEqual({ observed: 'Même phrase.', why: '' });
  });
});

describe('splitVerification', () => {
  it('splits what to look at from when it is resolved', () => {
    expect(splitVerification('Au prochain test : moins de clics. Le constat se résout quand ces personnes repassent sous deux interactions sur 90 jours.')).toEqual({ indicator: 'Au prochain test : moins de clics.', resolution: 'Le constat se résout quand ces personnes repassent sous deux interactions sur 90 jours.' });
    expect(splitVerification('Constat positif : il disparaît si la progression ne se confirme plus.')).toEqual({ indicator: 'Constat positif.', resolution: 'Il disparaît si la progression ne se confirme plus.' });
  });
  it('keeps a text that does not follow the pattern whole', () => {
    expect(splitVerification('Une simulation est reçue dans les 90 jours : le constat disparaît à la prochaine mesure.')).toEqual({ indicator: 'Une simulation est reçue dans les 90 jours : le constat disparaît à la prochaine mesure.', resolution: null });
    expect(splitVerification('Les formations en attente passent à « terminées ».').resolution).toBeNull();
  });
});

describe('actionsOf — one primary action', () => {
  it('makes the prefilled programme THE action and the library the second route', () => {
    const a = actionsOf(item());
    expect(a.primary).toEqual({ label: 'Créer un programme de formation', href: '/programs?create=1&preset=recognize', hint: 'Le formulaire s’ouvre prérempli pour « Reconnaître les leurres ».' });
    expect(a.secondary).toEqual({ label: 'Lancer une micro-formation phishing', href: '/formations' });
    expect(a.prefilled).toBe(true);
    expect(a.review?.href).toBe('/risk/employees?rule=X');
  });
  it('uses the server action alone when there is no programme', () => {
    const a = actionsOf(item({ programHref: null, behavior: null, action: { type: 'SCHEDULE_ASSESSMENT', label: 'Planifier une campagne de mesure', href: '/campaigns/new' } }));
    expect(a.primary).toEqual({ label: 'Planifier une campagne de mesure', href: '/campaigns/new' });
    expect(a.secondary).toBeNull();
    expect(a.prefilled).toBe(false);
  });
  it('collapses a duplicate destination and shows no review link to a reader who may not see people', () => {
    expect(actionsOf(item({ programHref: null, action: { type: 'REVIEW', label: 'Voir les collaborateurs concernés', href: '/risk/exposure' }, reviewHref: '/risk/exposure' })).review).toBeNull();
    expect(actionsOf(item({ reviewHref: null })).review).toBeNull();
  });
});

describe('siblings', () => {
  it('tells apart the two findings about reporting, only when both are there', () => {
    expect(siblingNote({ code: 'LOW_REPORTING_RATE' }, [{ code: 'LOW_REPORTING_RATE' }, { code: 'INTERACTION_WITHOUT_REPORTING' }])).toContain('Interactions sans signalement');
    expect(siblingNote({ code: 'INTERACTION_WITHOUT_REPORTING' }, [{ code: 'LOW_REPORTING_RATE' }])).toContain('Encourager le signalement');
    expect(siblingNote({ code: 'INTERACTION_WITHOUT_REPORTING' }, [])).toBeNull();
    expect(siblingNote({ code: 'NO_RECENT_DATA' }, [])).toBeNull();
  });
});

describe('learning duration', () => {
  it('never reads like working time: a gap, in the unit that fits', () => {
    expect(gapBetweenStartAndEnd(null)).toBe('—');
    expect(gapBetweenStartAndEnd(45)).toBe('≈ 45 s');
    expect(gapBetweenStartAndEnd(600)).toBe('≈ 10 min');
    expect(gapBetweenStartAndEnd(2012 * 60)).toBe('≈ 34 h');
    expect(gapBetweenStartAndEnd(3 * 86_400)).toBe('≈ 3 jours');
  });
});
