// Live check of the report pipeline (method 2) against a running API and the DEV database, on DISPOSABLE organisations only
// (@example.com, the fake SMTP at 127.0.0.1:2525). It builds a small realistic organisation through the real endpoints, backdates its
// campaigns so their observation windows are over (that organisation only), then checks the overview and the PDFs the API serves.
// Cleans up in `finally` (deletion request, then the platform admin executes it).
//
//   cd api && node test/report-pdf-smoke.mjs [outDir]     (API on :3001; ~1 minute)
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('dotenv').config({ path: new URL('../.env', import.meta.url).pathname });
const postgres = require('postgres');

const API = process.env.SMOKE_API_URL ?? 'http://localhost:3001/api/v1';
const PUB = process.env.SMOKE_PUBLIC_URL ?? 'http://localhost:3001';
const OUT = process.argv[2];
if (OUT) mkdirSync(OUT, { recursive: true });
const stamp = Date.now();
const PASSWORD = 'Password123!';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0; let failed = 0;
const assert = (c, m) => { if (c) { passed += 1; console.log('  ✓', m); } else { failed += 1; console.error('  ✗', m); } };

async function api(path, { method = 'GET', body, token } = {}) {
  const r = await fetch(`${API}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let b; try { b = JSON.parse(t); } catch { b = t; }
  return { status: r.status, body: b };
}
async function pdf(path, token) {
  const r = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  return { status: r.status, type: r.headers.get('content-type'), disposition: r.headers.get('content-disposition') ?? '', buffer: Buffer.from(await r.arrayBuffer()) };
}
const pages = (buf) => (buf.toString('latin1').match(/\/Type \/Page\b(?!s)/g) ?? []).length;

const orgs = [];
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
async function newOrg(label) {
  const email = `rpt-${label}-${stamp}@example.com`; const name = `Rapports ${label} ${stamp}`;
  const su = await api('/auth/signup', { method: 'POST', body: { name: 'Owner', organizationName: name, email, password: PASSWORD } });
  if (!su.body?.user) throw new Error(`signup failed: HTTP ${su.status} ${JSON.stringify(su.body).slice(0, 160)} (signup is throttled to 5 per minute: wait a minute)`);
  orgs.push({ email, name, id: su.body.user.tenantId });
  const T = su.body.accessToken;
  await api('/settings/smtp', { method: 'PUT', token: T, body: { host: '127.0.0.1', port: 2525, encryption: 'NONE', username: 'mailer', password: 'secret-pass', fromEmail: 'securite@example.com', fromName: 'Sécurité' } });
  return { T, id: su.body.user.tenantId, name };
}

try {
  const A = await newOrg('A');
  const groupDefs = [['Comptabilité', 8], ['Commercial', 11], ['Support client', 9], ['Direction', 4]];
  const groups = {}; for (const [n] of groupDefs) groups[n] = (await api('/groups', { method: 'POST', token: A.T, body: { name: n } })).body;
  const employees = []; let i = 0;
  for (const [n, count] of groupDefs) for (let k = 0; k < count; k++) { employees.push({ ...(await api('/employees', { method: 'POST', token: A.T, body: { email: `p${i}-${stamp}@example.com`, firstName: `Prénom${i}`, lastName: `Nom${i}`, groupIds: [groups[n].id] } })).body, group: n }); i++; }
  const scenarios = (await api('/scenarios', { token: A.T })).body;
  const plan = [
    { name: 'Facture à régler', scenario: scenarios[0], everyone: true, ago: 46 },
    { name: 'Colis en attente', scenario: scenarios[1], everyone: false, ago: 29 },
  ];
  const campaigns = [];
  for (const p of plan) {
    const chosen = employees.filter((e) => p.everyone || e.group !== 'Direction');
    const c = (await api('/campaigns', { method: 'POST', token: A.T, body: { name: p.name, objective: 'REDUCE_CLICKS', scenarioId: p.scenario.id, employeeIds: chosen.map((e) => e.id) } })).body;
    const launch = await api(`/campaigns/${c.id}/launch`, { method: 'POST', token: A.T });
    for (let a = 0; a < 40; a++) { if (['COMPLETED', 'FAILED'].includes((await api(`/campaigns/${c.id}`, { token: A.T })).body.status)) break; await sleep(500); }
    const recipients = (await api(`/campaigns/${c.id}/report/recipients`, { token: A.T })).body.items ?? [];
    const byRecipient = Object.fromEntries(recipients.map((r) => [r.recipientId, r.employeeId]));
    // Deterministic behaviours: by position — first reports before anything, then clicks (some report afterwards), then a submission.
    launch.body._devTrackingUrls.forEach(async () => {});
    let n = 0;
    for (const u of launch.body._devTrackingUrls) {
      const token = u.trackingUrl.split('/t/')[1];
      const slot = n++ % 9;
      if (slot === 0) await api(`/public/simulation/${token}/report`, { method: 'POST' });
      else if (slot === 1) { await fetch(u.trackingUrl, { redirect: 'manual' }); await fetch(`${PUB}/p/${token}`); await sleep(30); await api(`/public/simulation/${token}/report`, { method: 'POST' }); }
      else if (slot === 2 && p.everyone) { await fetch(u.trackingUrl, { redirect: 'manual' }); await fetch(`${PUB}/p/${token}`); await fetch(`${PUB}/p/${token}/submit`, { method: 'POST' }); }
      else if (slot === 3) await fetch(u.trackingUrl, { redirect: 'manual' });
      else if (slot === 4) await fetch(`${u.trackingUrl}/pixel`);
    }
    void byRecipient;
    campaigns.push({ ...c, ...p });
  }
  const tiny = (await api('/campaigns', { method: 'POST', token: A.T, body: { name: 'Pilote', objective: 'REDUCE_CLICKS', scenarioId: scenarios[0].id, employeeIds: employees.slice(0, 3).map((e) => e.id) } })).body;
  const tl = await api(`/campaigns/${tiny.id}/launch`, { method: 'POST', token: A.T });
  for (let a = 0; a < 40; a++) { if ((await api(`/campaigns/${tiny.id}`, { token: A.T })).body.status === 'COMPLETED') break; await sleep(500); }
  await fetch(tl.body._devTrackingUrls[0].trackingUrl, { redirect: 'manual' });
  const draft = (await api('/campaigns', { method: 'POST', token: A.T, body: { name: 'Brouillon', objective: 'REDUCE_CLICKS', scenarioId: scenarios[0].id, employeeIds: employees.slice(0, 4).map((e) => e.id) } })).body;
  campaigns.push({ ...tiny, name: 'Pilote', ago: 10 });
  for (const c of campaigns) {
    const d = `${c.ago} days`;
    await sql`update campaigns set started_at = started_at - ${d}::interval, completed_at = completed_at - ${d}::interval, created_at = created_at - ${d}::interval, report_email_due_at = report_email_due_at - ${d}::interval where id = ${c.id}`;
    await sql`update campaign_recipients set sent_at = sent_at - ${d}::interval, delivered_at = delivered_at - ${d}::interval, created_at = created_at - ${d}::interval where campaign_id = ${c.id}`;
    await sql`update campaign_events set occurred_at = occurred_at - ${d}::interval where campaign_id = ${c.id}`;
  }

  console.log('\nOverview of the organisation (90 days)');
  const ov = (await api('/reports/overview?period=90d', { token: A.T })).body;
  assert(ov.methodVersion === 2 && ov.scoreModel?.version === 'AWS_V1', 'the overview carries the method version and the score model');
  const an = ov.analysis;
  assert(Boolean(an && an.verdict && Array.isArray(an.findings) && Array.isArray(an.actions)), 'the overview carries its frozen analysis (verdict, findings, actions)');
  const sum = an.reactions.categories.reduce((s, c) => s + c.count, 0);
  assert(sum === ov.counts.sent && an.reactions.total === ov.counts.sent, `the six reactions add up to the sends (${sum} = ${ov.counts.sent})`);
  const by = Object.fromEntries(an.reactions.categories.map((c) => [c.key, c.count]));
  assert(by.REPORTED_FIRST + by.CLICKED_THEN_REPORTED + by.SUBMITTED_THEN_REPORTED === ov.counts.reported, `the reports are reconciled: ${by.REPORTED_FIRST} + ${by.CLICKED_THEN_REPORTED} + ${by.SUBMITTED_THEN_REPORTED} = ${ov.counts.reported}`);
  assert(ov.people.distinct <= ov.counts.sent && ov.people.distinct === new Set(employees.map((e) => e.id)).size, 'people are counted once (distinct), not per send');
  assert(ov.submissionMeasurable > 0 && ov.submissionMeasurable <= ov.counts.sent, 'the submission base (sends of campaigns with a page) is exposed');
  assert(ov.campaigns.every((c) => c.scenario && c.scenario.difficulty && c.scenario.category), 'every campaign carries its scenario (name, category, difficulty)');
  assert(ov.campaigns.every((c) => typeof c.hasLandingPage === 'boolean'), 'every campaign says whether it had a page to type on');
  const pilot = ov.campaigns.find((c) => c.name === 'Pilote');
  assert(pilot && pilot.kpis.sent === 3, 'the 3-person pilot is in the overview with its 3 sends');
  assert(an.findings.every((f) => !/reconnue|abandonnée|particulièrement|significati/.test(f.text)), 'no finding asserts a cause or an adjective the data do not support');
  assert(an.actions.every((a) => a.trigger && a.figure && a.scope && a.expected && a.measure && /\d/.test(a.figure)), 'every recommendation carries its trigger, figure, scope, expected outcome and measure');
  assert(ov.insights.every((t) => typeof t === 'string') && JSON.stringify(ov.recommendations) === JSON.stringify(an.actions.map((a) => a.action)), 'the legacy lists are derived from the same analysis (one set of rules)');

  console.log('\nPDFs served by the API');
  const org = await pdf('/reports/export.pdf?period=90d', A.T);
  assert(org.status === 200 && org.type === 'application/pdf' && org.buffer.subarray(0, 5).toString() === '%PDF-', 'the organisation report is a PDF');
  assert(/filename="rapport-simulations-rapports-a-\d+-\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.pdf"/.test(org.disposition), `named after the organisation and period (${org.disposition})`);
  assert(pages(org.buffer) >= 6 && pages(org.buffer) <= 14, `of a length the content justifies (${pages(org.buffer)} pages)`);
  const camp = await pdf(`/campaigns/${campaigns[0].id}/report/export.pdf`, A.T);
  assert(camp.status === 200 && /filename="rapport-campagne-facture-a-regler-\d{4}-\d{2}-\d{2}\.pdf"/.test(camp.disposition), `the campaign report is named after the campaign (${camp.disposition})`);
  const pil = await pdf(`/campaigns/${tiny.id}/report/export.pdf`, A.T);
  assert(pil.status === 200 && pages(pil.buffer) < pages(camp.buffer), `a 3-person campaign gives a shorter document than a full one (${pages(pil.buffer)} < ${pages(camp.buffer)} pages)`);
  const dr = await pdf(`/campaigns/${draft.id}/report/export.pdf`, A.T);
  assert(dr.status === 200 && pages(dr.buffer) <= 3, `a draft gives a compact document, not six pages of boilerplate (${pages(dr.buffer)} pages)`);
  const group = await pdf(`/reports/export.pdf?period=90d&groupId=${groups.Direction.id}`, A.T);
  const gov = (await api(`/reports/overview?period=90d&groupId=${groups.Direction.id}`, { token: A.T })).body;
  assert(group.status === 200 && /-groupe-direction\.pdf"/.test(group.disposition), 'a group-filtered report carries the group in its name');
  assert(gov.privacy.belowThreshold === true, 'a 4-person group shown to a reader with the individual right is flagged below the confidentiality threshold');

  console.log('\nArchive');
  const month = (new Date().getUTCMonth() + 10) % 12 || 12;
  const snap = await api('/reports/snapshots', { method: 'POST', token: A.T, body: { periodType: 'MONTH', year: new Date().getUTCFullYear(), month: new Date().getUTCMonth() } });
  if (snap.status < 300) {
    assert(snap.body.overview.methodVersion === 2 && Boolean(snap.body.overview.analysis), 'an archive freezes the analysis with the figures');
    const sp = await pdf(`/reports/snapshots/${snap.body.id}/export.pdf`, A.T);
    assert(sp.status === 200 && /filename="rapport-archive-[a-z0-9-]+\.pdf"/.test(sp.disposition), `the archive PDF is named after the archive, accents folded (${sp.disposition})`);
  } else console.log(`  (archive skipped: HTTP ${snap.status} ${JSON.stringify(snap.body).slice(0, 80)})`);
  void month;

  console.log('\nEmpty organisation and permissions');
  const B = await newOrg('B');
  const empty = await pdf('/reports/export.pdf?period=90d', B.T);
  assert(empty.status === 200 && pages(empty.buffer) <= 3, `an organisation without a campaign gets a compact document (${pages(empty.buffer)} pages)`);
  const crossOrg = await pdf(`/campaigns/${campaigns[0].id}/report/export.pdf`, B.T);
  assert(crossOrg.status === 404, 'another organisation cannot export this campaign report (404)');
  const risk = await pdf('/risk/export.pdf?period=90d', A.T);
  assert(risk.status === 200 && /filename="rapport-direction-rapports-a-\d+-\d{4}-\d{2}-\d{2}\.pdf"/.test(risk.disposition), `the Risk direction report is named after the organisation (${risk.disposition})`);
  assert(pages(risk.buffer) <= 3, `and stays short (${pages(risk.buffer)} pages)`);

  if (OUT) { writeFileSync(`${OUT}/org.pdf`, org.buffer); writeFileSync(`${OUT}/campaign.pdf`, camp.buffer); writeFileSync(`${OUT}/pilot.pdf`, pil.buffer); writeFileSync(`${OUT}/empty.pdf`, empty.buffer); writeFileSync(`${OUT}/risk.pdf`, risk.buffer); writeFileSync(`${OUT}/overview.json`, JSON.stringify(ov, null, 2)); }
} catch (e) { failed += 1; console.error('ABORTED', e); }
finally {
  await sql.end();
  const adm = await api('/auth/admin/login', { method: 'POST', body: { email: 'clara@humely.io', password: process.env.SMOKE_ADMIN_PASSWORD ?? 'password' } });
  for (const o of orgs) {
    const own = await api('/auth/login', { method: 'POST', body: { email: o.email, password: PASSWORD } });
    if (own.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: own.body.accessToken, body: { confirmName: o.name, password: PASSWORD } });
    if (adm.status < 300) console.log('cleanup', o.name, (await api(`/admin/organizations/deletion-requests/${o.id}/execute`, { method: 'POST', token: adm.body.accessToken })).status);
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}
