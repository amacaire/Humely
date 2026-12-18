import { evaluate } from './evaluate';
import { adConnection, adGroup, adUser, ALL_AD, ALL_ENTRA, cloudUser, coverage, daysAgo, entraConnection, GA, input, NOW, role, USER_ADMIN } from './fixtures';
import { RULES, ruleById, ruleIdsNamed } from './rules';
import { recommendationByKey } from './recommendations';
import type { AnalysisInput, CaPolicySummary, ControlStatus } from './types';

const run = (i: AnalysisInput & { uncorrelatedCloud?: string[] }, ruleId: string, scope = 'conn-entra') => {
  const out = evaluate(i);
  return { control: out.controls.find((c) => c.ruleId === ruleId && c.scopeKey === scope), hits: out.findings.filter((f) => f.ruleId === ruleId) };
};
const statusOf = (i: AnalysisInput, ruleId: string, scope = 'conn-entra'): ControlStatus | undefined => run(i, ruleId, scope).control?.status;
const policy = (over: Partial<CaPolicySummary> = {}): CaPolicySummary => ({ id: 'p1', name: 'MFA tous', state: 'enabled', requiresMfa: true, allApps: true, conditional: false, includeUsers: ['All'], excludeUsers: [], includeGroups: [], excludeGroups: [], includeRoles: [], excludeRoles: [], targetsExternalUsers: false, ...over });

describe('the catalogue', () => {
  it('gives every rule what the interface and the audit need', () => {
    for (const rule of RULES) {
      expect(rule.id).toMatch(/^[A-Z_]+$/);
      expect(rule.version).toBeGreaterThanOrEqual(1);
      for (const text of [rule.name, rule.description, rule.rationale, rule.limits, rule.conclusions.risk, rule.conclusions.pass, rule.conclusions.unknown]) expect(text.length).toBeGreaterThan(5);
      expect(recommendationByKey(rule.recommendation)).toBeDefined();
    }
    expect(new Set(RULES.map((r) => r.id)).size).toBe(RULES.length);
  });
});

describe('MFA rules', () => {
  it('ENTRA_MFA_NOT_REGISTERED: positive, negative, unknown', () => {
    const missing = cloudUser({ mfaStatus: 'NOT_REGISTERED' });
    const fine = cloudUser();
    const unknown = cloudUser({ mfaStatus: 'UNKNOWN' });
    const { hits, control } = run(input({ identities: [missing, fine, unknown] }), 'ENTRA_MFA_NOT_REGISTERED');
    expect(hits.map((h) => h.identityId)).toEqual([missing.id]);
    expect(control?.status).toBe('RISK');
    expect(control?.undeterminedSubjects).toEqual([unknown.id]);
    expect(statusOf(input({ identities: [fine] }), 'ENTRA_MFA_NOT_REGISTERED')).toBe('PASS');
    expect(statusOf(input({ identities: [unknown] }), 'ENTRA_MFA_NOT_REGISTERED')).toBe('INSUFFICIENT_DATA');
  });
  it('ignores disabled accounts (the report does not cover them) and accounts with their own privileged control', () => {
    const disabled = cloudUser({ enabled: false, mfaStatus: 'NOT_REGISTERED' });
    const admin = cloudUser({ mfaStatus: 'NOT_REGISTERED' });
    expect(run(input({ identities: [disabled, admin], privileges: [role(admin)] }), 'ENTRA_MFA_NOT_REGISTERED').hits).toEqual([]);
  });
  it('ENTRA_MFA_NOT_CAPABLE only when Microsoft says false, not when it says nothing', () => {
    const notCapable = cloudUser({ mfaCapable: false });
    const silent = cloudUser({ mfaCapable: null });
    const { hits, control } = run(input({ identities: [notCapable, silent] }), 'ENTRA_MFA_NOT_CAPABLE');
    expect(hits.map((h) => h.identityId)).toEqual([notCapable.id]);
    expect(control?.undetermined).toBe(1);
  });
  it('ENTRA_PRIV_NO_MFA is critical on tier 0, high on tier 1, undetermined when unknown', () => {
    const ga = cloudUser({ mfaStatus: 'NOT_REGISTERED' });
    const helper = cloudUser({ mfaStatus: 'NOT_REGISTERED' });
    const unknown = cloudUser({ mfaStatus: 'UNKNOWN' });
    const { hits, control } = run(input({ identities: [ga, helper, unknown], privileges: [role(ga), role(helper, { privilegeKey: USER_ADMIN, name: 'User Administrator', tier: 1 }), role(unknown)] }), 'ENTRA_PRIV_NO_MFA');
    expect(hits.find((h) => h.identityId === ga.id)?.severity).toBe('CRITICAL');
    expect(hits.find((h) => h.identityId === helper.id)?.severity).toBe('HIGH');
    expect(control?.undeterminedSubjects).toEqual([unknown.id]);
  });
  it('counts an eligible role as privilege', () => {
    const eligible = cloudUser({ mfaStatus: 'NOT_REGISTERED' });
    expect(run(input({ identities: [eligible], privileges: [role(eligible, { assignment: 'ELIGIBLE' })] }), 'ENTRA_PRIV_NO_MFA').hits).toHaveLength(1);
  });
  it('ENTRA_PRIV_WEAK_METHODS distinguishes phishing-resistant methods; missing list stays undetermined', () => {
    const push = cloudUser({ mfaMethods: ['microsoftAuthenticatorPush'] });
    const fido = cloudUser({ mfaMethods: ['fido2SecurityKey', 'mobilePhone'] });
    const noList = cloudUser({ mfaMethods: null });
    const { hits, control } = run(input({ identities: [push, fido, noList], privileges: [role(push), role(fido), role(noList)] }), 'ENTRA_PRIV_WEAK_METHODS');
    expect(hits.map((h) => h.identityId)).toEqual([push.id]);
    expect(control?.undetermined).toBe(1);
  });
});

