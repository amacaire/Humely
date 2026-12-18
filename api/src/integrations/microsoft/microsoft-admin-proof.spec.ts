import { proveTenantAdmin, type AdminProofClient } from './microsoft-admin-proof';
import { MicrosoftIntegrationError } from './microsoft-errors';
import { oidcFlowSecrets } from './microsoft-oidc';

const TENANT = '11111111-2222-4333-8444-555555555555';
const CLIENT = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const ADMIN = '00000000-0000-4000-a000-000000000001';
const KEY = 'test-key-0123456789abcdef0123456789abcdef';
const NOW = 1_800_000_000;
const STATE = 'single-use-state';
const secrets = oidcFlowSecrets(STATE, KEY);
const idToken = (over: Record<string, unknown> = {}) => `h.${Buffer.from(JSON.stringify({ iss: `https://login.microsoftonline.com/${TENANT}/v2.0`, aud: CLIENT, tid: TENANT, oid: ADMIN, nonce: secrets.nonce, exp: NOW + 600, ...over })).toString('base64url')}.s`;

function fakeClient(over: Partial<{ token: string | Error; admin: boolean | Error }> = {}) {
  const calls: { verifier?: string; adminOf?: string } = {};
  const client: AdminProofClient = {
    redeemSignInCode: async (_tenant, input) => {
      calls.verifier = input.codeVerifier;
      const token = over.token ?? idToken();
      if (token instanceof Error) throw token;
      return token;
    },
    tenantConsentAdmin: async (_tenant, oid) => {
      calls.adminOf = oid;
      const admin = over.admin ?? true;
      if (admin instanceof Error) throw admin;
      return admin;
    },
  };
  return { client, calls };
}
const prove = (client: AdminProofClient, over: Partial<Parameters<typeof proveTenantAdmin>[1]> = {}) => proveTenantAdmin(client, { tenantId: TENANT, clientId: CLIENT, redirectUri: 'https://api.example/cb', state: STATE, code: 'c', key: KEY, nowSeconds: NOW, ...over });

describe('proveTenantAdmin', () => {
  it('proves a signed-in administrator of the tenant, redeeming the code with the PKCE verifier of this very state', async () => {
    const { client, calls } = fakeClient();
    expect(await prove(client)).toEqual({ ok: true, objectId: ADMIN });
    expect(calls.verifier).toBe(secrets.codeVerifier);
    expect(calls.adminOf).toBe(ADMIN);
  });
  it('a cancelled sign-in (error, or no code) proves nothing and redeems nothing', async () => {
    const { client, calls } = fakeClient();
    expect(await prove(client, { error: 'access_denied' })).toMatchObject({ ok: false, code: 'ADMIN_SIGN_IN_CANCELLED' });
    expect(await prove(client, { code: undefined })).toMatchObject({ ok: false, code: 'ADMIN_SIGN_IN_CANCELLED' });
    expect(calls.verifier).toBeUndefined();
  });
  it('an invented code (refused by Microsoft) proves nothing', async () => {
    expect(await prove(fakeClient({ token: new MicrosoftIntegrationError('CONSENT_DENIED', 403) }).client)).toMatchObject({ ok: false, code: 'ADMIN_PROOF_FAILED' });
  });
  it('an ID token of another tenant, or of another sign-in, proves nothing, and the directory is not even asked', async () => {
    const other = fakeClient({ token: idToken({ tid: '99999999-2222-4333-8444-555555555555' }) });
    expect(await prove(other.client)).toEqual({ ok: false, code: 'ADMIN_PROOF_FAILED', reason: 'TENANT' });
    expect(other.calls.adminOf).toBeUndefined();
    expect(await prove(fakeClient({ token: idToken({ nonce: 'x' }) }).client)).toEqual({ ok: false, code: 'ADMIN_PROOF_FAILED', reason: 'NONCE' });
    // The same code replayed under another state: the nonce derived from that state does not match.
    expect(await prove(fakeClient().client, { state: 'another-state' })).toEqual({ ok: false, code: 'ADMIN_PROOF_FAILED', reason: 'NONCE' });
  });
  it('a real member of the tenant who is not an administrator cannot connect it', async () => {
    expect(await prove(fakeClient({ admin: false }).client)).toMatchObject({ ok: false, code: 'NOT_TENANT_ADMIN' });
  });
  it('a directory that refuses the role read is a failure to prove, never a yes', async () => {
    expect(await prove(fakeClient({ admin: new MicrosoftIntegrationError('PERMISSION_DENIED', 403) }).client)).toMatchObject({ ok: false, code: 'ADMIN_PROOF_UNAVAILABLE' });
    expect(await prove(fakeClient({ admin: new MicrosoftIntegrationError('TIMEOUT', 504) }).client)).toMatchObject({ ok: false, code: 'TIMEOUT' });
    expect(await prove(fakeClient({ admin: new Error('boom') }).client)).toMatchObject({ ok: false, code: 'GRAPH_UNAVAILABLE' });
  });
});
