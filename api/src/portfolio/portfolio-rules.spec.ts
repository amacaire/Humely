import { attentionQueue, attentionSignals, filterAndSort, normalizeNote, normalizeTags, paginate, parsePortfolioQuery, portfolioCounters, subscriptionState, worstSeverity, type PortfolioItem, type SignalFacts } from './portfolio-rules';

const NOW = new Date('2026-11-05T10:00:00Z');
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000);
const facts = (over: Partial<SignalFacts> = {}): SignalFacts => ({ status: 'ACTIVE', deletionRequested: false, subscription: 'SUBSCRIBED', trialEndsAt: null, failedCampaigns: 0, directoryErrors: 0, pendingReports: 0, employeeCount: 10, lastActivityAt: day(-1), createdAt: day(-90), now: NOW, ...over });
const codes = (f: SignalFacts) => attentionSignals(f).map((s) => s.code);

describe('risk in the portfolio', () => {
  it('a client whose risk is deteriorating raises a warning, with the points gained over 30 days when the model says so', () => {
    expect(codes(facts({ riskTrend: 'DETERIORATING', riskChange30d: 6.4 }))).toEqual(['RISK_DETERIORATING']);
    const [signal] = attentionSignals(facts({ riskTrend: 'DETERIORATING', riskChange30d: 6.4 }));
    expect(signal).toMatchObject({ severity: 'warning', label: 'Risque en hausse : +6 pts en 30 j', count: 6 });
    expect(attentionSignals(facts({ riskTrend: 'DETERIORATING', riskChange30d: null }))[0].label).toBe('Risque en dégradation');
  });
  it('says nothing for a stable or improving client, for an unknown trend, or for a client that is switched off', () => {
    expect(codes(facts({ riskTrend: 'STABLE' }))).toEqual([]);
    expect(codes(facts({ riskTrend: 'IMPROVING', riskChange30d: -8 }))).toEqual([]);
    expect(codes(facts({ riskTrend: null }))).toEqual([]);
    expect(codes(facts({ status: 'SUSPENDED', riskTrend: 'DETERIORATING' }))).toEqual([]);
  });
});

describe('subscriptionState', () => {
  it('a Stripe subscription that is active or trialing is subscribed, a late one is late', () => {
    expect(subscriptionState({ subscriptionStatus: 'active', trialEndsAt: null, now: NOW })).toBe('SUBSCRIBED');
    expect(subscriptionState({ subscriptionStatus: 'trialing', trialEndsAt: day(-5), now: NOW })).toBe('SUBSCRIBED');
    expect(subscriptionState({ subscriptionStatus: 'past_due', trialEndsAt: null, now: NOW })).toBe('PAYMENT_LATE');
    expect(subscriptionState({ subscriptionStatus: 'unpaid', trialEndsAt: null, now: NOW })).toBe('PAYMENT_LATE');
  });
  it('without a subscription, the trial decides: running, ending within a week, ended', () => {
    expect(subscriptionState({ subscriptionStatus: null, trialEndsAt: day(10), now: NOW })).toBe('TRIAL');
    expect(subscriptionState({ subscriptionStatus: null, trialEndsAt: day(7), now: NOW })).toBe('TRIAL_ENDING');
    expect(subscriptionState({ subscriptionStatus: null, trialEndsAt: day(1), now: NOW })).toBe('TRIAL_ENDING');
    expect(subscriptionState({ subscriptionStatus: null, trialEndsAt: day(-1), now: NOW })).toBe('TRIAL_ENDED');
    expect(subscriptionState({ subscriptionStatus: 'canceled', trialEndsAt: day(-1), now: NOW })).toBe('TRIAL_ENDED');
  });
  it('an organisation that predates the trial has nothing to say', () => {
    expect(subscriptionState({ subscriptionStatus: null, trialEndsAt: null, now: NOW })).toBe('NONE');
  });
});

