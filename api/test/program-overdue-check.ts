// Calls ProgramExecutionService.notifyOverdue() and purgeOldSkippedRuns() directly (notifications stubbed) against the dev database, on a throw-away organisation
// erased in a `finally`. Usage (API running): cd api && TS_NODE_TRANSPILE_ONLY=1 npx ts-node -r dotenv/config -r tsconfig-paths/register test/program-overdue-check.ts
import { ProgramExecutionService } from '../src/awareness-programs/program-execution.service';
import { DatabaseService } from '../src/db/database.service';

const API = 'http://localhost:3001/api/v1';
const api = async (p: string, o: { method?: string; body?: unknown; token?: string } = {}) => { const r = await fetch(API + p, { method: o.method ?? 'GET', headers: { 'Content-Type': 'application/json', ...(o.token ? { Authorization: `Bearer ${o.token}` } : {}) }, body: o.body === undefined ? undefined : JSON.stringify(o.body) }); const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch {} return { status: r.status, body: j }; };
const sql = (q: string) => execFileSync('docker', ['exec', 'phishaware-postgres', 'psql', '-U', 'postgres', '-d', 'phishaware', '-At', '-c', q], { encoding: 'utf8' }).trim();
let passed = 0, failed = 0;
const ok = (c: boolean, m: string) => { if (c) { passed++; console.log(`  ✓ ${m}`); } else { failed++; console.error(`  ✗ ${m}`); } };
const stamp = Date.now(); const org = { name: `Retard ${stamp}`, email: `retard-${stamp}@example.com`, id: '' };
(async () => {
  try {
    const su = await api('/auth/signup', { method: 'POST', body: { name: 'Owner', organizationName: org.name, email: org.email, password: 'password123' } });
    org.id = su.body.user.tenantId; const T = su.body.accessToken;
    const people: any[] = [];
    for (const n of [1, 2, 3]) people.push((await api('/employees', { method: 'POST', token: T, body: { email: `p${n}-${stamp}@example.com`, firstName: `P${n}`, lastName: 'T' } })).body);
    const course = (await api('/trainings?limit=50', { token: T })).body.data.find((t: any) => t.status === 'PUBLISHED');
    const p = (await api('/awareness-programs', { method: 'POST', token: T, body: { kind: 'TRAINING', name: 'Echéances', frequency: 'WEEKLY', startAt: new Date(Date.now() + 2 * 86400000).toISOString(), audienceType: 'ALL_EMPLOYEES', poolMode: 'MANUAL', trainingIds: [course.id], selectionStrategy: 'FIXED', cooldownDays: 60, weeklyCap: 7, mode: 'AUTOMATIC', acknowledgedAutomation: true, deadlineDays: 7 } })).body;
    await api(`/awareness-programs/${p.id}/run-now`, { method: 'POST', token: T });
    const ids = sql(`select id from training_assignments where program_id = '${p.id}' order by created_at`).split('\n');
    ok(ids.length === 3, 'three assignments with a due date');
    // two are past due and not finished; the third is past due but completed; (one more is not past due: reuse #3 below)
    sql(`update training_assignments set due_at = now() - interval '2 days' where id in ('${ids[0]}','${ids[1]}')`);
    sql(`update training_assignments set due_at = now() - interval '2 days', status = 'COMPLETED', completed_at = now() where id = '${ids[2]}'`);

    const calls: any[] = [];
    const notifications = { notifyUsersWithPermission: async (...args: any[]) => { calls.push(args); } };
    const service = new (ProgramExecutionService as any)(new DatabaseService(), null, null, null, null, null, null, null, null, notifications, null, null, null);
    const first = await service.notifyOverdue();
    ok(first === 2 && calls.length === 1, `one grouped notification for the two people past due (${first} claimed, ${calls.length} notification)`);
    ok(/2 personnes en retard/.test(calls[0]?.[2]?.title ?? ''), `its title says how many (« ${calls[0]?.[2]?.title} »)`);
    ok(calls[0]?.[2]?.groupKey === `program-overdue:${p.id}` && calls[0]?.[1] === 'programs.activate', 'it is addressed to those who manage programs, grouped per program');
    ok(Number(sql(`select count(*) from training_assignments where program_id = '${p.id}' and overdue_notified_at is not null`)) === 2, 'the finished course is not announced');
    const second = await service.notifyOverdue();
    ok(second === 0 && calls.length === 1, 'a second pass announces nothing again (once per assignment)');
    // purge: a skipped run older than 90 days goes, a recent one stays
    sql(`insert into awareness_program_runs (program_id, organization_id, status, scheduled_at) values ('${p.id}', '${org.id}', 'SKIPPED', now() - interval '120 days'), ('${p.id}', '${org.id}', 'SKIPPED', now() - interval '5 days')`);
    const purged = await service.purgeOldSkippedRuns();
    ok(purged >= 1 && Number(sql(`select count(*) from awareness_program_runs where program_id = '${p.id}' and status = 'SKIPPED' and scheduled_at < now() - interval '90 days'`)) === 0, `skipped lines older than 90 days are purged (${purged})`);
    ok(Number(sql(`select count(*) from awareness_program_runs where program_id = '${p.id}' and status = 'SKIPPED' and scheduled_at > now() - interval '90 days'`)) === 1, 'a recent one stays');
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
