// FUN-18 end-to-end check: three runs lost in a row raise one alert, and only one. Run ONLY against the throw-away environment (it ages runs directly in
// that environment's database through `docker exec humely-audit-pg psql`).
//   API_URL=http://127.0.0.1:3901/api/v1 node verify-lost-runs.mjs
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
const owner = (await call('/auth/signup', { method: 'POST', body: JSON.stringify({ name: 'Owner', organizationName: `Lost runs ${stamp}`, email: `lost-${stamp}@example.com`, password: 'password123' }) })).body.accessToken;
const connection = (await call('/sentinel/connections/ad', { method: 'POST', body: JSON.stringify({ label: 'perdu.example' }) }, owner)).body;
const makeAgent = async (name) => {
  const issued = (await call(`/sentinel/connections/${connection.id}/agents`, { method: 'POST', body: JSON.stringify({ name }) }, owner)).body;
  const keys = newAgentKeyPair();
  const { agentId } = (await call('/sentinel/agent/enroll', { method: 'POST', body: JSON.stringify({ enrollmentToken: issued.enrollmentToken, agentVersion: '1.1.0', publicKey: keys.publicKey }) })).body;
  let lastTs = 0;
  return async (route) => {
    lastTs = Math.max(Date.now(), lastTs + 1);
    const ts = String(lastTs);
    const response = await fetch(`${new URL(API).origin}${PREFIX}${route}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-humely-agent-id': agentId, 'x-humely-timestamp': ts, 'x-humely-signature': signRequestEd25519(keys.privateKey, 'POST', `${PREFIX}${route}`, ts, '') } });
    return { status: response.status, body: await response.json().catch(() => null) };
  };
};
const [a, b] = [await makeAgent('Agent A'), await makeAgent('Agent B')];
const age = (runId) => sqlRow(`update sentinel_sync_runs set last_activity_at = now() - interval '2 hours' where id = '${runId}'`);
const alerts = () => Number(sqlRow(`select count(*) from notifications where title like '%plus aucune collecte n’aboutit%' and organization_id = (select organization_id from sentinel_connections where id = '${connection.id}')`));

// Two agents take turns: each new opening finds the other's run silent for two hours and times it out.
let current = (await a('/runs')).body.runId;
const openers = [b, a, b, a];
const counts = [];
for (const opener of openers) {
  age(current);
  const opened = await opener('/runs');
  if (opened.status !== 201) throw new Error(`open: ${opened.status} ${JSON.stringify(opened.body)}`);
  current = opened.body.runId;
  counts.push(alerts());
}
check(counts[0] === 0 && counts[1] === 0, `no alert for the first two lost runs (${counts.slice(0, 2)})`);
check(counts[2] === 1, `one alert at the third lost run in a row (${counts[2]})`);
check(counts[3] === 1, `none more at the fourth: once per streak (${counts[3]})`);
const lost = sqlRow(`select count(*) from sentinel_sync_runs where connection_id = '${connection.id}' and error_code = 'RUN_TIMED_OUT'`);
check(lost === '4', `the four runs are recorded as timed out (${lost})`);

const failed = results.filter((ok) => !ok).length;
console.log(`${results.length - failed} passed, ${failed} failed`);
process.exitCode = failed > 0 ? 1 : 0;