describe('attentionSignals', () => {
  it('a healthy client raises nothing', () => {
    expect(attentionSignals(facts())).toEqual([]);
  });
  it('payment late and a finished trial are critical, a trial in its last week a warning with its days', () => {
    expect(attentionSignals(facts({ subscription: 'PAYMENT_LATE' }))[0]).toMatchObject({ code: 'PAYMENT_LATE', severity: 'critical' });
    expect(attentionSignals(facts({ subscription: 'TRIAL_ENDED' }))[0]).toMatchObject({ code: 'TRIAL_ENDED', severity: 'critical' });
    expect(attentionSignals(facts({ subscription: 'TRIAL_ENDING', trialEndsAt: day(3) }))[0]).toMatchObject({ code: 'TRIAL_ENDING', severity: 'warning', count: 3, label: 'Essai : 3 jours restants' });
    expect(attentionSignals(facts({ subscription: 'TRIAL_ENDING', trialEndsAt: new Date(NOW.getTime() + 3600_000) }))[0].label).toBe('Essai : dernier jour');
  });
  it('failed campaigns, a broken directory sync and reports to qualify are warnings', () => {
    expect(codes(facts({ failedCampaigns: 2, directoryErrors: 1, pendingReports: 4 }))).toEqual(expect.arrayContaining(['CAMPAIGN_FAILED', 'DIRECTORY_SYNC_ERROR', 'REAL_REPORTS_PENDING']));
    expect(attentionSignals(facts({ failedCampaigns: 2 }))[0].label).toBe('2 campagnes en échec');
    expect(attentionSignals(facts({ failedCampaigns: 1 }))[0].label).toBe('Une campagne en échec');
  });
  it('signals come most urgent first', () => {
    const s = attentionSignals(facts({ subscription: 'PAYMENT_LATE', failedCampaigns: 1, employeeCount: 0 }));
    expect(s.map((x) => x.severity)).toEqual(['critical', 'warning', 'info']);
  });
  it('no employees is info, but only once the client is two days old (nobody imports at second zero)', () => {
    expect(codes(facts({ employeeCount: 0, createdAt: day(-1) }))).toEqual([]);
    expect(codes(facts({ employeeCount: 0, createdAt: day(-3) }))).toEqual(['NO_EMPLOYEES']);
  });
  it('dormant needs a client older than 30 days with no activity for 30 days — and does not repeat "no employees"', () => {
    expect(codes(facts({ lastActivityAt: day(-40) }))).toEqual(['DORMANT']);
    expect(codes(facts({ lastActivityAt: null }))).toEqual(['DORMANT']);
    expect(codes(facts({ lastActivityAt: day(-10) }))).toEqual([]);
    expect(codes(facts({ lastActivityAt: day(-40), createdAt: day(-10) }))).toEqual([]);
    expect(codes(facts({ lastActivityAt: null, employeeCount: 0 }))).toEqual(['NO_EMPLOYEES']);
  });
  it('a pending erasure comes first and is the ONLY signal of a suspended or archived client', () => {
    expect(codes(facts({ deletionRequested: true, subscription: 'PAYMENT_LATE' }))[0]).toBe('DELETION_REQUESTED');
    expect(codes(facts({ status: 'SUSPENDED', subscription: 'PAYMENT_LATE', failedCampaigns: 3, employeeCount: 0, createdAt: day(-90) }))).toEqual([]);
    expect(codes(facts({ status: 'ARCHIVED', deletionRequested: true, subscription: 'PAYMENT_LATE' }))).toEqual(['DELETION_REQUESTED']);
  });
  it('worstSeverity', () => {
    expect(worstSeverity([])).toBeNull();
    expect(worstSeverity(attentionSignals(facts({ subscription: 'TRIAL_ENDED', failedCampaigns: 1 })))).toBe('critical');
  });
});

const item = (over: Partial<PortfolioItem> & { id: string; name: string }): PortfolioItem => ({
  role: 'OWNER', customRoleName: null, logoUrl: null, memberCount: 1, createdAt: '2026-01-01T00:00:00.000Z', status: 'ACTIVE', subscription: { state: 'SUBSCRIBED', status: 'active', plan: 'pro', trialEndsAt: null, currentPeriodEnd: null },
  productAccess: true, deletionScheduledAt: null, employeeCount: 5, lastActivityAt: null, risk: null, attention: [], tags: [], commercialStatus: null, favorite: false, lastAccessedAt: null, ...over,
});
const late = attentionSignals(facts({ subscription: 'PAYMENT_LATE' }));
const info = attentionSignals(facts({ employeeCount: 0, createdAt: day(-5) }));
const items = [
  item({ id: '1', name: 'Zèbre', memberCount: 50, createdAt: '2026-03-01T00:00:00.000Z', tags: ['Santé'], attention: info }),
  item({ id: '2', name: 'alpha', role: 'ADMIN', status: 'SUSPENDED', memberCount: 5, createdAt: '2026-05-01T00:00:00.000Z', subscription: { state: 'TRIAL', status: null, plan: null, trialEndsAt: null, currentPeriodEnd: null } }),
  item({ id: '3', name: 'Beta', role: 'ANALYST', status: 'ARCHIVED', memberCount: 9, tags: ['santé', 'Mairie'] }),
  item({ id: '4', name: 'Delta', memberCount: 9, createdAt: '2026-02-01T00:00:00.000Z', attention: late, subscription: { state: 'PAYMENT_LATE', status: 'past_due', plan: 'pro', trialEndsAt: null, currentPeriodEnd: null } }),
];
const q = (raw: Record<string, string> = {}) => parsePortfolioQuery(raw);
const ids = (raw: Record<string, string> = {}) => filterAndSort(items, q(raw)).map((i) => i.id);

