import { MicrosoftIntegrationError } from './microsoft-errors';
import { idBatches, MicrosoftGraphClient, retryDelayMs } from './microsoft-graph.client';

const config = { clientId: 'app', clientSecret: 'secret', redirectUri: 'https://api.test/cb', webUrl: 'https://app.test' };
const TENANT = '72f988bf-86f1-41af-91ab-2d7cd011db47';
const json = (body: unknown, init: { status?: number; headers?: Record<string, string> } = {}) =>
  new Response(JSON.stringify(body), { status: init.status ?? 200, headers: { 'content-type': 'application/json', ...init.headers } });

/** Routes fake responses by URL; the sleep is recorded instead of waited. */
function harness(routes: Array<(url: string, init?: RequestInit) => Response | undefined>) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const sleeps: number[] = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    for (const route of routes) {
      const response = route(String(url), init);
      if (response) return response;
    }
    throw new Error(`unexpected url ${url}`);
  }) as unknown as typeof fetch;
  const client = new MicrosoftGraphClient(config, fetchImpl, async (ms) => { sleeps.push(ms); }, () => 0);
  return { client, calls, sleeps };
}

const tokenOk = (url: string) => (url.includes('/oauth2/v2.0/token') ? json({ access_token: 'tok', expires_in: 3600 }) : undefined);

describe('MicrosoftGraphClient', () => {
  it('reads selected users in batches of 15 with an id filter, and drops malformed ids', async () => {
    const seen: string[] = [];
    const ids = Array.from({ length: 16 }, (_, i) => `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`);
    const { client } = harness([
      tokenOk,
      (url) => {
        if (!url.includes('/users?')) return undefined;
        const filter = new URL(url).searchParams.get('$filter') ?? '';
        seen.push(filter);
        return json({ value: [{ id: filter.slice(0, 60), mail: 'a@x.fr' }] });
      },
    ]);
    const users = await client.usersByIds(TENANT, [...ids, "x') or (id eq 'y"]);
    expect(seen).toHaveLength(2);
    expect(seen[0].split(',').length).toBe(15);
    expect(seen.join('')).not.toContain('y');
    expect(users).toHaveLength(2);
  });

  it('follows a page cursor only when it is a genuine Graph users page', async () => {
    const { client } = harness([tokenOk, (url) => (url.startsWith('https://graph.microsoft.com/v1.0/users?$skiptoken') ? json({ value: [{ id: '1' }] }) : undefined)]);
    await expect(client.userPage(TENANT, { top: 5, nextLink: 'https://graph.microsoft.com/v1.0/users?$skiptoken=p2' })).resolves.toMatchObject({ value: [{ id: '1' }] });
    await expect(client.userPage(TENANT, { top: 5, nextLink: 'https://evil.example.test/v1.0/users?$skiptoken=p2' })).rejects.toMatchObject({ code: 'GRAPH_UNAVAILABLE' });
  });

  it('refuses a nextLink pointing outside Microsoft Graph', async () => {
    const { client } = harness([
      tokenOk,
      () => json({ value: [], '@odata.nextLink': 'https://evil.example.test/v1.0/users?$skiptoken=x' }),
    ]);
    await expect(client.userPage(TENANT, { top: 5 })).rejects.toMatchObject({ code: 'GRAPH_UNAVAILABLE' });
  });

  it('waits for Retry-After on 429, then succeeds', async () => {
    let attempts = 0;
    const { client, sleeps } = harness([
      tokenOk,
      () => {
        attempts += 1;
        return attempts === 1 ? new Response('', { status: 429, headers: { 'retry-after': '3' } }) : json({ value: [{ displayName: 'ok' }] });
      },
    ]);
    const page = await client.userPage(TENANT, { top: 5 });
    expect(page.value).toHaveLength(1);
    expect(sleeps).toContain(3000);
  });

  it('gives up after the retry budget on persistent 5xx', async () => {
    const { client } = harness([tokenOk, () => new Response('', { status: 503 })]);
    await expect(client.userPage(TENANT, { top: 5 })).rejects.toMatchObject({ code: 'GRAPH_UNAVAILABLE' });
  });

  it('does not retry a permission refusal', async () => {
    const { client, calls } = harness([tokenOk, () => new Response('', { status: 403, headers: { 'request-id': 'req-1' } })]);
    const error = await client.userPage(TENANT, { top: 5 }).catch((e) => e);
    expect(error).toBeInstanceOf(MicrosoftIntegrationError);
    expect(error.code).toBe('PERMISSION_DENIED');
    expect(error.requestId).toBe('req-1');
    expect(calls.filter((c) => c.url.includes('/users')).length).toBe(1);
  });

  it('maps a missing admin consent to CONSENT_REQUIRED', async () => {
    const { client } = harness([(url) => (url.includes('/token') ? json({ error: 'unauthorized_client', error_codes: [65001] }, { status: 400 }) : undefined)]);
    await expect(client.organizationName(TENANT)).rejects.toMatchObject({ code: 'CONSENT_REQUIRED' });
  });

  it('maps a wrong application secret to NOT_CONFIGURED', async () => {
    const { client } = harness([(url) => (url.includes('/token') ? json({ error: 'invalid_client', error_codes: [7000215] }, { status: 401 }) : undefined)]);
    await expect(client.organizationName(TENANT)).rejects.toMatchObject({ code: 'NOT_CONFIGURED' });
  });

  it('caches the application token per tenant instead of requesting one per call', async () => {
    const { client, calls } = harness([tokenOk, (url) => (url.includes('/organization') ? json({ value: [{ displayName: 'Acme' }] }) : undefined)]);
    await client.organizationName(TENANT);
    await client.organizationName(TENANT);
    expect(calls.filter((c) => c.url.includes('/token')).length).toBe(1);
  });

  it('refreshes the token once when Graph reports it as rejected', async () => {
    let tokenCalls = 0;
    let graphCalls = 0;
    const { client } = harness([
      (url) => {
        if (!url.includes('/token')) return undefined;
        tokenCalls += 1;
        return json({ access_token: `tok-${tokenCalls}`, expires_in: 3600 });
      },
      (url) => {
        if (!url.includes('/organization')) return undefined;
        graphCalls += 1;
        return graphCalls === 1 ? new Response('', { status: 401 }) : json({ value: [{ displayName: 'Acme' }] });
      },
    ]);
    await expect(client.organizationName(TENANT)).resolves.toBe('Acme');
    expect(tokenCalls).toBe(2);
  });

  it('never puts the access token in a URL or a log-friendly error', async () => {
    const { client } = harness([tokenOk, () => new Response('', { status: 500 })]);
    const error = await client.userPage(TENANT, { top: 1 }).catch((e) => e);
    expect(JSON.stringify(error)).not.toContain('tok');
    expect(error.message).not.toContain('tok');
  });
});

