#!/usr/bin/env node
// End-to-end test of the Google Workspace directory integration, over real HTTP, against a LIVE API wired to the mock Google (test/mock-google-server.mjs):
//
//   node test/mock-google-server.mjs &
//   PORT=3101 GOOGLE_WORKSPACE_CLIENT_ID=humely-test.apps.googleusercontent.com GOOGLE_WORKSPACE_CLIENT_SECRET=mock-google-secret \
//     GOOGLE_WORKSPACE_TEST_BASE_URL=http://127.0.0.1:4630 API_URL=http://127.0.0.1:3101 SMTP_HOST=127.0.0.1 SMTP_PORT=2525 npm run start:dev
//   node test/google-workspace-smoke.mjs http://127.0.0.1:3101/api/v1
//
// Safety: only throw-away organisations on the dev database (@example.com addresses, fake SMTP), a mock Google (no real account, no real token), no
// campaign is ever launched. Every organisation created is deleted in `finally` through the documented route.
import { createHash } from 'node:crypto';
import postgres from 'postgres';

const API = process.argv[2] ?? process.env.API_URL ?? 'http://127.0.0.1:3101/api/v1';
const MOCK = process.env.MOCK_GOOGLE_URL ?? 'http://127.0.0.1:4630';
const sql = postgres(process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/phishaware', { max: 3, onnotice: () => {} });
const stamp = Date.now();
const BASE = '/integrations/google-workspace';

let passed = 0;
let failed = 0;
const failures = [];
function assert(condition, message, detail) {
  if (condition) { passed += 1; console.log(`  ✓ ${message}`); }
  else { failed += 1; failures.push(message); console.error(`  ✗ ${message}${detail !== undefined ? `\n      ${JSON.stringify(detail).slice(0, 900)}` : ''}`); }
}
async function api(path, options = {}, token) {
  const response = await fetch(`${API}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } });
  const text = await response.text();
  let body = text;
  try { body = JSON.parse(text); } catch { /* not JSON */ }
  return { status: response.status, body };
}
const mock = async (path, body) => (await fetch(`${MOCK}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) })).json();
const mockGet = async (path) => (await fetch(`${MOCK}${path}`)).json();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const created = [];
async function newOrg(label) {
  const name = `GW ${label} ${stamp}`;
  const email = `gw-${label}-${stamp}@example.com`;
  let res;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    res = await api('/auth/signup', { method: 'POST', body: JSON.stringify({ name: `Owner ${label}`, organizationName: name, email, password: 'password123' }) });
    if (res.status !== 429) break;
    await sleep(65_000);
  }
  if (res.status > 201) throw new Error(`signup failed: ${res.status} ${JSON.stringify(res.body)}`);
  const org = { name, email, token: res.body.accessToken, orgId: res.body.user.tenantId };
  created.push(org);
  return org;
}

/** The whole consent journey, as a browser would do it: API → Google (mock) → API callback → web app. Returns where the browser lands. */
async function consent(org, domain, behaviour) {
  await mock('/__control/consent', behaviour);
  const started = await api(`${BASE}/connect`, { method: 'POST', body: JSON.stringify({ domain }) }, org.token);
  if (started.status >= 300) return { started };
  const google = await fetch(started.body.authorizationUrl, { redirect: 'manual' });
  const callbackUrl = google.headers.get('location');
  const back = await fetch(callbackUrl, { redirect: 'manual' });
  const landing = new URL(back.headers.get('location'));
  return { started, callbackUrl, landing, params: landing.searchParams };
}
const statusOf = async (org) => (await api(BASE, {}, org.token)).body;
/** POST …/sync, waiting out the server's own rate limit (5 per minute and per client) instead of weakening it for the test. */
async function startSync(org, connectionId) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const r = await api(`${BASE}/connections/${connectionId}/sync`, { method: 'POST' }, org.token);
    if (r.status !== 429) return r;
    await sleep(61_000);
  }
  throw new Error('sync kept being rate-limited');
}
async function waitJob(org, jobId) {
  for (let i = 0; i < 60; i += 1) {
    const job = (await api(`${BASE}/jobs/${jobId}`, {}, org.token)).body;
    if (job.status === 'COMPLETED' || job.status === 'FAILED') return job;
    await sleep(500);
  }
  throw new Error(`job ${jobId} never finished`);
}

