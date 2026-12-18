import { describe, expect, it } from 'vitest';
import type { Connection, Run } from './sentinel';
import type { Agent, EnrollmentKey } from './sentinel-agents';
import { accountsRead, checkResult, collectionDays, connectionsSummary, connectionView, datasetGaps, daysWithData, microsoftReturn, settingsErrors } from './sentinel-connections';

const NOW = Date.parse('2026-12-17T12:00:00Z');
const minutes = (m: number) => new Date(NOW - m * 60_000).toISOString();
const agent = (over: Partial<Agent> = {}): Agent => ({ id: crypto.randomUUID(), name: 'SRV-01', hostname: 'SRV-01', status: 'ACTIVE', enrolledAt: minutes(600), enrollmentExpiresAt: null, lastSeenAt: minutes(10), agentVersion: '1.2.0', health: { lastError: null }, revokedAt: null, ...over });
const base = { id: 'c', label: 'X', status: 'ACTIVE', tenantId: null, domainName: null, syncStatus: 'IDLE', lastRunAt: minutes(60), lastRunStatus: 'SUCCEEDED', lastErrorCode: null, lastSuccessAt: minutes(60), stale: false, coverage: {}, grantedPermissions: [], missingPermissions: [], syncStartedAt: null, baselineAt: null, autoSyncEnabled: true, createdAt: minutes(9000), agents: [], enrollmentKeys: [] } as const;
const entra = (over: Partial<Connection> = {}) => ({ ...base, kind: 'ENTRA', ...over }) as Connection;
const ad = (over: Partial<Connection> = {}) => ({ ...base, kind: 'AD', agents: [agent()], ...over }) as Connection;
const never = { lastRunAt: null, lastRunStatus: null, lastSuccessAt: null };
const view = (c: Connection) => connectionView(c, NOW, 6);
const keys = (c: Connection) => view(c).issues.map((i) => i.key);

describe('Microsoft 365: access and collection are two facts', () => {
  it('healthy: granted, up to date, nothing to do', () => {
    expect(view(entra())).toMatchObject({ label: 'À jour', tone: 'emerald', live: false, issues: [], access: { value: 'Accordée' } });
  });
  it('a granted access without a collection is not reported as working', () => {
    const v = view(entra(never));
    expect(v.access.tone).toBe('emerald');
    expect(v.label).toBe('Jamais collecté');
    expect(v.issues).toMatchObject([{ key: 'first', action: 'sync' }]);
  });
  it('a requested collection is not a running one', () => {
    expect(view(entra({ syncStatus: 'QUEUED' })).label).toBe('Collecte en attente');
    expect(view(entra({ syncStatus: 'RUNNING' })).label).toBe('Collecte en cours');
  });
  it('tells a withdrawn consent from a passing failure', () => {
    const withdrawn = view(entra({ lastRunStatus: 'FAILED', lastErrorCode: 'CONSENT_REQUIRED', missingPermissions: ['User.Read.All'] }));
    expect(withdrawn).toMatchObject({ label: 'Autorisation retirée', access: { tone: 'rose' } });
    expect(withdrawn.issues).toMatchObject([{ key: 'consent', action: 'check' }]);
    const outage = view(entra({ lastRunStatus: 'FAILED', lastErrorCode: 'GRAPH_UNAVAILABLE' }));
    expect(outage).toMatchObject({ label: 'Dernière collecte échouée', access: { value: 'Accordée' } });
    expect(outage.issues).toMatchObject([{ key: 'failed', action: 'sync' }]);
  });
  it('an unexpected permission is a refusal, not an outage', () => {
    expect(view(entra({ lastRunStatus: 'FAILED', lastErrorCode: 'WRITE_PERMISSION_PRESENT' }))).toMatchObject({ label: 'Collecte refusée', access: { tone: 'rose' } });
  });
  it('a verification that finds the consent again asks for a collection, and does not claim one', () => {
    const c = entra({ lastRunStatus: 'FAILED', lastErrorCode: 'CONSENT_REQUIRED' });
    const v = connectionView(c, NOW, 6, { reachable: true, missing: [], writePermissions: [], errorCode: null });
    expect(v).toMatchObject({ label: 'Dernière collecte échouée', access: { value: 'Accordée' }, issues: [{ key: 'failed', action: 'sync' }] });
    expect(connectionView(c, NOW, 6, { reachable: false, missing: [], writePermissions: [], errorCode: 'CONSENT_REQUIRED' }).label).toBe('Autorisation retirée');
    expect(connectionView(entra(), NOW, 6, { reachable: true, missing: [], writePermissions: ['X.ReadWrite.All'], errorCode: null }).access.tone).toBe('rose');
  });
  it('names the missing permissions', () => {
    const v = view(entra({ lastRunStatus: 'PARTIAL', missingPermissions: ['Policy.Read.All', 'AuditLog.Read.All'] }));
    expect(v.access).toMatchObject({ tone: 'amber', detail: '2 permissions manquantes sur 6' });
    expect(v.issues[0].detail).toContain('Policy.Read.All, AuditLog.Read.All');
  });
  it('old data is stale, and says when the daily collection is off', () => {
    const v = view(entra({ stale: true, autoSyncEnabled: false }));
    expect(v.label).toBe('Données obsolètes');
    expect(v.issues[0].next).toMatch(/désactivée/);
  });
  it('an analysis that failed after a collection is not silent', () => {
    expect(keys(entra({ lastRunStatus: 'PARTIAL', lastErrorCode: 'ANALYSIS_FAILED' }))).toEqual(['analysis']);
  });
});

