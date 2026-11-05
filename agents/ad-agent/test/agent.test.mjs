import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runOnce } from '../src/agent.mjs';
import { ApiError, assertSafeApiUrl, HumelyClient, signRequest } from '../src/client.mjs';
import { classifyCollectorFailure, runPowerShellCollector } from '../src/collector.mjs';
import { fileTimeToIso, MAX_CHUNK_BYTES, MAX_MEMBERS_PER_GROUP, normalizeGroup, normalizeSnapshot, normalizeUser, toChunks } from '../src/normalize.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(await readFile(join(HERE, 'fixture.json'), 'utf8'));

test('dates: 0 and the maximum value mean no date', () => {
  assert.equal(fileTimeToIso('0'), null);
  assert.equal(fileTimeToIso('9223372036854775807'), null);
  assert.equal(fileTimeToIso(null), null);
  assert.equal(fileTimeToIso('not a number'), null);
  assert.equal(fileTimeToIso('133900000000000000'), '2025-04-24T20:26:40.000Z');
});

test('normalization: reads flags from userAccountControl', () => {
  const [alice, bob, svc, gmsa] = fixture.users.map(normalizeUser);
  assert.equal(alice.enabled, true);
  assert.equal(alice.passwordNeverExpires, true);
  assert.equal(bob.enabled, false);
  assert.equal(bob.lastLogonTimestamp, null);
  assert.equal(svc.passwordNotRequired, true);
  assert.equal(svc.hasSpn, true);
  assert.equal(gmsa.objectClass, 'gmsa');
});

test('normalization: only protocol fields leave, whatever the collector produced', () => {
  const user = normalizeUser({ ...fixture.users[0], unicodePwd: 'x', memberOf: ['y'], mail: 'z' });
  assert.deepEqual(Object.keys(user).sort(), ['adminCount', 'constrainedDelegation', 'displayName', 'enabled', 'hasSpn', 'lastLogonTimestamp', 'objectClass', 'objectGuid', 'passwordNeverExpires', 'passwordNotRequired', 'preAuthNotRequired', 'primaryGroupRid', 'pwdLastSet', 'samAccountName', 'sid', 'unconstrainedDelegation', 'userPrincipalName', 'whenCreated'].sort());
});

test('normalization: an account without its flags is skipped, not assumed enabled', () => {
  assert.equal(normalizeUser({ ...fixture.users[0], userAccountControl: undefined }), null);
  assert.equal(normalizeUser({ ...fixture.users[0], objectGuid: 'nope' }), null);
});

test('completeness can only go down', () => {
  assert.deepEqual(normalizeSnapshot(fixture).complete, { users: true, groups: true });
  assert.equal(normalizeSnapshot({ ...fixture, users: [...fixture.users, { samAccountName: 'broken' }] }).complete.users, false);
  assert.equal(normalizeSnapshot({ ...fixture, complete: { users: true, groups: false } }).complete.groups, false);
  assert.equal(normalizeSnapshot({ ...fixture, complete: undefined }).complete.users, false);
  const huge = { ...fixture.groups[0], memberGuids: Array.from({ length: MAX_MEMBERS_PER_GROUP + 1 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`) };
  assert.equal(normalizeGroup(huge).memberGuids.length, MAX_MEMBERS_PER_GROUP);
  assert.equal(normalizeSnapshot({ ...fixture, groups: [huge] }).complete.groups, false);
});

test('a snapshot without domain is refused', () => {
  assert.throws(() => normalizeSnapshot({ users: [] }), (error) => error.code === 'COLLECTOR_INVALID_OUTPUT');
});

test('chunks: ordered, under the byte and object limits, nothing lost, at volume', () => {
  const user = normalizeUser(fixture.users[0]);
  const users = Array.from({ length: 12_000 }, (_, i) => ({ ...user, objectGuid: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}` }));
  const group = { ...normalizeGroup(fixture.groups[1]), memberGuids: users.slice(0, 3000).map((u) => u.objectGuid) };
  const chunks = toChunks(users, [group]);
  chunks.forEach((chunk, index) => {
    assert.equal(chunk.seq, index);
    assert.ok(Buffer.byteLength(JSON.stringify(chunk)) <= MAX_CHUNK_BYTES + 1000);
    assert.ok(chunk.users.length + chunk.groups.length <= 500);
  });
  assert.equal(chunks.flatMap((c) => c.users).length, 12_000);
  assert.equal(chunks.flatMap((c) => c.groups).length, 1);
});

