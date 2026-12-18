import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, verify, createPublicKey } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { AGENT_VERSION } from '../src/agent.mjs';
import { classifyNetworkError } from '../src/client.mjs';
import { cleanupOldExecutable, install, parseDeployment, status, tick, uninstall, update, waitForConfirmation } from '../src/commands.mjs';
import { diagnose } from '../src/diagnose.mjs';
import { assertCollectorIntact, embeddedCollector } from '../src/embedded.mjs';
import { AgentError, codeOf, describe as describeCode, EXIT, knownCodes } from '../src/errors.mjs';
import { createLogger, prune, redact } from '../src/logger.mjs';
import { machineIdentity, machineIdFrom } from '../src/machine.mjs';
import { dataFiles, windowsLayout } from '../src/paths.mjs';
import { checkUpdate, compareVersions, sha256, verifyManifest } from '../src/release.mjs';
import { collectionDue, insideWindow, parseWindow, rotationDue } from '../src/schedule.mjs';
import { acquireLock, readState, writeState } from '../src/state.mjs';
import { configureTrust } from '../src/tls.mjs';
import { isElevated, registerTask, resolveRunAs, restrictDataDir, taskResultMessage } from '../src/windows.mjs';
import { parseArgs } from '../src/cli.mjs';
import { collectorFailureDetail } from '../src/collector.mjs';
import { copyPrefix, installerArgs, installerTrailer, readEmbeddedDeployment, TRAILER_SIZE } from '../src/installer.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, 'fixture.json');
const TOKEN = `hse_${'a'.repeat(43)}`;
const silent = { info() {}, warn() {}, error() {} };
const temp = () => mkdtempSync(join(tmpdir(), 'hsa-'));

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// A stand-in for Humely's agent API: verifies Ed25519 signatures and strictly increasing timestamps like the real one, and records what it saw.

function fakeHumely({ enrollError = null, startRunStatus = 200, heartbeatError = null, connectionLastSuccessAt = null } = {}) {
  const agents = new Map();
  const seen = { enroll: [], heartbeat: 0, heartbeatBodies: [], runs: 0, chunks: 0, complete: 0, rotate: 0, deregister: 0 };
  let next = 1;
  const json = (status, body) => ({ ok: status < 300, status, headers: { get: () => null }, json: async () => body });
  const fetchImpl = async (url, init) => {
    const path = new URL(url).pathname;
    const body = init.body ? JSON.parse(init.body) : undefined;
    if (path.endsWith('/enroll')) {
      seen.enroll.push(body);
      if (enrollError) return json(enrollError.status, { code: enrollError.code });
      if (body.enrollmentToken !== TOKEN) return json(401, { code: 'AGENT_UNAUTHORIZED' });
      const agentId = `00000000-0000-4000-8000-${String(next++).padStart(12, '0')}`;
      agents.set(agentId, { publicKey: body.publicKey, lastTs: 0, status: 'ACTIVE' });
      return json(200, { agentId, protocolVersion: 2 });
    }
    const agent = agents.get(init.headers['x-humely-agent-id']);
    if (!agent) return json(401, { code: 'AGENT_UNAUTHORIZED' });
    const ts = init.headers['x-humely-timestamp'];
    const signingString = `POST\n${path}\n${ts}\n${(await import('node:crypto')).createHash('sha256').update(init.body ?? '').digest('hex')}`;
    const ok = verify(null, Buffer.from(signingString), createPublicKey({ key: Buffer.from(agent.publicKey, 'base64'), format: 'der', type: 'spki' }), Buffer.from(init.headers['x-humely-signature'], 'base64url'));
    if (!ok || Number(ts) <= agent.lastTs) return json(401, { code: 'AGENT_UNAUTHORIZED' });
    if (agent.status !== 'ACTIVE') return json(401, { code: 'AGENT_REVOKED' });
    agent.lastTs = Number(ts);
    if (path.endsWith('/heartbeat')) {
      seen.heartbeat += 1;
      seen.heartbeatBodies.push(body);
      if (heartbeatError) return json(heartbeatError.status, { code: heartbeatError.code });
      return json(200, { ok: true, connection: { lastSuccessAt: connectionLastSuccessAt } });
    }
    if (path.endsWith('/rotate-key')) {
      seen.rotate += 1;
      agent.publicKey = body.publicKey;
      return json(200, { rotated: true });
    }
    if (path.endsWith('/deregister')) {
      seen.deregister += 1;
      agent.status = 'REVOKED';
      return json(200, { deregistered: true });
    }
    if (path.endsWith('/runs')) {
      seen.runs += 1;
      return startRunStatus === 200 ? json(200, { runId: '11111111-1111-4111-8111-111111111111' }) : json(startRunStatus, { code: 'SYNC_IN_PROGRESS' });
    }
    if (path.endsWith('/chunks')) {
      seen.chunks += 1;
      return json(200, { accepted: body.seq });
    }
    if (path.endsWith('/complete')) {
      seen.complete += 1;
      return json(200, { accepted: true });
    }
    return json(404, {});
  };
  return { fetchImpl, seen, agents };
}

function setup({ fixture = true } = {}) {
  const dir = temp();
  const configFile = join(dir, 'config.json');
  const config = { apiUrl: 'http://127.0.0.1:9', credentialFile: join(dir, 'credential.json'), collector: fixture ? { mode: 'fixture', path: FIXTURE } : { mode: 'powershell' } };
  writeFileSync(configFile, JSON.stringify(config));
  return { dir, configFile, config, files: dataFiles(configFile) };
}
const depsFor = (humely, extra = {}) => ({ clientOptions: { fetchImpl: humely.fetchImpl, sleep: async () => {}, maxAttempts: 1 }, machineIdentity: async () => ({ hostname: 'SRV-01', machineId: 'f'.repeat(64) }), ...extra });

// ---------------------------------------------------------------------------------------------------------------------------------------------------

