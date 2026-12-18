// The single executable application, run for real: agents/ad-agent/dist/linux-x64/humely-sentinel-agent (the same bundle and SEA packaging as
// HumelySentinelAgent.exe, injected into the Linux runtime), in a Debian container WITHOUT Node.js, as an unprivileged user, against the throw-away API.
// What it cannot show: Windows-only parts (DPAPI, ACLs, scheduled task, PowerShell collector); the fixture collector stands in for the directory.
//   node scripts/build.mjs (in agents/ad-agent), then: API_URL=http://127.0.0.1:3901/api/v1 node docs/security-audit/evidence/verify-agent-executable.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, chownSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const BINARY = join(ROOT, 'agents', 'ad-agent', 'dist', 'linux-x64', 'humely-sentinel-agent');
const FIXTURE = join(ROOT, 'agents', 'ad-agent', 'test', 'fixture.json');
const API = process.env.API_URL ?? 'http://127.0.0.1:3901/api/v1';
const sqlRow = (query) => execFileSync('docker', ['exec', 'humely-audit-pg', 'psql', '-U', 'postgres', '-d', 'audit', '-tAc', query]).toString().trim();
const VERSION = JSON.parse(readFileSync(new URL('../../../agents/ad-agent/package.json', import.meta.url), 'utf8')).version;
const results = [];
const check = (ok, label) => { results.push(ok); console.log(`${ok ? '✓' : '✗'} ${label}`); };
const call = async (path, init = {}, token) => {
  for (;;) {
    const request = () => fetch(`${API}${path}`, { ...init, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } });
    // A pooled keep-alive connection left idle during a long docker exec may be closed by the API just as it is reused: one retry, on that error only.
    const response = await request().catch((error) => (error?.cause?.code === 'UND_ERR_SOCKET' ? request() : Promise.reject(error)));
    if (response.status === 429) { await new Promise((d) => setTimeout(d, (Number(response.headers.get('retry-after')) || 10) * 1000)); continue; }
    return { status: response.status, body: await response.json().catch(() => null) };
  }
};
const post = (path, body, token) => call(path, { method: 'POST', body: JSON.stringify(body) }, token);

if (!existsSync(BINARY)) throw new Error(`build the agent first: ${BINARY}`);
const work = mkdtempSync(join(tmpdir(), 'sea-e2e-'));
chmodSync(work, 0o755);

/** One machine: its own data directory, owned by uid 1000, and its own machine id. */
function machine(name, apiUrl = 'http://127.0.0.1:3901') {
  const data = join(work, name);
  mkdirSync(data);
  writeFileSync(join(data, 'config.json'), JSON.stringify({ apiUrl, credentialFile: '/data/credential.json', collector: { mode: 'fixture', path: '/fixture/fixture.json' } }));
  writeFileSync(join(work, `${name}.machine-id`), `${name.padEnd(32, '0').slice(0, 32)}\n`);
  for (const path of [data, join(data, 'config.json')]) chownSync(path, 1000, 1000);
  const runWith = (mounts, ...args) => {
    const result = spawnSync('docker', ['run', '--rm', '--network', 'host', '--user', '1000:1000', '--hostname', name, '-e', 'HUMELY_SENTINEL_CONFIG=/data/config.json',
      ...mounts, '-v', `${BINARY}:/opt/agent:ro`, '-v', `${FIXTURE}:/fixture/fixture.json:ro`, '-v', `${data}:/data`, '-v', `${join(work, `${name}.machine-id`)}:/etc/machine-id:ro`,
      'debian:trixie-slim', '/opt/agent', ...args], { encoding: 'utf8' });
    return { code: result.status, out: `${result.stdout}${result.stderr}` };
  };
  const run = (...args) => runWith([], ...args);
  const setToken = (token) => {
    writeFileSync(join(data, 'enrollment.token'), token, { mode: 0o600 });
    chownSync(join(data, 'enrollment.token'), 1000, 1000);
  };
  return { data, run, runWith, setToken };
}

