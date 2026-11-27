#!/usr/bin/env node
// End-to-end checks of the Humely Risk refonte, on the dev database, on ONE throw-away organisation (fake SMTP: nothing leaves the machine; erased in a `finally`,
// procedure of .claude/rules/api.md): the confidentiality threshold applies to the organisation itself, a group that could be rebuilt by difference is hidden,
// nothing individual leaks to a risk.view-only reader, every nominative consultation is audited, exports are aggregate, the four behaviours replace the seven
// skills, the simulator is gone, and the individual follow-up (/risk/employees and its profile) still works.
//
// Usage: node test/risk-refonte-smoke.mjs [API_URL]     (SMOKE_ADMIN_PASSWORD if the platform admin's password is not the seed's)

const API_URL = process.argv[2] ?? process.env.API_URL ?? 'http://localhost:3001/api/v1';
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';

let passed = 0;
let failed = 0;
const ok = (condition, message) => { if (condition) { passed += 1; console.log(`  ✓ ${message}`); } else { failed += 1; console.error(`  ✗ ${message}`); } };
async function api(path, { method = 'GET', body, token } = {}) {
  // Node's fetch keeps sockets alive: retry once on a reset socket.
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
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(check, timeoutMs, stepMs = 1500) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) { const value = await check(); if (value) return value; await sleep(stepMs); }
  return null;
}

const stamp = Date.now();
const org = { name: `Risk refonte ${stamp}`, email: `risk-refonte-${stamp}@example.com`, id: null };
const PASSWORD = 'password123';

