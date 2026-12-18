import { execFile, execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { AGENT_VERSION, runOnce } from './agent.mjs';
import { ApiError, assertSafeApiUrl } from './client.mjs';
import { collectorFor } from './collector.mjs';
import { AgentError, codeOf, describe, EXIT } from './errors.mjs';
import { embeddedCollector, isExecutable } from './embedded.mjs';
import { clientFor, enroll, recoverRotation, rotate, TOKEN_FORMAT } from './identity.mjs';
import { machineIdentity } from './machine.mjs';
import { configPath, dataFiles, EXE_NAME, LEGACY_TASK_NAME, windowsLayout } from './paths.mjs';
import { checkUpdate, compareVersions, verifyManifest } from './release.mjs';
import { collectionDue, rotationDue } from './schedule.mjs';
import { acquireLock, readState, writeState } from './state.mjs';
import { copyPrefix, readEmbeddedDeployment } from './installer.mjs';
import { isElevated, legacyTaskInfo, machineContext, registerTask, removeTask, resolveRunAs, restrictDataDir, startTask, taskInfo } from './windows.mjs';

/** Enrollment outcomes after which the token is of no further use: it is deleted from the disk. */
const TOKEN_SPENT = new Set(['AGENT_UNAUTHORIZED', 'ENROLLMENT_KEY_EXPIRED', 'ENROLLMENT_KEY_EXHAUSTED', 'ENROLLMENT_KEY_REVOKED', 'TOKEN_FORMAT', 'PUBLIC_KEY_REQUIRED']);

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Configuration

export function loadConfig(path) {
  if (!path || !existsSync(path)) throw new AgentError('CONFIG_MISSING');
  let config;
  try {
    config = JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    throw new AgentError('CONFIG_INVALID', 'config.json is not JSON');
  }
  if (!config?.apiUrl || !config.credentialFile) throw new AgentError('CONFIG_INVALID', 'apiUrl and credentialFile are required');
  try {
    assertSafeApiUrl(config.apiUrl);
  } catch {
    throw new AgentError('CONFIG_INVALID', 'apiUrl must use https');
  }
  return config;
}

/**
 * humely-deployment.json, made by Humely for one deployment: where to send, the enrollment token (short-lived, limited to a number of machines,
 * revocable), the identity to run as and the schedule. It holds no permanent secret: once the token has expired the file is harmless.
 */
export function parseDeployment(text) {
  let value;
  try {
    value = JSON.parse(String(text).replace(/^\uFEFF/, ''));
  } catch {
    throw new AgentError('DEPLOYMENT_INVALID', 'not JSON');
  }
  if (value?.schema !== 1 || typeof value.apiUrl !== 'string') throw new AgentError('DEPLOYMENT_INVALID', 'unknown schema');
  try {
    assertSafeApiUrl(value.apiUrl);
  } catch {
    throw new AgentError('DEPLOYMENT_INVALID', 'apiUrl must use https');
  }
  if (value.enrollmentToken !== undefined && !TOKEN_FORMAT.test(value.enrollmentToken)) throw new AgentError('DEPLOYMENT_INVALID', 'bad token format');
  resolveRunAs(value.runAs);
  return value;
}

/** The deployment to apply: --deployment, else the one built into this executable (single-file installer), else humely-deployment.json beside it. */
function findDeployment(args, self) {
  if (args.deployment) {
    if (!existsSync(args.deployment)) throw new AgentError('DEPLOYMENT_INVALID', 'deployment file not found');
    return { source: 'FILE', deployment: parseDeployment(readFileSync(args.deployment, 'utf8')) };
  }
  const embedded = readEmbeddedDeployment(self);
  if (embedded) return { source: 'EMBEDDED', deployment: parseDeployment(embedded.text), agentLength: embedded.agentLength };
  const found = [join(dirname(self), 'humely-deployment.json'), join(process.cwd(), 'humely-deployment.json')].find((path) => existsSync(path));
  return found ? { source: 'FILE', deployment: parseDeployment(readFileSync(found, 'utf8')) } : null;
}

/** What a single-file installer would enroll into, without its token: for `info`, and for an administrator wondering which organisation it serves. */
export function embeddedDeploymentSummary(self = process.execPath) {
  const embedded = readEmbeddedDeployment(self);
  if (!embedded) return null;
  const { organization, connection, apiUrl, expiresAt, maxMachines, deploymentMode, runAs } = parseDeployment(embedded.text);
  return { organization, connection, apiUrl, expiresAt, maxMachines, deploymentMode, runAs: runAs ?? { mode: 'NetworkService' }, agentBytes: embedded.agentLength };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Enrollment, heartbeat, collection: the scheduled task's work

function readPendingToken(file) {
  if (!existsSync(file)) return null;
  const token = readFileSync(file, 'utf8').trim();
  return token || null;
}

/**
 * One run of the scheduled task (every hour and at start-up). In order: enroll if a token is waiting, finish an interrupted key rotation, say it is
 * alive, rotate the key when due, collect when due. Each step writes its outcome to state.json, which `status`, install.ps1 and the diagnostic read.
 */
/**
 * One scheduled run. Whatever stops it, even before the heartbeat (configuration, lock, file system), is written to the log and to the state: under the
 * scheduled task, standard error goes nowhere, and an installer waiting for this run must learn why it ended rather than time out.
 */
export async function tick({ configFile, log, deps = {} }) {
  try {
    return await runTick({ configFile, log, deps });
  } catch (error) {
    const code = codeOf(error);
    log.error('tick_failed', { code, detail: error instanceof AgentError ? error.detail : undefined });
    try {
      writeState(dataFiles(configFile).stateFile, { lastTickError: { code, at: (deps.now ?? (() => new Date()))().toISOString() } });
    } catch {
      // The state itself is unwritable: the log line above is all there is.
    }
    throw error;
  }
}

async function runTick({ configFile, log, deps }) {
  const config = loadConfig(configFile);
  const files = dataFiles(configFile);
  const release = acquireLock(files.lockFile);
  if (!release) throw new AgentError('BUSY');
  const now = deps.now ?? (() => new Date());
  try {
    (deps.cleanupOldExecutable ?? cleanupOldExecutable)(log);
    let state = readState(files.stateFile);

    // 1. Enrollment, under the identity that will use the key (DPAPI binds it to that account).
    const token = readPendingToken(files.pendingTokenFile);
    if (token && (!existsSync(config.credentialFile) || state.reenrollRequested)) {
      try {
        const machine = await (deps.machineIdentity ?? machineIdentity)();
        const { agentId, protection } = await enroll({ config, token, version: AGENT_VERSION, machine, deps });
        rmSync(files.pendingTokenFile, { force: true });
        state = writeState(files.stateFile, { enrollment: { status: 'ENROLLED', agentId, at: now().toISOString(), errorCode: null }, reenrollRequested: false, revoked: false, lastSuccessAt: null, lastAttemptAt: null, lastErrorCode: null });
        log.info('enrolled', { agentId, protection, hostname: machine.hostname });
      } catch (error) {
        const code = codeOf(error);
        if (TOKEN_SPENT.has(code)) rmSync(files.pendingTokenFile, { force: true });
        writeState(files.stateFile, { enrollment: { status: TOKEN_SPENT.has(code) ? 'FAILED' : 'RETRYING', errorCode: code, at: now().toISOString() } });
        log.error('enrollment_failed', { code, detail: error.detail });
        throw error instanceof AgentError ? error : new AgentError(code);
      }
    }
    if (!existsSync(config.credentialFile)) {
      writeState(files.stateFile, { enrollment: { status: 'NOT_ENROLLED', at: now().toISOString() } });
      throw new AgentError('NOT_ENROLLED');
    }

    // 2. An interrupted rotation is settled before anything is signed.
    const recovered = await recoverRotation({ config, version: AGENT_VERSION, deps });
    if (recovered !== 'NONE') log.warn('rotation_recovered', { outcome: recovered });

    // 2b. Uninstall in progress: the identity is ended in Humely and nothing else is done.
    if (await deregisterIfRequested({ configFile, log, deps })) return { exitCode: EXIT.OK, deregistered: true };

    let { client, agentId, stored } = await clientFor(config, { deps });

    // 3. Alive.
    let ack;
    try {
      // The last collection error is repeated until a collection succeeds: an hourly heartbeat must not erase it from Humely's view.
      ack = await client.heartbeat({ agentVersion: AGENT_VERSION, lastError: typeof state.lastErrorCode === 'string' ? state.lastErrorCode.slice(0, 60) : null });
      state = writeState(files.stateFile, { agentId, lastHeartbeatAt: now().toISOString(), lastHeartbeatOk: true, lastHeartbeatError: null, lastTickError: null, revoked: false, version: AGENT_VERSION });
    } catch (error) {
      const code = codeOf(error);
      writeState(files.stateFile, { agentId, lastHeartbeatAt: now().toISOString(), lastHeartbeatOk: false, lastHeartbeatError: code, revoked: code === 'AGENT_REVOKED', version: AGENT_VERSION });
      log.error('heartbeat_failed', { code });
      throw error instanceof AgentError ? error : new AgentError(code);
    }

    // 4. Key rotation (default: every 90 days). A failure is logged and retried next hour; the current key keeps working.
    if (stored.secret || rotationDue({ credentialCreatedAt: stored.createdAt, config, now: now() })) {
      try {
        await rotate({ config, client, agentId, deps });
        log.info('key_rotated', { agentId, fromProtocol: stored.secret ? 1 : 2 });
        ({ client, agentId, stored } = await clientFor(config, { deps }));
      } catch (error) {
        log.warn('key_rotation_failed', { code: codeOf(error) });
      }
    }

    // 5. Collection, when due, or now if an administrator asked for it on this machine (`collect`).
    const forced = existsSync(files.collectRequestFile);
    if (forced) rmSync(files.collectRequestFile, { force: true });
    const due = forced ? { due: true, reason: 'REQUESTED' } : collectionDue({ state, config, connectionLastSuccessAt: ack?.connection?.lastSuccessAt ?? null, now: now() });
    if (!due.due || deps.skipCollect) {
      log.info('collection_not_due', { reason: due.reason });
      return { exitCode: EXIT.OK, collected: false, reason: due.reason };
    }
    writeState(files.stateFile, { lastAttemptAt: now().toISOString() });
    try {
      const result = await runOnce({ client, collect: (deps.collectorFor ?? collectorFor)(config), log: (message) => log.info('collection', { message }) });
      writeState(files.stateFile, { lastSuccessAt: now().toISOString(), lastErrorCode: null, lastRun: { runId: result.runId, users: result.users, groups: result.groups, complete: result.complete } });
      return { exitCode: EXIT.OK, collected: true, reason: due.reason };
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        // Another agent of the same domain is collecting right now: nothing is wrong, nothing to retry before the next interval.
        writeState(files.stateFile, { lastSuccessAt: now().toISOString(), lastErrorCode: null });
        log.info('collection_skipped', { reason: 'ANOTHER_AGENT_COLLECTING' });
        return { exitCode: EXIT.OK, collected: false, reason: 'ANOTHER_AGENT_COLLECTING' };
      }
      const code = codeOf(error);
      writeState(files.stateFile, { lastErrorCode: code });
      log.error('collection_failed', { code });
      throw error instanceof AgentError ? error : new AgentError(code);
    }
  } finally {
    release();
  }
}

/**
 * The executable replaced by an update stays as .old until no process holds it. The installer removes it (as administrator); the task only tries:
 * its account (NETWORK SERVICE, gMSA) cannot write in Program Files, and a leftover file must never stop the agent (it did, in 1.2.0 and 1.2.1).
 */
export function cleanupOldExecutable(log, exe = process.execPath, remove = rmSync) {
  if (exe === process.execPath && !isExecutable()) return false;
  return removeQuietly(`${exe}.old`, remove, log);
}

function removeQuietly(file, remove = rmSync, log = null) {
  try {
    remove(file, { force: true });
    return true;
  } catch (error) {
    log?.info?.('old_executable_kept', { code: error?.code ?? 'UNKNOWN' });
    return false;
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Installation (Windows)

async function requireAdmin(deps) {
  if ((deps.platform ?? process.platform) !== 'win32') throw new AgentError('UNSUPPORTED_PLATFORM');
  if (!(await (deps.isElevated ?? isElevated)({ exec: deps.exec ?? execFile }))) throw new AgentError('ADMIN_REQUIRED');
}

/**
 * Copies this executable into Program Files unless it already runs from there. Never over a newer version (no downgrade). From a single-file installer,
 * only the agent itself is copied (`agentLength` bytes): the deployment document and its token stay out of Program Files.
 */
function placeExecutable(layout, deps, agentLength = null) {
  const self = deps.execPath ?? process.execPath;
  if (resolve(self).toLowerCase() === resolve(layout.exe).toLowerCase()) return 'IN_PLACE';
  const installed = existsSync(layout.exe) ? (deps.installedVersion ?? installedVersion)(layout.exe) : null;
  if (installed && compareVersions(AGENT_VERSION, installed) < 0) throw new AgentError('UPDATE_DOWNGRADE', `installed ${installed}, package ${AGENT_VERSION}`);
  const next = `${layout.exe}.new`;
  copyPrefix(self, next, agentLength ?? statSync(self).size);
  if (existsSync(layout.exe)) {
    rmSync(`${layout.exe}.old`, { force: true });
    renameSync(layout.exe, `${layout.exe}.old`);
  }
  renameSync(next, layout.exe);
  // Not running (the task's runs are short), so normally removable now, by the administrator: the task's account could not.
  removeQuietly(`${layout.exe}.old`);
  return installed ? 'UPGRADED' : 'INSTALLED';
}

export function installedVersion(exe, exec = spawnSyncVersion) {
  return exec(exe);
}
function spawnSyncVersion(exe) {
  try {
    return String(execFileSync(exe, ['version'], { windowsHide: true, timeout: 30_000 })).trim();
  } catch {
    return null;
  }
}

function writeCollector(layout) {
  const bytes = embeddedCollector();
  if (!bytes) throw new AgentError('COLLECTOR_MISSING');
  mkdirSync(dirname(layout.collector), { recursive: true });
  writeFileSync(layout.collector, bytes);
}

async function readSecretFromConsole(prompt) {
  const { stdin, stdout } = process;
  if (!stdin.isTTY) return null;
  stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();
  return new Promise((done) => {
    let value = '';
    const onData = (chunk) => {
      for (const char of chunk.toString('utf8')) {
        if (char === '\r' || char === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          stdout.write('\n');
          return done(value.trim());
        }
        if (char === '\u0003') process.exit(EXIT.FAILURE);
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1);
        else value += char;
      }
      return undefined;
    };
    stdin.on('data', onData);
  });
}

/**
 * install: idempotent. A second run with the same package changes nothing that works: an agent already enrolled keeps its identity (no duplicate in
 * Humely), the task and the rights are rewritten as they should be. A new enrollment happens only when there is no identity on this machine, when
 * Humely revoked it, when the run-as account or the Humely address changed, or with --reenroll.
 */
export async function install({ args, log, deps = {} }) {
  await requireAdmin(deps);
  const env = deps.env ?? process.env;
  const exec = deps.exec ?? execFile;
  const layout = windowsLayout(env);
  const found = findDeployment(args, deps.execPath ?? process.execPath);
  // An AD agent on a machine outside the domain could read nothing: refused before anything is written. A domain controller works, with a warning.
  const machine = await (deps.machineContext ?? machineContext)({ exec });
  if (machine && machine.partOfDomain === false) throw new AgentError('NOT_DOMAIN_JOINED');
  if (machine && Number(machine.build) > 0 && Number(machine.build) < 14393) throw new AgentError('UNSUPPORTED_PLATFORM', `Windows build ${machine.build}`);
  if (machine && Number(machine.domainRole) >= 4) log.warn('domain_controller', { advice: 'a member server is recommended' });
  const freshInstall = !existsSync(layout.configFile) && !existsSync(layout.exe);
  const existing = existsSync(layout.configFile) ? (() => { try { return JSON.parse(readFileSync(layout.configFile, 'utf8')); } catch { return {}; } })() : null;
  if (!found && !existing && !args.apiUrl) throw new AgentError('DEPLOYMENT_INVALID', 'no humely-deployment.json beside the executable and no existing installation');
  const deployment = found?.deployment ?? {};

  // The identity: the deployment's, else the one already configured, else the gMSA of an installation made by hand before 1.2.0.
  let runAsInput = deployment.runAs ?? existing?.runAs;
  const legacy = await (deps.legacyTaskInfo ?? legacyTaskInfo)({ exec: deps.exec ?? execFile });
  if (!runAsInput && legacy?.present && /\$$/.test(legacy.userId ?? '')) runAsInput = { mode: 'gMSA', account: legacy.userId };
  const runAs = resolveRunAs(runAsInput);
  const apiUrl = deployment.apiUrl ?? args.apiUrl ?? existing?.apiUrl;
  try {
    assertSafeApiUrl(apiUrl);
  } catch {
    throw new AgentError('DEPLOYMENT_INVALID', 'apiUrl must use https');
  }

  // Already installed, same version, same Humely, same account, and heard by Humely within 3 hours: nothing to do. A GPO start-up script runs at
  // every boot; it must not re-register the task nor wait for Humely each time.
  if (!args.reenroll && existing && existsSync(existing.credentialFile ?? layout.credentialFile)) {
    const current = readState(dataFiles(layout.configFile).stateFile);
    const sameAccount = (existing.runAs?.mode ?? 'NetworkService') === runAs.mode && (existing.runAs?.account ?? null) === (runAs.account ?? null);
    const heard = current.lastHeartbeatOk && Date.now() - Date.parse(current.lastHeartbeatAt ?? '') < 3 * 3_600_000;
    if (existing.apiUrl === apiUrl && sameAccount && heard && !current.revoked && existsSync(layout.exe)
      && (deps.installedVersion ?? installedVersion)(layout.exe) === AGENT_VERSION && (await (deps.taskInfo ?? taskInfo)({ exec })).present) {
      log.info('install_skipped', { reason: 'ALREADY_INSTALLED', agentId: current.agentId ?? null });
      return { exitCode: EXIT.OK, enrolled: true, alreadyInstalled: true, agentId: current.agentId ?? null };
    }
  }

  for (const dir of [layout.installDir, layout.dataDir, join(layout.dataDir, 'logs')]) mkdirSync(dir, { recursive: true });
  const placed = placeExecutable(layout, deps, found?.agentLength ?? null);
  writeCollector(layout);
  log.info('install_files', { placed, version: AGENT_VERSION, runAs: runAs.label });

  const config = {
    ...(existing ?? {}),
    apiUrl,
    credentialFile: existing?.credentialFile ?? layout.credentialFile,
    collector: { mode: 'powershell', ...(existing?.collector ?? {}), ...(deployment.collector ?? {}) },
    schedule: { ...(existing?.schedule ?? {}), ...(deployment.schedule ?? {}) },
    runAs: { mode: runAs.mode, ...(runAs.account ? { account: runAs.account } : {}) },
    installedVersion: AGENT_VERSION,
  };
  config.collector.mode = 'powershell';
  writeFileSync(layout.configFile, `${JSON.stringify(config, null, 2)}\n`);
  await (deps.restrictDataDir ?? restrictDataDir)(layout.dataDir, runAs, { exec: deps.exec ?? execFile, env });

  const files = dataFiles(layout.configFile);
  const state = readState(files.stateFile);
  const hasIdentity = existsSync(config.credentialFile);
  const identityChanged = Boolean(existing) && (existing.apiUrl !== apiUrl || (existing.runAs && (existing.runAs.mode !== runAs.mode || (existing.runAs.account ?? null) !== (runAs.account ?? null))));
  const needEnroll = !hasIdentity || state.revoked || identityChanged || args.reenroll;
  let token = null;
  if (needEnroll) {
    token = deployment.enrollmentToken ?? env.HUMELY_ENROLLMENT_TOKEN ?? (args.interactive === false ? null : await (deps.readSecret ?? readSecretFromConsole)('Jeton d’enrôlement (hse_…, saisie masquée) : '));
    if (!token) throw new AgentError('NO_TOKEN');
    if (!TOKEN_FORMAT.test(token)) throw new AgentError('TOKEN_FORMAT');
    writeFileSync(files.pendingTokenFile, token, { mode: 0o600 });
    writeState(files.stateFile, { enrollment: { status: 'PENDING', at: new Date().toISOString() }, reenrollRequested: hasIdentity });
    log.info('enrollment_scheduled', { reason: !hasIdentity ? 'NO_IDENTITY' : state.revoked ? 'REVOKED' : identityChanged ? 'IDENTITY_CHANGED' : 'REQUESTED' });
  } else {
    // Someone is reinstalling or upgrading, often to repair a failed collection: the wait after that failure does not apply to the new program.
    if (state.lastAttemptAt) writeState(files.stateFile, { lastAttemptAt: null });
    log.info('identity_kept', { agentId: state.agentId ?? state.enrollment?.agentId ?? null });
  }

  await (deps.registerTask ?? registerTask)({ exe: layout.exe, installDir: layout.installDir, runAs }, { exec: deps.exec ?? execFile });
  if (legacy?.present) {
    await (deps.removeTask ?? removeTask)({ exec: deps.exec ?? execFile, path: '\\', name: LEGACY_TASK_NAME });
    log.info('legacy_task_removed', {});
  }
  const startedAt = Date.now();
  await (deps.startTask ?? startTask)({ exec: deps.exec ?? execFile });
  log.info('task_started', {});

  const waitSeconds = Number.isFinite(Number(args.wait)) ? Number(args.wait) : 180;
  if (waitSeconds <= 0) return { exitCode: EXIT.OK, enrolled: !needEnroll, pending: needEnroll };
  try {
    return await waitForConfirmation({ stateFile: files.stateFile, since: startedAt, waitSeconds, needEnroll, sleep: deps.sleep });
  } catch (error) {
    // A new machine that Humely will never accept (token used up, expired or revoked, agent limit reached, module off) is left as it was found,
    // so that a deployment to more machines than planned leaves no dead agent behind. A network failure keeps everything: the task retries hourly.
    if (freshInstall && needEnroll && REFUSED_FOR_GOOD.has(codeOf(error))) {
      await rollbackFreshInstall(layout, deps, log);
      log.warn('install_rolled_back', { code: codeOf(error) });
    }
    throw error;
  }
}

const REFUSED_FOR_GOOD = new Set([...TOKEN_SPENT, 'AGENT_LIMIT', 'AGENT_REVOKED', 'MODULE_DISABLED', 'ORGANIZATION_SUSPENDED', 'INVALID_PUBLIC_KEY']);

async function rollbackFreshInstall(layout, deps, log) {
  const exec = deps.exec ?? execFile;
  await (deps.removeTask ?? removeTask)({ exec }).catch(() => {});
  // The logs stay: they are what tells the administrator why this machine was refused.
  try {
    for (const name of readdirSync(layout.dataDir)) if (name !== 'logs') rmSync(join(layout.dataDir, name), { recursive: true, force: true });
    rmSync(layout.installDir, { recursive: true, force: true });
  } catch (error) {
    log.warn('rollback_incomplete', { code: error?.code ?? 'UNKNOWN' });
  }
}

/** Success is said only once the task itself confirmed it: an enrollment accepted by Humely and a heartbeat acknowledged after the install started. */
export async function waitForConfirmation({ stateFile, since, waitSeconds, needEnroll, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const deadline = Date.now() + waitSeconds * 1000;
  while (Date.now() < deadline) {
    const state = readState(stateFile);
    const enrollment = state.enrollment ?? {};
    if (needEnroll && enrollment.status === 'FAILED') throw new AgentError(enrollment.errorCode ?? 'AGENT_UNAUTHORIZED');
    // The task tried during this installation and will only try again in an hour: the reason now, rather than a timeout in three minutes.
    if (needEnroll && enrollment.status === 'RETRYING' && Date.parse(enrollment.at ?? '') >= since - 1000) {
      const code = enrollment.errorCode ?? 'NETWORK';
      throw new AgentError(code, REFUSED_FOR_GOOD.has(code) ? undefined : 'agent installé ; la tâche planifiée réessaiera toutes les heures');
    }
    const heartbeatAfter = state.lastHeartbeatAt && Date.parse(state.lastHeartbeatAt) >= since - 1000;
    if (heartbeatAfter && state.lastHeartbeatOk && (!needEnroll || enrollment.status === 'ENROLLED')) return { exitCode: EXIT.OK, enrolled: true, agentId: state.agentId };
    if (heartbeatAfter && !state.lastHeartbeatOk && state.lastHeartbeatError) throw new AgentError(state.lastHeartbeatError);
    // The task ran and stopped before reaching Humely: its reason now, rather than a timeout.
    if (state.lastTickError?.code && Date.parse(state.lastTickError.at ?? '') >= since - 1000 && !heartbeatAfter) {
      throw new AgentError(state.lastTickError.code, `la tâche planifiée s’est arrêtée avant de joindre Humely ; détail dans ${dirname(stateFile)}\\logs`);
    }
    await sleep(2000);
  }
  throw new AgentError('INSTALL_TIMEOUT');
}

/**
 * uninstall: asks the task to end the agent's identity in Humely (only the task can sign: the key is sealed for its account), waits a little, then
 * removes the task, the data (unless --keep-data) and the program. Offline, the removal still happens; the agent then shows as silent in Humely.
 */
export async function uninstall({ args, log, deps = {} }) {
  await requireAdmin(deps);
  const env = deps.env ?? process.env;
  const layout = windowsLayout(env);
  const files = dataFiles(layout.configFile);
  if (existsSync(layout.credentialFile) && existsSync(layout.configFile)) {
    writeFileSync(join(layout.dataDir, 'deregister.requested'), new Date().toISOString());
    try {
      await (deps.startTask ?? startTask)({ exec: deps.exec ?? execFile });
      const deadline = Date.now() + Number(args.wait ?? 60) * 1000;
      while (Date.now() < deadline && !readState(files.stateFile).deregisteredAt) await (deps.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))))(2000);
    } catch {
      // The task is gone or broken: removal goes on.
    }
    log.info('deregistration', { confirmed: Boolean(readState(files.stateFile).deregisteredAt) });
  }
  await (deps.removeTask ?? removeTask)({ exec: deps.exec ?? execFile });
  await (deps.removeTask ?? removeTask)({ exec: deps.exec ?? execFile, path: '\\', name: LEGACY_TASK_NAME });
  if (!args.keepData) rmSync(layout.dataDir, { recursive: true, force: true });
  const self = resolve(deps.execPath ?? process.execPath).toLowerCase();
  if (self.startsWith(resolve(layout.installDir).toLowerCase())) {
    // A running program cannot delete itself on Windows: a detached cmd does it a few seconds after this process ends.
    const cmd = join(env.SystemRoot ?? 'C:\\Windows', 'System32', 'cmd.exe');
    if (!deps.noSpawn) spawn(cmd, ['/d', '/c', `ping -n 4 127.0.0.1 >nul & rmdir /s /q "${layout.installDir}"`], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  } else {
    rmSync(layout.installDir, { recursive: true, force: true });
  }
  return { exitCode: EXIT.OK, keptData: Boolean(args.keepData), deregistered: Boolean(readState(files.stateFile).deregisteredAt) };
}

/** collect: an administrator asks for a collection now. The task does it, under its own identity, then says how it went. */
export async function requestCollection({ log, deps = {} }) {
  await requireAdmin(deps);
  const layout = windowsLayout(deps.env ?? process.env);
  const files = dataFiles(layout.configFile);
  if (!existsSync(layout.configFile)) throw new AgentError('CONFIG_MISSING');
  const before = readState(files.stateFile);
  writeFileSync(files.collectRequestFile, new Date().toISOString());
  await (deps.startTask ?? startTask)({ exec: deps.exec ?? execFile });
  log.info('collection_requested', {});
  const deadline = Date.now() + Number(deps.waitSeconds ?? 3600) * 1000;
  while (Date.now() < deadline) {
    await (deps.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))))(5000);
    const state = readState(files.stateFile);
    if (existsSync(files.collectRequestFile)) continue;
    if (state.lastSuccessAt && state.lastSuccessAt !== before.lastSuccessAt) return { exitCode: EXIT.OK, lastRun: state.lastRun ?? null };
    if (state.lastErrorCode && state.updatedAt !== before.updatedAt) throw new AgentError(state.lastErrorCode);
  }
  throw new AgentError('INSTALL_TIMEOUT');
}

