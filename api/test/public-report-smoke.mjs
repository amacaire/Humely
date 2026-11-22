// Smoke test of the PUBLIC share link of a campaign report (`GET /api/v1/public/report/:token`, no account): what it may say, and when it must say nothing.
// Throw-away organisation, @example.com recipients, a local recording SMTP (nothing is ever sent). Erased in `finally`.
//   - the response is an allow-list: no internal id, no other campaign, no lure details, no per-person statistics;
//   - under the organisation's confidentiality threshold (default 5) it holds NO figure at all;
//   - rotating / revoking / expiring a link answers 410 INVALID, the same answer as an unknown one; the response is no-store.
// Usage (API running, TRACKING_MIN_HUMAN_CLICK_SECONDS=0): node test/public-report-smoke.mjs
import net from 'node:net';
import { execFileSync } from 'node:child_process';

const API = process.env.API_URL ?? 'http://localhost:3001/api/v1';
const PASSWORD = 'Password123!';
const sql = (q) => execFileSync('docker', ['exec', 'phishaware-postgres', 'psql', '-U', 'postgres', '-d', 'phishaware', '-At', '-c', q], { encoding: 'utf8' }).trim();
let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed += 1; console.log(`  ✓ ${m}`); } else { failed += 1; console.error(`  ✗ ${m}`, d ?? ''); } };
async function api(path, { method = 'GET', body, token } = {}) {
  const r = await fetch(`${API}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* */ }
  return { status: r.status, body: j, headers: r.headers };
}
const must = (r, what) => { if (r.status >= 400) throw new Error(`${what} -> ${r.status} ${JSON.stringify(r.body)?.slice(0, 200)}`); return r.body; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const smtp = net.createServer((socket) => {
  let buf = ''; let inData = false;
  socket.on('error', () => {}); socket.write('220 rec\r\n');
  socket.on('data', (c) => { buf += c.toString(); for (let i = buf.indexOf('\r\n'); i !== -1; i = buf.indexOf('\r\n')) { const line = buf.slice(0, i); buf = buf.slice(i + 2);
    if (inData) { if (line === '.') { inData = false; socket.write('250 ok\r\n'); } continue; }
    const cmd = line.toUpperCase();
    if (cmd.startsWith('EHLO') || cmd.startsWith('HELO')) socket.write('250-rec\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n');
    else if (cmd.startsWith('AUTH')) socket.write('235 ok\r\n'); else if (cmd === 'DATA') { inData = true; socket.write('354 go\r\n'); }
    else if (cmd === 'QUIT') { socket.write('221 bye\r\n'); socket.end(); } else socket.write('250 ok\r\n'); } });
});
await new Promise((r) => smtp.listen(0, '127.0.0.1', r));

const stamp = Date.now();
const org = { name: `Rapport public ${stamp}`, email: `public-report-${stamp}@example.com`, token: null };
try {
  const s = must(await api('/auth/signup', { method: 'POST', body: { name: 'Owner', organizationName: org.name, email: org.email, password: PASSWORD } }), 'signup');
  org.token = s.accessToken;
  must(await api('/settings/smtp', { method: 'PUT', token: org.token, body: { host: '127.0.0.1', port: smtp.address().port, encryption: 'NONE', username: 'u', password: 'not-a-secret', fromEmail: 'pub@example.com', fromName: 'Pub' } }), 'smtp');
  const people = [];
  for (let i = 0; i < 7; i += 1) people.push(must(await api('/employees', { method: 'POST', token: org.token, body: { email: `pub-${i}-${stamp}@example.com`, firstName: `Prenom${i}`, lastName: 'Secret' } }), 'employee'));
  const scenarios = must(await api('/scenarios', { token: org.token }), 'scenarios');

  async function run(name, subset, plan) {
    const c = must(await api('/campaigns', { method: 'POST', token: org.token, body: { name, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0]?.id, employeeIds: subset.map((p) => p.id) } }), 'campaign');
    const launch = must(await api(`/campaigns/${c.id}/launch`, { method: 'POST', token: org.token }), 'launch');
    for (let a = 0; a < 60; a += 1) { const r = await api(`/campaigns/${c.id}/report`, { token: org.token }); if (r.body?.kpis?.sent >= subset.length) break; await sleep(500); }
    for (let i = 0; i < launch._devTrackingUrls.length; i += 1) {
      const u = launch._devTrackingUrls[i]; const t = u.trackingUrl.split('/t/')[1];
      if (plan(i) === 'clicked') { await fetch(`${u.trackingUrl}/pixel`); await fetch(u.trackingUrl, { redirect: 'manual' }); }
      if (plan(i) === 'reported') { await fetch(`${u.trackingUrl}/pixel`); await api(`/public/simulation/${t}/report`, { method: 'POST' }); }
    }
    const share = must(await api(`/campaigns/${c.id}/report/share`, { method: 'POST', token: org.token, body: { expiresInDays: 7 } }), 'share');
    return { id: c.id, token: share.url.split('/r/')[1] };
  }

  console.log('\nBelow the confidentiality threshold a campaign publishes no figure');
  const small = await run(`Trois ${stamp}`, people.slice(0, 3), (i) => (i === 0 ? 'clicked' : 'none'));
  const smallRes = await api(`/public/report/${small.token}`);
  ok(smallRes.status === 200, 'the link answers');
  ok(smallRes.body.privacy.suppressed === true && smallRes.body.results === null, `3 recipients, threshold ${smallRes.body.privacy.minGroupSize}: no results`);
  ok(!/clickRate|reportRate|submitted|funnel|"sent"/.test(JSON.stringify(smallRes.body)), 'and not one figure in the payload');
  ok(smallRes.body.campaign.name === `Trois ${stamp}`, 'the campaign name and context are still there');

  console.log('\nA large enough campaign: an allow-listed report');
  const big = await run(`Sept ${stamp}`, people, (i) => (i < 2 ? 'clicked' : i < 4 ? 'reported' : 'none'));
  const res = await api(`/public/report/${big.token}`);
  const flat = JSON.stringify(res.body);
  ok(res.status === 200 && res.body.privacy.suppressed === false && res.body.results?.sent === 7, 'results are present for 7 recipients');
  ok(Object.keys(res.body).sort().join() === 'campaign,generatedAt,organization,privacy,results,version', `top-level keys are the allow-list (${Object.keys(res.body)})`);
  ok(Object.keys(res.body.campaign).sort().join() === 'completedAt,name,observationDays,scenario,startedAt,status', 'campaign has no id, objective or dates beyond the allow-list');
  ok(!/@example\.com|Prenom\d|Secret/.test(flat), 'no recipient name or e-mail anywhere');
  ok(!/"id":"[0-9a-f]{8}-|campaignId|recipientId|employeeId|previousCampaign|redFlags|senderName|"subject"|"people"|"timing"|narrative|insights|excludedInteractions/.test(flat), 'no internal id, no other campaign, no lure details, no per-person statistics');
  ok(res.body.results.funnel.every((f) => Object.keys(f).sort().join() === 'key,rateOfSent,unique'), 'the funnel counts people only (no event totals)');
  ok(res.body.results.analysis && !/groups-over|training-gap|score-change|timing|excluded/.test(JSON.stringify(res.body.results.analysis.findings.map((f) => f.id))), 'the analysis holds no group, training, previous-campaign or measurement finding');
  ok(res.body.results.analysis.actions.every((a) => Object.keys(a).sort().join() === 'action,figure,id,priority'), 'recommendations carry the gesture and its figure only');
  ok(res.headers.get('cache-control') === 'no-store', 'the response is no-store');

  console.log('\nThe link lifecycle');
  const rotated = must(await api(`/campaigns/${big.id}/report/share`, { method: 'POST', token: org.token, body: { expiresInDays: 7 } }), 'rotate');
  const t2 = rotated.url.split('/r/')[1];
  ok((await api(`/public/report/${big.token}`)).status === 410, 'rotating invalidates the previous link');
  ok((await api(`/public/report/${t2}`)).status === 200, 'the new one works');
  sql(`update campaigns set report_share_expires_at = now() - interval '1 minute' where id='${big.id}'`);
  const expired = await api(`/public/report/${t2}`);
  const unknown = await api('/public/report/not-a-real-token');
  ok(expired.status === 410 && unknown.status === 410 && JSON.stringify(expired.body).replace(/"requestId":"[^"]*"/, '') === JSON.stringify(unknown.body).replace(/"requestId":"[^"]*"/, ''), 'an expired link answers exactly like an unknown one');
  const t3 = must(await api(`/campaigns/${big.id}/report/share`, { method: 'POST', token: org.token, body: {} }), 'reissue').url.split('/r/')[1];
  must(await api(`/campaigns/${big.id}/report/share`, { method: 'DELETE', token: org.token }), 'revoke');
  ok((await api(`/public/report/${t3}`)).status === 410, 'revoking switches the link off at once');
} catch (error) {
  failed += 1;
  console.error('  ✗ aborted:', error.message);
} finally {
  smtp.close();
  // The documented clean-up: the owner asks, the platform admin executes.
  if (org.token) {
    const orgId = sql(`select id from organizations where name = '${org.name}'`);
    await api('/organizations/me/deletion-request', { method: 'POST', token: org.token, body: { confirmName: org.name, password: PASSWORD } });
    const admin = await api('/auth/admin/login', { method: 'POST', body: { email: process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io', password: process.env.SMOKE_ADMIN_PASSWORD ?? 'password' } });
    if (admin.body?.accessToken && orgId) {
      const ex = await api(`/admin/organizations/deletion-requests/${orgId}/execute`, { method: 'POST', token: admin.body.accessToken });
      ok(ex.status < 300, `cleanup: ${org.name} erased`);
    }
  }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