test('errors: every code maps to an exit code and a sentence; server codes pass through', () => {
  for (const code of knownCodes()) {
    const { exitCode, message } = describeCode(code);
    assert.ok(Number.isInteger(exitCode) && exitCode >= 1 && exitCode < 256, code);
    assert.ok(message.length > 10 && !/hse_[A-Za-z0-9_-]{8,}/.test(message), code);
  }
  assert.equal(codeOf({ status: 401, code: 'ENROLLMENT_KEY_EXPIRED' }), 'ENROLLMENT_KEY_EXPIRED');
  assert.equal(codeOf({ status: 401, code: 'WHATEVER' }), 'AGENT_UNAUTHORIZED');
  assert.equal(codeOf({ status: 503 }), 'SERVER_ERROR');
  assert.equal(codeOf(new AgentError('NO_TOKEN')), 'NO_TOKEN');
  assert.equal(codeOf(new Error('x')), 'UNKNOWN');
  assert.equal(describeCode('ENROLLMENT_KEY_EXHAUSTED').exitCode, EXIT.TOKEN_EXHAUSTED);
  assert.equal(describeCode('nope').code, 'UNKNOWN');
});

test('network errors: DNS and certificate failures are told apart', () => {
  assert.equal(classifyNetworkError(Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } })), 'DNS_FAILURE');
  assert.equal(classifyNetworkError(Object.assign(new TypeError('fetch failed'), { cause: { code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' } })), 'TLS_CERTIFICATE_INVALID');
  assert.equal(classifyNetworkError(Object.assign(new TypeError('fetch failed'), { cause: { code: 'SELF_SIGNED_CERT_IN_CHAIN' } })), 'TLS_CERTIFICATE_INVALID');
  assert.equal(classifyNetworkError(Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } })), 'NETWORK');
});

test('logs: tokens, keys, secrets and long blobs never reach the file or the console', () => {
  const dir = temp();
  const lines = [];
  const log = createLogger({ dir, console: { log: (l) => lines.push(l), error: (l) => lines.push(l) } });
  const pem = '-----BEGIN PRIVATE KEY-----\nMC4CAQAwBQYDK2VwBCIEIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA\n-----END PRIVATE KEY-----';
  log.error('test', { message: `token ${TOKEN} and ${pem}`, enrollmentToken: 'x', secret: 'y', privateKeyDpapi: 'z', nested: { authorization: 'Bearer q' }, blob: 'A'.repeat(200) });
  const written = readFileSync(join(dir, readdirSync(dir)[0]), 'utf8');
  for (const text of [written, lines.join('\n')]) {
    assert.ok(!text.includes(TOKEN) && !text.includes('MC4CAQ') && !text.includes('Bearer q') && !text.includes('A'.repeat(200)), text);
  }
  assert.equal(JSON.parse(written).level, 'error');
  assert.deepEqual(redact({ token: 'a', count: 3 }), { token: '[REDACTED]', count: 3 });
  writeFileSync(join(dir, 'agent-2020-01-01.log'), '');
  writeFileSync(join(dir, 'keep-me.txt'), '');
  prune(dir, new Date('2026-12-17'));
  assert.ok(!existsSync(join(dir, 'agent-2020-01-01.log')) && existsSync(join(dir, 'keep-me.txt')));
});

test('schedule: collects at once the first time, then once per interval, retries a failure after two hours, honours the window', () => {
  const now = new Date('2026-12-17T10:00:00');
  assert.deepEqual(collectionDue({ now }), { due: true, reason: 'NEVER_COLLECTED' });
  assert.equal(collectionDue({ now, state: { lastSuccessAt: new Date(now - 3 * 3_600_000).toISOString() } }).reason, 'RECENT');
  assert.equal(collectionDue({ now, state: { lastSuccessAt: new Date(now - 23.5 * 3_600_000).toISOString() } }).due, true, 'tolerance: an hourly tick 30 min early still collects');
  assert.equal(collectionDue({ now, state: { lastSuccessAt: new Date(now - 30 * 3_600_000).toISOString(), lastAttemptAt: new Date(now - 3_600_000).toISOString() } }).reason, 'RETRY_LATER');
  // Another agent of the same connection collected 2 hours ago: this one waits.
  assert.equal(collectionDue({ now, state: {}, connectionLastSuccessAt: new Date(now - 2 * 3_600_000).toISOString() }).reason, 'RECENT');
  // A date in the future from the server cannot postpone forever.
  assert.equal(collectionDue({ now, state: { lastSuccessAt: new Date(now - 30 * 3_600_000).toISOString() }, connectionLastSuccessAt: '2099-01-01T00:00:00Z' }).due, true);
  const config = { schedule: { intervalHours: 24, window: '22:00-04:00' } };
  assert.equal(collectionDue({ now, config, state: { lastSuccessAt: new Date(now - 30 * 3_600_000).toISOString() } }).reason, 'OUTSIDE_WINDOW');
  assert.ok(insideWindow(parseWindow('22:00-04:00'), new Date('2026-12-17T23:30:00')));
  assert.equal(parseWindow('25:00-01:00'), null);
  assert.equal(rotationDue({ credentialCreatedAt: new Date(now - 91 * 86_400_000).toISOString(), now }), true);
  assert.equal(rotationDue({ credentialCreatedAt: new Date(now - 10 * 86_400_000).toISOString(), now }), false);
  assert.equal(rotationDue({ credentialCreatedAt: undefined, now }), false);
});

test('release: an update is accepted only if signed, newer and matching its hash', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const keys = [{ id: 't', publicKey: publicKey.export({ format: 'der', type: 'spki' }).toString('base64') }];
  const exe = Buffer.from('new executable');
  const manifestBytes = Buffer.from(JSON.stringify({ product: 'humely-sentinel-agent', version: '9.0.0', files: [{ name: 'HumelySentinelAgent.exe', sha256: sha256(exe) }] }));
  const sig = sign(null, manifestBytes, privateKey).toString('base64');
  const manifest = verifyManifest(manifestBytes, sig, keys);
  assert.equal(checkUpdate({ manifest, currentVersion: '1.2.0', fileName: 'HumelySentinelAgent.exe', fileBytes: exe }).name, 'HumelySentinelAgent.exe');
  assert.throws(() => checkUpdate({ manifest, currentVersion: '9.0.0', fileName: 'HumelySentinelAgent.exe', fileBytes: exe }), { code: 'UPDATE_DOWNGRADE' });
  assert.throws(() => checkUpdate({ manifest, currentVersion: '1.2.0', fileName: 'HumelySentinelAgent.exe', fileBytes: Buffer.from('evil') }), { code: 'UPDATE_HASH_MISMATCH' });
  assert.throws(() => verifyManifest(Buffer.from(manifestBytes.toString().replace('9.0.0', '9.0.1')), sig, keys), { code: 'UPDATE_SIGNATURE_INVALID' });
  assert.throws(() => verifyManifest(manifestBytes, sig, [{ id: 'x', publicKey: generateKeyPairSync('ed25519').publicKey.export({ format: 'der', type: 'spki' }).toString('base64') }]), { code: 'UPDATE_SIGNATURE_INVALID' });
  assert.equal(compareVersions('1.10.0', '1.9.0'), 1);
});

