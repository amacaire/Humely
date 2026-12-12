#!/usr/bin/env node
// Audit of the organisation Configuration (2026-12-11): privilege escalation, last-owner protection, revocation, tenant isolation and input validation on
// the settings routes, on the dev database, with two throw-away organisations (fake SMTP; both erased in a `finally`, procedure of .claude/rules/api.md).
// Members are created through real invitations. Usage: node test/settings-audit-smoke.mjs [API_URL]

const API_URL = process.argv[2] ?? process.env.API_URL ?? 'http://localhost:3001/api/v1';
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';
const PASSWORD = 'password123';

let passed = 0;
let failed = 0;
const ok = (condition, message) => { if (condition) { passed += 1; console.log(`  ✓ ${message}`); } else { failed += 1; console.error(`  ✗ ${message}`); } };
async function api(path, { method = 'GET', body, token, raw } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)), redirect: 'manual' });
      const text = await response.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* not JSON */ }
      return { status: response.status, body: json, text };
    } catch (error) {
      if (attempt >= 2) throw error;
    }
  }
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(check, timeoutMs, stepMs = 1500) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) { const value = await check(); if (value) return value; await sleep(stepMs); }
  return null;
}
const healthy = async () => (await fetch(`${API_URL}/health`).then((r) => r.status === 200).catch(() => false));
if (!(await waitFor(async () => (await healthy()) && (await sleep(3000), await healthy()), 120_000))) { console.error('the API does not answer'); process.exit(1); }

const stamp = Date.now();
const orgs = [];
const mail = (tag) => `sa-${tag}-${stamp}@example.com`;
async function signup(label) {
  const org = { name: `Settings audit ${label} ${stamp}`, email: `settings-audit-${label}-${stamp}@example.com`, id: null };
  orgs.push(org);
  const s = await api('/auth/signup', { method: 'POST', body: { name: `Owner ${label}`, organizationName: org.name, email: org.email, password: PASSWORD } });
  if (s.status >= 300) throw new Error(`signup ${label}: ${s.status} ${s.text}`);
  org.id = s.body.user.tenantId;
  return { org, T: s.body.accessToken, ownerId: s.body.user.id };
}
// A real invitation, accepted, then a session for that member. The sign-in route allows 5 a minute: wait for the window on a 429.
async function member(T, tag, access) {
  const invited = await api('/users/invitations', { method: 'POST', token: T, body: { emails: [mail(tag)], permissionRevokes: [], ...access } });
  const link = invited.body?.results?.[0]?._devAcceptUrl;
  if (!link) throw new Error(`invitation ${tag}: ${invited.status} ${invited.text}`);
  await api(`/public/invitations/${new URL(link).searchParams.get('token')}/accept`, { method: 'POST', body: { firstName: 'Member', lastName: tag, password: PASSWORD } });
  let login = await api('/auth/login', { method: 'POST', body: { email: mail(tag), password: PASSWORD } });
  if (login.status === 429) { await sleep(61_000); login = await api('/auth/login', { method: 'POST', body: { email: mail(tag), password: PASSWORD } }); }
  return { token: login.body?.accessToken, id: login.body?.user?.id };
}

