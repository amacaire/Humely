/* Audit verification probes — exercises the real Sentinel engine code with crafted inputs. Read-only, no DB, no network. */
import { evaluate } from '../../../api/src/sentinel/engine/evaluate';
import { reconcile } from '../../../api/src/sentinel/engine/lifecycle';
import { resolveAdPrivileges, type AdUserPayload, type AdGroupPayload } from '../../../api/src/sentinel/engine/ad-protocol';
import { writePermissions, SENSITIVE_ROLES } from '../../../api/src/sentinel/engine/entra-normalize';
import { summarisePolicy, tenantPolicyPosture } from '../../../api/src/sentinel/engine/ca-analysis';
import type { AnalysisInput, ConnectionState, Identity, Privilege } from '../../../api/src/sentinel/engine/types';

const out: Record<string, unknown> = {};
const NOW = new Date('2026-12-16T12:00:00Z');
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000);
const fresh = NOW.toISOString();

// P1 — write-permission deny-list
const perms = ['User.Read.All', 'User.ReadWrite.All', 'User.EnableDisableAccount.All', 'User.RevokeSessions.All', 'User.Invite.All', 'User.DeleteRestore.All', 'User.ManageIdentities.All', 'Group.Create', 'Sites.FullControl.All', 'Application.ReadWrite.OwnedBy', 'Directory.ReadWrite.All'];
out.P1_writePermissions_detected = writePermissions(perms);
out.P1_writePermissions_missed = perms.filter((p) => !p.includes('.Read.All') || p.includes('Write')).filter((p) => !writePermissions(perms).includes(p) && p !== 'User.Read.All');

// P2 — role tiering
out.P2_applicationAdminTier = SENSITIVE_ROLES['9b895d92-2cd3-44c7-9d02-a6ac2d5ea5c3'];
out.P2_cloudAppAdminTier = SENSITIVE_ROLES['158c047a-c907-4556-b7ef-446551a6b5f7'];
out.P2_directorySyncAccountsTracked = Boolean(SENSITIVE_ROLES['d29b2b05-8046-44ba-8758-1e26182fcf32']);

// P3 — AD engine on crafted identities
const adConn: ConnectionState = { id: 'c-ad', kind: 'AD', label: 'corp', status: 'ACTIVE', coverage: { adUsers: { status: 'COMPLETE', collectedAt: fresh }, adGroups: { status: 'COMPLETE', collectedAt: fresh } }, posture: {}, domainName: 'corp.example', lastSuccessAt: NOW, baselineAt: daysAgo(100) };
let n = 0;
const ad = (over: Partial<Identity>): Identity => ({ id: `ad-${++n}`, connectionId: 'c-ad', source: 'AD', sourceObjectId: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, kind: 'USER', displayName: `u${n}`, principalName: null, accountName: `u${n}`, enabled: true, sid: null, immutableId: null, syncedFromOnPrem: null, onPremDomain: 'corp.example', createdAtSource: daysAgo(400), lastActivityAt: daysAgo(1), lastActivitySource: 'AD_LAST_LOGON_TIMESTAMP', activityObservedAt: NOW, mfaStatus: 'NOT_VERIFIABLE', mfaCapable: null, mfaMethods: null, signals: {}, serviceAccount: 'NONE', missingSince: null, ...over });
const neverLoggedOn = ad({ displayName: 'never-logged-on, created 5y ago', createdAtSource: daysAgo(1825), lastActivityAt: null });
const constrained = ad({ displayName: 'constrained delegation (protocol transition)', signals: { constrainedDelegation: true } });
const adminCountOrphan = ad({ displayName: 'adminCount=1, no privileged group', signals: { adminCount: true } });
const privOldPwd = ad({ displayName: 'Domain Admin, pwd 9y old, expires normally', signals: { passwordLastSetAt: daysAgo(3300).toISOString(), passwordNeverExpires: false } });
const privs: Privilege[] = [{ connectionId: 'c-ad', identityId: privOldPwd.id, privilegeType: 'AD_GROUP', privilegeKey: 'DOMAIN_ADMINS', name: 'Domain Admins', tier: 0, assignment: 'DIRECT', via: [], firstSeenAt: daysAgo(200) }];
const input: AnalysisInput = { now: NOW, thresholds: { inactivityDays: 90, staleAfterHours: 72 }, connections: [adConn], identities: [neverLoggedOn, constrained, adminCountOrphan, privOldPwd], privileges: privs, correlations: [] };
const res = evaluate(input);
const hitsFor = (id: string) => res.findings.filter((f) => f.identityId === id).map((f) => f.ruleId);
out.P3_neverLoggedOn_hits = hitsFor(neverLoggedOn.id);
out.P3_neverLoggedOn_inUndetermined = res.controls.find((c) => c.ruleId === 'AD_INACTIVE')?.undeterminedSubjects.includes(neverLoggedOn.id);
out.P3_constrainedDelegation_hits = hitsFor(constrained.id);
out.P3_adminCountOrphan_hits = hitsFor(adminCountOrphan.id);
out.P3_privOldPassword_hits = hitsFor(privOldPwd.id);
out.P3_posture_controls = res.controls.filter((c) => c.scopeKey === 'c-ad').map((c) => `${c.ruleId}=${c.status}`);

