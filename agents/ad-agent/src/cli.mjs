#!/usr/bin/env node
import { chmod, readFile, writeFile } from 'node:fs/promises';
import { AGENT_VERSION, runOnce } from './agent.mjs';
import { HumelyClient, newAgentKeyPair } from './client.mjs';
import { openCredential, protectionOf, sealCredential } from './credential.mjs';
import { assertCredentialFilePrivate } from './protect.mjs';
import { collectorFor } from './collector.mjs';

const USAGE = `Humely Sentinel AD agent ${AGENT_VERSION}
  enroll --config <file>     Exchange a one-time token (read from the HUMELY_ENROLLMENT_TOKEN variable) for this agent's credential
  run --config <file>        Collect once and send
  heartbeat --config <file>  Check that Humely accepts this agent
  version                    Print the version`;

function arg(name) {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
}
const log = (message) => console.log(`${new Date().toISOString()} ${message}`);

async function loadConfig() {
  const path = arg('--config');
  if (!path) throw new Error('--config is required');
  const config = JSON.parse(await readFile(path, 'utf8'));
  if (!config.apiUrl || !config.credentialFile) throw new Error('apiUrl and credentialFile are required in the configuration');
  return config;
}

async function clientFrom(config) {
  // SEC-09: an exposed credential file is a stolen identity waiting to happen: the agent refuses to run until it is restricted.
  await assertCredentialFilePrivate(config.credentialFile);
  const { agentId, privateKey, secret } = await openCredential(JSON.parse(await readFile(config.credentialFile, 'utf8')));
  return new HumelyClient({ apiUrl: config.apiUrl, agentId, privateKey, secret });
}

async function main() {
  const command = process.argv[2];
  if (command === 'version') return console.log(AGENT_VERSION);
  if (command === 'enroll') {
    const config = await loadConfig();
    // Through the environment, not an argument: a command line is visible to every process on the machine and often logged.
    const token = process.env.HUMELY_ENROLLMENT_TOKEN;
    if (!token) throw new Error('HUMELY_ENROLLMENT_TOKEN is not set');
    // The key pair is made here: only the public key is sent, the private key is written to the credential file and nowhere else (SEC-03).
    const { publicKey, privateKey } = newAgentKeyPair();
    const protection = protectionOf(config);
    // SEC-09: the key is sealed BEFORE the token is spent, so that a DPAPI failure leaves the token usable.
    const placeholder = await sealCredential('pending', privateKey, { protection });
    const { agentId } = await new HumelyClient({ apiUrl: config.apiUrl }).enroll(token, AGENT_VERSION, publicKey);
    await writeFile(config.credentialFile, JSON.stringify({ ...placeholder, agentId }), { mode: 0o600 });
    await chmod(config.credentialFile, 0o600);
    return log(`enrolled as agent ${agentId} (key protection: ${protection}). Restrict ${config.credentialFile} to the service account (see the documentation): the agent refuses to run while it is readable by a broad group.`);
  }
  if (command === 'heartbeat') {
    await (await clientFrom(await loadConfig())).heartbeat({ agentVersion: AGENT_VERSION });
    return log('accepted by Humely');
  }
  if (command === 'run') {
    const config = await loadConfig();
    await runOnce({ client: await clientFrom(config), collect: collectorFor(config), log });
    return undefined;
  }
  console.log(USAGE);
  process.exitCode = command ? 1 : 0;
  return undefined;
}

main().catch((error) => {
  // The message alone: never the object, which could carry a request and its headers.
  console.error(`error: ${error.message}${error.code ? ` [${error.code}]` : ''}`);
  process.exitCode = 1;
});