describe('Active Directory: created, enrolled, in contact and collecting are four things', () => {
  const key = { id: 'k', label: 'k', maxUses: 2, usedCount: 0, expiresAt: minutes(-60), revokedAt: null, lastUsedAt: null, deploymentMode: 'GPO', settings: null, createdAt: minutes(5), state: 'ACTIVE' } as EnrollmentKey;
  it('goes through setup one step at a time', () => {
    expect(view(ad({ ...never, agents: [] }))).toMatchObject({ label: 'Agent à déployer', issues: [{ action: 'deploy' }], access: { value: 'Aucun agent' } });
    expect(view(ad({ ...never, agents: [], enrollmentKeys: [key] })).label).toBe('Installation en attente');
    const waiting = view(ad(never));
    expect(waiting).toMatchObject({ label: 'Jamais collecté', access: { tone: 'emerald', value: '1 sur 1 en contact' } });
    expect(waiting.issues.map((i) => i.key)).toEqual(['first']);
    expect(view(ad())).toMatchObject({ label: 'À jour', issues: [] });
  });
  it('an expired deployment key is not an installation in progress', () => {
    expect(view(ad({ ...never, agents: [], enrollmentKeys: [{ ...key, state: 'EXPIRED' }] })).label).toBe('Agent à déployer');
  });
  it('is never "up to date" when nobody answers any more', () => {
    expect(view(ad({ agents: [agent({ lastSeenAt: minutes(600) })] }))).toMatchObject({ label: 'Agent hors ligne', tone: 'amber' });
    expect(view(ad({ agents: [agent({ status: 'REVOKED', revokedAt: minutes(1) })] }))).toMatchObject({ label: 'Aucun agent', tone: 'rose', issues: [{ key: 'no-agent', action: 'deploy' }] });
  });
  it('old data behind a silent agent is one problem, said once', () => {
    const silent = view(ad({ stale: true, agents: [agent({ lastSeenAt: minutes(13_000) })] }));
    expect(silent.issues.map((i) => i.key)).toEqual(['offline']);
    expect(silent.issues[0].detail).toMatch(/trop anciennes/);
    expect(view(ad({ agents: [agent({ lastSeenAt: minutes(600) })] })).issues[0].detail).not.toMatch(/trop anciennes/);
    expect(view(ad({ stale: true })).issues.map((i) => i.key)).toEqual(['stale']);
  });
  it('a reading that fails before the collection opens is reported from the agent', () => {
    const alone = view(ad({ agents: [agent({ health: { lastError: 'AD_UNREACHABLE' } })] }));
    expect(alone).toMatchObject({ label: 'Agent en erreur', tone: 'rose' });
    const relayed = view(ad({ agents: [agent({ health: { lastError: 'AD_UNREACHABLE' } }), agent({ hostname: 'SRV-02' })] }));
    expect(relayed).toMatchObject({ label: 'À jour', issues: [{ key: 'agent-error', tone: 'amber' }], access: { value: '2 sur 2 en contact' } });
  });
  it('never offers to start a collection: Humely cannot command an agent', () => {
    for (const c of [ad({ lastRunStatus: 'FAILED', lastErrorCode: 'AD_UNREACHABLE' }), ad({ stale: true }), ad(never)]) expect(view(c).issues.some((i) => i.action === 'sync' || i.action === 'check')).toBe(false);
  });
});

