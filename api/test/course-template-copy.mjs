#!/usr/bin/env node
// Course templates: an organisation copies a Humely catalogue course that holds documents/videos. The copy must own its files (private storage, new ids) so
// it previews, publishes and plays like any course of the organisation. Creates a throw-away catalogue course and an organisation, removes both (the catalogue
// course by exact id through psql in the dev container: the API only archives). Usage: node test/course-template-copy.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
const API = 'http://localhost:3001/api/v1';
const j = async (p, o = {}) => { const r = await fetch(API + p, { ...o, headers: { ...(o.raw ? {} : { 'Content-Type': 'application/json' }), ...(o.t ? { Authorization: 'Bearer ' + o.t } : {}) }, body: o.raw ?? o.body }); const text = await r.text(); let body = null; try { body = JSON.parse(text); } catch {} return { status: r.status, body, text }; };
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + m); };
const stamp = Date.now(), email = `tpl-${stamp}@example.com`, orgName = `TplCopy ${stamp}`;
const su = await j('/auth/signup', { method: 'POST', body: JSON.stringify({ name: 'T', organizationName: orgName, email, password: 'password123' }) });
const T = su.body.accessToken, orgId = su.body.user.tenantId;
const admin = (await j('/auth/admin/login', { method: 'POST', body: JSON.stringify({ email: 'clara@humely.io', password: 'password' }) })).body;
const A = admin.accessToken;
let platformId = null, platformFile = null;
const psql = (sql) => execFileSync('docker', ['compose', 'exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', 'phishaware', '-At', '-c', sql], { cwd: '/home/amacaire/phishing-awareness', encoding: 'utf8' });
try {
  const pc = await j('/admin/trainings', { method: 'POST', t: A, body: JSON.stringify({ title: `ZZ modèle de test ${stamp}`, category: 'Test' }) });
  platformId = pc.body.id;
  const form = new FormData(); form.append('file', new Blob([Buffer.from('%PDF-1.7\n%%EOF\n charte modèle')]), 'Charte modèle.pdf');
  const up = await j(`/admin/trainings/${platformId}/files?kind=document`, { method: 'POST', t: A, raw: form });
  ok(up.status < 300 && up.body.assetId, `Humely uploads a document to its catalogue course (${up.status})`);
  platformFile = up.body.assetId;
  const cur = (await j(`/admin/trainings/${platformId}/content`, { t: A })).body;
  await j(`/admin/trainings/${platformId}/content`, { method: 'PATCH', t: A, body: JSON.stringify({ revision: cur.revision, content: { version: 1, objectives: ['x'], sections: [{ id: 's', title: '', items: [{ id: 'd1', type: 'DOCUMENT', title: 'Charte', description: '', assetId: platformFile, fileName: 'Charte modèle.pdf', fileSize: 30 }] }] } }) });
  const pub = await j(`/admin/trainings/${platformId}/publish`, { method: 'POST', t: A });
  ok(pub.status < 300, `and publishes it (${pub.status})`);

  const copy = await j(`/trainings/${platformId}/duplicate`, { method: 'POST', t: T });
  ok(copy.status < 300 && copy.body.id, `an organisation copies the catalogue course (${copy.status})`);
  const content = (await j(`/trainings/${copy.body.id}/content`, { t: T })).body.content;
  const item = content.sections[0].items[0];
  ok(item.type === 'DOCUMENT' && item.assetId && item.assetId !== platformFile, 'the copy points at its OWN file, not the catalogue\'s');
  const grant = await j(`/trainings/${copy.body.id}/files/${item.assetId}/access`, { t: T });
  ok(grant.status === 200, 'the studio can show it (a grant is given)');
  const bytes = await fetch(`http://localhost:3001${grant.body.path}`);
  ok(bytes.status === 200 && (await bytes.text()).includes('charte modèle'), 'and it is the same document');
  ok(existsSync(`/home/amacaire/phishing-awareness/api/storage/course-files/${orgId}/${item.assetId}`), 'stored in the organisation\'s own private folder');
  ok((await j(`/trainings/${copy.body.id}/publish`, { method: 'POST', t: T })).status < 300, 'the copy can be published by the organisation');
  ok((await j(`/trainings/${platformId}/files/${platformFile}/access`, { t: T })).status === 200, 'an organisation may VIEW a published catalogue course\'s file (its preview of the course needs it)');
  const noWrite = new FormData(); noWrite.append('file', new Blob([Buffer.from('%PDF-1.7\n%%EOF\n')]), 'x.pdf');
  ok((await j(`/trainings/${platformId}/files?kind=document`, { method: 'POST', t: T, raw: noWrite })).status === 403, 'but never ADD a file to it (a Humely course cannot be edited)');
  const own = await j('/trainings', { method: 'POST', t: T, body: JSON.stringify({ title: 'Mien', category: 'T' }) });
  const f2 = new FormData(); f2.append('file', new Blob([Buffer.from('%PDF-1.7\n%%EOF\n mien')]), 'a.pdf');
  const upOwn = await j(`/trainings/${own.body.id}/files?kind=document`, { method: 'POST', t: T, raw: f2 });
  const cur2 = (await j(`/trainings/${own.body.id}/content`, { t: T })).body;
  await j(`/trainings/${own.body.id}/content`, { method: 'PATCH', t: T, body: JSON.stringify({ revision: cur2.revision, content: { version: 1, objectives: [], sections: [{ id: 's', title: '', items: [{ id: 'd1', type: 'DOCUMENT', title: 'x', description: '', assetId: upOwn.body.assetId, fileName: 'a.pdf', fileSize: 20 }] }] } }) });
  const own2 = await j(`/trainings/${own.body.id}/duplicate`, { method: 'POST', t: T });
  const c2 = (await j(`/trainings/${own2.body.id}/content`, { t: T })).body.content.sections[0].items[0];
  ok(c2.assetId === upOwn.body.assetId, 'an organisation copying its OWN course keeps sharing the file (no needless duplicate)');
} finally {
  const t = (await j('/auth/login', { method: 'POST', body: JSON.stringify({ email, password: 'password123' }) })).body?.accessToken;
  if (t) await j('/organizations/me/deletion-request', { method: 'POST', t, body: JSON.stringify({ confirmName: orgName, password: 'password123' }) });
  console.log('org cleanup', (await j(`/admin/organizations/deletion-requests/${orgId}/execute`, { method: 'POST', t: A })).status);
  if (platformId && /^[0-9a-f-]{36}$/.test(platformId)) {
    // the throw-away catalogue course (and its files) are removed for good: exact id only
    // its file too (the rows went with the course; the bytes are on disk): this one id only
    if (platformFile && /^[0-9a-f-]{36}$/.test(platformFile)) rmSync(`/home/amacaire/phishing-awareness/api/storage/course-files/platform/${platformFile}`, { force: true });
    console.log('catalogue course cleanup:', psql(`delete from training_modules where id = '${platformId}' and title like 'ZZ modèle de test %' returning id`).trim() || 'nothing deleted');
  }
}
console.log(`${pass} passed, ${fail} failed`);