// P4 — primary group pointing at a NESTED (non-root) privileged group
const users: AdUserPayload[] = [{ objectGuid: '11111111-1111-4111-8111-111111111111', sid: 'S-1-5-21-1-2-3-1101', samAccountName: 'pg', userPrincipalName: null, displayName: null, enabled: true, objectClass: 'user', whenCreated: null, lastLogonTimestamp: null, pwdLastSet: null, primaryGroupRid: 1200, passwordNeverExpires: false, passwordNotRequired: false, unconstrainedDelegation: false, constrainedDelegation: false, preAuthNotRequired: false, hasSpn: false, adminCount: false }];
const groups: AdGroupPayload[] = [
  { objectGuid: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', sid: 'S-1-5-21-1-2-3-512', name: 'Domain Admins', sensitiveKey: 'DOMAIN_ADMINS', memberGuids: ['bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'], foreignMembers: 0 },
  { objectGuid: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', sid: 'S-1-5-21-1-2-3-1200', name: 'Tier0 Ops', sensitiveKey: null, memberGuids: [], foreignMembers: 0 },
];
out.P4_primaryGroupViaNested_privileges = resolveAdPrivileges(users, groups);

// P5 — CA policy conditions not modelled → policy deemed unconditional
const p = summarisePolicy({ id: 'x', displayName: 'MFA all (only for risky insiders / device-code flow)', state: 'enabled', conditions: { users: { includeUsers: ['All'] }, applications: { includeApplications: ['All'] }, ...({ insiderRiskLevels: 'elevated', authenticationFlows: { transferMethods: 'deviceCodeFlow' } } as object) }, grantControls: { operator: 'OR', builtInControls: ['mfa'] } });
out.P5_policy_conditional = p.conditional;
out.P5_tenantPosture = tenantPolicyPosture({ securityDefaultsEnabled: false, policies: [p] });

// P6 — hybrid finding left OPEN forever once one side is disconnected
const entra: ConnectionState = { id: 'c-entra', kind: 'ENTRA', label: 't', status: 'ACTIVE', coverage: { users: { status: 'COMPLETE', collectedAt: fresh } }, posture: {}, domainName: null, lastSuccessAt: NOW, baselineAt: NOW };
const onlyEntra = evaluate({ ...input, connections: [entra, { ...adConn, status: 'REVOKED' }], identities: [], privileges: [] });
const r = reconcile([{ id: 'f1', fingerprint: 'HYBRID_STATE_MISMATCH:HYBRID:cloud-1', ruleId: 'HYBRID_STATE_MISMATCH', connectionId: null, identityId: 'cloud-1', state: 'OPEN', severity: 'HIGH', reopenCount: 0 }], onlyEntra.controls, onlyEntra.findings);
out.P6_hybridFinding_afterAdRevoked = { untouched: r.untouched.length, changed: r.changed.length };

console.log(JSON.stringify(out, null, 2));