describe('what was read', () => {
  it('counts gaps, and shows a number of accounts only when all were read', () => {
    const coverage = { users: { status: 'COMPLETE', count: 42 }, roles: { status: 'DENIED', count: 0 } } as Connection['coverage'];
    expect(datasetGaps({ coverage })).toEqual({ total: 2, gaps: [{ key: 'roles', status: 'DENIED' }] });
    expect(accountsRead({ kind: 'ENTRA', coverage })).toBe(42);
    expect(accountsRead({ kind: 'AD', coverage })).toBeNull();
    expect(accountsRead({ kind: 'ENTRA', coverage: { users: { status: 'PARTIAL', count: 10 } } })).toBeNull();
  });
});

describe('checkResult', () => {
  const ok = { reachable: true, missing: [], writePermissions: [], errorCode: null };
  it('never calls "all granted" an application Sentinel would refuse to use', () => {
    expect(checkResult(ok).tone).toBe('emerald');
    const extra = checkResult({ ...ok, writePermissions: ['User.ReadWrite.All'] });
    expect(extra.tone).toBe('rose');
    expect(extra.text).toContain('User.ReadWrite.All');
    expect(checkResult({ ...ok, missing: ['Policy.Read.All'] }).tone).toBe('amber');
    expect(checkResult({ ...ok, reachable: false, errorCode: 'CONSENT_REQUIRED' }).text).toMatch(/retirée/);
  });
});

describe('settings and return', () => {
  it('refuses what the API would refuse', () => {
    expect(settingsErrors({ inactivityDays: 90, staleAfterHours: 72, retentionDays: 365 })).toEqual({});
    expect(Object.keys(settingsErrors({ inactivityDays: 29, staleAfterHours: 72.5, retentionDays: Number.NaN }))).toEqual(['inactivityDays', 'staleAfterHours', 'retentionDays']);
  });
  it('reads the outcome, an error first, and never echoes arbitrary text', () => {
    expect(microsoftReturn('')).toBeNull();
    expect(microsoftReturn('?connected=1')).toEqual({ kind: 'connected' });
    expect(microsoftReturn('?connected=1&error=CONSENT_DENIED')).toEqual({ kind: 'error', code: 'CONSENT_DENIED' });
    expect(microsoftReturn('?error=%3Cb%3Eappelez%20le%2001')).toEqual({ kind: 'error', code: 'UNKNOWN_RETURN' });
  });
});

describe('collectionDays', () => {
  // Local calendar days, like the page: built from local dates so the test holds in any time zone.
  const noon = new Date(2026, 11, 17, 12).getTime();
  const at = (daysAgo: number, hour = 3) => new Date(2026, 11, 17 - daysAgo, hour).toISOString();
  const run = (daysAgo: number, status: Run['status'], hour = 3) => ({ status, startedAt: at(daysAgo, hour), finishedAt: status === 'RUNNING' ? null : at(daysAgo, hour), createdAt: at(daysAgo, hour) });
  it('keeps the best outcome of a day, and tells a silent day from one before the connection', () => {
    const days = collectionDays([run(0, 'RUNNING', 11), run(1, 'SUCCEEDED', 9), run(1, 'FAILED', 3), run(2, 'FAILED'), run(4, 'PARTIAL')], at(5), noon, 7);
    expect(days.map((d) => d.state)).toEqual(['before', 'none', 'partial', 'none', 'failed', 'received', 'live']);
    expect(days[5].runs).toBe(2);
    expect(daysWithData(days)).toEqual({ received: 2, total: 6 });
  });
  it('says nothing of the days a full page of runs does not reach', () => {
    const runs = Array.from({ length: 25 }, (_, i) => run(i < 20 ? 0 : 1, 'SUCCEEDED'));
    expect(collectionDays(runs, at(60), noon)).toHaveLength(2);
    expect(collectionDays(runs.slice(0, 24), at(60), noon)).toHaveLength(14);
  });
});

describe('connectionsSummary', () => {
  it('adds up only what was counted, and lists what waits for someone', () => {
    const summary = connectionsSummary([
      entra({ id: 'a', coverage: { users: { status: 'COMPLETE', count: 40 } }, lastSuccessAt: minutes(60) }),
      entra({ id: 'b', coverage: { users: { status: 'PARTIAL', count: 7 } }, lastRunStatus: 'FAILED', lastErrorCode: 'CONSENT_REQUIRED', lastSuccessAt: minutes(9000) }),
      ad({ id: 'c', ...never, agents: [] }),
      ad({ id: 'd', ...never }),
    ], NOW, 6);
    expect(summary.accounts).toBe(40);
    expect(summary.parts.map((p) => p.count)).toEqual([40, null, null, null]);
    expect(summary.oldest?.at).toBe(minutes(9000));
    expect(summary.attention.map((a) => a.id)).toEqual(['b', 'c']);
  });
});
