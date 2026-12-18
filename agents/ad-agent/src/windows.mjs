import { execFile } from 'node:child_process';
import { win32 } from 'node:path';
import { systemPowerShell } from './protect.mjs';
import { LEGACY_TASK_NAME, TASK_NAME, TASK_PATH } from './paths.mjs';

/**
 * Everything the installer asks of Windows. Every program is called by its absolute System32 path, with fixed arguments; values (paths, the account)
 * travel through the environment of a fixed PowerShell script, never spliced into code. Nothing here runs anything received from Humely.
 *
 * Why a scheduled task and not a service: the agent collects once a day and says it is alive once an hour; between two, nothing needs to run. A task
 * gives what a service would (start without a session, at boot, under a gMSA or NETWORK SERVICE, restart on failure, catch-up after downtime) with no
 * resident process and no wrapper binary: a Node executable cannot answer the Service Control Manager without one.
 */
const system32 = (env, name) => win32.join(env.SystemRoot ?? env.windir ?? 'C:\\Windows', 'System32', name);

export function run(exec, file, args, { env, input, timeout = 120_000 } = {}) {
  return new Promise((resolve) => {
    const child = exec(file, args, { windowsHide: true, timeout, env: env ? { ...process.env, ...env } : process.env, maxBuffer: 8 * 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ ok: !error, code: error ? (typeof error.code === 'number' ? error.code : 1) : 0, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
    });
    if (input !== undefined) child?.stdin?.end(input);
  });
}

const powershell = (exec, script, env) => run(exec, systemPowerShell(), ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { env });

/** High (S-1-16-12288) or System (S-1-16-16384) integrity: an elevated administrator, or SYSTEM (GPO, Intune, ConfigMgr, PDQ). */
export async function isElevated({ exec = execFile, env = process.env } = {}) {
  const result = await run(exec, system32(env, 'whoami.exe'), ['/groups']);
  return result.ok && /S-1-16-(12288|16384)\b/.test(result.stdout);
}

/** The identity the task runs as. Only two, both without a stored password: a gMSA (recommended), or NETWORK SERVICE (the computer account in AD). */
const GMSA = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}\\[A-Za-z0-9][A-Za-z0-9._-]{0,62}\$$/;
export function resolveRunAs(runAs) {
  const mode = runAs?.mode ?? 'NetworkService';
  if (mode === 'NetworkService') return { mode, label: 'NETWORK SERVICE (compte ordinateur)', acl: '*S-1-5-20' };
  if (mode === 'gMSA') {
    const account = String(runAs?.account ?? '').trim();
    if (!GMSA.test(account)) throw Object.assign(new Error('invalid gMSA'), { code: 'DEPLOYMENT_INVALID', detail: 'gMSA must be DOMAIN\\name$' });
    return { mode, account, label: account, acl: account };
  }
  throw Object.assign(new Error('invalid runAs'), { code: 'DEPLOYMENT_INVALID', detail: `unknown runAs mode ${mode}` });
}

/**
 * The data directory: SYSTEM and Administrators full control, the agent's identity modify, nobody else (no Users, no Everyone). Inheritance from
 * ProgramData is cut, then every file below is reset to inherit only this, which removes any broader right left by a previous installation.
 */
export async function restrictDataDir(dataDir, runAs, { exec = execFile, env = process.env } = {}) {
  const icacls = system32(env, 'icacls.exe');
  const set = await run(exec, icacls, [dataDir, '/inheritance:r', '/grant:r', '*S-1-5-18:(OI)(CI)F', '*S-1-5-32-544:(OI)(CI)F', `${runAs.acl}:(OI)(CI)M`, '/C', '/Q']);
  if (!set.ok) throw Object.assign(new Error('icacls failed'), { code: 'TASK_REGISTRATION_FAILED', detail: `icacls exit ${set.code}` });
  await run(exec, icacls, [win32.join(dataDir, '*'), '/reset', '/T', '/C', '/Q']);
}

const REGISTER = `$ErrorActionPreference = 'Stop'
$action = New-ScheduledTaskAction -Execute $env:HSA_EXE -Argument 'tick' -WorkingDirectory $env:HSA_DIR
$hourly = New-ScheduledTaskTrigger -Daily -At '00:07' -RandomDelay (New-TimeSpan -Minutes 20)
$hourly.Repetition = (New-ScheduledTaskTrigger -Once -At '00:07' -RepetitionInterval (New-TimeSpan -Hours 1) -RepetitionDuration (New-TimeSpan -Hours 23 -Minutes 59)).Repetition
$boot = New-ScheduledTaskTrigger -AtStartup
$boot.Delay = 'PT5M'
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 5) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 15) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
if ($env:HSA_RUNAS_MODE -eq 'gMSA') {
  $principal = New-ScheduledTaskPrincipal -UserId $env:HSA_RUNAS_ACCOUNT -LogonType Password -RunLevel Limited
} else {
  $name = ([Security.Principal.SecurityIdentifier]'S-1-5-20').Translate([Security.Principal.NTAccount]).Value
  $principal = New-ScheduledTaskPrincipal -UserId $name -LogonType ServiceAccount -RunLevel Limited
}
Register-ScheduledTask -TaskPath $env:HSA_TASK_PATH -TaskName $env:HSA_TASK_NAME -Action $action -Trigger @($hourly, $boot) -Settings $settings -Principal $principal -Description 'Humely Sentinel : lecture seule de l''Active Directory, envoi HTTPS sortant. Ne pas modifier.' -Force | Out-Null`;