/** Called by the task when uninstall asked for it. */
export async function deregisterIfRequested({ configFile, log, deps = {} }) {
  const marker = join(dirname(configFile), 'deregister.requested');
  if (!existsSync(marker)) return false;
  const config = loadConfig(configFile);
  const { client, agentId } = await clientFor(config, { deps });
  try {
    await client.deregister();
    writeState(dataFiles(configFile).stateFile, { deregisteredAt: new Date().toISOString() });
    log.info('deregistered', { agentId });
  } finally {
    rmSync(marker, { force: true });
  }
  return true;
}

/**
 * update --package <folder>: installs a newer release only if its manifest is signed by Humely's offline release key embedded in THIS (already trusted)
 * executable, its version is strictly higher, and the new executable matches the signed SHA-256. The new version then refreshes its own installation.
 * There is no automatic update: Humely cannot push code to a client machine; the client's deployment tool or administrator runs this.
 */
export async function update({ args, log, deps = {} }) {
  await requireAdmin(deps);
  const folder = args.package;
  if (!folder) throw new AgentError('USAGE');
  let manifestBytes;
  let signature;
  let exeBytes;
  try {
    manifestBytes = readFileSync(join(folder, 'manifest.json'));
    signature = readFileSync(join(folder, 'manifest.sig'), 'utf8');
    exeBytes = readFileSync(join(folder, EXE_NAME));
  } catch {
    throw new AgentError('UPDATE_INVALID');
  }
  let manifest;
  try {
    manifest = verifyManifest(manifestBytes, signature, deps.releaseKeys);
    checkUpdate({ manifest, currentVersion: AGENT_VERSION, fileName: EXE_NAME, fileBytes: exeBytes });
  } catch (error) {
    throw new AgentError(error.code ?? 'UPDATE_INVALID');
  }
  const layout = windowsLayout(deps.env ?? process.env);
  const next = `${layout.exe}.new`;
  writeFileSync(next, exeBytes);
  rmSync(`${layout.exe}.old`, { force: true });
  if (existsSync(layout.exe)) renameSync(layout.exe, `${layout.exe}.old`);
  renameSync(next, layout.exe);
  log.info('update_installed', { from: AGENT_VERSION, to: manifest.version, keyId: manifest.keyId });
  // The new version rewrites its collector, the rights and the task. On failure the previous executable is put back.
  const refreshed = await (deps.runInstalled ?? runInstalledRepair)(layout.exe);
  if (refreshed !== 0) {
    rmSync(layout.exe, { force: true });
    renameSync(`${layout.exe}.old`, layout.exe);
    await (deps.runInstalled ?? runInstalledRepair)(layout.exe);
    throw new AgentError('UPDATE_INVALID', `new version refused to install (exit ${refreshed}); previous version restored`);
  }
  return { exitCode: EXIT.OK, from: AGENT_VERSION, to: manifest.version };
}

