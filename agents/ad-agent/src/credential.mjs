import { execFile } from 'node:child_process';
import { protectSecret, unprotectSecret } from './protect.mjs';

/**
 * The credential file (SEC-09). Shapes it can hold:
 *  - { agentId, privateKeyDpapi }   1.1.0 on Windows (default): the Ed25519 private key encrypted with DPAPI for the agent's account;
 *  - { agentId, privateKey }        elsewhere, or with `credentialProtection: "file"` (the file's rights are then the only protection);
 *  - { agentId, secret }            an agent enrolled before 1.1.0 (HMAC), still accepted by Humely until it is enrolled again.
 */
export function protectionOf(config, platform = process.platform) {
  if (config?.credentialProtection === 'file') return 'file';
  if (config?.credentialProtection === 'dpapi') return 'dpapi';
  return platform === 'win32' ? 'dpapi' : 'file';
}

export async function sealCredential(agentId, privateKey, { protection, exec = execFile }) {
  if (protection === 'dpapi') return { agentId, privateKeyDpapi: await protectSecret(privateKey, exec) };
  return { agentId, privateKey };
}

export async function openCredential(credential, { exec = execFile } = {}) {
  if (!credential?.agentId) throw Object.assign(new Error('the credential file has no agent id'), { code: 'CREDENTIAL_INVALID' });
  if (credential.privateKeyDpapi) return { agentId: credential.agentId, privateKey: await unprotectSecret(credential.privateKeyDpapi, exec) };
  return { agentId: credential.agentId, privateKey: credential.privateKey, secret: credential.secret };
}
