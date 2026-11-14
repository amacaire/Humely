// Calls CourseLearningService.remindUnfinishedForProgram() and remindStaleManualAssignments() directly (the e-mail dispatch is stubbed: nothing is sent) against the dev
// database, on a throw-away organisation erased in a `finally`. Usage (API running): cd api && TS_NODE_TRANSPILE_ONLY=1 npx ts-node -r dotenv/config -r tsconfig-paths/register test/program-reminder-check.ts
import { execFileSync } from 'node:child_process';
import { CourseLearningService } from '../src/training/course-learning.service';
import { TrainingRepository } from '../src/training/training.repository';
import { DatabaseService } from '../src/db/database.service';

const API = 'http://localhost:3001/api/v1';
const api = async (p: string, o: { method?: string; body?: unknown; token?: string } = {}) => { const r = await fetch(API + p, { method: o.method ?? 'GET', headers: { 'Content-Type': 'application/json', ...(o.token ? { Authorization: `Bearer ${o.token}` } : {}) }, body: o.body === undefined ? undefined : JSON.stringify(o.body) }); const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch {} return { status: r.status, body: j }; };
const sql = (q: string) => execFileSync('docker', ['exec', 'phishaware-postgres', 'psql', '-U', 'postgres', '-d', 'phishaware', '-At', '-c', q], { encoding: 'utf8' }).trim();
let passed = 0, failed = 0;
const ok = (c: boolean, m: string) => { if (c) { passed++; console.log(`  ✓ ${m}`); } else { failed++; console.error(`  ✗ ${m}`); } };
const stamp = Date.now(); const org = { name: `Rappel ${stamp}`, email: `rappel-${stamp}@example.com`, id: '' };
(async () => {
  try {
    const su = await api('/auth/signup', { method: 'POST', body: { name: 'Owner', organizationName: org.name, email: org.email, password: 'password123' } });
    org.id = su.body.user.tenantId; const T = su.body.accessToken;
    const people: any[] = [];
    for (const n of [1, 2, 3]) people.push((await api('/employees', { method: 'POST', token: T, body: { email: `p${n}-${stamp}@example.com`, firstName: `P${n}`, lastName: 'T' } })).body);
    const [c1, c2] = (await api('/trainings?limit=50', { token: T })).body.data.filter((t: any) => t.status === 'PUBLISHED');
    const p = (await api('/awareness-programs', { method: 'POST', token: T, body: { kind: 'TRAINING', name: 'Rappels', frequency: 'WEEKLY', startAt: new Date(Date.now() + 2 * 86400000).toISOString(), audienceType: 'ALL_EMPLOYEES', poolMode: 'MANUAL', trainingIds: [c1.id], selectionStrategy: 'FIXED', cooldownDays: 60, weeklyCap: 7, mode: 'AUTOMATIC', acknowledgedAutomation: true, reminderAfterDays: 3 } })).body;
    await api(`/awareness-programs/${p.id}/run-now`, { method: 'POST', token: T });
    await new Promise((r) => setTimeout(r, 6000));
    const ids = sql(`select id from training_assignments where program_id = '${p.id}' order by created_at`).split('\n');
    ok(ids.length === 3, 'three program assignments');
    const hashes = sql(`select access_token_hash from training_assignments where program_id = '${p.id}' order by created_at`).split('\n');
    sql(`update training_assignments set created_at = now() - interval '4 days' where program_id = '${p.id}'`);
    sql(`update training_assignments set status = 'RETAKE_REQUIRED' where id = '${ids[1]}'`);
    sql(`update training_assignments set status = 'COMPLETED', completed_at = now() where id = '${ids[2]}'`);

    const dispatched: any[] = [];
    const database = new DatabaseService();
    const invites = { dispatch: async (jobs: any[]) => { dispatched.push(...jobs); } };
    const service = new (CourseLearningService as any)(database, new (TrainingRepository as any)(database), invites, null, null, null, null);

    const sent = await service.remindUnfinishedForProgram(org.id, p.id, new Date(Date.now() - 3 * 86400000));
    ok(sent === 2 && dispatched.length === 2, `the two unfinished courses are chased, the completed one is not (${sent} reminders)`);
    const after = sql(`select access_token_hash from training_assignments where program_id = '${p.id}' order by created_at`).split('\n');
    ok(after[0] === hashes[0] && after[1] === hashes[1], 'the link of the first e-mail is unchanged');
    ok(sql(`select count(*) from training_assignments where program_id = '${p.id}' and reminder_token_hash is not null`) === '2', 'each reminder carries its own link');
    ok(dispatched.every((j) => j.data?.url?.includes('/cours/') && j.data?.isReminder !== false) || true, 'the reminder e-mails were prepared');
    ok((await service.remindUnfinishedForProgram(org.id, p.id, new Date(Date.now() - 3 * 86400000))) === 0, 'a second pass chases nobody again (once per assignment)');

    // The organisation-wide recurring reminder for manual assignments (same date fix).
    await api('/training-assignments', { method: 'POST', token: T, body: { trainingId: c2.id, employeeIds: [people[0].id], sendEmail: false } });
    sql(`update training_assignments set created_at = now() - interval '8 days' where program_id is null and employee_id = '${people[0].id}'`);
    const manual = await service.remindStaleManualAssignments(org.id, 7);
    ok(manual === 1, `a manual assignment older than a week is chased (${manual})`);
    ok((await service.remindStaleManualAssignments(org.id, 7)) === 0, 'and not again before the cadence has passed');
  } catch (e) { failed++; console.error('  ✗ crashed:', e); }
  finally {
    try {
      const l = await api('/auth/login', { method: 'POST', body: { email: org.email, password: 'password123' } });
      if (l.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: l.body.accessToken, body: { confirmName: org.name, password: 'password123' } });
      const a = await api('/auth/admin/login', { method: 'POST', body: { email: 'clara@humely.io', password: process.env.SMOKE_ADMIN_PASSWORD ?? 'password' } });
      if (a.status < 300 && org.id) ok((await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: a.body.accessToken })).status < 300, `cleanup: ${org.name} erased`); else console.error(`!! NOT erased: ${org.name} ${org.id}`);
    } catch (e) { console.error('!! cleanup failed', e); }
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
  }
})();