const CUSTOMER = `C0acme${stamp % 100000}`;
const OTHER_CUSTOMER = `C0othr${stamp % 100000}`;
const DOMAIN = `acme-${stamp}.example.com`;
const ADMIN = `admin@${DOMAIN}`;
const gid = (n) => String(100000000000000000000n + BigInt(n));
function directory(count) {
  return Array.from({ length: count }, (_, i) => ({
    id: gid(i + 1),
    primaryEmail: `user${String(i + 1).padStart(3, '0')}@${DOMAIN}`,
    name: { givenName: `Prenom${i + 1}`, familyName: `Nom${i + 1}`, fullName: `Prenom${i + 1} Nom${i + 1}` },
    suspended: false,
    archived: false,
    orgUnitPath: i % 2 ? '/Ventes' : '/Support',
    organizations: [{ title: `Poste ${i + 1}`, department: i % 2 ? 'Ventes' : 'Support', name: 'ACME', primary: true }],
  }));
}

async function main() {
  if (!(await fetch(`${MOCK}/__control/calls`).catch(() => null))) throw new Error(`mock Google not reachable at ${MOCK}`);
  await mock('/__control/reset');
  const people = directory(60);
  people[2].suspended = true;
  people[3].primaryEmail = `jean.dupont@${DOMAIN}`;
  people[3].name = { givenName: 'Jean', familyName: 'Dupont', fullName: 'Jean Dupont' };
  await mock('/__control/users', { customerId: CUSTOMER, users: [{ id: gid(999), primaryEmail: ADMIN, name: { givenName: 'Admin', familyName: 'Acme' }, orgUnitPath: '/' }, ...people] });
  await mock('/__control/users', { customerId: OTHER_CUSTOMER, users: [{ id: gid(5000), primaryEmail: `x@other-${stamp}.example.com`, name: { givenName: 'X', familyName: 'Y' } }] });
  await mock('/__control/account', { email: ADMIN, customerId: CUSTOMER, hd: DOMAIN, admin: true });
  await mock('/__control/account', { email: `employee@${DOMAIN}`, customerId: CUSTOMER, hd: DOMAIN, admin: false });
  await mock('/__control/account', { email: 'someone@gmail.com', customerId: null, hd: null, admin: false });
  await mock('/__control/account', { email: `admin@other-${stamp}.example.com`, customerId: OTHER_CUSTOMER, hd: `other-${stamp}.example.com`, admin: true });

  const org = await newOrg('main');
  const rival = await newOrg('rival');

  console.log('\nConnection: every refusal is explained, nothing is stored, no grant is left behind');
  const initial = await statusOf(org);
  assert(initial.configured === true && initial.connections.length === 0, 'the integration is configured and nothing is connected yet', initial);
  const badDomain = await api(`${BASE}/connect`, { method: 'POST', body: JSON.stringify({ domain: 'not a domain' }) }, org.token);
  assert(badDomain.status === 400 && badDomain.body.code === 'INVALID_DOMAIN', 'a malformed domain is refused before Google is involved', badDomain.body);
  const authUrl = new URL((await api(`${BASE}/connect`, { method: 'POST', body: JSON.stringify({ domain: ` @${DOMAIN.toUpperCase()} ` }) }, org.token)).body.authorizationUrl);
  assert(authUrl.searchParams.get('hd') === DOMAIN && authUrl.searchParams.get('code_challenge_method') === 'S256' && authUrl.searchParams.get('access_type') === 'offline', 'the consent URL carries the normalised domain hint, PKCE and offline access');
  assert(authUrl.searchParams.get('scope').split(' ').sort().join(' ') === ['email', 'openid', 'https://www.googleapis.com/auth/admin.directory.user.readonly'].sort().join(' '), 'it asks for the read-only directory scope and nothing else (no Gmail, Drive, Calendar, write)');

  const denied = await consent(org, DOMAIN, { deny: true });
  assert(denied.params.get('google_error') === 'CONSENT_DENIED' && denied.landing.pathname === '/settings/organization/integrations', 'a refused consent lands back on the integrations page with CONSENT_DENIED', denied.landing?.toString());
  const replay = await fetch(denied.callbackUrl, { redirect: 'manual' });
  assert(new URL(replay.headers.get('location')).searchParams.get('google_error') === 'INVALID_STATE', 'replaying a callback is refused (single-use state)');
  const forged = await fetch(`${API}${BASE}/callback?state=forged&code=x&iss=https://accounts.google.com&authuser=0`, { redirect: 'manual' });
  assert(new URL(forged.headers.get('location')).searchParams.get('google_error') === 'INVALID_STATE', 'a forged state is refused, and Google\'s extra parameters never cause a raw 400');

  // A Microsoft state can never complete a Google connection.
  const [owner] = await sql`select id from users where email = ${org.email}`;
  const msHash = createHash('sha256').update(`ms-state-${stamp}`).digest('hex');
  await sql`insert into oauth_states (token_hash, organization_id, actor_user_id, provider, expected_tenant_id, return_to, expires_at) values (${msHash}, ${org.orgId}, ${owner.id}, 'MICROSOFT_ENTRA', ${DOMAIN}, '/settings/organization/integrations', now() + interval '5 minutes')`;
  const crossed = await fetch(`${API}${BASE}/callback?state=ms-state-${stamp}&code=x`, { redirect: 'manual' });
  assert(new URL(crossed.headers.get('location')).searchParams.get('google_error') === 'INVALID_STATE', 'a state created for Microsoft is not accepted by the Google callback');

  const revokedBefore = (await mockGet('/__control/state')).revoked.length;
  const noScope = await consent(org, DOMAIN, { email: ADMIN, dropScope: true });
  assert(noScope.params.get('google_error') === 'SCOPE_MISSING', 'an unticked directory scope (granular consent) is SCOPE_MISSING', noScope.landing?.toString());
  const personal = await consent(org, DOMAIN, { email: 'someone@gmail.com' });
  assert(personal.params.get('google_error') === 'WORKSPACE_REQUIRED', 'a personal Google account is WORKSPACE_REQUIRED');
  const wrong = await consent(org, DOMAIN, { email: `admin@other-${stamp}.example.com` });
  assert(wrong.params.get('google_error') === 'DOMAIN_MISMATCH', 'an administrator of ANOTHER Workspace is DOMAIN_MISMATCH');
  const notAdmin = await consent(org, DOMAIN, { email: `employee@${DOMAIN}` });
  assert(notAdmin.params.get('google_error') === 'PERMISSION_DENIED', 'a non-administrator account of the right Workspace is PERMISSION_DENIED (the directory read is probed)');
  const revokedAfter = (await mockGet('/__control/state')).revoked.length;
  assert(revokedAfter - revokedBefore === 4, `each of the 4 refusals after the code exchange revoked the grant Google had just issued (${revokedAfter - revokedBefore})`);
  assert((await statusOf(org)).connections.length === 0, 'none of them stored a connection');

  console.log('\nSuccess, and what is stored');
  const ok = await consent(org, DOMAIN, { email: ADMIN });
  assert(ok.params.get('google') === 'connected', 'an administrator of the Workspace connects it', ok.landing?.toString());
  const status = await statusOf(org);
  const connection = status.connections[0];
  assert(status.connections.length === 1 && connection.tenantId === CUSTOMER && connection.domain === DOMAIN && connection.authStatus === 'OK' && connection.importedCount === 0 && connection.authorizedEmail === ADMIN, 'the connection shows the Workspace (customer id, domain), who authorised it and nothing imported yet', connection);
  assert(!JSON.stringify(status).includes('1//rt') && !JSON.stringify(status).toLowerCase().includes('token"'), 'the status never carries a token');
  const [row] = await sql`select refresh_token_encrypted, granted_scopes from google_workspace_connections where id = ${connection.id}`;
  assert(/^[0-9a-f]+:[0-9a-f]+:[0-9a-f]+$/.test(row.refresh_token_encrypted) && !row.refresh_token_encrypted.includes('rt-'), 'the refresh token is stored encrypted (AES-256-GCM), never in clear', row.refresh_token_encrypted.slice(0, 20));
  const audit = await sql`select action, metadata::text m from audit_logs where organization_id = ${org.orgId} and action like 'GOOGLE_%'`;
  assert(audit.some((a) => a.action === 'GOOGLE_CONNECTION_CREATED') && audit.every((a) => !a.m.includes('1//rt') && !a.m.includes('ya29')), 'the connection is audited, without any token', audit.map((a) => a.action));

  const taken = await consent(rival, DOMAIN, { email: ADMIN });
  assert(taken.params.get('google_error') === 'CUSTOMER_ALREADY_LINKED', 'another organisation cannot link the same Workspace');

  console.log('\nPicker: one page at a time, each person says what an import would do');
  const manual = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `jean.dupont@${DOMAIN}`, firstName: 'Jean', lastName: 'Manuel' }) }, org.token);
  assert(manual.status === 201, 'a person already typed by hand exists with the same address as a Google user');
  const page1 = (await api(`${BASE}/connections/${connection.id}/users`, {}, org.token)).body;
  assert(page1.users.length === 50 && Boolean(page1.nextCursor), 'the first page has 50 people and a cursor', { n: page1.users?.length, c: page1.nextCursor });
  const page2 = (await api(`${BASE}/connections/${connection.id}/users?cursor=${encodeURIComponent(page1.nextCursor)}`, {}, org.token)).body;
  assert(page2.users.length === 11 && page2.nextCursor === null, 'the second page has the rest (61 in all) and no cursor', { n: page2.users?.length });
  const all = [...page1.users, ...page2.users];
  const byEmail = (email) => all.find((u) => u.email === email);
  assert(byEmail(`jean.dupont@${DOMAIN}`)?.status === 'SAME_EMAIL_EXISTS' && byEmail(people[2].primaryEmail)?.status === 'DISABLED' && byEmail(people[0].primaryEmail)?.status === 'NEW', 'statuses: same address → SAME_EMAIL_EXISTS, suspended → DISABLED, others NEW');
  assert(byEmail(people[1].primaryEmail)?.orgUnitPath === '/Ventes' && byEmail(people[1].primaryEmail)?.department === 'Ventes' && byEmail(people[1].primaryEmail)?.jobTitle === 'Poste 2', 'organisational unit, department and job title are read');
  const searchName = (await api(`${BASE}/connections/${connection.id}/users?search=${encodeURIComponent('Jean Dup')}`, {}, org.token)).body;
  assert(searchName.users.length === 1 && searchName.users[0].email === `jean.dupont@${DOMAIN}`, 'searching « Jean Dup » finds Jean Dupont by name', searchName);
  const searchMail = (await api(`${BASE}/connections/${connection.id}/users?search=user00`, {}, org.token)).body;
  const searchMail2 = (await api(`${BASE}/connections/${connection.id}/users?search=${encodeURIComponent(`user001@${DOMAIN}`)}`, {}, org.token)).body;
  assert(searchMail2.users.length === 1 && searchMail2.users[0].email === `user001@${DOMAIN}`, 'searching an address finds it', { a: searchMail.users?.length, b: searchMail2.users?.length });
  const injection = await api(`${BASE}/connections/${connection.id}/users?search=${encodeURIComponent("x' isAdmin=true")}`, {}, org.token);
  assert(injection.status === 200 && Array.isArray(injection.body.users), 'a search with quotes and operators cannot alter the Directory query', injection.body);
  const badCursor = await api(`${BASE}/connections/${connection.id}/users?cursor=${encodeURIComponent('a b<script>')}`, {}, org.token);
  assert(badCursor.status === 400 && badCursor.body.code === 'INVALID_CURSOR', 'a tampered cursor is refused', badCursor.body);

  console.log('\nIsolation between organisations');
  for (const [label, call] of [
    ['picker', () => api(`${BASE}/connections/${connection.id}/users`, {}, rival.token)],
    ['import', () => api(`${BASE}/connections/${connection.id}/import`, { method: 'POST', body: JSON.stringify({ externalIds: [gid(1)] }) }, rival.token)],
    ['sync', () => api(`${BASE}/connections/${connection.id}/sync`, { method: 'POST' }, rival.token)],
    ['auto-sync', () => api(`${BASE}/connections/${connection.id}/auto-sync`, { method: 'PATCH', body: JSON.stringify({ enabled: false }) }, rival.token)],
    ['disconnect', () => api(`${BASE}/connections/${connection.id}`, { method: 'DELETE' }, rival.token)],
  ]) {
    const r = await call();
    assert(r.status === 404 && r.body.code === 'CONNECTION_NOT_FOUND', `another organisation gets 404 on ${label}`, r.body);
  }
  assert((await statusOf(rival)).connections.length === 0, 'and sees no connection in its own status');
  assert((await api(BASE, {})).status === 401, 'the status needs a session');

  console.log('\nImport of a selection');
  const chosen = [gid(1), gid(2), gid(3), gid(4), gid(5), gid(6)]; // gid(3) suspended, gid(4) = Jean Dupont (manual)
  const tooMany = await api(`${BASE}/connections/${connection.id}/import`, { method: 'POST', body: JSON.stringify({ externalIds: [] }) }, org.token);
  assert(tooMany.status === 400 && tooMany.body.code === 'NO_SELECTION', 'an empty selection is refused');
  const started = await api(`${BASE}/connections/${connection.id}/import`, { method: 'POST', body: JSON.stringify({ externalIds: [...chosen, gid(424242), 'not-an-id'] }) }, org.token);
  assert(started.status === 201 && Boolean(started.body.jobId), 'the import starts as a background job', started.body);
  const importJob = await waitJob(org, started.body.jobId);
  assert(importJob.status === 'COMPLETED' && importJob.counts.created === 4 && importJob.counts.linked === 1 && importJob.counts.skipped === 1 && importJob.counts.missing === 1, 'counts: 4 created, 1 linked (Jean, typed by hand), 1 skipped (suspended), 1 missing (unknown id)', importJob.counts);
  const imported = await sql`select email, first_name, last_name, source, external_provider, external_id, external_tenant_id, org_unit_path, department, job_title, company, status, directory_active from employees where organization_id = ${org.orgId} and deleted_at is null order by email`;
  const jean = imported.filter((e) => e.email === `jean.dupont@${DOMAIN}`);
  assert(jean.length === 1 && jean[0].external_provider === 'GOOGLE_WORKSPACE' && jean[0].external_id === gid(4) && jean[0].last_name === 'Dupont', 'the person typed by hand was LINKED, never duplicated, and takes the directory name', jean);
  const user1 = imported.find((e) => e.email === people[0].primaryEmail);
  assert(user1 && user1.source === 'GOOGLE_WORKSPACE' && user1.external_tenant_id === CUSTOMER && user1.org_unit_path === '/Support' && user1.department === 'Support' && user1.job_title === 'Poste 1' && user1.company === 'ACME' && user1.status === 'ACTIVE' && user1.directory_active === true, 'a new person carries its Google identity, OU, department, job and company', user1);
  assert(!imported.some((e) => e.email === people[2].primaryEmail), 'the suspended account was not imported');
  const history = await sql`select action, source from employee_events where organization_id = ${org.orgId} and source = 'DIRECTORY'`;
  assert(history.filter((h) => h.action === 'CREATED').length === 4 && history.some((h) => h.action === 'LINKED_TO_DIRECTORY'), 'each creation and the link are in the people\'s history');
  const again = await waitJob(org, (await api(`${BASE}/connections/${connection.id}/import`, { method: 'POST', body: JSON.stringify({ externalIds: chosen }) }, org.token)).body.jobId);
  const [{ n: total }] = await sql`select count(*)::int n from employees where organization_id = ${org.orgId} and deleted_at is null`;
  assert(again.counts.created === 0 && total === 5, 'importing the same people again creates nobody (idempotent)', { counts: again.counts, total });
  assert((await statusOf(org)).connections[0].importedCount === 5, 'the status counts 5 people from this Workspace');

  console.log('\nSynchronisation: changes, suspensions, deletions');
  await mock('/__control/patch-user', { customerId: CUSTOMER, id: gid(1), set: { name: { givenName: 'Renamed', familyName: 'Person' }, orgUnitPath: '/Direction' } });
  await mock('/__control/patch-user', { customerId: CUSTOMER, id: gid(2), set: { suspended: true } });
  await mock('/__control/patch-user', { customerId: CUSTOMER, id: gid(5), delete: true });
  const syncJob = await waitJob(org, (await startSync(org, connection.id)).body.jobId);
  assert(syncJob.status === 'COMPLETED' && syncJob.counts.deactivated === 2 && syncJob.counts.missing === 1 && syncJob.counts.created === 0, 'the sync deactivates the suspended and the deleted account, and creates nobody', syncJob.counts);
  const [renamed] = await sql`select first_name, org_unit_path from employees where organization_id = ${org.orgId} and external_id = ${gid(1)}`;
  const [suspended] = await sql`select status, directory_active from employees where organization_id = ${org.orgId} and external_id = ${gid(2)}`;
  const [deleted] = await sql`select status from employees where organization_id = ${org.orgId} and external_id = ${gid(5)}`;
  assert(renamed.first_name === 'Renamed' && renamed.org_unit_path === '/Direction', 'a rename and a new organisational unit are applied', renamed);
  assert(suspended.status === 'INACTIVE' && suspended.directory_active === false && deleted.status === 'INACTIVE', 'the suspended and the deleted person are INACTIVE (history kept, not deleted)', { suspended, deleted });
  const reactivated = await api(`/employees/${(await sql`select id from employees where organization_id = ${org.orgId} and external_id = ${gid(6)}`)[0].id}`, { method: 'PATCH', body: JSON.stringify({ email: `changed@${DOMAIN}` }) }, org.token);
  assert(reactivated.status === 409 && String(reactivated.body.message).includes('Google Workspace'), 'the address of a synchronised person can only be changed in Google Workspace (message names it)', reactivated.body);

  console.log('\nSafeguard: a mass disappearance deactivates nobody');
  const big = await newOrg('mass');
  const MASS = `C0mass${stamp % 100000}`;
  const MASS_DOMAIN = `mass-${stamp}.example.com`;
  const massPeople = Array.from({ length: 30 }, (_, i) => ({ id: gid(7000 + i), primaryEmail: `p${i}@${MASS_DOMAIN}`, name: { givenName: 'P', familyName: String(i) }, orgUnitPath: '/' }));
  await mock('/__control/users', { customerId: MASS, users: [{ id: gid(7999), primaryEmail: `admin@${MASS_DOMAIN}`, name: { givenName: 'A', familyName: 'B' } }, ...massPeople] });
  await mock('/__control/account', { email: `admin@${MASS_DOMAIN}`, customerId: MASS, hd: MASS_DOMAIN, admin: true });
  await consent(big, MASS_DOMAIN, { email: `admin@${MASS_DOMAIN}` });
  const massConnection = (await statusOf(big)).connections[0];
  await waitJob(big, (await api(`${BASE}/connections/${massConnection.id}/import`, { method: 'POST', body: JSON.stringify({ externalIds: massPeople.map((p) => p.id) }) }, big.token)).body.jobId);
  await mock('/__control/users', { customerId: MASS, users: [{ id: gid(7999), primaryEmail: `admin@${MASS_DOMAIN}`, name: { givenName: 'A', familyName: 'B' } }, ...massPeople.slice(0, 15)] });
  const held = await waitJob(big, (await startSync(big, massConnection.id)).body.jobId);
  const [{ n: stillActive }] = await sql`select count(*)::int n from employees where organization_id = ${big.orgId} and status = 'ACTIVE'`;
  assert(held.counts.held === 15 && held.counts.deactivated === 0 && stillActive === 30, '15 of 30 vanished at once: nobody deactivated, 15 held', { counts: held.counts, stillActive });
  const [{ n: warned }] = await sql`select count(*)::int n from notifications where organization_id = ${big.orgId} and type = 'DIRECTORY_SYNC_ATTENTION'`;
  assert(warned >= 1, 'administrators are warned about the held departures');

  console.log('\nAutomatic sync settings, concurrency');
  const auto = await api(`${BASE}/connections/${connection.id}/auto-sync`, { method: 'PATCH', body: JSON.stringify({ enabled: true, intervalHours: 24 }) }, org.token);
  assert(auto.status === 200 && auto.body.autoSyncIntervalHours === 24 && Boolean(auto.body.nextAutoSyncAt), 'the automatic sync cadence is set to once a day', auto.body);
  const badInterval = await api(`${BASE}/connections/${connection.id}/auto-sync`, { method: 'PATCH', body: JSON.stringify({ enabled: true, intervalHours: 3 }) }, org.token);
  assert(badInterval.status === 400, 'an unknown cadence is refused');
  await sleep(61_000); // a fresh rate-limit window, so the pair below is judged on the lock alone
  const [a, b] = await Promise.all([api(`${BASE}/connections/${connection.id}/sync`, { method: 'POST' }, org.token), api(`${BASE}/connections/${connection.id}/sync`, { method: 'POST' }, org.token)]);
  const codes = [a.status, b.status].sort();
  assert(codes[0] === 201 && codes[1] === 409 && [a, b].some((r) => r.body.code === 'SYNC_IN_PROGRESS'), 'two simultaneous syncs: one runs, the other is refused (SYNC_IN_PROGRESS)', { a: a.body, b: b.body });
  await waitJob(org, (a.status === 201 ? a : b).body.jobId);

  console.log('\nThe authorisation is withdrawn in Google, then renewed');
  await mock('/__control/revoke-all');
  const lostJob = await waitJob(org, (await startSync(org, connection.id)).body.jobId);
  assert(lostJob.status === 'FAILED' && lostJob.errorCode === 'REAUTH_REQUIRED', 'the next sync fails with REAUTH_REQUIRED', lostJob);
  const lostStatus = (await statusOf(org)).connections[0];
  assert(lostStatus.authStatus === 'REAUTH_REQUIRED' && lostStatus.nextAutoSyncAt === null, 'the connection says an administrator must reconnect, and no automatic sync is planned', lostStatus);
  const blocked = await startSync(org, connection.id);
  const blockedPicker = await api(`${BASE}/connections/${connection.id}/users`, {}, org.token);
  assert(blocked.status === 409 && blocked.body.code === 'REAUTH_REQUIRED' && blockedPicker.status === 409, 'sync and picker say REAUTH_REQUIRED instead of failing obscurely', { s: blocked.body, p: blockedPicker.body });
  const [{ n: reauthNotes }] = await sql`select count(*)::int n from notifications where organization_id = ${org.orgId} and type = 'DIRECTORY_SYNC_ATTENTION' and title like '%Reconnectez%'`;
  assert(reauthNotes === 1, 'administrators are told to reconnect');
  const [{ n: peopleKept }] = await sql`select count(*)::int n from employees where organization_id = ${org.orgId} and status = 'ACTIVE' and deleted_at is null`;
  assert(peopleKept === 3, 'nobody was deactivated because of the lost authorisation', peopleKept);
  const renewed = await consent(org, DOMAIN, { email: ADMIN });
  const after = (await statusOf(org)).connections;
  assert(renewed.params.get('google') === 'renewed' && after.length === 1 && after[0].id === connection.id && after[0].authStatus === 'OK', 'reconnecting the same Workspace renews the SAME connection', { landing: renewed.landing?.toString(), after });
  assert(after[0].lastSyncErrorCode === null && after[0].lastSyncStatus === null, 'the « authorisation lost » error is cleared by the renewal (no stale red status until the next sync)', after[0]);
  const back = await waitJob(org, (await startSync(org, connection.id)).body.jobId);
  assert(back.status === 'COMPLETED', 'and synchronisation works again', back);

  console.log('\nGDPR erasure of a synchronised person');
  const [toErase] = await sql`select id from employees where organization_id = ${org.orgId} and external_id = ${gid(6)}`;
  const erase = await api(`/employees/${toErase.id}/erase`, { method: 'POST' }, org.token);
  const [erased] = await sql`select email, external_id, external_provider, org_unit_path from employees where id = ${toErase.id}`;
  const [{ n: inPayloads }] = await sql`select count(*)::int n from google_workspace_sync_jobs where organization_id = ${org.orgId} and payload->'externalIds' ? ${gid(6)}`;
  assert(erase.status < 300 && erased.email.endsWith('@deleted.invalid') && erased.external_id === null && erased.org_unit_path === null && inPayloads === 0, 'the address, the Google link, the OU and the id in past import jobs are erased', { erase: erase.status, erased, inPayloads });
  const noReturn = await waitJob(org, (await startSync(org, connection.id)).body.jobId);
  const [{ n: revived }] = await sql`select count(*)::int n from employees where organization_id = ${org.orgId} and email = ${people[5].primaryEmail}`;
  assert(noReturn.status === 'COMPLETED' && revived === 0, 'a sync never brings the erased person back');
  // Opposition list (decision of 2026-12-11): the picker used to offer the erased person as « new » (their identity is gone from the row).
  const erasedInPicker = (await api(`${BASE}/connections/${connection.id}/users?search=${encodeURIComponent(people[5].primaryEmail)}`, {}, org.token)).body;
  const shownErased = erasedInPicker.users?.find((u) => u.externalId === gid(6));
  assert(shownErased?.status === 'ERASED' && shownErased.importable === false, 'the picker shows the erased person as « données effacées », not as new, and not importable', shownErased);
  const forcedStart = await api(`${BASE}/connections/${connection.id}/import`, { method: 'POST', body: JSON.stringify({ externalIds: [gid(6)] }) }, org.token);
  const forced = forcedStart.status < 300 && forcedStart.body.jobId ? await waitJob(org, forcedStart.body.jobId) : { status: 'REFUSED' };
  const [{ n: forcedBack }] = await sql`select count(*)::int n from employees where organization_id = ${org.orgId} and email = ${people[5].primaryEmail}`;
  assert(['COMPLETED', 'REFUSED'].includes(forced.status) && forcedBack === 0, 'selecting them anyway does not import them again', { start: forcedStart.status, forced: forced.status, forcedBack });

  console.log('\nDisconnection');
  const liveBefore = (await mockGet('/__control/state')).liveRefreshTokens;
  const gone = await api(`${BASE}/connections/${connection.id}`, { method: 'DELETE' }, org.token);
  const [afterRow] = await sql`select status, refresh_token_encrypted from google_workspace_connections where id = ${connection.id}`;
  const liveAfter = (await mockGet('/__control/state')).liveRefreshTokens;
  assert(gone.status === 200 && gone.body.revokedAtGoogle === true && afterRow.status === 'DISCONNECTED' && afterRow.refresh_token_encrypted === null && liveAfter === liveBefore - 1, 'disconnecting wipes the stored grant and revokes it at Google', { body: gone.body, afterRow, liveBefore, liveAfter });
  const [{ n: stay }] = await sql`select count(*)::int n from employees where organization_id = ${org.orgId} and external_provider = 'GOOGLE_WORKSPACE' and deleted_at is null`;
  assert(stay === 4 && (await statusOf(org)).connections.length === 0, 'the imported people stay in Humely; the directory is no longer listed', stay);
  assert((await startSync(org, connection.id)).status === 404, 'a disconnected directory cannot be synchronised');
  const rivalNow = await consent(rival, DOMAIN, { email: ADMIN });
  assert(rivalNow.params.get('google') === 'connected', 'once released, the Workspace can be linked by another organisation');

  console.log('\nOffer: directory sync is part of Pro');
  const essentiel = await newOrg('essentiel');
  await sql`update organizations set subscription_plan = 'essentiel', subscription_status = 'active', subscription_employees = 50, billing_mode = 'DIRECT' where id = ${essentiel.orgId}`;
  const gated = await api(`${BASE}/connect`, { method: 'POST', body: JSON.stringify({ domain: DOMAIN }) }, essentiel.token);
  assert(gated.status === 403 && gated.body.code === 'FEATURE_NOT_INCLUDED' && gated.body.details?.feature === 'directory.sync', 'an Essentiel organisation is refused by the server (403, directory.sync)', gated.body);

  console.log('\nNothing from Google ever reaches the browser raw');
  const calls = await mockGet('/__control/calls');
  const directoryCalls = calls.filter((c) => c.path.startsWith('/admin/directory/v1/users'));
  assert(directoryCalls.every((c) => !c.query.fields || !/phones|addresses|recoveryEmail|thumbnail|customSchemas|lastLogin/.test(c.query.fields)), 'every Directory call asked for the minimal fields only');
  assert(calls.every((c) => !c.path.includes('gmail') && !c.path.includes('drive') && !c.path.includes('calendar')), 'no other Google API was ever called');
}

