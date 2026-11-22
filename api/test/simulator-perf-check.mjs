#!/usr/bin/env node
// Simulator performance measurements (2026-11-20 audit), against the RUNNING dev API, on ONE throw-away organisation erased in a
// `finally`. Volumes are written straight into the dev database for that organisation (the trial caps campaigns at 50 recipients).
// All e-mail goes to a recording SMTP server started here on 127.0.0.1; recipients are @example.com addresses.
//
// Measures: GET /studio/assets with many assets and templates; GET /campaigns weight and time with many campaigns carrying
// frozen template copies; POST /campaigns/:id/launch latency with 1 000 recipients; time until such a campaign is fully sent.
//
// Usage: node test/simulator-perf-check.mjs [API_URL]

import { execFileSync } from 'node:child_process';
import net from 'node:net';

const API_URL = process.argv[2] ?? process.env.SMOKE_API_URL ?? 'http://localhost:3001/api/v1';
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';
const PASSWORD = 'Password123!';
const sql = (query) => execFileSync('docker', ['exec', 'phishaware-postgres', 'psql', '-U', 'postgres', '-d', 'phishaware', '-At', '-c', query], { encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(path, { method = 'GET', body, token } = {}) {
  const t0 = performance.now();
  const response = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  const ms = performance.now() - t0;
  let json = null;
  try { json = JSON.parse(text); } catch { /* */ }
  return { status: response.status, body: json, bytes: Buffer.byteLength(text), ms };
}
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
async function timed(label, fn, runs = 5) {
  const samples = [];
  let last = null;
  for (let i = 0; i < runs; i += 1) { last = await fn(); samples.push(last.ms); }
  console.log(`  ${label}: median ${median(samples).toFixed(0)} ms (min ${Math.min(...samples).toFixed(0)}, max ${Math.max(...samples).toFixed(0)}), ${(last.bytes / 1024).toFixed(1)} KiB, status ${last.status}`);
  return last;
}

function recordingSmtp() {
  const state = { count: 0 };
  const server = net.createServer((socket) => {
    let buffer = ''; let inData = false;
    socket.on('error', () => {});
    socket.write('220 rec\r\n');
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      for (let i = buffer.indexOf('\r\n'); i !== -1; i = buffer.indexOf('\r\n')) {
        const line = buffer.slice(0, i); buffer = buffer.slice(i + 2);
        if (inData) { if (line === '.') { inData = false; state.count += 1; socket.write('250 ok\r\n'); } continue; }
        const cmd = line.toUpperCase();
        if (cmd.startsWith('EHLO') || cmd.startsWith('HELO')) socket.write('250-rec\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n');
        else if (cmd.startsWith('AUTH')) socket.write('235 ok\r\n');
        else if (cmd === 'DATA') { inData = true; socket.write('354 go\r\n'); }
        else if (cmd === 'QUIT') { socket.write('221 bye\r\n'); socket.end(); }
        else socket.write('250 ok\r\n');
      }
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ state, port: server.address().port, close: () => new Promise((r) => server.close(r)) })));
}

