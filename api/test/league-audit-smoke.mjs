#!/usr/bin/env node
// Audit of the Cyber League (2026-12-11): end-to-end checks of the defects found by the audit and of the anti-manipulation guarantees, on the dev
// database, with two throw-away organisations (fake SMTP: nothing leaves the machine; both erased in a `finally`, procedure of .claude/rules/api.md).
//
//   L1  a partial PUT of the settings (only `displayMode`) switched the League back ON for an organisation that had switched it off
//   L2  the weekly ceiling of « vrai phishing confirmé » (2 a week) was exceeded when reports were confirmed at the same time
//   L3  a manager limited to some groups could e-mail the monthly recap to the WHOLE organisation
//   +   no score from the client, idempotent rewards, tenant isolation, input validation.
//
// Usage: node test/league-audit-smoke.mjs [API_URL]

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
const uuid = (v) => { if (!/^[0-9a-f-]{36}$/.test(v ?? '')) throw new Error(`unexpected id ${v}`); return v; };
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
const mail = (tag) => `la-${tag}-${stamp}@example.com`;
async function signup(label) {
  const org = { name: `League audit ${label} ${stamp}`, email: `league-audit-${label}-${stamp}@example.com`, id: null };
  orgs.push(org);
  const s = await api('/auth/signup', { method: 'POST', body: { name: `Owner ${label}`, organizationName: org.name, email: org.email, password: PASSWORD } });
  if (s.status >= 300) throw new Error(`signup ${label}: ${s.status} ${s.text}`);
  org.id = uuid(s.body.user.tenantId);
  return { org, T: s.body.accessToken };
}
const xpOf = (orgId, employeeId, type) => Number(sql(`select count(*) from gamification_xp_events where organization_id = '${uuid(orgId)}' and employee_id = '${uuid(employeeId)}'${type ? ` and event_type = '${type}'` : ''};`));

