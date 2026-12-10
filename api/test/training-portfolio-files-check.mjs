#!/usr/bin/env node
// A course pushed by a cabinet to a client (Portefeuille → Bibliothèque) carries its private files (documents, videos): the client's copy opens them
// and can be published. Before the audit of 2026-12-10 the copy pointed at the cabinet's files, which the client can never open. Throw-away cabinet
// (can_create_organizations set in the dev database) and client, both erased in a `finally`.
//
// Usage: node test/training-portfolio-files-check.mjs [API_URL]

import { execFileSync } from 'node:child_process';

const API_URL = process.argv[2] ?? process.env.API_URL ?? 'http://localhost:3001/api/v1';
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
const sql = (statement) => execFileSync('docker', ['exec', '-i', 'phishaware-postgres', 'sh', '-c', 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'], { input: statement }).toString().trim();

const stamp = Date.now();
const email = `audit-cabinet-${stamp}@example.com`;
const orgs = [];
let T = null;
try {
  const signup = await api('/auth/signup', { method: 'POST', body: { name: 'Cabinet', organizationName: `Cabinet audit ${stamp}`, email, password: 'password123' } });
  T = signup.body.accessToken;
  const cabinetId = signup.body.user.tenantId;
  orgs.push({ id: cabinetId, name: `Cabinet audit ${stamp}` });
  if (!/^[0-9a-f-]{36}$/.test(cabinetId)) throw new Error('unexpected organisation id');
  sql(`update users set can_create_organizations = true where email = '${email}';`);
  const client = await api('/organizations', { method: 'POST', token: T, body: { name: `Client audit ${stamp}`, country: 'FR', timezone: 'Europe/Paris' } });
  ok(client.status < 300 && client.body?.id, `the cabinet creates a client (${client.status})`);
  orgs.push({ id: client.body.id, name: `Client audit ${stamp}` });

  const course = (await api('/trainings', { method: 'POST', token: T, body: { title: 'Charte du cabinet', category: 'Audit' } })).body;
  const PDF = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
  const form = new FormData();
  form.append('file', new Blob([PDF]), 'charte.pdf');
  const up = await api(`/trainings/${course.id}/files?kind=document`, { method: 'POST', token: T, raw: form });
  const current = await api(`/trainings/${course.id}/content`, { token: T });
  await api(`/trainings/${course.id}/content`, { method: 'PATCH', token: T, body: { revision: current.body.revision, content: { version: 1, objectives: [], sections: [{ id: 'sec', title: '', items: [{ id: 'd1', type: 'DOCUMENT', title: 'Charte', description: '', assetId: up.body.assetId, fileName: 'charte.pdf', fileSize: PDF.length }] }] } } });
  ok((await api(`/trainings/${course.id}/publish`, { method: 'POST', token: T })).status < 300, 'the cabinet publishes a course holding a private PDF');

  const push = await api('/portfolio/library/push', { method: 'POST', token: T, body: { sourceOrganizationId: cabinetId, items: [{ type: 'COURSE', id: course.id }], organizationIds: [client.body.id], dryRun: false } });
  ok(push.status === 200, `the course is pushed to the client (${push.status} ${push.text.slice(0, 160)})`);

  const switched = await api('/auth/switch-organization', { method: 'POST', token: T, body: { organizationId: client.body.id } });
  const TC = switched.body?.accessToken;
  const copies = (await api('/trainings?scope=ORGANIZATION', { token: TC })).body?.data ?? [];
  const copy = copies.find((c) => c.title === 'Charte du cabinet');
  ok(Boolean(copy), 'the client has its copy');
  const copyContent = (await api(`/trainings/${copy.id}/content`, { token: TC })).body.content;
  const newId = copyContent.sections[0].items[0].assetId;
  ok(newId && newId !== up.body.assetId, 'the copy points at a file of its own, not the cabinet\'s');
  const grant = await api(`/trainings/${copy.id}/files/${newId}/access`, { token: TC });
  const bytes = grant.status === 200 ? Buffer.from(await (await fetch(`${API_URL.replace(/\/api\/v1$/, '')}${grant.body.path}`)).arrayBuffer()) : Buffer.alloc(0);
  ok(grant.status === 200 && bytes.equals(PDF), 'the client opens it: the same bytes');
  ok((await api(`/trainings/${copy.id}/publish`, { method: 'POST', token: TC })).status < 300, 'and can publish its copy');
  ok((await api(`/trainings/${copy.id}/files/${up.body.assetId}/access`, { token: TC })).status === 404, 'while the cabinet\'s own file stays out of the client\'s reach');
} catch (error) {
  failed += 1;
  console.error('  ✗ crashed:', error);
} finally {
  const admin = await api('/auth/admin/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  for (const org of orgs.reverse()) {
    const session = await api('/auth/login', { method: 'POST', body: { email, password: 'password123' } });
    const inOrg = await api('/auth/switch-organization', { method: 'POST', token: session.body?.accessToken, body: { organizationId: org.id } });
    const token = inOrg.body?.accessToken ?? session.body?.accessToken;
    await api('/organizations/me/deletion-request', { method: 'POST', token, body: { confirmName: org.name, password: 'password123' } });
    const erased = admin.body?.accessToken ? await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.body.accessToken }) : null;
    ok(Boolean(erased && erased.status < 300), `cleanup: ${org.name} erased`);
  }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
