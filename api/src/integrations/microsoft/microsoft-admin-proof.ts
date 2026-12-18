import { MicrosoftIntegrationError } from './microsoft-errors';
import { checkIdToken, oidcFlowSecrets, type IdTokenRefusal } from './microsoft-oidc';

/** What a Microsoft client must offer to prove an administrator. Both Graph clients (directory import, Sentinel) do. */
export type AdminProofClient = {
  redeemSignInCode(tenantId: string, input: { code: string; redirectUri: string; codeVerifier: string }): Promise<string>;
  tenantConsentAdmin(tenantId: string, userObjectId: string): Promise<boolean>;
};

export type AdminProofFailure = 'ADMIN_SIGN_IN_CANCELLED' | 'ADMIN_PROOF_FAILED' | 'NOT_TENANT_ADMIN' | 'ADMIN_PROOF_UNAVAILABLE' | 'GRAPH_UNAVAILABLE' | 'TIMEOUT' | 'RATE_LIMITED';
export type AdminProof = { ok: true; objectId: string } | { ok: false; code: AdminProofFailure; reason: IdTokenRefusal | AdminProofFailure };

/**
 * Step 3 of a Microsoft connection, shared by every integration: the person who consented signed in to the tenant; prove that they administer it.
 * The ID token must belong to this very sign-in and tenant, and the directory must show them, right now, as able to grant the application's permissions.
 * A refusal of the directory read is a failure to prove, never a "yes".
 */
export async function proveTenantAdmin(client: AdminProofClient, input: { tenantId: string; clientId: string; redirectUri: string; state: string; code?: string; error?: string; key: string; nowSeconds: number }): Promise<AdminProof> {
  if (input.error || !input.code) return { ok: false, code: 'ADMIN_SIGN_IN_CANCELLED', reason: 'ADMIN_SIGN_IN_CANCELLED' };
  const secrets = oidcFlowSecrets(input.state, input.key);
  let idToken: string;
  try {
    idToken = await client.redeemSignInCode(input.tenantId, { code: input.code, redirectUri: input.redirectUri, codeVerifier: secrets.codeVerifier });
  } catch {
    return { ok: false, code: 'ADMIN_PROOF_FAILED', reason: 'ADMIN_PROOF_FAILED' };
  }
  const identity = checkIdToken(idToken, { clientId: input.clientId, tenantId: input.tenantId, nonce: secrets.nonce, nowSeconds: input.nowSeconds });
  if (!identity.ok) return { ok: false, code: 'ADMIN_PROOF_FAILED', reason: identity.reason };
  try {
    if (await client.tenantConsentAdmin(input.tenantId, identity.objectId)) return { ok: true, objectId: identity.objectId };
    return { ok: false, code: 'NOT_TENANT_ADMIN', reason: 'NOT_TENANT_ADMIN' };
  } catch (error) {
    const code = error instanceof MicrosoftIntegrationError ? error.code : 'GRAPH_UNAVAILABLE';
    const failure: AdminProofFailure = code === 'PERMISSION_DENIED' || code === 'CONSENT_REQUIRED' ? 'ADMIN_PROOF_UNAVAILABLE' : code === 'TIMEOUT' || code === 'RATE_LIMITED' ? code : 'GRAPH_UNAVAILABLE';
    return { ok: false, code: failure, reason: failure };
  }
}
