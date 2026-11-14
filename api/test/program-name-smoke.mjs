#!/usr/bin/env node
// Programme names are unique among live programmes of an organisation (case and spaces ignored): create, rename, archive-then-reuse, duplicate.
// Runs on the dev database with a throw-away organisation, erased in a `finally` (procedure of .claude/rules/api.md).
// Usage: node test/program-name-smoke.mjs [API_URL]     (SMOKE_ADMIN_PASSWORD if the platform admin's password is not the seed's)

const API_URL = process.argv[2] ?? process.env.API_URL ?? 'http://localhost:3001/api/v1';
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';
let passed = 0; let failed = 0;
const ok = (c, m) => { if (c) { passed += 1; console.log(`  ✓ ${m}`); } else { failed += 1; console.error(`  ✗ ${m}`); } };
async function api(path, { method = 'GET', body, token } = {}) {
  const r = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: r.status, body: json, text };
}
const stamp = Date.now();
const org = { name: `Noms ${stamp}`, email: `noms-${stamp}@example.com`, id: null };
const simulation = (name) => ({ name, frequency: 'MONTHLY', startAt: new Date(Date.now() + 2 * 86_400_000).toISOString(), audienceType: 'ALL_EMPLOYEES', mode: 'MANUAL_APPROVAL' });
try {
  const signup = await api('/auth/signup', { method: 'POST', body: { name: 'Owner', organizationName: org.name, email: org.email, password: 'password123' } });
  if (signup.status >= 300) throw new Error(`signup ${signup.status}`);
  org.id = signup.body.user.tenantId; const T = signup.body.accessToken;
  const first = await api('/awareness-programs', { method: 'POST', token: T, body: simulation('Simulation mensuelle') });
  ok(first.status < 300, 'a first automation is created');
  const twin = await api('/awareness-programs', { method: 'POST', token: T, body: simulation('  simulation   MENSUELLE ') });
  ok(twin.status === 409 && /déjà ce nom/.test(twin.text), `the same name, other case and spacing, is refused (${twin.status})`);
  const other = await api('/awareness-programs', { method: 'POST', token: T, body: simulation('Simulation trimestrielle') });
  ok(other.status < 300, 'a different name is accepted');
  const rename = await api(`/awareness-programs/${other.body.id}`, { method: 'PATCH', token: T, body: { name: 'SIMULATION mensuelle' } });
  ok(rename.status === 409, `renaming onto a taken name is refused (${rename.status})`);
  ok((await api(`/awareness-programs/${other.body.id}`, { method: 'PATCH', token: T, body: { name: 'Simulation trimestrielle' } })).status < 300, 'keeping its own name is fine');
  const dup1 = await api(`/awareness-programs/${first.body.id}/duplicate`, { method: 'POST', token: T });
  const dup2 = await api(`/awareness-programs/${first.body.id}/duplicate`, { method: 'POST', token: T });
  ok(dup1.body?.name === 'Simulation mensuelle (copie)' && dup2.body?.name === 'Simulation mensuelle (copie 2)', `duplicates get free names (« ${dup1.body?.name} », « ${dup2.body?.name} »)`);
  ok((await api(`/awareness-programs/${first.body.id}`, { method: 'DELETE', token: T })).status < 300, 'the first automation is archived');
  const reuse = await api('/awareness-programs', { method: 'POST', token: T, body: simulation('Simulation mensuelle') });
  ok(reuse.status < 300, 'once archived, its name is free again');
} catch (e) { failed += 1; console.error('  ✗ crashed:', e); }
finally {
  let admin = null;
  for (let i = 0; i < 3 && !admin; i += 1) {
    const r = await api('/auth/admin/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
    if (r.status < 300) admin = r.body; else if (r.status === 429) await new Promise((res) => setTimeout(res, 65_000)); else break;
  }
  const login = await api('/auth/login', { method: 'POST', body: { email: org.email, password: 'password123' } });
  if (login.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: login.body.accessToken, body: { confirmName: org.name, password: 'password123' } });
  if (admin && org.id) ok((await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.accessToken })).status < 300, `cleanup: ${org.name} erased`);
  else console.error(`!! organisation NOT erased: ${org.name} (${org.id})`);
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