test('release keys: the embedded key verifies the repository manifest of this version, if built', () => {
  const release = join(HERE, '..', 'dist', 'releases', AGENT_VERSION);
  if (!existsSync(join(release, 'manifest.sig'))) return;
  const manifest = verifyManifest(readFileSync(join(release, 'manifest.json')), readFileSync(join(release, 'manifest.sig'), 'utf8'));
  assert.equal(manifest.version, AGENT_VERSION);
});

test('machine: the MachineGuid is hashed, never sent; host name is validated', async () => {
  const exec = (file, args, options, callback) => callback(null, '\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Cryptography\r\n    MachineGuid    REG_SZ    3F2504E0-4F89-11D3-9A0C-0305E82C3301\r\n');
  const identity = await machineIdentity({ platform: 'win32', exec, env: { COMPUTERNAME: 'SRV-GEST-01', SystemRoot: 'C:\\Windows' } });
  assert.equal(identity.hostname, 'SRV-GEST-01');
  assert.equal(identity.machineId, machineIdFrom('3f2504e0-4f89-11d3-9a0c-0305e82c3301'));
  assert.match(identity.machineId, /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(identity).toLowerCase().includes('3f2504e0'));
  const odd = await machineIdentity({ platform: 'win32', exec: (f, a, o, cb) => cb(new Error('no')), env: { COMPUTERNAME: 'bad name; rm' } });
  assert.deepEqual([odd.hostname, odd.machineId], [null, null]);
});

test('windows: run-as identity is NETWORK SERVICE or a gMSA, nothing else', () => {
  assert.equal(resolveRunAs(undefined).acl, '*S-1-5-20');
  assert.equal(resolveRunAs({ mode: 'gMSA', account: 'CORP\\svc-humely$' }).acl, 'CORP\\svc-humely$');
  assert.throws(() => resolveRunAs({ mode: 'gMSA', account: 'CORP\\alice' }), { code: 'DEPLOYMENT_INVALID' });
  assert.throws(() => resolveRunAs({ mode: 'gMSA', account: 'CORP\\x$" & calc & "$' }), { code: 'DEPLOYMENT_INVALID' });
  assert.throws(() => resolveRunAs({ mode: 'LocalSystem' }), { code: 'DEPLOYMENT_INVALID' });
});

test('windows: system tools are called by absolute path, values only through arguments or the environment', async () => {
  const calls = [];
  const exec = (file, args, options, callback) => {
    calls.push({ file, args, env: options.env });
    callback(null, file.endsWith('whoami.exe') ? 'Mandatory Label\\High Mandatory Level Label S-1-16-12288' : '');
    return { stdin: { end() {} } };
  };
  const env = { SystemRoot: 'C:\\Windows' };
  assert.equal(await isElevated({ exec, env }), true);
  await restrictDataDir('C:\\ProgramData\\HumelySentinel', resolveRunAs({ mode: 'gMSA', account: 'CORP\\svc-humely$' }), { exec, env });
  const icacls = calls.find((c) => c.file.endsWith('icacls.exe'));
  assert.equal(icacls.file, 'C:\\Windows\\System32\\icacls.exe');
  assert.deepEqual(icacls.args, ['C:\\ProgramData\\HumelySentinel', '/inheritance:r', '/grant:r', '*S-1-5-18:(OI)(CI)F', '*S-1-5-32-544:(OI)(CI)F', 'CORP\\svc-humely$:(OI)(CI)M', '/C', '/Q']);
  assert.ok(!icacls.args.some((a) => /S-1-5-32-545|S-1-1-0|S-1-5-11/.test(a)), 'no Users, Everyone or Authenticated Users');
  await registerTask({ exe: 'C:\\Program Files\\Humely\\Sentinel Agent\\HumelySentinelAgent.exe', installDir: 'C:\\Program Files\\Humely\\Sentinel Agent', runAs: resolveRunAs({ mode: 'gMSA', account: 'CORP\\svc-humely$' }) }, { exec });
  const ps = calls.at(-1);
  assert.match(ps.file, /WindowsPowerShell\\v1\.0\\powershell\.exe$/);
  const script = ps.args.at(-1);
  assert.ok(!script.includes('svc-humely') && !script.includes('Program Files'), 'values are not spliced into the script');
  assert.equal(ps.env.HSA_RUNAS_ACCOUNT, 'CORP\\svc-humely$');
  assert.match(script, /-RunLevel Limited/);
  assert.ok(!/Highest|SYSTEM|S-1-5-18/.test(script), 'the task never runs elevated or as SYSTEM');
  assert.match(taskResultMessage(2147943785), /Ouvrir une session en tant que tâche/);
});

test('deployment file: strict schema, https only, gMSA validated', () => {
  const ok = parseDeployment(JSON.stringify({ schema: 1, apiUrl: 'https://app.humely.fr', enrollmentToken: TOKEN, runAs: { mode: 'NetworkService' } }));
  assert.equal(ok.apiUrl, 'https://app.humely.fr');
  assert.equal(parseDeployment(`\uFEFF${JSON.stringify({ schema: 1, apiUrl: 'https://x.example' })}`).schema, 1, 'a BOM written by Notepad is tolerated');
  assert.throws(() => parseDeployment(JSON.stringify({ schema: 1, apiUrl: 'http://app.humely.fr' })), { code: 'DEPLOYMENT_INVALID' });
  assert.throws(() => parseDeployment(JSON.stringify({ schema: 2, apiUrl: 'https://app.humely.fr' })), { code: 'DEPLOYMENT_INVALID' });
  assert.throws(() => parseDeployment(JSON.stringify({ schema: 1, apiUrl: 'https://a.example', enrollmentToken: 'nope' })), { code: 'DEPLOYMENT_INVALID' });
  assert.throws(() => parseDeployment('{'), { code: 'DEPLOYMENT_INVALID' });
});