describe('Conditional Access rules', () => {
  const posture = (policies: CaPolicySummary[], over = {}) => ({ securityDefaultsEnabled: false, policies, groupMembers: {}, ...over });
  const withPosture = (p: object, identities: never[] = [] as never[], privileges: never[] = [] as never[]) => input({ connections: [entraConnection({ posture: p })], identities, privileges });

  it('no policy, disabled, report-only and partial are risks; a general requirement or security defaults are not', () => {
    const level = (p: object) => run(withPosture(p), 'ENTRA_CA_NO_MFA_POLICY').hits[0]?.evidence.policyPosture ?? 'NO_HIT';
    expect(level(posture([]))).toBe('NONE');
    expect(level(posture([policy({ state: 'disabled' })]))).toBe('DISABLED_ONLY');
    expect(level(posture([policy({ state: 'enabledForReportingButNotEnforced' })]))).toBe('REPORT_ONLY');
    expect(level(posture([policy({ includeUsers: ['someone'] })]))).toBe('PARTIAL');
    expect(level(posture([policy({ conditional: true })]))).toBe('PARTIAL');
    expect(level(posture([policy()]))).toBe('NO_HIT');
    expect(level({ securityDefaultsEnabled: true, policies: [] })).toBe('NO_HIT');
  });
  it('flags a privileged account excluded by a policy, by user, role or group', () => {
    const byUser = cloudUser();
    const byRole = cloudUser();
    const byGroup = cloudUser();
    const fine = cloudUser();
    const p = policy({ excludeUsers: [byUser.sourceObjectId], excludeRoles: [USER_ADMIN], excludeGroups: ['g1'] });
    const i = input({ connections: [entraConnection({ posture: posture([p], { groupMembers: { g1: [byGroup.sourceObjectId] } }) })], identities: [byUser, byRole, byGroup, fine], privileges: [role(byUser), role(byRole, { privilegeKey: USER_ADMIN, tier: 1 }), role(byGroup), role(fine)] });
    const { hits } = run(i, 'ENTRA_PRIV_CA_EXCLUDED');
    expect(hits.map((h) => h.identityId).sort()).toEqual([byUser.id, byRole.id, byGroup.id].sort());
    expect(hits[0].evidence.excludedBy).toEqual(['MFA tous']);
  });
  it('an unreadable group makes the account undetermined, never covered', () => {
    const admin = cloudUser();
    const p = policy({ includeUsers: [], includeGroups: ['unreadable'] });
    const { hits, control } = run(input({ connections: [entraConnection({ posture: posture([p]) })], identities: [admin], privileges: [role(admin)] }), 'ENTRA_PRIV_CA_EXCLUDED');
    expect(hits).toEqual([]);
    expect(control?.status).toBe('INSUFFICIENT_DATA');
    expect(control?.undeterminedSubjects).toEqual([admin.id]);
  });
});

describe('privilege and hygiene rules, cloud', () => {
  it('guest with a role', () => {
    const guest = cloudUser({ kind: 'GUEST' });
    expect(run(input({ identities: [guest], privileges: [role(guest)] }), 'ENTRA_PRIV_GUEST').hits[0].severity).toBe('CRITICAL');
  });
  it('disabled account keeping a role', () => {
    const off = cloudUser({ enabled: false });
    expect(run(input({ identities: [off], privileges: [role(off)] }), 'ENTRA_PRIV_DISABLED').hits).toHaveLength(1);
  });
  it('inactive privileged uses the threshold, and a missing date proves nothing', () => {
    const old = cloudUser({ lastActivityAt: daysAgo(120) });
    const recent = cloudUser({ lastActivityAt: daysAgo(10) });
    const noDate = cloudUser({ lastActivityAt: null });
    const { hits, control } = run(input({ identities: [old, recent, noDate], privileges: [role(old), role(recent), role(noDate)] }), 'ENTRA_PRIV_INACTIVE');
    expect(hits.map((h) => h.identityId)).toEqual([old.id]);
    expect(control?.undeterminedSubjects).toEqual([noDate.id]);
  });
  it('honours the configured threshold', () => {
    const user = cloudUser({ lastActivityAt: daysAgo(45) });
    expect(run(input({ identities: [user] }), 'ENTRA_INACTIVE').hits).toEqual([]);
    expect(run(input({ identities: [user], thresholds: { inactivityDays: 30, staleAfterHours: 72 } }), 'ENTRA_INACTIVE').hits).toHaveLength(1);
  });
  it('permanent tier-0 roles only: eligible and tier 1 are not flagged', () => {
    const permanent = cloudUser();
    const eligible = cloudUser();
    const tierOne = cloudUser();
    const { hits } = run(input({ identities: [permanent, eligible, tierOne], privileges: [role(permanent), role(eligible, { assignment: 'ELIGIBLE' }), role(tierOne, { tier: 1, privilegeKey: USER_ADMIN })] }), 'ENTRA_PRIV_PERMANENT');
    expect(hits.map((h) => h.identityId)).toEqual([permanent.id]);
  });
  it('more than five global administrators', () => {
    const six = Array.from({ length: 6 }, () => cloudUser());
    expect(run(input({ identities: six, privileges: six.map((u) => role(u)) }), 'ENTRA_TOO_MANY_GLOBAL_ADMINS').hits).toHaveLength(1);
    const five = six.slice(0, 5);
    expect(run(input({ identities: five, privileges: five.map((u) => role(u)) }), 'ENTRA_TOO_MANY_GLOBAL_ADMINS').hits).toHaveLength(0);
    expect(GA).toBeTruthy();
  });
  it('a service principal is never treated as a person', () => {
    const app = cloudUser({ kind: 'SERVICE_PRINCIPAL', mfaStatus: 'NOT_VERIFIABLE', enabled: null, lastActivityAt: null });
    const out = evaluate(input({ identities: [app], privileges: [role(app)] }));
    expect(out.findings.filter((f) => f.identityId === app.id)).toEqual([]);
  });
});