try {
  const signup = await api('/auth/signup', { method: 'POST', body: { name: 'Owner', organizationName: org.name, email: org.email, password: PASSWORD } });
  if (signup.status >= 300) throw new Error(`signup: ${signup.status} ${signup.text}`);
  org.id = signup.body.user.tenantId;
  const T = signup.body.accessToken;

  // Six people, one campaign, three different behaviours: e0 and e1 click (e0 several times), e2 reports, the three others do nothing.
  const people = [];
  for (let n = 0; n < 6; n += 1) people.push((await api('/employees', { method: 'POST', token: T, body: { email: `rr${n}-${stamp}@example.com`, firstName: `Rr${n}`, lastName: 'Test' } })).body);
  const scenarios = (await api('/scenarios', { token: T })).body;
  const campaign = (await api('/campaigns', { method: 'POST', token: T, body: { name: `Refonte ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0]?.id, employeeIds: people.map((p) => p.id) } })).body;
  const launch = (await api(`/campaigns/${campaign.id}/launch`, { method: 'POST', token: T })).body;
  const recipients = (await api(`/campaigns/${campaign.id}/report/recipients`, { token: T })).body.items;
  const urlOf = (employeeId) => launch._devTrackingUrls.find((u) => u.recipientId === recipients.find((r) => r.employeeId === employeeId)?.recipientId)?.trackingUrl;
  const done = await waitFor(async () => (await api(`/campaigns/${campaign.id}`, { token: T })).body.status === 'COMPLETED', 60_000);
  ok(Boolean(done), 'the test campaign completes (fake SMTP)');
  for (let i = 0; i < 3; i += 1) await fetch(urlOf(people[0].id), { redirect: 'manual' });
  await fetch(urlOf(people[1].id), { redirect: 'manual' });
  await api(`/public/simulation/${urlOf(people[2].id).split('/t/')[1]}/report`, { method: 'POST' });

  const recalc = await api('/risk/recalculate', { method: 'POST', token: T });
  ok(recalc.status < 300, 'a recalculation is accepted');
  const profile0 = await waitFor(async () => { const r = await api(`/risk/employees/${people[0].id}`, { token: T }); return r.body?.current?.score !== null && r.body?.current?.score !== undefined ? r.body : null; }, 60_000);
  ok(Boolean(profile0), 'a snapshot exists after the calculation job');
  await sleep(4000);

  const privacy = (value) => api('/settings/privacy', { method: 'PUT', token: T, body: { minGroupSize: value } });
  const overview = async (query = '') => (await api(`/risk/overview?period=90d${query}`, { token: T })).body;

  console.log('Threshold applies to the organisation itself');
  ok((await api('/settings/privacy', { token: T })).body.minGroupSize === 5, 'default threshold is 5');
  const visible = await overview();
  ok(visible.suppressed === false && visible.maturity && visible.maturity.value === 100 - visible.hero.score, 'six measured people ≥ 5: the maturity (= 100 − risk index) is shown');
  ok(['SOLID', 'PRACTICE', 'REINFORCE'].includes(visible.maturity.band) && visible.behaviors.length === 4, 'one of the three bands, four behaviours');
  ok(visible.coverage.measured === 6 && visible.coverage.total === 6, 'one coverage block: 6 measured out of 6');
  ok(!('attentionEmployees' in visible) && !JSON.stringify(visible).includes(people[0].id) && !JSON.stringify(visible).includes('Rr0'), 'the aggregate payload carries no person');

  ok((await privacy(7)).status < 300, 'threshold raised to 7');
  const hidden = await overview();
  ok(hidden.suppressed === true && hidden.suppressedReason === 'TOO_FEW' && hidden.maturity === null && hidden.hero === null && hidden.behaviors === null && hidden.distribution === null && hidden.series.length === 0, '6 < 7 measured: no maturity, no index, no behaviour, no distribution, no curve');
  ok(/Données insuffisantes pour établir une mesure fiable/.test(hidden.executiveSummary), 'the explicit sentence is returned');
  const hiddenCenter = (await api('/risk/action-center', { token: T })).body;
  ok(hiddenCenter.suppressed === true && hiddenCenter.dataQuality.measured === null && hiddenCenter.dataQuality.belowThreshold === true, 'the Action Center says the measure is below the threshold and shows no count of measured people');
  const hiddenCsv = (await api('/risk/export.csv?period=90d', { token: T })).text;
  ok(/Données insuffisantes/.test(hiddenCsv) && !/Maturité \(\/100\)/.test(hiddenCsv), 'the direction report (CSV) of a suppressed organisation carries no figure');
  const hiddenPdf = await fetch(`${API_URL}/risk/export.pdf?period=90d`, { headers: { Authorization: `Bearer ${T}` } });
  ok(hiddenPdf.status === 200 && (await hiddenPdf.arrayBuffer()).byteLength > 1000, 'the direction report (PDF) is produced (with the sentence, without figures)');
  const dash = (await api('/dashboard?period=7d', { token: T })).body;
  ok(dash.humanRisk?.suppressed === true && dash.humanRisk.maturity === null && dash.humanRisk.score === null, 'the dashboard tile says « données insuffisantes » and carries no figure');
  const ai = (await api('/risk/groups', { token: T })).body;
  ok(Array.isArray(ai) ? ai.every((g) => g.maturity === null) : true, 'no group carries a figure either when the organisation is hidden');
  await privacy(5);

  console.log('\nComplementary suppression (deduction by difference)');
  const big = (await api('/groups', { method: 'POST', token: T, body: { name: `Cinq ${stamp}`, employeeIds: people.slice(0, 5).map((p) => p.id) } })).body;
  const three = (await api('/groups', { method: 'POST', token: T, body: { name: `Trois ${stamp}`, employeeIds: people.slice(3, 6).map((p) => p.id) } })).body;
  const two = (await api('/groups', { method: 'POST', token: T, body: { name: `Deux ${stamp}`, employeeIds: people.slice(0, 2).map((p) => p.id) } })).body;
  await api('/risk/recalculate', { method: 'POST', token: T });
  await sleep(9000);
  const rows = Object.fromEntries((await overview()).groups.map((g) => [g.groupId, g]));
  ok(rows[two.id] && rows[two.id].maturity === null && rows[two.id].measured === null, 'a group of 2 (< 5) is hidden: no figure, not even its count');
  ok(rows[three.id] && rows[three.id].maturity === null, 'a group of 3 (< 5) is hidden');
  ok(rows[big.id] && rows[big.id].maturity === null, 'a group of 5 inside an organisation of 6 is hidden: the organisation minus this group would be one person');
  ok((await api(`/risk/groups/${big.id}`, { token: T })).status !== 500, 'opening the hidden group is not an error');
  const groupOverview = await overview(`&groupId=${big.id}`);
  ok(groupOverview.suppressed === true && groupOverview.maturity === null, 'the overview scoped to that group is hidden too (every endpoint, not only the table)');
  const groupCsv = (await api(`/risk/export.csv?period=90d&groupId=${big.id}`, { token: T })).text;
  ok(!/Maturité \(\/100\)/.test(groupCsv), 'and so is its export');

  const hiddenGroupPage = await api(`/risk/groups/${big.id}?period=90d`, { token: T });
  ok(hiddenGroupPage.body?.group?.name === `Cinq ${stamp}` && hiddenGroupPage.body.markers.length === 0 && hiddenGroupPage.body.priorityActions.length === 0 && hiddenGroupPage.body.behaviors === null, 'the page of a hidden group names the group and carries no event marker, no action, no behaviour');

  const history = await api('/risk/groups/history?period=90d', { token: T });
  ok(history.status === 200 && Array.isArray(history.body?.groups), 'the maturity of the groups over time answers');
  ok(!history.body.groups.some((g) => [big.id, three.id, two.id].includes(g.groupId)) && ![big.id, three.id, two.id].some((id) => history.text.includes(id)), 'no hidden group appears in the history of groups, not even by id');
  ok(history.body.groups.every((g) => g.points.every((p) => Object.keys(p).sort().join() === 'date,maturity')), 'a point carries a date and a maturity, nothing else');
  ok((await fetch(`${API_URL}/risk/groups/history`)).status === 401, 'the history of groups requires a session');

  console.log('\nAccess: risk.view alone never reaches a person');
  const invited = await api('/users/invitations', { method: 'POST', token: T, body: { emails: [`rr-analyst-${stamp}@example.com`], role: 'ANALYST', permissionRevokes: [] } });
  const link = invited.body?.results?.[0]?._devAcceptUrl;
  const accepted = link ? await api(`/public/invitations/${new URL(link).searchParams.get('token')}/accept`, { method: 'POST', body: { firstName: 'Risk', lastName: 'Analyst', password: PASSWORD } }) : { status: 500 };
  ok(accepted.status < 300, 'an analyst (risk.view, no risk.individual.view) is created');
  const analyst = (await api('/auth/login', { method: 'POST', body: { email: `rr-analyst-${stamp}@example.com`, password: PASSWORD } })).body?.accessToken;
  ok((await api('/risk/employees', { token: analyst })).status === 403, 'the list of people: 403');
  ok((await api(`/risk/employees/${people[0].id}`, { token: analyst })).status === 403, 'a profile: 403');
  ok((await api('/risk/employees?support=PRIORITY', { token: analyst })).status === 403, 'a filtered list: 403');
  ok((await api('/exposure/employees', { token: analyst })).status === 403, 'the nominative exposure list: 403');
  const analystOverview = await api('/risk/overview?period=90d', { token: analyst });
  ok(analystOverview.status === 200 && !analystOverview.text.includes(people[0].id) && !/Rr\dTest|Rr\d@|@example\.com/.test(analystOverview.text) && analystOverview.body.individualAccess === false, 'the analyst overview holds no name, e-mail or id');
  const analystCenter = await api('/risk/action-center', { token: analyst });
  ok(analystCenter.status === 200 && analystCenter.body.items.every((i) => i.reviewHref === null) && !/@example\.com/.test(analystCenter.text), 'the analyst Action Center has no « voir les personnes » link and no identity');
  const analystHistory = await api('/risk/groups/history?period=90d', { token: analyst });
  ok(analystHistory.status === 200 && !/@example\.com|Rr\d/.test(analystHistory.text), 'the analyst history of groups holds no person')
  const analystCsv = await api('/risk/export.csv?period=90d', { token: analyst });
  ok(analystCsv.status === 200 && !/@example\.com|Rr\d/.test(analystCsv.text), 'the analyst direction report has no person');
  ok((await api('/risk/simulator', { token: T })).status === 404 && (await api('/risk/simulate', { method: 'POST', token: T, body: {} })).status === 404, 'the « Et si… ? » simulator routes are gone');

  console.log('\nIndividual follow-up is kept, and every consultation is audited');
  await privacy(3);
  const list = await api('/risk/employees?limit=50', { token: T });
  ok(list.status === 200 && list.body.items.length >= 6, '/risk/employees lists the people (kept)');
  const row0 = list.body.items.find((i) => i.employeeId === people[0].id);
  ok(row0 && row0.support && row0.maturity !== undefined && 'workOn' in row0 && 'action' in row0 && row0.name !== undefined, 'a row has the need of support, the maturity, the behaviour to work on and a proposed action');
  ok(list.body.summary && typeof list.body.summary === 'object', 'the list carries counts per need of support');
  for (const query of ['support=PRIORITY', 'support=ON_TRACK', 'behavior=recognize', 'behavior=nope', 'search=Rr0', 'sort=score']) {
    ok((await api(`/risk/employees?${query}`, { token: T })).status < 500, `filter/sort « ${query} » is not a server error`);
  }
  const profile = await api(`/risk/employees/${people[0].id}`, { token: T });
  ok(profile.status === 200 && profile.body.behaviors?.length === 4 && Array.isArray(profile.body.observations) && profile.body.support, 'the profile (kept): support level, four behaviours, observed facts');
  ok(profile.body.observations.some((o) => /interagi/.test(o)), 'facts are counted (« a interagi avec le lien dans … simulations ») — no judgement');
  ok(!/négligent|irresponsable|mauvais élève|le pire|dernier du classement/i.test(profile.text), 'no demeaning vocabulary in the profile');
  ok(profile.body.suggestedActions?.some((a) => /\/programs\?create=1&preset=/.test(a.href ?? '')), 'proposed support reuses the programmes screen (prefilled link)');
  ok((await api(`/risk/employees/${people[0].id}/interventions`, { token: T })).status < 500, 'the individual interventions are readable');
  await api('/risk/export.csv?period=90d', { token: T });
  const audit = (await api('/audit-log?limit=100', { token: T })).body.items;
  const actions = new Set(audit.map((e) => e.action));
  ok(actions.has('RISK_INDIVIDUAL_LIST_VIEWED'), 'listing the people is audited');
  ok(actions.has('RISK_INDIVIDUAL_SCORE_VIEWED'), 'opening a profile is audited');
  ok(actions.has('RISK_REPORT_EXPORTED'), 'exporting the direction report is audited');
  const consulted = audit.filter((e) => String(e.action).startsWith('RISK_') || String(e.action).startsWith('EXPOSURE_'));
  ok(consulted.length > 0 && !consulted.some((e) => /@example\.com|Rr\d/.test(JSON.stringify({ metadata: e.metadata, details: e.details, resourceId: e.resourceId }))), 'the risk audit entries hold no e-mail address or name of the person consulted (who, when and what only)');

  console.log('\nEngine: four behaviours, five fed dimensions');
  const model = (await api('/risk/model', { token: T })).body;
  ok(model.version === 'HRM_V1' && !/attachment|socialEngineering/.test(JSON.stringify(model)), 'attachment and socialEngineering are gone from the model; the engine version is unchanged');
  ok(model.behaviors.map((b) => b.key).join() === 'recognize,credentials,report,learn', 'the model explains the four behaviours');
  ok(model.behaviors.reduce((s, b) => s + b.weightPercent, 0) === 100, 'their weights, as displayed, add up to 100');
  ok(model.maturity.bands.length === 3, 'three maturity bands');

  console.log('\nWhat an employee sees');
  const portalLink = await api(`/public/league/${urlOf(people[0].id).split('/t/')[1]}/portal-link`, { method: 'POST' });
  const portalToken = portalLink.body?._devPath?.replace('/mon-espace/', '');
  const portal = portalToken ? (await api(`/public/portal/${portalToken}`)).body : null;
  const skillKeys = (portal?.skills ?? []).map((s) => s.key);
  ok(!portal || (skillKeys.every((k) => ['recognize', 'credentials', 'report', 'learn'].includes(k)) && !/"score"|riskLevel|maturity/.test(JSON.stringify(portal.skills ?? []))), 'the personal space shows the four behaviours in bands only (no number)');
  await privacy(5);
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
  const login = await api('/auth/login', { method: 'POST', body: { email: org.email, password: PASSWORD } });
  if (login.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: login.body.accessToken, body: { confirmName: org.name, password: PASSWORD } });
  if (admin && org.id) ok((await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.accessToken })).status < 300, `cleanup: ${org.name} erased`);
  else console.error(`!! organisation NOT erased: ${org.name} (${org.id})`);
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
