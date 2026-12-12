#!/usr/bin/env node
// Audit of the Employés module (2026-12-10): end-to-end checks of the defects found by the audit and of the guarantees around them, on the dev database,
// with two throw-away organisations (fake SMTP: nothing leaves the machine; both erased in a `finally`, procedure of .claude/rules/api.md).
//
//   E1  a member limited to some groups restores, through « Ajouter un employé » with the same address, an archived person outside their groups
//   E2  … and, through an import, changes the department / groups of people outside their groups, or restores archived ones
//   E3  … and puts people outside their groups in a new group (POST /groups with employeeIds)
//   E4  the GDPR export of a person hands simulation results and course scores to a role that may read neither
//   E5  a malformed id in a query string (ids, groupId) is a server error (500) instead of a 400
//   +   tenant isolation on every route that takes an id, import scenarios, CSV injection, input validation.
//
// Usage: node test/employees-audit-smoke.mjs [API_URL]

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const API_URL = process.argv[2] ?? process.env.API_URL ?? 'http://localhost:3001/api/v1';
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';
const PASSWORD = 'password123';

let passed = 0;
let failed = 0;
const ok = (condition, message) => { if (condition) { passed += 1; console.log(`  ✓ ${message}`); } else { failed += 1; console.error(`  ✗ ${message}`); } };
async function api(path, { method = 'GET', body, token } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
      const text = await response.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* not JSON */ }
      return { status: response.status, body: json, text };
    } catch (error) {
      if (attempt >= 2) throw error;
    }
  }
}
const sql = (statement) => execFileSync('docker', ['exec', '-i', 'phishaware-postgres', 'sh', '-c', 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'], { input: statement }).toString().trim();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(check, timeoutMs, stepMs = 1500) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) { const value = await check(); if (value) return value; await sleep(stepMs); }
  return null;
}
const healthy = async () => (await fetch(`${API_URL}/health`).then((r) => r.status === 200).catch(() => false));
if (!(await waitFor(async () => (await healthy()) && (await sleep(3000), await healthy()), 120_000))) { console.error('the API does not answer'); process.exit(1); }

const stamp = Date.now();
const orgs = [];
const mail = (tag) => `ea-${tag}-${stamp}@example.com`;
async function signup(label) {
  const org = { name: `Emp audit ${label} ${stamp}`, email: `emp-audit-${label}-${stamp}@example.com`, id: null };
  orgs.push(org);
  const s = await api('/auth/signup', { method: 'POST', body: { name: `Owner ${label}`, organizationName: org.name, email: org.email, password: PASSWORD } });
  if (s.status >= 300) throw new Error(`signup ${label}: ${s.status} ${s.text}`);
  org.id = s.body.user.tenantId;
  return { org, T: s.body.accessToken };
}
async function invite(T, tag, access) {
  const invited = await api('/users/invitations', { method: 'POST', token: T, body: { emails: [mail(tag)], permissionRevokes: [], ...access } });
  const link = invited.body?.results?.[0]?._devAcceptUrl;
  if (!link) throw new Error(`invitation ${tag}: ${invited.status} ${invited.text}`);
  await api(`/public/invitations/${new URL(link).searchParams.get('token')}/accept`, { method: 'POST', body: { firstName: 'Member', lastName: tag, password: PASSWORD } });
  return (await api('/auth/login', { method: 'POST', body: { email: mail(tag), password: PASSWORD } })).body?.accessToken;
}
// The import is limited to 5 a minute per member: wait for the window instead of failing.
async function importCsv(token, csv, extra = {}) {
  let r = await api('/employees/import', { method: 'POST', token, body: { csv, ...extra } });
  if (r.status === 429) { await sleep(61_000); r = await api('/employees/import', { method: 'POST', token, body: { csv, ...extra } }); }
  return r;
}

try {
  const { org: orgA, T } = await signup('A');
  const { org: orgB, T: TB } = await signup('B');
  const person = async (token, tag, extra = {}) => (await api('/employees', { method: 'POST', token, body: { email: mail(tag), firstName: `Fn${tag}`, lastName: 'Audit', ...extra } })).body;

  const inA = await person(T, 'in1', { department: 'Ventes' });
  const outA = await person(T, 'out1', { department: 'Compta' });
  const outArchived = await person(T, 'out2');
  const scope = (await api('/groups', { method: 'POST', token: T, body: { name: `Scope ${stamp}`, employeeIds: [inA.id] } })).body;
  const other = (await api('/groups', { method: 'POST', token: T, body: { name: `Other ${stamp}`, employeeIds: [outA.id, outArchived.id] } })).body;
  ok((await api(`/employees/${outArchived.id}`, { method: 'DELETE', token: T })).status < 300, 'setup: out2 (outside the scope) is archived');

  const S = await invite(T, 'scoped', { role: 'ADMIN', scopedGroupIds: [scope.id] });
  ok(Boolean(S), 'setup: an ADMIN limited to the « Scope » group');

  console.log('\nGroup scope on the operations that name people (E1–E3)');
  ok((await api(`/employees/${outA.id}`, { token: S })).status === 404 && (await api(`/employees/${outArchived.id}/restore`, { method: 'POST', token: S })).status === 404, 'regression: outside the scope, the profile and the restore button answer 404');
  const viaCreate = await api('/employees', { method: 'POST', token: S, body: { email: mail('out2'), firstName: 'Back', lastName: 'Door' } });
  const stillArchived = (await api(`/employees?status=ARCHIVED&page=1&limit=50`, { token: T })).body.items.some((e) => e.id === outArchived.id);
  ok(viaCreate.status >= 400 && stillArchived, `E1: « Ajouter un employé » with the address of an archived person outside the scope does not restore them (${viaCreate.status})`);

  const before = (await api(`/employees/${outA.id}`, { token: T })).body;
  const csv = `email,firstName,lastName,department,groups\n${mail('out1')},Fnout1,Audit,Juridique,Scope ${stamp}\n${mail('out2')},Fnout2,Audit,,\n${mail('in1')},Fnin1,Audit,Marketing,\n${mail('new1')},New,Person,,Scope ${stamp}\n`;
  const preview = await api('/employees/import/preview', { method: 'POST', token: S, body: { csv } });
  const rowOf = (email) => preview.body?.rows?.find((r) => r.email === email);
  ok(preview.status === 200 && rowOf(mail('out1'))?.action === 'skip' && rowOf(mail('out2'))?.action === 'skip', `E2: the preview of the limited member skips the people outside their groups (${rowOf(mail('out1'))?.action}, ${rowOf(mail('out2'))?.action})`);
  ok(rowOf(mail('in1'))?.action === 'update' && rowOf(mail('new1'))?.action === 'create', 'E2: … and still updates the people of their groups and adds new people');
  const imported = await importCsv(S, csv);
  ok(imported.status < 300, `setup: the limited member imports the file (${imported.status})`);
  const after = (await api(`/employees/${outA.id}`, { token: T })).body;
  ok(after.department === before.department && !after.groups.some((g) => g.id === scope.id), `E2: the department and groups of a person outside the scope are untouched (${after.department}, ${after.groups.map((g) => g.name).join('/')})`);
  ok((await api(`/employees?status=ARCHIVED&page=1&limit=50`, { token: T })).body.items.some((e) => e.id === outArchived.id), 'E2: an archived person outside the scope is not restored by the import');
  ok((await api(`/employees/${inA.id}`, { token: T })).body.department === 'Marketing', 'E2: the person in the scope is updated');
  const created = (await api(`/employees?search=${encodeURIComponent(mail('new1'))}&page=1`, { token: S })).body.items?.[0];
  ok(created && created.groups.some((g) => g.id === scope.id), 'E2: the new person lands in the scope group, visible to the limited member');

  const g = await api('/groups', { method: 'POST', token: S, body: { name: `Mixed ${stamp}`, employeeIds: [inA.id, outA.id] } });
  const members = (await api(`/employees?groupId=${g.body?.id}&page=1&limit=50`, { token: T })).body?.items?.map((e) => e.id) ?? [];
  ok(g.status >= 400 || !members.includes(outA.id), `E3: a group created by the limited member never takes people outside their groups (${g.status}, members ${members.length})`);

  console.log('\nNew people land in the groups of a limited member (decision of 2026-12-11)');
  const placementS = (await api('/employees/placement', { token: S })).body;
  ok(placementS?.limited === true && placementS.groups.length === 1 && placementS.groups[0].id === scope.id, 'GET /employees/placement tells the limited member their group');
  ok((await api('/employees/placement', { token: T })).body?.limited === false, '… and the owner that nothing limits them');
  const placed = await api('/employees', { method: 'POST', token: S, body: { email: mail('placed1'), firstName: 'Placed', lastName: 'One' } });
  ok(placed.status === 201 && placed.body.placedIn === `Scope ${stamp}` && placed.body.groups.some((x) => x.id === scope.id), `a person added without a group by a member with one group lands in it (${placed.status}, ${placed.body?.placedIn})`);
  ok((await api(`/employees/${placed.body?.id}`, { token: S })).status === 200, '… and stays in their sight');
  const S2 = await invite(T, 'scoped2', { role: 'ADMIN', scopedGroupIds: [scope.id, other.id] });
  const refused = await api('/employees', { method: 'POST', token: S2, body: { email: mail('placed2'), firstName: 'No', lastName: 'Group' } });
  ok(refused.status === 400 && refused.body?.code === 'SCOPE_GROUP_REQUIRED' && /Scope .*Other|Other .*Scope/.test(refused.body?.message ?? ''), `a member with several groups must choose one: 400 listing them (${refused.status})`);
  ok((await api(`/employees?search=${encodeURIComponent(mail('placed2'))}&page=1`, { token: T })).body.total === 0, '… and nothing was written');
  ok((await api('/employees', { method: 'POST', token: S2, body: { email: mail('placed3'), firstName: 'In', lastName: 'Other', groupIds: [other.id] } })).status === 201, '… with one of their groups chosen, the person is added');
  const pv2 = await api('/employees/import/preview', { method: 'POST', token: S2, body: { csv: `email,groups\n${mail('imp-a')},Other ${stamp}\n${mail('imp-b')},\n` } });
  const pvRows = Object.fromEntries((pv2.body?.rows ?? []).map((r) => [r.email, r]));
  ok(pvRows[mail('imp-a')]?.action === 'create' && pvRows[mail('imp-b')]?.action === 'invalid' && pvRows[mail('imp-b')]?.code === 'NO_GROUP_IN_SCOPE', 'in an import, a new line must name one of their groups, otherwise it is refused (NO_GROUP_IN_SCOPE)');
  const pv1 = await api('/employees/import/preview', { method: 'POST', token: S, body: { csv: `email\n${mail('imp-c')}\n` } });
  ok(pv1.body?.rows?.[0]?.action === 'create' && pv1.body.rows[0].notes?.some((n) => n.code === 'GROUP_ADDED_FOR_SCOPE'), '… and a member with one group sees the new line put in it');

  console.log('\nThe directories are managed with access to the whole organisation');
  for (const [method, path] of [['POST', '/integrations/microsoft/connect'], ['POST', '/integrations/google-workspace/connect'], ['POST', `/integrations/microsoft/connections/${scope.id}/sync`], ['POST', `/integrations/google-workspace/connections/${scope.id}/import`], ['DELETE', `/integrations/microsoft/connections/${scope.id}`], ['GET', `/integrations/google-workspace/connections/${scope.id}/users`]]) {
    const r = await api(path, { method, token: S, body: method === 'GET' || method === 'DELETE' ? undefined : {} });
    ok(r.status === 403 && /accès est limité/.test(r.body?.message ?? ''), `${method} ${path.replace(scope.id, ':id')} by a limited member: 403 (${r.status})`);
  }
  ok((await api('/integrations/microsoft', { token: S })).status === 200, 'reading the state of the directory stays possible');
  ok((await api('/integrations/microsoft/connect', { method: 'POST', token: T, body: {} })).status !== 403, 'the owner is not refused by this rule');

  console.log('\nOpposition list of erased people (decision of 2026-12-11)');
  const toErase = await person(T, 'erase1');
  const eraseRes = await api(`/employees/${toErase.id}/erase`, { method: 'POST', token: T });
  ok(eraseRes.status < 300, `setup: the person is erased (${eraseRes.status})`);
  const row = sql(`select email || '|' || coalesce(erased_email_hash, '') || '|' || coalesce(erased_directory_hash, '') from employees where id = '${toErase.id}';`).split('|');
  const expected = createHash('sha256').update([orgA.id, 'email', mail('erase1')].join('|')).digest('hex');
  ok(row[0].endsWith('@deleted.invalid') && row[1] === expected, 'the erased row keeps the fingerprint of the address, and not the address');
  ok(!sql(`select row_to_json(e)::text from employees e where id = '${toErase.id}';`).includes(mail('erase1')), 'the address itself is nowhere on the row');
  ok((await api(`/employees/${toErase.id}/erase`, { method: 'POST', token: T })).status < 300 && sql(`select erased_email_hash from employees where id = '${toErase.id}';`) === expected, 'erasing again keeps the same fingerprint');

  console.log('\nGDPR export and the permissions of the other modules (E4)');
  const scenarios = (await api('/scenarios', { token: T })).body;
  const campaign = (await api('/campaigns', { method: 'POST', token: T, body: { name: `Emp audit ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0]?.id, employeeIds: [inA.id] } })).body;
  const launch = (await api(`/campaigns/${campaign.id}/launch`, { method: 'POST', token: T })).body;
  ok(Boolean(await waitFor(async () => (await api(`/campaigns/${campaign.id}`, { token: T })).body.status === 'COMPLETED', 90_000)), 'setup: a real campaign (fake SMTP) reaches the person');
  await fetch(launch._devTrackingUrls[0].trackingUrl, { redirect: 'manual' });
  const R = await invite(T, 'rh', { role: 'ANALYST', permissionGrants: ['employees.export'], permissionRevokes: ['campaigns.results.view', 'campaigns.view', 'training.view'] });
  const history = await api(`/employees/${inA.id}/history`, { token: R });
  ok(history.status === 200 && history.body.campaigns.length === 0 && history.body.access.campaigns === false, 'regression: the history withholds the campaign results from this role, and says so');
  const exported = await api(`/employees/${inA.id}/export`, { token: R });
  ok(exported.status === 200, `setup: the role may export the person (${exported.status})`);
  ok(exported.status === 200 && (exported.body.campaigns ?? []).length === 0 && !/CLICKED/.test(exported.text), 'E4: the GDPR export does not hand this role the simulation results it may not read');
  ok(exported.status === 200 && exported.body.withheld?.includes('campaigns'), 'E4: … and says what it withheld');
  const fullExport = await api(`/employees/${inA.id}/export`, { token: T });
  ok(fullExport.body.campaigns?.length === 1, 'E4: the owner\'s export still holds the campaign');

  console.log('\nMalformed ids in a query string (E5)');
  for (const path of ['/employees/export.csv?ids=abc', '/employees/ids?groupId=abc', '/employees?groupId=abc&page=1', '/employees/segments?groupId=abc', '/employees/export.csv?groupId=abc']) {
    const r = await api(path, { token: T });
    ok(r.status === 400, `E5: ${path} → 400 (${r.status})`);
  }
  ok((await api('/employees?groupId=none&page=1', { token: T })).status === 200, 'E5: « none » (people in no group) is still accepted');
  const badPage = await api('/employees?page=abc&limit=xyz', { token: T });
  ok(badPage.status === 200 && badPage.body.page === 1 && badPage.body.pageSize === 25, `page=abc&limit=xyz fall back to page 1 of 25 (${badPage.body?.page}, ${badPage.body?.pageSize})`);

  console.log('\nTenant isolation (organisation B against A)');
  const bPerson = await person(TB, 'b1');
  const bGroup = (await api('/groups', { method: 'POST', token: TB, body: { name: `B ${stamp}`, employeeIds: [bPerson.id] } })).body;
  const id = bPerson.id;
  for (const [method, path, body] of [
    ['GET', `/employees/${id}`], ['PATCH', `/employees/${id}`, { firstName: 'X' }], ['DELETE', `/employees/${id}`], ['GET', `/employees/${id}/history`], ['GET', `/employees/${id}/events`],
    ['GET', `/employees/${id}/export`], ['POST', `/employees/${id}/erase`], ['POST', `/employees/${id}/restore`], ['DELETE', `/employees/${id}/avatar`], ['POST', `/employees/${id}/portal-links/revoke`],
    ['POST', '/employees/bulk/status', { employeeIds: [id], status: 'INACTIVE' }], ['POST', '/employees/bulk/delete', { employeeIds: [id] }], ['POST', '/employees/bulk/restore', { employeeIds: [id] }],
    ['POST', '/employees/bulk/groups', { employeeIds: [inA.id], addGroupIds: [bGroup.id] }], ['PATCH', `/employees/${inA.id}`, { groupIds: [bGroup.id] }], ['POST', '/employees', { email: mail('x1'), firstName: 'X', lastName: 'Y', groupIds: [bGroup.id] }],
    ['PATCH', `/groups/${bGroup.id}`, { name: 'Pwned' }], ['DELETE', `/groups/${bGroup.id}`],
  ]) {
    const r = await api(path, { method, token: T, body });
    ok([403, 404].includes(r.status), `${method} ${path.replace(id, ':B').replace(bGroup.id, ':Bgroup').replace(inA.id, ':A')} from A → ${r.status}`);
  }
  const bAfter = (await api(`/employees/${id}`, { token: TB })).body;
  ok(bAfter.firstName === 'Fnb1' && bAfter.status === 'ACTIVE' && bAfter.groups.length === 1, 'the person of B is unchanged');
  ok((await api(`/groups`, { token: TB })).body.some((x) => x.id === bGroup.id && x.name === `B ${stamp}`), 'the group of B is unchanged');
  const g2 = await api('/groups', { method: 'POST', token: T, body: { name: `Steal ${stamp}`, employeeIds: [id] } });
  ok(g2.status >= 400 || (await api(`/employees?groupId=${g2.body.id}&page=1`, { token: T })).body.total === 0, 'a group of A never takes a person of B');
  for (const path of [`/employees?groupId=${bGroup.id}&page=1`, `/employees?ids=${id}&page=1`, `/employees/ids?groupId=${bGroup.id}`, `/employees/export.csv?ids=${id}`, `/employees/export.csv?groupId=${bGroup.id}`, `/employees?search=${encodeURIComponent(mail('b1'))}&page=1`]) {
    const r = await api(path, { token: T });
    ok(r.status === 200 && !r.text.includes(id) && !r.text.includes(mail('b1')), `${path.replace(id, ':B').replace(bGroup.id, ':Bgroup')} from A: nothing of B`);
  }
  const bJob = await importCsv(TB, `email\n${mail('b2')}\n`);
  ok((await api(`/employees/import/${bJob.body?.id}`, { token: T })).status === 404, 'an import job of B, read from A: 404');
  ok((await api('/employees/import', { method: 'POST', token: T, body: { csv: `email\n${mail('b1')}\n` } })).status < 300 && (await api(`/employees/${id}`, { token: TB })).body.firstName === 'Fnb1', 'importing the address of a person of B creates a person in A, B is untouched');

  console.log('\nImport scenarios');
  const preview2 = async (text) => api('/employees/import/preview', { method: 'POST', token: T, body: { csv: text } });
  ok((await preview2('')).status === 400, 'an empty file: 400');
  ok((await preview2('email,firstName\n')).status === 200 && (await preview2('email,firstName\n')).body.fileRows === 0, 'headers only: nothing to import');
  ok((await preview2('nom,courriel\nA,a@example.com\n')).status === 400, 'no e-mail column: 400 with the reason');
  const mixed = await preview2(`﻿email;prénom;nom;couleur\n${mail('acc')};Élodie;Dûrand-Lâ;bleu\nnot-an-email;X;Y;z\n${mail('acc')};Dup;Dup;x\n${mail('long')};${'a'.repeat(130)};B;c\n=1+1@example.com;=HYPERLINK("x");B;\n`);
  const rows = Object.fromEntries((mixed.body?.rows ?? []).map((r) => [r.row, r]));
  ok(mixed.status === 200 && mixed.body.delimiter === ';' && mixed.body.ignoredColumns.includes('couleur'), 'semicolons, BOM, accents and an unknown column are understood');
  ok(rows[2]?.action === 'create' && rows[2]?.person?.firstName === 'Élodie', 'accents are kept');
  ok(rows[3]?.action === 'invalid' && rows[4]?.action === 'skip' && rows[4]?.code === 'DUPLICATE_IN_FILE' && rows[5]?.action === 'invalid', 'an invalid address, a duplicate of the file and a name too long are refused line by line');
  const tooMany = await preview2(`email\n${Array.from({ length: 2001 }, (_, i) => `x${i}-${stamp}@example.com`).join('\n')}\n`);
  ok(tooMany.status === 413, `2 001 lines: refused as a whole, not cut (${tooMany.status})`);
  const csvOk = `email,firstName,lastName\n${mail('i1')},Ana,Un\n${mail('i2')},Ben,Deux\n`;
  const [first, second] = await Promise.all([importCsv(T, csvOk), importCsv(T, csvOk)]);
  const createdCount = (await api(`/employees?search=${encodeURIComponent(`-${stamp}@example.com`)}&page=1&limit=200`, { token: T })).body.items.filter((e) => [mail('i1'), mail('i2')].includes(e.email)).length;
  ok(createdCount === 2 && [first.status, second.status].every((s) => s < 300 || s === 409), `two simultaneous confirmations of the same file: each person once (${createdCount}; ${first.status}/${second.status})`);
  const again = await importCsv(T, csvOk);
  ok(again.status < 300 && again.body.successCount === 0, 'importing the same file again changes nothing');

  console.log('\nCSV injection and stored content');
  await person(T, 'formula', { firstName: '=HYPERLINK("http://evil")', lastName: '+SUM(1)' });
  const exportText = (await api(`/employees/export.csv?search=${encodeURIComponent(mail('formula'))}`, { token: T })).text;
  ok(/'=HYPERLINK/.test(exportText) && /'\+SUM/.test(exportText) && !/,=HYPERLINK/.test(exportText), 'formulas in names are neutralised in the export');
  const xss = await person(T, 'xss', { firstName: '<img src=x onerror=alert(1)>', lastName: 'X' });
  ok((await api(`/employees/${xss.id}`, { token: T })).body.firstName === '<img src=x onerror=alert(1)>', 'a name is stored as typed (React escapes it on display; never rendered as HTML)');
  ok((await api('/employees', { method: 'POST', token: T, body: { email: mail('massassign'), firstName: 'M', lastName: 'A', organizationId: orgB.id, externalId: 'x', status: 'INACTIVE', deletedAt: '2020-01-01' } })).status === 400, 'unknown fields (organizationId, externalId, deletedAt…) are refused');
  ok((await api('/employees', { method: 'POST', token: T, body: { email: 'not-an-email', firstName: 'A', lastName: 'B' } })).status === 400, 'an invalid address is refused by the server');
  ok((await api('/employees', { method: 'POST', token: T, body: { email: mail('in1'), firstName: 'A', lastName: 'B' } })).status === 409, 'an address already present: 409');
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
    const login = await api('/auth/login', { method: 'POST', body: { email: org.email, password: PASSWORD } });
    if (login.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: login.body.accessToken, body: { confirmName: org.name, password: PASSWORD } });
    if (admin && org.id) ok((await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.accessToken })).status < 300, `cleanup: ${org.name} erased`);
    else console.error(`!! organisation NOT erased: ${org.name} (${org.id})`);
  }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