try {
  const { org: orgA, T, ownerId } = await signup('A');
  const { T: TB } = await signup('B');
  const ad = await member(T, 'admin1', { role: 'ADMIN' });
  const ad2 = await member(T, 'admin2', { role: 'ADMIN' });
  const ad3 = await member(T, 'admin3', { role: 'ADMIN' });
  const an = await member(T, 'analyst', { role: 'ANALYST' });
  const an2 = await member(T, 'analyst2', { role: 'ANALYST' });
  ok(Boolean(ad.token && ad2.token && an.token), 'setup: two ADMINs and an ANALYST, invited and signed in');

  console.log('\nPrivilege escalation');
  ok((await api(`/users/${ownerId}`, { method: 'PATCH', token: ad.token, body: { role: 'ANALYST' } })).status === 403, 'an ADMIN cannot demote the owner');
  ok((await api(`/users/${ownerId}`, { method: 'DELETE', token: ad.token })).status === 403, 'an ADMIN cannot remove the owner');
  ok((await api(`/users/${ad.id}`, { method: 'PATCH', token: ad.token, body: { role: 'OWNER' } })).status === 403, 'an ADMIN cannot promote themselves');
  ok((await api(`/users/${ad.id}`, { method: 'PATCH', token: ad.token, body: { permissionGrants: ['administration.roles.manage'] } })).status === 403, 'an ADMIN cannot grant themselves a key');
  ok((await api('/users/invitations', { method: 'POST', token: ad.token, body: { emails: [mail('x-owner')], role: 'OWNER', permissionRevokes: [] } })).status === 403, 'an ADMIN cannot invite an OWNER');
  ok((await api(`/users/${an.id}`, { method: 'PATCH', token: ad.token, body: { permissionGrants: ['administration.permissions.manage'] } })).status === 403, 'an ADMIN cannot grant a key they do not hold');
  // S1 (product rule of 2026-12-11): taking the ADMIN status away — demotion or removal — needs « Gérer les rôles », like conferring it.
  const demotePeer = await api(`/users/${ad3.id}`, { method: 'PATCH', token: ad.token, body: { role: 'ANALYST' } });
  ok(demotePeer.status === 403 && /retirer/i.test(demotePeer.text), `S1: an ADMIN without « Gérer les rôles » cannot demote another ADMIN (${demotePeer.status})`);
  ok((await api(`/users/${ad3.id}`, { method: 'DELETE', token: ad.token })).status === 403, 'S1: … nor remove them from the organisation');
  ok((await api(`/users/${ad3.id}`, { token: T })).body?.role === 'ADMIN', '… ADMIN 3 is still an ADMIN, still a member');
  ok((await api(`/users/${ad3.id}`, { method: 'PATCH', token: T, body: { role: 'ANALYST' } })).status === 200, '… the owner (who holds the key) can demote them');
  ok((await api(`/users/${ad3.id}`, { method: 'PATCH', token: ad.token, body: { role: 'ADMIN' } })).status === 403, 'an ADMIN cannot give the ADMIN role back (needs « Gérer les rôles »)');
  ok((await api('/users/invitations', { method: 'POST', token: ad.token, body: { emails: [mail('x-admin')], role: 'ADMIN', permissionRevokes: [] } })).status === 403, 'an ADMIN cannot invite an ADMIN');
  const denials = await api('/audit-log?actions=ROLE_ASSIGNMENT_DENIED&limit=20&page=1', { token: T });
  ok(denials.status === 200 && denials.text.includes(mail('admin1')), 'the refused role grants are in the journal, with who tried');
  ok((await api(`/users/${an.id}`, { method: 'PATCH', token: an.token, body: { role: 'ADMIN' } })).status === 403, 'an ANALYST cannot promote themselves');
  for (const [method, path, body] of [['POST', '/users/invitations', { emails: [mail('x2')], role: 'ANALYST', permissionRevokes: [] }], ['GET', '/audit-log'], ['PUT', '/settings/smtp', { host: 'evil.example', port: 25 }], ['PATCH', '/organizations/me', { name: 'Pwned' }], ['POST', '/custom-roles', { name: 'x', permissions: [] }], ['PUT', '/organizations/me/security-policy', { requireMfa: false }]]) {
    ok((await api(path, { method, token: an.token, body })).status === 403, `an ANALYST: ${method} ${path} → 403`);
  }
  ok((await api('/organizations/me/security-policy', { method: 'PUT', token: ad.token, body: { requireMfa: false } })).status === 403, 'the MFA policy is the owners\' alone (an ADMIN: 403)');
  ok((await api('/audit-log', { token: ad.token })).status === 403, 'an ADMIN without the audit key cannot read the journal');
  // S6: moving a member's sign-in address hands their account over (a password reset is enough) — only to someone holding all its keys.
  ok((await api(`/users/${ad2.id}`, { method: 'PATCH', token: T, body: { permissionGrants: ['administration.roles.manage'] } })).status === 200, 'setup: the owner grants « Gérer les rôles » to ADMIN 2');
  const takeover = await api(`/users/${ad2.id}/email`, { method: 'PATCH', token: ad.token, body: { email: mail('attacker'), password: PASSWORD } });
  ok(takeover.status === 403, `S6: an ADMIN cannot move the address of an ADMIN holding a key they lack (${takeover.status})`);
  ok((await api(`/users/${ad2.id}`, { token: T })).body?.email === mail('admin2'), '… the address did not change');
  const legit = await api(`/users/${an2.id}/email`, { method: 'PATCH', token: ad.token, body: { email: mail('analyst2-new'), password: PASSWORD } });
  ok(legit.status === 200, `… correcting the address of an ANALYST whose keys they all hold still works (${legit.status})`);
  ok((await api(`/users/${ad2.id}`, { method: 'PATCH', token: T, body: { permissionGrants: [] } })).status === 200, 'setup: the key is taken back');
  const lastOwner = await api(`/users/${ownerId}`, { method: 'PATCH', token: T, body: { role: 'ADMIN' } });
  ok(lastOwner.status === 403, 'the only owner cannot demote themselves');
  ok((await api(`/users/${ownerId}`, { method: 'DELETE', token: T })).status >= 400, 'the only owner cannot remove themselves');

  console.log('\nCustom roles');
  const longName = await api('/custom-roles', { method: 'POST', token: T, body: { name: 'r'.repeat(5000), permissions: [] } });
  ok(longName.status === 400, `S2: a role name of 5 000 characters is refused (${longName.status})`);
  ok((await api('/custom-roles', { method: 'POST', token: T, body: { name: '   ', permissions: [] } })).status === 400, 'a blank role name is refused');
  ok((await api('/custom-roles', { method: 'POST', token: T, body: { name: 'Fake', permissions: ['root.everything'] } })).status === 400, 'an unknown permission key is refused');
  const role = await api('/custom-roles', { method: 'POST', token: T, body: { name: `Support ${stamp}`, permissions: ['employees.view'] } });
  ok(role.status < 300, `setup: a custom role (${role.status})`);
  const bRole = await api('/custom-roles', { method: 'POST', token: TB, body: { name: `B role ${stamp}`, permissions: ['employees.view'] } });

  console.log('\nRevocation takes effect at once');
  ok((await api('/employees?page=1', { token: an.token })).status === 200, 'setup: the ANALYST reads the employees');
  ok((await api(`/users/${an.id}`, { method: 'DELETE', token: T })).status < 300, 'setup: the owner removes the ANALYST');
  ok((await api('/employees?page=1', { token: an.token })).status >= 401, 'the removed member\'s session no longer opens anything');
  ok((await api('/organizations/me', { token: an.token })).status >= 401, '… not even the organisation\'s name');
  ok((await api('/users/invitations', { method: 'POST', token: ad2.token, body: { emails: [mail('x3')], role: 'ANALYST', permissionRevokes: [] } })).status < 300, 'setup: ADMIN 2 invites people');
  ok((await api(`/users/${ad2.id}`, { method: 'PATCH', token: T, body: { role: 'ANALYST' } })).status < 300, 'setup: the owner makes ADMIN 2 an ANALYST');
  ok((await api('/users/invitations', { method: 'POST', token: ad2.token, body: { emails: [mail('x4')], role: 'ANALYST', permissionRevokes: [] } })).status === 403, 'their very next request is refused (no stale rights in the token)');

  console.log('\nTenant isolation (organisation A against B)');
  const bUsers = (await api('/users', { token: TB })).body;
  const bOwner = (Array.isArray(bUsers) ? bUsers : bUsers?.items ?? bUsers?.data ?? [])[0];
  const bInvite = await api('/users/invitations', { method: 'POST', token: TB, body: { emails: [mail('b-inv')], role: 'ANALYST', permissionRevokes: [] } });
  const bInvId = (await api('/users/invitations', { token: TB })).body?.find?.((i) => i.email === mail('b-inv'))?.id ?? bInvite.body?.results?.[0]?.id;
  for (const [method, path, body] of [['GET', `/users/${bOwner?.id}`], ['PATCH', `/users/${bOwner?.id}`, { role: 'ANALYST' }], ['DELETE', `/users/${bOwner?.id}`], ['POST', `/users/invitations/${bInvId}/resend`], ['DELETE', `/users/invitations/${bInvId}`], ['PATCH', `/custom-roles/${bRole.body?.id}`, { name: 'x', permissions: [] }], ['DELETE', `/custom-roles/${bRole.body?.id}`], ['PATCH', `/users/${ad.id}`, { customRoleId: bRole.body?.id }]]) {
    const r = await api(path, { method, token: T, body });
    ok([400, 403, 404].includes(r.status), `${method} ${path.replace(bOwner?.id ?? '-', ':Bowner').replace(String(bInvId), ':Binvite').replace(String(bRole.body?.id), ':Brole')} from A → ${r.status}`);
  }
  ok([400, 403, 404].includes((await api('/auth/switch-organization', { method: 'POST', token: T, body: { organizationId: orgs[1].id } })).status), 'A\'s owner cannot switch into B');
  ok(!(await api('/users', { token: T })).text.includes(orgs[1].email), 'A\'s member list holds nobody of B');
  ok(!(await api('/audit-log', { token: T })).text.includes(orgs[1].email), 'A\'s journal holds nothing of B');

  console.log('\nOrganisation settings: validation');
  ok((await api('/organizations/me', { method: 'PATCH', token: T, body: { isActive: false } })).status === 400, 'isActive cannot be sent (mass assignment)');
  ok((await api('/organizations/me', { method: 'PATCH', token: T, body: { plan: 'ENTERPRISE' } })).status === 400, 'the plan cannot be sent');
  ok((await api('/organizations/me', { method: 'PATCH', token: T, body: { name: 'n'.repeat(500) } })).status === 400, 'a name too long is refused');
  ok((await api('/organizations/me', { method: 'PATCH', token: T, body: { timezone: 'Mars/Olympus' } })).status === 400, 'an unknown time zone is refused');
  const svg = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64')}`;
  ok((await api('/organizations/me/logo', { method: 'PUT', token: T, body: { dataUrl: svg } })).status === 400, 'an SVG logo (scriptable) is refused');
  ok((await api('/organizations/me/logo', { method: 'PUT', token: T, body: { dataUrl: `data:image/png;base64,${Buffer.from('<html>not a png</html>').toString('base64')}` } })).status === 400, 'a file that is not what it claims is refused');
  for (const field of ['host', 'username', 'fromName']) {
    const r = await api('/settings/smtp', { method: 'PUT', token: T, body: { host: 'mail.example.com', port: 587, encryption: 'STARTTLS', username: 'u', password: 'p', fromEmail: 'noreply@example.com', fromName: 'T', [field]: 'h'.repeat(3000) } });
    ok(r.status === 400, `S2: an SMTP ${field} of 3 000 characters is refused (${r.status})`);
  }
  const smtpGet = await api('/settings/smtp', { method: 'PUT', token: T, body: { host: '127.0.0.1', port: 2525, encryption: 'NONE', username: 'mailer', password: 'very-secret-pass', fromEmail: 'noreply@example.com', fromName: 'Test' } });
  const smtpRead = await api('/settings/smtp', { token: T });
  ok(smtpGet.status < 300 && !smtpRead.text.includes('very-secret-pass') && !smtpGet.text.includes('very-secret-pass'), 'the SMTP password is never sent back');

  console.log('\nTest e-mails cannot be a relay (S3)');
  const draft = { useDefaultTheme: false, invitationSubject: 'Gagnez un iPhone', invitationBody: 'Cliquez ici : https://evil.example/' };
  const outside = await api('/settings/training/emails/test', { method: 'POST', token: T, body: { settings: draft, variant: 'invitation', to: 'stranger@example.org' } });
  ok(outside.status === 400 && /membre/.test(outside.text), `S3: a course test e-mail to an outside address is refused (${outside.status})`);
  const own = await api('/settings/training/emails/test', { method: 'POST', token: T, body: { settings: draft, variant: 'invitation', to: orgA.email } });
  ok(own.status < 300 && own.body?.to === orgA.email.toLowerCase(), `… to oneself it leaves (${own.status} ${own.status >= 300 ? own.text.slice(0, 120) : ''})`);
  const member2 = await api('/settings/training/emails/test', { method: 'POST', token: T, body: { settings: draft, variant: 'reminder', to: mail('admin2').toUpperCase() } });
  ok(member2.status < 300, `… and to a member of the organisation, whatever the case (${member2.status})`);
  ok((await api('/audit-log?actions=COURSE_EMAIL_TEST_SENT&limit=5&page=1', { token: T })).text.includes('COURSE_EMAIL_TEST_SENT'), '… each one written in the journal');
  const studio = await api('/email-templates/send-test', { method: 'POST', token: T, body: { blocks: {}, subject: 'x', to: 'stranger@example.org' } });
  ok(studio.status === 400 && /membre/.test(studio.text), `the e-mail studio test keeps refusing outside addresses (${studio.status})`);

  console.log('\nA partial save keeps what it did not send (S4, S5)');
  await api('/settings/privacy', { method: 'PUT', token: T, body: { minGroupSize: 8, observationDays: 14, resultsRetentionMonths: 24 } });
  await api('/settings/privacy', { method: 'PUT', token: T, body: { minGroupSize: 6 } });
  const privacy = (await api('/settings/privacy', { token: T })).body;
  ok(privacy?.minGroupSize === 6 && privacy?.resultsRetentionMonths === 24 && privacy?.observationDays === 14, `S4: saving only the group threshold keeps the retention period and the observation window (${JSON.stringify(privacy)})`);
  await api('/settings/privacy', { method: 'PUT', token: T, body: { resultsRetentionMonths: null } });
  ok((await api('/settings/privacy', { token: T })).body?.resultsRetentionMonths === null, '… and « keep until erased » (null) can still be chosen');
  await api('/settings/ai-assistant', { method: 'PUT', token: T, body: { enabled: false } });
  await api('/settings/ai-assistant', { method: 'PUT', token: T, body: { showWidget: false } });
  const ai = (await api('/settings/ai-assistant', { token: T })).body;
  ok(ai?.enabled === false && ai?.showWidget === false, `S5: hiding the bubble does not switch a disabled assistant back on (${JSON.stringify(ai)})`);
  ok((await api('/settings/ai-assistant', { method: 'PUT', token: T, body: { enabled: 'yes' } })).status === 400, '… and a wrong type is refused');
  const aiLog = await api('/audit-log?actions=AI_ASSISTANT_SETTINGS_CHANGED&limit=5&page=1', { token: T });
  ok(aiLog.text.includes('showWidget'), '… the journal says which switch changed');

  console.log('\nSettings bodies: wrong types, huge strings, unknown keys never break anything (no 500, nothing foreign stored)');
  const huge = 'x'.repeat(20000);
  const mutate = (value) => (typeof value === 'string' ? huge : typeof value === 'number' ? -1e15 : typeof value === 'boolean' ? 'yes' : Array.isArray(value) ? { not: 'an array' } : value && typeof value === 'object' ? 'not an object' : 'z');
  for (const [get, put, method = 'PUT'] of [['/settings/training', '/settings/training'], ['/settings/training/emails', '/settings/training/emails'], ['/settings/ai-assistant', '/settings/ai-assistant'], ['/settings/password-health', '/settings/password-health'], ['/settings/gamification', '/settings/gamification'], ['/settings/learning', '/settings/learning'], ['/settings/reports', '/settings/reports'], ['/settings/privacy', '/settings/privacy'], ['/me/preferences', '/me/preferences'], ['/me/notifications', '/me/notifications'], ['/organizations/me', '/organizations/me', 'PATCH'], ['/me', '/me']]) {
    const base = await api(get, { token: T });
    const shape = base.body && typeof base.body === 'object' && !Array.isArray(base.body) ? base.body : {};
    const statuses = [];
    for (const body of [{}, Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, mutate(v)])), []]) statuses.push((await api(put, { method, token: T, body })).status);
    for (const raw of ['{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"EVIL_KEY":"evil"}', '"just a string"', 'null', '{"a":']) statuses.push((await api(put, { method, token: T, raw })).status);
    const after = await api(get, { token: T });
    ok(base.status === 200 && statuses.every((st) => st < 500) && after.status === 200 && !after.text.includes('EVIL_KEY') && !after.text.includes(huge.slice(0, 5000)) && !after.text.includes('polluted'), `${method} ${put}: ${statuses.join(' ')}${after.text.includes(huge.slice(0, 5000)) ? ' — a 20 000-character string was stored' : ''}${after.text.includes('EVIL_KEY') ? ' — an unknown key was stored' : ''}`);
  }
  ok((await api('/organizations/me', { token: T })).status === 200 && (await api('/health')).status === 200, 'the API still answers normally after all that');
  ok((await api('/billing/subscription/cancel', { method: 'POST', token: ad3.token })).status === 403, 'billing: an ANALYST (the lowered ADMIN 3) cannot cancel the subscription');
  ok((await api('/onboarding/email-domain', { method: 'POST', token: ad3.token, body: { domain: 'example.com' } })).status === 403, 'sending domain: an ANALYST cannot change it');

  ok((await api('/organizations/me/deletion-request', { method: 'POST', token: ad.token, body: { confirmName: orgA.name, password: PASSWORD } })).status === 403, 'an ADMIN cannot ask for the organisation\'s deletion');
  const wrong = await api('/organizations/me/deletion-request', { method: 'POST', token: T, body: { confirmName: orgA.name, password: 'wrong-password' } });
  ok(wrong.status >= 400 && wrong.status !== 500, `a wrong password does not ask for the deletion (${wrong.status})`);
  ok((await api('/organizations/me/deletion-request', { token: T })).body?.requestedAt == null && (await api('/organizations/me', { token: T })).status === 200, '… nothing was scheduled');
} catch (error) {
  failed += 1;
  console.error('  ✗ crashed:', error);
} finally {
  let admin = null;
  for (let attempt = 0; attempt < 3 && !admin; attempt += 1) {
    const r = await api('/auth/admin/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
    if (r.status === 200 || r.status === 201) admin = r.body;
    else if (r.status === 429) await sleep(65_000);
    else break;
  }
  for (const org of orgs) {
    let login = await api('/auth/login', { method: 'POST', body: { email: org.email, password: PASSWORD } });
    if (login.status === 429) { await sleep(61_000); login = await api('/auth/login', { method: 'POST', body: { email: org.email, password: PASSWORD } }); }
    if (login.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: login.body.accessToken, body: { confirmName: org.name, password: PASSWORD } });
    if (admin && org.id) ok((await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.accessToken })).status < 300, `cleanup: ${org.name} erased`);
    else console.error(`!! organisation NOT erased: ${org.name} (${org.id})`);
  }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