test('no objects, no chunks', () => {
  assert.deepEqual(toChunks([], []), []);
});

test('transport: https only, loopback excepted', () => {
  assert.throws(() => assertSafeApiUrl('http://humely.example'));
  assert.doesNotThrow(() => assertSafeApiUrl('https://humely.example'));
  assert.doesNotThrow(() => assertSafeApiUrl('http://127.0.0.1:3001'));
});

const okResponse = (body = {}) => ({ ok: true, status: 200, json: async () => body, headers: { get: () => null } });

test('signature: the same construction as the server, over the exact bytes, with growing timestamps', async () => {
  const calls = [];
  const client = new HumelyClient({ apiUrl: 'https://h.example/', agentId: 'agent', secret: 's3cret', now: () => 1000, fetchImpl: async (url, init) => { calls.push({ url, init }); return okResponse(); } });
  await client.heartbeat({ agentVersion: '1' });
  await client.startRun();
  const [first, second] = calls;
  assert.equal(first.url, 'https://h.example/api/v1/sentinel/agent/heartbeat');
  assert.equal(first.init.headers['x-humely-signature'], signRequest('s3cret', 'POST', '/api/v1/sentinel/agent/heartbeat', '1000', first.init.body));
  assert.ok(Number(second.init.headers['x-humely-timestamp']) > Number(first.init.headers['x-humely-timestamp']));
  assert.equal(second.init.body, undefined);
  assert.equal(second.init.headers['x-humely-signature'], signRequest('s3cret', 'POST', '/api/v1/sentinel/agent/runs', '1001', ''));
});

test('retries on rate limit with a fresh signature, then gives up with the status', async () => {
  let attempts = 0;
  const seen = [];
  const client = new HumelyClient({ apiUrl: 'https://h.example', agentId: 'a', secret: 's', sleep: async () => {}, maxAttempts: 3, fetchImpl: async (_url, init) => { attempts += 1; seen.push(init.headers['x-humely-timestamp']); return { ok: false, status: 429, json: async () => ({ code: 'SLOW' }), headers: { get: () => '1' } }; } });
  await assert.rejects(client.heartbeat({}), (error) => error instanceof ApiError && error.status === 429 && error.code === 'SLOW');
  assert.equal(attempts, 3);
  assert.equal(new Set(seen).size, 3);
});

test('does not retry a refusal', async () => {
  let attempts = 0;
  const client = new HumelyClient({ apiUrl: 'https://h.example', agentId: 'a', secret: 's', sleep: async () => {}, fetchImpl: async () => { attempts += 1; return { ok: false, status: 401, json: async () => ({ code: 'AGENT_UNAUTHORIZED' }), headers: { get: () => null } }; } });
  await assert.rejects(client.heartbeat({}), (error) => error.status === 401);
  assert.equal(attempts, 1);
});

function fakeClient() {
  const calls = [];
  const record = (name, result = {}) => async (...args) => { calls.push([name, ...args]); return result; };
  return { calls, heartbeat: record('heartbeat'), startRun: record('startRun', { runId: 'run-1' }), sendChunk: record('sendChunk'), complete: record('complete'), fail: record('fail') };
}

