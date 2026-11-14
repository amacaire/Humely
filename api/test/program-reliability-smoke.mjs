#!/usr/bin/env node
// End-to-end checks of the awareness programs' reliability rules, on the dev database: one run in flight per program (two simultaneous
// "Lancer maintenant" never both proceed), a manual launch leaves the calendar alone, the weekly ceiling counts every program, a proposal is re-checked
// when approved, an archived program's proposal is withdrawn (and the program can be restored), a proposal left waiting is recorded ONCE
// (not every 15 minutes), a run cut short is released by the maintenance pass, input validation, and the training deadline/reminder rule.
// It creates one throw-away organisation (SMTP is the fake one: nothing leaves the machine) and erases it in a `finally` (procedure of .claude/rules/api.md).
// The two scheduler-driven checks wait for the real crons (about 1 and 5 minutes).
//
// Usage: node test/program-reliability-smoke.mjs [API_URL]     (SMOKE_ADMIN_PASSWORD if the platform admin's password is not the seed's)

import { execFileSync } from 'node:child_process';

const API_URL = process.argv[2] ?? process.env.API_URL ?? 'http://localhost:3001/api/v1';
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';

let passed = 0;
let failed = 0;
const ok = (condition, message) => { if (condition) { passed += 1; console.log(`  ✓ ${message}`); } else { failed += 1; console.error(`  ✗ ${message}`); } };
async function api(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: response.status, body: json, text };
}
// Dev database only, throw-away organisation only: used to age a row the way time would.
const sql = (query) => execFileSync('docker', ['exec', 'phishaware-postgres', 'psql', '-U', 'postgres', '-d', 'phishaware', '-At', '-c', query], { encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(check, timeoutMs, stepMs = 5000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) { const value = await check(); if (value) return value; await sleep(stepMs); }
  return null;
}

const stamp = Date.now();
const org = { name: `Programmes ${stamp}`, email: `programmes-${stamp}@example.com`, id: null };
const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString();

try {
  const signup = await api('/auth/signup', { method: 'POST', body: { name: 'Owner', organizationName: org.name, email: org.email, password: 'password123' } });
  if (signup.status >= 300) throw new Error(`signup: ${signup.status} ${signup.text}`);
  org.id = signup.body.user.tenantId;
  const T = signup.body.accessToken;
  // The scheduler only sends inside the organisation's sending hours: open them all day for this throw-away organisation.
  sql(`update organizations set sending_hours = '{"days":[1,2,3,4,5,6,7],"start":0,"end":24}'::jsonb where id = '${org.id}'`);

  const people = [];
  for (const n of [1, 2, 3]) people.push((await api('/employees', { method: 'POST', token: T, body: { email: `p${n}-${stamp}@example.com`, firstName: `P${n}`, lastName: 'Test' } })).body);
  const library = (await api('/trainings?limit=50', { token: T })).body?.data ?? [];
  const courses = library.filter((t) => t.status === 'PUBLISHED').slice(0, 3);
  if (courses.length < 2) throw new Error('need at least two published courses in the library');
  const [c1, c2] = courses;

  const program = async (name, extra = {}) => api('/awareness-programs', {
    method: 'POST', token: T,
    body: { kind: 'TRAINING', name, frequency: 'WEEKLY', startAt: day(2), audienceType: 'ALL_EMPLOYEES', poolMode: 'MANUAL', trainingIds: [c1.id], selectionStrategy: 'FIXED', cooldownDays: 60, weeklyCap: 1, mode: 'MANUAL_APPROVAL', ...extra },
  });
  const automatic = { mode: 'AUTOMATIC', acknowledgedAutomation: true };

  console.log('Validation');
  ok((await api('/awareness-programs/not-a-uuid', { token: T })).status === 400, 'a malformed program id is a 400, not a server error');
  ok((await program('x'.repeat(300))).status === 400, 'a 300-character name is refused (400)');
  const lateReminder = await program('Relance tardive', { deadlineDays: 7, reminderAfterDays: 14 });
  ok(lateReminder.status >= 400 && lateReminder.status < 500 && /avant l.échéance/.test(lateReminder.text), 'a reminder set after the deadline is refused');
  ok((await program('Relance valable', { deadlineDays: 14, reminderAfterDays: 7 })).status < 300, 'a reminder before the deadline is accepted');

  console.log('\nProposal: one at a time, re-checked at approval');
  const p1 = (await program('P1 manuel')).body;
  const run1 = await api(`/awareness-programs/${p1.id}/run-now`, { method: 'POST', token: T });
  ok(run1.status < 300 && run1.body.status === 'PLANNED' && run1.body.targetCount === 3, 'run-now prepares a proposal for the three people');
  ok((await api(`/awareness-programs/${p1.id}/run-now`, { method: 'POST', token: T })).status === 409, 'a second run-now while the proposal waits is refused (409)');
  // Meanwhile, person 1 is given the same course by hand: the proposal must not hand it to them again.
  await api('/training-assignments', { method: 'POST', token: T, body: { trainingId: c1.id, employeeIds: [people[0].id], sendEmail: false } });
  const approved = await api(`/awareness-programs/${p1.id}/runs/${run1.body.id}/approve`, { method: 'POST', token: T });
  ok(approved.status < 300 && approved.body.status === 'COMPLETED', 'approving completes the cycle');
  ok(approved.body.resultSummary?.created === 2 && approved.body.resultSummary?.droppedOnApproval === 1, 'the person who got the course meanwhile is dropped at approval (2 created, 1 dropped)');

  console.log('\nOne run in flight per program; the ceiling counts every program');
  const p2 = (await program('P2 auto', { ...automatic, trainingIds: [c2.id] })).body;
  const [a, b] = await Promise.all([api(`/awareness-programs/${p2.id}/run-now`, { method: 'POST', token: T }), api(`/awareness-programs/${p2.id}/run-now`, { method: 'POST', token: T })]);
  const statuses = [a.status, b.status].sort();
  ok(statuses[0] < 300 && statuses[1] === 409, `two simultaneous run-now: exactly one proceeds (got ${a.status} and ${b.status})`);
  const p2Assignments = Number(sql(`select count(*) from training_assignments where program_id = '${p2.id}'`));
  const p2Distinct = Number(sql(`select count(distinct employee_id) from training_assignments where program_id = '${p2.id}'`));
  ok(p2Assignments >= 1 && p2Assignments <= 3 && p2Assignments === p2Distinct, `no person got the course twice (${p2Assignments} assignments, ${p2Distinct} people)`);
  // Everyone has already received something from a program this week: a third program, with a ceiling of 1, hands out nothing.
  const p3 = (await program('P3 plafond', { ...automatic, trainingIds: [c2.id] })).body;
  const run3 = await api(`/awareness-programs/${p3.id}/run-now`, { method: 'POST', token: T });
  ok(run3.status < 300 && run3.body.targetCount === 0 && (run3.body.decisionContext?.reasonCounts?.WEEKLY_CAP_REACHED ?? 0) >= 2, 'a program\'s ceiling counts what OTHER programs handed out this week');

  console.log('\nA manual launch leaves the calendar alone');
  const p4 = (await program('P4 calendrier', { ...automatic, trainingIds: [c2.id] })).body;
  const activated = (await api(`/awareness-programs/${p4.id}/activate`, { method: 'POST', token: T })).body;
  await api(`/awareness-programs/${p4.id}/run-now`, { method: 'POST', token: T });
  const after = (await api(`/awareness-programs/${p4.id}`, { token: T })).body;
  ok(activated.nextRunAt && after.nextRunAt === activated.nextRunAt, 'run-now did not move the next scheduled slot');

  console.log('\nArchive withdraws the proposal; restore brings the program back paused');
  // A ceiling of 7 and a course the first two people do not have yet: the weekly ceiling used up above must not hide the proposal.
  const p5 = (await program('P5 archive', { weeklyCap: 7, trainingIds: [c2.id] })).body;
  const run5 = (await api(`/awareness-programs/${p5.id}/run-now`, { method: 'POST', token: T })).body;
  ok(run5.status === 'PLANNED', `a proposal is waiting (status ${run5.status})`);
  ok((await api(`/awareness-programs/${p5.id}`, { method: 'DELETE', token: T })).status < 300, 'the program is archived');
  ok((await api(`/awareness-programs/${p5.id}/runs/${run5.id}`, { token: T })).body.status === 'CANCELLED', 'its waiting proposal is cancelled');
  ok((await api(`/awareness-programs/${p5.id}/runs/${run5.id}/approve`, { method: 'POST', token: T })).status === 409, 'it can no longer be approved (409)');
  const restored = await api(`/awareness-programs/${p5.id}/restore`, { method: 'POST', token: T });
  ok(restored.status < 300 && restored.body.status === 'PAUSED', 'restore brings it back PAUSED, never active');
  ok((await api(`/awareness-programs/${p5.id}/restore`, { method: 'POST', token: T })).status === 409, 'restoring a program that is not archived is refused (409)');

  console.log('\nAutomatic mode needs its acknowledgement');
  const p6 = (await program('P6 mode')).body;
  const noAck = await api(`/awareness-programs/${p6.id}/mode`, { method: 'POST', token: T, body: { mode: 'AUTOMATIC', acknowledgedAutomation: false } });
  ok(noAck.status >= 400 && noAck.status < 500, `switching to AUTOMATIC with acknowledgedAutomation:false is refused (${noAck.status})`);
  ok((await api(`/awareness-programs/${p6.id}/mode`, { method: 'POST', token: T, body: { mode: 'AUTOMATIC', acknowledgedAutomation: true } })).status < 300, 'with the acknowledgement it is accepted');
  const audit = sql(`select count(*) from audit_logs where organization_id = '${org.id}' and action = 'PROGRAM_RUN_NOW'`);
  ok(Number(audit) >= 3, `run-now is audited with the person who launched it (${audit} entries)`);

  console.log('\nA proposal left waiting is recorded once, not every cycle (waits for the scheduler: about 2 minutes)');
  const p7 = (await program('P7 attente', { startAt: day(1), weeklyCap: 7, trainingIds: [c2.id] })).body;
  await api(`/awareness-programs/${p7.id}/activate`, { method: 'POST', token: T });
  const run7 = (await api(`/awareness-programs/${p7.id}/run-now`, { method: 'POST', token: T })).body;
  ok(run7.status === 'PLANNED', `a proposal is waiting on an active program (status ${run7.status})`);
  const skipped = async () => (await api(`/awareness-programs/${p7.id}/runs?limit=50`, { token: T })).body.items.filter((r) => r.status === 'SKIPPED');
  sql(`update awareness_programs set next_run_at = now() - interval '1 minute' where id = '${p7.id}'`);
  const first = await waitFor(async () => (await skipped()).length >= 1, 120_000);
  ok(first, 'the due slot is recorded as one skipped line');
  sql(`update awareness_programs set next_run_at = now() - interval '1 minute' where id = '${p7.id}'`);
  const second = await waitFor(async () => (await skipped())[0]?.resultSummary?.repeats >= 2, 120_000);
  const lines = await skipped();
  ok(second && lines.length === 1, `the same skip repeating counts on that one line (${lines.length} line, repeats=${lines[0]?.resultSummary?.repeats})`);

  console.log('\nA run cut short is released by the maintenance pass (waits for the scheduler: up to 5 minutes)');
  const p8 = (await program('P8 interrompu', { ...automatic, startAt: day(1) })).body;
  await api(`/awareness-programs/${p8.id}/activate`, { method: 'POST', token: T });
  const slot = (await api(`/awareness-programs/${p8.id}`, { token: T })).body.nextRunAt;
  sql(`insert into awareness_program_runs (program_id, organization_id, status, scheduled_at, started_at, updated_at) values ('${p8.id}', '${org.id}', 'RUNNING', '${slot}', now() - interval '1 hour', now() - interval '1 hour')`);
  sql(`update awareness_programs set next_run_at = '${slot}' where id = '${p8.id}'`);
  ok((await api(`/awareness-programs/${p8.id}/run-now`, { method: 'POST', token: T })).status === 409, 'while the run is stuck, run-now is refused (409) — the situation to repair');
  const released = await waitFor(async () => (await api(`/awareness-programs/${p8.id}/runs?limit=10`, { token: T })).body.items.find((r) => r.status === 'FAILED'), 330_000, 10_000);
  ok(released && /interrompue/.test(released.errorMessage ?? ''), 'the stuck run is closed as FAILED with an explanation');
  const moved = (await api(`/awareness-programs/${p8.id}`, { token: T })).body;
  ok(moved.nextRunAt && new Date(moved.nextRunAt) > new Date(slot), 'the program\'s schedule moved on to its next slot');
  ok((await api(`/awareness-programs/${p8.id}/run-now`, { method: 'POST', token: T })).status < 300, 'run-now works again');
  const noticed = sql(`select count(*) from notifications where organization_id = '${org.id}' and type = 'PROGRAM_RUN_FAILED'`);
  ok(Number(noticed) >= 1, 'whoever manages programs was notified');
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
  const login = await api('/auth/login', { method: 'POST', body: { email: org.email, password: 'password123' } });
  if (login.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: login.body.accessToken, body: { confirmName: org.name, password: 'password123' } });
  if (admin && org.id) ok((await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.accessToken })).status < 300, `cleanup: ${org.name} erased`);
  else console.error(`!! organisation NOT erased: ${org.name} (${org.id})`);
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
