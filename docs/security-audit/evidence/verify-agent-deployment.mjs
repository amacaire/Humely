// Agent deployment, end to end against the API: deployment keys (issue, use, exhaustion under concurrency, expiry, revocation), one identity per
// machine (replacement on reinstall, agent limit), tenant isolation, key rotation, uninstall, error codes an administrator can act on, the deployment
// package and the release downloads. Run ONLY against the throw-away environment (it ages keys in that environment's database through docker exec).
//   API_URL=http://127.0.0.1:3901/api/v1 node docs/security-audit/evidence/verify-agent-deployment.mjs
import { execFileSync } from 'node:child_process';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { newAgentKeyPair, signRequestEd25519 } from '../../../agents/ad-agent/src/client.mjs';

const API = process.env.API_URL ?? 'http://127.0.0.1:3901/api/v1';
const ORIGIN = new URL(API).origin;
const PREFIX = `${new URL(API).pathname}/sentinel/agent`;
const sqlRow = (query) => execFileSync('docker', ['exec', 'humely-audit-pg', 'psql', '-U', 'postgres', '-d', 'audit', '-tAc', query]).toString().trim();
const VERSION = JSON.parse(readFileSync(new URL('../../../agents/ad-agent/package.json', import.meta.url), 'utf8')).version;
const results = [];
const check = (ok, label) => { results.push(ok); console.log(`${ok ? '✓' : '✗'} ${label}`); };
const call = async (path, init = {}, token) => {
  let response;
  // Every route here is rate-limited: wait when told to, as a client should.
  for (;;) {
    const request = () => fetch(`${API}${path}`, { ...init, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } });
    // A pooled keep-alive connection may be closed by the API just as it is reused: one retry, on that error only.
    response = await request().catch((error) => (error?.cause?.code === 'UND_ERR_SOCKET' ? request() : Promise.reject(error)));
    if (response.status !== 429) break;
    await new Promise((done) => setTimeout(done, (Number(response.headers.get('retry-after')) || 10) * 1000));
  }
  const type = response.headers.get('content-type') ?? '';
  return { status: response.status, headers: response.headers, body: type.includes('json') ? await response.json().catch(() => null) : Buffer.from(await response.arrayBuffer()) };
};
const post = (path, body, token) => call(path, { method: 'POST', body: JSON.stringify(body) }, token);
const stamp = Date.now();
const signup = async (name) => (await post('/auth/signup', { name, organizationName: `Deploy ${name} ${stamp}`, email: `deploy-${name.toLowerCase()}-${stamp}@example.com`, password: 'password123' })).body.accessToken;
const keyBody = (over = {}) => ({ label: 'Serveurs de gestion', maxUses: 2, ttlHours: 24, mode: 'GPO', runAs: { mode: 'NetworkService' }, ...over });
// Enrollment is rate-limited per address (10 a minute): like the agent, this script waits when told to.
const enroll = async (token, { keys = newAgentKeyPair(), hostname, machineId, extra = {} } = {}) => {
  const r = await post('/sentinel/agent/enroll', { enrollmentToken: token, agentVersion: VERSION, publicKey: keys.publicKey, ...(hostname ? { hostname } : {}), ...(machineId ? { machineId } : {}), ...extra });
  return { ...r, keys };
};
let lastTs = 0;
const signed = async (agentId, privateKey, route, body, { timestamp } = {}) => {
  lastTs = Math.max(Date.now(), lastTs + 1);
  const ts = String(timestamp ?? lastTs);
  const raw = body === undefined ? '' : JSON.stringify(body);
  const response = await fetch(`${ORIGIN}${PREFIX}${route}`, { method: 'POST', body: raw || undefined, headers: { 'content-type': 'application/json', 'x-humely-agent-id': agentId, 'x-humely-timestamp': ts, 'x-humely-signature': signRequestEd25519(privateKey, 'POST', `${PREFIX}${route}`, ts, raw) } });
  return { status: response.status, body: await response.json().catch(() => null) };
};
const machine = (n) => createHash('sha256').update(`machine-${stamp}-${n}`).digest('hex');

const ownerA = await signup('A');
const ownerB = await signup('B');
const connA = (await post('/sentinel/connections/ad', { label: 'corp.example' }, ownerA)).body;
const connB = (await post('/sentinel/connections/ad', { label: 'other.example' }, ownerB)).body;

