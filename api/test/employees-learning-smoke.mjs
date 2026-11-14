#!/usr/bin/env node
// End-to-end checks of the Employees work queue (training situation, segments, reminders, deadlines, group progress, export) on the dev database,
// on TWO throw-away organisations (fake SMTP: nothing leaves the machine; erased in a `finally`, procedure of .claude/rules/api.md).
// Companion of employees-workqueue-smoke.mjs (imports, history permissions, scoped assignment).
//
// Usage: node test/employees-learning-smoke.mjs [API_URL]     (SMOKE_ADMIN_PASSWORD if the platform admin's password is not the seed's)

import { execFileSync } from 'node:child_process';

const API_URL = process.argv[2] ?? process.env.API_URL ?? 'http://localhost:3001/api/v1';
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';
const PASSWORD = 'Password123!';

let passed = 0;
let failed = 0;
const ok = (condition, message, detail) => { if (condition) { passed += 1; console.log(`  ✓ ${message}`); } else { failed += 1; console.error(`  ✗ ${message}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 500)); } };
async function api(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON (CSV) */ }
  return { status: response.status, body: json, text };
}
const sql = (query) => execFileSync('docker', ['exec', 'phishaware-postgres', 'psql', '-U', 'postgres', '-d', 'phishaware', '-At', '-c', query], { encoding: 'utf8' }).trim();

const stamp = Date.now();
const orgs = [
  { key: 'A', name: `File A ${stamp}`, email: `file-a-${stamp}@example.com`, id: null, token: null },
  { key: 'B', name: `File B ${stamp}`, email: `file-b-${stamp}@example.com`, id: null, token: null },
];
const [A, B] = orgs;
const mail = (n) => `${n}-${stamp}@example.com`;
const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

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
    sql(`update organizations set sending_hours = '{"days":[1,2,3,4,5,6,7],"start":0,"end":24}'::jsonb where id = '${org.id}'`);
  }
  const library = (await api('/trainings?limit=50', { token: A.token })).body?.data ?? [];
  const course = library.find((t) => t.status === 'PUBLISHED' && (!t.isPlatform || t.studio));
  if (!course) throw new Error('need one published, assignable course in the library');

  const mk = async (org, n, extra = {}) => (await api('/employees', { method: 'POST', token: org.token, body: { email: mail(`${org.key.toLowerCase()}-${n}`), firstName: `P${n}`, lastName: `Nom${n}`, ...extra } })).body;
  const group = (await api('/groups', { method: 'POST', token: A.token, body: { name: `Équipe ${stamp}` } })).body;
  const p = {};
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) p[n] = await mk(A, n, { department: n <= 4 ? (n % 2 ? 'Finance' : 'finance') : n === 5 ? 'Achats' : undefined, groupIds: n <= 4 ? [group.id] : [] });
  const b1 = await mk(B, 1, { department: 'Finance' });
  const assign = (token, ids, extra = {}) => api('/training-assignments', { method: 'POST', token, body: { trainingId: course.id, employeeIds: ids, sendEmail: false, ...extra } });

  console.log('Deadlines');
  ok((await assign(A.token, [p[6].id], { dueDate: day(-1) })).status === 400, 'a deadline already past is refused (400)');
  ok((await assign(A.token, [p[6].id], { dueDate: '2026-02-30' })).status === 400, 'a date that does not exist is refused');
  ok((await assign(A.token, [p[6].id], { dueDate: '15/12/2026' })).status === 400, 'a malformed date is refused');
  ok(sql(`select count(*) from training_assignments where organization_id = '${A.id}'`) === '0', 'and nothing was assigned by those attempts');
  const due = await assign(A.token, [p[1].id], { dueDate: day(5) });
  ok(due.status < 300 && due.body.created.length === 1 && due.body.dueAt, 'a future deadline is accepted and returned', due.body);
  const tz = sql(`select timezone from organizations where id = '${A.id}'`) || 'UTC';
  const stored = sql(`select to_char(due_at, 'YYYY-MM-DD"T"HH24:MI:SS') from training_assignments where employee_id = '${p[1].id}'`);
  const expected = new Date(due.body.dueAt).toISOString().slice(0, 19);
  ok(stored === expected, `the deadline is stored as the instant it ends in the organisation's zone (${tz}): ${stored}`);
  const local = new Intl.DateTimeFormat('fr-FR', { timeZone: tz, dateStyle: 'short', timeStyle: 'medium' }).format(new Date(due.body.dueAt));
  ok(local.endsWith('23:59:59'), `…which reads ${local} locally`);
  ok((await assign(A.token, [p[2].id, p[3].id, p[4].id, p[5].id])).status < 300, 'courses are assigned without a deadline');
  ok((await assign(A.token, [p[7].id], { dueDate: day(2) })).status < 300, 'and to a person who will be deactivated');
  // Age and shape the situations the way time and use would.
  sql(`update training_assignments set due_at = now() - interval '3 days' where employee_id in ('${p[1].id}', '${p[7].id}')`);
  sql(`update training_assignments set status = 'IN_PROGRESS', started_at = now() - interval '2 days' where employee_id = '${p[3].id}'`);
  sql(`update training_assignments set status = 'COMPLETED', started_at = now() - interval '5 days', completed_at = now() - interval '4 days' where employee_id = '${p[4].id}'`);
  sql(`update training_assignments set invite_status = 'FAILED', invite_error = 'Boîte pleine' where employee_id = '${p[5].id}'`);
  await api(`/employees/${p[7].id}`, { method: 'PATCH', token: A.token, body: { status: 'INACTIVE' } });
  await api(`/employees/${p[8].id}`, { method: 'DELETE', token: A.token });
  sql(`update employees set created_at = now() - interval '90 days' where id in ('${p[2].id}', '${p[3].id}')`);

  console.log('\nThe list carries the training situation');
  const list = await api('/employees?page=1&limit=50&include=learning', { token: A.token });
  const by = Object.fromEntries((list.body.items ?? []).map((e) => [e.email, e.learning]));
  const state = (n) => by[p[n].email]?.state;
  ok(list.status === 200 && list.body.learningAvailable === true, 'learning is available to the owner', list.body?.learningAvailable);
  ok(state(1) === 'OVERDUE' && by[p[1].email].overdue === 1, 'overdue course → OVERDUE');
  ok(state(2) === 'NEVER_STARTED', 'assigned, nothing started → NEVER_STARTED');
  ok(state(3) === 'IN_PROGRESS', 'one started → IN_PROGRESS');
  ok(state(4) === 'UP_TO_DATE' && by[p[4].email].completed === 1, 'everything completed → UP_TO_DATE');
  ok(state(5) === 'INVITE_FAILED', 'a lost invitation → INVITE_FAILED');
  ok(state(6) === 'NONE', 'nothing assigned → NONE');
  ok(by[p[3].email].lastActivityAt && by[p[6].email].lastActivityAt === null, 'last activity is the start/completion date, null when there is none');
  ok(list.body.items.length === 7 && !list.body.items.some((e) => e.id === p[8].id), 'the archived person is not in the live list');
  const plain = await api('/employees?page=1&limit=50', { token: A.token });
  ok(plain.body.items.every((e) => e.learning === undefined), 'without include=learning the list is exactly what it always was');
  const legacy = await api('/employees', { token: A.token });
  ok(Array.isArray(legacy.body.data) && legacy.body.meta && legacy.body.data.length === 7 && legacy.body.data.every((e) => e.learning === undefined), 'the historical shape of GET /employees (data + meta, everyone) is unchanged');
  ok((await api('/employees?status=ACTIVE', { token: A.token })).body.data.length === 6, 'and ?status=ACTIVE still narrows it to active people');

  console.log('\nSegments');
  const seg = await api('/employees/segments', { token: A.token });
  const c = seg.body?.counts ?? {};
  ok(seg.status === 200 && seg.body.training === true, 'counters answer');
  ok(c.overdue === 1 && c.never_started === 3 && c.invite_failed === 1, 'training counters: 1 overdue (the deactivated one is not counted), 3 never started (p1, p2, p5: a segment says nothing was ever started, whatever else is true), 1 lost invitation', c);
  ok(c.no_group === 2 && c.arrived === 4 && c.incomplete === 0, 'directory counters: 2 without group (p5, p6; the deactivated and the archived are out), 4 arrived (the two aged ones, the deactivated and the archived are out)', c);
  const ids = async (segment, extra = '') => (await api(`/employees/ids?segment=${segment}${extra}`, { token: A.token })).body.ids;
  const listed = async (segment) => (await api(`/employees?page=1&limit=50&segment=${segment}`, { token: A.token })).body;
  for (const [segment, expectedCount] of Object.entries(c)) {
    const l = await listed(segment);
    ok(l.total === expectedCount && (await ids(segment)).length === expectedCount, `segment ${segment}: the list, the ids and the counter all say ${expectedCount}`, { total: l.total });
  }
  ok((await ids('overdue'))[0] === p[1].id, 'the overdue segment is exactly p1');
  ok(!(await ids('no_group')).includes(p[7].id) && !(await ids('overdue')).includes(p[7].id), 'a deactivated person is in no segment');
  ok((await api(`/employees?page=1&limit=50&segment=overdue&status=ARCHIVED`, { token: A.token })).body.total === 0, 'a segment never shows the archive');
  const filtered = await api(`/employees/segments?groupId=${group.id}`, { token: A.token });
  ok(filtered.body.counts.overdue === 1 && filtered.body.counts.no_group === 0 && filtered.body.counts.never_started === 2 && filtered.body.counts.invite_failed === 0, 'counters follow the group filter (p1..p4: p1 and p2 never started, nobody without group)', filtered.body.counts);
  const dept = await api('/employees/segments?department=achats', { token: A.token });
  ok(dept.body.counts.invite_failed === 1 && dept.body.counts.overdue === 0, 'and the department filter (Achats = p5 only)', dept.body.counts);

  console.log('\n"À compléter"');
  const nameless = (await api('/employees/import', { method: 'POST', token: A.token, body: { csv: `email\n${mail('sansnom')}` } })).body;
  ok(nameless.status === 'COMPLETED', 'a person is imported without a name');
  ok((await api('/employees/segments', { token: A.token })).body.counts.incomplete === 1, 'one person to complete (the missing department does not count while no department group exists)');
  await api('/groups/from-departments', { method: 'POST', token: A.token, body: { departments: ['Finance'] } });
  const incompleteIds = await ids('incomplete');
  ok(incompleteIds.length === 1 + 3 + 0 || incompleteIds.length >= 2, `once the organisation uses departments, people without one are listed too (${incompleteIds.length})`);

  console.log('\nFilters and sorts');
  const finance = await api('/employees?page=1&limit=50&department=FINANCE', { token: A.token });
  ok(finance.body.total === 4, 'the department filter ignores case (Finance + finance → 4)');
  ok((await api('/employees?page=1&limit=50&department=none', { token: A.token })).body.items.every((e) => !e.department), '"none" lists people without a department');
  const desc = (await api('/employees?page=1&limit=50&sort=name_desc', { token: A.token })).body.items.map((e) => e.lastName);
  ok(desc.join() === [...desc].sort().reverse().join(), 'sort name_desc');
  const bydept = (await api('/employees?page=1&limit=50&sort=department', { token: A.token })).body.items.map((e) => e.department);
  ok(bydept.at(-1) === null && bydept[0] !== null, 'sort department puts people without one last');
  const late = (await api('/employees?page=1&limit=50&sort=overdue&include=learning', { token: A.token })).body.items;
  ok(late[0].id === p[1].id, 'sort overdue puts the late one first');
  const without = await api('/groups', { token: A.token });
  void without;
  const noGroup = await api('/employees?page=1&limit=50&groupId=none', { token: A.token });
  ok(noGroup.body.total >= 3, '"Sans groupe" is available from the list');
  const departments = (await api('/employees/departments', { token: A.token })).body;
  ok(departments.length === 2 && departments.find((d) => d.department.toLowerCase() === 'finance')?.count === 4, 'the department choices merge Finance / finance', departments);

  console.log('\nA member who cannot read training');
  const noTraining = await createMember(A, { firstName: 'Sans', lastName: 'Formation', email: mail('notraining'), password: PASSWORD, role: 'ANALYST', permissionRevokes: ['training.view'] });
  const nt = await api('/employees?page=1&limit=50&include=learning&sort=overdue', { token: noTraining });
  ok(nt.status === 200 && nt.body.learningAvailable === false && nt.body.items.every((e) => e.learning === undefined), 'no learning data, and the flag says so');
  const ntSeg = await api('/employees/segments', { token: noTraining });
  ok(ntSeg.body.training === false && ntSeg.body.counts.overdue === null && ntSeg.body.counts.never_started === null && ntSeg.body.counts.invite_failed === null && ntSeg.body.counts.no_group === 3, 'training counters are null (not zero); directory counters still work', ntSeg.body);
  ok((await api('/employees?page=1&limit=50&segment=overdue', { token: noTraining })).status === 403, 'a training segment is refused (403)');
  ok((await api('/employees/ids?segment=never_started', { token: noTraining })).status === 403, 'also for the ids of a global selection');
  ok((await api(`/employees/${p[1].id}/trainings`, { token: noTraining })).status === 403, 'and for the Formations tab');
  ok((await api('/training-assignments/remind', { method: 'POST', token: noTraining, body: { employeeIds: [p[1].id], dryRun: true } })).status === 403, 'and for reminders');
  ok((await api('/employees?page=1&limit=50&segment=no_group', { token: noTraining })).status === 200, 'directory segments stay available');

  console.log('\nThe profile\'s Formations tab');
  const tr = await api(`/employees/${p[1].id}/trainings`, { token: A.token });
  const line = tr.body?.items?.[0];
  ok(tr.status === 200 && tr.body.summary.state === 'OVERDUE' && line?.status === 'OVERDUE' && line.overdueDays >= 3 && line.origin.kind === 'MANUAL' && line.dueAt && line.assignedAt, 'overdue course with deadline, assignment date and origin', tr.body);
  const tr5 = await api(`/employees/${p[5].id}/trainings`, { token: A.token });
  ok(tr5.body.items[0].status === 'INVITE_FAILED' && tr5.body.items[0].invite.error === 'Boîte pleine', 'a lost invitation carries its short reason');
  const tr4 = await api(`/employees/${p[4].id}/trainings`, { token: A.token });
  ok(tr4.body.items[0].status === 'COMPLETED' && tr4.body.items[0].completedAt && tr4.body.summary.state === 'UP_TO_DATE', 'a completed course');
  ok((await api(`/employees/${p[8].id}/trainings`, { token: A.token })).status === 404, 'an archived person has no profile (404)');

  console.log('\nReminders');
  const dry = await api('/training-assignments/remind', { method: 'POST', token: A.token, body: { employeeIds: [p[1].id, p[2].id, p[3].id, p[4].id, p[5].id, p[6].id, p[7].id], dryRun: true } });
  const reasons = Object.fromEntries((dry.body.skipped ?? []).map((s) => [s.employeeId, s.reason]));
  ok(dry.status === 200 && dry.body.dryRun === true && dry.body.people === 4 && dry.body.assignments === 4, 'dry run: 4 people / 4 reminders (p1, p2, p3, p5)', dry.body);
  ok(reasons[p[4].id] === 'NOTHING_TO_DO' && reasons[p[6].id] === 'NOTHING_TO_DO' && reasons[p[7].id] === 'INACTIVE', 'skipped with a stated reason: finished, nothing assigned, deactivated', reasons);
  ok(sql(`select count(*) from training_assignments where organization_id = '${A.id}' and reminder_sent_at is not null`) === '0', 'a dry run sends and records nothing');
  sql(`update employees set reminders_enabled = false where id = '${p[2].id}'`);
  const dry2 = await api('/training-assignments/remind', { method: 'POST', token: A.token, body: { employeeIds: [p[2].id], dryRun: true } });
  ok(dry2.body.skipped[0]?.reason === 'OPTED_OUT' && dry2.body.people === 0, 'someone who switched reminders off is respected');
  sql(`update employees set reminders_enabled = true where id = '${p[2].id}'`);
  const sender = (await api('/training-assignments/email-status', { token: A.token })).body;
  const real = await api('/training-assignments/remind', { method: 'POST', token: A.token, body: { employeeIds: [p[1].id, p[3].id] } });
  if (sender.canSend) {
    ok(real.status === 200 && real.body.dryRun === false && real.body.people === 2 && real.body.assignments === 2, 'a real reminder is sent to the 2 people picked', real.body);
    ok(sql(`select count(*) from training_assignments where organization_id = '${A.id}' and reminder_sent_at is not null`) === '2', 'and recorded on exactly those 2 assignments');
    const again = await api('/training-assignments/remind', { method: 'POST', token: A.token, body: { employeeIds: [p[1].id, p[3].id] } });
    ok(again.body.people === 0 && again.body.skipped.every((s) => s.reason === 'RECENT'), 'a second reminder the same day is refused ("RECENT"), nobody is nagged twice', again.body);
  } else {
    ok(real.status === 409 && /serveur d.envoi/.test(real.text), 'without a sender, a real reminder is refused (409) and says why', real.body);
  }
  ok((await api('/training-assignments/remind', { method: 'POST', token: A.token, body: { employeeIds: [] } })).status === 400, 'an empty selection is a 400');
  ok((await api('/training-assignments/remind', { method: 'POST', token: A.token, body: { employeeIds: ['nope'] } })).status === 400, 'a malformed id is a 400');
  ok((await api('/training-assignments/remind', { method: 'POST', token: A.token, body: { employeeIds: [p[8].id], dryRun: true } })).status === 404, 'an archived person cannot be reminded (404)');

  console.log('\nGroup progress');
  const prog = await api(`/groups/${group.id}/progress`, { token: A.token });
  ok(prog.status === 200 && prog.body.people.total === 4 && prog.body.people.overdue === 1 && prog.body.people.upToDate === 1 && prog.body.people.inProgress === 1 && prog.body.people.neverStarted === 1 && prog.body.completionRate === 25, 'p1..p4: 1 overdue, 1 up to date, 1 in progress, 1 never started; 1 course of 4 completed = 25 %', prog.body);
  ok((await api(`/groups/${group.id}/progress`, { token: noTraining })).status === 403, 'group progress needs training.view');
  ok((await api(`/groups/${group.id}/progress`, { token: B.token })).status === 404, "org B cannot read org A's group progress");
  ok((await api('/groups/not-a-uuid/progress', { token: A.token })).status === 400, 'a malformed group id is a 400');

  console.log('\nExport');
  const csvFull = await api('/employees/export.csv', { token: A.token });
  const header = csvFull.text.split('\r\n')[0];
  ok(header.includes('Formations en retard') && header.includes('Dernière activité') && header.includes('Prochaine échéance'), 'the export carries the training columns for a reader of training', header);
  const row1 = csvFull.text.split('\r\n').find((l) => l.includes(p[1].email)).split(',');
  ok(row1[7] === '1' && row1[8] === '0' && row1[9] === '1', 'p1: 1 assigned, 0 completed, 1 overdue', row1);
  const viewer = await createMember(A, { firstName: 'Ex', lastName: 'Porteur', email: mail('exporter'), password: PASSWORD, role: 'ANALYST', permissionGrants: ['employees.export'], permissionRevokes: ['training.view'] });
  const csvPlain = await api('/employees/export.csv', { token: viewer });
  ok(csvPlain.status === 200 && !csvPlain.text.includes('Formations') && csvPlain.text.split('\r\n')[0].split(',').length === 7, 'without training.view the export keeps its seven directory columns');
  const csvSegment = await api('/employees/export.csv?segment=overdue', { token: A.token });
  ok(csvSegment.text.split('\r\n').length === 2 && csvSegment.text.includes(p[1].email), 'an export follows the segment: only the overdue person');
  const csvArchive = await api('/employees/export.csv?status=ARCHIVED', { token: A.token });
  ok(csvArchive.text.includes('Archivé') && csvArchive.text.includes(p[8].email), 'the archive exports as archived');

  console.log('\nScope: a member limited to a group');
  const scopeGroup = (await api('/groups', { method: 'POST', token: A.token, body: { name: `Périmètre ${stamp}`, employeeIds: [p[1].id, p[3].id] } })).body;
  const scoped = await createMember(A, { firstName: 'Sco', lastName: 'Pé', email: mail('scoped'), password: PASSWORD, role: 'ADMIN', scopedGroupIds: [scopeGroup.id] });
  const sSeg = (await api('/employees/segments', { token: scoped })).body.counts;
  ok(sSeg.overdue === 1 && sSeg.never_started === 1 && sSeg.invite_failed === 0, 'counters only see the scope (p1 overdue and never started, p3 in progress; p2 and p5 are outside)', sSeg);
  ok((await api('/employees?page=1&limit=50&include=learning', { token: scoped })).body.total === 2, 'the list only holds the two people of the scope');
  ok((await api(`/employees/${p[2].id}/trainings`, { token: scoped })).status === 404, 'the Formations tab of someone outside the scope is a 404');
  ok((await api('/training-assignments/remind', { method: 'POST', token: scoped, body: { employeeIds: [p[1].id, p[2].id], dryRun: true } })).status === 404, 'a reminder naming someone outside the scope is refused as a whole (404)');
  const inside = await api('/training-assignments/remind', { method: 'POST', token: scoped, body: { employeeIds: [p[1].id, p[3].id], dryRun: true } });
  ok(inside.status === 200 && inside.body.skipped.length + inside.body.people === 2, 'and answers for the two people inside it', inside.body);
  ok((await api('/employees/departments', { token: scoped })).body.length === 1, 'department choices come from the scope only');
  const sCsv = await api('/employees/export.csv', { token: scoped });
  ok(sCsv.text.split('\r\n').length === 3 && !sCsv.text.includes(p[2].email), 'the export is limited to the scope');
  const sAssign = await assign(scoped, [p[2].id]);
  ok(sAssign.status === 400 || (sAssign.status < 300 && sAssign.body.created.length === 0), 'assigning outside the scope creates nothing');

  console.log('\nTenant isolation');
  ok((await api('/employees/segments', { token: B.token })).body.counts.overdue === 0, "org B's counters are its own");
  ok((await api('/employees?page=1&limit=50&segment=overdue', { token: B.token })).body.total === 0, 'and its segments hold none of org A');
  ok((await api(`/employees/${p[1].id}/trainings`, { token: B.token })).status === 404, "org B cannot read org A's Formations tab");
  ok((await api('/training-assignments/remind', { method: 'POST', token: B.token, body: { employeeIds: [p[1].id], dryRun: true } })).status === 404, 'nor remind org A people');
  ok((await api(`/employees?page=1&limit=50&groupId=${group.id}`, { token: B.token })).body.total === 0, "a group id of org A matches nobody in org B's list");
  ok((await api(`/employees/ids?groupId=${group.id}&department=Finance`, { token: B.token })).body.ids.length === 0, '…nor in the ids of a global selection');
  void b1;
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
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}
