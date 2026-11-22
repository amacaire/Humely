#!/usr/bin/env node
// Simulator section audit (2026-11-20): end-to-end checks of the defects found by the audit and of their fixes, against the RUNNING
// dev API, on TWO throw-away organisations erased in a `finally` (procedure of .claude/rules/api.md). Every e-mail goes to a recording
// SMTP server started by this script on 127.0.0.1 (the organisations' own SMTP setting points at it): nothing leaves the machine.
// Recipients are @example.com addresses only.
//
// Usage: node test/simulator-audit-smoke.mjs [API_URL]     (SMOKE_ADMIN_PASSWORD if the platform admin's password is not the seed's)

import { execFileSync } from 'node:child_process';
import net from 'node:net';

const API_URL = process.argv[2] ?? process.env.SMOKE_API_URL ?? 'http://localhost:3001/api/v1';
const PUBLIC_URL = API_URL.replace(/\/api\/v1\/?$/, '');
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';
const PASSWORD = 'Password123!';

let passed = 0;
let failed = 0;
const ok = (condition, message, detail) => {
  if (condition) { passed += 1; console.log(`  ✓ ${message}`); } else { failed += 1; console.error(`  ✗ ${message}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 500)); }
};
async function api(path, { method = 'GET', body, token, headers = {} } = {}) {
  const response = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: response.status, body: json, text, headers: response.headers };
}
// Dev database only, throw-away organisations only.
const sql = (query) => execFileSync('docker', ['exec', 'phishaware-postgres', 'psql', '-U', 'postgres', '-d', 'phishaware', '-At', '-c', query], { encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const redis = (...args) => execFileSync('docker', ['exec', 'phishaware-redis', 'redis-cli', ...args], { encoding: 'utf8' }).trim();
/** The data of every delivery job of this campaign still in Redis (dev Redis). */
function redisJobsFor(campaignId) {
  return redis('--scan', '--pattern', 'bull:campaign-delivery:*').split('\n').filter((k) => /:\d+$/.test(k))
    .map((key) => redis('HGET', key, 'data')).filter((data) => data.includes(campaignId));
}
async function waitFor(check, timeoutMs = 20_000, everyMs = 200) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) { const value = await check(); if (value) return value; await sleep(everyMs); }
  return null;
}

/** A recording SMTP server; `delayMs` slows every accepted message so a test can act while a campaign is being sent. */
async function startRecordingSmtp() {
  const state = { messages: [], delayMs: 0 };
  const server = net.createServer((socket) => {
    let buffer = '';
    let data = '';
    let inData = false;
    let stage = null;
    let mail = { from: '', to: [] };
    socket.on('error', () => {});
    socket.write('220 recorder ESMTP\r\n');
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      for (let i = buffer.indexOf('\r\n'); i !== -1; i = buffer.indexOf('\r\n')) {
        const line = buffer.slice(0, i);
        buffer = buffer.slice(i + 2);
        if (inData) {
          if (line === '.') {
            inData = false;
            const message = { ...mail, raw: data };
            data = '';
            setTimeout(() => { state.messages.push(message); socket.write('250 queued\r\n'); }, state.delayMs);
          } else data += `${line.startsWith('..') ? line.slice(1) : line}\r\n`;
          continue;
        }
        if (stage === 'user') { stage = 'pass'; socket.write('334 UGFzc3dvcmQ6\r\n'); continue; }
        if (stage === 'pass') { stage = null; socket.write('235 ok\r\n'); continue; }
        const cmd = line.toUpperCase();
        if (cmd.startsWith('EHLO') || cmd.startsWith('HELO')) socket.write('250-recorder\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n');
        else if (cmd.startsWith('AUTH PLAIN')) socket.write('235 ok\r\n');
        else if (cmd.startsWith('AUTH LOGIN')) { stage = 'user'; socket.write('334 VXNlcm5hbWU6\r\n'); }
        else if (cmd.startsWith('MAIL FROM')) { mail = { from: line, to: [] }; socket.write('250 ok\r\n'); }
        else if (cmd.startsWith('RCPT TO')) { mail.to.push(line); socket.write('250 ok\r\n'); }
        else if (cmd === 'DATA') { inData = true; socket.write('354 go\r\n'); }
        else if (cmd === 'QUIT') { socket.write('221 bye\r\n'); socket.end(); }
        else socket.write('250 ok\r\n');
      }
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { state, port: server.address().port, close: () => new Promise((resolve) => server.close(resolve)) };
}
const headerOf = (raw, name) => {
  const head = raw.split('\r\n\r\n')[0].replace(/\r\n[ \t]+/g, ' ');
  return head.split('\r\n').filter((l) => l.toLowerCase().startsWith(`${name.toLowerCase()}:`));
};
const recipientsOf = (messages) => messages.flatMap((m) => m.to.map((t) => t.replace(/^RCPT TO:\s*/i, '').replace(/[<>]/g, '').split(' ')[0].toLowerCase()));

const stamp = Date.now();
const orgs = [
  { key: 'A', name: `Simulateur A ${stamp}`, email: `sim-a-${stamp}@example.com`, id: null, token: null },
  { key: 'B', name: `Simulateur B ${stamp}`, email: `sim-b-${stamp}@example.com`, id: null, token: null },
];
const [A, B] = orgs;
const mail = (n) => `${n}-${stamp}@example.com`;
let smtp = null;

async function createMember(org, spec) {
  const { password, firstName, lastName, email, ...access } = spec;
  const invited = await api('/users/invitations', { method: 'POST', token: org.token, body: { emails: [email], ...access } });
  const link = invited.body?.results?.[0]?._devAcceptUrl;
  if (!link) throw new Error(`invitation failed: ${invited.status} ${invited.text}`);
  const accepted = await api(`/public/invitations/${new URL(link).searchParams.get('token')}/accept`, { method: 'POST', body: { firstName, lastName, password } });
  if (accepted.status >= 300) throw new Error(`accept failed: ${accepted.status} ${accepted.text}`);
  const login = await api('/auth/login', { method: 'POST', body: { email, password } });
  if (login.status >= 300) throw new Error(`login failed: ${login.status} ${login.text}`);
  return login.body.accessToken;
}
const person = async (org, n) => {
  const r = await api('/employees', { method: 'POST', token: org.token, body: { email: mail(`${org.key.toLowerCase()}-${n}`), firstName: `P${n}`, lastName: org.key } });
  if (r.status >= 300) throw new Error(`employee ${n}: ${r.status} ${r.text}`);
  return r.body;
};
const emailTemplate = async (org, extra = {}) => {
  const r = await api('/email-templates', { method: 'POST', token: org.token, body: { name: `Modèle ${stamp}`, subject: 'Bonjour {{first_name}}', contentType: 'HTML', body: '<p>Bonjour {{first_name}}, <a href="{{link}}">ouvrir</a></p>', ...extra } });
  if (r.status >= 300) throw new Error(`email template: ${r.status} ${r.text}`);
  return r.body;
};
const campaign = async (org, body) => {
  const r = await api('/campaigns', { method: 'POST', token: org.token, body: { name: `Campagne ${stamp}`, ...body } });
  if (r.status >= 300) throw new Error(`campaign: ${r.status} ${r.text}`);
  return r.body;
};
const statusOf = async (org, id) => (await api(`/campaigns/${id}`, { token: org.token })).body?.status;

try {
  smtp = await startRecordingSmtp();
  for (const org of orgs) {
    const signup = await api('/auth/signup', { method: 'POST', body: { name: 'Owner', organizationName: org.name, email: org.email, password: PASSWORD } });
    if (signup.status >= 300) throw new Error(`signup ${org.key}: ${signup.status} ${signup.text}`);
    org.id = signup.body.user.tenantId;
    org.token = signup.body.accessToken;
    const put = await api('/settings/smtp', { method: 'PUT', token: org.token, body: { host: '127.0.0.1', port: smtp.port, encryption: 'NONE', username: 'mailer', password: 'not-a-secret', fromEmail: `sender-${org.key.toLowerCase()}@example.com`, fromName: `Expéditeur ${org.key}` } });
    if (put.status >= 300) throw new Error(`smtp ${org.key}: ${put.status} ${put.text}`);
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n1. Sender identity cannot be forged through a template name or a subject (CWE-93)');
  {
    const p = await person(A, 'inj');
    const tpl = await emailTemplate(A, { name: 'Support" <ceo@forged.example>, "Service', subject: 'Facture\r\nBcc: spy@forged.example' });
    const c = await campaign(A, { emailTemplateId: tpl.id, employeeIds: [p.id] });
    const before = smtp.state.messages.length;
    const launch = await api(`/campaigns/${c.id}/launch`, { method: 'POST', token: A.token });
    ok(launch.status < 300, 'campaign with a hostile template name launches', launch.body);
    await waitFor(() => smtp.state.messages.length > before);
    const sent = smtp.state.messages.slice(before);
    const from = sent[0] ? headerOf(sent[0].raw, 'From').join(' | ') : '';
    ok(sent.length === 1, 'exactly one message reached the SMTP server', sent.length);
    // The display name may say anything (that is what a simulation's pretext is): what must hold is that the header carries ONE address,
    // the organisation's. Quoted strings (with their escaped quotes) are removed first: what is left outside them is the address list.
    const outsideQuotes = from.replace(/^From:\s*/i, '').replace(/"(?:\\.|[^"\\])*"/g, '');
    const addresses = [...outsideQuotes.matchAll(/<([^>]+)>/g)].map((m) => m[1].toLowerCase());
    ok(sent[0] && addresses.length === 1 && addresses[0] === 'sender-a@example.com' && !/,/.test(outsideQuotes), 'the From header carries one address only, the organisation’s own', { from, addresses });
    ok(sent[0] && /sender-a@example\.com/i.test(from), 'the From header carries the organisation’s verified address', from);
    ok(sent[0] && headerOf(sent[0].raw, 'Bcc').length === 0 && !/spy@forged/i.test(sent[0].to.join(' ')), 'a line break in the subject cannot add a Bcc header or a recipient', sent[0]?.to);
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n2. Pause really stops the sending, and resume sends only what is left (no duplicate)');
  {
    const people = [];
    for (let i = 0; i < 10; i += 1) people.push(await person(A, `pause-${i}`));
    const tpl = await emailTemplate(A, { name: `Pause ${stamp}` });
    const c = await campaign(A, { emailTemplateId: tpl.id, employeeIds: people.map((p) => p.id) });
    smtp.state.delayMs = 700;
    const before = smtp.state.messages.length;
    const launch = await api(`/campaigns/${c.id}/launch`, { method: 'POST', token: A.token });
    ok(launch.status < 300, 'campaign of 10 recipients launches', launch.body);
    await waitFor(async () => (await statusOf(A, c.id)) === 'RUNNING' && smtp.state.messages.length - before >= 2, 20_000, 100);
    const jobs = redisJobsFor(c.id);
    const rawTokens = (launch.body?._devTrackingUrls ?? []).map((u) => u.trackingUrl.split('/t/')[1]);
    ok(jobs.length >= 1 && jobs.every((data) => !rawTokens.some((tk) => data.includes(tk)) && !data.includes('"rawToken"') && data.includes('"sealedToken"')), `the job waiting in Redis holds sealed tokens, never a raw one (${jobs.length} job(s) seen)`);
    const pause = await api(`/campaigns/${c.id}/pause`, { method: 'POST', token: A.token });
    ok(pause.status < 300, 'a running campaign can be paused', pause.body);
    await sleep(4_000);
    const atPause = smtp.state.messages.length - before;
    await sleep(3_000);
    const later = smtp.state.messages.length - before;
    ok(later === atPause && later < 10, `no e-mail leaves while the campaign is paused (${atPause} then ${later} of 10)`);
    ok((await statusOf(A, c.id)) === 'PAUSED', 'the campaign stays PAUSED (the worker does not overwrite it)', await statusOf(A, c.id));
    const resume = await api(`/campaigns/${c.id}/resume`, { method: 'POST', token: A.token });
    ok(resume.status < 300, 'a paused campaign can be resumed', resume.body);
    smtp.state.delayMs = 0;
    await waitFor(async () => (await statusOf(A, c.id)) === 'COMPLETED', 30_000);
    const all = recipientsOf(smtp.state.messages.slice(before));
    ok((await statusOf(A, c.id)) === 'COMPLETED', 'the resumed campaign completes', await statusOf(A, c.id));
    ok(all.length === 10 && new Set(all).size === 10, `every recipient got exactly one e-mail (${all.length} messages, ${new Set(all).size} distinct)`);
    const sentEvents = Number(sql(`select count(*) from campaign_events where campaign_id = '${c.id}' and event_type = 'SENT'`));
    ok(sentEvents === 10, `10 SENT events, one per recipient (${sentEvents})`);
    // A link minted before the pause still works after the resume (tokens of already-sent recipients are never rotated).
    const firstToken = launch.body?._devTrackingUrls?.[0]?.trackingUrl;
    if (firstToken) {
      const click = await fetch(firstToken, { redirect: 'manual' });
      ok(click.status === 302 && !String(click.headers.get('location')).includes('/s/invalid'), 'a link e-mailed before the pause still resolves after the resume', click.headers.get('location'));
    }
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n3. Cancel really stops the sending');
  {
    const people = [];
    for (let i = 0; i < 8; i += 1) people.push(await person(A, `cancel-${i}`));
    const tpl = await emailTemplate(A, { name: `Annulation ${stamp}` });
    const c = await campaign(A, { emailTemplateId: tpl.id, employeeIds: people.map((p) => p.id) });
    smtp.state.delayMs = 700;
    const before = smtp.state.messages.length;
    await api(`/campaigns/${c.id}/launch`, { method: 'POST', token: A.token });
    await waitFor(async () => smtp.state.messages.length - before >= 2, 20_000, 100);
    const cancel = await api(`/campaigns/${c.id}/cancel`, { method: 'POST', token: A.token });
    ok(cancel.status < 300, 'a running campaign can be cancelled', cancel.body);
    await sleep(4_000);
    const atCancel = smtp.state.messages.length - before;
    await sleep(3_000);
    const later = smtp.state.messages.length - before;
    smtp.state.delayMs = 0;
    ok(later === atCancel && later < 8, `no e-mail leaves after the cancellation (${atCancel} then ${later} of 8)`);
    ok((await statusOf(A, c.id)) === 'CANCELLED', 'the campaign stays CANCELLED (never turned COMPLETED by the worker)', await statusOf(A, c.id));
    ok((await api(`/campaigns/${c.id}/resume`, { method: 'POST', token: A.token })).status === 409, 'a cancelled campaign cannot be resumed');
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n4. A launch that cannot prepare its delivery never leaves the campaign stuck in QUEUED');
  {
    const p = await person(A, 'gone');
    const tpl = await emailTemplate(A, { name: `Vide ${stamp}` });
    const c = await campaign(A, { emailTemplateId: tpl.id, employeeIds: [p.id] });
    await api(`/employees/${p.id}`, { method: 'PATCH', token: A.token, body: { status: 'INACTIVE' } });
    const launch = await api(`/campaigns/${c.id}/launch`, { method: 'POST', token: A.token });
    ok(launch.status >= 400 && launch.status < 500, `launching with nobody left is refused with a clear 4xx (${launch.status})`, launch.body);
    const status = await statusOf(A, c.id);
    ok(status !== 'QUEUED', `the campaign is not left QUEUED (now ${status})`);
    ok((await api(`/campaigns/${c.id}`, { method: 'DELETE', token: A.token })).status < 300, 'and it can still be deleted');
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n5. Tenant isolation across every simulator resource');
  {
    const p = await person(A, 'iso');
    const tpl = await emailTemplate(A, { name: `Isolation ${stamp}` });
    const page = await api('/page-templates', { method: 'POST', token: A.token, body: { name: `Page ${stamp}`, contentType: 'HTML', body: '<form><input type="password"><button>Connexion</button></form>' } });
    const c = await campaign(A, { emailTemplateId: tpl.id, landingPageTemplateId: page.body.id, employeeIds: [p.id] });
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    const form = new FormData();
    form.append('file', new Blob([png], { type: 'image/png' }), 'logo.png');
    const asset = await (await fetch(`${API_URL}/studio/assets`, { method: 'POST', headers: { Authorization: `Bearer ${A.token}` }, body: form })).json();
    const checks = [
      ['GET', `/campaigns/${c.id}`], ['GET', `/campaigns/${c.id}/edit`], ['PATCH', `/campaigns/${c.id}`, { name: 'x', emailTemplateId: tpl.id, employeeIds: [p.id] }],
      ['POST', `/campaigns/${c.id}/launch`], ['POST', `/campaigns/${c.id}/duplicate`], ['POST', `/campaigns/${c.id}/cancel`], ['DELETE', `/campaigns/${c.id}`],
      ['GET', `/campaigns/${c.id}/report`], ['GET', `/campaigns/${c.id}/report/recipients`],
      ['GET', `/email-templates/${tpl.id}`], ['GET', `/email-templates/${tpl.id}/preview`], ['PATCH', `/email-templates/${tpl.id}`, { name: 'x', subject: 'x', contentType: 'HTML', body: '<p>x</p>' }],
      ['POST', `/email-templates/${tpl.id}/duplicate`], ['DELETE', `/email-templates/${tpl.id}`],
      ['GET', `/page-templates/${page.body.id}`], ['POST', `/page-templates/${page.body.id}/duplicate`], ['DELETE', `/page-templates/${page.body.id}`],
      ['PATCH', `/studio/assets/${asset.id}`, { name: 'x' }], ['DELETE', `/studio/assets/${asset.id}`], ['PUT', `/studio/favorites/asset/${asset.id}`],
    ];
    for (const [method, path, body] of checks) {
      const r = await api(path, { method, token: B.token, body });
      ok(r.status === 404 || r.status === 403, `org B → ${method} ${path.replace(/[0-9a-f-]{36}/g, ':id')} is refused (${r.status})`);
    }
    const bCampaign = await campaign(B, { emailTemplateId: (await emailTemplate(B)).id, employeeIds: [(await person(B, 'iso')).id] }).catch((e) => ({ error: e.message }));
    const cross = await api('/campaigns', { method: 'POST', token: B.token, body: { name: 'cross', emailTemplateId: tpl.id, employeeIds: [p.id] } });
    ok(cross.status === 404 || cross.status === 400 || cross.status === 422, `org B cannot build a campaign from A's template and A's employee (${cross.status})`);
    ok(!bCampaign.error, 'org B can build its own campaign', bCampaign.error);
    const bAssets = await api('/studio/assets', { token: B.token });
    ok(Array.isArray(bAssets.body) && !bAssets.body.some((a) => a.id === asset.id), "org B's asset library does not list A's image");
    const visual = { version: 1, blocks: [{ id: 'img1', type: 'IMAGE', props: { src: `asset:${asset.id}`, alt: 'x', width: 200, align: 'center', href: null, borderRadius: 0 } }] };
    const aPage = await api('/page-templates', { method: 'POST', token: A.token, body: { name: 'own asset', contentType: 'HTML', editorMode: 'VISUAL', blocks: visual } });
    ok(aPage.status < 300, `control: org A can use its own asset in a visual document (${aPage.status})`, aPage.body);
    const bPage = await api('/page-templates', { method: 'POST', token: B.token, body: { name: 'x', contentType: 'HTML', editorMode: 'VISUAL', blocks: visual } });
    ok(bPage.status >= 400 && /image/i.test(bPage.body?.message ?? ''), `org B cannot reference A's asset in a visual document (${bPage.status} ${bPage.body?.message})`);
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n6. Usage counts never reveal other organisations’ activity');
  {
    const system = (await api('/email-templates?activeOnly=true', { token: B.token })).body.find((t) => t.organizationId === null);
    if (!system) ok(false, 'a system e-mail template exists to test with');
    else {
      const beforeB = system.usageCount;
      const p = await person(A, 'usage');
      await campaign(A, { emailTemplateId: system.id, employeeIds: [p.id] });
      const afterB = (await api('/email-templates', { token: B.token })).body.find((t) => t.id === system.id).usageCount;
      ok(afterB === beforeB && afterB === 0, `org B's usage count of a shared template is its own (before ${beforeB}, after ${afterB})`);
      const afterA = (await api('/email-templates', { token: A.token })).body.find((t) => t.id === system.id).usageCount;
      ok(afterA === 1, `org A sees its own use of it (${afterA})`);
    }
    const systemPage = (await api('/page-templates?activeOnly=true', { token: B.token })).body.find((t) => t.organizationId === null);
    if (systemPage) ok(systemPage.usageCount === 0, `same for landing pages (${systemPage.usageCount})`);
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n7. The recipients CSV holds every recipient, not the first 100');
  {
    const p = await person(A, 'csv');
    const tpl = await emailTemplate(A, { name: `CSV ${stamp}` });
    const c = await campaign(A, { emailTemplateId: tpl.id, employeeIds: [p.id] });
    // Dev database, throw-away organisation: 129 more people and recipients written directly (the trial caps a campaign at 50).
    sql(`insert into employees (organization_id, email, first_name, last_name) select '${A.id}', 'csv-bulk-' || g || '-${stamp}@example.com', 'Bulk', 'N' || g from generate_series(1, 129) g`);
    sql(`insert into campaign_recipients (campaign_id, employee_id, tracking_token_hash) select '${c.id}', e.id, md5(random()::text || e.id::text) from employees e where e.organization_id = '${A.id}' and e.email like 'csv-bulk-%'`);
    const csv = await fetch(`${API_URL}/campaigns/${c.id}/report/export.csv`, { headers: { Authorization: `Bearer ${A.token}` } });
    const lines = (await csv.text()).trim().split('\n');
    ok(csv.status === 200 && lines.length === 131, `130 recipients → 130 data rows (${lines.length - 1})`);
    const page = await api(`/campaigns/${c.id}/report/recipients?page=abc&pageSize=xyz`, { token: A.token });
    ok(page.status === 200 && Array.isArray(page.body?.items) && page.body.items.length > 0, `a malformed page number falls back to the first page (${page.status}, ${page.body?.items?.length})`);
    sql(`delete from campaign_recipients where campaign_id = '${c.id}'`);
    await api(`/campaigns/${c.id}`, { method: 'DELETE', token: A.token });
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n8. Malformed identifiers are a 4xx, never a 500');
  for (const path of ['/campaigns/not-a-uuid', '/campaigns/not-a-uuid/report', '/email-templates/not-a-uuid', '/page-templates/not-a-uuid', '/scenarios/not-a-uuid', '/campaigns/compare?ids=a,b']) {
    const r = await api(path, { token: A.token });
    ok(r.status >= 400 && r.status < 500, `GET ${path} → ${r.status}`);
  }
  for (const path of ['/campaigns/not-a-uuid/launch', '/campaigns/not-a-uuid/pause', '/campaigns/not-a-uuid/resume', '/campaigns/not-a-uuid/cancel', '/email-templates/not-a-uuid/duplicate']) {
    const r = await api(path, { method: 'POST', token: A.token });
    ok(r.status >= 400 && r.status < 500, `POST ${path} → ${r.status}`);
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n9. “Edit own templates” means own: scenarios follow the same rule as pages and e-mails');
  {
    const role = await api('/custom-roles', { method: 'POST', token: A.token, body: { name: `Auteur ${stamp}`, permissions: ['templates.view', 'templates.create', 'templates.edit_own'] } });
    const authorToken = await createMember(A, { firstName: 'Au', lastName: 'Teur', email: mail('author'), password: PASSWORD, role: 'ANALYST', customRoleId: role.body.id });
    const ownerScenario = await api('/scenarios', { method: 'POST', token: A.token, body: { name: `Scénario du propriétaire ${stamp}`, category: 'Test', difficulty: 'EASY', objective: 'VERIFY_SENDER', subject: 'Sujet', senderName: 'Service', senderEmail: 'service@example.com', bodyHtml: '<p>Corps {{link}}</p>', redFlags: [] } });
    ok(ownerScenario.status < 300, 'the owner creates a scenario', ownerScenario.body);
    const edit = await api(`/scenarios/${ownerScenario.body?.id}`, { method: 'PATCH', token: authorToken, body: { name: 'Modifié par un autre' } });
    ok(edit.status === 403, `a member who may only edit their own templates cannot edit the owner's scenario (${edit.status})`);
    const mine = await api('/scenarios', { method: 'POST', token: authorToken, body: { name: `Mon scénario ${stamp}`, category: 'Test', difficulty: 'EASY', objective: 'VERIFY_SENDER', subject: 'Sujet', senderName: 'Service', senderEmail: 'service@example.com', bodyHtml: '<p>Corps {{link}}</p>', redFlags: [] } });
    const editMine = await api(`/scenarios/${mine.body?.id}`, { method: 'PATCH', token: authorToken, body: { name: 'Renommé' } });
    ok(editMine.status === 200, `but can edit a scenario of their own (${editMine.status})`, editMine.body);
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n10. A proposal approved twice at the same time launches ONE campaign');
  {
    for (let i = 0; i < 2; i += 1) await person(B, `prog-${i}`);
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
    const program = await api('/awareness-programs', { method: 'POST', token: B.token, body: { name: `Approbation ${stamp}`, objective: 'RAISE_AWARENESS', frequency: 'MONTHLY', startAt: tomorrow, audienceType: 'ALL_EMPLOYEES', trainingStrategy: 'NONE', mode: 'MANUAL_APPROVAL' } });
    if (program.status >= 300) ok(false, 'program created', program.body);
    else {
      sql(`update organizations set sending_hours = '{"days":[1,2,3,4,5,6,7],"start":0,"end":24}'::jsonb where id = '${B.id}'`);
      await api(`/awareness-programs/${program.body.id}/activate`, { method: 'POST', token: B.token });
      const run = await api(`/awareness-programs/${program.body.id}/run-now`, { method: 'POST', token: B.token });
      ok(run.body?.status === 'PLANNED', 'run-now on a manual-approval program makes a proposal', run.body);
      const before = smtp.state.messages.length;
      const [r1, r2, r3] = await Promise.all([1, 2, 3].map(() => api(`/awareness-programs/${program.body.id}/runs/${run.body?.id}/approve`, { method: 'POST', token: B.token })));
      const okCount = [r1, r2, r3].filter((r) => r.status < 300).length;
      await sleep(3_000);
      const created = Number(sql(`select count(*) from campaigns where program_id = '${program.body.id}'`));
      ok(created === 1, `one campaign created by three simultaneous approvals (${created}; ${okCount} approvals answered 2xx)`);
      const got = recipientsOf(smtp.state.messages.slice(before));
      ok(got.length === new Set(got).size, `nobody received the proposal twice (${got.length} messages, ${new Set(got).size} people)`);
    }
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n11. Landing page served to recipients: no script, no foreign form target, isolated from the app');
  {
    const p = await person(A, 'landing');
    const tpl = await emailTemplate(A, { name: `Landing ${stamp}` });
    const page = await api('/page-templates', { method: 'POST', token: A.token, body: { name: `Hostile ${stamp}`, contentType: 'HTML', body: '<script>alert(1)</script><img src=x onerror=alert(2)><a href="javascript:alert(3)">x</a><form action="https://evil.example/steal"><input name="password" type="password"><button>Connexion</button></form><style>body{background:url(https://evil.example/x)}</style>' } });
    ok(page.status === 400 || (page.status < 300 && !/script|onerror|javascript:|evil\.example/i.test(page.body.body)), `hostile markup is refused or stripped on save (${page.status})`, page.body?.body);
    const clean = page.status < 300 ? page : await api('/page-templates', { method: 'POST', token: A.token, body: { name: `Hostile ${stamp}`, contentType: 'HTML', body: '<script>alert(1)</script><img src=x onerror=alert(2)><a href="javascript:alert(3)">x</a><form action="https://evil.example/steal"><input name="password" type="password"><button>Connexion</button></form>' } });
    ok(clean.status < 300 && !/<script|onerror|javascript:|evil\.example/i.test(clean.body.body), 'the stored page holds no script, handler, javascript: URL or foreign form target', clean.body?.body);
    const c = await campaign(A, { emailTemplateId: tpl.id, landingPageTemplateId: clean.body.id, employeeIds: [p.id] });
    const launch = await api(`/campaigns/${c.id}/launch`, { method: 'POST', token: A.token });
    const trackingUrl = launch.body?._devTrackingUrls?.[0]?.trackingUrl;
    const token = trackingUrl?.split('/t/')[1];
    const served = await fetch(`${PUBLIC_URL}/p/${token}`);
    const html = await served.text();
    const csp = served.headers.get('content-security-policy') ?? '';
    ok(served.status === 200 && !/<script(?![^>]*\/p\/_assets\/)/i.test(html) && !/onerror|javascript:|evil\.example/i.test(html), 'the served page has no script of its own, no handler, no foreign target');
    ok(/default-src 'none'/.test(csp) && /frame-ancestors 'none'/.test(csp) && !/unsafe-eval/.test(csp) && !/script-src[^;]*unsafe-inline/.test(csp), 'the served page has a strict CSP', csp);
    ok(!/name=/.test(html.match(/<input[^>]*>/gi)?.join('') ?? ''), 'no input of the served page has a name (nothing typed is ever posted)');
    const submit = await fetch(`${PUBLIC_URL}/p/${token}/submit`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'password=hunter2&email=x', redirect: 'manual' });
    ok(submit.status === 303, 'the form submission is accepted and redirected to the learning page');
    const stored = sql(`select coalesce(string_agg(metadata::text, ' '), '') from campaign_events where campaign_id = '${c.id}'`);
    ok(!/hunter2/.test(stored), 'a typed value is never stored anywhere in the events');
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n12. Visual-assets uploads: real images only');
  {
    const upload = async (bytes, name, type) => {
      const form = new FormData();
      form.append('file', new Blob([bytes], { type }), name);
      const r = await fetch(`${API_URL}/studio/assets`, { method: 'POST', headers: { Authorization: `Bearer ${A.token}` }, body: form });
      return { status: r.status, body: await r.json().catch(() => null) };
    };
    const svg = await upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>'), 'logo.png', 'image/png');
    ok(svg.status === 400, `an SVG disguised as a PNG is refused (${svg.status})`);
    const html = await upload(Buffer.from('<html><script>alert(1)</script></html>'), 'image.jpg', 'image/jpeg');
    ok(html.status === 400, `HTML disguised as a JPEG is refused (${html.status})`);
    const big = await upload(Buffer.alloc(3 * 1024 * 1024, 1), 'big.png', 'image/png');
    ok(big.status === 413 || big.status === 400, `a 3 MB file is refused (${big.status})`);
    const traversal = await upload(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'), '../../etc/passwd.png', 'image/png');
    ok(traversal.status < 300 && !/[/\\]/.test(traversal.body?.name ?? ''), `a path in the file name is only a display name (${traversal.body?.name})`);
    const served = await fetch(`${PUBLIC_URL}/studio-assets/${traversal.body?.id}`);
    ok(served.headers.get('x-content-type-options') === 'nosniff' && /sandbox/.test(served.headers.get('content-security-policy') ?? '') && served.headers.get('content-type') === 'image/png', 'the served image forbids sniffing and active content');
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n13. E-mailing the PDF report anywhere is an export: it takes reports.export');
  {
    const role = await api('/custom-roles', { method: 'POST', token: A.token, body: { name: `Préparateur ${stamp}`, permissions: ['campaigns.view', 'campaigns.create', 'campaigns.edit', 'templates.view', 'employees.view', 'programs.view', 'programs.create', 'programs.edit'] } });
    ok(role.status < 300, 'a role that may prepare campaigns and automations, but not export reports', role.body);
    const prepToken = await createMember(A, { firstName: 'Pré', lastName: 'Parateur', email: mail('preparer'), password: PASSWORD, role: 'ANALYST', customRoleId: role.body.id });
    const p = await person(A, 'report-mail');
    const tpl = await emailTemplate(A, { name: `Rapport ${stamp}` });
    const leak = await api('/campaigns', { method: 'POST', token: prepToken, body: { name: 'Fuite', emailTemplateId: tpl.id, employeeIds: [p.id], sendReportEmail: true, reportRecipients: ['outside@elsewhere.example'] } });
    ok(leak.status === 403, `without reports.export, a campaign cannot e-mail its report to an address of one's choosing (${leak.status})`);
    const plain = await api('/campaigns', { method: 'POST', token: prepToken, body: { name: 'Sans rapport', emailTemplateId: tpl.id, employeeIds: [p.id] } });
    ok(plain.status < 300, 'the same person can still create the campaign without the report e-mail', plain.body);
    const owned = await campaign(A, { name: 'Avec rapport', emailTemplateId: tpl.id, employeeIds: [p.id], sendReportEmail: true, reportRecipients: ['dsi@example.com'] });
    const keep = await api(`/campaigns/${owned.id}`, { method: 'PATCH', token: prepToken, body: { name: 'Avec rapport (renommée)', emailTemplateId: tpl.id, employeeIds: [p.id], sendReportEmail: true, reportRecipients: ['DSI@example.com'] } });
    ok(keep.status === 200, `editing a draft while keeping the report e-mail as it was is allowed (${keep.status})`, keep.body);
    const widen = await api(`/campaigns/${owned.id}`, { method: 'PATCH', token: prepToken, body: { name: 'Avec rapport', emailTemplateId: tpl.id, employeeIds: [p.id], sendReportEmail: true, reportRecipients: ['dsi@example.com', 'outside@elsewhere.example'] } });
    ok(widen.status === 403, `adding a recipient to it is refused (${widen.status})`);
    const copy = await api(`/campaigns/${owned.id}/duplicate`, { method: 'POST', token: prepToken });
    ok(copy.status < 300 && copy.body.sendReportEmail === false && (copy.body.reportRecipients ?? []).length === 0, 'a copy made without reports.export starts without the report e-mail', copy.body && { send: copy.body.sendReportEmail, to: copy.body.reportRecipients });
    const ownerCopy = await api(`/campaigns/${owned.id}/duplicate`, { method: 'POST', token: A.token });
    ok(ownerCopy.status < 300 && ownerCopy.body.sendReportEmail === true, 'a copy made by someone who may export keeps it');
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
    const program = await api('/awareness-programs', { method: 'POST', token: prepToken, body: { name: `Fuite auto ${stamp}`, objective: 'RAISE_AWARENESS', frequency: 'MONTHLY', startAt: tomorrow, audienceType: 'ALL_EMPLOYEES', trainingStrategy: 'NONE', mode: 'MANUAL_APPROVAL', sendReportEmail: true, reportRecipients: ['outside@elsewhere.example'] } });
    ok(program.status === 403, `the same rule holds for an automation (${program.status})`);
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n14. Over-long names are a 400, never a database error');
  {
    const long = 'x'.repeat(300);
    ok((await api('/email-templates', { method: 'POST', token: A.token, body: { name: long, subject: 'x', contentType: 'HTML', body: '<p>x</p>' } })).status === 400, 'e-mail template name > 255');
    ok((await api('/email-templates', { method: 'POST', token: A.token, body: { name: 'x', subject: long, contentType: 'HTML', body: '<p>x</p>' } })).status === 400, 'e-mail subject > 255');
    ok((await api('/page-templates', { method: 'POST', token: A.token, body: { name: long, contentType: 'HTML', body: '<p>x</p>' } })).status === 400, 'page template name > 255');
    const p = await person(A, 'long');
    const tpl = await emailTemplate(A, { name: 'y'.repeat(255) });
    ok((await api('/campaigns', { method: 'POST', token: A.token, body: { name: long, emailTemplateId: tpl.id, employeeIds: [p.id] } })).status === 400, 'campaign name > 255');
    const dup = await api(`/email-templates/${tpl.id}/duplicate`, { method: 'POST', token: A.token });
    ok(dup.status < 300 && dup.body.name.length <= 255, `duplicating a template whose name is already 255 long works (${dup.status})`);
    const c = await campaign(A, { name: 'z'.repeat(255), emailTemplateId: tpl.id, employeeIds: [p.id] });
    const cdup = await api(`/campaigns/${c.id}/duplicate`, { method: 'POST', token: A.token });
    ok(cdup.status < 300 && cdup.body.name.length <= 255, `duplicating a campaign whose name is already 255 long works (${cdup.status})`);
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n15. Comparing campaigns, for a membership limited to some groups, counts only those groups’ people');
  {
    const inScope = await person(A, 'scope-in');
    const outScope = await person(A, 'scope-out');
    const group = await api('/groups', { method: 'POST', token: A.token, body: { name: `Périmètre ${stamp}` } });
    await api('/employees/bulk/groups', { method: 'POST', token: A.token, body: { employeeIds: [inScope.id], addGroupIds: [group.body.id] } });
    const tpl = await emailTemplate(A, { name: `Comparaison ${stamp}` });
    const c = await campaign(A, { emailTemplateId: tpl.id, employeeIds: [inScope.id, outScope.id] });
    await api(`/campaigns/${c.id}/launch`, { method: 'POST', token: A.token });
    await waitFor(async () => (await statusOf(A, c.id)) === 'COMPLETED');
    const withIndividuals = await api('/custom-roles', { method: 'POST', token: A.token, body: { name: `Lecteur nominatif ${stamp}`, permissions: ['reports.view', 'reports.individual.view', 'campaigns.view'] } });
    const aggregateOnly = await api('/custom-roles', { method: 'POST', token: A.token, body: { name: `Lecteur agrégé ${stamp}`, permissions: ['reports.view', 'campaigns.view'] } });
    const scopedFull = await createMember(A, { firstName: 'Lec', lastName: 'Teur', email: mail('scoped-full'), password: PASSWORD, role: 'ANALYST', customRoleId: withIndividuals.body.id, scopedGroupIds: [group.body.id] });
    const scopedAgg = await createMember(A, { firstName: 'Lec', lastName: 'Agg', email: mail('scoped-agg'), password: PASSWORD, role: 'ANALYST', customRoleId: aggregateOnly.body.id, scopedGroupIds: [group.body.id] });
    const owner = await api(`/campaigns/compare?ids=${c.id}`, { token: A.token });
    const full = await api(`/campaigns/compare?ids=${c.id}`, { token: scopedFull });
    const agg = await api(`/campaigns/compare?ids=${c.id}`, { token: scopedAgg });
    ok(owner.body?.[0]?.kpis?.targeted === 2, `the whole organisation sees 2 people targeted (${owner.body?.[0]?.kpis?.targeted})`);
    ok(full.status === 200 && full.body?.[0]?.kpis?.targeted === 1, `a reader limited to one group counts only its 1 person (${full.body?.[0]?.kpis?.targeted})`);
    ok(agg.status === 200 && Array.isArray(agg.body) && agg.body.length === 0, `without individual view, a campaign measured on fewer of its people than the threshold is not shown (${JSON.stringify(agg.body)?.slice(0, 80)})`);
    // The campaign list and the campaign itself follow the same rule.
    const ownerRow = (await api('/campaigns', { token: A.token })).body.find((x) => x.id === c.id);
    const fullRow = (await api('/campaigns', { token: scopedFull })).body.find((x) => x.id === c.id);
    const aggRow = (await api('/campaigns', { token: scopedAgg })).body.find((x) => x.id === c.id);
    ok(ownerRow?.recipientCount === 2 && ownerRow?.metrics?.sent === 2, `the list shows the whole organisation to an unrestricted member (${ownerRow?.recipientCount}, ${ownerRow?.metrics?.sent} sent)`);
    ok(fullRow?.recipientCount === 1 && fullRow?.metrics?.sent === 1 && !fullRow.metricsWithheld, `the list counts only the limited reader's people (${fullRow?.recipientCount}, ${fullRow?.metrics?.sent} sent)`);
    ok(aggRow?.metricsWithheld === true && aggRow.metrics.sent === 0 && aggRow.metrics.clicked === 0, 'below the threshold without individual view, the list withholds the figures');
    const aggOne = (await api(`/campaigns/${c.id}`, { token: scopedAgg })).body;
    ok(aggOne?.metricsWithheld === true && aggOne.recipientCount === 1, 'and so does the campaign page');
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n16. Asset usage counts are exact (one query for the whole library)');
  {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    const upload = async (name) => {
      const form = new FormData();
      form.append('file', new Blob([png], { type: 'image/png' }), `${name}.png`);
      return (await fetch(`${API_URL}/studio/assets`, { method: 'POST', headers: { Authorization: `Bearer ${B.token}` }, body: form })).json();
    };
    const used = await upload('used');
    const unused = await upload('unused');
    const block = (id) => ({ version: 1, blocks: [{ id: 'img', type: 'IMAGE', props: { src: `asset:${id}`, alt: 'x', width: 200, align: 'center', href: null, borderRadius: 0 } }] });
    const page = await api('/page-templates', { method: 'POST', token: B.token, body: { name: 'avec image', contentType: 'HTML', editorMode: 'VISUAL', blocks: block(used.id) } });
    const mailTpl = await api('/email-templates', { method: 'POST', token: B.token, body: { name: 'avec image', subject: 'x', contentType: 'HTML', editorMode: 'VISUAL', blocks: block(used.id) } });
    ok(page.status < 300 && mailTpl.status < 300, 'a page and an e-mail use the image', [page.body?.message, mailTpl.body?.message]);
    await campaign(B, { emailTemplateId: mailTpl.body.id, employeeIds: [(await person(B, 'asset')).id] });
    const list = (await api('/studio/assets', { token: B.token })).body;
    const countOf = (id) => list.find((a) => a.id === id)?.usageCount;
    ok(countOf(used.id) === 3, `used by 1 page + 1 e-mail + 1 campaign copy → 3 (${countOf(used.id)})`);
    ok(countOf(unused.id) === 0, `an unused image counts 0 (${countOf(unused.id)})`);
    const del = await api(`/studio/assets/${used.id}`, { method: 'DELETE', token: B.token });
    ok(del.status === 409 && del.body?.details?.usageCount === 3, `deleting it is refused with the same count (${del.status} ${del.body?.details?.usageCount})`);
    ok((await api(`/studio/assets/${unused.id}`, { method: 'DELETE', token: B.token })).status === 200, 'the unused one can be deleted');
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n17. Campaign responses never carry the share token’s hash; the list carries no frozen template copy');
  {
    const p = await person(A, 'share');
    const tpl = await emailTemplate(A, { name: `Partage ${stamp}` });
    const c = await campaign(A, { emailTemplateId: tpl.id, employeeIds: [p.id] });
    const share = await api(`/campaigns/${c.id}/report/share`, { method: 'POST', token: A.token, body: {} });
    ok(share.status < 300 && /\/r\//.test(share.body?.url ?? ''), 'a share link exists', share.body);
    const one = await api(`/campaigns/${c.id}`, { token: A.token });
    const list = await api('/campaigns', { token: A.token });
    const row = list.body.find((x) => x.id === c.id);
    ok(!('reportShareTokenHash' in one.body) && row && !('reportShareTokenHash' in row), 'neither the campaign nor the list exposes reportShareTokenHash');
    ok(row && !('emailTemplateSnapshot' in row) && !('landingPageTemplateSnapshot' in row) && Boolean(one.body.emailTemplateSnapshot), 'the list leaves the frozen copies out; the single campaign still has them');
    await api(`/campaigns/${c.id}/report/share`, { method: 'DELETE', token: A.token });
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n18. The Outlook manifest carries the organisation key, and nothing else can be injected through it');
  {
    const install = (await api('/report-button/installation', { token: A.token })).body;
    const manifest = await (await fetch(install.manifestUrl)).text();
    ok(manifest.includes(`commands.html?k=${install.reportKey}`), 'the manifest hands the key to the add-in page');
    const hostile = await (await fetch(`${PUBLIC_URL}/addins/outlook/manifest.xml?k=${encodeURIComponent('"/><Evil x="')}`)).text();
    ok(!hostile.includes('Evil') && hostile.includes('commands.html"'), 'a malformed key is ignored, never written into the XML');
    const js = await (await fetch(`${PUBLIC_URL}/addins/outlook/commands.js`)).text();
    ok(js.includes('reportKey: HUMELY_REPORT_KEY'), 'the add-in sends the key with each report');
    const member = await api('/report-button/installation', { token: (await (async () => {
      const role = await api('/custom-roles', { method: 'POST', token: A.token, body: { name: `Lecteur signalements ${stamp}`, permissions: ['reports.view'] } });
      return createMember(A, { firstName: 'Sig', lastName: 'Lecteur', email: mail('reports-reader'), password: PASSWORD, role: 'ANALYST', customRoleId: role.body.id });
    })()) });
    ok(member.status === 403, `the key is shown only to those who manage the organisation's settings (${member.status})`);
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n19. An interrupted delivery is never left unseen (watchdog, every 5 minutes — this section waits for it)');
  {
    const people = [];
    for (let i = 0; i < 3; i += 1) people.push(await person(B, `stall-${i}`));
    const tpl = await emailTemplate(B, { name: `Interruption ${stamp}` });
    const c = await campaign(B, { emailTemplateId: tpl.id, employeeIds: people.map((p) => p.id) });
    // Dev database, throw-away organisation: the state a crash leaves behind — the campaign "sending" for an hour, one recipient claimed
    // and never sent (no outcome), two never reached.
    const lostId = sql(`select id from campaign_recipients where campaign_id = '${c.id}' order by id limit 1`);
    sql(`update campaign_recipients set dispatched_at = now() - interval '1 hour' where id = '${lostId}'`);
    sql(`update campaigns set status = 'RUNNING', started_at = now() - interval '1 hour', updated_at = now() - interval '1 hour' where id = '${c.id}'`);
    const settled = await waitFor(async () => (await statusOf(B, c.id)) === 'PAUSED', 330_000, 5_000);
    const after = (await api(`/campaigns/${c.id}`, { token: B.token })).body;
    ok(settled && /2 destinataires/.test(after.failureReason ?? ''), `the campaign is paused with the reason (${after.status}: ${after.failureReason})`);
    ok(sql(`select status from campaign_recipients where id = '${lostId}'`) === 'FAILED' && sql(`select count(*) from campaign_events where campaign_recipient_id = '${lostId}' and event_type = 'FAILED' and metadata->>'reason' = 'interrupted'`) === '1', 'the recipient lost in the crash is marked failed (interrupted), visible in the report');
    const notified = (await api('/notifications?limit=50', { token: B.token })).body?.items?.some((n) => n.type === 'CAMPAIGN_FAILED' && n.link === `/campaigns/${c.id}`);
    ok(notified, 'the people who launch campaigns are told');
    const before = smtp.state.messages.length;
    ok((await api(`/campaigns/${c.id}/resume`, { method: 'POST', token: B.token })).status < 300, 'it can be resumed');
    await waitFor(async () => (await statusOf(B, c.id)) === 'COMPLETED', 30_000);
    const sentTo = recipientsOf(smtp.state.messages.slice(before));
    const lostEmail = sql(`select e.email from campaign_recipients r join employees e on e.id = r.employee_id where r.id = '${lostId}'`).toLowerCase();
    ok(sentTo.length === 2 && !sentTo.includes(lostEmail), `the resume sends to the 2 never reached, not to the one claimed before the crash (${sentTo.length})`);
    ok(!(await api(`/campaigns/${c.id}`, { token: B.token })).body.failureReason, 'the reason disappears once resumed');
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n20. Draft previews: members who may see templates, and the platform console — no one else');
  {
    const draft = { contentType: 'HTML', body: '<p>Bonjour {{first_name}}</p>', templateKind: 'EMAIL' };
    ok((await api('/templates/preview', { method: 'POST', token: A.token, body: draft })).status === 201, 'a member who may see templates renders a draft');
    const role = await api('/custom-roles', { method: 'POST', token: A.token, body: { name: `Formation seule ${stamp}`, permissions: ['training.view'] } });
    const trainee = await createMember(A, { firstName: 'For', lastName: 'Mation', email: mail('training-only'), password: PASSWORD, role: 'ANALYST', customRoleId: role.body.id });
    ok((await api('/templates/preview', { method: 'POST', token: trainee, body: draft })).status === 403, 'a member with no access to templates is refused');
    const admin = await api('/auth/admin/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
    ok((await api('/templates/preview', { method: 'POST', token: admin.body?.accessToken, body: draft })).status === 201, 'the platform console (no organisation permissions) still renders its drafts');
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n21. A person’s name can never become a script link in a served page');
  {
    const p = (await api('/employees', { method: 'POST', token: A.token, body: { email: mail('jsname'), firstName: 'javascript:alert(document.domain)', lastName: 'X' } })).body;
    ok(Boolean(p?.id), 'an employee whose first name is a javascript: URL exists (imports and directories bring any text)');
    const tpl = await emailTemplate(A, { name: `Nom ${stamp}` });
    const page = await api('/page-templates', { method: 'POST', token: A.token, body: { name: `Lien nom ${stamp}`, contentType: 'HTML', body: '<p><a href="{{first_name}}">Votre profil</a></p><form><input type="password"><button>Connexion</button></form>' } });
    const c = await campaign(A, { emailTemplateId: tpl.id, landingPageTemplateId: page.body.id, employeeIds: [p.id] });
    const launch = await api(`/campaigns/${c.id}/launch`, { method: 'POST', token: A.token });
    const token = launch.body?._devTrackingUrls?.[0]?.trackingUrl.split('/t/')[1];
    const html = await (await fetch(`${PUBLIC_URL}/p/${token}`)).text();
    ok(html.includes('href="#"') && !/href="javascript/i.test(html), 'the link the variable produced is neutralised in the served page');
  }
} catch (error) {
  failed += 1;
  console.error('\n✗ aborted:', error);
} finally {
  if (smtp) await smtp.close().catch(() => undefined);
  let admin = null;
  const r = await api('/auth/admin/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } }).catch(() => null);
  if (r?.status < 300) admin = r.body;
  for (const org of orgs) {
    if (!org.id) continue;
    // A campaign still sending would block nothing, but stop them all first so the erasure never races a worker.
    sql(`update campaigns set status = 'CANCELLED' where organization_id = '${org.id}' and status in ('QUEUED','RUNNING','PAUSED','SCHEDULED')`);
    const login = await api('/auth/login', { method: 'POST', body: { email: org.email, password: PASSWORD } });
    if (login.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: login.body.accessToken, body: { confirmName: org.name, password: PASSWORD } });
    if (admin) ok((await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.accessToken })).status < 300, `cleanup: ${org.name} erased`);
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}
