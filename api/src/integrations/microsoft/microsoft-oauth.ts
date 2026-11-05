import { createHash, randomBytes } from 'node:crypto';
import { MICROSOFT_LOGIN_BASE, type MicrosoftConfig } from './microsoft.config';

/** The OAuth state is what ties a callback to the admin who started it. Random, single-use, and only its hash is stored. */
export function newOAuthState(): string {
  return randomBytes(32).toString('base64url');
}

export function hashOAuthState(state: string): string {
  return createHash('sha256').update(state).digest('hex');
}

/** Entra tenant identifiers are GUIDs. Anything else is refused before it reaches a URL. */
const TENANT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isTenantId(value: unknown): value is string {
  return typeof value === 'string' && TENANT_ID.test(value);
}

/**
 * Admin-consent URL for the multi-tenant application, addressed to the tenant the admin typed. Entra shows the consent page
 * of that tenant only, and redirects back with the same state.
 */
export function adminConsentUrl(config: MicrosoftConfig, state: string, tenantId: string): string {
  const params = new URLSearchParams({ client_id: config.clientId, redirect_uri: config.redirectUri, state });
  return `${MICROSOFT_LOGIN_BASE}/${tenantId}/adminconsent?${params.toString()}`;
}

/** Only https Microsoft Graph user pages may be followed: a tampered nextLink must never make us call another host. */
export function isAllowedGraphNextLink(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === 'graph.microsoft.com' && parsed.pathname.startsWith('/v1.0/users');
  } catch {
    return false;
  }
}
