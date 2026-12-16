// FUN-04 / FUN-12 / SEC-06 end-to-end check. Run ONLY against the throw-away environment (docs/security-audit/TEST_COVERAGE.md): it rewrites dates
// directly in that environment's database through `docker exec humely-audit-pg psql`.
//   API_URL=http://127.0.0.1:3901/api/v1 node verify-run-lifecycle.mjs
import { execFileSync } from 'node:child_process';
import { newAgentKeyPair, signRequestEd25519 } from '../../../agents/ad-agent/src/client.mjs';

const API = process.env.API_URL ?? 'http://127.0.0.1:3901/api/v1';
const PREFIX = `${new URL(API).pathname}/sentinel/agent`;
const sqlRow = (query) => execFileSync('docker', ['exec', 'humely-audit-pg', 'psql', '-U', 'postgres', '-d', 'audit', '-tAc', query]).toString().trim();
const results = [];
const check = (ok, label) => { results.push(ok); console.log(`${ok ? '✓' : '✗'} ${label}`); };

const call = async (path, init = {}, token) => {
  const response = await fetch(`${API}${path}`, { ...init, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  return { status: response.status, body: await response.json().catch(() => null) };
};
const stamp = Date.now();
const owner = (await call('/auth/signup', { method: 'POST', body: JSON.stringify({ name: 'Owner', organizationName: `Lifecycle ${stamp}`, email: `lifecycle-${stamp}@example.com`, password: 'password123' }) })).body.accessToken;
const connection = (await call('/sentinel/connections/ad', { method: 'POST', body: JSON.stringify({ label: 'corp.example' }) }, owner)).body;
const issued = (await call(`/sentinel/connections/${connection.id}/agents`, { method: 'POST', body: JSON.stringify({ name: 'Agent' }) }, owner)).body;
const keys = newAgentKeyPair();
const { agentId } = (await call('/sentinel/agent/enroll', { method: 'POST', body: JSON.stringify({ enrollmentToken: issued.enrollmentToken, agentVersion: '1.1.0', publicKey: keys.publicKey }) })).body;
// Each agent signs with its own key and keeps its own strictly increasing timestamps.
const makeAgent = (id, keyPair) => {
  let lastTs = 0;
  return async (route, body) => {
    const raw = body === undefined ? '' : JSON.stringify(body);
    lastTs = Math.max(Date.now(), lastTs + 1);
    const ts = String(lastTs);
    const response = await fetch(`${new URL(API).origin}${PREFIX}${route}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-humely-agent-id': id, 'x-humely-timestamp': ts, 'x-humely-signature': signRequestEd25519(keyPair.privateKey, 'POST', `${PREFIX}${route}`, ts, raw) }, body: raw || undefined });
    return { status: response.status, body: await response.json().catch(() => null) };
  };
};
const agentA = makeAgent(agentId, keys);
const issuedB = (await call(`/sentinel/connections/${connection.id}/agents`, { method: 'POST', body: JSON.stringify({ name: 'Agent B' }) }, owner)).body;
const keysB = newAgentKeyPair();
const agentB = makeAgent((await call('/sentinel/agent/enroll', { method: 'POST', body: JSON.stringify({ enrollmentToken: issuedB.enrollmentToken, agentVersion: '1.1.0', publicKey: keysB.publicKey }) })).body.agentId, keysB);
const user = { objectGuid: '11111111-1111-4111-8111-111111111111', sid: 'S-1-5-21-9-9-9-1101', samAccountName: 'alice', userPrincipalName: null, displayName: null, enabled: true, objectClass: 'user', whenCreated: null, lastLogonTimestamp: null, pwdLastSet: null, primaryGroupRid: 513, passwordNeverExpires: false, passwordNotRequired: false, unconstrainedDelegation: false, constrainedDelegation: false, preAuthNotRequired: false, hasSpn: false, adminCount: false };
const completion = { domain: { dnsName: 'corp.example' }, totals: { users: 1, groups: 0, chunks: 1 }, complete: { users: true, groups: true } };
const chunksOf = (runId) => Number(sqlRow(`select count(*) from sentinel_agent_chunks where run_id = '${runId}'`));
const runOf = (runId) => sqlRow(`select status || '/' || coalesce(error_code, '-') from sentinel_sync_runs where id = '${runId}'`);

// 1. A long upload that keeps sending is not timed out: only silence counts (FUN-04). Another agent of the connection is still refused.
const first = (await agentA('/runs')).body.runId;
check((await agentA(`/runs/${first}/chunks`, { seq: 0, users: [user], groups: [] })).status === 200, 'a chunk is accepted');
sqlRow(`update sentinel_sync_runs set created_at = now() - interval '2 hours' where id = '${first}'`);
check((await agentB('/runs')).status === 409, 'a run opened 2 hours ago but active a moment ago is still live (no time-out on age)');

// 2. A silent run is timed out, and its pending inventory is erased (FUN-04, SEC-06).
sqlRow(`update sentinel_sync_runs set last_activity_at = now() - interval '2 hours' where id = '${first}'`);
const second = await agentB('/runs');
check(second.status === 201, 'a run silent for 2 hours no longer blocks a new one');
check(runOf(first) === 'FAILED/RUN_TIMED_OUT', `the silent run ends as timed out (${runOf(first)})`);
check(chunksOf(first) === 0, 'and its uploaded inventory is erased');
check((await agentA(`/runs/${first}/complete`, completion)).status === 404, 'a late completion cannot revive the timed-out run');
check(runOf(first) === 'FAILED/RUN_TIMED_OUT', 'which keeps its ending');

// 2b. FUN-11: the agent opens again while its own run is open (lost answer, restart): the old run is abandoned and said so, a new one opens at once.
await agentB(`/runs/${second.body.runId}/chunks`, { seq: 0, users: [user], groups: [] });
const third = await agentB('/runs');
check(third.status === 201, 'an agent re-opening a run is not blocked for half an hour');
check(runOf(second.body.runId) === 'FAILED/AGENT_RESTARTED' && chunksOf(second.body.runId) === 0, `the abandoned run says so, and its upload is erased (${runOf(second.body.runId)})`);

// 2c. FUN-11: a completion repeated because its answer was lost is acknowledged again, after processing too.
await agentB(`/runs/${third.body.runId}/chunks`, { seq: 0, users: [user], groups: [] });
check((await agentB(`/runs/${third.body.runId}/complete`, completion)).status === 200, 'the run is completed');
for (let i = 0; i < 60 && runOf(third.body.runId).startsWith('RUNNING'); i += 1) await new Promise((r) => setTimeout(r, 250));
const repeated = await agentB(`/runs/${third.body.runId}/complete`, completion);
check(repeated.status === 200 && repeated.body?.alreadyReceived === true, `a repeated completion after processing is acknowledged, not refused (${runOf(third.body.runId)})`);

// Open one more run, with an upload in progress, for the disconnection below.
const agent = agentB;
const pending = await agentB('/runs');
const secondRun = pending;
// 3. Disconnecting erases the upload in progress (SEC-06).
const runId = secondRun.body.runId;
await agent(`/runs/${runId}/chunks`, { seq: 0, users: [user], groups: [] });
check(chunksOf(runId) === 1, 'an upload is in progress');
check((await call(`/sentinel/connections/${connection.id}`, { method: 'DELETE' }, owner)).status === 200, 'the connection is disconnected');
check(chunksOf(runId) === 0, 'its pending inventory is erased with it');
check(runOf(runId) === 'FAILED/CONNECTION_REVOKED', `and the run says why (${runOf(runId)})`);

// 4. Caps on what one organisation can create (SEC-04).
const created = [];
for (let i = 0; i < 25; i += 1) {
  const response = await call('/sentinel/connections/ad', { method: 'POST', body: JSON.stringify({ label: `domain ${i}` }) }, owner);
  if (response.status !== 201) { created.push(response); break; }
  created.push(response);
}
const refused = created.at(-1);
check(created.filter((r) => r.status === 201).length === 20 && refused.status === 409 && refused.body?.code === 'CONNECTION_LIMIT', `at most 20 active AD connections per organisation (${created.filter((r) => r.status === 201).length} created, then ${refused.status} ${refused.body?.code})`);
const target = created[0].body.id;
const issuedAgents = [];
// The issuing route allows 10 calls a minute: a 429 is waited out and retried, so that only the agent cap can refuse.
const issue = async (name) => {
  for (;;) {
    const response = await call(`/sentinel/connections/${target}/agents`, { method: 'POST', body: JSON.stringify({ name }) }, owner);
    if (response.status !== 429) return response;
    await new Promise((r) => setTimeout(r, 61_000));
  }
};
for (let i = 0; i < 10; i += 1) issuedAgents.push((await issue(`agent ${i}`)).status);
const eleventh = await issue('one too many');
check(issuedAgents.every((status) => status === 201) && eleventh.status === 409 && eleventh.body?.code === 'AGENT_LIMIT', `at most 10 live agents per connection (then ${eleventh.status} ${eleventh.body?.code})`);

const failed = results.filter((ok) => !ok).length;
console.log(`${results.length - failed} passed, ${failed} failed`);
process.exitCode = failed > 0 ? 1 : 0;
