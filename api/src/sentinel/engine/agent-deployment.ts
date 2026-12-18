/**
 * Deployment of the Active Directory agent (1.2.0): pure rules, tested in agent-deployment.spec.ts.
 *
 * Two levels, never mixed:
 *  - a deployment key (bootstrap): short-lived, limited to N machines, ONE connection of ONE organisation, revocable, stored as a hash, never an agent
 *    credential and never in a URL;
 *  - the agent's identity: an Ed25519 key pair made on each machine at enrollment. Humely keeps the public key only; one compromised machine is revoked
 *    alone.
 */
export const DEPLOYMENT_LIMITS = {
  /** Never more machines than live agents a connection may have: a key cannot be a way around that bound. */
  maxUsesPerKey: 10,
  minTtlHours: 1,
  maxTtlHours: 168,
  defaultTtlHours: 24,
  activeKeysPerConnection: 20,
} as const;

export const DEPLOYMENT_MODES = ['MANUAL', 'GPO', 'INTUNE', 'SCCM', 'PDQ', 'SCRIPT'] as const;
export type DeploymentMode = (typeof DEPLOYMENT_MODES)[number];

export type RunAs = { mode: 'NetworkService' } | { mode: 'gMSA'; account: string };
/** DOMAIN\name$ : a group managed service account. Anything else (a user with a password to store) is refused on purpose. */
export const GMSA_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}\\[A-Za-z0-9][A-Za-z0-9._-]{0,62}\$$/;

export function parseRunAs(value: unknown): RunAs | null {
  if (!value || typeof value !== 'object') return { mode: 'NetworkService' };
  const { mode, account } = value as { mode?: unknown; account?: unknown };
  if (mode === undefined || mode === 'NetworkService') return { mode: 'NetworkService' };
  if (mode === 'gMSA' && typeof account === 'string' && GMSA_PATTERN.test(account.trim())) return { mode: 'gMSA', account: account.trim() };
  return null;
}

export type EnrollmentKeyRefusal = 'ENROLLMENT_KEY_REVOKED' | 'ENROLLMENT_KEY_EXPIRED' | 'ENROLLMENT_KEY_EXHAUSTED';

/** Why a key, found by its hash, may not enroll one more machine. Order matters: a revoked key says so even once expired. */
export function enrollmentKeyRefusal(key: { revokedAt: Date | null; expiresAt: Date; usedCount: number; maxUses: number }, now: Date): EnrollmentKeyRefusal | null {
  if (key.revokedAt) return 'ENROLLMENT_KEY_REVOKED';
  if (key.expiresAt.getTime() <= now.getTime()) return 'ENROLLMENT_KEY_EXPIRED';
  if (key.usedCount >= key.maxUses) return 'ENROLLMENT_KEY_EXHAUSTED';
  return null;
}

/** State of a key for the interface. */
export function enrollmentKeyState(key: { revokedAt: Date | null; expiresAt: Date; usedCount: number; maxUses: number }, now: Date): 'ACTIVE' | 'REVOKED' | 'EXPIRED' | 'EXHAUSTED' {
  const refusal = enrollmentKeyRefusal(key, now);
  return refusal === null ? 'ACTIVE' : refusal === 'ENROLLMENT_KEY_REVOKED' ? 'REVOKED' : refusal === 'ENROLLMENT_KEY_EXPIRED' ? 'EXPIRED' : 'EXHAUSTED';
}

export const HOSTNAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,254}$/;
export const MACHINE_ID_PATTERN = /^[0-9a-f]{64}$/;

/**
 * humely-deployment.json, as put in the downloaded package. Schema 1, read by HumelySentinelAgent.exe (src/commands.mjs, parseDeployment).
 * The only secret is the deployment key's token, which expires and is limited; everything else is configuration.
 */
export function deploymentDocument(input: { apiUrl: string; token: string; expiresAt: Date; maxUses: number; connectionLabel: string; organizationName: string; runAs: RunAs; mode: DeploymentMode }) {
  return {
    schema: 1,
    comment: 'Fichier de déploiement Humely Sentinel. Contient un jeton d’enrôlement temporaire : ne le diffusez qu’aux machines ciblées. Il expire à la date indiquée et ne sert qu’au nombre de machines prévu.',
    organization: input.organizationName,
    connection: input.connectionLabel,
    apiUrl: input.apiUrl,
    enrollmentToken: input.token,
    expiresAt: input.expiresAt.toISOString(),
    maxMachines: input.maxUses,
    deploymentMode: input.mode,
    runAs: input.runAs,
  };
}
