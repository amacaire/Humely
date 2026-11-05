import type { MicrosoftConfig } from '../integrations/microsoft/microsoft.config';
import { MICROSOFT_GRAPH_BASE, MICROSOFT_LOGIN_BASE } from '../integrations/microsoft/microsoft.config';

/**
 * Sentinel's own Entra application, separate from the directory-import one: an organisation that only imports its employees never grants security-report permissions, and
 * withdrawing one consent leaves the other untouched. Same model otherwise: one multi-tenant application, app-only access, no per-client secret stored.
 */
export function sentinelMicrosoftConfig(): MicrosoftConfig | null {
  const clientId = process.env.SENTINEL_MICROSOFT_CLIENT_ID;
  const clientSecret = process.env.SENTINEL_MICROSOFT_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  const apiBase = process.env.API_URL ?? 'http://localhost:3001';
  return {
    clientId,
    clientSecret,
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