// Release served by the API
const release = await call('/sentinel/agent-releases/current', {}, ownerA);
check(release.status === 200 && release.body.available === true && release.body.version === VERSION && release.body.files.some((f) => f.name === 'HumelySentinelAgent.exe' && /^[0-9a-f]{64}$/.test(f.sha256)), `the verified agent release is described (got ${release.status} ${release.body?.version})`);
const exeInfo = release.body.files.find((f) => f.name === 'HumelySentinelAgent.exe');
const exe = await call('/sentinel/agent-releases/current/files/HumelySentinelAgent.exe', {}, ownerA);
check(exe.status === 200 && createHash('sha256').update(exe.body).digest('hex') === exeInfo.sha256 && exe.headers.get('x-content-sha256') === exeInfo.sha256, 'the executable downloaded matches its signed SHA-256');
check((await call('/sentinel/agent-releases/current/files/humely-deployment.json', {}, ownerA)).status === 404, 'no deployment file is downloadable on its own');
check((await call('/sentinel/agent-releases/current/files/..%2F..%2F..%2Fetc%2Fpasswd', {}, ownerA)).status === 404, 'no path traversal through the file name');
check((await call('/sentinel/agent-releases/current/files/HumelySentinelAgent.exe')).status === 401, 'downloads need a session');

// Issuing keys
check((await post(`/sentinel/connections/${connA.id}/enrollment-keys`, keyBody({ runAs: { mode: 'gMSA', account: 'CORP\\alice' } }), ownerA)).status === 400, 'a run-as account that is not a gMSA is refused');
check((await post(`/sentinel/connections/${connA.id}/enrollment-keys`, keyBody({ maxUses: 11 }), ownerA)).status === 400, 'a key for more machines than a connection may hold is refused');
check((await post(`/sentinel/connections/${connA.id}/enrollment-keys`, keyBody({ ttlHours: 200 }), ownerA)).status === 400, 'a key valid more than 7 days is refused');
const k1 = await post(`/sentinel/connections/${connA.id}/enrollment-keys`, keyBody(), ownerA);
check(k1.status === 201 && /^hse_/.test(k1.body.enrollmentToken) && k1.body.deployment.enrollmentToken === k1.body.enrollmentToken && k1.headers.get('cache-control') === 'no-store', 'a key is issued, its token shown once, never cached');
check(sqlRow(`select count(*) from sentinel_enrollment_keys where token_hash = '${createHash('sha256').update(k1.body.enrollmentToken).digest('hex')}'`) === '1' && sqlRow(`select count(*) from sentinel_enrollment_keys where token_hash like 'hse_%'`) === '0', 'only the hash of the token is stored');

// Concurrency: 5 machines at once on a 2-machine key -> exactly 2
const burst = await Promise.all([1, 2, 3, 4, 5].map((n) => enroll(k1.body.enrollmentToken, { hostname: `SRV-${n}`, machineId: machine(n) })));
const won = burst.filter((r) => r.status === 200);
check(won.length === 2 && burst.filter((r) => r.status === 401 && r.body?.code === 'ENROLLMENT_KEY_EXHAUSTED').length === 3, `five simultaneous enrollments on a 2-machine key: exactly 2 succeed, 3 are told the key is used up (got ${burst.map((r) => r.status).join(',')})`);
check(new Set(won.map((r) => r.body.agentId)).size === 2 && won.every((r) => !('secret' in r.body)), 'each machine gets its own identity, and no secret comes back');
check(sqlRow(`select used_count from sentinel_enrollment_keys where id = '${k1.body.keyId}'`) === '2', 'the key counts exactly its uses');
const [agent1] = won;

// Replacement on reinstall, and the per-connection limit
const k2 = (await post(`/sentinel/connections/${connA.id}/enrollment-keys`, keyBody({ maxUses: 10 }), ownerA)).body;
const first = await enroll(k2.enrollmentToken, { hostname: 'SRV-REINSTALL', machineId: machine('r') });
const second = await enroll(k2.enrollmentToken, { hostname: 'SRV-REINSTALL', machineId: machine('r') });
check(first.status === 200 && second.status === 200 && first.body.agentId !== second.body.agentId, 'reinstalling a machine enrolls a new identity');
check(sqlRow(`select status || ':' || revocation_reason from sentinel_agents where id = '${first.body.agentId}'`) === 'REVOKED:REPLACED', 'and replaces the previous one instead of keeping two');
const old = await signed(first.body.agentId, first.keys.privateKey, '/heartbeat', { agentVersion: VERSION });
check(old.status === 401 && old.body?.code === 'AGENT_REVOKED', `the replaced identity is told it is revoked (got ${old.status} ${old.body?.code})`);
const live = Number(sqlRow(`select count(*) from sentinel_agents where connection_id = '${connA.id}' and status in ('ACTIVE','PENDING')`));
for (let i = live; i < 10; i += 1) await enroll(k2.enrollmentToken, { hostname: `FILL-${i}`, machineId: machine(`f${i}`) });
const usedBefore = sqlRow(`select used_count from sentinel_enrollment_keys where id = '${k2.keyId}'`);
const overLimit = await enroll(k2.enrollmentToken, { hostname: 'ELEVENTH', machineId: machine('x') });
check(overLimit.status === 409 && overLimit.body?.code === 'AGENT_LIMIT', `an 11th live agent on a connection is refused (got ${overLimit.status} ${overLimit.body?.code})`);
check(sqlRow(`select used_count from sentinel_enrollment_keys where id = '${k2.keyId}'`) === usedBefore, 'a refused enrollment spends no use of the key');

