import { describe, expect, it } from 'vitest';
import type { EmployeeRow } from './risk';
import { DEFAULT_QUERY, activeFilters, assessedText, evolutionReading, initialsOf, isFragile, listEntries, needMeaning, overviewSentences, parseQuery, reliabilityWords, toApiParams, toSearchParams, withoutFilter, type PeopleSummary } from './risk-people';

const person = (over: Partial<EmployeeRow> = {}): EmployeeRow => ({
  employeeId: 'e1', name: 'Alexis Martin', score: 49, riskLevel: 'MODERATE', riskLevelLabel: 'Modéré', maturity: 51, confidence: 88, reliability: 'HIGH', dataState: 'HIGH_CONFIDENCE', trend: 'STABLE', evolution: 'STEADY', trendChange: 1, trendWindowDays: 30,
  momentum: 'STABLE', priority: 45, support: { need: 'ADVISED', label: 'Accompagnement conseillé' }, workOn: { key: 'report', label: 'Signaler les menaces', band: 'REINFORCE' }, action: null, topFactor: null, lastAssessmentAt: null, nextAction: null, ...over,
});
const params = (s: string) => new URLSearchParams(s);

describe('the address bar', () => {
  it('reads only values the page knows, and ignores the rest', () => {
    const q = parseQuery(params('support=ADVISED&level=NOPE&trend=IMPROVING&groupId=not-an-id&behavior=report&reliability=LOW&rule=NO_RECENT_DATA&sort=hack&page=-3&limit=7&person=zzz&search=%20dur%20'));
    expect(q).toEqual({ ...DEFAULT_QUERY, support: 'ADVISED', trend: 'IMPROVING', behavior: 'report', reliability: 'LOW', rule: 'NO_RECENT_DATA', search: 'dur' });
  });
  it('round-trips a full query and keeps a clean page on a clean URL', () => {
    expect(toSearchParams(DEFAULT_QUERY).toString()).toBe('');
    const g = '8f14e45f-ceea-467f-a0e6-123456789abc';
    const q = { ...DEFAULT_QUERY, support: 'FOLLOW' as const, groupId: g, sort: 'name' as const, page: 2, limit: 50, person: g, search: 'a b' };
    expect(parseQuery(toSearchParams(q))).toEqual(q);
  });
  it('never sends the open sheet to the API, but always the paging and the order', () => {
    const api = toApiParams({ ...DEFAULT_QUERY, person: '8f14e45f-ceea-467f-a0e6-123456789abc', support: 'ADVISED' });
    expect(api.has('person')).toBe(false);
    expect(api.get('page')).toBe('1'); expect(api.get('limit')).toBe('25'); expect(api.get('sort')).toBe('priority'); expect(api.get('support')).toBe('ADVISED');
  });
});

describe('filters in words', () => {
  const groups = [{ groupId: 'g1', name: 'Comptabilité' }];
  it('names every active criterion, so none is hidden', () => {
    const labels = activeFilters({ ...DEFAULT_QUERY, support: 'ON_TRACK', level: 'UNMEASURED', trend: 'IMPROVING', groupId: 'g1', behavior: 'report', reliability: 'LOW', search: 'dur' }, groups).map((f) => f.label);
    expect(labels).toEqual(['Accompagnement : sur la bonne voie', 'Non mesurés', 'Évolution : en progression', 'Groupe : Comptabilité', 'À renforcer : Signaler les menaces', 'Évaluation à confirmer', 'Recherche : « dur »']);
  });
  it('removes one criterion and returns to the first page, or all of them but keeps the order', () => {
    const q = { ...DEFAULT_QUERY, support: 'FOLLOW' as const, trend: 'STABLE', page: 3, sort: 'score' as const };
    expect(withoutFilter(q, 'trend')).toMatchObject({ trend: '', support: 'FOLLOW', page: 1 });
    expect(withoutFilter(q, 'all')).toEqual({ ...DEFAULT_QUERY, sort: 'score' });
  });
});

describe('overview sentences — an unmeasured person is neither safe nor at risk', () => {
  const summary: PeopleSummary = { total: 24, PRIORITY: 0, ADVISED: 1, FOLLOW: 3, ON_TRACK: 8, NOT_MEASURED: 12, fragile: { total: 5, PRIORITY: 0, ADVISED: 0, FOLLOW: 2, ON_TRACK: 3 } };
  it('separates the evaluated from the waiting and says what waiting means', () => {
    const s = overviewSentences(summary);
    expect(s.evaluated).toBe('12 personnes évaluées sur 24 : 0 en accompagnement prioritaire, 1 en accompagnement conseillé, 3 à suivre, 8 sur la bonne voie.');
    expect(s.waiting).toContain('12 personnes attendent une première évaluation');
    expect(s.waiting).toContain('pas une preuve de sécurité');
    expect(s.fragile).toContain('5 évaluations restent fragiles');
  });
  it('has no waiting sentence when everybody is measured, and handles nobody measured', () => {
    expect(overviewSentences({ ...summary, NOT_MEASURED: 0, total: 12 }).waiting).toBeNull();
    expect(overviewSentences({ total: 3, PRIORITY: 0, ADVISED: 0, FOLLOW: 0, ON_TRACK: 0, NOT_MEASURED: 3 }).evaluated).toMatch(/Personne n’est encore évalué/);
  });
});