describe('Active Directory rules', () => {
  const ad = (over = {}) => input({ connections: [adConnection()], ...over });
  it('MFA is always not verifiable, whatever the attributes', () => {
    const user = adUser();
    const { control, hits } = run(ad({ identities: [user] }), 'AD_MFA_NOT_VERIFIABLE', 'conn-ad');
    expect(control?.status).toBe('NOT_VERIFIABLE');
    expect(hits).toEqual([]);
  });
  it('nested tier-0 membership, with its path', () => {
    const user = adUser();
    const { hits } = run(ad({ identities: [user], privileges: [adGroup(user, { assignment: 'NESTED', via: ['Helpdesk'] })] }), 'AD_PRIV_NESTED', 'conn-ad');
    expect(hits[0].evidence.groups).toEqual([{ group: 'Domain Admins', via: ['Helpdesk'] }]);
  });
  it('computers, other objects and unreadable members of sensitive groups are reported, never dropped (FUN-01)', () => {
    const gaps = [{ key: 'DOMAIN_ADMINS', name: 'Domain Admins', tier: 0, computers: 1, others: 0, unresolved: 2 }, { key: 'BACKUP_OPERATORS', name: 'Backup Operators', tier: 1, computers: 1, others: 0, unresolved: 0 }];
    const { hits, control } = run(input({ connections: [adConnection({ posture: { memberGaps: gaps } })] }), 'AD_PRIV_NON_USER_MEMBERS', 'conn-ad');
    expect(control?.status).toBe('RISK');
    expect(hits.map((h) => [h.subjectId, h.severity, h.evidence])).toEqual([
      ['members-DOMAIN_ADMINS', 'HIGH', { group: 'Domain Admins', computers: 1, otherObjects: 0, unreadable: 2 }],
      ['members-BACKUP_OPERATORS', 'MEDIUM', { group: 'Backup Operators', computers: 1, otherObjects: 0, unreadable: 0 }],
    ]);
    expect(recommendationByKey(ruleById('AD_PRIV_NON_USER_MEMBERS')?.recommendation ?? '')).toBeDefined();
    expect(statusOf(input({ connections: [adConnection({ posture: { memberGaps: [] } })] }), 'AD_PRIV_NON_USER_MEMBERS', 'conn-ad')).toBe('PASS');
  });
  it('disabled account in a sensitive group', () => {
    const off = adUser({ enabled: false });
    expect(run(ad({ identities: [off], privileges: [adGroup(off)] }), 'AD_PRIV_DISABLED', 'conn-ad').hits).toHaveLength(1);
  });
  it('widens the inactivity threshold by the replication margin of lastLogonTimestamp', () => {
    const borderline = adUser({ lastActivityAt: daysAgo(100) });
    const clearly = adUser({ lastActivityAt: daysAgo(110) });
    const neverRecent = adUser({ lastActivityAt: null, createdAtSource: daysAgo(20) });
    const neverOld = adUser({ lastActivityAt: null, createdAtSource: daysAgo(400) });
    const { hits, control } = run(ad({ identities: [borderline, clearly, neverRecent, neverOld] }), 'AD_INACTIVE', 'conn-ad');
    expect(hits.map((h) => h.identityId)).toEqual([clearly.id]);
    expect(hits[0].evidence.precision).toBe('APPROXIMATE');
    // v2 (FUN-05): only a recent account without a logon is undetermined; an old one is decided by AD_NEVER_LOGGED_ON.
    expect(control?.undeterminedSubjects).toEqual([neverRecent.id]);
  });
  it('an account created long ago and never logged on is reported, a recent one is not (FUN-05)', () => {
    const neverOld = adUser({ lastActivityAt: null, createdAtSource: daysAgo(400) });
    const neverOldAdmin = adUser({ lastActivityAt: null, createdAtSource: daysAgo(400) });
    const neverRecent = adUser({ lastActivityAt: null, createdAtSource: daysAgo(100) }); // 100 < 90 + 14 margin? no: 100 < 104
    const gmsa = adUser({ lastActivityAt: null, createdAtSource: daysAgo(400), kind: 'SERVICE_ACCOUNT', serviceAccount: 'CONFIRMED' });
    const noDate = adUser({ lastActivityAt: null, createdAtSource: null });
    const { hits, control } = run(ad({ identities: [neverOld, neverOldAdmin, neverRecent, gmsa, noDate], privileges: [adGroup(neverOldAdmin)] }), 'AD_NEVER_LOGGED_ON', 'conn-ad');
    expect(hits.map((h) => [h.identityId, h.severity])).toEqual([[neverOld.id, 'MEDIUM'], [neverOldAdmin.id, 'HIGH']]);
    expect(control?.undeterminedSubjects).toEqual([noDate.id]);
  });
  it('a privileged password older than a year is reported, with tier-based severity (FUN-05)', () => {
    const old = adUser({ signals: { passwordLastSetAt: daysAgo(3300).toISOString() } });
    const recent = adUser({ signals: { passwordLastSetAt: daysAgo(30).toISOString() } });
    const unknown = adUser({ signals: {} });
    const plain = adUser({ signals: { passwordLastSetAt: daysAgo(3300).toISOString() } });
    const { hits, control } = run(ad({ identities: [old, recent, unknown, plain], privileges: [adGroup(old), adGroup(recent), adGroup(unknown)] }), 'AD_PRIV_OLD_PASSWORD', 'conn-ad');
    expect(hits.map((h) => [h.identityId, h.severity, h.evidence.passwordAgeDays])).toEqual([[old.id, 'HIGH', 3300]]);
    expect(control?.undeterminedSubjects).toEqual([unknown.id]);
  });
  it('krbtgt: found by its RID, reported past 180 days, critical past three years, undetermined when absent (FUN-06)', () => {
    const krbtgt = (days: number | null) => adUser({ sid: 'S-1-5-21-1-2-3-502', accountName: 'krbtgt', enabled: false, signals: days === null ? {} : { passwordLastSetAt: daysAgo(days).toISOString() } });
    expect(run(ad({ identities: [krbtgt(3650)] }), 'AD_KRBTGT_PASSWORD_OLD', 'conn-ad').hits[0].severity).toBe('CRITICAL');
    expect(run(ad({ identities: [krbtgt(200)] }), 'AD_KRBTGT_PASSWORD_OLD', 'conn-ad').hits[0].severity).toBe('HIGH');
    expect(run(ad({ identities: [krbtgt(30)] }), 'AD_KRBTGT_PASSWORD_OLD', 'conn-ad').control?.status).toBe('PASS');
    expect(run(ad({ identities: [krbtgt(null)] }), 'AD_KRBTGT_PASSWORD_OLD', 'conn-ad').control?.status).toBe('INSUFFICIENT_DATA');
    expect(run(ad({ identities: [adUser()] }), 'AD_KRBTGT_PASSWORD_OLD', 'conn-ad').control?.status).toBe('INSUFFICIENT_DATA');
  });
  it('constrained delegation is reported, higher on a privileged account (FUN-05)', () => {
    const delegated = adUser({ signals: { constrainedDelegation: true } });
    const admin = adUser({ signals: { constrainedDelegation: true } });
    const off = adUser({ enabled: false, signals: { constrainedDelegation: true } });
    const { hits } = run(ad({ identities: [delegated, admin, off], privileges: [adGroup(admin)] }), 'AD_CONSTRAINED_DELEGATION', 'conn-ad');
    expect(hits.map((h) => [h.identityId, h.severity])).toEqual([[delegated.id, 'MEDIUM'], [admin.id, 'HIGH']]);
  });
  it('adminCount left on an account that is no longer privileged is reported; on a current admin or on krbtgt it is not (FUN-05)', () => {
    const orphan = adUser({ signals: { adminCount: true } });
    const admin = adUser({ signals: { adminCount: true } });
    const krbtgt = adUser({ sid: 'S-1-5-21-1-2-3-502', signals: { adminCount: true } });
    const { hits } = run(ad({ identities: [orphan, admin, krbtgt], privileges: [adGroup(admin)] }), 'AD_ADMINCOUNT_ORPHAN', 'conn-ad');
    expect(hits.map((h) => h.identityId)).toEqual([orphan.id]);
  });
  it('reversible encryption and DES-only accounts are reported; an older agent gives unknown, not pass (FUN-06)', () => {
    const rev = adUser({ signals: { reversibleEncryption: true, desOnly: false } });
    const des = adUser({ signals: { reversibleEncryption: false, desOnly: true } });
    const old = adUser({ signals: {} });
    expect(run(ad({ identities: [rev, des] }), 'AD_REVERSIBLE_ENCRYPTION', 'conn-ad').hits.map((h) => h.identityId)).toEqual([rev.id]);
    expect(run(ad({ identities: [rev, des] }), 'AD_DES_ONLY', 'conn-ad').hits.map((h) => h.identityId)).toEqual([des.id]);
    expect(run(ad({ identities: [old] }), 'AD_DES_ONLY', 'conn-ad').control?.status).toBe('INSUFFICIENT_DATA');
    const domainWide = run(ad({ identities: [], connections: [adConnection({ posture: { domain: { dnsName: 'corp.example', policy: { minPwdLength: 14, pwdHistoryLength: 24, maxPwdAgeDays: 0, lockoutThreshold: 10, complexity: true, reversibleEncryption: true, machineAccountQuota: 0 } } } })] }), 'AD_REVERSIBLE_ENCRYPTION', 'conn-ad');
    expect(domainWide.hits[0].severity).toBe('CRITICAL');
  });
  it('a tier-0 account neither in Protected Users nor marked not-delegated is reported (FUN-06)', () => {
    const exposed = adUser({ signals: { notDelegated: false, protectedUsers: false } });
    const pu = adUser({ signals: { notDelegated: false, protectedUsers: true } });
    const flagged = adUser({ signals: { notDelegated: true, protectedUsers: false } });
    const unknown = adUser({ signals: {} });
    const tier1 = adUser({ signals: { notDelegated: false, protectedUsers: false } });
    const { hits, control } = run(ad({ identities: [exposed, pu, flagged, unknown, tier1], privileges: [adGroup(exposed), adGroup(pu), adGroup(flagged), adGroup(unknown), adGroup(tier1, { tier: 1, name: 'Backup Operators', privilegeKey: 'BACKUP_OPERATORS' })] }), 'AD_PRIV_DELEGATABLE', 'conn-ad');
    expect(hits.map((h) => h.identityId)).toEqual([exposed.id]);
    expect(control?.undeterminedSubjects).toEqual([unknown.id]);
  });
  it('the domain password policy and the machine account quota are judged when read, unknown otherwise (FUN-06)', () => {
    const withPolicy = (policy: Record<string, unknown>) => ad({ identities: [], connections: [adConnection({ posture: { domain: { dnsName: 'corp.example', policy: { minPwdLength: 14, pwdHistoryLength: 24, maxPwdAgeDays: 0, lockoutThreshold: 10, complexity: true, reversibleEncryption: false, machineAccountQuota: 0, ...policy } } } })] });
    expect(run(withPolicy({}), 'AD_PASSWORD_POLICY_WEAK', 'conn-ad').control?.status).toBe('PASS');
    const weak = run(withPolicy({ minPwdLength: 7, lockoutThreshold: 0 }), 'AD_PASSWORD_POLICY_WEAK', 'conn-ad').hits[0];
    expect([weak.severity, weak.evidence.weaknesses]).toEqual(['HIGH', ['MIN_LENGTH_BELOW_12', 'NO_LOCKOUT']]);
    expect(run(withPolicy({ complexity: false, minPwdLength: 12 }), 'AD_PASSWORD_POLICY_WEAK', 'conn-ad').hits[0].evidence.weaknesses).toEqual(['NO_COMPLEXITY']);
    expect(run(ad({ identities: [] }), 'AD_PASSWORD_POLICY_WEAK', 'conn-ad').control?.status).toBe('INSUFFICIENT_DATA');
    expect(run(withPolicy({ machineAccountQuota: 10 }), 'AD_MACHINE_ACCOUNT_QUOTA', 'conn-ad').hits[0].evidence.machineAccountQuota).toBe(10);
    expect(run(withPolicy({}), 'AD_MACHINE_ACCOUNT_QUOTA', 'conn-ad').control?.status).toBe('PASS');
    expect(run(ad({ identities: [] }), 'AD_MACHINE_ACCOUNT_QUOTA', 'conn-ad').control?.status).toBe('INSUFFICIENT_DATA');
  });
  it('a member new since the baseline is flagged, one present at the baseline is not', () => {
    const fresh = adUser();
    const founding = adUser();
    const { hits } = run(ad({ identities: [fresh, founding], privileges: [adGroup(fresh, { firstSeenAt: daysAgo(3) }), adGroup(founding, { firstSeenAt: daysAgo(40) })] }), 'AD_PRIV_NEW_MEMBER', 'conn-ad');
    expect(hits.map((h) => h.identityId)).toEqual([fresh.id]);
  });
  it('no baseline yet: nothing is called new', () => {
    const user = adUser();
    expect(run(input({ connections: [adConnection({ baselineAt: null })], identities: [user], privileges: [adGroup(user, { firstSeenAt: daysAgo(1) })] }), 'AD_PRIV_NEW_MEMBER', 'conn-ad').hits).toEqual([]);
  });
  it('account flags', () => {
    const notRequired = adUser({ signals: { passwordNotRequired: true } });
    const delegation = adUser({ signals: { unconstrainedDelegation: true } });
    const preauth = adUser({ signals: { preAuthNotRequired: true } });
    const off = adUser({ enabled: false, signals: { passwordNotRequired: true } });
    const i = ad({ identities: [notRequired, delegation, preauth, off] });
    expect(run(i, 'AD_PASSWORD_NOT_REQUIRED', 'conn-ad').hits.map((h) => h.identityId)).toEqual([notRequired.id]);
    expect(run(i, 'AD_UNCONSTRAINED_DELEGATION', 'conn-ad').hits.map((h) => h.identityId)).toEqual([delegation.id]);
    expect(run(i, 'AD_PREAUTH_DISABLED', 'conn-ad').hits.map((h) => h.identityId)).toEqual([preauth.id]);
  });
  it('privileged password that never expires', () => {
    const admin = adUser({ signals: { passwordNeverExpires: true, passwordLastSetAt: '2020-01-01T00:00:00.000Z' } });
    const plain = adUser({ signals: { passwordNeverExpires: true } });
    const { hits } = run(ad({ identities: [admin, plain], privileges: [adGroup(admin)] }), 'AD_PRIV_PASSWORD_NEVER_EXPIRES', 'conn-ad');
    expect(hits.map((h) => h.identityId)).toEqual([admin.id]);
  });
  it('service accounts: suspected is flagged and says so, confirmed is not; privileged raises severity', () => {
    const suspected = adUser({ serviceAccount: 'SUSPECTED', signals: { hasSpn: true } });
    const privileged = adUser({ serviceAccount: 'SUSPECTED', signals: { hasSpn: true } });
    const gmsa = adUser({ kind: 'SERVICE_ACCOUNT', serviceAccount: 'CONFIRMED' });
    const { hits } = run(ad({ identities: [suspected, privileged, gmsa], privileges: [adGroup(privileged)] }), 'AD_SERVICE_ACCOUNT_REVIEW', 'conn-ad');
    expect(hits.map((h) => h.identityId).sort()).toEqual([suspected.id, privileged.id].sort());
    expect(hits.find((h) => h.identityId === suspected.id)?.evidence.certainty).toBe('SUSPECTED');
    expect(hits.find((h) => h.identityId === suspected.id)?.severity).toBe('LOW');
    expect(hits.find((h) => h.identityId === privileged.id)?.severity).toBe('HIGH');
  });
  it('a managed service account is not called inactive', () => {
    const gmsa = adUser({ kind: 'SERVICE_ACCOUNT', serviceAccount: 'CONFIRMED', lastActivityAt: daysAgo(400) });
    expect(run(ad({ identities: [gmsa] }), 'AD_INACTIVE', 'conn-ad').hits).toEqual([]);
  });
});

