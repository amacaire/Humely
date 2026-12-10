#!/usr/bin/env node
// Measures the course reports that read every attempt of a course (drop-off, commitments) on a synthetic volume: one throw-away organisation, N people
// (inserted directly in the dev database — the API would rate-limit 300 creations), one course of ~1 MB, every person assigned and with an attempt
// started. Prints the median time and the answer size of each report over a few runs. Erases the organisation in a `finally`.
//
// Usage: node test/training-report-perf-check.mjs [people=300]     (needs the API on :3001 and the `phishaware-postgres` container)

import { execFileSync } from 'node:child_process';

const API_URL = process.env.API_URL ?? 'http://localhost:3001/api/v1';
const PEOPLE = Number(process.argv[2] ?? 300);
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';

async function api(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: response.status, body: json, text };
}
const sql = (statement) => execFileSync('docker', ['exec', '-i', 'phishaware-postgres', 'sh', '-c', 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'], { input: statement }).toString().trim();

const stamp = Date.now();
const org = { name: `Perf formation ${stamp}`, email: `perf-formation-${stamp}@example.com`, id: null };
try {
  const signup = await api('/auth/signup', { method: 'POST', body: { name: 'Owner', organizationName: org.name, email: org.email, password: 'password123' } });
  org.id = signup.body.user.tenantId;
  const T = signup.body.accessToken;
  if (!/^[0-9a-f-]{36}$/.test(org.id)) throw new Error('unexpected organisation id');
  sql(`insert into employees (organization_id, email, first_name, last_name) select '${org.id}', 'perf-' || g || '-${stamp}@example.com', 'P' || g, 'Perf' from generate_series(1, ${PEOPLE}) g;`);

  const items = Array.from({ length: 60 }, (_, i) => ({ id: `s${i}`, type: 'SLIDE', title: `Diapo ${i}`, content: `<p>${'Texte de formation. '.repeat(900)}</p>` }));
  items.push({ id: 'e1', type: 'ENGAGEMENT', title: 'Charte', statement: 'Je signale.', checkboxLabel: '' });
  const course = (await api('/trainings', { method: 'POST', token: T, body: { title: 'Gros cours', category: 'Perf' } })).body;
  const current = await api(`/trainings/${course.id}/content`, { token: T });
  const saved = await api(`/trainings/${course.id}/content`, { method: 'PATCH', token: T, body: { revision: current.body.revision, content: { version: 1, objectives: [], sections: [{ id: 'sec', title: '', items }] } } });
  if (saved.status !== 200) throw new Error(`save: ${saved.status} ${saved.text.slice(0, 200)}`);
  console.log(`course content: ${(Buffer.byteLength(JSON.stringify(saved.body.content)) / 1e6).toFixed(2)} MB`);
  await api(`/trainings/${course.id}/publish`, { method: 'POST', token: T });
  const assigned = await api('/training-assignments', { method: 'POST', token: T, body: { trainingId: course.id, allEmployees: true, sendEmail: false } });
  const links = assigned.body.created.map((c) => `/public/course/${c.path.split('/cours/')[1]}`);
  for (let i = 0; i < links.length; i += 20) await Promise.all(links.slice(i, i + 20).map(async (L) => { await api(`${L}/start`, { method: 'POST' }); await api(`${L}/acknowledge`, { method: 'POST', body: { itemId: 'e1' } }); }));
  console.log(`${links.length} people assigned, each with an attempt started and the commitment confirmed`);

  for (const report of ['drop-off', 'acknowledgements']) {
    const times = [];
    let bytes = 0;
    for (let run = 0; run < 5; run += 1) {
      const t0 = performance.now();
      const r = await api(`/training-reports/courses/${course.id}/${report}`, { token: T });
      times.push(performance.now() - t0);
      bytes = Buffer.byteLength(r.text);
      if (r.status !== 200) throw new Error(`${report}: ${r.status}`);
    }
    times.sort((a, b) => a - b);
    console.log(`${report}: median ${times[2].toFixed(0)} ms (min ${times[0].toFixed(0)}, max ${times[4].toFixed(0)}), answer ${(bytes / 1024).toFixed(1)} kB`);
  }
} finally {
  const admin = await api('/auth/admin/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  const session = await api('/auth/login', { method: 'POST', body: { email: org.email, password: 'password123' } });
  if (session.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: session.body.accessToken, body: { confirmName: org.name, password: 'password123' } });
  const erased = org.id && admin.body?.accessToken ? await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.body.accessToken }) : null;
  console.log(erased && erased.status < 300 ? `cleanup: ${org.name} erased` : `!! organisation NOT erased: ${org.name} (${org.id})`);
}
