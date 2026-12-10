#!/usr/bin/env node
// Regression checks of the Formation-module audit (2026-12-10), at the HTTP level, on the dev database. Each block reproduces one defect found by
// the audit (docs/audits/AUDIT_FORMATION_HUMELY.md) and asserts the corrected behaviour: completing a course without answering its required
// questions, the completion date of a course passed after a failed attempt, a passed course "un-completed" by a later failed retake, another
// organisation's file copied by a duplicate, a group-limited member reading people outside their groups, course links of deactivated people,
// the certificate of "Mon espace" ignoring the course's own switch, and the legacy /training routes (unbounded fields, 500 on a bad id).
// Two throw-away organisations (@example.com, no e-mail sent: sendEmail false), erased in a `finally` (procedure of .claude/rules/api.md).
//
// Usage: node test/training-audit-smoke.mjs [API_URL]     (SMOKE_ADMIN_PASSWORD if the platform admin's password is not the seed's)

import { execFileSync } from 'node:child_process';

const API_URL = process.argv[2] ?? process.env.API_URL ?? 'http://localhost:3001/api/v1';
const API_ORIGIN = API_URL.replace(/\/api\/v1$/, '');
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';

let passed = 0;
let failed = 0;
const ok = (condition, message) => { if (condition) { passed += 1; console.log(`  ✓ ${message}`); } else { failed += 1; console.error(`  ✗ ${message}`); } };
async function api(path, { method = 'GET', body, token, raw } = {}) {
  const response = await fetch(`${API_URL}${path}`, { method, headers: { ...(raw ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: response.status, body: json, text };
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Direct SQL on the dev database, for what the API refuses on purpose (an assignment dated in the past) — only ever on this run's own organisations.
const sql = (statement) => execFileSync('docker', ['exec', '-i', 'phishaware-postgres', 'sh', '-c', 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'], { input: statement }).toString().trim();

const stamp = Date.now();
const orgs = [];
async function signup(label) {
  const name = `Audit formation ${label} ${stamp}`;
  const email = `audit-formation-${label}-${stamp}@example.com`;
  const r = await api('/auth/signup', { method: 'POST', body: { name: `Owner ${label}`, organizationName: name, email, password: 'password123' } });
  if (r.status >= 300) throw new Error(`signup ${label}: ${r.status} ${r.text}`);
  orgs.push({ name, email, id: r.body.user.tenantId });
  return r.body;
}
async function login(email, password) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const r = await api('/auth/login', { method: 'POST', body: { email, password } });
    if (r.status === 200 || r.status === 201) return r.body;
    if (r.status === 429) { await sleep(65_000); continue; }
    throw new Error(`login ${email}: ${r.status} ${r.text}`);
  }
  throw new Error(`login ${email}: rate limited`);
}

const slide = (id) => ({ id, type: 'SLIDE', title: `Diapo ${id}`, content: '<p>x</p>' });
const question = (over) => ({ id: 'q1', type: 'QUESTION', kind: 'SINGLE', prompt: 'Que faites-vous ?', description: '', options: [{ id: 'a', text: 'Je clique' }, { id: 'b', text: 'Je signale' }], correctOptionIds: ['b'], explanationCorrect: 'Oui.', explanationIncorrect: 'Non.', ...over });
const docOf = (items, settings) => ({ version: 1, objectives: [], sections: [{ id: 'sec', title: '', items }], ...(settings ? { settings } : {}) });

try {
  const A = await signup('a');
  const B = await signup('b');
  const TA = A.accessToken;
  const TB = B.accessToken;
  const create = async (token, title) => (await api('/trainings', { method: 'POST', token, body: { title, category: 'Audit' } })).body;
  const save = async (token, id, content) => {
    const current = await api(`/trainings/${id}/content`, { token });
    return api(`/trainings/${id}/content`, { method: 'PATCH', token, body: { revision: current.body.revision, content } });
  };
  const publishedCourse = async (token, title, items, settings) => {
    const t = await create(token, title);
    await save(token, t.id, docOf(items, settings));
    const p = await api(`/trainings/${t.id}/publish`, { method: 'POST', token });
    if (p.status >= 300) throw new Error(`publish ${title}: ${p.status} ${p.text}`);
    return t;
  };
  const person = async (token, label) => (await api('/employees', { method: 'POST', token, body: { email: `audit-${label}-${stamp}@example.com`, firstName: label, lastName: 'Test' } })).body;
  const linkOf = async (token, trainingId, employeeId) => {
    const r = await api('/training-assignments', { method: 'POST', token, body: { trainingId, employeeIds: [employeeId], sendEmail: false } });
    if (r.status >= 300) throw new Error(`assign: ${r.status} ${r.text}`);
    return { L: `/public/course/${r.body.created[0].path.split('/cours/')[1]}`, assignmentId: r.body.created[0].assignmentId };
  };

  const lea = await person(TA, 'Lea');
  const tom = await person(TA, 'Tom');

  console.log('\nF1 — a required question must be answered before the course can be finished (server rule, not only the player)');
  const tq = await publishedCourse(TA, 'Questions requises', [slide('s1'), question({ id: 'req' }), question({ id: 'opt', required: false })]);
  const q = await linkOf(TA, tq.id, lea.id);
  await api(`${q.L}/start`, { method: 'POST' });
  const skip = await api(`${q.L}/complete`, { method: 'POST' });
  ok(skip.status === 409 && skip.body?.code === 'QUESTIONS_UNANSWERED', `finishing right after starting, without answering, is refused (${skip.status} ${skip.body?.code ?? ''})`);
  const report0 = await api(`/training-reports/users/${lea.id}`, { token: TA });
  ok(report0.body?.courses?.find((c) => c.trainingId === tq.id)?.status === 'IN_PROGRESS', 'and nothing was recorded as completed');
  await api(`${q.L}/answer`, { method: 'POST', body: { questionId: 'req', optionIds: ['b'] } });
  const doneQ = await api(`${q.L}/complete`, { method: 'POST' });
  ok(doneQ.status === 200 && doneQ.body.status === 'COMPLETED' && doneQ.body.score === 50, `an optional question may stay unanswered (it counts as wrong): completed at 50% (${doneQ.status} ${doneQ.body?.score})`);
  const twice = await api(`${q.L}/complete`, { method: 'POST' });
  ok(twice.status === 409, 'a second "complete" on the same attempt changes nothing (409)');

  console.log('\nF2 — the completion date is the day the course was passed, not the day of a failed attempt; a failed retake never un-completes it');
  const tb = await publishedCourse(TA, 'Barre de réussite', [question({ id: 'k' })], { passingScore: 80 });
  const b = await linkOf(TA, tb.id, lea.id);
  await api(`${b.L}/start`, { method: 'POST' });
  await api(`${b.L}/answer`, { method: 'POST', body: { questionId: 'k', optionIds: ['a'] } });
  const fail1 = await api(`${b.L}/complete`, { method: 'POST' });
  ok(fail1.body?.status === 'RETAKE_REQUIRED', 'a failed attempt: to be retaken');
  const afterFail = (await api(`/training-reports/courses/${tb.id}`, { token: TA })).body.people.find((p) => p.employeeId === lea.id);
  ok(afterFail.completedAt === null, `an assignment still to retake has no completion date (${afterFail.completedAt})`);
  await sleep(1200);
  await api(`${b.L}/start`, { method: 'POST' });
  await api(`${b.L}/answer`, { method: 'POST', body: { questionId: 'k', optionIds: ['b'] } });
  const pass = await api(`${b.L}/complete`, { method: 'POST' });
  const afterPass = (await api(`/training-reports/courses/${tb.id}`, { token: TA })).body.people.find((p) => p.employeeId === lea.id);
  const firstEnd = new Date(afterPass.attempts[0].completedAt).getTime();
  const passEnd = new Date(afterPass.attempts[1].completedAt).getTime();
  ok(pass.body?.status === 'COMPLETED' && Math.abs(new Date(afterPass.completedAt).getTime() - passEnd) < 1000 && new Date(afterPass.completedAt).getTime() > firstEnd, 'once passed, the completion date is that of the passing attempt, after the failed one');
  await api(`${b.L}/start`, { method: 'POST' });
  await api(`${b.L}/answer`, { method: 'POST', body: { questionId: 'k', optionIds: ['a'] } });
  const retake = await api(`${b.L}/complete`, { method: 'POST' });
  const afterRetake = (await api(`/training-reports/courses/${tb.id}`, { token: TA })).body.people.find((p) => p.employeeId === lea.id);
  ok(retake.status === 200 && afterRetake.status === 'COMPLETED' && afterRetake.completedAt === afterPass.completedAt && afterRetake.bestScore === 100, `a failed voluntary retake keeps the course completed, its date and its best score (${afterRetake.status}, ${afterRetake.bestScore})`);

  console.log('\nF3 — duplicating a course never copies another organisation\'s file');
  const PDF = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
  const form = new FormData();
  form.append('file', new Blob([PDF]), 'secret-b.pdf');
  const tbFiles = await create(TB, 'Fichier de B');
  const upB = await api(`/trainings/${tbFiles.id}/files?kind=document`, { method: 'POST', token: TB, raw: form });
  ok(upB.status < 300 && upB.body?.assetId, 'organisation B has a private PDF');
  const ta = await create(TA, 'Pointe vers B');
  ok((await save(TA, ta.id, docOf([{ id: 'd1', type: 'DOCUMENT', title: 'Doc', description: '', assetId: upB.body.assetId, fileName: 'x.pdf', fileSize: PDF.length }]))).status === 200, 'A\'s draft may name any file id (a draft is never blocked)');
  const dup = await api(`/trainings/${ta.id}/duplicate`, { method: 'POST', token: TA });
  ok(dup.status < 300, `the draft is duplicated (${dup.status})`);
  const copyContent = (await api(`/trainings/${dup.body.id}/content`, { token: TA })).body.content;
  const copiedIds = copyContent.sections.flatMap((s) => s.items).map((i) => i.assetId).filter(Boolean);
  const grants = await Promise.all(copiedIds.map((id) => api(`/trainings/${dup.body.id}/files/${id}/access`, { token: TA })));
  ok(copiedIds.length === 1 && grants.every((g) => g.status === 404), `the copy holds no readable copy of B's file (grants: ${grants.map((g) => g.status).join(',')})`);
  ok((await api(`/trainings/${dup.body.id}/publish`, { method: 'POST', token: TA })).status === 400, 'and cannot be published while it points at a file it does not have');

  console.log('\nF4 — a member limited to a group only sees the people of that group in a course\'s detail, its export and its commitments');
  const tc = await publishedCourse(TA, 'Charte', [slide('s1'), { id: 'e1', type: 'ENGAGEMENT', title: 'Charte', statement: 'Je signale.', checkboxLabel: '' }]);
  const cLea = await linkOf(TA, tc.id, lea.id);
  const cTom = await linkOf(TA, tc.id, tom.id);
  for (const L of [cLea.L, cTom.L]) { await api(`${L}/start`, { method: 'POST' }); await api(`${L}/acknowledge`, { method: 'POST', body: { itemId: 'e1' } }); await api(`${L}/complete`, { method: 'POST' }); }
  const group = (await api('/groups', { method: 'POST', token: TA, body: { name: `Groupe Léa ${stamp}`, employeeIds: [lea.id] } })).body;
  const role = (await api('/custom-roles', { method: 'POST', token: TA, body: { name: `Formation limitée ${stamp}`, permissions: ['training.view'] } })).body;
  const scopedEmail = `audit-scoped-${stamp}@example.com`;
  const invited = await api('/users/invitations', { method: 'POST', token: TA, body: { emails: [scopedEmail], role: 'ANALYST', customRoleId: role.id, scopedGroupIds: [group.id] } });
  const acceptUrl = invited.body?.results?.[0]?._devAcceptUrl;
  await api(`/public/invitations/${new URL(acceptUrl).searchParams.get('token')}/accept`, { method: 'POST', body: { firstName: 'Scoped', lastName: 'Member', password: 'Password123!' } });
  const S = (await login(scopedEmail, 'Password123!')).accessToken;
  const detail = await api(`/training-reports/courses/${tc.id}`, { token: S });
  ok(detail.status === 200 && detail.body.people.length === 1 && detail.body.people[0].employeeId === lea.id, `the course detail lists only Léa (${detail.body?.people?.map((p) => p.employeeName).join(', ')})`);
  ok(detail.body.summary.assigned === 2, 'while the headline figures stay organisation-wide (the documented rule for aggregates)');
  const csv = await api(`/training-reports/courses/${tc.id}/export.csv`, { token: S });
  ok(csv.status === 200 && csv.text.includes('Lea') && !csv.text.includes('Tom'), 'the course export carries Léa only');
  const acks = await api(`/training-reports/courses/${tc.id}/acknowledgements`, { token: S });
  ok(acks.status === 200 && acks.body.length === 1 && acks.body[0].employeeId === lea.id, 'the commitments report shows Léa only (no address of anyone else)');
  ok((await fetch(`${API_URL}/training-assignments/${cTom.assignmentId}/certificate.pdf`, { headers: { Authorization: `Bearer ${S}` } })).status === 404, 'Tom\'s certificate answers like an unknown assignment');
  ok((await fetch(`${API_URL}/training-assignments/${cLea.assignmentId}/certificate.pdf`, { headers: { Authorization: `Bearer ${S}` } })).status === 200, 'Léa\'s certificate opens');
  ok((await api(`/training-reports/courses/${tc.id}`, { token: TA })).body.people.length === 2, 'the unrestricted owner still sees both');

  console.log('\nF5 — a course link stops working for a deactivated person, and works again once reactivated');
  ok((await api(cTom.L)).status === 200, 'Tom\'s link works');
  await api('/employees/bulk/status', { method: 'POST', token: TA, body: { employeeIds: [tom.id], status: 'INACTIVE' } });
  ok((await api(cTom.L)).status === 404, 'deactivated: his course answers like an invalid link');
  ok((await fetch(`${API_URL}${cTom.L}/certificate.pdf`)).status === 404 && (await api(`${cTom.L}/portal-link`, { method: 'POST' })).status === 404, 'and so do his certificate and his "Mon espace" link');
  await api('/employees/bulk/status', { method: 'POST', token: TA, body: { employeeIds: [tom.id], status: 'ACTIVE' } });
  ok((await api(cTom.L)).status === 200, 'reactivated: the same link works again');

  console.log('\nF6 — "Mon espace" follows the course\'s own certificate switch');
  const tn = await publishedCourse(TA, 'Sans certificat', [slide('s1')], { certificate: false });
  const n = await linkOf(TA, tn.id, lea.id);
  await api(`${n.L}/start`, { method: 'POST' });
  await api(`${n.L}/complete`, { method: 'POST' });
  const portalPath = (await api(`${n.L}/portal-link`, { method: 'POST' })).body?.path;
  const portalToken = portalPath?.split('/mon-espace/')[1];
  const portal = await api(`/public/portal/${portalToken}`);
  const done = portal.body?.trainings?.done ?? [];
  const noCert = done.find((t) => t.id === n.assignmentId);
  const withCert = done.find((t) => t.id === cLea.assignmentId);
  ok(portal.status === 200 && noCert?.certificate === false && withCert?.certificate === true, `the portal says which finished courses have a certificate (${noCert?.certificate}, ${withCert?.certificate})`);
  ok((await fetch(`${API_URL}/public/portal/${portalToken}/trainings/${n.assignmentId}/certificate.pdf`)).status === 404, 'and refuses the certificate of a course that delivers none');
  ok((await fetch(`${API_URL}/public/portal/${portalToken}/trainings/${cLea.assignmentId}/certificate.pdf`)).status === 200, 'while the others still download');
  ok(!JSON.stringify(portal.body).includes('@example.com'), 'the portal answer carries no e-mail address');

  console.log('\nF8 — the legacy /training routes validate their input and leave Studio courses to the Studio');
  ok((await api('/training/not-a-uuid', { token: TA })).status === 400, 'a malformed id is a 400, not a server error');
  ok((await api('/trainings/not-a-uuid/duplicate', { method: 'POST', token: TA })).status === 400, 'same for the duplicate route');
  const legacy = await api(`/training/${tq.id}`, { method: 'PATCH', token: TA, body: { title: 'x'.repeat(300), category: 'Audit' } });
  ok(legacy.status === 400, `an over-long title is refused (${legacy.status})`);
  const legacyStudio = await api(`/training/${tq.id}`, { method: 'PATCH', token: TA, body: { title: 'Renommée par l’ancien éditeur', category: 'Audit' } });
  ok(legacyStudio.status === 409, `a Studio course cannot be rewritten through the legacy editor (${legacyStudio.status})`);
  ok((await api(`/trainings/${tq.id}`, { token: TA })).body.title === 'Questions requises', 'its title is untouched');

  console.log('\nF9 — the one-off reminder ("Envoyer le rappel maintenant") never chases the same person twice within 24 hours');
  const tr = await publishedCourse(TA, 'Rappel', [slide('s1')]);
  const r = await linkOf(TA, tr.id, lea.id);
  if (!/^[0-9a-f-]{36}$/.test(r.assignmentId)) throw new Error('unexpected assignment id');
  sql(`update training_assignments set created_at = now() - interval '10 days' where id = '${r.assignmentId}' and organization_id = '${orgs[0].id}';`);
  ok((await api('/settings/training', { method: 'PUT', token: TA, body: { reminderEnabled: true, reminderFrequencyDays: 7 } })).status < 300, 'automatic reminders are switched on');
  const [first, second] = await Promise.all([1, 2].map(() => api('/settings/training/remind-now', { method: 'POST', token: TA })));
  ok(first.status < 300 && second.status < 300 && first.body.sent + second.body.sent === 1, `two clicks at once send exactly one reminder (${first.body?.sent} + ${second.body?.sent})`);
  const third = await api('/settings/training/remind-now', { method: 'POST', token: TA });
  ok(third.body?.sent === 0, `a third click a moment later sends nothing (${third.body?.sent})`);
  ok((await api(r.L)).status === 200, 'and the e-mailed link still works');

  console.log('\nIsolation across organisations (the paths a client controls)');
  ok((await api(`/training/${tq.id}`, { token: TB })).status === 404, 'B cannot read A\'s course through the legacy route');
  ok((await api(`/trainings/${tq.id}/versions`, { token: TB })).status === 404, 'nor its versions');
  ok((await api(`/trainings/${tq.id}/duplicate`, { method: 'POST', token: TB })).status === 404, 'nor duplicate it');
  ok((await api(`/training-reports/courses/${tq.id}/questions`, { token: TB })).status === 404, 'nor read its question statistics');
  ok((await api(`/training-reports/users/${lea.id}`, { token: TB })).status === 404, 'nor A\'s employee report');
  ok((await fetch(`${API_URL}/training-assignments/${q.assignmentId}/certificate.pdf`, { headers: { Authorization: `Bearer ${TB}` } })).status === 404, 'nor A\'s certificates');
  ok((await api(`/training-assignments/${q.assignmentId}/link`, { method: 'POST', token: TB })).status === 404 && (await api(`/training-assignments/${q.assignmentId}`, { method: 'DELETE', token: TB })).status === 404, 'nor rotate or remove A\'s assignments');
  ok((await api('/training-assignments/preview', { method: 'POST', token: TB, body: { trainingId: tq.id, employeeIds: [lea.id] } })).status === 404, 'nor assign A\'s course');
  const pubB = await publishedCourse(TB, 'Cours de B', [slide('s1')]);
  const crossAssign = await api('/training-assignments/preview', { method: 'POST', token: TB, body: { trainingId: pubB.id, employeeIds: [lea.id, tom.id] } });
  ok(crossAssign.status < 300 && crossAssign.body.total === 0, 'and A\'s people are silently out of reach of B\'s assignments');
  ok((await fetch(`${API_ORIGIN}/api/v1${q.L}/files/${upB.body.assetId}`)).status === 404, 'a learner of A cannot open B\'s file through their own link');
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
    const session = await api('/auth/login', { method: 'POST', body: { email: org.email, password: 'password123' } });
    if (session.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: session.body.accessToken, body: { confirmName: org.name, password: 'password123' } });
    if (admin) ok((await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.accessToken })).status < 300, `cleanup: ${org.name} erased`);
    else console.error(`!! platform admin login failed — organisation NOT erased: ${org.name} (${org.id})`);
  }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
