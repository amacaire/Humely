import { FEATURE_KEYS, PLAN_ENTITLEMENTS, PRODUCT_MODULES, cheapestPlanWith } from './catalog';
import { campaignRecipientLimit, resolveEntitlements, resolvePhase, validateGrantInput, type CommercialState, type Grant } from './entitlements';

const NOW = new Date('2026-11-07T10:00:00Z');
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000);
const base: CommercialState = {
  plan: null, subscriptionStatus: null, trialEndsAt: day(7), currentPeriodEnd: null, cancelAtPeriodEnd: false, pastDueSince: null,
  subscriptionEmployees: null, billingMode: 'DIRECT', partnerPlan: null, partnerSeatCap: null, orgStatus: 'ACTIVE',
};
const grant = (over: Partial<Grant>): Grant => ({ id: 'g1', kind: 'FEATURE', key: 'league', value: true, source: 'ADMIN', reason: 'test', startsAt: day(-1), expiresAt: null, revokedAt: null, ...over });

describe('commercial/entitlements — what each plan really includes', () => {
  it('Pro has every module and every feature except the Entreprise governance functions (custom roles, audit-log export)', () => {
    const r = resolveEntitlements({ ...base, plan: 'pro', subscriptionStatus: 'active' }, [], NOW);
    expect(r.modules).toEqual([...PRODUCT_MODULES]);
    expect(r.features).toEqual(FEATURE_KEYS.filter((f) => f !== 'roles.custom' && f !== 'audit.export'));
  });
  it('Essentiel has Simulation, Sensibilisation and the global risk score, and NOT the risk detail, automatic programmes or the League', () => {
    const r = resolveEntitlements({ ...base, plan: 'essentiel', subscriptionStatus: 'active' }, [], NOW);
    expect(r.modules).toContain('SIMULATOR');
    expect(r.modules).toContain('TRAINING');
    expect(r.modules).toContain('RISK');
    expect(r.features).not.toContain('risk.detail');
    expect(r.features).not.toContain('programs.automation');
    expect(r.features).not.toContain('league');
  });
  it('Essentiel does not include Sentinel (founder decision: Pro and Entreprise only)', () => {
    const r = resolveEntitlements({ ...base, plan: 'essentiel', subscriptionStatus: 'active' }, [], NOW);
    expect(r.modules).not.toContain('SENTINEL');
    expect(resolveEntitlements({ ...base, plan: 'pro', subscriptionStatus: 'active' }, [], NOW).modules).toContain('SENTINEL');
  });
  it('an organisation still carrying the retired Académie plan id is never locked on a guess (unknown plan = not restrictive)', () => {
    const r = resolveEntitlements({ ...base, plan: 'academie', subscriptionStatus: 'active' }, [], NOW);
    expect(r.hasAccess).toBe(true);
    expect(r.effectivePlan).toBeNull();
  });
  it('the catalogue is consistent: every plan is a subset of Entreprise', () => {
    for (const plan of ['essentiel', 'pro'] as const) {
      for (const m of PLAN_ENTITLEMENTS[plan].modules) expect(PLAN_ENTITLEMENTS.entreprise.modules).toContain(m);
      for (const f of PLAN_ENTITLEMENTS[plan].features) expect(PLAN_ENTITLEMENTS.entreprise.features).toContain(f);
    }
  });
  it('points an upgrade message at the cheapest plan that has the thing', () => {
    expect(cheapestPlanWith('feature', 'programs.automation')).toBe('pro');
    expect(cheapestPlanWith('module', 'RISK')).toBe('essentiel');
    expect(cheapestPlanWith('feature', 'risk.detail')).toBe('pro');
    expect(cheapestPlanWith('module', 'SIMULATOR')).toBe('essentiel');
  });
});

