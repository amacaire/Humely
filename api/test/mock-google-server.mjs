#!/usr/bin/env node
// A local stand-in for the Google endpoints the Google Workspace directory integration calls: the OAuth consent page (auto-answered), the token endpoint
// (authorization code with PKCE, refresh token), token revocation, and the Admin SDK Directory API (users.list, users.get). Tests only — no real
// Google account, no real token. Point the API at it with GOOGLE_WORKSPACE_TEST_BASE_URL=http://127.0.0.1:4630 (ignored in production and for
// non-loopback hosts, see integrations/google/google.config.ts).
//
// Fidelity notes (behaviour copied from Google's documentation): the redirect carries extra parameters (authuser, hd, prompt, iss); `invalid_grant`
// for a used code, a bad PKCE verifier or a revoked refresh token; 403 `forbidden` for a non-admin; partial responses honour nothing but are harmless;
// `query` supports `name:<prefix>*` (every word) and `email:<prefix>*`; `orderBy=email`; page tokens are opaque.
//
//   node test/mock-google-server.mjs            (port 4630, or MOCK_GOOGLE_PORT)
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';

const PORT = Number(process.env.MOCK_GOOGLE_PORT ?? 4630);
const CLIENT_ID = 'humely-test.apps.googleusercontent.com';
const CLIENT_SECRET = 'mock-google-secret';
const DIRECTORY_SCOPE = 'https://www.googleapis.com/auth/admin.directory.user.readonly';

const fresh = () => ({
  calls: [],
  /** customerId → users */
  directories: new Map(),
  /** email → { customerId, hd, admin } — the Google accounts that can consent */
  accounts: new Map(),
  /** what the next consent does: { email, deny, dropScope } */
  consent: { email: null, deny: false, dropScope: false },
  codes: new Map(),
  refreshTokens: new Map(),
  accessTokens: new Map(),
  revoked: [],
});
let state = fresh();
const id = (prefix) => `${prefix}-${randomBytes(9).toString('base64url')}`;
const b64url = (value) => Buffer.from(value).toString('base64url');
const send = (res, status, body, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(body)); };
const googleError = (res, status, reason, message) => send(res, status, { error: { code: status, message, errors: [{ reason, message, domain: 'global' }], status: status === 403 ? 'PERMISSION_DENIED' : 'INVALID_ARGUMENT' } });

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => resolve(raw));
  });
}

function idToken(account, email) {
  const claims = { iss: 'https://accounts.google.com', aud: CLIENT_ID, sub: createHash('sha256').update(email).digest('hex').slice(0, 21), email, email_verified: true, ...(account.hd ? { hd: account.hd } : {}), iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600 };
  return `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify(claims))}.${b64url('signature')}`;
}

function matches(user, query) {
  if (!query) return true;
  return query.split(' ').every((term) => {
    const [field, raw] = term.split(':');
    const prefix = (raw ?? '').replace(/\*$/, '').toLowerCase();
    if (field === 'email') return user.primaryEmail.toLowerCase().startsWith(prefix);
    if (field === 'name') return [user.name?.givenName, user.name?.familyName].filter(Boolean).some((part) => part.toLowerCase().split(/\s+/).some((word) => word.startsWith(prefix)));
    return false;
  });
}