test('cli: secrets have no command-line option', () => {
  assert.throws(() => parseArgs(['install', '--token', TOKEN]), { code: 'USAGE' });
  assert.deepEqual(parseArgs(['install', '--deployment', 'x.json', '--wait', '0', '--no-prompt']), { command: 'install', deployment: 'x.json', wait: '0', noPrompt: true, interactive: false });
});

test('tls: certificate checks cannot be turned off; the system store is added when available', () => {
  assert.throws(() => configureTrust({}, { env: { NODE_TLS_REJECT_UNAUTHORIZED: '0' } }), { code: 'CONFIG_INVALID' });
  let set = null;
  const fake = { getCACertificates: (kind) => (kind === 'system' ? ['SYS', 'A'] : ['A']), setDefaultCACertificates: (list) => { set = list; } };
  assert.equal(configureTrust({}, { tlsModule: fake, env: {}, platform: 'win32' }), 'bundled+system');
  assert.equal(configureTrust({}, { tlsModule: fake, env: {}, platform: 'linux' }), 'bundled');
  assert.deepEqual(set.sort(), ['A', 'SYS']);
  assert.equal(configureTrust({ tls: { systemCertificates: false } }, { tlsModule: fake, env: {}, platform: 'win32' }), 'bundled');
});

test('collector integrity: a modified script is refused', () => {
  const dir = temp();
  const path = join(dir, 'c.ps1');
  writeFileSync(path, embeddedCollector());
  assert.equal(assertCollectorIntact(path), path);
  writeFileSync(path, `${embeddedCollector().toString()}\nInvoke-Expression 'evil'`);
  assert.throws(() => assertCollectorIntact(path), { code: 'COLLECTOR_TAMPERED' });
  assert.throws(() => assertCollectorIntact(join(dir, 'missing.ps1')), { code: 'COLLECTOR_MISSING' });
});

test('lock: one agent process at a time, a stale lock is taken over', () => {
  const file = join(temp(), 'agent.lock');
  const release = acquireLock(file);
  assert.ok(release);
  assert.equal(acquireLock(file), null);
  assert.ok(acquireLock(file, { staleMs: 1, now: () => Date.now() + 10 }), 'stale lock taken over');
  release();
});

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// The scheduled task's run, end to end against the stand-in

test('tick: enrolls with the pending token under its own identity, deletes the token, says it is alive, collects', async () => {
  const { configFile, config, files } = setup();
  const humely = fakeHumely();
  writeFileSync(files.pendingTokenFile, TOKEN);
  const result = await tick({ configFile, log: silent, deps: depsFor(humely) });
  assert.equal(result.collected, true);
  assert.equal(humely.seen.enroll.length, 1);
  assert.deepEqual([humely.seen.enroll[0].hostname, humely.seen.enroll[0].machineId], ['SRV-01', 'f'.repeat(64)]);
  assert.ok(!existsSync(files.pendingTokenFile), 'the token is gone from the disk');
  assert.equal(statSync(config.credentialFile).mode & 0o077, 0, 'credential readable by its owner only');
  const credential = JSON.parse(readFileSync(config.credentialFile, 'utf8'));
  assert.ok(credential.privateKey && credential.createdAt && !credential.secret);
  const state = readState(files.stateFile);
  assert.equal(state.enrollment.status, 'ENROLLED');
  assert.equal(state.lastHeartbeatOk, true);
  assert.ok(state.lastSuccessAt);
  assert.ok(humely.seen.complete === 1 && humely.seen.chunks >= 1);
  // Next hour: alive, not due, no second enrollment, no second collection.
  const again = await tick({ configFile, log: silent, deps: depsFor(humely) });
  assert.deepEqual([again.collected, again.reason, humely.seen.enroll.length, humely.seen.complete], [false, 'RECENT', 1, 1]);
});

test('tick: a spent or refused token is deleted and the reason recorded; a network failure keeps it for the next hour', async () => {
  for (const [code, kept] of [['ENROLLMENT_KEY_EXPIRED', false], ['ENROLLMENT_KEY_EXHAUSTED', false], ['AGENT_UNAUTHORIZED', false], ['AGENT_LIMIT', true]]) {
    const { configFile, files } = setup();
    writeFileSync(files.pendingTokenFile, TOKEN);
    const humely = fakeHumely({ enrollError: { status: code === 'AGENT_LIMIT' ? 409 : 401, code } });
    await assert.rejects(tick({ configFile, log: silent, deps: depsFor(humely) }), { code });
    assert.equal(existsSync(files.pendingTokenFile), kept, code);
    assert.equal(readState(files.stateFile).enrollment.errorCode, code);
  }
  const { configFile, files } = setup();
  writeFileSync(files.pendingTokenFile, TOKEN);
  const offline = { clientOptions: { fetchImpl: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); }, sleep: async () => {}, maxAttempts: 1 }, machineIdentity: async () => ({}) };
  await assert.rejects(tick({ configFile, log: silent, deps: offline }), { code: 'NETWORK' });
  assert.ok(existsSync(files.pendingTokenFile));
  assert.equal(readState(files.stateFile).enrollment.status, 'RETRYING');
});

test('tick: a failed collection stays visible in Humely: every hourly heartbeat repeats its code until a collection succeeds', async () => {
  const { configFile, files } = setup();
  const humely = fakeHumely();
  writeFileSync(files.pendingTokenFile, TOKEN);
  const failing = () => async () => { throw new AgentError('AD_UNREACHABLE'); };
  await assert.rejects(tick({ configFile, log: silent, deps: depsFor(humely, { collectorFor: failing }) }), { code: 'AD_UNREACHABLE' });
  const hourLater = await tick({ configFile, log: silent, deps: depsFor(humely, { now: () => new Date(Date.now() + 3_600_000) }) });
  assert.equal(hourLater.reason, 'RETRY_LATER');
  assert.equal(humely.seen.heartbeatBodies.at(-1).lastError, 'AD_UNREACHABLE');
  const later = await tick({ configFile, log: silent, deps: depsFor(humely, { now: () => new Date(Date.now() + 3 * 3_600_000) }) });
  assert.equal(later.collected, true);
  const next = await tick({ configFile, log: silent, deps: depsFor(humely, { now: () => new Date(Date.now() + 4 * 3_600_000) }) });
  assert.equal(next.collected, false);
  assert.equal(humely.seen.heartbeatBodies.at(-1).lastError, null);
});