describe('commercial/entitlements — phases and access', () => {
  it('a running trial opens everything', () => {
    const r = resolveEntitlements(base, [], NOW);
    expect(r).toMatchObject({ phase: 'TRIAL', hasAccess: true, trialDaysLeft: 7 });
    expect(r.modules).toEqual([...PRODUCT_MODULES]);
    expect(r.features).toEqual([...FEATURE_KEYS]);
  });
  it('a trial ended for more than 30 days, without a subscription, locks everything', () => {
    const r = resolveEntitlements({ ...base, trialEndsAt: day(-31) }, [], NOW);
    expect(r).toMatchObject({ phase: 'EXPIRED', hasAccess: false, effectivePlan: null });
    expect(r.modules).toEqual([]);
    expect(r.features).toEqual([]);
  });
  it('a grandfathered organisation (no trial date, no plan) is never locked', () => {
    expect(resolveEntitlements({ ...base, trialEndsAt: null }, [], NOW)).toMatchObject({ phase: 'LEGACY', hasAccess: true });
  });
  it('an active or trialing subscription keeps access even after the trial date', () => {
    expect(resolvePhase({ ...base, trialEndsAt: day(-30), subscriptionStatus: 'active', plan: 'pro' }, NOW).hasAccess).toBe(true);
    expect(resolvePhase({ ...base, trialEndsAt: day(-30), subscriptionStatus: 'trialing', plan: 'pro' }, NOW).hasAccess).toBe(true);
  });
  it.each(['canceled', 'unpaid', 'incomplete', 'incomplete_expired', 'paused'])('a %s subscription after the trial is locked', (status) => {
    expect(resolvePhase({ ...base, trialEndsAt: day(-30), subscriptionStatus: status, plan: 'pro' }, NOW).hasAccess).toBe(false);
  });
  it('the platform default is a 7-day grace period (founder decision); 0 still means "lock immediately"', () => {
    const s = { ...base, trialEndsAt: day(-30), subscriptionStatus: 'past_due', plan: 'pro', pastDueSince: day(-1) };
    expect(resolvePhase(s, NOW)).toMatchObject({ phase: 'GRACE', hasAccess: true });
    expect(resolvePhase({ ...s, pastDueSince: day(-8) }, NOW)).toMatchObject({ phase: 'READ_ONLY', hasAccess: true }); // grace over: consultable, nothing can act
    expect(resolvePhase(s, NOW, 0, 0).hasAccess).toBe(false); // no grace and no consultation: locked at once
  });
  it('a past_due state with no recorded start gets no grace (the clock would restart at every read and never end)', () => {
    expect(resolvePhase({ ...base, trialEndsAt: day(-30), subscriptionStatus: 'past_due', plan: 'pro', pastDueSince: null }, NOW).hasAccess).toBe(false);
  });
  it('a failed payment keeps access during the grace period, then locks', () => {
    const s = { ...base, trialEndsAt: day(-30), subscriptionStatus: 'past_due', plan: 'pro' };
    expect(resolvePhase({ ...s, pastDueSince: day(-3) }, NOW, 7)).toMatchObject({ phase: 'GRACE', hasAccess: true });
    expect(resolvePhase({ ...s, pastDueSince: day(-8) }, NOW, 7)).toMatchObject({ phase: 'READ_ONLY', hasAccess: true });
    expect(resolvePhase({ ...s, pastDueSince: day(-40) }, NOW, 7)).toMatchObject({ phase: 'EXPIRED', hasAccess: false });
  });
  it('a subscription cancelled at period end stays fully open until that end (Stripe keeps it active)', () => {
    const r = resolveEntitlements({ ...base, trialEndsAt: day(-30), plan: 'pro', subscriptionStatus: 'active', cancelAtPeriodEnd: true, currentPeriodEnd: day(10) }, [], NOW);
    expect(r).toMatchObject({ hasAccess: true, cancelAtPeriodEnd: true });
  });
  it('an unknown paid plan id never restricts (not enough information to lock on)', () => {
    const r = resolveEntitlements({ ...base, trialEndsAt: day(-30), plan: 'legacy-xyz', subscriptionStatus: 'active' }, [], NOW);
    expect(r.modules).toEqual([...PRODUCT_MODULES]);
  });
  it('a partner-billed client uses the plan its partner assigned', () => {
    const r = resolveEntitlements({ ...base, trialEndsAt: day(-30), billingMode: 'PARTNER', partnerPlan: 'essentiel', partnerSeatCap: 40 }, [], NOW);
    expect(r).toMatchObject({ phase: 'PARTNER_MANAGED', hasAccess: true, effectivePlan: 'essentiel', seatLimit: 40 });
    expect(r.features).not.toContain('risk.detail');
  });
  it('a partner-billed client with no plan assigned yet follows the trial rule', () => {
    expect(resolveEntitlements({ ...base, billingMode: 'PARTNER' }, [], NOW).phase).toBe('TRIAL');
  });
  it('a contract runs until its end date, open-ended when none', () => {
    const c = { ...base, trialEndsAt: day(-30), billingMode: 'CONTRACT' as const, plan: 'entreprise' };
    expect(resolveEntitlements({ ...c, currentPeriodEnd: day(30) }, [], NOW)).toMatchObject({ phase: 'CONTRACT', hasAccess: true });
    expect(resolveEntitlements({ ...c, currentPeriodEnd: null }, [], NOW).hasAccess).toBe(true);
    expect(resolveEntitlements({ ...c, currentPeriodEnd: day(-1) }, [], NOW)).toMatchObject({ phase: 'EXPIRED', hasAccess: false });
  });
});