describe('hybrid rules', () => {
  const both = (over = {}) => input({ connections: [entraConnection(), adConnection()], ...over });
  it('does not run without both environments', () => {
    expect(evaluate(input()).controls.some((c) => c.scopeKey === 'HYBRID')).toBe(false);
  });
  it('flags a local-disabled, cloud-enabled pair only when confirmed', () => {
    const cloud = cloudUser();
    const local = adUser({ enabled: false });
    const confirmed = { cloudIdentityId: cloud.id, localIdentityId: local.id, status: 'CONFIRMED' as const, method: 'SOURCE_ANCHOR', confidence: 95, evidence: {}, adminDecision: null };
    expect(run(both({ identities: [cloud, local], correlations: [confirmed] }), 'HYBRID_STATE_MISMATCH', 'HYBRID').hits).toHaveLength(1);
    expect(run(both({ identities: [cloud, local], correlations: [{ ...confirmed, status: 'PROBABLE' }] }), 'HYBRID_STATE_MISMATCH', 'HYBRID').hits).toHaveLength(0);
  });
  it('tier-0 role on a synced account', () => {
    const synced = cloudUser({ syncedFromOnPrem: true });
    const cloudOnly = cloudUser();
    const { hits } = run(both({ identities: [synced, cloudOnly], privileges: [role(synced), role(cloudOnly)] }), 'HYBRID_PRIV_SYNCED', 'HYBRID');
    expect(hits.map((h) => h.identityId)).toEqual([synced.id]);
    expect(hits[0].subjectScope).toBe('HYBRID');
  });
  it('the same risk in both sources of a confirmed identity is kept twice and counted once', () => {
    const cloud = cloudUser({ lastActivityAt: daysAgo(200) });
    const local = adUser({ lastActivityAt: daysAgo(200) });
    const correlation = { cloudIdentityId: cloud.id, localIdentityId: local.id, status: 'CONFIRMED' as const, method: 'SID', confidence: 95, evidence: {}, adminDecision: null };
    const { findings } = evaluate(both({ identities: [cloud, local], correlations: [correlation] }));
    const cloudFinding = findings.find((f) => f.ruleId === 'ENTRA_INACTIVE');
    const localFinding = findings.find((f) => f.ruleId === 'AD_INACTIVE');
    expect(localFinding?.duplicateOfFingerprint).toBe(cloudFinding?.fingerprint);
    expect(cloudFinding?.duplicateOfFingerprint).toBeNull();
    expect(cloudFinding?.subjectScope).toBe('HYBRID');
  });
  it('an unconfirmed pair keeps two separate findings', () => {
    const cloud = cloudUser({ lastActivityAt: daysAgo(200) });
    const local = adUser({ lastActivityAt: daysAgo(200) });
    const { findings } = evaluate(both({ identities: [cloud, local], correlations: [{ cloudIdentityId: cloud.id, localIdentityId: local.id, status: 'PROBABLE', method: 'SAME_UPN_SYNCED', confidence: 70, evidence: {}, adminDecision: null }] }));
    expect(findings.find((f) => f.ruleId === 'AD_INACTIVE')?.duplicateOfFingerprint).toBeNull();
  });
});

