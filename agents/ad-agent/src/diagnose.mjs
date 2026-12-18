import { execFile } from 'node:child_process';
import { lookup } from 'node:dns/promises';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { arch, hostname, release } from 'node:os';
import { join } from 'node:path';
import tls from 'node:tls';
import { AGENT_VERSION } from './agent.mjs';
import { classifyNetworkError } from './client.mjs';
import { loadConfig } from './commands.mjs';
import { assertCollectorIntact, isExecutable } from './embedded.mjs';
import { codeOf, describe } from './errors.mjs';
import { clientFor } from './identity.mjs';
import { redact } from './logger.mjs';
import { dataFiles, windowsLayout } from './paths.mjs';
import { systemPowerShell } from './protect.mjs';
import { readState } from './state.mjs';
import { taskInfo, taskResultMessage } from './windows.mjs';

/**
 * A diagnostic an administrator can run (and send to Humely's support) without exposing anything: no token, no key, no directory content, no domain
 * name. Each check says ok / warn / fail / skip and, when it fails, what to do. The report is passed through redact() before it is shown or written.
 */
const check = (id, status, message, detail) => ({ id, status, message, ...(detail ? { detail } : {}) });

function tlsProbe(host, port = 443, timeoutMs = 10_000) {
  return new Promise((resolve) => {
    const socket = tls.connect({ host, port, servername: host, timeout: timeoutMs }, () => {
      const cert = socket.getPeerCertificate();
      resolve({ authorized: socket.authorized, error: socket.authorizationError ? String(socket.authorizationError) : null, issuer: cert?.issuer?.CN ?? cert?.issuer?.O ?? null, validTo: cert?.valid_to ?? null, protocol: socket.getProtocol() });
      socket.end();
    });
    socket.on('error', (error) => resolve({ authorized: false, error: error.code ?? error.message }));
    socket.on('timeout', () => {
      socket.destroy();
      resolve({ authorized: false, error: 'TIMEOUT' });
    });
  });
}

const AD_PROBE = "try { $r = New-Object System.DirectoryServices.DirectoryEntry('LDAP://RootDSE'); if ([string]$r.Properties['defaultNamingContext'].Value) { 'AD_OK' } else { 'AD_EMPTY' } } catch { 'AD_FAIL:' + $_.Exception.HResult }";