test('tick: another agent collecting is not an error; a revoked agent says so', async () => {
  const { configFile, files } = setup();
  const humely = fakeHumely({ startRunStatus: 409 });
  writeFileSync(files.pendingTokenFile, TOKEN);
  const result = await tick({ configFile, log: silent, deps: depsFor(humely) });
  assert.equal(result.reason, 'ANOTHER_AGENT_COLLECTING');
  for (const agent of humely.agents.values()) agent.status = 'REVOKED';
  await assert.rejects(tick({ configFile, log: silent, deps: depsFor(humely) }), { code: 'AGENT_REVOKED' });
  assert.equal(readState(files.stateFile).revoked, true);
  const report = await status({ configFile, deps: { platform: 'linux' } });
  assert.deepEqual([report.code, report.exitCode], ['AGENT_REVOKED', EXIT.AGENT_REVOKED]);
});

test('tick: the key is rotated when due (and a protocol 1 secret replaced); Humely then knows only the new public key', async () => {
  const { configFile, config, files } = setup();
  const humely = fakeHumely();
  writeFileSync(files.pendingTokenFile, TOKEN);
  await tick({ configFile, log: silent, deps: depsFor(humely) });
  const before = JSON.parse(readFileSync(config.credentialFile, 'utf8'));
  writeFileSync(config.credentialFile, JSON.stringify({ ...before, createdAt: '2020-01-01T00:00:00Z' }), { mode: 0o600 });
  await tick({ configFile, log: silent, deps: { ...depsFor(humely), skipCollect: true } });
  const after = JSON.parse(readFileSync(config.credentialFile, 'utf8'));
  assert.equal(humely.seen.rotate, 1);
  assert.notEqual(after.privateKey, before.privateKey);
  assert.equal(after.agentId, before.agentId);
  assert.ok(!existsSync(`${config.credentialFile}.next`));
  // The new key works for the next request.
  await tick({ configFile, log: silent, deps: { ...depsFor(humely), skipCollect: true } });
  assert.equal(readState(files.stateFile).lastHeartbeatOk, true);
});

test('tick: an interrupted rotation is settled at the next start, whichever key Humely accepted', async () => {
  const { configFile, config, files } = setup();
  const humely = fakeHumely();
  writeFileSync(files.pendingTokenFile, TOKEN);
  await tick({ configFile, log: silent, deps: depsFor(humely) });
  // A ".next" key Humely never heard of: discarded, the current key keeps working.
  const stray = generateKeyPairSync('ed25519').privateKey.export({ format: 'pem', type: 'pkcs8' });
  const current = JSON.parse(readFileSync(config.credentialFile, 'utf8'));
  writeFileSync(`${config.credentialFile}.next`, JSON.stringify({ agentId: current.agentId, privateKey: stray }), { mode: 0o600 });
  await tick({ configFile, log: silent, deps: { ...depsFor(humely), skipCollect: true } });
  assert.ok(!existsSync(`${config.credentialFile}.next`));
  assert.equal(JSON.parse(readFileSync(config.credentialFile, 'utf8')).privateKey, current.privateKey);
});

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// install / uninstall / update, on a temporary "Windows" tree with every system call replaced

function windowsSandbox(humely, extra = {}) {
  const root = temp();
  const env = { ProgramFiles: join(root, 'Program Files'), ProgramW6432: join(root, 'Program Files'), ProgramData: join(root, 'ProgramData'), SystemRoot: 'C:\\Windows' };
  const pkg = join(root, 'package');
  mkdirSync(pkg);
  const exe = join(pkg, 'HumelySentinelAgent.exe');
  writeFileSync(exe, 'binary');
  const layout = windowsLayout(env);
  const calls = { restrict: 0, register: [], start: 0, removed: [] };
  const deps = {
    platform: 'win32', env, execPath: exe, isElevated: async () => true, legacyTaskInfo: async () => ({ present: false }), installedVersion: () => AGENT_VERSION, sleep: async () => {},
    machineContext: async () => ({ partOfDomain: true, domainRole: 3, build: 20348 }), taskInfo: async () => ({ present: false }),
    restrictDataDir: async () => { calls.restrict += 1; },
    registerTask: async (task) => { calls.register.push(task); },
    removeTask: async (task) => { calls.removed.push(task ?? {}); },
    // The task runs `tick` as the agent's identity: here, in-process, against the stand-in.
    startTask: async () => {
      calls.start += 1;
      await tick({ configFile: layout.configFile, log: silent, deps: { ...depsFor(humely), skipCollect: true } }).catch(() => {});
    },
    ...extra,
  };
  return { root, env, pkg, exe, layout, calls, deps };
}

test('install: places the files, protects the data, registers the task, and succeeds only once Humely confirmed', async () => {
  const humely = fakeHumely();
  const box = windowsSandbox(humely);
  writeFileSync(join(box.pkg, 'humely-deployment.json'), JSON.stringify({ schema: 1, apiUrl: 'http://127.0.0.1:9', enrollmentToken: TOKEN, runAs: { mode: 'gMSA', account: 'CORP\\svc-humely$' }, schedule: { intervalHours: 12 } }));
  const result = await install({ args: { wait: 5, interactive: false }, log: silent, deps: box.deps });
  assert.equal(result.exitCode, EXIT.OK);
  assert.ok(existsSync(box.layout.exe) && existsSync(box.layout.collector));
  assert.equal(readFileSync(box.layout.collector).toString(), embeddedCollector().toString());
  const config = JSON.parse(readFileSync(box.layout.configFile, 'utf8'));
  assert.deepEqual([config.runAs, config.schedule.intervalHours, config.collector.mode], [{ mode: 'gMSA', account: 'CORP\\svc-humely$' }, 12, 'powershell']);
  assert.ok(!JSON.stringify(config).includes('hse_'), 'the token is not kept in the configuration');
  assert.equal(box.calls.restrict, 1);
  assert.equal(box.calls.register[0].runAs.account, 'CORP\\svc-humely$');
  assert.ok(!existsSync(dataFiles(box.layout.configFile).pendingTokenFile));
  assert.equal(humely.seen.enroll.length, 1);

  // Idempotent: the same package again keeps the identity (no second agent in Humely).
  const again = await install({ args: { wait: 5, interactive: false }, log: silent, deps: box.deps });
  assert.equal(again.exitCode, EXIT.OK);
  assert.equal(humely.seen.enroll.length, 1);
  assert.equal(box.calls.register.length, 2);

  // --reenroll: a new identity.
  await install({ args: { wait: 5, interactive: false, reenroll: true }, log: silent, deps: box.deps });
  assert.equal(humely.seen.enroll.length, 2);
});

