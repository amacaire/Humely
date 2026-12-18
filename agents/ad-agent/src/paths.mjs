import { dirname, join, win32 } from 'node:path';

/**
 * Where everything lives. On Windows the layout is fixed:
 *   %ProgramFiles%\Humely\Sentinel Agent\HumelySentinelAgent.exe      (administrators write, everyone reads: Program Files' own ACL)
 *   %ProgramFiles%\Humely\Sentinel Agent\collector\Collect-AdSnapshot.ps1
 *   %ProgramData%\HumelySentinel\config.json, credential.json, state.json, logs\   (SYSTEM, Administrators, the agent's identity: nobody else)
 * The data directory is the one agents 1.0 and 1.1 already used, so an agent enrolled before keeps its identity.
 * Elsewhere (tests, Linux), everything follows the configuration file's directory.
 */
export const TASK_PATH = '\\Humely\\';
export const TASK_NAME = 'Sentinel Agent';
export const LEGACY_TASK_NAME = 'Humely Sentinel';
export const EXE_NAME = 'HumelySentinelAgent.exe';

export function windowsLayout(env = process.env) {
  const programFiles = env.ProgramW6432 ?? env.ProgramFiles ?? 'C:\\Program Files';
  const programData = env.ProgramData ?? 'C:\\ProgramData';
  // POSIX roots only in tests, which run the installer against a temporary directory.
  const j = programData.startsWith('/') ? join : win32.join;
  const installDir = j(programFiles, 'Humely', 'Sentinel Agent');
  const dataDir = j(programData, 'HumelySentinel');
  return {
    installDir,
    exe: j(installDir, EXE_NAME),
    collector: j(installDir, 'collector', 'Collect-AdSnapshot.ps1'),
    dataDir,
    configFile: j(dataDir, 'config.json'),
    credentialFile: j(dataDir, 'credential.json'),
  };
}

/** The configuration file to use: --config, then HUMELY_SENTINEL_CONFIG, then the Windows default. */
export function configPath({ arg, env = process.env, platform = process.platform } = {}) {
  if (arg) return arg;
  if (env.HUMELY_SENTINEL_CONFIG) return env.HUMELY_SENTINEL_CONFIG;
  return platform === 'win32' ? windowsLayout(env).configFile : null;
}

/** Files that sit beside the configuration. */
export function dataFiles(configFile) {
  const windowsPath = configFile.includes('\\') && !configFile.includes('/');
  const dir = (windowsPath ? win32.dirname : dirname)(configFile);
  const join_ = windowsPath ? win32.join : join;
  return { dataDir: dir, stateFile: join_(dir, 'state.json'), logsDir: join_(dir, 'logs'), pendingTokenFile: join_(dir, 'enrollment.token'), lockFile: join_(dir, 'agent.lock'), collectRequestFile: join_(dir, 'collect.requested') };
}