describe('parsePortfolioQuery', () => {
  it('has safe defaults, and the default view hides archived clients', () => {
    expect(q()).toMatchObject({ search: '', status: 'OPEN', subscription: null, tag: null, attention: false, sort: 'name', page: 1, pageSize: 25 });
  });
  it('reads valid values, case-insensitively for enums', () => {
    expect(q({ status: 'suspended', subscription: 'payment_late', tag: ' Santé ', attention: '1', sort: 'created', page: '3', pageSize: '10' })).toMatchObject({ status: 'SUSPENDED', subscription: 'PAYMENT_LATE', tag: 'Santé', attention: true, sort: 'created', page: 3, pageSize: 10 });
  });
  it('never throws: garbage falls back, sizes are clamped', () => {
    expect(q({ status: 'x', subscription: 'y', sort: 'z', page: '-4', pageSize: '99999' })).toMatchObject({ status: 'OPEN', subscription: null, sort: 'name', page: 1, pageSize: 100 });
    expect(q({ pageSize: '0' }).pageSize).toBe(1);
    expect(q({ search: 'x'.repeat(500) }).search).toHaveLength(100);
  });
});

describe('filterAndSort', () => {
  it('by default shows open clients (active and suspended), not archived ones, by name ignoring case and accents', () => {
    expect(ids()).toEqual(['2', '4', '1']);
  });
  it('filters by status, including ALL', () => {
    expect(ids({ status: 'ARCHIVED' })).toEqual(['3']);
    expect(ids({ status: 'SUSPENDED' })).toEqual(['2']);
    expect(ids({ status: 'ACTIVE' })).toEqual(['4', '1']);
    expect(ids({ status: 'ALL' })).toHaveLength(4);
  });
  it('searches by name without caring about case or accents', () => {
    expect(ids({ search: 'ZEBRE' })).toEqual(['1']);
    expect(ids({ search: 'zzz' })).toEqual([]);
  });
  it('filters by subscription state and by tag (case and accents aside)', () => {
    expect(ids({ subscription: 'PAYMENT_LATE' })).toEqual(['4']);
    expect(ids({ tag: 'sante', status: 'ALL' })).toEqual(['3', '1']);
    expect(ids({ tag: 'Mairie', status: 'ALL' })).toEqual(['3']);
  });
  it('"En essai" is every trial still running, the one about to end included; the precise state stays available', () => {
    const withEnding = [...items, item({ id: '5', name: 'Echo', subscription: { state: 'TRIAL_ENDING', status: null, plan: null, trialEndsAt: null, currentPeriodEnd: null } })];
    const of = (raw: Record<string, string>) => filterAndSort(withEnding, q(raw)).map((i) => i.id);
    expect(of({ subscription: 'TRIAL' }).sort()).toEqual(['2', '5']);
    expect(of({ subscription: 'TRIAL_ENDING' })).toEqual(['5']);
  });
  it('sorts by risk: the highest first, the clients without a figure last (unknown is not safe)', () => {
    const risky = (id: string, name: string, score: number | null) => item({ id, name, risk: score === null ? null : { score, level: null, trend: null, change30d: null, calculatedOn: '2026-11-05' } });
    const list = [risky('a', 'A', 20), risky('b', 'B', null), risky('c', 'C', 70), risky('d', 'D', 70)];
    expect(filterAndSort(list, q({ sort: 'risk' })).map((i) => i.id)).toEqual(['c', 'd', 'a', 'b']);
    expect(q({ sort: 'risk' }).sort).toBe('risk');
  });
  it('"needs attention" keeps only clients that raise a signal', () => {
    expect(ids({ attention: '1' })).toEqual(['4', '1']);
  });
  it('sorts: most urgent first, biggest, newest, role', () => {
    expect(ids({ sort: 'attention' })).toEqual(['4', '1', '2']);
    expect(ids({ sort: 'members' })).toEqual(['1', '4', '2']);
    expect(ids({ sort: 'created' })).toEqual(['2', '1', '4']);
    expect(ids({ sort: 'role' })).toEqual(['4', '1', '2']);
  });
  it('does not mutate its input', () => {
    const before = items.map((i) => i.id);
    filterAndSort(items, q({ sort: 'members' }));
    expect(items.map((i) => i.id)).toEqual(before);
  });
});

