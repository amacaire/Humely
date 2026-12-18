import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { hostname as osHostname, release as osRelease } from 'node:os';
import { win32 } from 'node:path';

/**
 * Which machine this is, without disclosing anything: the host name (shown in Humely so that an administrator recognises the agent) and a hash of the
 * Windows MachineGuid (never the GUID itself). The hash lets Humely recognise a reinstallation of the same machine and replace its previous agent instead
 * of keeping two. Sysprep gives every clone a new MachineGuid, so cloned images do not share it.
 */
const MACHINE_GUID = /MachineGuid\s+REG_SZ\s+([0-9a-fA-F-]{36})/;

export function machineIdFrom(raw) {
  if (!raw) return null;
  return createHash('sha256').update(`humely-sentinel-machine:${String(raw).trim().toLowerCase()}`).digest('hex');
}

function readMachineGuid(exec, env) {
  const reg = win32.join(env.SystemRoot ?? env.windir ?? 'C:\\Windows', 'System32', 'reg.exe');
  return new Promise((resolve) => {
    exec(reg, ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], { windowsHide: true, timeout: 15_000 }, (error, stdout) => {
      resolve(error ? null : MACHINE_GUID.exec(String(stdout))?.[1] ?? null);
    });
  });
}

export async function machineIdentity({ platform = process.platform, exec = execFile, env = process.env, readFileImpl = readFile } = {}) {
  let raw = null;
  if (platform === 'win32') raw = await readMachineGuid(exec, env);
  else raw = await readFileImpl('/etc/machine-id', 'utf8').catch(() => null);
  const name = (env.COMPUTERNAME ?? osHostname() ?? '').trim().slice(0, 255);
  return { hostname: /^[A-Za-z0-9._-]{1,255}$/.test(name) ? name : null, machineId: machineIdFrom(raw), osRelease: osRelease() };
}