function bearer(req) {
  const token = (req.headers.authorization ?? '').replace(/^Bearer /, '');
  const access = state.accessTokens.get(token);
  if (!access || access.expiresAt < Date.now()) return null;
  const grant = state.refreshTokens.get(access.refreshToken);
  if (!grant || grant.revoked) return null;
  return grant;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const path = url.pathname;
  const raw = req.method === 'POST' || req.method === 'PUT' ? await readBody(req) : '';
  if (!path.startsWith('/__control')) state.calls.push({ method: req.method, path, query: Object.fromEntries(url.searchParams), form: req.headers['content-type']?.includes('x-www-form-urlencoded') ? Object.fromEntries(new URLSearchParams(raw)) : undefined });

  // ── control (tests only) ───────────────────────────────────────────────────────────────────────────────────────────────────────────
  if (path === '/__control/reset') { state = fresh(); return send(res, 200, { ok: true }); }
  if (path === '/__control/calls') return send(res, 200, state.calls);
  if (path === '/__control/state') return send(res, 200, { revoked: state.revoked, liveRefreshTokens: [...state.refreshTokens.values()].filter((g) => !g.revoked).length });
  if (path === '/__control/account') { const b = JSON.parse(raw); state.accounts.set(b.email, { customerId: b.customerId ?? null, hd: b.hd ?? null, admin: b.admin !== false }); return send(res, 200, { ok: true }); }
  if (path === '/__control/consent') { state.consent = { email: null, deny: false, dropScope: false, ...JSON.parse(raw) }; return send(res, 200, { ok: true }); }
  if (path === '/__control/users') { const b = JSON.parse(raw); state.directories.set(b.customerId, b.users.map((u) => ({ ...u, customerId: b.customerId }))); return send(res, 200, { ok: true, count: b.users.length }); }
  if (path === '/__control/patch-user') {
    const b = JSON.parse(raw);
    const users = state.directories.get(b.customerId) ?? [];
    if (b.delete) state.directories.set(b.customerId, users.filter((u) => u.id !== b.id));
    else Object.assign(users.find((u) => u.id === b.id) ?? {}, b.set);
    return send(res, 200, { ok: true });
  }
  if (path === '/__control/revoke-all') { for (const grant of state.refreshTokens.values()) grant.revoked = true; return send(res, 200, { ok: true }); }

  // ── OAuth consent page: answered at once, like an administrator clicking « Autoriser » (or « Annuler ») ─────────────────────────────
  if (req.method === 'GET' && path === '/o/oauth2/v2/auth') {
    const p = url.searchParams;
    if (p.get('client_id') !== CLIENT_ID) return send(res, 400, { error: 'invalid_client' });
    if (p.get('response_type') !== 'code' || p.get('code_challenge_method') !== 'S256' || !p.get('code_challenge')) return send(res, 400, { error: 'invalid_request' });
    const redirect = new URL(p.get('redirect_uri'));
    redirect.searchParams.set('state', p.get('state') ?? '');
    if (state.consent.deny) {
      redirect.searchParams.set('error', 'access_denied');
      res.writeHead(302, { location: redirect.toString() });
      return res.end();
    }
    const email = state.consent.email;
    const account = state.accounts.get(email);
    if (!account) return send(res, 400, { error: 'no_account', message: 'configure /__control/account and /__control/consent first' });
    const asked = (p.get('scope') ?? '').split(' ');
    const granted = state.consent.dropScope ? asked.filter((s) => s !== DIRECTORY_SCOPE) : asked;
    const code = id('code');
    state.codes.set(code, { email, scope: granted.join(' '), challenge: p.get('code_challenge'), redirectUri: p.get('redirect_uri'), used: false });
    redirect.searchParams.set('code', code);
    redirect.searchParams.set('scope', granted.join(' '));
    // Parameters Google adds on its own: the API must tolerate them.
    redirect.searchParams.set('authuser', '0');
    if (account.hd) redirect.searchParams.set('hd', account.hd);
    redirect.searchParams.set('prompt', 'consent');
    redirect.searchParams.set('iss', 'https://accounts.google.com');
    res.writeHead(302, { location: redirect.toString() });
    return res.end();
  }

  // ── Token endpoint ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  if (req.method === 'POST' && path === '/token') {
    const form = new URLSearchParams(raw);
    if (form.get('client_id') !== CLIENT_ID || form.get('client_secret') !== CLIENT_SECRET) return send(res, 401, { error: 'invalid_client' });
    if (form.get('grant_type') === 'authorization_code') {
      const entry = state.codes.get(form.get('code'));
      const verifier = form.get('code_verifier') ?? '';
      const challenge = createHash('sha256').update(verifier).digest('base64url');
      if (!entry || entry.used || entry.redirectUri !== form.get('redirect_uri') || entry.challenge !== challenge) return send(res, 400, { error: 'invalid_grant', error_description: 'Bad Request' });
      entry.used = true;
      const account = state.accounts.get(entry.email);
      const refreshToken = id('1//rt');
      const accessToken = id('ya29.at');
      state.refreshTokens.set(refreshToken, { email: entry.email, customerId: account.customerId, admin: account.admin, revoked: false });
      state.accessTokens.set(accessToken, { refreshToken, expiresAt: Date.now() + 3600_000 });
      return send(res, 200, { access_token: accessToken, expires_in: 3599, refresh_token: refreshToken, scope: entry.scope, token_type: 'Bearer', id_token: idToken(account, entry.email) });
    }
    if (form.get('grant_type') === 'refresh_token') {
      const grant = state.refreshTokens.get(form.get('refresh_token'));
      if (!grant || grant.revoked) return send(res, 400, { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' });
      const accessToken = id('ya29.at');
      state.accessTokens.set(accessToken, { refreshToken: form.get('refresh_token'), expiresAt: Date.now() + 3600_000 });
      return send(res, 200, { access_token: accessToken, expires_in: 3599, scope: DIRECTORY_SCOPE, token_type: 'Bearer' });
    }
    return send(res, 400, { error: 'unsupported_grant_type' });
  }

  if (req.method === 'POST' && path === '/revoke') {
    const token = new URLSearchParams(raw).get('token');
    const grant = state.refreshTokens.get(token);
    if (grant) { grant.revoked = true; state.revoked.push(token); return send(res, 200, {}); }
    const access = state.accessTokens.get(token);
    if (access) { const g = state.refreshTokens.get(access.refreshToken); if (g) g.revoked = true; state.revoked.push(token); return send(res, 200, {}); }
    return send(res, 400, { error: 'invalid_token' });
  }

  // ── Admin SDK Directory API ────────────────────────────────────────────────────────────────────────────────────────────────────────
  if (req.method === 'GET' && path.startsWith('/admin/directory/v1/users')) {
    const grant = bearer(req);
    if (!grant) return send(res, 401, { error: { code: 401, message: 'Request had invalid authentication credentials.', status: 'UNAUTHENTICATED' } });
    if (!grant.admin) return googleError(res, 403, 'forbidden', 'Not Authorized to access this resource/api');
    const users = state.directories.get(grant.customerId) ?? [];
    const one = path.match(/^\/admin\/directory\/v1\/users\/([^/]+)$/);
    if (one) {
      const user = users.find((u) => u.id === decodeURIComponent(one[1]));
      return user ? send(res, 200, user) : googleError(res, 404, 'notFound', 'Resource Not Found: userKey');
    }
    if (url.searchParams.get('customer') !== 'my_customer') return googleError(res, 400, 'invalid', 'Invalid Input');
    const query = url.searchParams.get('query');
    if (query && !/^((name|email):[^\s:*]+\*)( (name|email):[^\s:*]+\*)*$/u.test(query)) return googleError(res, 400, 'invalid', 'Invalid Input: query');
    const max = Math.min(500, Number(url.searchParams.get('maxResults') ?? 100));
    const offset = url.searchParams.get('pageToken') ? Number(Buffer.from(url.searchParams.get('pageToken'), 'base64').toString('utf8')) : 0;
    const filtered = users.filter((u) => matches(u, query)).sort((a, b) => a.primaryEmail.localeCompare(b.primaryEmail));
    const page = filtered.slice(offset, offset + max);
    const next = offset + max < filtered.length ? Buffer.from(String(offset + max)).toString('base64') : undefined;
    return send(res, 200, { kind: 'admin#directory#users', users: page, ...(next ? { nextPageToken: next } : {}) });
  }

  send(res, 404, { error: 'not_found', path });
});

server.listen(PORT, '127.0.0.1', () => console.log(`mock Google listening on http://127.0.0.1:${PORT}`));
