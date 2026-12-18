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
  assert.deepEqual(Object.keys(user).sort(), ['accountExpires', 'adminCount', 'constrainedDelegation', 'desOnly', 'displayName', 'enabled', 'hasSpn', 'lastLogonTimestamp', 'notDelegated', 'objectClass', 'objectGuid', 'passwordNeverExpires', 'passwordNotRequired', 'preAuthNotRequired', 'primaryGroupRid', 'pwdLastSet', 'reversibleEncryption', 'samAccountName', 'sid', 'unconstrainedDelegation', 'userPrincipalName', 'whenCreated'].sort());
});

test('normalization: an account without its flags is skipped, not assumed enabled', () => {
  // null is what Collect-AdSnapshot.ps1 emits for an unreadable userAccountControl (FUN-03); before the fix it emitted 0, and Number(null) is 0 too.
  // 0 (no account-type bit) is what collector 1.0.0 emitted for an unreadable attribute: not a real value either.
  for (const unreadable of [null, undefined, '', '512', -1, 1.5, 0, 0x10000]) assert.equal(normalizeUser({ ...fixture.users[0], userAccountControl: unreadable }), null, `UAC ${JSON.stringify(unreadable)}`);
  assert.equal(normalizeUser({ ...fixture.users[0], userAccountControl: 0x200 })?.enabled, true, 'a plain normal account is read');
  assert.equal(normalizeUser({ ...fixture.users[0], objectGuid: 'nope' }), null);
});

