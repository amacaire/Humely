import type { MicrosoftConfig } from '../integrations/microsoft/microsoft.config';
import { loadCertificateCredential, MICROSOFT_GRAPH_BASE, MICROSOFT_LOGIN_BASE } from '../integrations/microsoft/microsoft.config';

/**
 * Sentinel's own Entra application, separate from the directory-import one: an organisation that only imports its employees never grants security-report permissions, and
 * withdrawing one consent leaves the other untouched. Same model otherwise: one multi-tenant application, app-only access, no per-client secret stored.
 */
export function sentinelMicrosoftConfig(): MicrosoftConfig | null {
  const clientId = process.env.SENTINEL_MICROSOFT_CLIENT_ID;
  const clientSecret = process.env.SENTINEL_MICROSOFT_CLIENT_SECRET;
  // Preferred (SEC-05): a certificate, named by file paths. It replaces the secret, which can then be removed from the environment.
  const certificate = loadCertificateCredential(process.env.SENTINEL_MICROSOFT_CERTIFICATE_PATH, process.env.SENTINEL_MICROSOFT_PRIVATE_KEY_PATH);
  if (!clientId || (!clientSecret && !certificate)) return null;
  const apiBase = process.env.API_URL ?? 'http://localhost:3001';
  return {
    clientId,
    clientSecret,
    certificate: certificate ?? undefined,
    redirectUri: process.env.SENTINEL_MICROSOFT_REDIRECT_URI ?? `${apiBase}/api/v1/sentinel/connections/microsoft/callback`,
    webUrl: process.env.APP_URL ?? 'http://localhost:3000',
  };
}

const LOOPBACK = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;

/** A stand-in for Microsoft, for automated tests only. Outside production and on loopback only: this URL would otherwise receive the application secret. */
function testHost(): string | null {
  const host = process.env.SENTINEL_GRAPH_TEST_HOST;
  if (!host || process.env.NODE_ENV === 'production' || !LOOPBACK.test(host)) return null;
  return host;
}

export const sentinelGraphBase = () => {
  const host = testHost();
  return host ? `${host}/v1.0` : MICROSOFT_GRAPH_BASE;
};
export const sentinelLoginBase = () => testHost() ?? MICROSOFT_LOGIN_BASE;

/**
 * Where Sentinel's jobs and schedules run (PERF-02, SEC-04).
 *  - `all` (default): in the API process, as before.
 *  - `producer`: the API only enqueues (SENTINEL_WORKER=external). Requires Redis, and a `worker` process running dist/sentinel/sentinel-worker.main.
 *  - `worker`: that separate process. It loads Sentinel alone (sentinel-worker.module.ts), with its own memory limit, so a large or abusive upload
 *    cannot exhaust the process that serves every organisation.
 */
export type SentinelProcessRole = 'all' | 'producer' | 'worker';
export function sentinelProcessRole(env: NodeJS.ProcessEnv = process.env): SentinelProcessRole {
  if (env.SENTINEL_PROCESS_ROLE === 'worker') return 'worker';
  if (env.SENTINEL_WORKER === 'external' && env.REDIS_ENABLED !== 'false' && Boolean(env.REDIS_URL)) return 'producer';
  return 'all';
}
