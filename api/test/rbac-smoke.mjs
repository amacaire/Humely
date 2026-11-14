#!/usr/bin/env node
// Authorization checks on the REAL server, dev database, TWO throw-away organisations (fake SMTP; both erased in a `finally`, procedure of .claude/rules/api.md).
//
// What it proves, beyond the unit tests (api/src/auth/route-authorization.spec.ts reads the source; this calls the running API):
//   1. A member whose role holds only `training.view` ("Formation Only") is refused by EVERY other protected route of the API — the routes are
//      read from the controllers' source, so a route added tomorrow is probed tomorrow. The probe uses an id that does not exist: guards run
//      before any lookup, so a refusal is the guard's, and nothing is ever changed.
//   2. The owner is never refused for lack of rights on a GET route (rights are held by the role; owner holds them all).
//   3. A role edited, a right revoked, a role changed or a member removed take effect on the member's very NEXT request, with the same token.
//   4. Switching organisation gives the rights of that organisation; an organisation's data and roles are invisible to another's members.
//
// Usage: node test/rbac-smoke.mjs [API_URL]     (SMOKE_ADMIN_PASSWORD if the platform admin's password is not the seed's)

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API_URL = process.argv[2] ?? process.env.API_URL ?? 'http://localhost:3001/api/v1';
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';
const PASSWORD = 'Password123!';
const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const ZERO = '00000000-0000-4000-8000-000000000000';
const DENIED = /droits/i; // "Vous n’avez pas les droits nécessaires." — the guard's own sentence

