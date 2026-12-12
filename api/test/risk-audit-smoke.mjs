#!/usr/bin/env node
// Audit of the Risque humain module (2026-12-10): end-to-end checks of the defects found by the audit and of the guarantees around them, on the dev database,
// with two throw-away organisations (fake SMTP: nothing leaves the machine; both erased in a `finally`, procedure of .claude/rules/api.md).
//
//   F1  a member limited to some groups read the named list of interventions of the whole organisation (/risk/interventions — route removed since)
//   F2  … and the named list of people found in a data breach                                                    (/exposure/employees)
//   F3  … and, through the Action Center, exact small counts of people outside their groups                       (/risk/action-center)
//   F5  a course taken back from someone (unassign) leaves a « Formation assignée » intervention behind for ever   (risk_interventions)
//   +   tenant isolation, input validation and the rules that must not move.
//
// The data-breach rows are written straight into the dev database (employee_exposure_checks): monitoring is NEVER switched on, so no address is ever sent to
// the outside provider. Usage: node test/risk-audit-smoke.mjs [API_URL]

import { execFileSync } from 'node:child_process';

const API_URL = process.argv[2] ?? process.env.API_URL ?? 'http://localhost:3001/api/v1';
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';
const PASSWORD = 'password123';

let passed = 0;
let failed = 0;
const ok = (condition, message) => { if (condition) { passed += 1; console.log(`  ✓ ${message}`); } else { failed += 1; console.error(`  ✗ ${message}`); } };
async function api(path, { method = 'GET', body, token } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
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
const sql = (statement) => execFileSync('docker', ['exec', '-i', 'phishaware-postgres', 'sh', '-c', 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'], { input: statement }).toString().trim();
const uuid = (value) => { if (!/^[0-9a-f-]{36}$/.test(value ?? '')) throw new Error(`unexpected id: ${value}`); return value; };

const stamp = Date.now();
const orgs = [];

async function signup(label) {
  const org = { name: `Risk audit ${label} ${stamp}`, email: `risk-audit-${label}-${stamp}@example.com`, id: null };
  orgs.push(org);
  const s = await api('/auth/signup', { method: 'POST', body: { name: `Owner ${label}`, organizationName: org.name, email: org.email, password: PASSWORD } });
  if (s.status >= 300) throw new Error(`signup ${label}: ${s.status} ${s.text}`);
  org.id = uuid(s.body.user.tenantId);
  return { org, T: s.body.accessToken };
}

async function publishedCourse(T, title) {
  const t = (await api('/trainings', { method: 'POST', token: T, body: { title, category: 'Audit' } })).body;
  const c = await api(`/trainings/${t.id}/content`, { token: T });
  await api(`/trainings/${t.id}/content`, { method: 'PATCH', token: T, body: { revision: c.body.revision, content: { version: 1, objectives: [], sections: [{ id: 'sec', title: '', items: [{ id: 's1', type: 'SLIDE', title: 'Bienvenue', content: '<p>Texte</p>' }] }] } } });
  await api(`/trainings/${t.id}/publish`, { method: 'POST', token: T });
  return t;
}

// The API reloads itself after a change of api/src (nest --watch): wait until it answers twice in a row before creating anything.
const healthy = async () => (await fetch(`${API_URL}/health`).then((r) => r.status === 200).catch(() => false));
if (!(await waitFor(async () => (await healthy()) && (await sleep(3000), await healthy()), 120_000))) { console.error('the API does not answer'); process.exit(1); }

try {
  const { org: orgA, T } = await signup('A');
  const { org: orgB, T: TB } = await signup('B');

  // Eight people in A: group « Scope » = p0, p1, p2 (what the limited administrator may see); « Others » = p3 … p7.
  const people = [];
  for (let n = 0; n < 8; n += 1) people.push((await api('/employees', { method: 'POST', token: T, body: { email: `ra${n}-${stamp}@example.com`, firstName: `Ra${n}`, lastName: 'Audit' } })).body);
  const scope = (await api('/groups', { method: 'POST', token: T, body: { name: `Scope ${stamp}`, employeeIds: people.slice(0, 3).map((p) => p.id) } })).body;
  const others = (await api('/groups', { method: 'POST', token: T, body: { name: `Others ${stamp}`, employeeIds: people.slice(3).map((p) => p.id) } })).body;

  // Courses: p0 (in scope) and p4 (outside) get one — they become interventions; p5 gets one that will be taken back (F5).
  const course = await publishedCourse(T, `Cours audit ${stamp}`);
  const assigned = (await api('/training-assignments', { method: 'POST', token: T, body: { trainingId: course.id, employeeIds: [people[0].id, people[4].id, people[5].id], sendEmail: false } })).body.created;
  const assignmentOf = (employeeId) => assigned.find((a) => a.employeeId === employeeId).assignmentId;

  // One real campaign to the eight (fake SMTP); p0, p3 and p4 click.
  const scenarios = (await api('/scenarios', { token: T })).body;
  const campaign = (await api('/campaigns', { method: 'POST', token: T, body: { name: `Audit risque ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0]?.id, employeeIds: people.map((p) => p.id) } })).body;
  const launch = (await api(`/campaigns/${campaign.id}/launch`, { method: 'POST', token: T })).body;
  const recipients = (await api(`/campaigns/${campaign.id}/report/recipients`, { token: T })).body.items;
  const urlOf = (employeeId) => launch._devTrackingUrls.find((u) => u.recipientId === recipients.find((r) => r.employeeId === employeeId)?.recipientId)?.trackingUrl;
  ok(Boolean(await waitFor(async () => (await api(`/campaigns/${campaign.id}`, { token: T })).body.status === 'COMPLETED', 90_000)), 'setup: the campaign completes (fake SMTP)');
  for (const p of [people[0], people[3], people[4]]) await fetch(urlOf(p.id), { redirect: 'manual' });

  // Three recalculations a minute at most (throttle): a run that follows another one closely may have to wait for the window.
  let recalc = await api('/risk/recalculate', { method: 'POST', token: T });
  if (recalc.status === 429) { await sleep(61_000); recalc = await api('/risk/recalculate', { method: 'POST', token: T }); }
  ok(recalc.status < 300, 'setup: a recalculation is accepted');
  const measured = await waitFor(async () => { const r = await api(`/risk/employees/${people[4].id}`, { token: T }); return r.body?.current?.score !== null && r.body?.current?.score !== undefined ? r.body : null; }, 90_000);
  ok(Boolean(measured), 'setup: the people are measured');
  await sleep(3000);

  // Two people found in a data breach (written in the database only — monitoring stays off, nothing is sent anywhere).
  for (const p of [people[0], people[4]]) {
    sql(`insert into employee_exposure_checks (organization_id, employee_id, email_hash, status, breach_count, level, services, passwords, checked_at) values ('${uuid(orgA.id)}', '${uuid(p.id)}', repeat('a', 64), 'CHECKED', 2, 'HIGH', '["ServiceX"]', '{"plainText":0}', now());`);
  }

  // An administrator limited to the « Scope » group.
  const invited = await api('/users/invitations', { method: 'POST', token: T, body: { emails: [`ra-scoped-${stamp}@example.com`], role: 'ADMIN', permissionRevokes: [], scopedGroupIds: [scope.id] } });
  const link = invited.body?.results?.[0]?._devAcceptUrl;
  const accepted = link ? await api(`/public/invitations/${new URL(link).searchParams.get('token')}/accept`, { method: 'POST', body: { firstName: 'Scoped', lastName: 'Admin', password: PASSWORD } }) : { status: 500, text: invited.text };
  ok(accepted.status < 300, `setup: an ADMIN limited to one group is created (${accepted.status})`);
  const S = (await api('/auth/login', { method: 'POST', body: { email: `ra-scoped-${stamp}@example.com`, password: PASSWORD } })).body?.accessToken;
  const inScope = new Set(people.slice(0, 3).map((p) => p.id));

  console.log('\nGroup scope (a member limited to some groups)');
  const scopedList = await api('/risk/employees?limit=100', { token: S });
  ok(scopedList.status === 200 && scopedList.body.items.length === 3 && scopedList.body.items.every((i) => inScope.has(i.employeeId)), 'regression: the people list holds only the people of their groups');
  ok((await api(`/risk/employees/${people[4].id}`, { token: S })).status === 404, 'regression: the profile of someone outside their groups answers 404');

  // F1: the named list of interventions (GET /risk/interventions) was read across groups; no screen used it, so it was removed (2026-12-10).
  ok((await api('/risk/interventions', { token: S })).status === 404 && (await api('/risk/interventions', { token: T })).status === 404, 'F1: the named list of interventions no longer exists, for anyone');
  ok(((await api(`/risk/employees/${people[0].id}`, { token: S })).body.interventions ?? []).length === 1, 'F1: the limited member still sees the intervention of p0 (in their group) on its profile');
  ok(scopedList.body.limitedToGroups === true && (await api('/risk/employees?limit=1', { token: T })).body.limitedToGroups === false, 'the people list says when it is limited to the reader\'s groups');

  const ownerExposure = (await api('/exposure/employees', { token: T })).body;
  ok(ownerExposure.total === 2, `setup: the owner sees the two people found in a breach (${ownerExposure.total})`);
  const scopedExposure = await api('/exposure/employees', { token: S });
  ok(scopedExposure.body.limitedToGroups === true && ownerExposure.limitedToGroups === false, 'the breach list says when it is limited to the reader\'s groups');
  ok(scopedExposure.status === 200 && scopedExposure.body.total === 1 && scopedExposure.body.items.length === 1 && scopedExposure.body.items[0].employeeId === people[0].id, `F2: the breach list of the limited member holds only p0 (total ${scopedExposure.body?.total})`);

  const ownerCenter = (await api('/risk/action-center', { token: T })).body;
  const smallItems = ownerCenter.items.filter((i) => i.source !== 'ORGANIZATION' && i.affected !== null && i.affected > 0 && (i.affected < 5 || i.population - i.affected < 5));
  ok(smallItems.length > 0, `setup: the owner (whole organisation) sees exact small counts (${smallItems.map((i) => `${i.code}=${i.affected}`).join(', ')})`);
  const scopedCenter = (await api('/risk/action-center', { token: S })).body;
  const leaked = smallItems.filter((i) => scopedCenter.items.find((s) => s.code === i.code)?.affected === i.affected);
  ok(leaked.length === 0, `F3: the limited member does not get those exact small counts about people outside their groups (${leaked.map((i) => i.code).join(', ') || 'none'})`);
  ok(scopedCenter.items.some((i) => i.reviewHref), 'F3: … and keeps the way to their own people (« Voir les personnes »)');

  console.log('\nA course taken back leaves no intervention behind (F5)');
  const withdrawn = assignmentOf(people[5].id);
  ok(sql(`select count(*) from risk_interventions where organization_id = '${uuid(orgA.id)}' and source = 'TRAINING_ASSIGNMENT' and source_id = '${uuid(withdrawn)}';`) === '1', 'setup: the assignment of p5 is mirrored as an intervention');
  const unassign = await api(`/training-assignments/${withdrawn}`, { method: 'DELETE', token: T });
  ok(unassign.status < 300, `setup: the course is taken back (${unassign.status})`);
  ok(sql(`select count(*) from risk_interventions where organization_id = '${uuid(orgA.id)}' and source = 'TRAINING_ASSIGNMENT' and source_id = '${uuid(withdrawn)}';`) === '0', 'F5: its intervention is gone with it');
  ok(((await api(`/risk/employees/${people[5].id}`, { token: T })).body.interventions ?? []).length === 0, 'F5: p5 no longer has an intervention on their profile');
  ok(sql(`select count(*) from risk_interventions where organization_id = '${uuid(orgA.id)}' and source = 'TRAINING_ASSIGNMENT' and source_id = '${uuid(assignmentOf(people[0].id))}';`) === '1', 'F5: the other interventions are untouched');

  console.log('\nMeasured interventions: all counted, nobody removed, no single result on the curve (F6, F7, F8)');
  // Outcomes are measured by the engine 30 days after a course — too long for a test: written here as they would be (synthetic source, erased with the org).
  // 56 outcomes on one day (7 people × 8), and ONE outcome, of p7, on another day.
  const A = uuid(orgA.id);
  const ids = people.slice(0, 7).map((p) => `'${uuid(p.id)}'`).join(',');
  const busyDay = sql(`select to_char(now() - interval '3 days', 'YYYY-MM-DD');`);
  const soloDay = sql(`select to_char(now() - interval '5 days', 'YYYY-MM-DD');`);
  // First ONE outcome alone (F8 on its own, before anything else could hide it), then the 56 of the busy day (F7).
  sql(`insert into risk_interventions (organization_id, employee_id, type, source, source_id, status, started_at, completed_at, metadata)
       values ('${A}', '${uuid(people[7].id)}', 'TRAINING', 'AUDIT_SOLO', gen_random_uuid(), 'COMPLETED', now() - interval '60 days', now() - interval '40 days', '{}');
       insert into risk_intervention_outcomes (organization_id, employee_id, intervention_id, before_score, after_score, risk_reduction, risk_reduction_percent, measurement_window_days, confidence, significance, calculation_version, measured_at)
       select organization_id, employee_id, id, 70, 40, 30, 43, 30, 80, 'SIGNIFICANT', 'HRM_V1', date_trunc('day', now() - interval '5 days') + interval '12 hours' from risk_interventions where organization_id = '${A}' and source = 'AUDIT_SOLO';`);
  await api('/risk/recalculate', { method: 'POST', token: T }); // clears the cached overview
  await sleep(8000);
  const soloCurve = (await api('/risk/overview?period=90d', { token: T })).body;
  ok(soloCurve.suppressed === false, 'setup: the organisation overview is shown (8 measured people)');
  ok(!(soloCurve.markers ?? []).some((m) => m.type === 'INTERVENTION' && m.date === soloDay), `F8: the day with ONE measured intervention is not drawn on the organisation curve (it would be that person's result) (${(soloCurve.markers ?? []).filter((m) => m.type === 'INTERVENTION').map((m) => m.label).join(' | ') || 'no marker'})`);
  sql(`insert into risk_interventions (organization_id, employee_id, type, source, source_id, status, started_at, completed_at, metadata)
       select '${A}', e.id, 'TRAINING', 'AUDIT_TEST', gen_random_uuid(), 'COMPLETED', now() - interval '60 days', now() - interval '40 days', '{}' from employees e cross join generate_series(1, 8) g where e.id in (${ids});
       insert into risk_intervention_outcomes (organization_id, employee_id, intervention_id, before_score, after_score, risk_reduction, risk_reduction_percent, measurement_window_days, confidence, significance, calculation_version, measured_at)
       select organization_id, employee_id, id, 50, 40, 10, 20, 30, 80, 'SIGNIFICANT', 'HRM_V1', date_trunc('day', now() - interval '3 days') + interval '12 hours' from risk_interventions where organization_id = '${A}' and source = 'AUDIT_TEST';`);
  await api('/risk/recalculate', { method: 'POST', token: T });
  await sleep(8000);
  const curve = (await api('/risk/overview?period=90d', { token: T })).body;
  const busy = (curve.markers ?? []).find((m) => m.type === 'INTERVENTION' && m.date === busyDay);
  ok(busy && /^56 intervention\(s\) mesurée\(s\), −10 pts en moyenne$/.test(busy.label), `F7: the day with 56 measured interventions counts all 56 (${busy?.label ?? 'no marker'})`);
  const casesBefore = (await api('/risk/action-center', { token: T })).body.effects.cases;
  ok(casesBefore === 57, `setup: 57 measured interventions (${casesBefore})`);
  ok((await api(`/employees/${people[7].id}`, { method: 'DELETE', token: T })).status < 300, 'setup: p7 is removed from the organisation (soft delete)');
  const effects = (await api('/risk/action-center', { token: T })).body.effects;
  ok(effects.cases === 56, `F6: the observed effects of the Action Center count 56 cases (${effects.cases})`);

  console.log('\nTenant isolation (organisation B against A)');
  const bEmployee = (await api('/employees', { method: 'POST', token: TB, body: { email: `rb-${stamp}@example.com`, firstName: 'Rb', lastName: 'Other' } })).body;
  const bGroup = (await api('/groups', { method: 'POST', token: TB, body: { name: `B group ${stamp}`, employeeIds: [bEmployee.id] } })).body;
  ok((await api(`/risk/employees/${bEmployee.id}`, { token: T })).status === 404, 'a person of B, read from A: 404');
  ok((await api(`/risk/groups/${bGroup.id}`, { token: T })).status === 404, 'a group of B, read from A: 404');
  ok((await api(`/risk/overview?groupId=${bGroup.id}`, { token: T })).status === 404, 'the overview scoped to a group of B: 404');
  ok((await api(`/risk/export.csv?groupId=${bGroup.id}`, { token: T })).status === 404, 'the direction report of a group of B: 404');
  ok((await api(`/risk/employees?groupId=${bGroup.id}`, { token: T })).status === 404, 'the people list filtered on a group of B: 404');
  const aRec = sql(`select id from risk_recommendations where organization_id = '${uuid(orgA.id)}' and status = 'OPEN' limit 1;`);
  if (aRec) ok((await api(`/risk/recommendations/${aRec}/dismiss`, { method: 'POST', token: TB })).status === 404, 'B cannot set aside a finding of A: 404');
  ok((await api('/exposure/employees', { token: TB })).body.total === 0, 'the breach list of B holds nobody of A');
  ok(!JSON.stringify((await api('/risk/action-center', { token: TB })).body).includes(orgA.id), 'the Action Center of B says nothing of A');

  console.log('\nInput validation');
  ok((await api('/risk/overview?groupId=not-a-uuid', { token: T })).status === 400, 'a malformed groupId: 400');
  ok((await api('/risk/employees/1%27%20or%201=1--', { token: T })).status === 400, 'an injected employee id: 400');
  ok((await api('/risk/overview?period=999d', { token: T })).body?.period === '90d', 'an unknown period falls back to 90 days');
  for (const query of ['search=%25', 'search=%27%3B%20drop%20table%20employees%3B--', 'limit=100000', 'page=-3', 'sort=__proto__', 'level=ANY', 'rule=lower', 'rule=%27x']) {
    const r = await api(`/risk/employees?${query}`, { token: T });
    ok(r.status === 200 && (r.body.limit ?? 0) <= 100 && (r.body.page ?? 1) >= 1, `people list « ${decodeURIComponent(query)} »: answers 200 within bounds`);
  }
  ok((await api('/risk/recommendations/not-a-uuid/dismiss', { method: 'POST', token: T })).status === 400, 'dismissing a malformed id: 400');
  ok((await api(`/risk/recommendations/${'0'.repeat(8)}-0000-0000-0000-${'0'.repeat(12)}/dismiss`, { method: 'POST', token: T })).status === 404, 'dismissing an unknown finding: 404');

  console.log('\nNo client-supplied score or organisation is taken into account');
  const before = (await api(`/risk/employees/${people[0].id}`, { token: T })).body.current.score;
  for (const body of [{ score: 0 }, { organizationId: orgB.id, score: 0 }]) await api('/risk/recalculate', { method: 'POST', token: T, body });
  await sleep(6000);
  ok((await api(`/risk/employees/${people[0].id}`, { token: T })).body.current.score === before, 'a « score » sent with a recalculation changes nothing');
  ok(sql(`select count(*) from risk_snapshots where organization_id = '${uuid(orgB.id)}';`) === '0' || sql(`select count(*) from risk_snapshots where organization_id = '${uuid(orgB.id)}' and employee_id = '${uuid(people[0].id)}';`) === '0', 'an organizationId sent by A never writes into B');

  console.log('\nThe « À renforcer » filter reads like the profile (F9)');
  // p6's latest reading is set to « se former » dimensions whose mastery is 49.67 before rounding: 50 once rounded, « À pratiquer » on the profile.
  // (Written after the last recalculation of this test, which would overwrite it; the profile of p6 has never been read, so nothing is cached.)
  const p6 = uuid(people[6].id);
  sql(`update risk_snapshots set dimensions = dimensions || '{"trainingEngagement": 49, "improvement": 51}'::jsonb where organization_id = '${A}' and employee_id = '${p6}' and calculated_on = (select max(calculated_on) from risk_snapshots where organization_id = '${A}');`);
  const learn = (await api(`/employees/${p6}`, { token: T })).status === 200 ? (await api(`/risk/employees/${p6}`, { token: T })).body.behaviors.find((b) => b.key === 'learn') : null;
  ok(learn && learn.mastery === 50 && learn.band === 'PRACTICE', `setup: the profile of p6 reads « se former » ${learn?.mastery} — ${learn?.band}`);
  const listed = (await api('/risk/employees?behavior=learn&limit=100', { token: T })).body.items.some((i) => i.employeeId === p6);
  ok(!listed, 'F9: p6 is not listed under « se former — à renforcer » while the profile says « à pratiquer »');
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
    const login = await api('/auth/login', { method: 'POST', body: { email: org.email, password: PASSWORD } });
    if (login.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: login.body.accessToken, body: { confirmName: org.name, password: PASSWORD } });
    if (admin && org.id) ok((await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.accessToken })).status < 300, `cleanup: ${org.name} erased`);
    else console.error(`!! organisation NOT erased: ${org.name} (${org.id})`);
  }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
