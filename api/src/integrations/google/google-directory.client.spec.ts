import { GoogleDirectoryClient, PER_USER_READ_LIMIT, directoryErrorCode } from './google-directory.client';
import { GoogleIntegrationError } from './google-errors';
import { GOOGLE_ENDPOINTS } from './google.config';

const config = { clientId: 'cid', clientSecret: 'secret', redirectUri: 'https://api/cb', webUrl: 'https://app', endpoints: GOOGLE_ENDPOINTS };
const auth = { key: 'conn-1', refreshToken: 'rt-1' };
type Call = { url: string; init: RequestInit };
const json = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const tokenOk = () => json(200, { access_token: 'at', expires_in: 3600 });

function client(responder: (call: Call, index: number) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const call = { url: String(url), init };
    calls.push(call);
    return responder(call, calls.length - 1);
  }) as unknown as typeof fetch;
  const sleeps: number[] = [];
  const c = new GoogleDirectoryClient(config, fetchImpl, async (ms) => { sleeps.push(ms); }, () => 1_000_000);
  return { c, calls, sleeps };
}
const isToken = (call: Call) => call.url === GOOGLE_ENDPOINTS.token;
const body = (call: Call) => new URLSearchParams(String(call.init.body));
const expectCode = async (promise: Promise<unknown>, code: string) => {
  await expect(promise).rejects.toBeInstanceOf(GoogleIntegrationError);
  await promise.catch((error: GoogleIntegrationError) => expect(error.code).toBe(code));
};

describe('GoogleDirectoryClient — tokens', () => {
  it('refreshes once, caches the access token, and sends only the read parameters', async () => {
    const { c, calls } = client((call) => (isToken(call) ? tokenOk() : json(200, { users: [{ id: '1' }], nextPageToken: 'n2' })));
    const page = await c.userPage(auth, { maxResults: 50, query: 'name:Jean*', pageToken: 'p1' });
    await c.userPage(auth, { maxResults: 50 });
    expect(page).toEqual({ users: [{ id: '1' }], nextPageToken: 'n2' });
    expect(calls.filter(isToken)).toHaveLength(1);
    expect(body(calls[0]).get('grant_type')).toBe('refresh_token');
    expect(body(calls[0]).get('refresh_token')).toBe('rt-1');
    const url = new URL(calls[1].url);
    expect(url.origin + url.pathname).toBe(`${GOOGLE_ENDPOINTS.directory}/users`);
    expect(url.searchParams.get('customer')).toBe('my_customer');
    expect(url.searchParams.get('query')).toBe('name:Jean*');
    expect(url.searchParams.get('pageToken')).toBe('p1');
    expect(url.searchParams.get('fields')).toContain('users(id,primaryEmail');
    expect(url.searchParams.get('fields')).not.toMatch(/phones|addresses|recoveryEmail|thumbnailPhoto|customSchemas/);
    expect((calls[1].init.headers as Record<string, string>).authorization).toBe('Bearer at');
  });
  it('a 401 from the directory gets ONE new access token, then succeeds', async () => {
    let directoryCalls = 0;
    const { c, calls } = client((call) => (isToken(call) ? tokenOk() : ++directoryCalls === 1 ? json(401, { error: { code: 401 } }) : json(200, { users: [] })));
    await c.userPage(auth, { maxResults: 10 });
    expect(calls.filter(isToken)).toHaveLength(2);
  });
  it('a dead refresh token is TOKEN_REVOKED; a wrong Humely client is NOT_CONFIGURED', async () => {
    await expectCode(client(() => json(400, { error: 'invalid_grant' })).c.userPage(auth, { maxResults: 1 }), 'TOKEN_REVOKED');
    await expectCode(client(() => json(401, { error: 'invalid_client' })).c.userPage(auth, { maxResults: 1 }), 'NOT_CONFIGURED');
  });
  it('exchanges the code with the PKCE verifier; a used or expired code is INVALID_STATE', async () => {
    const ok = client(() => json(200, { access_token: 'at', refresh_token: 'rt', scope: 'openid', id_token: 'h.p.s', expires_in: 3599 }));
    expect(await ok.c.exchangeCode('code-1', 'verifier-1')).toEqual({ refreshToken: 'rt', scope: 'openid', idToken: 'h.p.s', accessToken: 'at', expiresIn: 3599 });
    expect(body(ok.calls[0]).get('code_verifier')).toBe('verifier-1');
    expect(body(ok.calls[0]).get('grant_type')).toBe('authorization_code');
    expect(body(ok.calls[0]).get('redirect_uri')).toBe('https://api/cb');
    await expectCode(client(() => json(400, { error: 'invalid_grant' })).c.exchangeCode('old', 'v'), 'INVALID_STATE');
  });
  it('a primed access token is used without refreshing', async () => {
    const { c, calls } = client((call) => (isToken(call) ? tokenOk() : json(200, { users: [] })));
    c.primeAccessToken(auth, 'fresh', 3600);
    await c.userPage(auth, { maxResults: 1 });
    expect(calls.filter(isToken)).toHaveLength(0);
    expect((calls[0].init.headers as Record<string, string>).authorization).toBe('Bearer fresh');
  });
  it('revocation never throws', async () => {
    expect(await client(() => new Response('', { status: 200 })).c.revoke('t')).toBe(true);
    expect(await client(() => json(400, { error: 'invalid_token' })).c.revoke('t')).toBe(true);
    expect(await client(() => { throw new Error('down'); }).c.revoke('t')).toBe(false);
  });
});

