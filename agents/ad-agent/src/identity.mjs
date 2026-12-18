import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { AgentError } from './errors.mjs';
import { HumelyClient, newAgentKeyPair } from './client.mjs';
import { openCredential, protectionOf, sealCredential } from './credential.mjs';
import { assertCredentialFilePrivate } from './protect.mjs';

/**
 * The agent's identity: an Ed25519 key pair made on this machine. The private key is sealed (DPAPI on Windows, for the account that runs the agent)
 * in credential.json and never leaves; Humely only knows the public key. Enrollment, rotation and loading all go through here.
 */
export const TOKEN_FORMAT = /^hse_[A-Za-z0-9_-]{20,200}$/;

export function writeCredentialFile(file, credential) {
  const temp = `${file}.tmp`;
  writeFileSync(temp, JSON.stringify(credential), { mode: 0o600 });
  renameSync(temp, file);
}

export function readCredentialFile(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw new AgentError('CREDENTIAL_INVALID');
  }
}

export const nextCredentialFile = (file) => `${file}.next`;

export async function clientFor(config, { credentialFile = config.credentialFile, checkAcl = true, deps = {} } = {}) {
  // SEC-09: an exposed credential file is a stolen identity waiting to happen: the agent refuses to run until it is restricted.
  if (checkAcl) await assertCredentialFilePrivate(credentialFile, deps);
  const stored = readCredentialFile(credentialFile);
  const { agentId, privateKey, secret } = await openCredential(stored, deps);
  return { client: new HumelyClient({ apiUrl: config.apiUrl, agentId, privateKey, secret, ...(deps.clientOptions ?? {}) }), agentId, stored };
}

/** Exchanges a token for an identity. The key is sealed BEFORE the token is spent, so that a DPAPI failure leaves the token usable (SEC-09). */
export async function enroll({ config, token, version, machine = {}, deps = {} }) {
  if (!TOKEN_FORMAT.test(String(token ?? ''))) throw new AgentError(token ? 'TOKEN_FORMAT' : 'NO_TOKEN');
  const { publicKey, privateKey } = newAgentKeyPair();
  const protection = protectionOf(config, deps.platform);
  const sealed = await sealCredential('pending', privateKey, { protection, ...(deps.exec ? { exec: deps.exec } : {}) });
  const { agentId } = await new HumelyClient({ apiUrl: config.apiUrl, ...(deps.clientOptions ?? {}) }).enroll(token, version, publicKey, machine);
  writeCredentialFile(config.credentialFile, { ...sealed, agentId, createdAt: new Date().toISOString() });
  return { agentId, protection };
}

/**
 * Rotation: the new key is sealed and written beside the current one first, then announced to Humely with a request signed by the current key, then
 * put in place. If the process dies between the two last steps, recoverRotation() finds out at the next start which of the two keys Humely accepts.
 */
export async function rotate({ config, client, agentId, deps = {} }) {
  const { publicKey, privateKey } = newAgentKeyPair();
  const sealed = await sealCredential(agentId, privateKey, { protection: protectionOf(config, deps.platform), ...(deps.exec ? { exec: deps.exec } : {}) });
  const next = nextCredentialFile(config.credentialFile);
  writeCredentialFile(next, { ...sealed, createdAt: new Date().toISOString() });
  try {
    await client.rotateKey(publicKey);
  } catch (error) {
    // Refused: the current key stays the only one. Unanswered: the next start decides (recoverRotation).
    if (typeof error.status === 'number') rmSync(next, { force: true });
    throw error;
  }
  renameSync(next, config.credentialFile);
  return { rotated: true };
}

export async function recoverRotation({ config, version, deps = {} }) {
  const next = nextCredentialFile(config.credentialFile);
  if (!existsSync(next)) return 'NONE';
  try {
    const { client } = await clientFor(config, { credentialFile: next, deps });
    await client.heartbeat({ agentVersion: version });
    renameSync(next, config.credentialFile);
    return 'PROMOTED';
  } catch {
    rmSync(next, { force: true });
    return 'DISCARDED';
  }
}