describe('truth of the results', () => {
  it('a failed collection never gives PASS', () => {
    const i = input({ connections: [entraConnection({ coverage: coverage(ALL_ENTRA, 'ERROR') })], identities: [cloudUser()] });
    const statuses = evaluate(i).controls.filter((c) => !ruleById(c.ruleId)?.aboutCollection).map((c) => c.status);
    expect(statuses.length).toBeGreaterThan(0);
    expect(statuses).not.toContain('PASS');
    expect(new Set(statuses)).toEqual(new Set(['COLLECTION_ERROR']));
  });
  it('a refused permission or missing licence reads as not verifiable, not as compliant', () => {
    const denied = input({ connections: [entraConnection({ coverage: { ...coverage(ALL_ENTRA), mfaRegistration: { status: 'DENIED' as const, collectedAt: NOW.toISOString() } } })], identities: [cloudUser()] });
    expect(statusOf(denied, 'ENTRA_MFA_NOT_REGISTERED')).toBe('NOT_VERIFIABLE');
    const license = input({ connections: [entraConnection({ coverage: { ...coverage(ALL_ENTRA), caPolicies: { status: 'LICENSE_REQUIRED' as const, collectedAt: NOW.toISOString() } } })] });
    expect(statusOf(license, 'ENTRA_CA_NO_MFA_POLICY')).toBe('NOT_VERIFIABLE');
  });
  it('unknown MFA is not compliant MFA', () => {
    expect(statusOf(input({ identities: [cloudUser({ mfaStatus: 'UNKNOWN' })] }), 'ENTRA_MFA_NOT_REGISTERED')).toBe('INSUFFICIENT_DATA');
  });
  it('registered MFA does not satisfy the policy control, and a policy does not satisfy the registration control', () => {
    const noPolicy = input({ connections: [entraConnection({ posture: { securityDefaultsEnabled: false, policies: [] } })], identities: [cloudUser()] });
    expect(statusOf(noPolicy, 'ENTRA_CA_NO_MFA_POLICY')).toBe('RISK');
    const policyButUnregistered = input({ connections: [entraConnection({ posture: { securityDefaultsEnabled: false, policies: [policy()] } })], identities: [cloudUser({ mfaStatus: 'NOT_REGISTERED' })] });
    expect(statusOf(policyButUnregistered, 'ENTRA_CA_NO_MFA_POLICY')).toBe('PASS');
    expect(statusOf(policyButUnregistered, 'ENTRA_MFA_NOT_REGISTERED')).toBe('RISK');
  });
  it('no AD data does not prove that there are no privileged accounts', () => {
    const noData = input({ connections: [adConnection({ coverage: {}, lastSuccessAt: null })] });
    expect(statusOf(noData, 'AD_PRIV_DISABLED', 'conn-ad')).toBe('NOT_RUN');
    const failed = input({ connections: [adConnection({ coverage: coverage(ALL_AD, 'ERROR') })] });
    expect(statusOf(failed, 'AD_PRIV_DISABLED', 'conn-ad')).toBe('COLLECTION_ERROR');
    const noGroups = input({ connections: [adConnection({ coverage: { ...coverage(['adUsers']), adGroups: { status: 'ERROR' as const, collectedAt: NOW.toISOString() } } })] });
    expect(statusOf(noGroups, 'AD_PRIV_NESTED', 'conn-ad')).toBe('COLLECTION_ERROR');
  });
  it('old data is reported as stale and cannot conclude', () => {
    const old = input({ connections: [entraConnection({ coverage: coverage(ALL_ENTRA, 'COMPLETE', daysAgo(10)), lastSuccessAt: daysAgo(10) })], identities: [cloudUser()] });
    const out = run(old, 'ENTRA_MFA_NOT_REGISTERED');
    expect(out.control?.status).toBe('STALE');
    expect(out.control?.conclusive).toBe(false);
    expect(run(old, 'SYS_SOURCE_STALE').hits).toHaveLength(1);
  });
  it('a partial inventory reports what it saw, but cannot conclude that the rest is fine', () => {
    const partial = entraConnection({ coverage: { ...coverage(ALL_ENTRA), users: { status: 'PARTIAL' as const, collectedAt: NOW.toISOString() } } });
    expect(statusOf(input({ connections: [partial], identities: [cloudUser()] }), 'ENTRA_MFA_NOT_REGISTERED')).toBe('INSUFFICIENT_DATA');
    const risky = run(input({ connections: [partial], identities: [cloudUser({ mfaStatus: 'NOT_REGISTERED' })] }), 'ENTRA_MFA_NOT_REGISTERED');
    expect(risky.hits).toHaveLength(1);
    expect(risky.control?.conclusive).toBe(false);
  });
  it('a dataset never collected leaves the control not run', () => {
    expect(statusOf(input({ connections: [entraConnection({ coverage: {} })] }), 'ENTRA_MFA_NOT_REGISTERED')).toBe('NOT_RUN');
  });
  it('a revoked connection is no longer evaluated', () => {
    expect(evaluate(input({ connections: [entraConnection({ status: 'REVOKED' })], identities: [cloudUser({ mfaStatus: 'NOT_REGISTERED' })] })).findings).toEqual([]);
  });
  it('an account absent from the source no longer counts', () => {
    expect(run(input({ identities: [cloudUser({ mfaStatus: 'NOT_REGISTERED', missingSince: daysAgo(1) })] }), 'ENTRA_MFA_NOT_REGISTERED').hits).toEqual([]);
  });
  it('reports unavailable datasets as a finding of their own', () => {
    const i = input({ connections: [entraConnection({ coverage: { ...coverage(ALL_ENTRA), roleSchedules: { status: 'LICENSE_REQUIRED' as const, errorCode: 'LICENSE_REQUIRED', collectedAt: NOW.toISOString() } } })] });
    expect(run(i, 'SYS_DATASET_UNAVAILABLE').hits[0].evidence.datasets).toEqual([{ dataset: 'roleSchedules', status: 'LICENSE_REQUIRED', errorCode: 'LICENSE_REQUIRED' }]);
  });
});

