// P2-9 end-to-end check: documented exceptions on findings, and the confidence shown with each finding. Run ONLY against the throw-away environment.
//   API_URL=http://127.0.0.1:3901/api/v1 node verify-exceptions.mjs
import { newAgentKeyPair, signRequestEd25519 } from '../../../agents/ad-agent/src/client.mjs';

const API = process.env.API_URL ?? 'http://127.0.0.1:3901/api/v1';
const PREFIX = `${new URL(API).pathname}/sentinel/agent`;
const results = [];
const check = (ok, label) => { results.push(ok); console.log(`${ok ? '✓' : '✗'} ${label}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const call = async (path, init = {}, token) => {
  const response = await fetch(`${API}${path}`, { ...init, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  return { status: response.status, body: await response.json().catch(() => null) };
};
const stamp = Date.now();
const owner = (await call('/auth/signup', { method: 'POST', body: JSON.stringify({ name: 'Owner', organizationName: `Exceptions ${stamp}`, email: `exceptions-${stamp}@example.com`, password: 'password123' }) })).body.accessToken;
const connection = (await call('/sentinel/connections/ad', { method: 'POST', body: JSON.stringify({ label: 'corp.example' }) }, owner)).body;
const issued = (await call(`/sentinel/connections/${connection.id}/agents`, { method: 'POST', body: JSON.stringify({ name: 'Agent' }) }, owner)).body;
const keys = newAgentKeyPair();
const { agentId } = (await call('/sentinel/agent/enroll', { method: 'POST', body: JSON.stringify({ enrollmentToken: issued.enrollmentToken, agentVersion: '1.1.0', publicKey: keys.publicKey }) })).body;
let lastTs = 0;
const agent = async (route, body) => {
  const raw = body === undefined ? '' : JSON.stringify(body);
  lastTs = Math.max(Date.now(), lastTs + 1);
  const ts = String(lastTs);
  const response = await fetch(`${new URL(API).origin}${PREFIX}${route}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-humely-agent-id': agentId, 'x-humely-timestamp': ts, 'x-humely-signature': signRequestEd25519(keys.privateKey, 'POST', `${PREFIX}${route}`, ts, raw) }, body: raw || undefined });
  return { status: response.status, body: await response.json().catch(() => null) };
};
const base = { sid: null, userPrincipalName: null, displayName: null, enabled: true, objectClass: 'user', whenCreated: '2020-01-01T00:00:00Z', lastLogonTimestamp: new Date().toISOString(), pwdLastSet: new Date().toISOString(), primaryGroupRid: 513, passwordNeverExpires: false, passwordNotRequired: false, unconstrainedDelegation: false, constrainedDelegation: false, preAuthNotRequired: false, hasSpn: false, adminCount: false, reversibleEncryption: false, desOnly: false, notDelegated: false, accountExpires: null };
const users = [
  { ...base, objectGuid: '11111111-1111-4111-8111-111111111111', samAccountName: 'breakglass', displayName: 'Compte de secours', preAuthNotRequired: true },
  { ...base, objectGuid: '22222222-2222-4222-8222-222222222222', samAccountName: 'svc-old', displayName: 'Ancien service', hasSpn: true },
];
// A domain always has Domain Admins: without any group, the group dataset reads as failed (by design) and the group-based controls do not run.
const groups = [{ objectGuid: '00000000-0000-4000-9000-000000000512', sid: 'S-1-5-21-5-5-5-512', name: 'Domain Admins', sensitiveKey: 'DOMAIN_ADMINS', memberGuids: [], foreignMembers: 0 }];
const runId = (await agent('/runs')).body.runId;
await agent(`/runs/${runId}/chunks`, { seq: 0, users, groups });
await agent(`/runs/${runId}/complete`, { domain: { dnsName: 'corp.example', sid: 'S-1-5-21-5-5-5' }, totals: { users: users.length, groups: groups.length, chunks: 1 }, complete: { users: true, groups: true } });
for (let i = 0; i < 60; i += 1) {
  const runs = (await call(`/sentinel/connections/${connection.id}/runs`, {}, owner)).body;
  if (runs?.[0] && !['QUEUED', 'RUNNING'].includes(runs[0].status)) break;
  await sleep(250);
}

const finding = (await call('/sentinel/findings?ruleId=AD_PREAUTH_DISABLED', {}, owner)).body.data[0];
check(finding?.confidence === 'CONFIRMED', `a flag read in the directory is a confirmed risk (${finding?.confidence})`);
const suspected = (await call('/sentinel/findings?ruleId=AD_SERVICE_ACCOUNT_REVIEW', {}, owner)).body.data[0];
check(suspected?.confidence === 'TO_INVESTIGATE', `a suspected service account is a point to investigate (${suspected?.confidence})`);
const before = (await call('/sentinel/overview', {}, owner)).body.metrics.findings;
check(before.open.HIGH >= 1 && before.excepted === 0, `before: the finding counts (high ${before.open.HIGH}, excepted ${before.excepted})`);

const inAYear = (days) => new Date(Date.now() + days * 86_400_000).toISOString();
check((await call(`/sentinel/findings/${finding.id}/exception`, { method: 'PUT', body: JSON.stringify({ reason: 'court', until: inAYear(30) }) }, owner)).status === 400, 'an exception needs a real justification');
check((await call(`/sentinel/findings/${finding.id}/exception`, { method: 'PUT', body: JSON.stringify({ reason: 'Compte de secours documenté, coffre-fort', until: inAYear(400) }) }, owner)).body?.code === 'EXCEPTION_DATE_INVALID', 'an exception cannot last more than a year');
check((await call(`/sentinel/findings/${finding.id}/exception`, { method: 'PUT', body: JSON.stringify({ reason: 'Compte de secours documenté, coffre-fort', until: inAYear(-1) }) }, owner)).body?.code === 'EXCEPTION_DATE_INVALID', 'nor end in the past');
const set = await call(`/sentinel/findings/${finding.id}/exception`, { method: 'PUT', body: JSON.stringify({ reason: 'Compte de secours documenté, coffre-fort', until: inAYear(90) }) }, owner);
check(set.status === 200 && set.body.exception?.active === true && Boolean(set.body.exception?.by), 'the owner documents an exception: dated, justified, attributed');
check(set.body.state === 'OPEN', 'the finding stays open and visible');
await sleep(1500);
const after = (await call('/sentinel/overview', {}, owner)).body.metrics.findings;
check(after.open.HIGH === before.open.HIGH - 1 && after.excepted === 1, `after: it no longer counts, and is said apart (high ${after.open.HIGH}, excepted ${after.excepted})`);
const recs = (await call('/sentinel/recommendations', {}, owner)).body.items;
check(!recs.some((r) => r.controls.some((c) => c.id === 'AD_PREAUTH_DISABLED')), 'it supports no recommendation while the exception runs');

// Another organisation cannot touch it.
const other = (await call('/auth/signup', { method: 'POST', body: JSON.stringify({ name: 'Other', organizationName: `Other ${stamp}`, email: `other-${stamp}@example.com`, password: 'password123' }) })).body.accessToken;
check((await call(`/sentinel/findings/${finding.id}/exception`, { method: 'DELETE' }, other)).status === 404, 'another organisation cannot remove it');

const cleared = await call(`/sentinel/findings/${finding.id}/exception`, { method: 'DELETE' }, owner);
check(cleared.status === 200 && cleared.body.exception === null, 'the owner removes it');
await sleep(1500);
check((await call('/sentinel/overview', {}, owner)).body.metrics.findings.open.HIGH === before.open.HIGH, 'and the finding counts again');

const failed = results.filter((ok) => !ok).length;
console.log(`${results.length - failed} passed, ${failed} failed`);
process.exitCode = failed > 0 ? 1 : 0;