describe('one person', () => {
  it('writes initials from first and last name', () => {
    expect(initialsOf('Alexis Martin')).toBe('AM'); expect(initialsOf('  Zoé  ')).toBe('Z'); expect(initialsOf('')).toBe('?'); expect(initialsOf('Jean de la Tour')).toBe('JT');
  });
  it('states the evolution with its sign explained, and never calls « not comparable » a lack of progress', () => {
    expect(evolutionReading(person({ evolution: 'IMPROVING', trendChange: -8 }))).toMatchObject({ label: 'En progression', detail: 'Indice −8 en 30 jours', tone: 'good', comparable: true });
    expect(evolutionReading(person({ evolution: 'DECLINING', trendChange: 5 }))).toMatchObject({ label: 'En recul', detail: 'Indice +5 en 30 jours', tone: 'bad' });
    expect(evolutionReading(person({ evolution: 'STEADY', trendChange: 0 })).detail).toBe('Indice 0 en 30 jours');
    const nc = evolutionReading(person({ evolution: 'INSUFFICIENT_DATA', trendChange: null, trendWindowDays: null }));
    expect(nc).toMatchObject({ label: 'Pas encore comparable', comparable: false, tone: 'neutral' });
    expect(evolutionReading(person({ score: null, evolution: 'INSUFFICIENT_DATA' })).label).toBe('Pas encore évalué');
  });
  it('flags a fragile reading only for measured people, from the server\'s own reliability', () => {
    expect(isFragile(person({ reliability: 'LOW' }))).toBe(true);
    expect(isFragile(person({ reliability: 'MEDIUM' }))).toBe(false);
    expect(isFragile(person({ score: null, reliability: 'NONE' }))).toBe(false);
    expect(reliabilityWords(person({ reliability: 'LOW', confidence: 28 }))).toBe('Fiabilité 28 % : à confirmer');
    expect(reliabilityWords(person({ reliability: 'HIGH', confidence: 88 }))).toBe('Fiabilité 88 % : solide');
    expect(reliabilityWords(person({ score: null, reliability: 'NONE', confidence: 0 }))).toBe('Aucune mesure');
  });
  it('dates the last evaluation, and says « pas encore » rather than a date for nobody', () => {
    const now = new Date('2026-11-26T12:00:00Z').getTime();
    expect(assessedText(null, now)).toBe('Pas encore évaluée');
    expect(assessedText('2026-11-26T08:00:00Z', now)).toBe('Évaluée aujourd’hui');
    expect(assessedText('2026-11-24T08:00:00Z', now)).toBe('Évaluée il y a 2 jours');
    expect(assessedText('2026-09-20T08:00:00Z', now)).toBe('Évaluée il y a 2 mois');
  });
  it('words the need without judging the person, and says a fragile reading is fragile', () => {
    expect(needMeaning('ADVISED', false).headline).toBe('Un accompagnement est conseillé');
    expect(needMeaning('ON_TRACK', true).detail).toContain('peu de simulations');
    expect(needMeaning('NOT_MEASURED', true).detail).not.toContain('peu de simulations');
    expect(needMeaning('NOT_MEASURED', false).detail).toContain('ni dans un sens ni dans l’autre');
  });
});

describe('list sections', () => {
  const rows = [person({ employeeId: 'a', support: { need: 'ADVISED', label: '' } }), person({ employeeId: 'b', support: { need: 'FOLLOW', label: '' } }), person({ employeeId: 'c', support: { need: 'FOLLOW', label: '' } }), person({ employeeId: 'd', score: null, support: { need: 'NOT_MEASURED', label: '' } })];
  it('opens a header per need when ordered by need, with the unmeasured in their own last group', () => {
    const e = listEntries(rows, 'priority');
    expect(e.map((x) => (x.kind === 'header' ? `# ${x.need}` : x.person.employeeId))).toEqual(['# ADVISED', 'a', '# FOLLOW', 'b', 'c', '# NOT_MEASURED', 'd']);
  });
  it('is a plain list in any other order — a header would lie about it', () => {
    expect(listEntries(rows, 'name').every((x) => x.kind === 'person')).toBe(true);
    expect(listEntries([], 'priority')).toEqual([]);
  });
});