async function cleanup() {
  console.log('\nCleanup: throw-away organisations are deleted through the documented route');
  let admin = null;
  for (let i = 0; i < 3 && !admin; i += 1) {
    const r = await api('/auth/admin/login', { method: 'POST', body: JSON.stringify({ email: process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io', password: process.env.SMOKE_ADMIN_PASSWORD ?? 'password' }) });
    if (r.status === 200) admin = r.body.accessToken; else await sleep(20_000);
  }
  for (const org of created) {
    try {
      let session = null;
      for (let i = 0; i < 8 && !session; i += 1) {
        const r = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email: org.email, password: 'password123' }) });
        if (r.status < 300) session = r.body; else if (r.status === 429) await sleep(25_000); else break;
      }
      if (session) await api('/organizations/me/deletion-request', { method: 'POST', body: JSON.stringify({ confirmName: org.name, password: 'password123' }) }, session.accessToken);
      if (admin) await api(`/admin/organizations/deletion-requests/${org.orgId}/execute`, { method: 'POST' }, admin);
    } catch (e) { console.error(`  cleanup of ${org.name} failed: ${e.message}`); }
  }
  const [{ n }] = await sql`select count(*)::int n from organizations where name like ${`GW %${stamp}`}`;
  console.log(`  throw-away organisations left behind: ${n}`);
  if (n > 0) failed += 1;
}

try {
  await main();
} catch (error) {
  failed += 1;
  failures.push(`UNEXPECTED: ${error.stack ?? error}`);
  console.error('UNEXPECTED ERROR', error);
} finally {
  await cleanup();
  await sql.end();
}
console.log(`\n${passed} passed, ${failed} failed`);
if (failed) console.error('Failures:\n - ' + failures.join('\n - '));
process.exit(failed ? 1 : 0);