const stamp = Date.now();
const org = { name: `Perf simulateur ${stamp}`, email: `perf-sim-${stamp}@example.com`, id: null, token: null };
let smtp = null;
try {
  smtp = await recordingSmtp();
  const signup = await api('/auth/signup', { method: 'POST', body: { name: 'Owner', organizationName: org.name, email: org.email, password: PASSWORD } });
  if (signup.status >= 300) throw new Error(`signup ${signup.status}`);
  org.id = signup.body.user.tenantId;
  org.token = signup.body.accessToken;
  await api('/settings/smtp', { method: 'PUT', token: org.token, body: { host: '127.0.0.1', port: smtp.port, encryption: 'NONE', username: 'mailer', password: 'not-a-secret', fromEmail: 'perf@example.com', fromName: 'Perf' } });

  // --- Visual assets: 80 assets, 60 page + 60 e-mail templates with large bodies, 40 campaigns with frozen copies ---
  const bigBody = `<div>${'<p>Lorem ipsum dolor sit amet, consectetur adipiscing elit. </p>'.repeat(400)}</div>`;
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  sql(`insert into studio_assets (organization_id, name, category, mime, size_bytes, width, height, data) select '${org.id}', 'asset ' || g, 'Images', 'image/png', 68, 1, 1, decode('${png}', 'base64') from generate_series(1, 80) g`);
  const someAsset = sql(`select id from studio_assets where organization_id = '${org.id}' limit 1`);
  sql(`insert into page_templates (organization_id, name, category, content_type, body, is_active) select '${org.id}', 'page ' || g, 'Général', 'HTML', '${bigBody.replace(/'/g, "''")}<img src="/studio-assets/${someAsset}">', true from generate_series(1, 60) g`);
  sql(`insert into email_templates (organization_id, name, subject, category, content_type, body, is_active) select '${org.id}', 'mail ' || g, 'Objet', 'Général', 'HTML', '${bigBody.replace(/'/g, "''")}', true from generate_series(1, 60) g`);
  const person = (await api('/employees', { method: 'POST', token: org.token, body: { email: `perf-1-${stamp}@example.com`, firstName: 'P', lastName: 'One' } })).body;
  const tpl = (await api('/email-templates', { method: 'POST', token: org.token, body: { name: 'Perf', subject: 'Objet {{first_name}}', contentType: 'HTML', body: `${bigBody}<a href="{{link}}">x</a>` } })).body;
  for (let i = 0; i < 40; i += 1) {
    const r = await api('/campaigns', { method: 'POST', token: org.token, body: { name: `Perf ${i}`, emailTemplateId: tpl.id, employeeIds: [person.id] } });
    if (r.status >= 300) throw new Error(`campaign ${i}: ${r.status}`);
  }

  console.log('\nMeasurements');
  await timed('GET /studio/assets (80 assets, 120 large templates, 40 campaigns)', () => api('/studio/assets', { token: org.token }));
  await timed('GET /campaigns (40 campaigns with a frozen ~25 KiB e-mail copy each)', () => api('/campaigns', { token: org.token }));

  // --- Launch with 1 000 recipients ---
  const draft = (await api('/campaigns', { method: 'POST', token: org.token, body: { name: 'Perf launch', emailTemplateId: tpl.id, employeeIds: [person.id] } })).body;
  sql(`insert into employees (organization_id, email, first_name, last_name) select '${org.id}', 'perf-bulk-' || g || '-${stamp}@example.com', 'Bulk', 'N' || g from generate_series(1, 999) g`);
  sql(`insert into campaign_recipients (campaign_id, employee_id, tracking_token_hash) select '${draft.id}', e.id, md5(random()::text || e.id::text) from employees e where e.organization_id = '${org.id}' and e.email like 'perf-bulk-%'`);
  const before = smtp.state.count;
  const launch = await api(`/campaigns/${draft.id}/launch`, { method: 'POST', token: org.token });
  console.log(`  POST /campaigns/:id/launch (1 000 recipients): ${launch.ms.toFixed(0)} ms, status ${launch.status}, mode ${launch.body?.mode}`);
  const t0 = performance.now();
  let status = null;
  // While the campaign is being sent, how long does the API take to answer anybody else? (A synchronous computation per e-mail blocks
  // the event loop for every organisation.) One small request every 100 ms; latencies kept.
  const probes = [];
  let probing = true;
  const prober = (async () => {
    while (probing) {
      const p0 = performance.now();
      await fetch(`${API_URL.replace(/\/api\/v1\/?$/, '')}/api/v1/health`).then((r) => r.text()).catch(() => null);
      probes.push(performance.now() - p0);
      await sleep(100);
    }
  })();
  while (performance.now() - t0 < 600_000) {
    status = sql(`select status from campaigns where id = '${draft.id}'`);
    if (status === 'COMPLETED' || status === 'FAILED') break;
    await sleep(500);
  }
  probing = false;
  await prober;
  const sorted = [...probes].sort((a, b) => a - b);
  console.log(`  delivery of 1 000 e-mails: ${((performance.now() - t0) / 1000).toFixed(1)} s after the launch answered, final status ${status}, ${smtp.state.count - before} messages received`);
  console.log(`  API answer time during the delivery (GET /health, ${probes.length} probes): median ${sorted[Math.floor(sorted.length / 2)]?.toFixed(0)} ms, p95 ${sorted[Math.floor(sorted.length * 0.95)]?.toFixed(0)} ms, max ${sorted.at(-1)?.toFixed(0)} ms`);
} catch (error) {
  console.error('aborted:', error);
  process.exitCode = 1;
} finally {
  if (smtp) await smtp.close().catch(() => undefined);
  if (org.id) {
    sql(`update campaigns set status = 'CANCELLED' where organization_id = '${org.id}' and status in ('QUEUED','RUNNING','PAUSED','SCHEDULED')`);
    const admin = await api('/auth/admin/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
    const login = await api('/auth/login', { method: 'POST', body: { email: org.email, password: PASSWORD } });
    if (login.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: login.body.accessToken, body: { confirmName: org.name, password: PASSWORD } });
    const erased = admin.body?.accessToken ? await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.body.accessToken }) : null;
    console.log(`\ncleanup: ${erased?.status < 300 ? 'organisation erased' : `NOT erased (${erased?.status}) — org ${org.id}`}`);
  }
}