// Expiry and revocation
const k3 = (await post(`/sentinel/connections/${connB.id}/enrollment-keys`, keyBody(), ownerB)).body;
sqlRow(`update sentinel_enrollment_keys set expires_at = now() - interval '1 second' where id = '${k3.keyId}'`);
const expired = await enroll(k3.enrollmentToken);
check(expired.status === 401 && expired.body?.code === 'ENROLLMENT_KEY_EXPIRED', 'an expired key is refused, and says so');
const k4 = (await post(`/sentinel/connections/${connB.id}/enrollment-keys`, keyBody(), ownerB)).body;
check((await call(`/sentinel/enrollment-keys/${k4.keyId}`, { method: 'DELETE' }, ownerA)).status === 404, "organisation A cannot revoke B's key");
check((await call(`/sentinel/enrollment-keys/${k4.keyId}`, { method: 'DELETE' }, ownerB)).status === 200, 'its owner revokes it');
const revokedKey = await enroll(k4.enrollmentToken);
check(revokedKey.status === 401 && revokedKey.body?.code === 'ENROLLMENT_KEY_REVOKED', 'a revoked key is refused at once');
const unknown = await enroll(`hse_${'Z'.repeat(43)}`);
check(unknown.status === 401 && unknown.body?.code === 'AGENT_UNAUTHORIZED', 'an unknown token learns nothing (generic refusal)');

// Tenant isolation
check((await post(`/sentinel/connections/${connA.id}/enrollment-keys`, keyBody(), ownerB)).status === 404, "B cannot issue a key on A's connection");
check((await post(`/sentinel/connections/${connA.id}/deployment-package`, keyBody(), ownerB)).status === 404, "B cannot download a package for A's connection");
const k5 = (await post(`/sentinel/connections/${connB.id}/enrollment-keys`, keyBody(), ownerB)).body;
const bAgent = await enroll(k5.enrollmentToken, { hostname: 'B-SRV', machineId: machine('r') });
check(sqlRow(`select organization_id = (select organization_id from sentinel_connections where id = '${connB.id}') and connection_id = '${connB.id}' from sentinel_agents where id = '${bAgent.body.agentId}'`) === 't', "a key enrolls only into its own organisation's connection");
check(sqlRow(`select status from sentinel_agents where id = '${second.body.agentId}'`) === 'ACTIVE', "the same machine hash in another organisation replaces nothing there");
const listA = await call('/sentinel/connections', {}, ownerA);
const textA = JSON.stringify(listA.body);
check(!textA.includes(k5.keyId) && !textA.includes(bAgent.body.agentId), "A's list shows nothing of B");
check(!/hse_|token_?hash|tokenHash|publicKey|machineIdHash|machine_id_hash/i.test(textA), 'the list carries no token, hash or key');
const listedA = listA.body.connections.find((c) => c.id === connA.id);
check(listedA.enrollmentKeys.some((k) => k.id === k1.body.keyId && k.state === 'EXHAUSTED' && k.usedCount === 2) && listedA.agents.some((a) => a.hostname === 'SRV-REINSTALL' && a.status === 'ACTIVE'), 'the list shows each key with its uses and state, and each agent with its machine');