try {
  const stamp = Date.now();
  const owner = (await post('/auth/signup', { name: 'Exe', organizationName: `SEA ${stamp}`, email: `sea-${stamp}@example.com`, password: 'password123' })).body.accessToken;
  const connection = (await post('/sentinel/connections/ad', { label: 'corp.example' }, owner)).body;
  const key = (await post(`/sentinel/connections/${connection.id}/enrollment-keys`, { label: 'E2E', maxUses: 2, ttlHours: 1, mode: 'SCRIPT' }, owner)).body;

  const node = spawnSync('docker', ['run', '--rm', 'debian:trixie-slim', 'sh', '-c', 'command -v node || echo none'], { encoding: 'utf8' }).stdout.trim();
  check(node === 'none', 'the container has no Node.js');
  const m1 = machine('SRV-LINUX-01');
  const version = m1.run('version');
  check(version.code === 0 && version.out.trim() === VERSION, `the executable runs on its own (version ${version.out.trim()})`);
  check(m1.run('install').code === 8, 'install is refused outside Windows, with its exit code (8)');

  // First scheduled run: enrollment from the pending token, heartbeat, collection.
  m1.setToken(key.enrollmentToken);
  const first = m1.run('tick');
  check(first.code === 0, `first run: exit 0 (${first.out.trim().slice(0, 200)})`);
  check(!existsSync(join(m1.data, 'enrollment.token')), 'the token is deleted after use');
  check((statSync(join(m1.data, 'credential.json')).mode & 0o077) === 0, 'the identity file is readable by the agent account only');
  const agent = sqlRow(`select id || '|' || status || '|' || coalesce(hostname,'') || '|' || length(coalesce(machine_id_hash,'')) || '|' || agent_version from sentinel_agents where connection_id = '${connection.id}'`).split('|');
  check(agent[1] === 'ACTIVE' && agent[2] === 'SRV-LINUX-01' && agent[3] === '64' && agent[4] === VERSION, `Humely sees the agent with its machine and version (${agent.slice(1).join(', ')})`);
  let runStatus = '';
  for (let i = 0; i < 30 && !/SUCCEEDED|PARTIAL|FAILED/.test(runStatus); i += 1) {
    runStatus = sqlRow(`select status || ':' || coalesce(error_code,'') from sentinel_sync_runs where connection_id = '${connection.id}' order by created_at desc limit 1`);
    await new Promise((d) => setTimeout(d, 1000));
  }
  check(/SUCCEEDED|PARTIAL/.test(runStatus), `the collection reached Humely and was processed (${runStatus})`);
  const status = m1.run('status', '--json');
  const report = JSON.parse(status.out);
  check(status.code === 0 && report.code === 'OK' && report.enrolled && report.agentId === agent[0] && report.lastSuccessAt, 'status: enrolled, alive, last collection known (exit 0)');

  // After an upgrade, the replaced program (.old) sits beside the executable in a folder the agent's account cannot write (Program Files): the run
  // must still reach Humely. Agents 1.2.0 and 1.2.1 stopped there, silently, before their heartbeat.
  const oldFile = join(work, 'agent.old');
  writeFileSync(oldFile, 'previous version');
  const beforeOld = sqlRow(`select last_seen_at from sentinel_agents where id = '${agent[0]}'`);
  const withOld = m1.runWith(['-v', `${oldFile}:/opt/agent.old:ro`], 'tick');
  check(withOld.code === 0 && sqlRow(`select last_seen_at from sentinel_agents where id = '${agent[0]}'`) !== beforeOld, `a replaced program it cannot delete does not stop the run: heartbeat received (exit ${withOld.code})`);
  const oldLogs = readdirSync(join(m1.data, 'logs')).map((n) => readFileSync(join(m1.data, 'logs', n), 'utf8')).join('\n');
  check(/"event":"old_executable_kept"/.test(oldLogs), 'and says so in its log');

  // A run that stops before reaching Humely (here: another run holds the lock) leaves its reason in the log and in status.
  writeFileSync(join(m1.data, 'agent.lock'), JSON.stringify({ pid: 1, at: new Date().toISOString() }));
  chownSync(join(m1.data, 'agent.lock'), 1000, 1000);
  const busy = m1.run('tick');
  const busyStatus = JSON.parse(m1.run('status', '--json').out);
  check(busy.code !== 0 && busyStatus.lastTickError?.code === 'BUSY' && busyStatus.code === 'BUSY' && /"event":"tick_failed"/.test(readdirSync(join(m1.data, 'logs')).map((n) => readFileSync(join(m1.data, 'logs', n), 'utf8')).join('\n')), `a run stopped early is in the log and in status (${busyStatus.code})`);
  rmSync(join(m1.data, 'agent.lock'), { force: true });

  // Next hour: alive, nothing collected twice.
  const runsBefore = sqlRow(`select count(*) from sentinel_sync_runs where connection_id = '${connection.id}'`);
  check(m1.run('tick').code === 0 && sqlRow(`select count(*) from sentinel_sync_runs where connection_id = '${connection.id}'`) === runsBefore, 'second run: alive, no second collection the same day');

  // A second machine on the same domain: enrolls, but does not read the directory again (the connection was collected minutes ago).
  const m2 = machine('SRV-LINUX-02');
  m2.setToken(key.enrollmentToken);
  check(m2.run('tick').code === 0 && sqlRow(`select count(*) from sentinel_sync_runs where connection_id = '${connection.id}'`) === runsBefore, 'a second agent on the same domain enrolls and does not collect the same day again');
  const m3 = machine('SRV-LINUX-03');
  m3.setToken(key.enrollmentToken);
  const third = m3.run('tick');
  check(third.code === 12 && /ENROLLMENT_KEY_EXHAUSTED/.test(third.out) && !existsSync(join(m3.data, 'enrollment.token')), `a third machine on a 2-machine key: exit 12, key used up, token removed (${third.code})`);
  const m3status = JSON.parse(m3.run('status', '--json').out);
  check(m3status.code === 'ENROLLMENT_KEY_EXHAUSTED', 'and status says why');

  // Diagnostic and logs: nothing secret.
  const diag = m1.run('diagnose', '--output', '/data/report.json');
  const diagText = readFileSync(join(m1.data, 'report.json'), 'utf8');
  check(/"summary"/.test(diagText) && JSON.parse(diagText).checks.find((c) => c.id === 'identity')?.status === 'ok', `diagnose: report written, identity accepted (exit ${diag.code})`);
  const logs = readdirSync(join(m1.data, 'logs')).map((name) => readFileSync(join(m1.data, 'logs', name), 'utf8')).join('\n');
  check(logs.includes('"event":"enrolled"') && !/hse_[A-Za-z0-9_-]{8}|PRIVATE KEY/.test(logs + diagText), 'logs and report are structured and hold neither token nor key');

  // Key rotation with the executable.
  const rotate = m1.run('rotate-key');
  check(rotate.code === 0 && sqlRow(`select key_rotated_at is not null from sentinel_agents where id = '${agent[0]}'`) === 't' && m1.run('heartbeat').code === 0, 'rotate-key: Humely holds the new public key and accepts it');

  // Errors with their exit codes.
  await call(`/sentinel/agents/${agent[0]}`, { method: 'DELETE' }, owner);
  const revoked = m1.run('tick');
  check(revoked.code === 14 && /AGENT_REVOKED/.test(revoked.out), `a revoked agent stops with exit 14 (${revoked.code})`);
  const offline = machine('SRV-OFFLINE', 'http://127.0.0.1:9');
  offline.setToken(key.enrollmentToken);
  const down = offline.run('tick');
  check(down.code === 20 && existsSync(join(offline.data, 'enrollment.token')), `Humely unreachable: exit 20, the token kept for the next attempt (${down.code})`);
  const broken = machine('SRV-BROKEN');
  writeFileSync(join(broken.data, 'config.json'), '{ not json');
  check(broken.run('status').code === 3, 'an unreadable configuration: exit 3');
  check(machine('SRV-EMPTY').run('heartbeat').code !== 0, 'a machine never enrolled cannot pretend to be alive');

  // Single-file installer: what the API appends to HumelySentinelAgent.exe, appended here to the Linux build of the same bundle.
  const setup = await fetch(`${API}/sentinel/connections/${connection.id}/deployment-installer`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${owner}` }, body: JSON.stringify({ label: 'Installateur', maxUses: 1, ttlHours: 1, mode: 'GPO' }) });
  const setupBytes = Buffer.from(await setup.arrayBuffer());
  const exeSize = statSync(join(ROOT, 'agents', 'ad-agent', 'dist', 'releases', VERSION, 'HumelySentinelAgent.exe')).size;
  check(setup.status === 200 && setupBytes.length > exeSize + 24, `the API builds the installer (${setup.status}, ${setupBytes.length} bytes)`);
  const installerBinary = join(work, 'setup-linux');
  writeFileSync(installerBinary, Buffer.concat([readFileSync(BINARY), setupBytes.subarray(exeSize)]), { mode: 0o755 });
  const setupRun = (...args) => {
    const result = spawnSync('docker', ['run', '--rm', '--network', 'none', '--user', '1000:1000', '-v', `${installerBinary}:/opt/HumelySentinelSetup:ro`, 'debian:trixie-slim', '/opt/HumelySentinelSetup', ...args], { encoding: 'utf8' });
    return { code: result.status, out: `${result.stdout}${result.stderr}` };
  };
  const setupVersion = setupRun('version');
  check(setupVersion.code === 0 && setupVersion.out.trim() === VERSION, 'with the configuration appended, the executable still runs');
  const info = setupRun('info', '--json');
  const summary = (() => { try { return JSON.parse(info.out); } catch { return null; } })();
  check(info.code === 0 && summary?.organization === `SEA ${stamp}` && summary.connection === 'corp.example' && summary.maxMachines === 1 && summary.deploymentMode === 'GPO' && summary.agentBytes === readFileSync(BINARY).length, `info reads the embedded configuration: organisation, connection, 1 machine (${info.out.trim().slice(0, 160)})`);
  check(!/hse_/.test(info.out) && !/hse_/.test(setupRun('info').out), 'info never prints the token');
  check(setupRun().code === 8 && setupRun('/quiet').code === 8, 'a double-click or /quiet outside Windows stops with exit 8, before touching anything');
  const plain = spawnSync('docker', ['run', '--rm', '--network', 'none', '-v', `${BINARY}:/opt/agent:ro`, 'debian:trixie-slim', '/opt/agent', 'info'], { encoding: 'utf8' });
  check(plain.status === 0 && /sans configuration de déploiement intégrée/.test(plain.stdout), 'the plain agent says it carries no deployment');
} finally {
  // Files written by the container's user: removed through a container as well.
  spawnSync('docker', ['run', '--rm', '-v', `${work}:/w`, 'debian:trixie-slim', 'sh', '-c', 'rm -rf /w/*']);
  rmSync(work, { recursive: true, force: true });
}

const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