describe('GoogleDirectoryClient — errors and retries', () => {
  it('maps Google refusals to stable codes', async () => {
    await expectCode(client((call) => (isToken(call) ? tokenOk() : json(403, { error: { errors: [{ reason: 'forbidden' }] } }))).c.userPage(auth, { maxResults: 1 }), 'PERMISSION_DENIED');
    await expectCode(client((call) => (isToken(call) ? tokenOk() : json(403, { error: { errors: [{ reason: 'accessNotConfigured' }] } }))).c.userPage(auth, { maxResults: 1 }), 'API_DISABLED');
    await expectCode(client((call) => (isToken(call) ? tokenOk() : json(400, { error: { errors: [{ reason: 'invalid' }] } }))).c.userPage(auth, { maxResults: 1, query: 'name:x*' }), 'INVALID_SEARCH');
    expect(directoryErrorCode(400, 'invalid', false)).toBe('GOOGLE_UNAVAILABLE');
  });
  it('waits out quota errors (429, or 403 with a rate reason) instead of reporting a permission problem', async () => {
    let n = 0;
    const { c, sleeps } = client((call) => (isToken(call) ? tokenOk() : ++n === 1 ? json(429, {}, { 'retry-after': '2' }) : n === 2 ? json(403, { error: { errors: [{ reason: 'userRateLimitExceeded' }] } }) : json(200, { users: [] })));
    await c.userPage(auth, { maxResults: 1 });
    expect(sleeps[0]).toBe(2000);
    expect(sleeps).toHaveLength(2);
  });
  it('gives up after four attempts on a server error, and on a dead network', async () => {
    await expectCode(client((call) => (isToken(call) ? tokenOk() : json(503, {}))).c.userPage(auth, { maxResults: 1 }), 'GOOGLE_UNAVAILABLE');
    await expectCode(client((call) => { if (isToken(call)) return tokenOk(); throw Object.assign(new Error('t'), { name: 'TimeoutError' }); }).c.userPage(auth, { maxResults: 1 }), 'TIMEOUT');
  });
});

describe('GoogleDirectoryClient — reading the selected people', () => {
  it('few ids: one read each, a 404 is a definite deletion, a foreign-looking id is never requested', async () => {
    const { c, calls } = client((call) => {
      if (isToken(call)) return tokenOk();
      const id = new URL(call.url).pathname.split('/').pop();
      return id === '2' ? json(404, { error: { code: 404 } }) : json(200, { id, primaryEmail: `${id}@x.fr` });
    });
    const result = await c.usersByIds(auth, ['1', '2', '3', '1', '../evil', "1' or 1"]);
    expect(result.users.map((u) => u.id).sort()).toEqual(['1', '3']);
    expect(result.notFound).toEqual(['2']);
    expect(calls.filter((call) => !isToken(call)).map((call) => new URL(call.url).pathname.split('/').pop()).sort()).toEqual(['1', '2', '3']);
  });
  it('an error on one person aborts the whole read (never mistaken for departures)', async () => {
    const { c } = client((call) => (isToken(call) ? tokenOk() : call.url.includes('/users/2') ? json(403, { error: { errors: [{ reason: 'forbidden' }] } }) : json(200, { id: '1' })));
    await expectCode(c.usersByIds(auth, ['1', '2']), 'PERMISSION_DENIED');
  });
  it('many ids: the directory is listed by pages of 500 and filtered', async () => {
    const ids = Array.from({ length: PER_USER_READ_LIMIT + 5 }, (_, i) => String(1000 + i));
    const { c, calls } = client((call) => {
      if (isToken(call)) return tokenOk();
      const token = new URL(call.url).searchParams.get('pageToken');
      return token ? json(200, { users: ids.slice(150, 200).map((id) => ({ id })) }) : json(200, { users: [...ids.slice(0, 150).map((id) => ({ id })), { id: '9' }], nextPageToken: 'p2' });
    });
    const result = await c.usersByIds(auth, ids);
    expect(result.users).toHaveLength(200);
    expect(result.notFound).toEqual(ids.slice(200));
    const listCalls = calls.filter((call) => !isToken(call));
    expect(listCalls).toHaveLength(2);
    expect(new URL(listCalls[0].url).searchParams.get('maxResults')).toBe('500');
  });
});
