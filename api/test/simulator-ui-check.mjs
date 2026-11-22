// Browser check of the campaign detail page (simulator audit, 2026-11-20): launch and cancel are confirmed first, a double click sends
// one request, Pause/Reprendre really stop and restart the sending, no horizontal scroll at 390 px. Throw-away organisation, @example.com
// recipients, a local recording SMTP slowed down so the campaign stays "sending" long enough to pause it. Erased in `finally`.
//
// Playwright is not a dependency of the project: install playwright-core anywhere (npm i playwright-core@1.57.0) and give its path.
// Usage: PLAYWRIGHT_CORE=/path/node_modules/playwright-core CHROMIUM=/path/chrome-headless-shell \
//        LD_LIBRARY_PATH=<libs extracted with apt-get download, see docs/project memory> node test/simulator-ui-check.mjs [SCREENSHOT_DIR]
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import net from 'node:net';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE ?? 'playwright-core');

const API = 'http://localhost:3001/api/v1';
const WEB = 'http://localhost:3000';
const SHOTS = process.argv[2];
const PASSWORD = 'Password123!';
const sql = (q) => execFileSync('docker', ['exec', 'phishaware-postgres', 'psql', '-U', 'postgres', '-d', 'phishaware', '-At', '-c', q], { encoding: 'utf8' }).trim();
let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed += 1; console.log(`  ✓ ${m}`); } else { failed += 1; console.error(`  ✗ ${m}`, d ?? ''); } };
async function api(path, { method = 'GET', body, token } = {}) {
  const r = await fetch(`${API}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* */ }
  return { status: r.status, body: j };
}
const smtpState = { count: 0, delay: 1500 };
const smtp = net.createServer((socket) => {
  let buf = ''; let inData = false;
  socket.on('error', () => {}); socket.write('220 rec\r\n');
  socket.on('data', (c) => { buf += c.toString(); for (let i = buf.indexOf('\r\n'); i !== -1; i = buf.indexOf('\r\n')) { const line = buf.slice(0, i); buf = buf.slice(i + 2);
    if (inData) { if (line === '.') { inData = false; setTimeout(() => { smtpState.count += 1; socket.write('250 ok\r\n'); }, smtpState.delay); } continue; }
    const cmd = line.toUpperCase();
    if (cmd.startsWith('EHLO') || cmd.startsWith('HELO')) socket.write('250-rec\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n');
    else if (cmd.startsWith('AUTH')) socket.write('235 ok\r\n'); else if (cmd === 'DATA') { inData = true; socket.write('354 go\r\n'); }
    else if (cmd === 'QUIT') { socket.write('221 bye\r\n'); socket.end(); } else socket.write('250 ok\r\n'); } });
});
await new Promise((r) => smtp.listen(0, '127.0.0.1', r));

const stamp = Date.now();
const org = { name: `UI campagne ${stamp}`, email: `ui-camp-${stamp}@example.com`, id: null, token: null, user: null };
let browser = null;
try {
  const s = await api('/auth/signup', { method: 'POST', body: { name: 'Owner', organizationName: org.name, email: org.email, password: PASSWORD } });
  org.id = s.body.user.tenantId; org.token = s.body.accessToken; org.user = s.body.user;
  await api('/settings/smtp', { method: 'PUT', token: org.token, body: { host: '127.0.0.1', port: smtp.address().port, encryption: 'NONE', username: 'u', password: 'not-a-secret', fromEmail: 'ui@example.com', fromName: 'UI' } });
  const people = [];
  for (let i = 0; i < 8; i += 1) people.push((await api('/employees', { method: 'POST', token: org.token, body: { email: `ui-${i}-${stamp}@example.com`, firstName: `P${i}`, lastName: 'UI' } })).body);
  const tpl = (await api('/email-templates', { method: 'POST', token: org.token, body: { name: 'UI', subject: 'Objet', contentType: 'HTML', body: '<p>x <a href="{{link}}">y</a></p>' } })).body;
  const c = (await api('/campaigns', { method: 'POST', token: org.token, body: { name: `Campagne UI ${stamp}`, emailTemplateId: tpl.id, employeeIds: people.map((p) => p.id) } })).body;
  // Product tours would sit on top of the page: marked as seen for this throw-away user.
  sql(`insert into user_product_tours (user_id, status) values ('${org.user.id}', 'DISMISSED') on conflict do nothing`);

  browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell` });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript(([token, user]) => { localStorage.setItem('humely_access_token', token); localStorage.setItem('humely_user', user); }, [org.token, JSON.stringify(org.user)]);
  const page = await context.newPage();
  const launches = [];
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith(`/campaigns/${c.id}/launch`)) launches.push(r.url()); });
  await page.goto(`${WEB}/campaigns/${c.id}`, { waitUntil: 'networkidle' });
  await page.keyboard.press('Escape').catch(() => {});
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/detail-initial.png` });

  console.log('\nLaunch is confirmed first, and a double click sends one request');
  const launchBtn = page.getByRole('button', { name: /^Lancer$/ });
  await launchBtn.dblclick();
  const dialog = page.getByRole('alertdialog');
  await page.waitForTimeout(300);
  ok(await dialog.isVisible(), 'a double click on « Lancer » opens the confirmation and leaves it open; nothing is sent yet');
  ok(launches.length === 0, 'no launch request before the confirmation', launches.length);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/detail-confirm-launch.png` });
  await dialog.getByRole('button', { name: /Lancer maintenant/ }).dblclick();
  await page.waitForTimeout(1500);
  ok(launches.length === 1, `exactly one launch request despite the double click (${launches.length})`);

  console.log('\nWhile sending: Pause is offered and works; the status follows by itself');
  const pause = page.getByRole('button', { name: /^Pause$/ });
  await pause.waitFor({ timeout: 15_000 });
  ok(await pause.isVisible(), 'the Pause button is shown while the campaign is queued or running');
  await pause.click();
  await page.getByRole('button', { name: /^Reprendre$/ }).waitFor({ timeout: 15_000 });
  ok(true, 'after Pause, the page shows « Reprendre » (status PAUSED)');
  const atPause = smtpState.count;
  await page.waitForTimeout(5000);
  ok(smtpState.count - atPause <= 1, `no more e-mails leave once paused (${smtpState.count - atPause} in-flight at most)`);
  ok(sql(`select status from campaigns where id = '${c.id}'`) === 'PAUSED', 'the stored status is PAUSED');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/detail-paused.png` });

  console.log('\nResume, then cancel is confirmed first');
  smtpState.delay = 1500;
  await page.getByRole('button', { name: /^Reprendre$/ }).click();
  await page.getByRole('button', { name: /^Pause$/ }).waitFor({ timeout: 15_000 });
  ok(true, 'after Reprendre, the campaign is sending again');
  await page.getByRole('button', { name: /^Annuler$/ }).click();
  const cancelDialog = page.getByRole('alertdialog');
  ok(await cancelDialog.isVisible() && /plus aucun e-mail ne partira/.test(await cancelDialog.innerText()), 'clicking « Annuler » asks for confirmation first');
  await cancelDialog.getByRole('button', { name: /Annuler la campagne/ }).click();
  await page.waitForTimeout(2500);
  ok(sql(`select status from campaigns where id = '${c.id}'`) === 'CANCELLED', 'the campaign is cancelled');
  const atCancel = smtpState.count;
  await page.waitForTimeout(5000);
  ok(smtpState.count - atCancel <= 1, `nothing leaves after the cancellation (${smtpState.count - atCancel} in-flight at most)`);
  const distinct = Number(sql(`select count(distinct campaign_recipient_id) from campaign_events where campaign_id = '${c.id}' and event_type = 'SENT'`));
  const sentRows = Number(sql(`select count(*) from campaign_events where campaign_id = '${c.id}' and event_type = 'SENT'`));
  ok(distinct === sentRows && distinct < 8, `each recipient was sent at most once (${sentRows} SENT, ${distinct} people, of 8)`);

  console.log('\nReport button settings: the organisation key, and its rotation');
  await page.goto(`${WEB}/settings/report-button`, { waitUntil: 'networkidle' });
  const install = (await api('/report-button/installation', { token: org.token })).body;
  const shown = await page.locator('code').allInnerTexts();
  ok(shown.includes(install.manifestUrl) && shown.includes(install.reportKey), 'the page shows the manifest URL with the key, and the key for Gmail');
  await page.getByRole('button', { name: /Créer une nouvelle clé/ }).first().click();
  const rotateDialog = page.getByRole('alertdialog');
  ok(await rotateDialog.isVisible(), 'creating a new key asks for confirmation first');
  await rotateDialog.getByRole('button', { name: /Créer une nouvelle clé/ }).click();
  await page.waitForTimeout(1500);
  const after = (await api('/report-button/installation', { token: org.token })).body;
  const shownAfter = await page.locator('code').allInnerTexts();
  ok(after.reportKey !== install.reportKey && shownAfter.includes(after.reportKey), 'the new key replaces the old one on the page');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/report-button-settings.png`, fullPage: true });

  console.log('\nMobile width');
  await page.goto(`${WEB}/campaigns/${c.id}`, { waitUntil: 'networkidle' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'networkidle' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(overflow <= 1, `no horizontal scroll at 390 px (${overflow}px)`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/detail-mobile.png`, fullPage: true });
} catch (error) {
  failed += 1; console.error('aborted:', error);
} finally {
  if (browser) await browser.close();
  smtp.close();
  if (org.id) {
    sql(`update campaigns set status = 'CANCELLED' where organization_id = '${org.id}' and status in ('QUEUED','RUNNING','PAUSED','SCHEDULED')`);
    await api('/organizations/me/deletion-request', { method: 'POST', token: org.token, body: { confirmName: org.name, password: PASSWORD } });
    const admin = await api('/auth/admin/login', { method: 'POST', body: { email: 'clara@humely.io', password: 'password' } });
    const del = await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.body?.accessToken });
    console.log(`cleanup: ${del.status < 300 ? 'erased' : `NOT erased ${del.status}`}`);
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