describe('retryDelayMs', () => {
  it('honours Retry-After in seconds, capped at one minute', () => {
    expect(retryDelayMs(0, '2')).toBe(2000);
    expect(retryDelayMs(0, '600')).toBe(60_000);
  });
  it('backs off exponentially with jitter when no header is given', () => {
    expect(retryDelayMs(0, null, () => 0)).toBe(500);
    expect(retryDelayMs(2, null, () => 0)).toBe(2000);
    expect(retryDelayMs(10, null, () => 0)).toBe(60_000);
  });
});

describe('idBatches', () => {
  it('keeps only directory object ids, de-duplicates them and splits them by 15', () => {
    const good = Array.from({ length: 31 }, (_, i) => `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`);
    const batches = idBatches([...good, good[0], 'not-an-id', "x') or 1 eq 1"]);
    expect(batches.map((b) => b.length)).toEqual([15, 15, 1]);
  });
});

describe('MicrosoftGraphClient — administrator proof (SEC-01 / SEC-11)', () => {
  const GA = '62e90394-69f5-4237-9190-012177145e10';
  const USER_ADMIN = 'fe930be7-5e62-47db-91af-98c3a49a38b1';
  const ADMIN = '00000000-0000-4000-a000-000000000001';
  const GROUP = '00000000-0000-4000-b000-000000000002';
  const assignment = (principalId: string, roleDefinitionId: string, type = 'user', directoryScopeId = '/') => ({ principalId, roleDefinitionId, directoryScopeId, principal: { '@odata.type': `#microsoft.graph.${type}`, id: principalId } });
  const roles = (value: unknown[], next?: string) => (url: string) => (url.includes('/roleManagement/directory/roleAssignments') && !url.includes('page=2') ? json({ value, ...(next ? { '@odata.nextLink': next } : {}) }) : undefined);

  it('redeems the code as a confidential client with the PKCE verifier, and returns only the ID token', async () => {
    const { client, calls } = harness([(url) => (url.includes('/oauth2/v2.0/token') ? json({ id_token: 'h.p.s', access_token: 'never-used' }) : undefined)]);
    expect(await client.redeemSignInCode(TENANT, { code: 'c0de', redirectUri: 'https://api.test/cb', codeVerifier: 'v'.repeat(43) })).toBe('h.p.s');
    const form = new URLSearchParams(String(calls[0].init?.body));
    expect(Object.fromEntries(form)).toMatchObject({ grant_type: 'authorization_code', code: 'c0de', code_verifier: 'v'.repeat(43), client_id: 'app', client_secret: 'secret', scope: 'openid profile' });
  });
  it('a refused code is an error, never an empty identity', async () => {
    const { client } = harness([(url) => (url.includes('/oauth2/v2.0/token') ? json({ error: 'invalid_grant' }, { status: 400 }) : undefined)]);
    await expect(client.redeemSignInCode(TENANT, { code: 'forged', redirectUri: 'x', codeVerifier: 'v' })).rejects.toBeInstanceOf(MicrosoftIntegrationError);
  });
  it('recognises a Global Administrator assigned directly', async () => {
    const { client } = harness([tokenOk, roles([assignment(ADMIN, GA)])]);
    expect(await client.tenantConsentAdmin(TENANT, ADMIN.toUpperCase())).toBe(true);
  });
  it('recognises an administrator through a role-assignable group, reading its transitive members', async () => {
    const { client, calls } = harness([tokenOk, roles([assignment(GROUP, GA, 'group')]), (url) => (url.includes(`/groups/${GROUP}/transitiveMembers`) ? json({ value: [{ id: ADMIN }] }) : undefined)]);
    expect(await client.tenantConsentAdmin(TENANT, ADMIN)).toBe(true);
    expect(calls.some((c) => c.url.includes(`/groups/${GROUP}/transitiveMembers`))).toBe(true);
  });
  it('does not accept a role that cannot consent, nor a role scoped to an administrative unit', async () => {
    const { client } = harness([tokenOk, roles([assignment(ADMIN, USER_ADMIN), assignment(ADMIN, GA, 'user', '/administrativeUnits/x')])]);
    expect(await client.tenantConsentAdmin(TENANT, ADMIN)).toBe(false);
  });
  it('follows the pages of the role assignments, on the same endpoint only', async () => {
    const page2 = 'https://graph.microsoft.com/v1.0/roleManagement/directory/roleAssignments?page=2';
    const { client } = harness([tokenOk, roles([], page2), (url) => (url === page2 ? json({ value: [assignment(ADMIN, GA)] }) : undefined)]);
    expect(await client.tenantConsentAdmin(TENANT, ADMIN)).toBe(true);
    const hostile = harness([tokenOk, roles([], 'https://graph.microsoft.com/v1.0/users?$skiptoken=x')]);
    await expect(hostile.client.tenantConsentAdmin(TENANT, ADMIN)).rejects.toMatchObject({ code: 'GRAPH_UNAVAILABLE' });
    const offHost = harness([tokenOk, roles([], 'https://evil.example/v1.0/roleManagement/directory/roleAssignments')]);
    await expect(offHost.client.tenantConsentAdmin(TENANT, ADMIN)).rejects.toMatchObject({ code: 'GRAPH_UNAVAILABLE' });
  });
  it('a directory that refuses the read throws: the caller must refuse, not conclude "not an admin"', async () => {
    const { client } = harness([tokenOk, (url) => (url.includes('/roleManagement/') ? json({ error: { code: 'Authorization_RequestDenied' } }, { status: 403 }) : undefined)]);
    await expect(client.tenantConsentAdmin(TENANT, ADMIN)).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
  });
});