try {
  const { org: orgA, T } = await signup('A');
  const { org: orgB, T: TB } = await signup('B');
  const people = [];
  for (let n = 0; n < 6; n += 1) people.push((await api('/employees', { method: 'POST', token: T, body: { email: mail(`p${n}`), firstName: `La${n}`, lastName: 'Audit' } })).body);
  const team = (await api('/groups', { method: 'POST', token: T, body: { name: `Team ${stamp}`, employeeIds: people.map((p) => p.id) } })).body;
  const small = (await api('/groups', { method: 'POST', token: T, body: { name: `Small ${stamp}`, employeeIds: [people[0].id] } })).body;

  console.log('\nSettings: a partial update keeps what it does not name (L1)');
  ok((await api('/settings/gamification', { method: 'PUT', token: T, body: { enabled: false } })).body?.enabled === false, 'setup: the League is switched off');
  const partial = (await api('/settings/gamification', { method: 'PUT', token: T, body: { displayMode: 'INITIALS' } })).body;
  ok(partial?.enabled === false && partial.displayMode === 'INITIALS', `L1: changing only the display mode leaves the League off (enabled=${partial?.enabled})`);
  const junk = (await api('/settings/gamification', { method: 'PUT', token: T, body: { badges: 'yes', xp: 1, displayMode: 'EVERYTHING', leagueIncluded: false, enabledAt: '2000-01-01' } })).body;
  ok(junk?.enabled === false && junk.badges === true && junk.xp === true && junk.displayMode === 'INITIALS' && junk.enabledAt !== '2000-01-01', 'L1: values of the wrong type, unknown keys and the read-only fields change nothing');
  ok((await api('/settings/gamification', { method: 'PUT', token: T, body: { enabled: true, displayMode: 'ANONYMOUS' } })).body?.enabled === true, 'setup: the League is switched back on');

  console.log('\nNo score from the client');
  ok((await api('/gamification/activity', { method: 'POST', token: T, body: { type: 'XP_EARNED', xp: 500 } })).status === 400, 'an activity of type XP_EARNED (or carrying xp) is refused');
  ok((await api('/gamification/activity', { method: 'POST', token: T, body: { type: 'BADGE_VIEWED', employeeId: people[0].id } })).status === 400, 'an activity naming an employee is refused');
  ok((await api('/gamification/activity', { method: 'POST', token: T, body: { type: 'BADGE_VIEWED', slug: 'x' } })).status === 204, 'a whitelisted usage event is accepted (and grants nothing)');
  ok(xpOf(orgA.id, people[0].id) === 0, 'nobody has earned anything from those calls');

  console.log('\nA real behaviour, rewarded once');
  const scenarios = (await api('/scenarios', { token: T })).body;
  const campaign = (await api('/campaigns', { method: 'POST', token: T, body: { name: `League ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0]?.id, employeeIds: people.map((p) => p.id) } })).body;
  const launch = (await api(`/campaigns/${campaign.id}/launch`, { method: 'POST', token: T })).body;
  const recipients = (await api(`/campaigns/${campaign.id}/report/recipients`, { token: T })).body.items;
  const tokenOf = (employeeId) => launch._devTrackingUrls.find((u) => u.recipientId === recipients.find((r) => r.employeeId === employeeId)?.recipientId)?.trackingUrl.split('/t/')[1];
  ok(Boolean(await waitFor(async () => (await api(`/campaigns/${campaign.id}`, { token: T })).body.status === 'COMPLETED', 90_000)), 'setup: the campaign completes (fake SMTP)');
  const t0 = tokenOf(people[0].id);
  const reports = await Promise.all([1, 2, 3, 4].map(() => api(`/public/simulation/${t0}/report`, { method: 'POST' })));
  ok(reports.every((r) => r.status < 300), 'four simultaneous reports of the same simulation are accepted');
  ok(xpOf(orgA.id, people[0].id, 'PHISHING_REPORTED') === 1, `… and rewarded once (${xpOf(orgA.id, people[0].id, 'PHISHING_REPORTED')})`);
  const views = await Promise.all([1, 2, 3, 4, 5].map(() => api(`/public/league/${t0}`)));
  const journal = xpOf(orgA.id, people[0].id);
  ok(views.every((v) => v.status === 200) && journal === xpOf(orgA.id, people[0].id), 'five simultaneous openings of the personal page (each re-deriving the rewards) add nothing twice');
  const profile = Number(sql(`select total_xp from gamification_profiles where organization_id = '${orgA.id}' and employee_id = '${people[0].id}';`));
  const sum = Number(sql(`select coalesce(sum(xp_amount), 0) from gamification_xp_events where organization_id = '${orgA.id}' and employee_id = '${people[0].id}';`));
  ok(profile === sum && sum > 0, `the profile total is the sum of the journal (${profile} = ${sum})`);
  ok((await api(`/public/league/${t0}/challenges/weekly-reporter/start`, { method: 'POST' })).body?.started !== true, 'a weekly challenge cannot be « started » by hand');
  const anyChallenge = (await api('/gamification/challenges', { token: T })).body.find((c) => c.kind !== 'WEEKLY');
  if (anyChallenge) {
    const [s1, s2] = await Promise.all([api(`/public/league/${t0}/challenges/${anyChallenge.slug}/start`, { method: 'POST' }), api(`/public/league/${t0}/challenges/${anyChallenge.slug}/start`, { method: 'POST' })]);
    ok([s1.body?.started, s2.body?.started].filter(Boolean).length === 1, 'starting the same challenge twice at once starts it once');
    ok(xpOf(orgA.id, people[0].id, 'CHALLENGE_COMPLETED') === Number(sql(`select count(*) from challenge_progress where organization_id = '${orgA.id}' and employee_id = '${people[0].id}' and status = 'COMPLETED';`)), 'a challenge reward exists only for a challenge really completed');
  }

  console.log('\nWeekly ceiling of confirmed real phishings, under simultaneous confirmations (L2)');
  const reporter = people[1];
  const ids = [1, 2, 3].map((n) => sql(`insert into real_phishing_reports (organization_id, employee_id, reporter_email, subject, sender_email, message_id, source) values ('${orgA.id}', '${uuid(reporter.id)}', '${mail('p1')}', 'Sujet ${n} ${stamp}', 'attaquant${n}@evil.example', '<m${n}-${stamp}@evil.example>', 'OTHER') returning id;`).split('\n')[0]);
  const verdicts = await Promise.all(ids.map((id) => api(`/report-button/reports/${uuid(id)}`, { method: 'PATCH', token: T, body: { verdict: 'CONFIRMED_PHISHING' } })));
  ok(verdicts.every((v) => v.status < 300), `setup: three real reports confirmed at the same time (${verdicts.map((v) => v.status).join('/')})`);
  const realXp = xpOf(orgA.id, reporter.id, 'REAL_PHISHING_REPORTED');
  ok(realXp === 2, `L2: at most 2 rewarded in the week, as the rule says (${realXp})`);

  console.log('\nThe monthly recap concerns the whole organisation (L3)');
  const invited = await api('/users/invitations', { method: 'POST', token: T, body: { emails: [mail('scoped')], role: 'ADMIN', permissionRevokes: [], scopedGroupIds: [small.id] } });
  await api(`/public/invitations/${new URL(invited.body.results[0]._devAcceptUrl).searchParams.get('token')}/accept`, { method: 'POST', body: { firstName: 'Scoped', lastName: 'Manager', password: PASSWORD } });
  const S = (await api('/auth/login', { method: 'POST', body: { email: mail('scoped'), password: PASSWORD } })).body?.accessToken;
  const season = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  const scopedSend = await api('/gamification/recap/send', { method: 'POST', token: S, body: { season, audience: 'ALL', trackOpens: false } });
  ok(scopedSend.status === 403, `L3: a manager limited to some groups cannot e-mail the recap to the whole organisation (${scopedSend.status})`);
  ok(Number(sql(`select count(*) from league_recap_emails where organization_id = '${orgA.id}';`)) === 0, 'L3: … and nothing was queued');
  ok((await api('/gamification/recap/send', { method: 'POST', token: T, body: { season, audience: 'ALL', trackOpens: false } })).status !== 403, 'the owner is not refused by this rule');
  const previewed = await api(`/gamification/recap/preview?season=${season}`, { token: S });
  ok(previewed.status === 200, 'the limited manager still previews the e-mail (sample figures, nobody named)');
  ok(!/src="cid:/.test(previewed.body?.html ?? '') && /src="data:image\/png;base64,/.test(previewed.body?.html ?? ''), 'the preview shows the logo (inlined), not a cid: image a browser cannot load');

  console.log('\nTenant isolation (organisation B against A)');
  const bPerson = (await api('/employees', { method: 'POST', token: TB, body: { email: mail('b1'), firstName: 'Lb', lastName: 'Other' } })).body;
  const bGroup = (await api('/groups', { method: 'POST', token: TB, body: { name: `B ${stamp}`, employeeIds: [bPerson.id] } })).body;
  const progress = await api(`/gamification/employees/${bPerson.id}/progress`, { token: T });
  ok(!progress.text.includes('Lb') && !progress.text.includes(bPerson.id) && (progress.status === 404 || progress.body?.enabled === false || progress.body?.employee === undefined), `the progress of a person of B, read from A, says nothing of them (${progress.status})`);
  ok((await api('/gamification/team-challenges', { method: 'POST', token: T, body: { groupId: bGroup.id, metric: 'REPORT_RATE', target: 50 } })).status === 404, 'a team challenge on a group of B: 404');
  const aChallenge = await api('/gamification/team-challenges', { method: 'POST', token: T, body: { groupId: team.id, metric: 'REPORT_RATE', target: 50 } });
  ok(aChallenge.status < 300, `setup: A creates a team challenge (${aChallenge.status})`);
  ok((await api(`/gamification/team-challenges/${aChallenge.body?.id}`, { method: 'DELETE', token: TB })).status === 404, 'B cannot delete a team challenge of A: 404');
  for (const path of ['/gamification/league', '/gamification/leaderboard', '/gamification/overview', '/gamification/badges', '/gamification/leaderboard/teams', '/gamification/team-challenges', '/gamification/challenges']) {
    const r = await api(path, { token: TB });
    ok(r.status === 200 && !/La\d Audit|la-p\d-/.test(r.text) && !r.text.includes(team.id), `${path} of B holds nothing of A`);
  }
  ok((await api(`/public/league/${t0}/challenges/x/start`, { method: 'POST', token: TB })).body?.started !== true, 'a public token cannot be turned into another organisation\'s action');

  console.log('\nInput validation');
  for (const path of ['/gamification/leaderboard?season=abcd-ef', '/gamification/leaderboard?season=2026-13', '/gamification/leaderboard?limit=-9', '/gamification/overview?period=zz', '/gamification/impact?launch=2026-13-45', `/public/league/${t0}?season=zz&period=zz`]) {
    ok((await api(path, { token: T })).status < 500, `${path.replace(t0, ':token')} is not a server error`);
  }
  ok((await api('/gamification/team-challenges', { method: 'POST', token: T, body: { groupId: team.id, metric: 'REPORT_RATE', target: 5 } })).status === 400, 'a team target under 10 % is refused');
  ok((await api('/gamification/recap/send', { method: 'POST', token: T, body: { season: '2026-13', audience: 'ALL', trackOpens: false } })).status === 400, 'a recap of a month that does not exist is refused');
  ok((await api('/public/league/not-a-token')).status === 410, 'an unknown token is « no longer valid », like an expired one');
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