// Protocol: rotation, clock, uninstall, strict bodies
const rotated = newAgentKeyPair();
check((await signed(agent1.body.agentId, agent1.keys.privateKey, '/rotate-key', { publicKey: bAgent.keys.publicKey })).status === 400, "an agent cannot take another agent's public key");
check((await signed(agent1.body.agentId, agent1.keys.privateKey, '/rotate-key', { publicKey: rotated.publicKey })).status === 200, 'an agent rotates its key with a request signed by the current one');
check((await signed(agent1.body.agentId, agent1.keys.privateKey, '/heartbeat', { agentVersion: VERSION })).status === 401, 'the old key stops working at once');
const hb = await signed(agent1.body.agentId, rotated.privateKey, '/heartbeat', { agentVersion: VERSION });
check(hb.status === 200 && 'lastSuccessAt' in (hb.body?.connection ?? {}), 'the new key works, and the acknowledgement carries the connection\'s last collection date');
const skew = await signed(agent1.body.agentId, rotated.privateKey, '/heartbeat', { agentVersion: VERSION }, { timestamp: Date.now() - 10 * 60_000 });
check(skew.status === 401 && skew.body?.code === 'AGENT_CLOCK_SKEW', `a genuine request from a machine 10 minutes late is told its clock is wrong (got ${skew.body?.code})`);
const forged = await signed(agent1.body.agentId, generateKeyPairSync('ed25519').privateKey.export({ format: 'pem', type: 'pkcs8' }), '/heartbeat', {}, { timestamp: Date.now() - 10 * 60_000 });
check(forged.status === 401 && forged.body?.code === 'AGENT_UNAUTHORIZED', 'a forged request learns nothing about the clock or the agent');
check((await enroll(k2.enrollmentToken, { extra: { organizationId: 'x' } })).status === 400, 'an enrollment cannot name an organisation');
check((await enroll(k2.enrollmentToken, { machineId: 'not-a-hash' })).status === 400, 'a malformed machine hash is refused');
const bye = await signed(bAgent.body.agentId, bAgent.keys.privateKey, '/deregister', { reason: 'UNINSTALLED' });
check(bye.status === 200 && sqlRow(`select status || ':' || revocation_reason from sentinel_agents where id = '${bAgent.body.agentId}'`) === 'REVOKED:UNINSTALLED', 'an uninstalled agent ends its own identity');
check((await signed(bAgent.body.agentId, bAgent.keys.privateKey, '/heartbeat', {})).body?.code === 'AGENT_REVOKED', 'and is then told it is revoked');

