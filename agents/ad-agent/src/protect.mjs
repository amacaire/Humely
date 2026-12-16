import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { win32 } from 'node:path';

/**
 * SEC-09: the agent's private key on disk. On Windows it is encrypted with DPAPI, bound to the account that runs the agent: a copy of the file taken
 * elsewhere, or read by another account, decrypts nothing. And the agent refuses to start if the file is readable by a broad group.
 * PowerShell is always the system one, by absolute path, with fixed arguments: the key and the file path travel by standard input and environment only.
 */

/** The Windows PowerShell of the system, never one found on the PATH (a planted powershell.exe would otherwise run with the agent's identity). */
export function systemPowerShell(env = process.env) {
  return win32.join(env.SystemRoot ?? env.windir ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
}

const PS_ARGS = ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command'];
const PROTECT = "Add-Type -AssemblyName System.Security; $b=[Text.Encoding]::UTF8.GetBytes([Console]::In.ReadToEnd()); [Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect($b,$null,'CurrentUser'))";
const UNPROTECT = "Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd().Trim()); [Console]::Out.Write([Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect($b,$null,'CurrentUser')))";
// SIDs, not names: names are translated on a French or German Windows.
const ACL = "(Get-Acl -LiteralPath $env:HUMELY_CREDENTIAL_FILE).Access | Where-Object { $_.AccessControlType -eq 'Allow' } | ForEach-Object { try { $_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value } catch { $_.IdentityReference.Value } }";

function powershell(exec, script, { input, env } = {}) {
  return new Promise((resolve, reject) => {
    const child = exec(systemPowerShell(), [...PS_ARGS, script], { windowsHide: true, timeout: 60_000, env: { ...process.env, ...env } }, (error, stdout) => {
      if (error) return reject(Object.assign(new Error('PowerShell refused the operation'), { code: 'CREDENTIAL_PROTECTION_FAILED' }));
      resolve(String(stdout).trim());
    });
    if (input !== undefined) {
      child?.stdin?.end(input);
    }
  });
}

export const protectSecret = (plain, exec = execFile) => powershell(exec, PROTECT, { input: plain });
export const unprotectSecret = (protectedB64, exec = execFile) => powershell(exec, UNPROTECT, { input: protectedB64 });

/** Everyone, Anonymous, Authenticated Users, BUILTIN\Users, BUILTIN\Guests, and Domain Users / Domain Guests of any domain. */
const BROAD = [/^S-1-1-0$/, /^S-1-5-7$/, /^S-1-5-11$/, /^S-1-5-32-545$/, /^S-1-5-32-546$/, /^S-1-5-21-\d+-\d+-\d+-51[34]$/];
export function broadReaders(sids) {
  return sids.filter((sid) => BROAD.some((pattern) => pattern.test(sid)));
}

/** Refuses to go on when the credential file can be read by others than the agent's account and the administrators. */
export async function assertCredentialFilePrivate(path, { platform = process.platform, exec = execFile, statImpl = stat } = {}) {
  if (platform === 'win32') {
    const sids = (await powershell(exec, ACL, { env: { HUMELY_CREDENTIAL_FILE: path } })).split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const broad = broadReaders(sids);
    if (broad.length > 0) throw Object.assign(new Error(`the credential file is readable by broad groups (${broad.join(', ')}): restrict it (see the documentation)`), { code: 'CREDENTIAL_FILE_EXPOSED' });
    return;
  }
  const { mode } = await statImpl(path);
  if ((mode & 0o077) !== 0) throw Object.assign(new Error('the credential file is readable by other accounts: chmod 600 it'), { code: 'CREDENTIAL_FILE_EXPOSED' });
}
