import { evaluate } from '../../../api/src/sentinel/engine/evaluate';
import { computeMetrics } from '../../../api/src/sentinel/engine/metrics';
import type { AnalysisInput, ConnectionState, Identity } from '../../../api/src/sentinel/engine/types';
const NOW = new Date('2026-12-16T12:00:00Z'); const ago = (d: number) => new Date(NOW.getTime() - d * 864e5);
const conn: ConnectionState = { id: 'c', kind: 'AD', label: 'corp', status: 'ACTIVE', coverage: { adUsers: { status: 'COMPLETE', collectedAt: NOW.toISOString() }, adGroups: { status: 'COMPLETE', collectedAt: NOW.toISOString() } }, posture: {}, domainName: 'corp.example', lastSuccessAt: NOW, baselineAt: ago(100) };
const id = (n: number, over: Partial<Identity>): Identity => ({ id: `i${n}`, connectionId: 'c', source: 'AD', sourceObjectId: `00000000-0000-4000-8000-00000000000${n}`, kind: 'USER', displayName: `u${n}`, principalName: null, accountName: `u${n}`, enabled: true, sid: null, immutableId: null, syncedFromOnPrem: null, onPremDomain: 'corp.example', createdAtSource: ago(900), lastActivityAt: ago(2), lastActivitySource: 'AD_LAST_LOGON_TIMESTAMP', activityObservedAt: NOW, mfaStatus: 'NOT_VERIFIABLE', mfaCapable: null, mfaMethods: null, signals: {}, serviceAccount: 'NONE', missingSince: null, ...over });
// krbtgt untouched for 10 years (disabled by design), a Domain Admin with a 9-year-old password; computers (e.g. a server in Domain Admins) are never collected.
const identities = [id(1, { accountName: 'krbtgt', enabled: false, signals: { passwordLastSetAt: ago(3650).toISOString() } }), id(2, { accountName: 'da-old', signals: { passwordLastSetAt: ago(3300).toISOString() } })];
const input: AnalysisInput = { now: NOW, thresholds: { inactivityDays: 90, staleAfterHours: 72 }, connections: [conn], identities, privileges: [{ connectionId: 'c', identityId: 'i2', privilegeType: 'AD_GROUP', privilegeKey: 'DOMAIN_ADMINS', name: 'Domain Admins', tier: 0, assignment: 'DIRECT', via: [], firstSeenAt: ago(300) }], correlations: [] };
const { controls, findings } = evaluate(input);
const m = computeMetrics(input, controls, findings.map((f) => ({ ...f, state: 'OPEN' })));
console.log(JSON.stringify({ findings: findings.length, posture: m.posture, controls: m.controls }, null, 1));