test('install: refuses without administrator rights, a downgrade, or a token-less first installation', async () => {
  const humely = fakeHumely();
  const box = windowsSandbox(humely);
  writeFileSync(join(box.pkg, 'humely-deployment.json'), JSON.stringify({ schema: 1, apiUrl: 'http://127.0.0.1:9', runAs: { mode: 'NetworkService' } }));
  await assert.rejects(install({ args: { interactive: false }, log: silent, deps: { ...box.deps, isElevated: async () => false } }), { code: 'ADMIN_REQUIRED' });
  await assert.rejects(install({ args: { interactive: false }, log: silent, deps: { ...box.deps, platform: 'linux' } }), { code: 'UNSUPPORTED_PLATFORM' });
  await assert.rejects(install({ args: { interactive: false, wait: 0 }, log: silent, deps: box.deps }), { code: 'NO_TOKEN' });
  mkdirSync(box.layout.installDir, { recursive: true });
  writeFileSync(box.layout.exe, 'newer');
  await assert.rejects(install({ args: { interactive: false, wait: 0 }, log: silent, deps: { ...box.deps, installedVersion: () => '99.0.0' } }), { code: 'UPDATE_DOWNGRADE' });
});

test('install: an enrollment refused by Humely is reported with its own code, not as success', async () => {
  const humely = fakeHumely({ enrollError: { status: 401, code: 'ENROLLMENT_KEY_EXHAUSTED' } });
  const box = windowsSandbox(humely);
  writeFileSync(join(box.pkg, 'humely-deployment.json'), JSON.stringify({ schema: 1, apiUrl: 'http://127.0.0.1:9', enrollmentToken: TOKEN }));
  await assert.rejects(install({ args: { wait: 5, interactive: false }, log: silent, deps: box.deps }), { code: 'ENROLLMENT_KEY_EXHAUSTED' });
});

test('install: a confirmation that never comes ends in a timeout, not a success', async () => {
  const stateFile = join(temp(), 'state.json');
  await assert.rejects(waitForConfirmation({ stateFile, since: Date.now(), waitSeconds: 0.01, needEnroll: true, sleep: async () => {} }), { code: 'INSTALL_TIMEOUT' });
});

test('install: an installation made by hand before 1.2.0 keeps its gMSA, its identity and loses its old task', async () => {
  const humely = fakeHumely();
  const box = windowsSandbox(humely, { legacyTaskInfo: async () => ({ present: true, userId: 'CORP\\svc-old$' }) });
  mkdirSync(box.layout.dataDir, { recursive: true });
  writeFileSync(box.layout.configFile, JSON.stringify({ apiUrl: 'http://127.0.0.1:9', credentialFile: box.layout.credentialFile, collector: { mode: 'powershell' } }));
  writeFileSync(box.layout.credentialFile, JSON.stringify({ agentId: 'legacy', secret: 'x' }), { mode: 0o600 });
  const result = await install({ args: { wait: 0, interactive: false }, log: silent, deps: { ...box.deps, startTask: async () => {} } });
  assert.equal(result.exitCode, EXIT.OK);
  assert.equal(box.calls.register[0].runAs.account, 'CORP\\svc-old$');
  assert.equal(JSON.parse(readFileSync(box.layout.credentialFile, 'utf8')).agentId, 'legacy', 'identity kept');
  assert.ok(box.calls.removed.some((t) => t.name === 'Humely Sentinel'));
});

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Single-file installer: the deployment appended to the executable by Humely's server

const DEPLOYMENT = { schema: 1, organization: 'Org', connection: 'corp.example', apiUrl: 'http://127.0.0.1:9', enrollmentToken: TOKEN, expiresAt: '2026-12-31T00:00:00.000Z', maxMachines: 2, deploymentMode: 'INTUNE', runAs: { mode: 'NetworkService' } };
function singleFileInstaller(dir, agentBytes = Buffer.from('MZ-agent-bytes-'.repeat(1000))) {
  const file = join(dir, 'HumelySentinelSetup-1.2.0.exe');
  writeFileSync(file, Buffer.concat([agentBytes, installerTrailer(JSON.stringify(DEPLOYMENT))]));
  return { file, agentBytes };
}

test('installer: the deployment is read from the end of the executable; a plain agent has none; a damaged one is refused', () => {
  const dir = temp();
  const { file, agentBytes } = singleFileInstaller(dir);
  const embedded = readEmbeddedDeployment(file);
  assert.equal(embedded.agentLength, agentBytes.length);
  assert.deepEqual(JSON.parse(embedded.text), DEPLOYMENT);
  writeFileSync(join(dir, 'plain.exe'), agentBytes);
  assert.equal(readEmbeddedDeployment(join(dir, 'plain.exe')), null);
  assert.equal(readEmbeddedDeployment(join(dir, 'missing.exe')), null);
  const damaged = readFileSync(file);
  damaged.writeUInt32LE(10 ** 9, damaged.length - TRAILER_SIZE);
  writeFileSync(join(dir, 'damaged.exe'), damaged);
  assert.throws(() => readEmbeddedDeployment(join(dir, 'damaged.exe')), { code: 'DEPLOYMENT_INVALID' });
  copyPrefix(file, join(dir, 'copy.exe'), embedded.agentLength);
  assert.ok(readFileSync(join(dir, 'copy.exe')).equals(agentBytes));
});

test('installer: /quiet and the usual silent switches mean a silent install; anything else is parsed as usual', () => {
  for (const flag of ['/quiet', '/Q', '/S', '/silent', '--quiet', '/qn']) assert.deepEqual(installerArgs([flag]), ['install', '--no-prompt'], flag);
  assert.equal(installerArgs([]), null);
  assert.equal(installerArgs(['install']), null);
  assert.equal(installerArgs(['/quiet', 'status']), null);
  assert.deepEqual(parseArgs(['install', '--pause']), { command: 'install', pause: true });
});