function runInstalledRepair(exe) {
  return new Promise((done) => {
    execFile(exe, ['install', '--wait', '0', '--no-prompt'], { windowsHide: true, timeout: 300_000 }, (error) => done(error ? (typeof error.code === 'number' ? error.code : 1) : 0));
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Status

export async function status({ configFile, deps = {} }) {
  const platform = deps.platform ?? process.platform;
  const report = { version: AGENT_VERSION, executable: isExecutable(), installed: false, configured: false, enrolled: false };
  if (platform === 'win32') {
    const layout = windowsLayout(deps.env ?? process.env);
    report.installed = existsSync(layout.exe);
    report.installedVersion = report.installed ? installedVersion(layout.exe, deps.installedVersion) : null;
    report.task = await (deps.taskInfo ?? taskInfo)({ exec: deps.exec ?? execFile });
  }
  if (!configFile || !existsSync(configFile)) return { ...report, exitCode: EXIT.NOT_INSTALLED, code: 'CONFIG_MISSING' };
  report.configured = true;
  let config;
  try {
    config = loadConfig(configFile);
  } catch (error) {
    return { ...report, exitCode: EXIT.CONFIG_INVALID, code: codeOf(error) };
  }
  const files = dataFiles(configFile);
  const state = readState(files.stateFile);
  report.apiUrl = config.apiUrl;
  report.runAs = config.runAs ?? null;
  report.enrolled = existsSync(config.credentialFile);
  report.agentId = state.agentId ?? state.enrollment?.agentId ?? null;
  report.enrollment = state.enrollment ?? null;
  report.pendingEnrollment = existsSync(files.pendingTokenFile);
  report.lastHeartbeatAt = state.lastHeartbeatAt ?? null;
  report.lastHeartbeatOk = state.lastHeartbeatOk ?? null;
  report.lastHeartbeatError = state.lastHeartbeatError ?? null;
  report.lastSuccessAt = state.lastSuccessAt ?? null;
  report.lastErrorCode = state.lastErrorCode ?? null;
  report.lastTickError = state.lastTickError ?? null;
  report.lastRun = state.lastRun ?? null;
  report.logsDir = files.logsDir;
  let code = 'OK';
  if (state.revoked) code = 'AGENT_REVOKED';
  else if (!report.enrolled) code = report.pendingEnrollment ? 'ENROLLMENT_PENDING' : state.enrollment?.errorCode ?? 'NOT_ENROLLED';
  else if (state.lastHeartbeatOk === false && state.lastHeartbeatError) code = state.lastHeartbeatError;
  else if (state.lastTickError?.code && Date.parse(state.lastTickError.at ?? '') > Date.parse(state.lastHeartbeatAt ?? '') - 1000) code = state.lastTickError.code;
  return { ...report, code, exitCode: code === 'OK' ? EXIT.OK : describe(code).exitCode };
}

export { configPath };
