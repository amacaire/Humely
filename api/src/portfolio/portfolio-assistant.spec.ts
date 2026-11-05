import { SUGGESTIONS, answer, understand, type AssistantClient } from './portfolio-assistant';
import type { ReportRow } from './portfolio-report';

const row = (over: Partial<ReportRow> = {}): ReportRow => ({ organizationId: 'x', name: 'X', status: 'ACTIVE', commercialStatus: null, subscription: null, employees: 10, score: 50, level: 'MODERATE', trend: 'STABLE', change30d: 0, change90d: 0, clickRate: 10, reportRate: 40, trainingRate: 70, coverage: 70, calculatedOn: '2026-11-05', dataState: 'MEASURED', counts: null, population: null, measured: null, ...over });
const c = (name: string, rowOver: Partial<ReportRow> | null, extra: Partial<AssistantClient> = {}): AssistantClient => ({ id: name.toLowerCase(), name, status: 'ACTIVE', row: rowOver === null ? null : row(rowOver), signalCodes: [], signalLabels: [], ...extra });

describe('understanding a question', () => {
  it.each([
    ['Quels clients se dégradent ?', 'DEGRADING'], ['qui empire ce mois-ci', 'DEGRADING'], ['Quels clients s’améliorent ?', 'IMPROVING'], ['qui progresse', 'IMPROVING'],
    ['Quels clients cliquent le plus ?', 'CLICKS'], ['taux de clic', 'CLICKS'], ['formations en retard', 'LOW_TRAINING'], ['taux de signalement faible', 'LOW_REPORTING'],
    ['qui a un paiement en retard', 'PAYMENT'], ['essais qui se terminent', 'PAYMENT'], ['clients à traiter en priorité', 'ATTENTION'], ['quels clients sont inactifs', 'DORMANT'],
    ['clients sans données', 'NO_DATA'], ['risque le plus élevé', 'HIGH_RISK'], ['fais-moi un résumé du portefeuille', 'SUMMARY'], ['bonjour', 'HELP'], ['', 'HELP'], ['recette de crêpes', 'HELP'],
  ])('%s → %s', (q, intent) => expect(understand(q)).toBe(intent));
  it('every suggestion leads to its own intent', () => { for (const s of SUGGESTIONS) expect(understand(s.question)).toBe(s.intent); });
  it('ignores accents, case and curly quotes', () => expect(understand('QUELS CLIENTS S’AMÉLIORENT')).toBe('IMPROVING'));
});

describe('answers', () => {
  const clients = [c('Alpha', { score: 80, change30d: 8 }), c('Beta', { score: 30, change30d: -6, clickRate: 40, trainingRate: 20 }), c('Gamma', { score: 60, change30d: 2, trend: 'DETERIORATING' }), c('Delta', null), c('Eps', { score: 90, change30d: 12 }, { status: 'SUSPENDED' }),
    c('Zeta', { score: 55 }, { signalCodes: ['PAYMENT_LATE', 'DORMANT'], signalLabels: ['Paiement en retard', 'Aucune activité depuis 30 jours'] })];
  it('lists the degrading clients, the worst first, with the figures — and not a suspended client', () => {
    const a = answer('DEGRADING', clients);
    expect(a.rows.map((r) => r.name)).toEqual(['Alpha', 'Gamma']);
    expect(a.rows[0].detail).toBe('risque 80/100, +8 pts en 30 jours');
    expect(a.summary).toContain('2 clients voient son risque monter');
  });
  it('lists the improving ones', () => expect(answer('IMPROVING', clients).rows.map((r) => r.name)).toEqual(['Beta']));
  it('ranks by risk, clicks and training', () => {
    expect(answer('HIGH_RISK', clients).rows[0].name).toBe('Alpha');
    expect(answer('CLICKS', clients).rows[0]).toMatchObject({ name: 'Beta', detail: '40 % de clic sur 90 jours' });
    expect(answer('LOW_TRAINING', clients).rows[0].name).toBe('Beta');
  });
  it('lists payment signals and open signals', () => {
    expect(answer('PAYMENT', clients).rows.map((r) => r.name)).toEqual(['Zeta']);
    expect(answer('ATTENTION', clients).rows[0].detail).toBe('Paiement en retard · Aucune activité depuis 30 jours');
    expect(answer('DORMANT', clients).rows.map((r) => r.name)).toEqual(['Zeta']);
  });
  it('lists the clients without a figure', () => expect(answer('NO_DATA', clients).rows.map((r) => r.name)).toEqual(['Delta']));
  it('says honestly when there is nothing, never inventing a client', () => {
    const none = answer('DEGRADING', [c('Calme', { score: 40, change30d: -2 })]);
    expect(none.rows).toEqual([]);
    expect(none.summary).toContain('Aucun client mesuré ne se dégrade');
    expect(answer('HIGH_RISK', []).rows).toEqual([]);
  });
  it('summarises the portfolio', () => {
    const s = answer('SUMMARY', clients);
    expect(s.summary).toContain('5 clients actifs, dont 4 mesurés (score moyen 56/100)');
    expect(s.summary).toContain('2 se dégradent, 1 s’améliore');
  });
  it('caps a long list at ten but tells the total', () => {
    const many = Array.from({ length: 25 }, (_, i) => c(`C${String(i).padStart(2, '0')}`, { score: 50 + i }));
    const a = answer('HIGH_RISK', many);
    expect(a.rows).toHaveLength(10);
    expect(a.total).toBe(25);
  });
  it('answers HELP with what it can do', () => { const h = answer('HELP', clients); expect(h.suggestions.length).toBeGreaterThan(5); expect(h.rows).toEqual([]); });
  it('never reads anything outside the figures it is given', () => expect(JSON.stringify(answer('HIGH_RISK', clients))).not.toMatch(/@|password|token/i));
});