describe('rules that had no direct test (P2-10)', () => {
  const hybrid = (over: Partial<AnalysisInput> & { uncorrelatedCloud?: string[] } = {}) => input({ connections: [entraConnection(), adConnection()], ...over });
  it('ENTRA_MFA_COVERAGE_UNDETERMINED never raises a risk: unknown accounts are undetermined, never compliant', () => {
    const unknown = cloudUser({ mfaStatus: 'UNKNOWN' });
    const known = cloudUser();
    const { hits, control } = run(input({ identities: [unknown, known] }), 'ENTRA_MFA_COVERAGE_UNDETERMINED');
    expect(hits).toEqual([]);
    expect(control?.status).toBe('INSUFFICIENT_DATA');
    expect(control?.undeterminedSubjects).toEqual([unknown.id]);
    expect(statusOf(input({ identities: [known] }), 'ENTRA_MFA_COVERAGE_UNDETERMINED')).toBe('PASS');
  });
  it('HYBRID_UNCORRELATED reports the uncorrelated synced accounts it is given, as hybrid findings', () => {
    const lost = cloudUser({ syncedFromOnPrem: true, onPremDomain: 'corp.example' });
    const { hits } = run(hybrid({ identities: [lost], uncorrelatedCloud: [lost.id] }), 'HYBRID_UNCORRELATED', 'HYBRID');
    expect(hits.map((h) => [h.identityId, h.connectionId, h.subjectScope])).toEqual([[lost.id, null, 'HYBRID']]);
    expect(run(hybrid({ identities: [lost], uncorrelatedCloud: [] }), 'HYBRID_UNCORRELATED', 'HYBRID').hits).toEqual([]);
  });
  it('HYBRID_UNCORRELATED and the other hybrid rules do not run without both sources', () => {
    expect(run(input({ uncorrelatedCloud: ['x'] }), 'HYBRID_UNCORRELATED', 'HYBRID').control).toBeUndefined();
  });
  it('HYBRID_AMBIGUOUS gives one finding per cloud account, however many candidates, and ignores the other statuses', () => {
    const cloud = cloudUser();
    const a = adUser();
    const b = adUser();
    const pair = (local: string, status: 'AMBIGUOUS' | 'CONFIRMED') => ({ cloudIdentityId: cloud.id, localIdentityId: local, status, method: 'SAME_UPN_SEVERAL_ACCOUNTS', confidence: 30, evidence: {}, adminDecision: null });
    const { hits } = run(hybrid({ identities: [cloud, a, b], correlations: [pair(a.id, 'AMBIGUOUS'), pair(b.id, 'AMBIGUOUS')] }), 'HYBRID_AMBIGUOUS', 'HYBRID');
    expect(hits).toHaveLength(1);
    expect(hits[0].evidence).toMatchObject({ candidates: 2, reason: 'SAME_UPN_SEVERAL_ACCOUNTS' });
    expect(run(hybrid({ identities: [cloud, a], correlations: [pair(a.id, 'CONFIRMED')] }), 'HYBRID_AMBIGUOUS', 'HYBRID').hits).toEqual([]);
  });
});

