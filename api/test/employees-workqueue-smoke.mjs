#!/usr/bin/env node
// End-to-end checks of the Employees module's work-queue refonte, on the dev database, on TWO throw-away organisations (fake SMTP: nothing leaves
// the machine; both are erased in a `finally`, procedure of .claude/rules/api.md). Sections follow the delivery lots:
//   lot0 — import limits, history permissions, malformed ids, tenant isolation, follow-up lists and scoped assignment
//   (later lots append their own sections to this file)
//
// Usage: node test/employees-workqueue-smoke.mjs [API_URL]     (SMOKE_ADMIN_PASSWORD if the platform admin's password is not the seed's)

import { execFileSync } from 'node:child_process';

const API_URL = process.argv[2] ?? process.env.API_URL ?? 'http://localhost:3001/api/v1';
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';
const PASSWORD = 'Password123!';

let passed = 0;
let failed = 0;
const ok = (condition, message, detail) => { if (condition) { passed += 1; console.log(`  ✓ ${message}`); } else { failed += 1; console.error(`  ✗ ${message}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 400)); } };
async function api(path, { method = 'GET', body, token, raw } = {}) {
  const response = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: response.status, body: json, text, headers: response.headers, raw: raw ? text : undefined };
}
// Dev database only, throw-away organisations only.
const sql = (query) => execFileSync('docker', ['exec', 'phishaware-postgres', 'psql', '-U', 'postgres', '-d', 'phishaware', '-At', '-c', query], { encoding: 'utf8' }).trim();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** The import route is throttled (5 per minute, on purpose): wait the window out rather than weaken it. */
async function commitImport(org, body) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const r = await api('/employees/import', { method: 'POST', token: org.token, body });
    if (r.status !== 429) return r;
    console.log('    (import throttle reached — waiting for the window)');
    await sleep(62_000);
  }
  throw new Error('import still throttled');
}

const stamp = Date.now();
const orgs = [
  { key: 'A', name: `Effectifs A ${stamp}`, email: `eff-a-${stamp}@example.com`, id: null, token: null },
  { key: 'B', name: `Effectifs B ${stamp}`, email: `eff-b-${stamp}@example.com`, id: null, token: null },
];
const [A, B] = orgs;
const mail = (n) => `${n}-${stamp}@example.com`;
const csv = (...lines) => lines.join('\n');
const count = (org) => Number(sql(`select count(*) from employees where organization_id = '${org.id}' and deleted_at is null`));

async function createMember(org, spec) {
  const { password, firstName, lastName, email, ...access } = spec;
  const invited = await api('/users/invitations', { method: 'POST', token: org.token, body: { emails: [email], ...access } });
  const link = invited.body?.results?.[0]?._devAcceptUrl;
  if (!link) throw new Error(`invitation failed: ${invited.status} ${invited.text}`);
  const accepted = await api(`/public/invitations/${new URL(link).searchParams.get('token')}/accept`, { method: 'POST', body: { firstName, lastName, password } });
  if (accepted.status >= 300) throw new Error(`accept failed: ${accepted.status} ${accepted.text}`);
  const login = await api('/auth/login', { method: 'POST', body: { email, password } });
  if (login.status >= 300) throw new Error(`login failed: ${login.status} ${login.text}`);
  return login.body.accessToken;
}

try {
  for (const org of orgs) {
    const signup = await api('/auth/signup', { method: 'POST', body: { name: 'Owner', organizationName: org.name, email: org.email, password: PASSWORD } });
    if (signup.status >= 300) throw new Error(`signup ${org.key}: ${signup.status} ${signup.text}`);
    org.id = signup.body.user.tenantId;
    org.token = signup.body.accessToken;
    // The scheduler-free checks below need no sending window, but assignments e-mail through the dev sender: open the hours all day.
    sql(`update organizations set sending_hours = '{"days":[1,2,3,4,5,6,7],"start":0,"end":24}'::jsonb where id = '${org.id}'`);
  }

  const adminLogin = await api('/auth/admin/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  if (adminLogin.status >= 300) throw new Error(`platform admin login failed: ${adminLogin.status}`);
  const adminToken = adminLogin.body.accessToken;

  const person = async (org, n, extra = {}) => (await api('/employees', { method: 'POST', token: org.token, body: { email: mail(`${org.key.toLowerCase()}-${n}`), firstName: `P${n}`, lastName: org.key, ...extra } })).body;
  const [a1, a2, a3] = [await person(A, 1), await person(A, 2), await person(A, 3)];
  const b1 = await person(B, 1);
  const library = (await api('/trainings?limit=50', { token: A.token })).body?.data ?? [];
  const course = library.find((t) => t.status === 'PUBLISHED' && (!t.isPlatform || t.studio));
  if (!course) throw new Error('need one published, assignable course in the library');

  console.log('Malformed identifiers are a 400, never a server error');
  for (const [method, path] of [['GET', ''], ['GET', '/history'], ['GET', '/events'], ['PATCH', ''], ['DELETE', ''], ['GET', '/export'], ['POST', '/erase']]) {
    const r = await api(`/employees/not-a-uuid${path}`, { method, token: A.token, body: method === 'PATCH' ? {} : undefined });
    ok(r.status === 400, `${method} /employees/:id${path} with a malformed id → 400 (got ${r.status})`);
  }
  ok((await api('/employees/import/not-a-uuid', { token: A.token })).status === 400, 'GET /employees/import/:jobId with a malformed id → 400');

  console.log('\nTenant isolation');
  ok((await api(`/employees/${a1.id}`, { token: B.token })).status === 404, 'org B cannot read an org A employee');
  ok((await api(`/employees/${a1.id}/history`, { token: B.token })).status === 404, "org B cannot read an org A employee's history");
  const previewB = await api('/employees/import/preview', { method: 'POST', token: B.token, body: { csv: csv('email,first_name,last_name', `${a1.email},X,Y`) } });
  ok(previewB.status === 200 && previewB.body.counts.create === 1 && previewB.body.counts.skip === 0, "org B's import preview treats org A's address as new (it sees nobody else's people)", previewB.body?.counts);

  console.log('\nHistory: employees.view alone gives neither simulation outcomes nor course results');
  await api('/training-assignments', { method: 'POST', token: A.token, body: { trainingId: course.id, employeeIds: [a1.id], sendEmail: false } });
  const historyOwner = await api(`/employees/${a1.id}/history`, { token: A.token });
  ok(historyOwner.status === 200 && historyOwner.body.access.campaigns && historyOwner.body.access.trainings && historyOwner.body.trainings.length === 1, 'the owner sees courses, with access flags', historyOwner.body);
  const viewerToken = await createMember(A, { firstName: 'Vue', lastName: 'Seule', email: mail('viewer'), password: PASSWORD, role: 'ANALYST', permissionRevokes: ['campaigns.results.view', 'training.view'] });
  const historyViewer = await api(`/employees/${a1.id}/history`, { token: viewerToken });
  ok(historyViewer.status === 200 && historyViewer.body.trainings.length === 0 && historyViewer.body.campaigns.length === 0 && historyViewer.body.access.trainings === false && historyViewer.body.access.campaigns === false, 'a member without campaigns.results.view / training.view gets empty lists and says what is withheld', historyViewer.body);
  ok((await api(`/employees/${a1.id}`, { token: viewerToken })).status === 200, 'the same member can still read the directory entry');
  ok((await api(`/employees/${a1.id}/export`, { token: viewerToken })).status === 403, 'and cannot export (employees.export is separate)');

  console.log('\nImport: files over the cap are refused, never cut');
  const big = ['email', ...Array.from({ length: 2001 }, (_, i) => `big${i}-${stamp}@example.com`)].join('\n');
  const before = count(A);
  const tooBig = await commitImport(A, { csv: big });
  ok(tooBig.status === 413 && /2001/.test(tooBig.text) && /2000/.test(tooBig.text), 'a 2 001-line file is refused (413) with both numbers', tooBig.body);
  ok(count(A) === before, 'and nothing was written');
  const bigPreview = await api('/employees/import/preview', { method: 'POST', token: A.token, body: { csv: big } });
  ok(bigPreview.status === 413, 'the preview refuses it the same way');
  const exact = ['email', ...Array.from({ length: 2000 }, (_, i) => `ok${i}-${stamp}@example.com`)].join('\n');
  const exactPreview = await api('/employees/import/preview', { method: 'POST', token: A.token, body: { csv: exact } });
  ok(exactPreview.status === 200 && exactPreview.body.counts.create === 2000, 'a 2 000-line file (about 100 kB) previews fully', exactPreview.body?.counts);

  console.log('\nImport: preview announces exactly what the import does');
  const mandatory = await api('/settings/training', { method: 'PUT', token: A.token, body: { mandatoryCourseIds: [course.id] } });
  ok(mandatory.status < 300, 'a mandatory course is configured', mandatory.body);
  const file = csv('email,first_name,last_name,department,groupes',
    `n1-${stamp}@example.com,Nina,Un,Finance,`,
    `n2-${stamp}@example.com,,,,`,
    `n3-${stamp}@example.com,Nono,,,Inconnu`,
    `${a1.email},Pam,Un,Achats,`,
    `${a2.email},,,,`,
    'pas-un-mail,X,Y,,',
    `n1-${stamp}@example.com,Doublon,Doublon,,`);
  const countBefore = count(A);
  const preview = await api('/employees/import/preview', { method: 'POST', token: A.token, body: { csv: file } });
  const pc = preview.body?.counts ?? {};
  ok(preview.status === 200 && pc.create === 3 && pc.update === 1 && pc.skip === 2 && pc.invalid === 1 && pc.toComplete === 2, 'counts: 3 new, 1 updated, 2 skipped (already here + file duplicate), 1 invalid, 2 to complete', pc);
  ok(count(A) === countBefore, 'the preview wrote nothing');
  ok(preview.body.invitations.assignments === 3 && preview.body.invitations.courses.length === 1, 'invitations: 3 new people × 1 mandatory course', preview.body?.invitations);
  ok(preview.body.invitations.emails === (preview.body.invitations.canSendEmail ? 3 : 0), 'e-mails announced only when a sender is configured');
  ok(preview.body.rows.map((r) => r.row).join() === '2,3,4,5,6,7,8', 'the report lists every line, in file order');
  ok(preview.body.rows.find((r) => r.row === 3).warnings[0].includes('prénom et nom manquants'), 'a line without names says its sheet will be to complete');

  const stale = await commitImport(A, { csv: file, expectedInvitations: 99 });
  ok(stale.status === 409 && /changé/.test(stale.text) && count(A) === countBefore, 'a confirmation that does not match the preview is refused before anything is written', stale.body);

  const done = await commitImport(A, { csv: file, expectedInvitations: preview.body.invitations.assignments });
  ok(done.status === 201 && done.body.successCount === 4 && done.body.failureCount === 1 && done.body.status === 'PARTIAL_FAILURE', 'confirmed import: 4 applied, only the unreadable line is a failure', done.body);
  ok(done.body.result.courseAssignments === 3, 'the report says how many course assignments were created', done.body?.result);
  ok(count(A) === countBefore + 3, '3 people were added');
  const n2 = (await api(`/employees?search=n2-${stamp}`, { token: A.token })).body.data[0];
  ok(n2?.firstName === '—' && n2?.lastName === '—', 'a person given without names is stored with the placeholder, to be completed');
  const a1After = (await api(`/employees/${a1.id}`, { token: A.token })).body;
  ok(a1After.department === 'Achats' && a1After.firstName === 'P1', "an existing person gets the file's department but keeps their names");

  const again = await commitImport(A, { csv: file });
  ok(again.status === 201 && again.body.status === 'PARTIAL_FAILURE' && again.body.result.counts.create === 0 && again.body.result.counts.skip === 6, 're-importing the same file adds nobody; "already here" is a skip, not a failure', again.body?.result?.counts);
  const onlyKnown = await commitImport(A, { csv: csv('email', a1.email, a2.email) });
  ok(onlyKnown.status === 201 && onlyKnown.body.status === 'COMPLETED' && onlyKnown.body.failureCount === 0 && onlyKnown.body.successCount === 0, 'a file of people who are all already here is COMPLETED with nothing to do', onlyKnown.body);

  console.log('\nImport: restoration keeps names, groups come from the file, and double submission is harmless');
  await api(`/employees/${a3.id}`, { method: 'DELETE', token: A.token });
  const group = (await api('/groups', { method: 'POST', token: A.token, body: { name: `Équipe ${stamp}` } })).body;
  const restoreFile = csv('email,first_name,last_name,groupes', `${a3.email},,,${group.name}`, `g-${stamp}@example.com,Gaby,Group,${group.name}|Inexistant`);
  const restorePreview = await api('/employees/import/preview', { method: 'POST', token: A.token, body: { csv: restoreFile } });
  ok(restorePreview.body.counts.restore === 1 && restorePreview.body.counts.create === 1, 'preview: one restoration, one creation');
  const [first, second] = await Promise.all([1, 2].map(() => commitImport(A, { csv: restoreFile })));
  const statuses = [first.status, second.status].sort();
  ok(statuses[0] === 201 && (statuses[1] === 201 || statuses[1] === 409), 'two simultaneous submissions: one succeeds, the other is a duplicate-free no-op or a clear 409', statuses);
  ok(sql(`select count(*) from employees where organization_id = '${A.id}' and email = 'g-${stamp}@example.com'`) === '1', 'the new person exists exactly once');
  const a3After = (await api(`/employees/${a3.id}`, { token: A.token })).body;
  ok(a3After.firstName === 'P3' && a3After.lastName === 'A' && a3After.status === 'ACTIVE', 'a restored person keeps their names when the file leaves them empty');
  const members = (await api(`/employees?groupId=${group.id}`, { token: A.token })).body.data.map((e) => e.email).sort();
  ok(members.join() === [a3.email, `g-${stamp}@example.com`].sort().join(), 'both are in the group named by the file; the unknown group was ignored', members);

  console.log('\nImport: the subscription cap is checked before anything is written');
  const billable = Number(sql(`select count(*) from employees where organization_id = '${A.id}' and status = 'ACTIVE' and deleted_at is null`));
  // A real cap, set the way the platform team does it (a contract), so the preview's resolver and the database trigger agree.
  const contract = await api(`/admin/commerce/organizations/${A.id}/billing`, { method: 'POST', token: adminToken, body: { mode: 'CONTRACT', plan: 'entreprise', employees: billable + 1, endsAt: new Date(Date.now() + 365 * 86_400_000).toISOString(), reason: 'Test du plafond' } });
  ok(contract.status < 300 && contract.body.resolved.seatLimit === billable + 1, `a contract caps the organisation at ${billable + 1}`, contract.body?.resolved);
  const capFile = csv('email', `cap1-${stamp}@example.com`, `cap2-${stamp}@example.com`, `cap3-${stamp}@example.com`);
  const capPreview = await api('/employees/import/preview', { method: 'POST', token: A.token, body: { csv: capFile } });
  ok(capPreview.body.seats.fits === false && capPreview.body.seats.adding === 3 && capPreview.body.seats.limit === billable + 1, 'the preview says it does not fit', capPreview.body?.seats);
  const beforeCap = count(A);
  const capped = await commitImport(A, { csv: capFile });
  ok(capped.status === 409 && count(A) === beforeCap, 'the import is refused as a whole (409) and nothing is written', capped.body);
  const withinCap = await api('/employees/import/preview', { method: 'POST', token: A.token, body: { csv: csv('email', `cap1-${stamp}@example.com`) } });
  ok(withinCap.body.seats.fits === true && withinCap.body.seats.afterImport === billable + 1, 'one more person still fits exactly at the cap', withinCap.body?.seats);

  console.log('\nFollow-up lists: a deactivated person is not "to chase", and cannot be chased');
  const assigned = await api('/training-assignments', { method: 'POST', token: A.token, body: { trainingId: course.id, employeeIds: [a2.id], sendEmail: false } });
  ok(assigned.status < 300 && assigned.body.created.length === 1, 'a course is assigned to a second person', assigned.body);
  sql(`update training_assignments set created_at = now() - interval '30 days' where organization_id = '${A.id}'`);
  const staleBefore = (await api('/training-reports/stale?days=14', { token: A.token })).body;
  ok(staleBefore.some((r) => r.employeeId === a2.id) && staleBefore.some((r) => r.employeeId === a1.id), 'both appear while active', staleBefore.map((r) => r.employeeName));
  await api(`/employees/${a2.id}`, { method: 'PATCH', token: A.token, body: { status: 'INACTIVE' } });
  const staleAfter = (await api('/training-reports/stale?days=14', { token: A.token })).body;
  ok(!staleAfter.some((r) => r.employeeId === a2.id) && staleAfter.some((r) => r.employeeId === a1.id), 'once deactivated, the person leaves the list');
  const resendInactive = await api(`/training-assignments/${assigned.body.created[0].assignmentId}/resend`, { method: 'POST', token: A.token });
  ok(resendInactive.status === 409, 'and a direct reminder to them is refused (409)', resendInactive.body);

  console.log('\nScoped members can only assign within their groups');
  const scopeGroup = (await api('/groups', { method: 'POST', token: A.token, body: { name: `Périmètre ${stamp}`, employeeIds: [a1.id] } })).body;
  const scopedToken = await createMember(A, { firstName: 'Sco', lastName: 'Pe', email: mail('scoped'), password: PASSWORD, role: 'ADMIN', scopedGroupIds: [scopeGroup.id] });
  const outside = await api('/training-assignments', { method: 'POST', token: scopedToken, body: { trainingId: course.id, employeeIds: [a3.id], sendEmail: false } });
  ok(outside.status === 400 || (outside.status < 300 && outside.body.created.length === 0), 'assigning to someone outside the scope creates nothing', outside.body);
  const everyone = await api('/training-assignments/preview', { method: 'POST', token: scopedToken, body: { trainingId: course.id, allEmployees: true } });
  ok(everyone.status < 300 && everyone.body.total === 1, '"everyone" means everyone in the scope (1 person)', everyone.body);
  // a3 holds the mandatory course since the import restored them: that assignment belongs to someone outside the scope.
  const a3AssignmentId = sql(`select id from training_assignments where organization_id = '${A.id}' and employee_id = '${a3.id}' limit 1`);
  ok(a3AssignmentId.length > 0, 'the out-of-scope person has an assignment to try on');
  const foreignResend = await api(`/training-assignments/${a3AssignmentId}/resend`, { method: 'POST', token: scopedToken });
  ok(foreignResend.status === 404, "resending another person's assignment, outside the scope, answers 404", foreignResend.body);
  ok((await api(`/training-assignments/${a3AssignmentId}`, { method: 'DELETE', token: scopedToken })).status === 404, 'so does removing it');
  ok((await api(`/training-assignments/${a3AssignmentId}/link`, { method: 'POST', token: scopedToken })).status === 404, 'and asking for a new link');
  ok((await api(`/training-assignments/${assigned.body.created[0].assignmentId}/resend`, { method: 'POST', token: B.token })).status === 404, "and org B cannot touch org A's assignments");
  void b1;
} catch (error) {
  failed += 1;
  console.error('\nSmoke aborted:', error);
} finally {
  let admin = null;
  const r = await api('/auth/admin/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } }).catch(() => null);
  if (r?.status < 300) admin = r.body;
  for (const org of orgs) {
    if (!org.id) continue;
    const login = await api('/auth/login', { method: 'POST', body: { email: org.email, password: PASSWORD } });
    if (login.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: login.body.accessToken, body: { confirmName: org.name, password: PASSWORD } });
    if (admin) ok((await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.accessToken })).status < 300, `cleanup: ${org.name} erased`);
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}
