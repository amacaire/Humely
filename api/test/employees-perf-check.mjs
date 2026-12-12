#!/usr/bin/env node
// Measures (does not assert) the Employees module on an organisation of N people (default 10 000) in 50 groups, written straight into the dev database:
// every read of the list page, the counters, the selection of « all N », the export, and the preview of a 2 000-line import. Throw-away organisation,
// erased in a `finally`. Usage: node test/employees-perf-check.mjs [N]

import { execFileSync } from 'node:child_process';

const API_URL = process.env.API_URL ?? 'http://localhost:3001/api/v1';
const N = Number(process.argv[2] ?? 10000);
const sql = (statement) => execFileSync('docker', ['exec', '-i', 'phishaware-postgres', 'sh', '-c', 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'], { input: statement }).toString().trim();
async function api(path, { method = 'GET', body, token } = {}, attempt = 0) {
  // Node's fetch keeps sockets alive: one closed by the server during a long SQL step is retried once.
  if (attempt === 0) { try { return await api(path, { method, body, token }, 1); } catch { return api(path, { method, body, token }, 2); } }
  const response = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const buffer = Buffer.from(await response.arrayBuffer());
  let json = null; try { json = JSON.parse(buffer.toString()); } catch { /* not JSON */ }
  return { status: response.status, body: json, bytes: buffer.length };
}
const uuid = (v) => { if (!/^[0-9a-f-]{36}$/.test(v ?? '')) throw new Error(`unexpected id ${v}`); return v; };
const stamp = Date.now();
const org = { name: `Emp perf ${stamp}`, email: `emp-perf-${stamp}@example.com`, id: null };

try {
  const s = await api('/auth/signup', { method: 'POST', body: { name: 'Owner', organizationName: org.name, email: org.email, password: 'password123' } });
  org.id = uuid(s.body.user.tenantId); const T = s.body.accessToken; const O = org.id;
  sql(`insert into employees (organization_id, email, first_name, last_name, department)
         select '${O}', 'perf' || g || '-${stamp}@example.com', 'Prénom' || g, 'Nom' || (g % 997), 'Service ' || (g % 25) from generate_series(1, ${N}) g;
       insert into groups (organization_id, name) select '${O}', 'Équipe ' || g from generate_series(1, 50) g;
       insert into employee_groups (employee_id, group_id)
         select e.id, (select id from groups gr where gr.organization_id = '${O}' and gr.name = 'Équipe ' || (1 + abs(hashtext(e.id::text)) % 50)) from employees e where e.organization_id = '${O}';`);
  console.log(`organisation of ${sql(`select count(*) from employees where organization_id = '${O}'`)} people, 50 groups`);
  const group = sql(`select id from groups where organization_id = '${O}' limit 1`);
  const someone = sql(`select id from employees where organization_id = '${O}' limit 1`);
  const endpoints = [
    '/employees?page=1&limit=25', '/employees?page=200&limit=25', '/employees?page=1&limit=25&search=Nom42', '/employees?page=1&limit=25&search=example.com', '/employees?page=1&limit=25&sort=department',
    `/employees?page=1&limit=25&groupId=${group}`, '/employees?page=1&limit=25&include=learning', '/employees?page=1&limit=25&segment=never_started', '/employees/segments', '/employees/stats', '/employees/departments',
    '/employees/ids', `/employees/${someone}`, `/employees/${someone}/events`, '/groups', '/employees/export.csv', '/employees',
  ];
  console.log('\nendpoint                                              cold ms   warm ms   status   bytes');
  for (const path of endpoints) {
    const t0 = Date.now(); const first = await api(path, { token: T }); const cold = Date.now() - t0;
    const t1 = Date.now(); await api(path, { token: T }); const warm = Date.now() - t1;
    console.log(`${path.replace(/[0-9a-f-]{36}/g, ':id').padEnd(52)} ${String(cold).padStart(7)}   ${String(warm).padStart(7)}   ${String(first.status).padStart(6)}   ${first.bytes}`);
  }
  const csv = `email,firstName,lastName,department\n${Array.from({ length: 2000 }, (_, i) => `perf${i + 1}-${stamp}@example.com,P${i},N${i},Service ${i % 30}`).join('\n')}\n`;
  const t2 = Date.now(); const preview = await api('/employees/import/preview', { method: 'POST', token: T, body: { csv } });
  console.log(`\nimport preview of 2 000 lines (all already present): ${Date.now() - t2} ms, status ${preview.status}, ${preview.bytes} bytes, counts ${JSON.stringify(preview.body?.counts)}`);
  const t3 = Date.now(); const imported = await api('/employees/import', { method: 'POST', token: T, body: { csv } });
  console.log(`import of the same 2 000 lines (department updates): ${Date.now() - t3} ms, status ${imported.status}, success ${imported.body?.successCount}`);
} catch (error) {
  console.error('crashed:', error);
} finally {
  const admin = await api('/auth/admin/login', { method: 'POST', body: { email: 'clara@humely.io', password: 'password' } });
  const login = await api('/auth/login', { method: 'POST', body: { email: org.email, password: 'password123' } });
  if (login.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: login.body.accessToken, body: { confirmName: org.name, password: 'password123' } });
  const erased = org.id && admin.body?.accessToken ? await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.body.accessToken }) : null;
  console.log(erased && erased.status < 300 ? `\ncleanup: ${org.name} erased` : `\n!! organisation NOT erased: ${org.name} (${org.id})`);
}