describe('AD_PRIV_INACTIVE (P2-10)', () => {
  const ad = (over = {}) => input({ connections: [adConnection()], ...over });
  it('reports a privileged account past the widened threshold (90 + 14 days), not one exactly at it, nor a disabled one', () => {
    const atThreshold = adUser({ lastActivityAt: daysAgo(104) });
    const past = adUser({ lastActivityAt: daysAgo(105) });
    const disabled = adUser({ enabled: false, lastActivityAt: daysAgo(400) });
    const plain = adUser({ lastActivityAt: daysAgo(400) });
    const { hits } = run(ad({ identities: [atThreshold, past, disabled, plain], privileges: [adGroup(atThreshold), adGroup(past), adGroup(disabled)] }), 'AD_PRIV_INACTIVE', 'conn-ad');
    expect(hits.map((h) => h.identityId)).toEqual([past.id]);
    expect(hits[0].evidence).toMatchObject({ thresholdDays: 104, precision: 'APPROXIMATE' });
  });
  it('a privileged account without a date is undetermined while recent, and left to AD_NEVER_LOGGED_ON once old', () => {
    const recent = adUser({ lastActivityAt: null, createdAtSource: daysAgo(10) });
    const old = adUser({ lastActivityAt: null, createdAtSource: daysAgo(400) });
    const { hits, control } = run(ad({ identities: [recent, old], privileges: [adGroup(recent), adGroup(old)] }), 'AD_PRIV_INACTIVE', 'conn-ad');
    expect(hits).toEqual([]);
    expect(control?.undeterminedSubjects).toEqual([recent.id]);
  });
});

describe('finding a control by its name', () => {
  it('matches part of a name, accents and case aside', () => {
    const inactive = RULES.filter((r) => /inactifs/i.test(r.name)).map((r) => r.id);
    expect(inactive.length).toBeGreaterThan(0);
    expect(ruleIdsNamed('INACTIFS')).toEqual(inactive);
    const accented = RULES.find((r) => /[éèà]/.test(r.name)) as (typeof RULES)[number];
    expect(ruleIdsNamed(accented.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase())).toContain(accented.id);
  });
  it('matches nothing for a subject-like or too short text', () => {
    expect(ruleIdsNamed('bruno.bypass@contoso.example')).toEqual([]);
    expect(ruleIdsNamed(' a ')).toEqual([]);
    expect(ruleIdsNamed('')).toEqual([]);
  });
});