function adProbe(exec) {
  return new Promise((resolve) => {
    exec(systemPowerShell(), ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', AD_PROBE], { windowsHide: true, timeout: 60_000 }, (error, stdout) => resolve(error ? 'AD_FAIL' : String(stdout).trim()));
  });
}

export async function diagnose({ configFile, deps = {} }) {
  const platform = deps.platform ?? process.platform;
  const exec = deps.exec ?? execFile;
  const checks = [];
  const report = { generatedAt: new Date().toISOString(), agentVersion: AGENT_VERSION, executable: isExecutable(), runtime: process.version, os: { platform, release: release(), arch: arch() }, hostname: hostname(), checks };

  // Installation
  if (platform === 'win32') {
    const layout = windowsLayout(deps.env ?? process.env);
    checks.push(existsSync(layout.exe) ? check('install.executable', 'ok', `Agent installé (${layout.exe}).`) : check('install.executable', 'fail', 'Agent non installé dans Program Files : lancez install.ps1.'));
    try {
      if (isExecutable()) assertCollectorIntact(layout.collector);
      checks.push(check('install.collector', 'ok', 'Script collecteur présent et intact.'));
    } catch (error) {
      checks.push(check('install.collector', 'fail', describe(error.code).message));
    }
    const task = await (deps.taskInfo ?? taskInfo)({ exec });
    if (!task.present) checks.push(check('install.task', 'fail', 'Tâche planifiée \\Humely\\Sentinel Agent absente : l’installation est incomplète, relancez install.ps1.'));
    else checks.push(check('install.task', task.lastTaskResult === 0 || task.lastTaskResult === 267009 || task.lastTaskResult === 267011 ? 'ok' : 'warn', `Tâche ${task.state}, compte ${task.userId}. ${taskResultMessage(task.lastTaskResult)}`, { lastRunTime: task.lastRunTime, nextRunTime: task.nextRunTime }));
  }

  // Configuration
  let config = null;
  try {
    config = loadConfig(configFile);
    checks.push(check('config', 'ok', `Configuration lue (${configFile}).`, { apiUrl: config.apiUrl, runAs: config.runAs ?? null, schedule: config.schedule ?? null }));
  } catch (error) {
    checks.push(check('config', 'fail', describe(codeOf(error)).message));
  }

  if (config) {
    const files = dataFiles(configFile);
    const state = readState(files.stateFile);
    report.state = { enrollment: state.enrollment ?? null, agentId: state.agentId ?? null, lastHeartbeatAt: state.lastHeartbeatAt ?? null, lastHeartbeatOk: state.lastHeartbeatOk ?? null, lastHeartbeatError: state.lastHeartbeatError ?? null, lastSuccessAt: state.lastSuccessAt ?? null, lastErrorCode: state.lastErrorCode ?? null, revoked: Boolean(state.revoked) };
    if (state.revoked) checks.push(check('identity.revoked', 'fail', describe('AGENT_REVOKED').message));
    if (existsSync(files.pendingTokenFile)) checks.push(check('identity.pending', 'warn', 'Un enrôlement attend la prochaine exécution de la tâche planifiée.'));
    if (state.enrollment?.status === 'FAILED') checks.push(check('identity.enrollment', 'fail', describe(state.enrollment.errorCode).message));

    // Network: DNS, then TLS, then Humely's answer and clock.
    const url = new URL(config.apiUrl);
    try {
      const { address } = await (deps.lookup ?? lookup)(url.hostname);
      checks.push(check('network.dns', 'ok', `${url.hostname} se résout.`, { family: address.includes(':') ? 'IPv6' : 'IPv4' }));
      if (url.protocol === 'https:') {
        const probe = await (deps.tlsProbe ?? tlsProbe)(url.hostname, Number(url.port || 443));
        if (probe.authorized) checks.push(check('network.tls', 'ok', `Certificat valide (émetteur ${probe.issuer ?? 'inconnu'}, ${probe.protocol ?? ''}).`, { validTo: probe.validTo }));
        else if (probe.error && /CERT|SELF_SIGNED|UNABLE|ISSUER/.test(probe.error)) checks.push(check('network.tls', 'fail', describe('TLS_CERTIFICATE_INVALID').message, { error: probe.error, issuer: probe.issuer ?? null }));
        else checks.push(check('network.tls', 'fail', describe('NETWORK').message, { error: probe.error }));
      }
      try {
        const response = await (deps.fetch ?? fetch)(`${url.origin}/api/v1/health`, { signal: AbortSignal.timeout(15_000) });
        const serverDate = Date.parse(response.headers.get('date') ?? '');
        const skew = Number.isFinite(serverDate) ? Math.round((Date.now() - serverDate) / 1000) : null;
        checks.push(check('network.humely', response.ok ? 'ok' : 'warn', response.ok ? 'Humely répond.' : `Humely répond ${response.status}.`));
        if (skew !== null) checks.push(check('clock', Math.abs(skew) > 240 ? 'fail' : 'ok', Math.abs(skew) > 240 ? describe('AGENT_CLOCK_SKEW').message : 'Horloge synchronisée avec Humely.', { skewSeconds: skew }));
      } catch (error) {
        checks.push(check('network.humely', 'fail', describe(classifyNetworkError(error)).message));
      }
    } catch {
      checks.push(check('network.dns', 'fail', describe('DNS_FAILURE').message));
    }

    // Identity: only readable under the agent's own account (DPAPI). Elsewhere, said as such.
    if (existsSync(config.credentialFile)) {
      try {
        const { client, agentId } = await clientFor(config, { deps });
        await client.heartbeat({ agentVersion: AGENT_VERSION });
        checks.push(check('identity', 'ok', 'Identité de l’agent acceptée par Humely.', { agentId }));
      } catch (error) {
        const code = codeOf(error);
        if (code === 'CREDENTIAL_PROTECTION_FAILED') checks.push(check('identity', 'skip', 'Clé non lisible sous ce compte (normal hors de la tâche planifiée : elle est protégée par DPAPI pour le compte de l’agent). Voir la dernière exécution de la tâche ci-dessus.'));
        else checks.push(check('identity', 'fail', describe(code).message, { code }));
      }
    } else {
      checks.push(check('identity', 'fail', describe('NOT_ENROLLED').message));
    }

    // Logs: how many errors recently, never their content.
    try {
      const recent = readdirSync(files.logsDir).filter((name) => /^agent-\d{4}-\d{2}-\d{2}\.log$/.test(name)).sort().slice(-3);
      const errors = recent.flatMap((name) => readFileSync(join(files.logsDir, name), 'utf8').split('\n').filter((line) => line.includes('"level":"error"'))).map((line) => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean);
      report.recentErrors = errors.slice(-10).map((entry) => ({ at: entry.at, event: entry.event, code: entry.code ?? null }));
      checks.push(check('logs', errors.length > 0 ? 'warn' : 'ok', `${errors.length} erreur(s) dans les journaux des 3 derniers jours (${files.logsDir}).`));
    } catch {
      checks.push(check('logs', 'skip', 'Journaux illisibles sous ce compte ou absents.'));
    }
  }

  // Active Directory, as the current account.
  if (platform === 'win32') {
    const ad = await (deps.adProbe ?? adProbe)(exec);
    checks.push(ad === 'AD_OK' ? check('ad', 'ok', 'Annuaire Active Directory joignable et lisible sous ce compte.') : check('ad', 'fail', describe('AD_UNREACHABLE').message, { result: ad.slice(0, 40) }));
  }

  report.summary = checks.some((c) => c.status === 'fail') ? 'FAIL' : checks.some((c) => c.status === 'warn') ? 'WARN' : 'OK';
  return redact(report);
}
