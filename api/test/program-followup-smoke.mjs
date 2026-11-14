#!/usr/bin/env node
// End-to-end checks of what the programs do on their own, on the dev database, driven by the real crons: "Cibler les personnes à risque", invitations
// that stayed PENDING or failed are retried, a proposal nobody handled is reminded then withdrawn, a new hire is welcomed without waiting for the next
// cycle, and a reminder keeps the first e-mail's link working. It creates one throw-away organisation (SMTP is the fake one: nothing leaves the machine)
// and erases it in a `finally` (procedure of .claude/rules/api.md). Waits for the crons: about 15 minutes in all; the reminder check runs only when
// the next hourly tick is less than 12 minutes away (otherwise it is reported as skipped, not passed).
//
// Usage: node test/program-followup-smoke.mjs [API_URL]     (SMOKE_ADMIN_PASSWORD if the platform admin's password is not the seed's)

import { execFileSync } from 'node:child_process';

const API_URL = process.argv[2] ?? process.env.API_URL ?? 'http://localhost:3001/api/v1';
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';

let passed = 0;
let failed = 0;
let skipped = 0;
const ok = (condition, message) => { if (condition) { passed += 1; console.log(`  ✓ ${message}`); } else { failed += 1; console.error(`  ✗ ${message}`); } };
async function api(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: response.status, body: json, text };
}
// Dev database only, throw-away organisation only: used to age rows the way time would.
const sql = (query) => execFileSync('docker', ['exec', 'phishaware-postgres', 'psql', '-U', 'postgres', '-d', 'phishaware', '-At', '-c', query], { encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(check, timeoutMs, stepMs = 10_000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) { try { const value = await check(); if (value) return value; } catch { /* the API may be restarting: try again */ } await sleep(stepMs); }
  return null;
}

const stamp = Date.now();
const org = { name: `Suivi ${stamp}`, email: `suivi-${stamp}@example.com`, id: null };
const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString();

try {
  const signup = await api('/auth/signup', { method: 'POST', body: { name: 'Owner', organizationName: org.name, email: org.email, password: 'password123' } });
  if (signup.status >= 300) throw new Error(`signup: ${signup.status} ${signup.text}`);
  org.id = signup.body.user.tenantId;
  const T = signup.body.accessToken;
  sql(`update organizations set sending_hours = '{"days":[1,2,3,4,5,6,7],"start":0,"end":24}'::jsonb where id = '${org.id}'`);

  const addPerson = async (n) => (await api('/employees', { method: 'POST', token: T, body: { email: `p${n}-${stamp}@example.com`, firstName: `P${n}`, lastName: 'Test' } })).body;
  const [e1, e2, e3] = [await addPerson(1), await addPerson(2), await addPerson(3)];
  const courses = ((await api('/trainings?limit=50', { token: T })).body?.data ?? []).filter((t) => t.status === 'PUBLISHED').slice(0, 3);
  if (courses.length < 3) throw new Error('need three published courses in the library');
  const [c1, c2, c3] = courses;
  const program = async (name, extra = {}) => (await api('/awareness-programs', {
    method: 'POST', token: T,
    body: { kind: 'TRAINING', name, frequency: 'WEEKLY', startAt: day(2), audienceType: 'ALL_EMPLOYEES', poolMode: 'MANUAL', trainingIds: [c1.id], selectionStrategy: 'FIXED', cooldownDays: 60, weeklyCap: 7, mode: 'AUTOMATIC', acknowledgedAutomation: true, ...extra },
  })).body;
  const assignmentOf = (programId, employeeId) => sql(`select id from training_assignments where program_id = '${programId}' and employee_id = '${employeeId}' limit 1`);

  console.log('Cibler les personnes à risque');
  const snapshot = (employeeId, level, score) => sql(`insert into risk_snapshots (organization_id, employee_id, calculated_on, calculation_version, score, risk_level, data_state, period_start, period_end) values ('${org.id}', '${employeeId}', current_date, 'HRM_V1', ${score}, '${level}', 'MEASURED', now() - interval '30 days', now())`);
  snapshot(e1.id, 'LOW', 10);
  snapshot(e2.id, 'HIGH', 70); // e3 is not measured
  const focused = await program('Ciblage', { riskFocus: true, trainingIds: [c3.id] });
  const focusedRun = (await api(`/awareness-programs/${focused.id}/run-now`, { method: 'POST', token: T })).body;
  ok(focusedRun.status === 'COMPLETED' && focusedRun.targetCount === 2, `the cycle reaches the high-risk person and the unmeasured one only (${focusedRun.targetCount} assigned)`);
  ok(!assignmentOf(focused.id, e1.id) && assignmentOf(focused.id, e2.id) && assignmentOf(focused.id, e3.id), 'the low-risk person received nothing, the other two did');
  ok(focusedRun.decisionContext?.reasonCounts?.NOT_PRIORITY === 1, 'the history says why (1 person not a priority)');

  console.log('\nSetting up the follow-ups');
  // Invitations: one failed once 40 minutes ago, one left PENDING 20 minutes ago (a restart under it). Course 1 also carries a reminder rule.
  const base = await program('Rappels', { reminderAfterDays: 3, deadlineDays: 14 });
  await api(`/awareness-programs/${base.id}/run-now`, { method: 'POST', token: T });
  await sleep(8000); // the fake SMTP delivers in the background
  const a1 = assignmentOf(base.id, e1.id);
  const a2 = assignmentOf(base.id, e2.id);
  const a3 = assignmentOf(base.id, e3.id);
  ok(a1 && a2 && a3, 'three assignments exist');
  sql(`update training_assignments set invite_status = 'FAILED', invite_attempts = 1, invite_dispatched_at = now() - interval '40 minutes', invite_error = 'Connexion refusée' where id = '${a1}'`);
  sql(`update training_assignments set invite_status = 'PENDING', invite_attempts = 1, invite_dispatched_at = now() - interval '20 minutes' where id = '${a2}'`);
  // A reminder: the third assignment is old enough for the rule (3 days).
  const originalHash = sql(`select access_token_hash from training_assignments where id = '${a3}'`);
  sql(`update training_assignments set created_at = now() - interval '4 days' where id = '${a3}'`);
  // A proposal nobody handled.
  const manual = await program('Proposition oubliée', { mode: 'MANUAL_APPROVAL', trainingIds: [c2.id], acknowledgedAutomation: undefined });
  const proposal = (await api(`/awareness-programs/${manual.id}/run-now`, { method: 'POST', token: T })).body;
  ok(proposal.status === 'PLANNED', 'a proposal is waiting');
  sql(`update awareness_program_runs set created_at = now() - interval '4 days' where id = '${proposal.id}'`);
  // A program that welcomes new hires, started a while ago; the new hire arrives after its creation.
  const welcome = await program('Accueil', { trainingIds: [c2.id], startAt: new Date(Date.now() - 3_600_000).toISOString(), welcomeNewHires: true });
  ok((await api(`/awareness-programs/${welcome.id}/activate`, { method: 'POST', token: T })).status < 300, 'the welcoming program is active');
  const hire = await addPerson(4);

  const minutesToHour = 60 - new Date().getUTCMinutes();
  console.log(`\nWaiting for the scheduler (the invitation retry and proposal passes run every 5 minutes, the welcome every 10; next hourly tick in ${minutesToHour} min)`);

  const retried = await waitFor(async () => sql(`select count(*) from training_assignments where id in ('${a1}','${a2}') and invite_status = 'SENT' and invite_attempts = 2`) === '2', 6.5 * 60_000);
  ok(retried, 'the failed invitation and the one left pending were both sent again (2 attempts each)');

  const reminded = await waitFor(async () => (await api(`/awareness-programs/${manual.id}/runs/${proposal.id}`, { token: T })).body?.decisionContext?.reminderSentAt, 6.5 * 60_000);
  ok(reminded, 'a proposal waiting for 4 days is reminded once');
  ok(Number(sql(`select count(*) from notifications where organization_id = '${org.id}' and group_key = 'program-proposal-stale:${manual.id}'`)) >= 1, 'and the administrators were notified');
  sql(`update awareness_program_runs set created_at = now() - interval '15 days' where id = '${proposal.id}'`);
  const expired = await waitFor(async () => { const r = (await api(`/awareness-programs/${manual.id}/runs/${proposal.id}`, { token: T })).body; return r.status === 'CANCELLED' && r.decisionContext?.reasonCode === 'PROPOSAL_EXPIRED'; }, 6.5 * 60_000);
  ok(expired, 'a proposal waiting for 15 days is withdrawn instead of being sent on stale information');

  const welcomed = await waitFor(async () => assignmentOf(welcome.id, hire.id), 11 * 60_000);
  ok(welcomed, 'the new hire received a course without waiting for the next cycle');
  ok(!assignmentOf(welcome.id, e1.id) && !assignmentOf(welcome.id, e2.id), 'the people who were already there were not welcomed (they come with the cycle)');
  const welcomeRun = (await api(`/awareness-programs/${welcome.id}/runs?limit=10`, { token: T })).body.items.find((r) => r.decisionContext?.reasonCode === 'WELCOME_NEW_HIRES');
  ok(welcomeRun?.status === 'COMPLETED' && welcomeRun.targetCount === 1, 'the history shows the welcome');

  if (minutesToHour <= 12) {
    const sent = await waitFor(async () => sql(`select reminder_sent_at is not null from training_assignments where id = '${a3}'`) === 't', (minutesToHour + 3) * 60_000, 15_000);
    ok(sent, 'the reminder left for the assignment that was old enough');
    ok(sql(`select access_token_hash from training_assignments where id = '${a3}'`) === originalHash, 'the link of the first e-mail still works (its hash is unchanged)');
    ok(sql(`select reminder_token_hash is not null from training_assignments where id = '${a3}'`) === 't', 'the reminder carries its own link');
  } else {
    skipped += 1;
    console.log(`  - reminder check skipped: the next hourly tick is ${minutesToHour} minutes away (run again closer to the hour)`);
  }
} catch (error) {
  failed += 1;
  console.error('  ✗ crashed:', error);
} finally {
  let admin = null;
  for (let attempt = 0; attempt < 6 && !admin; attempt += 1) {
    try {
      const r = await api('/auth/admin/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
      if (r.status === 200 || r.status === 201) admin = r.body;
      else if (r.status === 429) await sleep(65_000);
      else break;
    } catch { await sleep(10_000); }
  }
  try {
    const login = await api('/auth/login', { method: 'POST', body: { email: org.email, password: 'password123' } });
    if (login.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: login.body.accessToken, body: { confirmName: org.name, password: 'password123' } });
    if (admin && org.id) ok((await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.accessToken })).status < 300, `cleanup: ${org.name} erased`);
    else console.error(`!! organisation NOT erased: ${org.name} (${org.id})`);
  } catch (error) { console.error(`!! organisation NOT erased: ${org.name} (${org.id})`, error); }
}
console.log(`\n${passed} passed, ${failed} failed${skipped ? `, ${skipped} skipped` : ''}`);
process.exit(failed ? 1 : 0);