describe('MicrosoftGraphClient — certificate credential (SEC-05)', () => {
  it('sends a client assertion, and no secret, when a certificate is configured', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { generateKeyPairSync } = require('node:crypto') as typeof import('node:crypto');
    const privateKeyPem = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ format: 'pem', type: 'pkcs8' }) as string;
    const certificatePem = `-----BEGIN CERTIFICATE-----\n${Buffer.from('not-parsed-here').toString('base64')}\n-----END CERTIFICATE-----`;
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => { calls.push({ url: String(url), init }); return json({ access_token: 'h.e30.s', expires_in: 3600 }); }) as unknown as typeof fetch;
    const client = new MicrosoftGraphClient({ clientId: 'app', certificate: { privateKeyPem, certificatePem }, redirectUri: 'x', webUrl: 'y' }, fetchImpl, async () => undefined, () => 1_800_000_000_000);
    await client.organizationName(TENANT);
    const form = new URLSearchParams(String(calls[0].init?.body));
    expect(form.get('client_assertion_type')).toBe('urn:ietf:params:oauth:client-assertion-type:jwt-bearer');
    expect(form.get('client_assertion')?.split('.')).toHaveLength(3);
    expect(form.has('client_secret')).toBe(false);
  });
  it('without certificate nor secret, refuses to ask for a token', async () => {
    const client = new MicrosoftGraphClient({ clientId: 'app', redirectUri: 'x', webUrl: 'y' }, (async () => json({})) as unknown as typeof fetch);
    await expect(client.organizationName(TENANT)).rejects.toMatchObject({ code: 'NOT_CONFIGURED' });
  });
});