test('run: sends everything, then closes with the real totals', async () => {
  const client = fakeClient();
  const out = await runOnce({ client, collect: async () => fixture });
  assert.equal(out.users, 4);
  const complete = client.calls.find(([name]) => name === 'complete');
  assert.deepEqual(complete[2].totals, { users: 4, groups: 2, chunks: 1 });
  assert.equal(complete[2].domain.dnsName, 'corp.example');
  assert.equal(client.calls.some(([name]) => name === 'fail'), false);
});

test('run: a collector failure is reported as a failure, with its code', async () => {
  const client = fakeClient();
  await assert.rejects(runOnce({ client, collect: async () => { throw Object.assign(new Error('x'), { code: 'AD_ACCESS_DENIED' }); } }), (error) => error.code === 'AD_ACCESS_DENIED');
  assert.deepEqual(client.calls.find(([name]) => name === 'fail'), ['fail', 'run-1', 'AD_ACCESS_DENIED']);
  assert.equal(client.calls.some(([name]) => name === 'complete'), false);
});

test('run: a connection error to the directory also reaches Humely', async () => {
  const client = fakeClient();
  await assert.rejects(runOnce({ client, collect: async () => { throw Object.assign(new Error('x'), { code: 'AD_UNREACHABLE' }); } }));
  assert.equal(client.calls.find(([name]) => name === 'fail')[2], 'AD_UNREACHABLE');
});

test('logs carry no account name and no secret', async () => {
  const client = fakeClient();
  const lines = [];
  await runOnce({ client, collect: async () => fixture, log: (line) => lines.push(line) });
  assert.doesNotMatch(lines.join('\n'), /alice|bob|svc-backup|corp\.example|secret/i);
});

test('collector: the fixed script only, and its error code only', async () => {
  let invoked;
  const exec = (file, args, _options, callback) => { invoked = { file, args }; callback(null, '\uFEFF{"domain":{"dnsName":"x"}}', ''); };
  const out = await runPowerShellCollector(exec);
  assert.equal(out.domain.dnsName, 'x');
  assert.equal(invoked.file, 'powershell.exe');
  assert.ok(invoked.args.at(-1).endsWith('Collect-AdSnapshot.ps1'));
  assert.equal(classifyCollectorFailure('blah HUMELY_ERROR:AD_ACCESS_DENIED blah'), 'AD_ACCESS_DENIED');
  assert.equal(classifyCollectorFailure('secret detail'), 'COLLECTOR_FAILED');
  await assert.rejects(runPowerShellCollector((_f, _a, _o, callback) => callback(null, 'not json', '')), (error) => error.code === 'COLLECTOR_INVALID_OUTPUT');
  await assert.rejects(runPowerShellCollector((_f, _a, _o, callback) => callback(new Error('x'), '', 'HUMELY_ERROR:AD_UNREACHABLE')), (error) => error.code === 'AD_UNREACHABLE');
});

test('the collector script is read-only: no write verb, no secret attribute', async () => {
  const script = await readFile(join(HERE, '..', 'collector', 'Collect-AdSnapshot.ps1'), 'utf8');
  const code = script.replace(/<#[\s\S]*?#>/g, '').replace(/^\s*#.*$/gm, '');
  assert.doesNotMatch(code, /CommitChanges|\.Put\(|\.Delete\(|DeleteTree|\.Invoke\(|Set-AD|New-AD|Remove-AD|Add-AD|Move-AD|Invoke-Expression|\biex\b|Invoke-WebRequest|Invoke-RestMethod|Start-Process/i);
  assert.doesNotMatch(code, /unicodePwd|userPassword|ntPwdHistory|lmPwdHistory|supplementalCredentials|ms-Mcs-AdmPwd|msLAPS/i);
});

test('no code path in the agent runs anything received from Humely', async () => {
  for (const file of ['agent.mjs', 'client.mjs']) {
    const source = await readFile(join(HERE, '..', 'src', file), 'utf8');
    assert.doesNotMatch(source, /child_process|eval\(|new Function|execFile|spawn/);
  }
});