test('normalization: an unreadable account withdraws the completeness of the whole collection (FUN-03)', () => {
  const snapshot = normalizeSnapshot({ ...fixture, users: [...fixture.users, { ...fixture.users[0], objectGuid: '55555555-5555-4555-8555-555555555555', userAccountControl: null }] });
  assert.equal(snapshot.complete.users, false);
  assert.equal(snapshot.skipped.users, 1);
  assert.equal(snapshot.users.length, fixture.users.length);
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
  assert.match(invoked.file, /[\\/]System32[\\/]WindowsPowerShell[\\/]v1\.0[\\/]powershell\.exe$/i, 'the system PowerShell, by absolute path (SEC-09)');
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

test('groups: computers, other objects and unreadable members are counted, never dropped (FUN-01)', () => {
  const [domainAdmins] = fixture.groups;
  const group = normalizeGroup({ ...domainAdmins, computerMembers: 1, otherMembers: 2, unresolvedMembers: 3 });
  assert.deepEqual([group.computerMembers, group.otherMembers, group.unresolvedMembers], [1, 2, 3]);
  const old = normalizeGroup(domainAdmins);
  assert.deepEqual([old.computerMembers, old.otherMembers, old.unresolvedMembers], [0, 0, 0], 'an older collector output still normalises');
  assert.deepEqual(normalizeGroup({ ...domainAdmins, computerMembers: -1, unresolvedMembers: 'x' }).unresolvedMembers, 0);
});

test('groups: one unreadable member withdraws the completeness of the groups, computers alone do not (FUN-01)', () => {
  const withComputer = normalizeSnapshot({ ...fixture, groups: [{ ...fixture.groups[0], computerMembers: 1 }, fixture.groups[1]] });
  assert.equal(withComputer.complete.groups, true, 'a computer is a counted, known member: the read was complete');
  const unreadable = normalizeSnapshot({ ...fixture, groups: [{ ...fixture.groups[0], unresolvedMembers: 1 }, fixture.groups[1]] });
  assert.equal(unreadable.complete.groups, false);
});

test('the directory is read before the run is opened, so a long read cannot time the run out (FUN-04)', async () => {
  const order = [];
  const client = fakeClient();
  const wrapped = { ...client, startRun: async () => { order.push('startRun'); return client.startRun(); } };
  await runOnce({ client: wrapped, collect: async () => { order.push('collect'); return fixture; } });
  assert.deepEqual(order, ['collect', 'startRun']);
});

test('an output the agent cannot read still ends as a failed run in Humely (FUN-04)', async () => {
  const client = fakeClient();
  await assert.rejects(runOnce({ client, collect: async () => ({ users: [] }) }), (error) => error.code === 'COLLECTOR_INVALID_OUTPUT');
  assert.deepEqual(client.calls.find(([name]) => name === 'fail'), ['fail', 'run-1', 'COLLECTOR_INVALID_OUTPUT']);
  assert.equal(client.calls.some(([name]) => name === 'sendChunk'), false);
});

test('the collector timeout is configurable within bounds (FUN-04)', async () => {
  const { collectorTimeoutMs } = await import('../src/collector.mjs');
  assert.equal(collectorTimeoutMs({}), 30 * 60_000);
  assert.equal(collectorTimeoutMs({ collector: { timeoutMinutes: 120 } }), 120 * 60_000);
  assert.equal(collectorTimeoutMs({ collector: { timeoutMinutes: 1 } }), 30 * 60_000);
  assert.equal(collectorTimeoutMs({ collector: { timeoutMinutes: 10_000 } }), 30 * 60_000);
});

test('protocol 2: the agent signs with its own Ed25519 key, and only the public key is sent (SEC-03)', async () => {
  const { newAgentKeyPair, signRequestEd25519 } = await import('../src/client.mjs');
  const { createHash, createPublicKey, verify } = await import('node:crypto');
  const { publicKey, privateKey } = newAgentKeyPair();
  assert.match(privateKey, /BEGIN PRIVATE KEY/);
  assert.doesNotMatch(publicKey, /PRIVATE/);
  const calls = [];
  const client = new HumelyClient({ apiUrl: 'https://h.example/', agentId: 'agent', privateKey, now: () => 1_800_000_000_000, fetchImpl: async (url, init) => { calls.push({ url, init }); return okResponse(); } });
  await client.heartbeat({ agentVersion: '1.1.0' });
  const { headers, body } = calls[0].init;
  const signed = `POST\n/api/v1/sentinel/agent/heartbeat\n${headers['x-humely-timestamp']}\n${createHash('sha256').update(body).digest('hex')}`;
  const key = createPublicKey({ key: Buffer.from(publicKey, 'base64'), format: 'der', type: 'spki' });
  assert.equal(verify(null, Buffer.from(signed), key, Buffer.from(headers['x-humely-signature'], 'base64url')), true, 'Humely can check it with the public key alone');
  assert.equal(headers['x-humely-signature'], signRequestEd25519(privateKey, 'POST', '/api/v1/sentinel/agent/heartbeat', headers['x-humely-timestamp'], body));
  const enrolled = [];
  await new HumelyClient({ apiUrl: 'https://h.example/', fetchImpl: async (url, init) => { enrolled.push(JSON.parse(init.body)); return okResponse(); } }).enroll('hse_x', '1.1.0', publicKey);
  assert.deepEqual(Object.keys(enrolled[0]).sort(), ['agentVersion', 'enrollmentToken', 'publicKey']);
  assert.doesNotMatch(JSON.stringify(enrolled[0]), /PRIVATE KEY/, 'the private key never leaves the machine');
});

test('account flags and expiry read from userAccountControl and accountExpires (FUN-06)', () => {
  const user = normalizeUser({ ...fixture.users[0], userAccountControl: 0x200 | 0x80 | 0x100000 | 0x200000, accountExpires: '133900000000000000' });
  assert.deepEqual([user.reversibleEncryption, user.notDelegated, user.desOnly, user.accountExpires], [true, true, true, '2025-04-24T20:26:40.000Z']);
  const never = normalizeUser({ ...fixture.users[0], accountExpires: '9223372036854775807' });
  assert.equal(never.accountExpires, null);
});

test('domain policy: complexity and reversible storage from pwdProperties, maximum age in days, unreadable values null (FUN-06)', async () => {
  const { normalizePolicy } = await import('../src/normalize.mjs');
  // maxPwdAge of 42 days = -42 * 864000000000 ticks; pwdProperties 0x11 = complexity + reversible storage.
  assert.deepEqual(normalizePolicy({ minPwdLength: 7, pwdHistoryLength: 24, maxPwdAge: String(-42n * 864000000000n), lockoutThreshold: 0, pwdProperties: 0x11, machineAccountQuota: 10 }),
    { minPwdLength: 7, pwdHistoryLength: 24, maxPwdAgeDays: 42, lockoutThreshold: 0, complexity: true, reversibleEncryption: true, machineAccountQuota: 10 });
  assert.equal(normalizePolicy({ maxPwdAge: '-9223372036854775808' }).maxPwdAgeDays, 0, 'never expires');
  assert.deepEqual(normalizePolicy({ minPwdLength: 'x', pwdProperties: null, maxPwdAge: 'nope', machineAccountQuota: -1 }), { minPwdLength: null, pwdHistoryLength: null, maxPwdAgeDays: null, lockoutThreshold: null, complexity: null, reversibleEncryption: null, machineAccountQuota: null });
  assert.equal(normalizePolicy(undefined), undefined);
  const snapshot = normalizeSnapshot({ ...fixture, domain: { ...fixture.domain, policy: { minPwdLength: 14, pwdProperties: 1, lockoutThreshold: 10, machineAccountQuota: 0 } } });
  assert.equal(snapshot.domain.policy.minPwdLength, 14);
});

test('the new sensitive groups are recognised, unknown keys are not (FUN-07)', () => {
  for (const key of ['DOMAIN_CONTROLLERS', 'PROTECTED_USERS', 'EXCHANGE_WINDOWS_PERMISSIONS']) assert.equal(normalizeGroup({ ...fixture.groups[0], sensitiveKey: key }).sensitiveKey, key);
  assert.equal(normalizeGroup({ ...fixture.groups[0], sensitiveKey: 'MADE_UP' }).sensitiveKey, null);
});

test('collector output as JSON Lines is reassembled; one cut short is refused (PERF-03)', async () => {
  const { parseCollectorOutput } = await import('../src/collector.mjs');
  const lines = [
    { kind: 'domain', dnsName: 'corp.example', netbiosName: 'CORP', sid: 'S-1-5-21-1-2-3', forestName: 'corp.example', policy: null },
    { kind: 'user', ...fixture.users[0] },
    { kind: 'group', ...fixture.groups[0] },
    { kind: 'complete', users: true, groups: false },
  ].map((o) => JSON.stringify(o));
  const out = parseCollectorOutput(`\uFEFF${lines.join('\r\n')}\r\n`);
  assert.equal(out.domain.dnsName, 'corp.example');
  assert.equal(out.users.length, 1);
  assert.equal(out.users[0].kind, undefined, 'the line kind does not leak into the account');
  assert.deepEqual(out.complete, { users: true, groups: false });
  assert.equal(normalizeSnapshot(out).users.length, 1);
  assert.throws(() => parseCollectorOutput(lines.slice(0, 3).join('\n')), (error) => error.code === 'COLLECTOR_INVALID_OUTPUT', 'no closing line: cut short');
  assert.throws(() => parseCollectorOutput(`${lines[0]}\n{broken\n${lines[3]}`), (error) => error.code === 'COLLECTOR_INVALID_OUTPUT');
  assert.throws(() => parseCollectorOutput(`${lines[0]}\n{"kind":"surprise"}\n${lines[3]}`), (error) => error.code === 'COLLECTOR_INVALID_OUTPUT');
  assert.equal(parseCollectorOutput(JSON.stringify(fixture)).domain.dnsName, fixture.domain.dnsName, 'a single JSON document is still read');
  assert.equal(parseCollectorOutput(JSON.stringify(fixture, null, 2)).users.length, fixture.users.length, 'and one spread over many lines too (the bug the end-to-end run found)');
  assert.throws(() => parseCollectorOutput('not json at all'), (error) => error.code === 'COLLECTOR_INVALID_OUTPUT');
});

test('SEC-09: system PowerShell by absolute path, whatever the PATH', async () => {
  const { systemPowerShell } = await import('../src/protect.mjs');
  assert.equal(systemPowerShell({ SystemRoot: 'D:\\Win' }), 'D:\\Win\\System32\\WindowsPowerShell\\v1.0\\powershell.exe');
  assert.equal(systemPowerShell({}), 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe');
});

test('SEC-09: the private key is sealed with DPAPI on Windows, through stdin, and opened the same way', async () => {
  const { protectionOf, sealCredential, openCredential } = await import('../src/credential.mjs');
  assert.equal(protectionOf({}, 'win32'), 'dpapi');
  assert.equal(protectionOf({}, 'linux'), 'file');
  assert.equal(protectionOf({ credentialProtection: 'file' }, 'win32'), 'file');
  const calls = [];
  // A stand-in for PowerShell: "protects" by reversing, and records what it was given. The key must never appear in the arguments.
  const exec = (file, args, _opts, callback) => {
    let input = '';
    const child = { stdin: { end: (data) => { input = data; queueMicrotask(() => { calls.push({ file, args, input }); callback(null, args.at(-1).includes('::Protect(') ? [...input].reverse().join('') : [...input.trim()].reverse().join(''), ''); }); } } };
    return child;
  };
  const sealed = await sealCredential('agent-1', 'PRIVATE-KEY-PEM', { protection: 'dpapi', exec });
  assert.deepEqual(Object.keys(sealed).sort(), ['agentId', 'privateKeyDpapi']);
  assert.notEqual(sealed.privateKeyDpapi, 'PRIVATE-KEY-PEM');
  assert.equal(calls.every((c) => !c.args.join(' ').includes('PRIVATE-KEY-PEM')), true, 'the key travels by stdin, never as an argument');
  assert.match(calls[0].file, /powershell\.exe$/);
  assert.deepEqual(await openCredential(sealed, { exec }), { agentId: 'agent-1', privateKey: 'PRIVATE-KEY-PEM' });
  assert.deepEqual(await openCredential({ agentId: 'a', secret: 's' }), { agentId: 'a', privateKey: undefined, secret: 's' }, 'a 1.0.0 credential still opens');
  await assert.rejects(openCredential({}), (e) => e.code === 'CREDENTIAL_INVALID');
});

test('SEC-09: a credential file readable by a broad group is refused', async () => {
  const { assertCredentialFilePrivate, broadReaders } = await import('../src/protect.mjs');
  assert.deepEqual(broadReaders(['S-1-5-18', 'S-1-5-32-544', 'S-1-5-21-1-2-3-1105', 'S-1-1-0', 'S-1-5-11', 'S-1-5-32-545', 'S-1-5-21-1-2-3-513']), ['S-1-1-0', 'S-1-5-11', 'S-1-5-32-545', 'S-1-5-21-1-2-3-513']);
  const aclExec = (sids) => (_file, _args, opts, callback) => { assert.equal(opts.env.HUMELY_CREDENTIAL_FILE, 'C:\\cred.json', 'the path travels by environment'); queueMicrotask(() => callback(null, sids.join('\r\n'), '')); return {}; };
  await assertCredentialFilePrivate('C:\\cred.json', { platform: 'win32', exec: aclExec(['S-1-5-18', 'S-1-5-32-544', 'S-1-5-21-1-2-3-1105']) });
  await assert.rejects(assertCredentialFilePrivate('C:\\cred.json', { platform: 'win32', exec: aclExec(['S-1-5-32-544', 'S-1-5-11']) }), (e) => e.code === 'CREDENTIAL_FILE_EXPOSED');
  await assertCredentialFilePrivate('/etc/x', { platform: 'linux', statImpl: async () => ({ mode: 0o100600 }) });
  await assert.rejects(assertCredentialFilePrivate('/etc/x', { platform: 'linux', statImpl: async () => ({ mode: 0o100644 }) }), (e) => e.code === 'CREDENTIAL_FILE_EXPOSED');
});