describe('commercial/entitlements — seat limit', () => {
  const sub = { ...base, trialEndsAt: day(-30), plan: 'pro', subscriptionStatus: 'active' };
  it('is the headcount paid for', () => expect(resolveEntitlements({ ...sub, subscriptionEmployees: 25 }, [], NOW).seatLimit).toBe(25));
  it('is unlimited when the paid headcount is unknown (legacy subscription), never silently zero', () => expect(resolveEntitlements({ ...sub, subscriptionEmployees: null }, [], NOW).seatLimit).toBeNull());
  it('is unlimited for a legacy organisation and for a trial by default', () => {
    expect(resolveEntitlements({ ...base, trialEndsAt: null }, [], NOW).seatLimit).toBeNull();
    expect(resolveEntitlements(base, [], NOW).seatLimit).toBeNull();
  });
  it('a grant raises the cap but never lowers it', () => {
    expect(resolveEntitlements({ ...sub, subscriptionEmployees: 25 }, [grant({ kind: 'LIMIT', key: 'seats', value: 40 })], NOW).seatLimit).toBe(40);
    expect(resolveEntitlements({ ...sub, subscriptionEmployees: 25 }, [grant({ kind: 'LIMIT', key: 'seats', value: 10 })], NOW).seatLimit).toBe(25);
    expect(resolveEntitlements({ ...sub, subscriptionEmployees: 25 }, [grant({ kind: 'LIMIT', key: 'seats', value: null })], NOW).seatLimit).toBeNull();
  });
});

describe('commercial/entitlements — grants are traceable exceptions', () => {
  const essentiel = { ...base, trialEndsAt: day(-30), plan: 'essentiel', subscriptionStatus: 'active' };
  it('a feature grant opens a feature and records where it came from', () => {
    const r = resolveEntitlements(essentiel, [grant({ id: 'abc', key: 'league' })], NOW);
    expect(r.features).toContain('league');
    expect(r.sources['feature:league']).toBe('grant:abc');
  });
  it('a module grant opens a module (a beta access)', () => {
    const r = resolveEntitlements(essentiel, [grant({ id: 'm1', kind: 'MODULE', key: 'RISK', source: 'BETA' })], NOW);
    expect(r.modules).toContain('RISK');
  });
  it('an expired, revoked or not-yet-started grant does nothing', () => {
    expect(resolveEntitlements(essentiel, [grant({ expiresAt: day(-1) })], NOW).features).not.toContain('league');
    expect(resolveEntitlements(essentiel, [grant({ revokedAt: day(-1) })], NOW).features).not.toContain('league');
    expect(resolveEntitlements(essentiel, [grant({ startsAt: day(1) })], NOW).features).not.toContain('league');
  });
  it('a grant never reopens an expired organisation by itself (access is a separate gate)', () => {
    const r = resolveEntitlements({ ...base, trialEndsAt: day(-31) }, [grant({})], NOW);
    expect(r.hasAccess).toBe(false);
  });
  it('quota grants raise a window or lift it', () => {
    const r = resolveEntitlements(essentiel, [grant({ kind: 'QUOTA', key: 'ai.requests.DAY', value: 500 })], NOW);
    expect(r.quotas['ai.requests'].DAY).toBe(500);
    const lifted = resolveEntitlements(essentiel, [grant({ kind: 'QUOTA', key: 'ai.requests.DAY', value: null })], NOW);
    expect(lifted.quotas['ai.requests'].DAY).toBeNull();
  });
  it('ignores a grant for something that does not exist rather than failing', () => {
    expect(() => resolveEntitlements(essentiel, [grant({ key: 'does.not.exist' })], NOW)).not.toThrow();
  });
});