let passed = 0;
let failed = 0;
const notes = [];
const ok = (condition, message, detail) => { if (condition) { passed += 1; console.log(`  ✓ ${message}`); } else { failed += 1; console.error(`  ✗ ${message}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 500)); } };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function api(path, { method = 'GET', body, token } = {}) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await response.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    if (response.status === 429 && attempt < 2) { await sleep(62_000); continue; }
    return { status: response.status, body: json, text };
  }
}
const sql = (query) => execFileSync('docker', ['exec', 'phishaware-postgres', 'psql', '-U', 'postgres', '-d', 'phishaware', '-At', '-c', query], { encoding: 'utf8' }).trim();

// ---- the protected routes, read from the controllers' source --------------------------------------------------------------------------
const stripComments = (source) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return name === 'node_modules' ? [] : files(full);
    return name.endsWith('.controller.ts') ? [full] : [];
  });
}
function protectedRoutes() {
  const routes = [];
  for (const file of files(SRC)) {
    const source = stripComments(readFileSync(file, 'utf8'));
    const constants = Object.fromEntries([...source.matchAll(/const (\w+) = '([^']+)'/g)].map((m) => [m[1], m[2]]));
    const classes = [...source.matchAll(/export class (\w+)/g)];
    classes.forEach((c, i) => {
      const start = c.index;
      const end = i + 1 < classes.length ? classes[i + 1].index : source.length;
      const head = source.slice(Math.max(0, source.lastIndexOf('\n}', start)), start);
      const body = source.slice(start, end);
      const base = /@Controller\(\s*'([^']*)'\s*\)/.exec(head)?.[1] ?? '';
      for (const m of body.matchAll(/((?:\s*@\w+(?:\([^)]*\))?\s*\n)+)\s*(?:async\s+)?(\w+)\(/g)) {
        const decorators = m[1];
        const verb = /@(Get|Post|Put|Patch|Delete)\(([^)]*)\)/.exec(decorators);
        if (!verb) continue;
        const guards = [...head.matchAll(/UseGuards\(([^)]*)\)/g), ...decorators.matchAll(/UseGuards\(([^)]*)\)/g)].map((g) => g[1]).join(',');
        if (!guards.includes('JwtAuthGuard') || !guards.includes('PermissionsGuard') || guards.includes('PlatformAdminGuard')) continue;
        const keys = [...head.matchAll(/RequirePermissions\(([^)]*)\)/g), ...decorators.matchAll(/RequirePermissions\(([^)]*)\)/g)]
          .flatMap((r) => r[1].split(',').map((k) => k.trim()).filter(Boolean)).map((k) => (k.startsWith("'") ? k.slice(1, -1) : constants[k]));
        if (keys.length === 0 || keys.some((k) => !k)) continue;
        const sub = verb[2].trim().replace(/^'|'$/g, '');
        const path = `/${[base, sub].filter(Boolean).join('/')}`.replace(/^\/api\/v1/, '').replace(/\/+/g, '/').replace(/:\w+/g, ZERO).replace(/\/$/, '') || '/';
        routes.push({ method: verb[1].toUpperCase(), path, keys, hasParam: /:\w+/.test(`${base}/${sub}`), where: `${file.slice(SRC.length + 1)}` });
      }
    });
  }
  const seen = new Set();
  return routes.filter((r) => { const k = `${r.method} ${r.path}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

// ---- setup ---------------------------------------------------------------------------------------------------------------------------------
const stamp = Date.now();
const orgs = [
  { key: 'A', name: `Droits A ${stamp}`, email: `droits-a-${stamp}@example.com`, id: null, token: null },
  { key: 'B', name: `Droits B ${stamp}`, email: `droits-b-${stamp}@example.com`, id: null, token: null },
];
const [A, B] = orgs;
const mail = (label) => `${label}-${stamp}@example.com`;

async function addMember(org, spec) {
  const { password = PASSWORD, firstName, lastName, email, ...access } = spec;
  const invited = await api('/users/invitations', { method: 'POST', token: org.token, body: { emails: [email], ...access } });
  const link = invited.body?.results?.[0]?._devAcceptUrl;
  if (!link) throw new Error(`invitation failed: ${invited.status} ${invited.text}`);
  const accepted = await api(`/public/invitations/${new URL(link).searchParams.get('token')}/accept`, { method: 'POST', body: { firstName, lastName, password } });
  if (accepted.status >= 300) throw new Error(`accept failed: ${accepted.status} ${accepted.text}`);
  const login = await api('/auth/login', { method: 'POST', body: { email, password } });
  if (login.status >= 300) throw new Error(`login failed: ${login.status} ${login.text}`);
  return { token: login.body.accessToken, user: login.body.user, email };
}

try {
  for (const org of orgs) {
    const signup = await api('/auth/signup', { method: 'POST', body: { name: 'Owner', organizationName: org.name, email: org.email, password: PASSWORD } });
    if (signup.status >= 300) throw new Error(`signup ${org.key}: ${signup.status} ${signup.text}`);
    org.id = signup.body.user.tenantId;
    org.token = signup.body.accessToken;
  }

  console.log('Roles and members');
  const role = (await api('/custom-roles', { method: 'POST', token: A.token, body: { name: 'Formation Only', permissions: ['training.view'] } })).body;
  ok(Boolean(role?.id), 'the "Formation Only" role is created (training.view)', role);
  const refused = await api('/custom-roles', { method: 'POST', token: A.token, body: { name: 'Faux', permissions: ['training.view', 'nope.nope'] } });
  ok(refused.status === 400, 'a role naming an unknown permission is refused (400)', refused.body);
  const toto = await addMember(A, { firstName: 'Toto', lastName: 'Formation', email: mail('toto'), role: 'ANALYST', customRoleId: role.id });
  ok(JSON.stringify(toto.user.permissions) === JSON.stringify(['training.view']), 'the session of that member carries exactly training.view', toto.user.permissions);
  const me = await api('/auth/me', { token: toto.token });
  ok(JSON.stringify(me.body.permissions) === JSON.stringify(['training.view']), '/auth/me says the same', me.body?.permissions);
  const admin = await addMember(A, { firstName: 'Ad', lastName: 'Min', email: mail('admin'), role: 'ADMIN' });
  const analyst = await addMember(A, { firstName: 'Ana', lastName: 'Lyst', email: mail('analyst'), role: 'ANALYST' });
  const nothing = await addMember(A, { firstName: 'Rien', lastName: 'Du Tout', email: mail('nothing'), role: 'ANALYST', permissionRevokes: ['campaigns.view', 'campaigns.results.view', 'templates.view', 'templates.use_library', 'reports.view', 'analytics.view', 'programs.view', 'groups.view', 'training.view', 'knowledge_base.view', 'risk.view', 'employees.view', 'gamification.view'] });
  ok(nothing.user.permissions.length === 0, 'a member whose every right was revoked holds none', nothing.user.permissions);

  console.log('\nThe whole API, probed as "Formation Only"');
  const routes = protectedRoutes();
  ok(routes.length > 250, `${routes.length} protected routes found in the source (the scan is not empty)`);
  const probes = routes.filter((r) => r.keys.some((k) => k !== 'training.view'));
  let leaks = []; let serverErrors = [];
  for (const route of probes) {
    const res = await api(route.path, { method: route.method, token: toto.token, body: route.method === 'GET' || route.method === 'DELETE' ? undefined : {} });
    if (res.status !== 403 || !DENIED.test(res.text)) leaks.push(`${route.method} ${route.path} [${route.keys.join(', ')}] → ${res.status}`);
    if (res.status >= 500) serverErrors.push(`${route.method} ${route.path} → ${res.status}`);
  }
  ok(leaks.length === 0, `${probes.length} routes needing any other right all refuse it with 403 (${leaks.length} did not)`, leaks.slice(0, 8));
  ok(serverErrors.length === 0, 'and none of those refusals is a server error', serverErrors.slice(0, 5));

  console.log('\nWhat that member MAY do');
  const allowed = [['/trainings?limit=5', 'the training library'], ['/training-reports/overview', 'the training report'], ['/billing/entitlements', 'what the offer includes (AnyMember)'], ['/organizations/me', 'the organisation\'s name (AnyMember)'], ['/modules', 'which products are on'], ['/me', 'their own profile'], ['/notifications', 'their notifications'], ['/users/permission-catalog', 'the permission names (AnyMember)'], ['/onboarding/activation', 'the activation card (AnyMember)']];
  for (const [path, label] of allowed) {
    const res = await api(path, { token: toto.token });
    ok(res.status === 200, `GET ${path} — ${label}`, { status: res.status, body: res.text.slice(0, 120) });
  }
  console.log('\nBilling and configuration reads that used to be open to every member');
  for (const path of ['/billing/me', '/billing/seats', '/billing/quote', '/onboarding', '/onboarding/email-domain']) {
    ok((await api(path, { token: toto.token })).status === 403, `GET ${path} is refused to a member without organization.settings.manage`);
    ok((await api(path, { token: A.token })).status !== 403, `…and open to the owner`);
  }

  console.log('\nThe owner and the administrator keep every right');
  const gets = routes.filter((r) => r.method === 'GET' && !r.hasParam);
  const ownerRefused = []; const adminRefused = [];
  for (const route of gets) {
    const o = await api(route.path, { token: A.token });
    if (o.status === 403 && DENIED.test(o.text)) ownerRefused.push(`${route.path} [${route.keys}]`);
    if (route.keys.every((k) => !k.startsWith('administration.') && k !== 'programs.automate' && k !== 'sentinel.admin')) {
      const a = await api(route.path, { token: admin.token });
      if (a.status === 403 && DENIED.test(a.text)) adminRefused.push(`${route.path} [${route.keys}]`);
    }
  }
  ok(ownerRefused.length === 0, `the owner is refused on none of ${gets.length} GET routes for lack of rights`, ownerRefused.slice(0, 6));
  ok(adminRefused.length === 0, 'the administrator neither, outside the keys kept for owners', adminRefused.slice(0, 6));

  console.log('\nPlain members, and a member with nothing');
  ok((await api('/campaigns', { token: analyst.token })).status === 200, 'a default analyst opens the campaigns');
  ok((await api('/users', { token: analyst.token })).status === 403, '…but not the member list');
  for (const path of ['/campaigns', '/employees', '/trainings', '/groups', '/reports/overview']) {
    const res = await api(path, { token: nothing.token });
    ok(res.status === 403, `a member with no right is refused GET ${path}`, res.status);
  }
  ok((await api('/me', { token: nothing.token })).status === 200 && (await api('/modules', { token: nothing.token })).status === 200, 'but keeps their own account and the shell of the app');

  console.log('\nA change of rights takes effect on the next request, with the same token');
  ok((await api('/campaigns', { token: toto.token })).status === 403, 'before: no campaigns for "Formation Only"');
  const widened = await api(`/custom-roles/${role.id}`, { method: 'PATCH', token: A.token, body: { name: 'Formation Only', permissions: ['training.view', 'campaigns.view'] } });
  ok(widened.status < 300, 'the owner adds campaigns.view to the ROLE', widened.body);
  ok((await api('/campaigns', { token: toto.token })).status === 200, 'the very next request of the same token is allowed');
  ok((await api('/auth/me', { token: toto.token })).body.permissions.includes('campaigns.view'), '/auth/me shows it (what the menus read)');
  await api(`/custom-roles/${role.id}`, { method: 'PATCH', token: A.token, body: { name: 'Formation Only', permissions: ['training.view'] } });
  ok((await api('/campaigns', { token: toto.token })).status === 403, 'narrowing the role takes effect at once too');
  const revoked = await api(`/users/${toto.user.id}`, { method: 'PATCH', token: A.token, body: { permissionRevokes: ['training.view'] } });
  ok(revoked.status < 300 && (await api('/trainings?limit=5', { token: toto.token })).status === 403, 'a right revoked on the MEMBER cuts that right on the next request (a revoke always wins)', revoked.body);
  await api(`/users/${toto.user.id}`, { method: 'PATCH', token: A.token, body: { permissionRevokes: [] } });
  const promoted = await api(`/users/${toto.user.id}`, { method: 'PATCH', token: A.token, body: { role: 'ADMIN', customRoleId: null } });
  ok(promoted.status < 300 && (await api('/employees', { token: toto.token })).status === 200, 'changing the role to ADMIN gives the administrator\'s rights on the next request', promoted.body);
  await api(`/users/${toto.user.id}`, { method: 'PATCH', token: A.token, body: { role: 'ANALYST', customRoleId: role.id } });
  ok((await api('/employees', { token: toto.token })).status === 403, 'and putting the role back takes them away again');
  ok((await api(`/users/${analyst.user.id}`, { method: 'DELETE', token: A.token })).status < 300 && (await api('/campaigns', { token: analyst.token })).status === 403, 'a member removed from the organisation is refused on the very next request');

  console.log('\nOrganisations are walled off from each other');
  const bRoles = await api('/custom-roles', { token: B.token });
  ok(bRoles.status === 200 && !JSON.stringify(bRoles.body).includes(role.id), 'organisation B does not see A\'s roles');
  ok((await api(`/custom-roles/${role.id}`, { method: 'PATCH', token: B.token, body: { name: 'Pris', permissions: ['training.view'] } })).status === 404, 'and cannot edit one (404)');
  ok((await api(`/users/${toto.user.id}`, { method: 'PATCH', token: B.token, body: { role: 'ADMIN' } })).status >= 400, 'nor change A\'s member');
  const bUsers = await api('/users', { token: B.token });
  ok(!JSON.stringify(bUsers.body).includes(toto.email), 'B\'s member list holds none of A\'s members');
  ok((await api('/auth/switch-organization', { method: 'POST', token: toto.token, body: { organizationId: B.id } })).status === 404, 'a member of A cannot switch into B (404 by design: it does not confirm that B exists)');
  const aEmployee = (await api('/employees', { method: 'POST', token: A.token, body: { email: mail('emp'), firstName: 'E', lastName: 'A' } })).body;
  ok((await api(`/employees/${aEmployee.id}`, { token: B.token })).status === 404, 'B cannot read A\'s employee by id');
  ok(!JSON.stringify((await api('/employees', { token: B.token })).body).includes(aEmployee.id), 'and A\'s employees are not in B\'s list');

  console.log('\nOne account, two organisations: the rights follow the organisation');
  const shared = mail('shared');
  const inA = await addMember(A, { firstName: 'Duo', lastName: 'Compte', email: shared, role: 'ANALYST', customRoleId: role.id });
  const invite = await api('/users/invitations', { method: 'POST', token: B.token, body: { emails: [shared], role: 'ADMIN' } });
  const link = invite.body?.results?.[0]?._devAcceptUrl;
  if (!link) notes.push(`multi-organisation scenario NOT tested: the invitation of an existing account answered ${invite.status}`);
  else {
    const joined = await api(`/public/invitations/${new URL(link).searchParams.get('token')}/accept`, { method: 'POST', body: { password: PASSWORD } });
    ok(joined.status < 300, 'the same account accepts the invitation of the second organisation', joined.body);
    const inAAgain = await api('/auth/login', { method: 'POST', body: { email: shared, password: PASSWORD } });
    const home = inAAgain.body?.user;
    const toB = await api('/auth/switch-organization', { method: 'POST', token: inAAgain.body.accessToken, body: { organizationId: home.tenantId === A.id ? B.id : A.id } });
    const sessions = { [home.tenantId]: { token: inAAgain.body.accessToken, perms: home.permissions }, [toB.body.user.tenantId]: { token: toB.body.accessToken, perms: toB.body.user.permissions } };
    ok(JSON.stringify(sessions[A.id].perms) === JSON.stringify(['training.view']), 'in A the account holds only training.view', sessions[A.id].perms);
    ok(sessions[B.id].perms.length > 20 && sessions[B.id].perms.includes('campaigns.view'), 'in B, the same account holds the administrator\'s rights', sessions[B.id].perms.length);
    ok((await api('/campaigns', { token: sessions[A.id].token })).status === 403, 'the token of A refuses what A\'s role does not give…');
    ok((await api('/campaigns', { token: sessions[B.id].token })).status === 200, '…while the token of B allows it');
    ok(!JSON.stringify((await api('/employees', { token: sessions[B.id].token })).body).includes(aEmployee.id), 'and B\'s token never returns A\'s data');
    const back = await api('/auth/switch-organization', { method: 'POST', token: sessions[B.id].token, body: { organizationId: A.id } });
    ok(JSON.stringify(back.body.user.permissions) === JSON.stringify(['training.view']), 'switching back to A returns A\'s rights, not B\'s', back.body?.user?.permissions);
  }
  void inA;
} catch (error) {
  failed += 1;
  console.error('\nSmoke aborted:', error);
} finally {
  const r = await api('/auth/admin/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } }).catch(() => null);
  const admin = r?.status < 300 ? r.body : null;
  for (const org of orgs) {
    if (!org.id) continue;
    const login = await api('/auth/login', { method: 'POST', body: { email: org.email, password: PASSWORD } });
    if (login.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: login.body.accessToken, body: { confirmName: org.name, password: PASSWORD } });
    if (admin) ok((await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.accessToken })).status < 300, `cleanup: ${org.name} erased`);
  }
  for (const note of notes) console.log(`  ! ${note}`);
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}