const TASK_INFO = `$t = Get-ScheduledTask -TaskPath $env:HSA_TASK_PATH -TaskName $env:HSA_TASK_NAME -ErrorAction SilentlyContinue
if (-not $t) { '{"present":false}'; exit 0 }
$i = $t | Get-ScheduledTaskInfo
$iso = { param($d) if ($d -and $d.Year -gt 2000) { $d.ToUniversalTime().ToString('o') } else { $null } }
[pscustomobject]@{ present = $true; state = [string]$t.State; userId = [string]$t.Principal.UserId; logonType = [string]$t.Principal.LogonType; execute = [string]$t.Actions[0].Execute; lastRunTime = (& $iso $i.LastRunTime); nextRunTime = (& $iso $i.NextRunTime); lastTaskResult = [int64]$i.LastTaskResult } | ConvertTo-Json -Compress`;

const TASK_START = `Start-ScheduledTask -TaskPath $env:HSA_TASK_PATH -TaskName $env:HSA_TASK_NAME -ErrorAction Stop`;
const TASK_REMOVE = `Unregister-ScheduledTask -TaskPath $env:HSA_TASK_PATH -TaskName $env:HSA_TASK_NAME -Confirm:$false -ErrorAction SilentlyContinue`;

const MACHINE_INFO = `$c = Get-CimInstance -ClassName Win32_ComputerSystem
$o = Get-CimInstance -ClassName Win32_OperatingSystem
[pscustomobject]@{ partOfDomain = [bool]$c.PartOfDomain; domainRole = [int]$c.DomainRole; build = [int]$o.BuildNumber } | ConvertTo-Json -Compress`;

// Double-click on the installer: the same executable again, elevated through the UAC prompt, in its own console window.
const ELEVATE = `try { Start-Process -FilePath $env:HSA_EXE -ArgumentList 'install', '--pause' -Verb RunAs -WorkingDirectory $env:HSA_DIR -ErrorAction Stop } catch { exit 5 }`;

const taskEnv = (path = TASK_PATH, name = TASK_NAME) => ({ HSA_TASK_PATH: path, HSA_TASK_NAME: name });

export async function registerTask({ exe, installDir, runAs }, { exec = execFile } = {}) {
  const result = await powershell(exec, REGISTER, { ...taskEnv(), HSA_EXE: exe, HSA_DIR: installDir, HSA_RUNAS_MODE: runAs.mode, HSA_RUNAS_ACCOUNT: runAs.account ?? '' });
  if (!result.ok) throw Object.assign(new Error('task registration failed'), { code: 'TASK_REGISTRATION_FAILED', detail: result.stderr.split(/\r?\n/).find((line) => line.trim()) ?? `exit ${result.code}` });
}

export async function taskInfo({ exec = execFile, path = TASK_PATH, name = TASK_NAME } = {}) {
  const result = await powershell(exec, TASK_INFO, taskEnv(path, name));
  try {
    return result.ok ? JSON.parse(result.stdout.trim()) : { present: false, error: true };
  } catch {
    return { present: false, error: true };
  }
}

/** Domain membership (DomainRole 4 and 5: domain controllers), and the Windows build. Null when it cannot be read: the installer then goes on. */
export async function machineContext({ exec = execFile } = {}) {
  const result = await powershell(exec, MACHINE_INFO, {});
  try {
    return result.ok ? JSON.parse(result.stdout.trim()) : null;
  } catch {
    return null;
  }
}

/** Starts this executable again as administrator (UAC prompt). False when the person declines or cannot elevate. */
export async function relaunchElevated({ exe, dir }, { exec = execFile } = {}) {
  const result = await powershell(exec, ELEVATE, { HSA_EXE: exe, HSA_DIR: dir });
  return result.ok;
}

export const legacyTaskInfo = (options = {}) => taskInfo({ ...options, path: '\\', name: LEGACY_TASK_NAME });

export async function startTask({ exec = execFile } = {}) {
  const result = await powershell(exec, TASK_START, taskEnv());
  if (!result.ok) throw Object.assign(new Error('task start failed'), { code: 'TASK_FAILED', detail: `exit ${result.code}` });
}

export async function removeTask({ exec = execFile, path = TASK_PATH, name = TASK_NAME } = {}) {
  await powershell(exec, TASK_REMOVE, taskEnv(path, name));
}

/** Task Scheduler results an administrator meets in practice, in words. */
export function taskResultMessage(code) {
  const known = {
    0: 'Dernière exécution réussie.',
    267009: 'En cours d’exécution.',
    267011: 'La tâche n’a pas encore été exécutée.',
    2147943785: 'Le compte d’exécution n’a pas le droit « Ouvrir une session en tant que tâche » (0x80070569).',
    2147942402: 'Exécutable introuvable : réinstallez l’agent (0x80070002).',
    2147942405: 'Accès refusé au lancement de la tâche (0x80070005).',
    2147943726: 'Échec d’ouverture de session du compte (mot de passe du gMSA non récupérable par cette machine ?) (0x8007052E).',
  };
  if (known[code]) return known[code];
  if (code > 0 && code < 256) return `L’agent s’est terminé avec le code ${code} (voir la table des codes de sortie).`;
  return `Code ${code}.`;
}