describe('paginate, counters, queue', () => {
  it('cuts pages and clamps the requested one', () => {
    const many = Array.from({ length: 53 }, (_, i) => i);
    expect(paginate(many, 1, 25)).toMatchObject({ pages: 3, total: 53, page: 1 });
    expect(paginate(many, 3, 25).items).toHaveLength(3);
    expect(paginate(many, 99, 25).page).toBe(3);
    expect(paginate([], 1, 25)).toEqual({ items: [], page: 1, pages: 1, total: 0 });
  });
  it('counters describe the WHOLE portfolio, archived clients counted apart', () => {
    expect(portfolioCounters(items)).toMatchObject({ total: 3, active: 2, suspended: 1, archived: 1, attention: 2, trial: 1, paymentLate: 1 });
  });
  it('counts people only where they are told: employees of the managed clients (and how many clients that is), members of every open one', () => {
    const c = portfolioCounters([item({ id: 'a', employeeCount: 40, memberCount: 3 }), item({ id: 'b', employeeCount: null, memberCount: 5 }), item({ id: 'c', employeeCount: 0, memberCount: 1 }), item({ id: 'd', status: 'ARCHIVED', employeeCount: 99, memberCount: 9 })]);
    expect(c).toMatchObject({ employees: 40, employeeClients: 2, members: 9 });
  });
  it('an explicit scope narrows the list to those ids (an id outside the caller\'s list adds nothing)', () => {
    const q = parsePortfolioQuery({ ids: `${'00000000-0000-4000-8000-000000000001'},${'00000000-0000-4000-8000-000000000099'}` });
    expect(q.ids).toHaveLength(2);
    expect(filterAndSort([item({ id: '00000000-0000-4000-8000-000000000001', name: 'A' }), item({ id: '00000000-0000-4000-8000-000000000002', name: 'B' })], q).map((i) => i.name)).toEqual(['A']);
  });
  it('the queue lists open clients that raise something, most urgent first, within the limit', () => {
    expect(attentionQueue(items).map((i) => i.id)).toEqual(['4', '1']);
    expect(attentionQueue(items, 1).map((i) => i.id)).toEqual(['4']);
    expect(attentionQueue([item({ id: '9', name: 'Old', status: 'ARCHIVED', attention: late })])).toEqual([]);
  });
});

describe('normalizeTags and normalizeNote', () => {
  it('cleans tags: trim, collapse, dedupe ignoring case and accents, cap length and count', () => {
    expect(normalizeTags(['  Santé ', 'santé', 'Mairie  du   nord', '', 5, null])).toEqual(['Santé', 'Mairie du nord']);
    expect(normalizeTags(['x'.repeat(100)])[0]).toHaveLength(30);
    expect(normalizeTags(Array.from({ length: 30 }, (_, i) => `t${i}`))).toHaveLength(10);
    expect(normalizeTags('not an array')).toEqual([]);
  });
  it('strips control characters from tags and notes, keeps line breaks, caps the note', () => {
    expect(normalizeTags(['a\u0000b\u0007c'])).toEqual(['a b c']);
    expect(normalizeNote('ligne 1\r\nligne 2\u0000\u0007')).toBe('ligne 1\nligne 2');
    expect(normalizeNote('x'.repeat(5000))).toHaveLength(2000);
    expect(normalizeNote(undefined)).toBe('');
    expect(normalizeNote(42)).toBe('');
  });
});

describe('duplicateNameIds', () => {
  it('finds names the account bears more than once, ignoring case, accents and spaces — and only those', () => {
    const { duplicateNameIds } = jest.requireActual('./portfolio-rules');
    const ids = duplicateNameIds([{ id: 'a', name: 'Café Martin' }, { id: 'b', name: ' cafe martin ' }, { id: 'c', name: 'Autre' }]);
    expect([...ids].sort()).toEqual(['a', 'b']);
    expect(duplicateNameIds([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]).size).toBe(0);
  });
});