test('installer: installs from the embedded deployment; Program Files gets the agent alone, never the token', async () => {
  const humely = fakeHumely();
  const box = windowsSandbox(humely);
  const { file, agentBytes } = singleFileInstaller(box.pkg);
  const deps = { ...box.deps, execPath: file };
  const result = await install({ args: { wait: 5, interactive: false }, log: silent, deps });
  assert.equal(result.exitCode, EXIT.OK);
  assert.ok(readFileSync(box.layout.exe).equals(agentBytes), 'installed executable = the agent, byte for byte');
  assert.ok(!readFileSync(box.layout.exe).includes(TOKEN));
  assert.equal(JSON.parse(readFileSync(box.layout.configFile, 'utf8')).apiUrl, 'http://127.0.0.1:9');
  assert.equal(humely.seen.enroll.length, 1);
  // Next boot (GPO start-up script): already installed, same version, heard recently: nothing is redone, nothing is waited for.
  const again = await install({ args: { wait: 5, interactive: false }, log: silent, deps: { ...deps, taskInfo: async () => ({ present: true }) } });
  assert.deepEqual([again.exitCode, again.alreadyInstalled], [EXIT.OK, true]);
  assert.equal(box.calls.register.length, 1);
  assert.equal(humely.seen.enroll.length, 1);
});

test('upgrade: a newer installer over an agent whose collection failed keeps the identity, replaces the program and retries at once', async () => {
  const humely = fakeHumely();
  const box = windowsSandbox(humely);
  const { file, agentBytes } = singleFileInstaller(box.pkg);
  const deps = { ...box.deps, execPath: file };
  await install({ args: { wait: 5, interactive: false }, log: silent, deps });
  const { stateFile } = dataFiles(box.layout.configFile);
  writeFileSync(box.layout.exe, 'previous version');
  writeState(stateFile, { lastAttemptAt: new Date().toISOString(), lastSuccessAt: null, lastErrorCode: 'AD_READ_FAILED' });
  assert.equal(collectionDue({ state: readState(stateFile) }).reason, 'RETRY_LATER');

  const result = await install({ args: { wait: 5, interactive: false }, log: silent, deps: { ...deps, installedVersion: () => '1.2.0', taskInfo: async () => ({ present: true }) } });
  assert.equal(result.exitCode, EXIT.OK);
  assert.ok(readFileSync(box.layout.exe).equals(agentBytes), 'the program was replaced');
  assert.equal(humely.seen.enroll.length, 1, 'no second identity, no use of the key');
  assert.notEqual(collectionDue({ state: readState(stateFile) }).reason, 'RETRY_LATER');
  assert.ok(!existsSync(`${box.layout.exe}.old`), 'the installer removed the replaced program itself');
});

test('a replaced program the task cannot delete (Program Files, NETWORK SERVICE) never stops the agent', () => {
  const events = [];
  const log = { info: (event, data) => events.push([event, data]), warn() {}, error() {} };
  const denied = () => { throw Object.assign(new Error('denied'), { code: 'EPERM' }); };
  assert.equal(cleanupOldExecutable(log, join(temp(), 'HumelySentinelAgent.exe'), denied), false);
  assert.deepEqual(events, [['old_executable_kept', { code: 'EPERM' }]]);
  assert.equal(cleanupOldExecutable(log, join(temp(), 'HumelySentinelAgent.exe')), true);
});

test('a run stopped before reaching Humely is logged and recorded; the installer and status report it at once', async () => {
  const humely = fakeHumely();
  const box = windowsSandbox(humely);
  writeFileSync(join(box.pkg, 'humely-deployment.json'), JSON.stringify({ schema: 1, apiUrl: 'http://127.0.0.1:9', enrollmentToken: TOKEN }));
  await install({ args: { wait: 5, interactive: false }, log: silent, deps: box.deps });
  const files = dataFiles(box.layout.configFile);
  writeState(files.stateFile, { lastHeartbeatAt: new Date(Date.now() - 3_600_000).toISOString() });
  const since = Date.now();
  const held = acquireLock(files.lockFile);
  const errors = [];
  const log = { info() {}, warn() {}, error: (event, data) => errors.push([event, data.code]) };
  await assert.rejects(tick({ configFile: box.layout.configFile, log, deps: {} }), { code: 'BUSY' });
  held();
  assert.deepEqual(errors, [['tick_failed', 'BUSY']]);
  assert.equal(readState(files.stateFile).lastTickError.code, 'BUSY');
  const report = await status({ configFile: box.layout.configFile, deps: { taskInfo: async () => ({ present: true }) } });
  assert.equal(report.code, 'BUSY');
  await assert.rejects(waitForConfirmation({ stateFile: files.stateFile, since, waitSeconds: 5, needEnroll: false, sleep: async () => {} }), { code: 'BUSY' });
});

test('collector failure detail: the step, type and HRESULT only; a message or a name never gets through', () => {
  assert.equal(collectorFailureDetail('HUMELY_DETAIL:step=accounts;type=DirectoryServicesCOMException;hresult=0x80072020\r\nHUMELY_ERROR:AD_READ_FAILED\r\n'), 'step=accounts;type=DirectoryServicesCOMException;hresult=0x80072020');
  for (const text of ['HUMELY_DETAIL:step=accounts;type=X;hresult=0x80072020 CN=Admin,DC=lab', 'HUMELY_DETAIL:CN=Admin,DC=lab', 'HUMELY_ERROR:AD_READ_FAILED', '']) assert.equal(collectorFailureDetail(text), null);
});

test('installer: a machine outside the domain is refused before anything is written', async () => {
  const box = windowsSandbox(fakeHumely());
  const { file } = singleFileInstaller(box.pkg);
  await assert.rejects(install({ args: { interactive: false }, log: silent, deps: { ...box.deps, execPath: file, machineContext: async () => ({ partOfDomain: false, domainRole: 0, build: 22631 }) } }), { code: 'NOT_DOMAIN_JOINED' });
  assert.ok(!existsSync(box.layout.installDir) && !existsSync(box.layout.dataDir));
});