describe('commercial/entitlements — grant validation before storage', () => {
  const ok = { kind: 'FEATURE', key: 'league', value: true, expiresAt: null, reason: 'Pilote client' };
  it('accepts well-formed grants', () => {
    expect(validateGrantInput(ok)).toEqual({ ok: true });
    expect(validateGrantInput({ ...ok, kind: 'MODULE', key: 'SENTINEL' })).toEqual({ ok: true });
    expect(validateGrantInput({ ...ok, kind: 'LIMIT', key: 'seats', value: 120 })).toEqual({ ok: true });
    expect(validateGrantInput({ ...ok, kind: 'QUOTA', key: 'ai.requests.MONTH', value: null })).toEqual({ ok: true });
  });
  it('rejects malformed ones', () => {
    expect(validateGrantInput({ ...ok, reason: '' }).ok).toBe(false);
    expect(validateGrantInput({ ...ok, key: 'nope' }).ok).toBe(false);
    expect(validateGrantInput({ ...ok, kind: 'MODULE', key: 'RISK', value: false }).ok).toBe(false);
    expect(validateGrantInput({ ...ok, kind: 'LIMIT', key: 'seats', value: 0 }).ok).toBe(false);
    expect(validateGrantInput({ ...ok, kind: 'LIMIT', key: 'seats', value: 1.5 }).ok).toBe(false);
    expect(validateGrantInput({ ...ok, kind: 'QUOTA', key: 'ai.requests.YEAR', value: 5 }).ok).toBe(false);
    expect(validateGrantInput({ ...ok, expiresAt: 'not a date' }).ok).toBe(false);
    expect(validateGrantInput({ ...ok, kind: 'WHATEVER' }).ok).toBe(false);
  });
});

describe('plan matrix decided by the founder', () => {
  const resolvePlan = (plan: 'essentiel' | 'pro' | 'entreprise') => resolveEntitlements({ ...base, plan, subscriptionStatus: 'active' }, [], NOW);
  it('Essentiel proves: simulation, training and the global risk score — not the detail, not the studio, not the sync, not the archive, not custom roles', () => {
    const r = resolvePlan('essentiel');
    expect(r.modules).toEqual(expect.arrayContaining(['SIMULATOR', 'TRAINING', 'RISK']));
    expect(r.modules).not.toContain('SENTINEL');
    expect(r.features).toEqual(['ai.assistant']);
  });
  it('Pro steers: everything of Essentiel plus automation, detail, studio, sync, archive, Sentinel — but not the custom roles', () => {
    const r = resolvePlan('pro');
    expect(r.modules).toEqual(expect.arrayContaining(['SIMULATOR', 'TRAINING', 'RISK', 'SENTINEL']));
    for (const f of ['programs.automation', 'league', 'risk.detail', 'password.health', 'course.studio', 'ai.assistant', 'reports.archive', 'directory.sync']) expect(r.features).toContain(f);
    expect(r.features).not.toContain('roles.custom');
    expect(r.features).not.toContain('audit.export');
  });
  it('Entreprise governs: everything, including custom roles and the audit-log export', () => {
    const r = resolvePlan('entreprise');
    expect(r.features).toEqual([...FEATURE_KEYS]);
    expect(r.features).toContain('roles.custom');
    expect(r.features).toContain('audit.export');
    expect(r.features).toContain('risk.detail');
  });
  it('the published Entreprise plan carries a bounded AI quota; a negotiated contract keeps the unlimited one it always had', () => {
    expect(resolvePlan('entreprise').quotas['ai.requests'].MONTH).toBe(1_000);
    const contract = resolveEntitlements({ ...base, trialEndsAt: day(-30), billingMode: 'CONTRACT', plan: 'entreprise', currentPeriodEnd: day(30) }, [], NOW);
    expect(contract.phase).toBe('CONTRACT');
    expect(contract.quotas['ai.requests'].MONTH).toBeNull();
    expect(contract.features).toEqual([...FEATURE_KEYS]);
  });
  it('a grant can still raise the AI quota of a published Entreprise organisation, never lower it', () => {
    const raise = grant({ kind: 'QUOTA', key: 'ai.requests.MONTH', value: 5_000 });
    const lower = grant({ id: 'g2', kind: 'QUOTA', key: 'ai.requests.MONTH', value: 10 });
    expect(resolveEntitlements({ ...base, plan: 'entreprise', subscriptionStatus: 'active' }, [raise], NOW).quotas['ai.requests'].MONTH).toBe(5_000);
    expect(resolveEntitlements({ ...base, plan: 'entreprise', subscriptionStatus: 'active' }, [lower], NOW).quotas['ai.requests'].MONTH).toBe(1_000);
  });
  it('points each upgrade at the right offer', () => {
    expect(cheapestPlanWith('feature', 'risk.detail')).toBe('pro');
    expect(cheapestPlanWith('feature', 'course.studio')).toBe('pro');
    expect(cheapestPlanWith('feature', 'password.health')).toBe('pro');
    expect(cheapestPlanWith('feature', 'directory.sync')).toBe('pro');
    expect(cheapestPlanWith('feature', 'reports.archive')).toBe('pro');
    expect(cheapestPlanWith('feature', 'roles.custom')).toBe('entreprise');
    expect(cheapestPlanWith('feature', 'audit.export')).toBe('entreprise');
    expect(cheapestPlanWith('module', 'SENTINEL')).toBe('pro');
    expect(cheapestPlanWith('module', 'RISK')).toBe('essentiel');
  });
  it('an exception can open one Pro feature for an Essentiel organisation (a grant raises, it never closes)', () => {
    const grant = { id: 'g', kind: 'FEATURE' as const, key: 'risk.detail', value: true as const, source: 'BETA' as const, reason: 'pilote', startsAt: new Date('2026-01-01'), expiresAt: null, revokedAt: null };
    const r = resolveEntitlements({ ...base, plan: 'essentiel', subscriptionStatus: 'active' }, [grant], NOW);
    expect(r.features).toContain('risk.detail');
    expect(r.features).not.toContain('course.studio');
  });
});