// Deployment package
const pkg = await call(`/sentinel/connections/${connA.id}/deployment-package`, { method: 'POST', body: JSON.stringify(keyBody({ maxUses: 1, mode: 'INTUNE', runAs: { mode: 'gMSA', account: 'CORP\\svc-humely$' } })) }, ownerA);
const dir = mkdtempSync(join(tmpdir(), 'pkg-'));
try {
  writeFileSync(join(dir, 'p.zip'), pkg.body);
  const inspect = JSON.parse(execFileSync('python3', ['-I', '-c', `
import zipfile,sys,json,hashlib
z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
d=json.loads(z.read('HumelySentinel-Deployment/humely-deployment.json'))
m=json.loads(z.read('HumelySentinel-Deployment/manifest.json'))
exe=hashlib.sha256(z.read('HumelySentinel-Deployment/HumelySentinelAgent.exe')).hexdigest()
print(json.dumps({'names':sorted(z.namelist()),'deployment':d,'exeOk':exe==[f for f in m['files'] if f['name']=='HumelySentinelAgent.exe'][0]['sha256']}))`, join(dir, 'p.zip')]).toString());
  check(pkg.status === 200 && pkg.headers.get('content-type') === 'application/zip' && pkg.headers.get('cache-control') === 'no-store', 'the package is a zip, never cached');
  check(inspect.exeOk && ['install.ps1', 'uninstall.ps1', 'detect.ps1', 'README.md', 'manifest.sig', 'humely-deployment.json'].every((n) => inspect.names.includes(`HumelySentinel-Deployment/${n}`)), 'it holds the signed release, intact, and the deployment file');
  check(inspect.deployment.schema === 1 && /^hse_/.test(inspect.deployment.enrollmentToken) && inspect.deployment.maxMachines === 1 && inspect.deployment.runAs.account === 'CORP\\svc-humely$' && inspect.deployment.apiUrl === 'http://localhost:3001', 'the deployment file names the API, a 1-machine token and the gMSA');
  const packageKeyEnroll = await enroll(inspect.deployment.enrollmentToken, { hostname: 'PKG-SRV', machineId: machine('p') });
  check(packageKeyEnroll.status === 200 || (packageKeyEnroll.status === 409 && packageKeyEnroll.body?.code === 'AGENT_LIMIT'), `the package token is a real key on A's connection (got ${packageKeyEnroll.status} ${packageKeyEnroll.body?.code ?? ''})`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

// Single-file installer: the verified executable, then the deployment document and a trailer the agent reads (agents/ad-agent/src/installer.mjs)
check(release.body.installer?.available === true && release.body.installer.name === `HumelySentinelSetup-${VERSION}.exe` && release.body.installer.size === exeInfo.size, `the release offers the single-file installer (got ${JSON.stringify(release.body.installer)})`);
check((await post(`/sentinel/connections/${connA.id}/deployment-installer`, keyBody(), ownerB)).status === 404, "B cannot download an installer for A's connection");
const keysBefore = sqlRow(`select count(*) from sentinel_enrollment_keys where connection_id = '${connA.id}'`);
check((await post(`/sentinel/connections/${connA.id}/deployment-installer`, keyBody({ maxUses: 11 }), ownerA)).status === 400 && sqlRow(`select count(*) from sentinel_enrollment_keys where connection_id = '${connA.id}'`) === keysBefore, 'an invalid installer request is refused and issues no key');
const setup = await call(`/sentinel/connections/${connA.id}/deployment-installer`, { method: 'POST', body: JSON.stringify(keyBody({ maxUses: 1, mode: 'MANUAL' })) }, ownerA);
check(setup.status === 200 && setup.headers.get('content-type') === 'application/vnd.microsoft.portable-executable' && setup.headers.get('cache-control') === 'no-store' && setup.headers.get('x-content-type-options') === 'nosniff' && (setup.headers.get('content-disposition') ?? '').includes(`attachment; filename="HumelySentinelSetup-${VERSION}.exe"`), `the installer is an attachment HumelySentinelSetup-${VERSION}.exe, never cached`);
const bytes = setup.body;
const payloadLength = bytes.readUInt32LE(bytes.length - 24);
check(bytes.subarray(bytes.length - 16).toString('latin1') === 'HUMELY-SENTINEL1' && bytes.readUInt32LE(bytes.length - 20) === 1 && bytes.length === exeInfo.size + payloadLength + 24 && Number(setup.headers.get('content-length')) === bytes.length, `it is the executable, the document and the 24-byte trailer, nothing else (${bytes.length} bytes)`);
check(createHash('sha256').update(bytes.subarray(0, exeInfo.size)).digest('hex') === exeInfo.sha256, 'the executable inside is byte for byte the signed release');
const embedded = JSON.parse(bytes.subarray(exeInfo.size, exeInfo.size + payloadLength).toString('utf8'));
check(embedded.schema === 1 && /^hse_/.test(embedded.enrollmentToken) && embedded.maxMachines === 1 && embedded.deploymentMode === 'MANUAL' && embedded.organization?.length > 0, 'the embedded document carries a 1-machine token for this organisation');
check(sqlRow(`select count(*) from sentinel_enrollment_keys where connection_id = '${connA.id}' and deployment_mode = 'MANUAL' and token_hash = '${createHash('sha256').update(embedded.enrollmentToken).digest('hex')}'`) === '1', 'its token is a deployment key of A\'s connection, stored as a hash');
const setupEnroll = await enroll(embedded.enrollmentToken, { hostname: 'SETUP-PC', machineId: machine('s') });
check(setupEnroll.status === 200 || (setupEnroll.status === 409 && setupEnroll.body?.code === 'AGENT_LIMIT'), `the installer token is accepted by the enrollment route (got ${setupEnroll.status} ${setupEnroll.body?.code ?? ''})`);

// Disconnection ends every key of the connection
const k6 = (await post(`/sentinel/connections/${connB.id}/enrollment-keys`, keyBody(), ownerB)).body;
await call(`/sentinel/connections/${connB.id}`, { method: 'DELETE' }, ownerB);
const afterDisconnect = await enroll(k6.enrollmentToken);
check(afterDisconnect.status === 401 && afterDisconnect.body?.code === 'ENROLLMENT_KEY_REVOKED', 'disconnecting the directory revokes its deployment keys');

// Audit trail, without the token
check(Number(sqlRow(`select count(*) from audit_logs where action in ('SENTINEL_ENROLLMENT_KEY_ISSUED','SENTINEL_ENROLLMENT_KEY_REVOKED','SENTINEL_AGENT_KEY_ROTATED')`)) >= 4, 'issuing, revoking and rotating are audited');
check(sqlRow(`select count(*) from audit_logs where metadata::text like '%hse_%'`) === '0', 'no token in the audit trail');
check(execFileSync('docker', ['exec', 'humely-audit-api', 'sh', '-c', 'grep -c "hse_" /tmp/api.log || true']).toString().trim() === '0', 'no token in the API log');

const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