test('installer: a new machine Humely refuses for good (token used up, agent limit) is left clean, its logs kept', async () => {
  for (const [status, code] of [[401, 'ENROLLMENT_KEY_EXHAUSTED'], [409, 'AGENT_LIMIT']]) {
    const box = windowsSandbox(fakeHumely({ enrollError: { status, code } }));
    const { file } = singleFileInstaller(box.pkg);
    await assert.rejects(install({ args: { wait: 5, interactive: false }, log: silent, deps: { ...box.deps, execPath: file } }), { code });
    assert.ok(!existsSync(box.layout.installDir), `${code}: program removed`);
    assert.ok(!existsSync(box.layout.configFile) && !existsSync(dataFiles(box.layout.configFile).pendingTokenFile), `${code}: configuration and token removed`);
    assert.ok(box.calls.removed.length >= 1, `${code}: task removed`);
  }
  // Humely unreachable: everything stays, the task retries every hour with the token kept.
  const box = windowsSandbox(fakeHumely());
  const { file } = singleFileInstaller(box.pkg);
  const offline = { ...box.deps, execPath: file, startTask: async () => {} };
  await assert.rejects(install({ args: { wait: 0.05, interactive: false }, log: silent, deps: offline }), { code: 'INSTALL_TIMEOUT' });
  assert.ok(existsSync(box.layout.exe) && existsSync(dataFiles(box.layout.configFile).pendingTokenFile));
});

test('uninstall: the task ends the identity in Humely, then the task, data and program are removed', async () => {
  const humely = fakeHumely();
  const box = windowsSandbox(humely);
  writeFileSync(join(box.pkg, 'humely-deployment.json'), JSON.stringify({ schema: 1, apiUrl: 'http://127.0.0.1:9', enrollmentToken: TOKEN }));
  await install({ args: { wait: 5, interactive: false }, log: silent, deps: box.deps });
  const result = await uninstall({ args: { wait: 5 }, log: silent, deps: { ...box.deps, noSpawn: true } });
  assert.equal(humely.seen.deregister, 1);
  assert.equal(result.deregistered, false, 'state deleted with the data; deregistration counted on the stand-in');
  assert.ok(!existsSync(box.layout.dataDir) && !existsSync(box.layout.installDir));
  assert.ok(box.calls.removed.length >= 2);
});

test('update: only a signed, newer release replaces the executable; anything else changes nothing', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const releaseKeys = [{ id: 't', publicKey: publicKey.export({ format: 'der', type: 'spki' }).toString('base64') }];
  const box = windowsSandbox(fakeHumely());
  mkdirSync(box.layout.installDir, { recursive: true });
  writeFileSync(box.layout.exe, 'old');
  const make = (version, exeBytes, signer = privateKey) => {
    const dir = temp();
    writeFileSync(join(dir, 'HumelySentinelAgent.exe'), exeBytes);
    const manifest = Buffer.from(JSON.stringify({ product: 'humely-sentinel-agent', version, files: [{ name: 'HumelySentinelAgent.exe', sha256: sha256(Buffer.from(exeBytes)) }] }));
    writeFileSync(join(dir, 'manifest.json'), manifest);
    writeFileSync(join(dir, 'manifest.sig'), sign(null, manifest, signer).toString('base64'));
    return dir;
  };
  let repaired = 0;
  const deps = { ...box.deps, releaseKeys, runInstalled: async () => { repaired += 1; return 0; } };
  await assert.rejects(update({ args: { package: make('1.0.0', 'older') }, log: silent, deps }), { code: 'UPDATE_DOWNGRADE' });
  await assert.rejects(update({ args: { package: make('9.0.0', 'x', generateKeyPairSync('ed25519').privateKey) }, log: silent, deps }), { code: 'UPDATE_SIGNATURE_INVALID' });
  const tampered = make('9.0.0', 'good');
  writeFileSync(join(tampered, 'HumelySentinelAgent.exe'), 'evil');
  await assert.rejects(update({ args: { package: tampered }, log: silent, deps }), { code: 'UPDATE_HASH_MISMATCH' });
  assert.equal(readFileSync(box.layout.exe, 'utf8'), 'old');
  const result = await update({ args: { package: make('9.0.0', 'new') }, log: silent, deps });
  assert.equal(result.to, '9.0.0');
  assert.equal(readFileSync(box.layout.exe, 'utf8'), 'new');
  assert.equal(repaired, 1);
  // The new version fails to install itself: the previous one is put back.
  writeFileSync(box.layout.exe, 'old');
  await assert.rejects(update({ args: { package: make('9.1.0', 'broken') }, log: silent, deps: { ...deps, runInstalled: async () => 3 } }), { code: 'UPDATE_INVALID' });
  assert.equal(readFileSync(box.layout.exe, 'utf8'), 'old');
});

test('diagnose: a report without any secret, that says what is wrong', async () => {
  const { configFile, files } = setup();
  const humely = fakeHumely();
  writeFileSync(files.pendingTokenFile, TOKEN);
  await tick({ configFile, log: silent, deps: depsFor(humely) });
  const report = await diagnose({ configFile, deps: { platform: 'linux', lookup: async () => ({ address: '127.0.0.1' }), fetch: async () => ({ ok: true, status: 200, headers: { get: () => new Date(Date.now() - 600_000).toUTCString() } }), clientOptions: { fetchImpl: humely.fetchImpl, maxAttempts: 1, sleep: async () => {} } } });
  const text = JSON.stringify(report);
  assert.ok(!/hse_|PRIVATE KEY|privateKey"/.test(text), text);
  assert.equal(report.checks.find((c) => c.id === 'clock').status, 'fail', 'a 10-minute skew is detected');
  assert.equal(report.checks.find((c) => c.id === 'identity').status, 'ok');
  assert.equal(report.summary, 'FAIL');
  const missing = await diagnose({ configFile: join(temp(), 'none.json'), deps: { platform: 'linux' } });
  assert.equal(missing.checks.find((c) => c.id === 'config').status, 'fail');
});

test('cleanup of temporary directories', () => {
  for (const name of readdirSync(tmpdir()).filter((n) => n.startsWith('hsa-'))) rmSync(join(tmpdir(), name), { recursive: true, force: true });
});
