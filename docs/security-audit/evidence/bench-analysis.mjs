// PERF-01 bench. Run ONLY against the throw-away environment. A synthetic domain of N accounts that all carry PASSWD_NOTREQD (so N open findings),
// then the time of a full re-analysis (PUT /sentinel/settings analyses synchronously), three times.
//   API_URL=http://127.0.0.1:3901/api/v1 N=20000 node bench-analysis.mjs
import { newAgentKeyPair, signRequestEd25519 } from '../../../agents/ad-agent/src/client.mjs';

const API = process.env.API_URL ?? 'http://127.0.0.1:3901/api/v1';
const N = Number(process.env.N ?? 20000);
const PER_CHUNK = 300;
const PREFIX = `${new URL(API).pathname}/sentinel/agent`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const call = async (path, init = {}, token) => {
  const response = await fetch(`${API}${path}`, { ...init, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  return { status: response.status, body: await response.json().catch(() => null) };
};
const stamp = Date.now();
const owner = (await call('/auth/signup', { method: 'POST', body: JSON.stringify({ name: 'Bench', organizationName: `Bench ${stamp}`, email: `bench-${stamp}@example.com`, password: 'password123' }) })).body.accessToken;
const connection = (await call('/sentinel/connections/ad', { method: 'POST', body: JSON.stringify({ label: 'bench.example' }) }, owner)).body;
const issued = (await call(`/sentinel/connections/${connection.id}/agents`, { method: 'POST', body: JSON.stringify({ name: 'Bench' }) }, owner)).body;
const keys = newAgentKeyPair();
const { agentId } = (await call('/sentinel/agent/enroll', { method: 'POST', body: JSON.stringify({ enrollmentToken: issued.enrollmentToken, agentVersion: '1.1.0', publicKey: keys.publicKey }) })).body;
let lastTs = 0;
const agent = async (route, body) => {
  const raw = body === undefined ? '' : JSON.stringify(body);
  lastTs = Math.max(Date.now(), lastTs + 1);
  const ts = String(lastTs);
  for (;;) {
    const response = await fetch(`${new URL(API).origin}${PREFIX}${route}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-humely-agent-id': agentId, 'x-humely-timestamp': ts, 'x-humely-signature': signRequestEd25519(keys.privateKey, 'POST', `${PREFIX}${route}`, ts, raw) }, body: raw || undefined });
    if (response.status !== 429) return { status: response.status, body: await response.json().catch(() => null) };
    await sleep(5000);
    lastTs = Math.max(Date.now(), lastTs + 1);
    return agent(route, body);
  }
};
const hex = (n) => n.toString(16).padStart(12, '0');
const now = new Date().toISOString();
const users = Array.from({ length: N }, (_, i) => ({ objectGuid: `10000000-0000-4000-8000-${hex(i)}`, sid: `S-1-5-21-8-8-8-${2000 + i}`, samAccountName: `u${i}`, userPrincipalName: null, displayName: `User ${i}`, enabled: true, objectClass: 'user', whenCreated: '2020-01-01T00:00:00Z', lastLogonTimestamp: now, pwdLastSet: now, primaryGroupRid: 513, passwordNeverExpires: false, passwordNotRequired: true, unconstrainedDelegation: false, constrainedDelegation: false, preAuthNotRequired: false, hasSpn: false, adminCount: false }));
const groups = [{ objectGuid: '00000000-0000-4000-9000-000000000512', sid: 'S-1-5-21-8-8-8-512', name: 'Domain Admins', sensitiveKey: 'DOMAIN_ADMINS', memberGuids: [], foreignMembers: 0 }];
const runId = (await agent('/runs')).body.runId;
const chunkCount = Math.ceil(N / PER_CHUNK);
for (let c = 0; c < chunkCount; c += 1) {
  const r = await agent(`/runs/${runId}/chunks`, { seq: c, users: users.slice(c * PER_CHUNK, (c + 1) * PER_CHUNK), groups: c === 0 ? groups : [] });
  if (r.status !== 200) throw new Error(`chunk ${c}: ${r.status} ${JSON.stringify(r.body)}`);
}
const t0 = Date.now();
await agent(`/runs/${runId}/complete`, { domain: { dnsName: 'bench.example' }, totals: { users: N, groups: 1, chunks: chunkCount }, complete: { users: true, groups: true } });
let run;
for (let i = 0; i < 2400; i += 1) {
  run = (await call(`/sentinel/connections/${connection.id}/runs`, {}, owner)).body?.[0];
  if (run && !['QUEUED', 'RUNNING'].includes(run.status)) break;
  await sleep(250);
}
const ingest = Date.now() - t0;
const open = (await call('/sentinel/findings?ruleId=AD_PASSWORD_NOT_REQUIRED&limit=1', {}, owner)).body.total;
const timings = [];
for (const inactivityDays of [91, 92, 93]) {
  const t = Date.now();
  const r = await call('/sentinel/settings', { method: 'PUT', body: JSON.stringify({ inactivityDays, staleAfterHours: 72, retentionDays: 365 }) }, owner);
  if (r.status !== 200) throw new Error(`settings: ${r.status}`);
  timings.push(Date.now() - t);
}
console.log(JSON.stringify({ accounts: N, run: run?.status, openFindings: open, firstIngestAndAnalysisMs: ingest, reanalysisMs: timings }));
