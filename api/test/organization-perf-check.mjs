#!/usr/bin/env node
// Response times of the Organisation module's reads (audit 2026-12-11): a reseller with a cabinet and 30 clients, 3 of which hold 300 employees each.
// Each route called 5 times, median and max printed, flagged above 1 500 ms. Every organisation erased in `finally` (deletions asked first, then
// executed). Usage: node test/organization-perf-check.mjs [API_URL]
const API = process.argv[2] ?? 'http://localhost:3001/api/v1';
// A 429 (switching organisation is rate-limited) waits for the window and tries again, twice at most.
const api = async (p, { method = 'GET', body, token } = {}) => {
  for (let attempt = 0; ; attempt += 1) {
    const r = await fetch(`${API}${p}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
    const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
    if (r.status === 429 && attempt < 2) { await new Promise((resolve) => setTimeout(resolve, 61_000)); continue; }
    return { status: r.status, body: j, text: t };
  }
};
const stamp = Date.now();
const email = `operf-${stamp}@example.com`;
const created = [];
let slow = 0, broken = 0, token = null;
try {
  const admin = (await api('/auth/admin/login', { method: 'POST', body: { email: 'clara@humely.io', password: 'password' } })).body.accessToken;
  const s = await api('/auth/signup', { method: 'POST', body: { name: 'Perf Owner', organizationName: `Perf cabinet ${stamp}`, email, password: 'password123' } });
  token = s.body.accessToken;
  created.push({ id: s.body.user.tenantId, name: `Perf cabinet ${stamp}` });
  await api(`/admin/users/${s.body.user.id}/multi-tenant-access`, { method: 'PATCH', token: admin, body: { canCreateOrganizations: true } });
  for (let i = 0; i < 30; i += 1) {
    const r = await api('/organizations', { method: 'POST', token, body: { name: `Perf client ${String(i).padStart(2, '0')} ${stamp}` } });
    const id = r.body?.id ?? r.body?.organization?.id;
    if (!id) throw new Error(`create client ${i}: ${r.status} ${r.text.slice(0, 120)}`);
    created.push({ id, name: `Perf client ${String(i).padStart(2, '0')} ${stamp}` });
  }
  for (const client of created.slice(1, 4)) {
    const t = (await api('/auth/switch-organization', { method: 'POST', token, body: { organizationId: client.id } })).body.accessToken;
    const csv = ['email,first_name,last_name,department', ...Array.from({ length: 300 }, (_, k) => `op${k}-${client.id.slice(0, 8)}-${stamp}@example.com,P${k},Perf,Dept ${k % 6}`)].join('\n');
    const imported = await api('/employees/import', { method: 'POST', token: t, body: { csv } });
    if (imported.status >= 300) throw new Error(`import: ${imported.status} ${imported.text.slice(0, 120)}`);
  }
  const first = created[1].id;
  const routes = [['GET', '/portfolio'], ['GET', '/portfolio?pageSize=100&sort=risk'], ['GET', '/portfolio/ids'], ['GET', '/portfolio/quick?search=perf'], ['GET', `/portfolio/${first}`], ['GET', '/portfolio/team'],
    ['POST', '/portfolio/report', {}], ['POST', '/portfolio/report/csv', {}], ['GET', '/portfolio/alerts'], ['GET', '/portfolio/brand'], ['GET', `/portfolio/library?sourceOrganizationId=${first}`],
    ['GET', `/portfolio/library/distribution?sourceOrganizationId=${first}`], ['GET', '/partner-billing'], ['GET', '/organizations/mine'],
    ['POST', '/portfolio/bulk/status', { organizationIds: created.slice(1).map((c) => c.id), status: 'SUSPENDED', dryRun: true }]];
  console.log(`${'route'.padEnd(52)} status  median    max`);
  for (const [method, path, body] of routes) {
    const times = []; let status = 0;
    for (let i = 0; i < 5; i += 1) { const t0 = performance.now(); status = (await api(path, { method, token, body })).status; times.push(performance.now() - t0); }
    times.sort((a, b) => a - b);
    if (status >= 500) broken += 1; else if (times[2] > 1500) slow += 1;
    console.log(`${`${method} ${path.replace(first, ':id')}`.slice(0, 52).padEnd(52)} ${String(status).padEnd(6)} ${times[2].toFixed(0).padStart(6)} ms ${times[4].toFixed(0).padStart(6)} ms${status >= 500 ? '  ✗ 5xx' : times[2] > 1500 ? '  ✗ slow' : ''}`);
  }
} finally {
  const login = await api('/auth/login', { method: 'POST', body: { email, password: 'password123' } });
  for (const o of created) {
    const t = login.body?.user?.tenantId === o.id ? login.body.accessToken : (await api('/auth/switch-organization', { method: 'POST', token: login.body?.accessToken, body: { organizationId: o.id } })).body?.accessToken;
    if (t) await api('/organizations/me/deletion-request', { method: 'POST', token: t, body: { confirmName: o.name, password: 'password123' } });
  }
  const admin = (await api('/auth/admin/login', { method: 'POST', body: { email: 'clara@humely.io', password: 'password' } })).body?.accessToken;
  let erased = 0;
  for (const o of created) if ((await api(`/admin/organizations/deletion-requests/${o.id}/execute`, { method: 'POST', token: admin })).status < 300) erased += 1;
  console.log(`\ncleanup: ${erased}/${created.length} erased`);
  if (erased !== created.length) broken += 1;
}
console.log(`${slow} slow, ${broken} broken`);
process.exit(slow || broken ? 1 : 0);
