#!/usr/bin/env node
// Audit of the Organisation module — the multi-organisation console (/organizations, API /portfolio, /partner-billing, /partner) — 2026-12-11.
// On the dev database, with throw-away accounts and organisations (fake SMTP), all erased in a `finally` (procedure of .claude/rules/api.md):
//   R  a reseller with a cabinet C and two clients X, Y it creates; S a stranger with its own organisation; R2 a second reseller invited into X as an
//   ADMIN limited to one group; M an ADMIN of the cabinet whose « Gérer les paramètres » is revoked.
// Checks: tenant isolation of every portfolio route, the client's MFA policy applied from the portfolio (O1), the League activation date never copied
// from a model (O2), the cabinet sender name gated by its right (O3), no closing of a future month (O5), the partner API import bounded by the key
// account's group scope (O7), the public client share, validation. Usage: node test/organization-audit-smoke.mjs [API_URL]
import { execFileSync } from 'node:child_process';

const API_URL = process.argv[2] ?? process.env.API_URL ?? 'http://localhost:3001/api/v1';
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';
const PASSWORD = 'password123';

let passed = 0;
let failed = 0;
const ok = (condition, message) => { if (condition) { passed += 1; console.log(`  ✓ ${message}`); } else { failed += 1; console.error(`  ✗ ${message}`); } };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function api(path, { method = 'GET', body, token, headers = {} } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
      const text = await response.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* not JSON */ }
      if (response.status === 429 && attempt < 2) { await sleep(61_000); continue; }
      return { status: response.status, body: json, text };
    } catch (error) {
      if (attempt >= 2) throw error;
      await sleep(2000);
    }
  }
}
const sql = (statement) => execFileSync('docker', ['exec', '-i', 'phishaware-postgres', 'sh', '-c', 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'], { input: statement }).toString().trim();
const healthy = async () => (await fetch(`${API_URL}/health`).then((r) => r.status === 200).catch(() => false));
for (let i = 0; i < 40 && !(await healthy()); i += 1) await sleep(3000);

const stamp = Date.now();
const mail = (tag) => `oa-${tag}-${stamp}@example.com`;
/** Every organisation created here, with the account that owns it: erased in `finally`. */
const created = [];
let adminToken = null;
const asAdmin = async () => {
  if (adminToken) return adminToken;
  const r = await api('/auth/admin/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  adminToken = r.body?.accessToken ?? null;
  return adminToken;
};
async function signup(tag) {
  const name = `Org audit ${tag} ${stamp}`;
  const r = await api('/auth/signup', { method: 'POST', body: { name: `Owner ${tag}`, organizationName: name, email: mail(tag), password: PASSWORD } });
  if (r.status >= 300) throw new Error(`signup ${tag}: ${r.status} ${r.text}`);
  created.push({ id: r.body.user.tenantId, name, ownerEmail: mail(tag) });
  return { token: r.body.accessToken, user: r.body.user, orgId: r.body.user.tenantId };
}
async function makeReseller(userId) {
  const r = await api(`/admin/users/${userId}/multi-tenant-access`, { method: 'PATCH', token: await asAdmin(), body: { canCreateOrganizations: true } });
  if (r.status >= 300) throw new Error(`reseller: ${r.status} ${r.text}`);
}
async function createClient(token, ownerEmail, name, extra = {}) {
  const r = await api('/organizations', { method: 'POST', token, body: { name, ...extra } });
  const id = r.body?.id ?? r.body?.organization?.id;
  if (id) created.push({ id, name, ownerEmail });
  return { ...r, id };
}
const switchTo = async (token, organizationId) => (await api('/auth/switch-organization', { method: 'POST', token, body: { organizationId } })).body?.accessToken;
const leagueOf = (id) => JSON.parse(sql(`select gamification_settings::text from organizations where id = '${id}';`) || '{}');

try {
  console.log('Setup');
  const R = await signup('reseller');
  const C = R.orgId;
  await makeReseller(R.user.id);
  const X = await createClient(R.token, mail('reseller'), `Client X ${stamp}`);
  const Y = await createClient(R.token, mail('reseller'), `Client Y ${stamp}`);
  ok(X.status < 300 && Y.status < 300 && X.id && Y.id, `the reseller creates two clients (${X.status}, ${Y.status})`);
  const S = await signup('stranger');
  const R2 = await signup('reseller2');
  await makeReseller(R2.user.id);

  // In X: a group G, an employee outside it, and R2 invited as an ADMIN limited to G.
  const TX = await switchTo(R.token, X.id);
  const group = await api('/groups', { method: 'POST', token: TX, body: { name: `G ${stamp}` } });
  const outside = await api('/employees', { method: 'POST', token: TX, body: { email: mail('outside'), firstName: 'Hors', lastName: 'Groupe' } });
  ok(group.status < 300 && outside.status < 300, 'setup: a group G and an employee outside it in X');
  const inv = await api('/users/invitations', { method: 'POST', token: TX, body: { emails: [mail('reseller2')], role: 'ADMIN', permissionRevokes: [], scopedGroupIds: [group.body.id] } });
  const invToken = inv.body?.results?.[0]?._devAcceptUrl ? new URL(inv.body.results[0]._devAcceptUrl).searchParams.get('token') : null;
  const accepted = await api(`/public/invitations/${invToken}/accept`, { method: 'POST', body: { password: PASSWORD } });
  ok(accepted.status < 300, `setup: R2 joins X as an ADMIN limited to G (${accepted.status})`);
  // In C: M, an ADMIN whose « Gérer les paramètres » is revoked.
  const invM = await api('/users/invitations', { method: 'POST', token: R.token, body: { emails: [mail('m')], role: 'ADMIN', permissionRevokes: ['organization.settings.manage'] } });
  await api(`/public/invitations/${new URL(invM.body.results[0]._devAcceptUrl).searchParams.get('token')}/accept`, { method: 'POST', body: { firstName: 'Mo', lastName: 'Dest', password: PASSWORD } });
  const M = (await api('/auth/login', { method: 'POST', body: { email: mail('m'), password: PASSWORD } })).body;

  console.log('\nIsolation: a stranger never reaches the reseller\'s clients');
  for (const [method, path, body] of [
    ['GET', `/portfolio/${X.id}`], ['PUT', `/portfolio/${X.id}/private`, { note: 'x' }], ['PATCH', `/portfolio/${X.id}/status`, { status: 'SUSPENDED' }],
    ['GET', `/portfolio/${X.id}/shares`], ['POST', `/portfolio/${X.id}/shares`, {}], ['POST', `/portfolio/${X.id}/leave`],
    ['GET', `/portfolio/library?sourceOrganizationId=${X.id}`], ['PUT', `/portfolio/brand/cabinet/${C}`, { senderName: 'Pirate' }], ['GET', `/portfolio/team/${R.user.id}`],
  ]) {
    const r = await api(path, { method, token: S.token, body });
    ok(r.status === 404, `stranger ${method} ${path.replace(X.id, ':X').replace(C, ':C').replace(R.user.id, ':R')} → ${r.status}`);
  }
  for (const [path, body] of [['/portfolio/bulk/status', { organizationIds: [X.id], status: 'SUSPENDED', dryRun: false }], ['/portfolio/bulk/invite', { organizationIds: [X.id], emails: [mail('intruder')], role: 'OWNER', dryRun: false }], ['/portfolio/bulk/brand', { organizationIds: [X.id], brandOrganizationId: null, dryRun: false }]]) {
    const r = await api(path, { method: 'POST', token: S.token, body });
    ok(r.status === 200 && r.body?.results?.[0]?.outcome === 'REFUSED' && r.body.summary, `stranger ${path} on X: refused per organisation, nothing done`);
  }
  ok(sql(`select status from organizations where id = '${X.id}';`) === 'ACTIVE', '… X is still ACTIVE');
  ok(!(await api('/portfolio', { token: S.token })).text.includes(X.id), 'X is absent from the stranger\'s portfolio');
  const report = await api('/portfolio/report', { method: 'POST', token: S.token, body: { ids: [X.id] } });
  ok(!report.text.includes(`Client X ${stamp}`), 'the stranger\'s consolidated report holds nothing of X');
  ok((await api('/portfolio/report/csv', { method: 'POST', token: S.token, body: { ids: [X.id] } })).text.includes(`Client X ${stamp}`) === false, '… nor its CSV');

  console.log('\nOwn portfolio: validation and rules');
  ok((await api(`/portfolio/${X.id}/private`, { method: 'PUT', token: R.token, body: { note: 'ok', organizationId: S.orgId } })).status === 400, 'an unknown field in a private note is refused (mass assignment)');
  ok((await api(`/portfolio/${X.id}/private`, { method: 'PUT', token: R.token, body: { note: 'n'.repeat(20000) } })).status === 400, 'a 20 000-character note is refused');
  ok((await api(`/portfolio/${X.id}/status`, { method: 'PATCH', token: R.token, body: { status: 'DELETED' } })).status === 400, 'an unknown status is refused');
  ok((await api(`/portfolio/${X.id}/shares`, { method: 'POST', token: R.token, body: { days: 10000 } })).status === 400, 'a share of 10 000 days is refused');
  ok((await api(`/portfolio/${C}/leave`, { method: 'POST', token: R.token })).status === 403, 'the organisation the session is in cannot be left from here');
  ok((await api(`/portfolio/${X.id}/leave`, { method: 'POST', token: R.token })).status >= 400, 'the only owner cannot leave a client');
  ok((await api('/portfolio/bulk/status', { method: 'POST', token: R.token, body: { organizationIds: Array.from({ length: 300 }, () => X.id), status: 'SUSPENDED' } })).status < 500, 'an oversized selection never breaks the API');

  console.log('\nPublic share of a client');
  const share = await api(`/portfolio/${Y.id}/shares`, { method: 'POST', token: R.token, body: { label: 'Direction', days: 7 } });
  const shareToken = share.body?.url?.split('/partage/')[1];
  const view = await api(`/public/client-share/${shareToken}`);
  ok(share.status < 300 && view.status === 200 && !view.text.includes('@'), `the share opens without an account and holds no address (${share.status}/${view.status})`);
  await api(`/portfolio/${Y.id}/shares/${share.body?.id}`, { method: 'DELETE', token: R.token });
  ok((await api(`/public/client-share/${shareToken}`)).status === 404, '… a withdrawn share no longer opens');
  ok((await api(`/portfolio/${Y.id}/shares/${share.body?.id}`, { method: 'DELETE', token: S.token })).status === 404, 'a stranger cannot withdraw it');

  console.log('\nO7: the partner API import keeps to the key account\'s group scope');
  const key = await api('/portfolio/integrations/keys', { method: 'POST', token: R2.token, body: { name: 'Audit', scopes: ['employees:import'] } });
  ok(key.status < 300 && key.body?.secret, `R2 creates an API key (${key.status})`);
  const csv = `email,first_name,last_name\n${mail('outside')},Renamed,ByPartner\n${mail('newcomer')},New,Comer`;
  const imported = await api(`/partner/organizations/${X.id}/employees/import`, { method: 'POST', headers: { Authorization: `Bearer ${key.body?.secret}` }, body: { csv } });
  const outsideName = sql(`select first_name from employees where organization_id = '${X.id}' and email = '${mail('outside')}';`);
  const newcomerGroups = sql(`select count(*) from employee_groups eg join employees e on e.id = eg.employee_id where e.organization_id = '${X.id}' and e.email = '${mail('newcomer')}' and eg.group_id = '${group.body.id}';`);
  ok(imported.status < 300, `the import runs (${imported.status} ${imported.status >= 300 ? imported.text.slice(0, 150) : ''})`);
  ok(outsideName === 'Hors', `O7: an employee outside R2's group is NOT changed by its import (first name: ${outsideName})`);
  ok(newcomerGroups === '1', `O7: a new person lands in R2's group (${newcomerGroups})`);

  console.log('\nO2: a model\'s League activation date is never copied');
  sql(`update organizations set gamification_settings = '{"enabled":true,"displayMode":"NAMES","enabledAt":"2024-01-01T00:00:00.000Z"}' where id = '${C}'; update organizations set gamification_settings = '{"enabled":false}' where id = '${Y.id}';`);
  const applied = await api('/portfolio/bulk/settings', { method: 'POST', token: R.token, body: { organizationIds: [Y.id], sourceOrganizationId: C, sections: ['LEAGUE'], dryRun: false } });
  const yLeague = leagueOf(Y.id);
  ok(applied.body?.results?.[0]?.outcome === 'OK' && yLeague.enabled === true && yLeague.displayMode === 'NAMES', `the League switches follow the model (${applied.body?.results?.[0]?.message})`);
  ok(yLeague.enabledAt && !yLeague.enabledAt.startsWith('2024') && yLeague.enabledAt.startsWith(new Date().toISOString().slice(0, 10)), `O2: Y's League starts today, not on the model's date (${yLeague.enabledAt})`);
  const Z = await createClient(R.token, mail('reseller'), `Client Z ${stamp}`, { templateOrganizationId: C });
  const zLeague = leagueOf(Z.id);
  ok(Z.status < 300 && zLeague.enabled === true && !String(zLeague.enabledAt).startsWith('2024'), `O2: a client created from the model starts its League today (${zLeague.enabledAt})`);

  console.log('\nO3: the cabinet\'s sender name needs « Gérer les paramètres » there');
  ok((await api(`/portfolio/brand/cabinet/${C}`, { method: 'PUT', token: M?.accessToken, body: { senderName: 'Pas autorisé' } })).status === 403, 'O3: an ADMIN of the cabinet without the right is refused');
  ok((await api(`/portfolio/brand/cabinet/${C}`, { method: 'PUT', token: R.token, body: { senderName: 'Cabinet Audit' } })).status === 200, '… its owner can');

  console.log('\nO5: no closing of a month ahead');
  const future = await api('/partner-billing/close', { method: 'POST', token: R.token, body: { period: '2030-01' } });
  ok(future.status === 400 && /pas encore commencé/.test(future.text), `O5: closing 2030-01 is refused (${future.status})`);

  console.log('\nO1: a client that requires MFA tells an account without it nothing, from the portfolio too');
  sql(`update organizations set require_mfa = true where id = '${X.id}';`);
  ok((await api('/auth/switch-organization', { method: 'POST', token: R.token, body: { organizationId: X.id } })).status === 403, 'reference: the session cannot enter X without MFA');
  const detail = await api(`/portfolio/${X.id}`, { token: R.token });
  ok(detail.status === 200 && detail.body?.mfaRequired === true && detail.body?.team === null && detail.body?.activity === null && detail.body?.recentCampaigns === null && detail.body?.employeeCount === null && detail.body?.subscription === null, 'O1: the summary of X carries no team, journal, campaign, head count or subscription');
  ok(!detail.text.includes(mail('reseller2')) && !detail.text.includes(mail('outside')), '… and no address of its members');
  ok(detail.body?.actions?.changeStatus === false, '… and offers no status change');
  const statusChange = await api(`/portfolio/${X.id}/status`, { method: 'PATCH', token: R.token, body: { status: 'SUSPENDED' } });
  ok(statusChange.status === 403 && sql(`select status from organizations where id = '${X.id}';`) === 'ACTIVE', `O1: suspending X from the portfolio is refused (${statusChange.status})`);
  ok((await api(`/portfolio/${X.id}/shares`, { method: 'POST', token: R.token, body: {} })).status === 403, 'O1: no public share of X');
  ok((await api(`/portfolio/${X.id}/shares`, { token: R.token })).status === 403, 'O1: nor the list of its shares');
  const listItem = (await api('/portfolio?pageSize=100', { token: R.token })).body?.items?.find((i) => i.id === X.id);
  ok(listItem && listItem.mfaRequired === true && listItem.employeeCount === null && listItem.subscription === null && listItem.attention.length === 0, 'O1: in the list, X shows only its name and status');
  const team = await api('/portfolio/team', { token: R.token });
  ok(team.status === 200 && !team.text.includes(mail('reseller2')), 'O1: X\'s team is absent from the cabinet\'s team view');
  const xReport = await api('/portfolio/report', { method: 'POST', token: R.token, body: { ids: [X.id] } });
  ok(!xReport.text.includes(`Client X ${stamp}`) || xReport.text.includes('"excluded"'), 'O1: X is not in the consolidated report');
  ok((await api(`/portfolio/library?sourceOrganizationId=${X.id}`, { token: R.token })).status === 403, 'O1: X\'s library cannot be read');
  ok((await api('/portfolio/bulk/settings', { method: 'POST', token: R.token, body: { organizationIds: [Y.id], sourceOrganizationId: X.id, sections: ['LEAGUE'] } })).status === 403, 'O1: X cannot serve as a model for settings');
  ok((await api('/organizations', { method: 'POST', token: R.token, body: { name: `Never ${stamp}`, templateOrganizationId: X.id } })).status === 403, 'O1: nor as a model for a new client');
  const bulkX = await api('/portfolio/bulk/invite', { method: 'POST', token: R.token, body: { organizationIds: [X.id], emails: [mail('nobody')], role: 'ANALYST', dryRun: true } });
  ok(bulkX.body?.results?.[0]?.outcome === 'REFUSED' && /double authentification/.test(bulkX.body.results[0].message), 'reference: the grouped actions already refused it');
  ok((await api(`/portfolio/${X.id}/private`, { method: 'PUT', token: R.token, body: { note: 'mine' } })).status === 200, 'the reseller\'s own private note on X stays writable (it is theirs, not X\'s)');
  sql(`update organizations set require_mfa = false where id = '${X.id}';`);
  ok((await api(`/portfolio/${X.id}`, { token: R.token })).body?.team !== null, '… and once the policy is lifted, the summary is complete again');
} catch (error) {
  failed += 1;
  console.error('  ✗ crashed:', error);
} finally {
  // Erase everything created: per owner, enter each organisation, ask for its deletion, have the platform execute it.
  const ids = created.map((o) => `'${o.id}'`).join(',');
  if (ids) sql(`update organizations set require_mfa = false where id in (${ids});`);
  const admin = await asAdmin();
  const byOwner = new Map();
  for (const org of created) byOwner.set(org.ownerEmail, [...(byOwner.get(org.ownerEmail) ?? []), org]);
  // Every deletion is ASKED first, while each owner's session still points at an organisation that exists; then all are executed.
  for (const [email, orgs] of byOwner) {
    const login = await api('/auth/login', { method: 'POST', body: { email, password: PASSWORD } });
    for (const org of orgs) {
      const token = login.body?.accessToken ? (login.body.user?.tenantId === org.id ? login.body.accessToken : await switchTo(login.body.accessToken, org.id)) : null;
      if (token) await api('/organizations/me/deletion-request', { method: 'POST', token, body: { confirmName: org.name, password: PASSWORD } });
    }
  }
  for (const org of created) {
    const er = admin ? await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin }) : null;
    ok(Boolean(er && er.status < 300), `cleanup: ${org.name} erased${er && er.status >= 300 ? ` (${er.status} ${er.text.slice(0, 80)})` : ''}`);
  }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