describe('read-only consultation after the trial (founder decision: 30 days)', () => {
  const ended = { ...base, trialEndsAt: day(-10), subscriptionStatus: null };
  it('the data stays consultable for 30 days after the trial, with nothing allowed to act', () => {
    const r = resolveEntitlements(ended, [], NOW);
    expect(r).toMatchObject({ phase: 'READ_ONLY', hasAccess: true, readOnly: true });
    expect(r.readOnlyEndsAt?.getTime()).toBe(day(-10).getTime() + 30 * 86_400_000);
    expect(r.modules.length).toBeGreaterThan(0); // reads work on everything the trial had
  });
  it('then the product closes: no access, no module', () => {
    const r = resolveEntitlements({ ...base, trialEndsAt: day(-31), subscriptionStatus: null }, [], NOW);
    expect(r).toMatchObject({ phase: 'EXPIRED', hasAccess: false, readOnly: false });
    expect(r.modules).toEqual([]);
  });
  it('a subscription that ended is consultable for 30 days from the end of its paid period, not from the old trial', () => {
    const r = resolveEntitlements({ ...base, trialEndsAt: day(-200), subscriptionStatus: 'canceled', plan: 'pro', currentPeriodEnd: day(-5) }, [], NOW);
    expect(r.phase).toBe('READ_ONLY');
    expect(r.readOnlyEndsAt?.getTime()).toBe(day(-5).getTime() + 30 * 86_400_000);
  });
  it('an organisation that never had a trial date (grandfathered) is never read-only: it is open', () => {
    expect(resolveEntitlements({ ...base, trialEndsAt: null }, [], NOW)).toMatchObject({ phase: 'LEGACY', readOnly: false });
  });
  it('an unpaid subscription is consultable for 30 days from the END OF THE GRACE, not from the old trial or the next period', () => {
    const r = resolveEntitlements({ ...base, trialEndsAt: day(-200), subscriptionStatus: 'past_due', plan: 'pro', pastDueSince: day(-9), currentPeriodEnd: day(20) }, [], NOW);
    expect(r.phase).toBe('READ_ONLY');
    expect(r.readOnlyEndsAt?.getTime()).toBe(day(-9).getTime() + 7 * 86_400_000 + 30 * 86_400_000);
  });
  it('a payment failure still goes through the grace period first', () => {
    const r = resolveEntitlements({ ...base, trialEndsAt: day(-90), subscriptionStatus: 'past_due', plan: 'pro', pastDueSince: day(-2), currentPeriodEnd: day(-2) }, [], NOW);
    expect(r).toMatchObject({ phase: 'GRACE', readOnly: false });
  });
  it('0 days means no consultation: the product closes at once (the rule before this decision)', () => {
    expect(resolvePhase(ended, NOW, 7, 0)).toMatchObject({ phase: 'EXPIRED', hasAccess: false });
  });
});

describe('the trial caps the recipients of a campaign, nothing else', () => {
  it('50 during the trial; no cap elsewhere', () => {
    expect(campaignRecipientLimit('TRIAL')).toBe(50);
    for (const phase of ['LEGACY', 'SUBSCRIBED', 'GRACE', 'PARTNER_MANAGED', 'CONTRACT', 'READ_ONLY', 'EXPIRED'] as const) expect(campaignRecipientLimit(phase)).toBeNull();
  });
});
