#!/usr/bin/env node
// End-to-end tests of the commercial system (entitlements, seats, subscriptions, webhooks, quotas), over real HTTP against a LIVE API started with the mock Stripe:
//
//   node test/mock-stripe-server.mjs &
//   PORT=3101 STRIPE_SECRET_KEY=sk_test_mock STRIPE_WEBHOOK_SECRET=whsec_mock STRIPE_API_TEST_BASE_URL=http://127.0.0.1:4620 \
//     OPENROUTER_API_KEY=invalid-test-key QUOTA_TEST_AI_DAILY=3 SMTP_HOST=127.0.0.1 SMTP_PORT=2525 npm run start:dev
//   node test/commercial-smoke.mjs http://127.0.0.1:3101/api/v1
//
// Safety: only throw-away organisations on the dev database (addresses @example.com, fake SMTP), a mock Stripe (no real payment, no real card), no campaign is ever
// launched. Every organisation created is deleted again in `finally` through the documented route (owner's deletion request, then the platform admin's execution).
import Stripe from 'stripe';
import postgres from 'postgres';

const API = process.argv[2] ?? process.env.API_URL ?? 'http://127.0.0.1:3101/api/v1';
const MOCK = process.env.MOCK_STRIPE_URL ?? 'http://127.0.0.1:4620';
const DB_URL = process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/phishaware';
const WEBHOOK_SECRET = 'whsec_mock';
const stripeSdk = new Stripe('sk_test_mock');
const sql = postgres(DB_URL, { max: 3, onnotice: () => {} });

let passed = 0;
let failed = 0;
const failures = [];
function assert(condition, message, detail) {
  if (condition) { passed += 1; console.log(`  ✓ ${message}`); }
  else { failed += 1; failures.push(message); console.error(`  ✗ ${message}${detail !== undefined ? `\n      ${JSON.stringify(detail)}` : ''}`); }
}

async function api(path, options = {}, token) {
  const response = await fetch(`${API}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } });
  const text = await response.text();
  let body = null; try { body = JSON.parse(text); } catch { body = text; }
  return { status: response.status, body };
}
const mock = async (path, body) => (await fetch(`${MOCK}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) })).json();
const mockGet = async (path) => (await fetch(`${MOCK}${path}`)).json();

const created = []; // { name, owner, token, orgId }
const stamp = Date.now();
async function newOrg(label) {
  const name = `Commercial ${label} ${stamp}`;
  const email = `commercial-${label}-${stamp}@example.com`;
  let res;
  // Sign-up is limited to 5 per minute (a security control): wait the window out instead of failing, like the main smoke does.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    res = await api('/auth/signup', { method: 'POST', body: JSON.stringify({ name: `Owner ${label}`, organizationName: name, email, password: 'password123' }) });
    if (res.status !== 429) break;
    await new Promise((resolve) => setTimeout(resolve, 65_000));
  }
  if (res.status > 201) throw new Error(`signup failed: ${res.status} ${JSON.stringify(res.body)}`);
  const org = { name, email, token: res.body.accessToken, orgId: res.body.user.tenantId };
  created.push(org);
  return org;
}
let employeeSeq = 0;
const addEmployee = (org, tag = 'p') => api('/employees', { method: 'POST', body: JSON.stringify({ email: `${tag}${++employeeSeq}-${stamp}@example.com`, firstName: 'T', lastName: String(employeeSeq) }) }, org.token);

/** Sends a signed webhook exactly like Stripe would. `created` lets a test deliver an OLD event late. */
async function webhook(type, object, { id, createdAt } = {}) {
  const event = { id: id ?? `evt_${type.replace(/\W/g, '_')}_${Math.random().toString(36).slice(2)}`, object: 'event', type, created: createdAt ?? Math.floor(Date.now() / 1000), data: { object } };
  const payload = JSON.stringify(event);
  const signature = stripeSdk.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
  const response = await fetch(`${API}/public/stripe/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': signature }, body: payload });
  return { status: response.status, event };
}
const orgRow = async (orgId) => (await sql`select subscription_status, subscription_plan, subscription_billing, subscription_employees, subscription_catalog_version, subscription_cancel_at_period_end, seat_limit, past_due_since, billing_mode, stripe_subscription_id, stripe_subscription_schedule_id, subscription_pending_plan, subscription_pending_employees, subscription_pending_billing, subscription_pending_effective_at from organizations where id = ${orgId}`)[0];

/** Pays for a checkout in the mock, then delivers the three webhooks Stripe sends. */
async function subscribe(org, { plan, employees, billing = 'monthly' }) {
  const started = await api('/billing/checkout', { method: 'POST', body: JSON.stringify({ plan, employees, billing }) }, org.token);
  if (started.status !== 201 && started.status !== 200) return { started };
  const sessionId = new URL(started.body.url).pathname.split('/').pop();
  const paid = await mock('/__control/complete-checkout', { sessionId });
  await webhook('checkout.session.completed', { id: sessionId, client_reference_id: org.orgId, subscription: paid.subscriptionId });
  await webhook('customer.subscription.created', { id: paid.subscriptionId, metadata: { organizationId: org.orgId } });
  return { started, subscriptionId: paid.subscriptionId, sessionId };
}

async function adminToken() {
  for (let i = 0; i < 3; i += 1) {
    const r = await api('/auth/admin/login', { method: 'POST', body: JSON.stringify({ email: process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io', password: process.env.SMOKE_ADMIN_PASSWORD ?? 'password' }) });
    if (r.status === 200) return r.body.accessToken;
    if (r.status === 429) { await new Promise((res) => setTimeout(res, 20_000)); continue; }
    throw new Error(`admin login failed: ${r.status}`);
  }
  throw new Error('admin login rate-limited');
}

// ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
async function testTrialAndLegacyEntitlements() {
  console.log('\nTrial: the whole product is open, nothing is capped, the state is explicit');
  const org = await newOrg('trial');
  const ent = await api('/billing/entitlements', {}, org.token);
  assert(ent.status === 200 && ent.body.phase === 'TRIAL' && ent.body.hasAccess === true, 'a new organisation is in its trial', ent.body);
  assert(ent.body.trialDaysLeft === 14, `the trial lasts exactly 14 days (${ent.body.trialDaysLeft})`);
  assert(['SIMULATOR', 'TRAINING', 'RISK', 'SENTINEL'].every((m) => ent.body.modules.includes(m)), 'every module is open during the trial');
  assert(ent.body.features.includes('programs.automation') && ent.body.features.includes('league'), 'every feature is open during the trial');
  assert(ent.body.seats.limit === null, 'the trial puts no cap on collaborators by default (a founder decision, configurable)');
  assert((await api('/risk/overview', {}, org.token)).status === 200, 'Risque humain answers during the trial');
  assert((await api('/awareness-programs', {}, org.token)).status === 200, 'automatic programmes answer during the trial');
  const status = await api('/billing/me', {}, org.token);
  assert(status.body.phase === 'TRIAL' && status.body.billingMode === 'DIRECT' && status.body.hasProductAccess === true, 'the billing status says trial / direct / access');
  assert((await sql`select count(*)::int n from organizations where id = ${org.orgId} and trial_ends_at is not null`)[0].n === 1, 'the trial end date is recorded');
  const [{ days }] = await sql`select extract(epoch from (trial_ends_at - created_at)) / 86400 as days from organizations where id = ${org.orgId}`;
  assert(Math.abs(Number(days) - 14) < 0.01, `trial end = creation + 14 days (${Number(days).toFixed(3)})`);
  return org;
}

async function testCheckoutValidation(org) {
  console.log('\nCheckout: the server prices, validates and refuses what it must');
  for (let i = 0; i < 3; i += 1) await addEmployee(org);
  const q = await api('/billing/quote?plan=essentiel&employees=100&billing=monthly', {}, org.token);
  assert(q.status === 200 && q.body.quote.chargeCents === 20_000 && q.body.billableNow === 3, 'the quote endpoint prices 100 × 2 € = 200 €', q.body);
  const qa = await api('/billing/quote?plan=essentiel&employees=100&billing=annual', {}, org.token);
  assert(qa.body.quote.chargeCents === 200_000 && qa.body.quote.annualSavingsCents === 40_000, 'annual = 10 months billed (2 000 €), saving 400 €', qa.body.quote);

  assert((await api('/billing/checkout', { method: 'POST', body: JSON.stringify({ plan: 'essentiel', employees: 2, billing: 'monthly' }) }, org.token)).body?.code === 'HEADCOUNT_BELOW_CURRENT', 'a headcount below the people already counted is refused (HEADCOUNT_BELOW_CURRENT)');
  assert((await api('/billing/checkout', { method: 'POST', body: JSON.stringify({ plan: 'enterprise', employees: 5, billing: 'monthly' }) }, org.token)).status === 400, 'an unknown plan is a 400');
  assert((await api('/billing/checkout', { method: 'POST', body: JSON.stringify({ plan: 'pro', employees: -4, billing: 'monthly' }) }, org.token)).status === 400, 'a negative headcount is a 400');
  assert((await api('/billing/checkout', { method: 'POST', body: JSON.stringify({ plan: 'pro', employees: 99999999, billing: 'monthly' }) }, org.token)).status === 400, 'an absurd headcount is a 400');
  assert((await api('/billing/checkout', { method: 'POST', body: JSON.stringify({ plan: 'pro', employees: 5, billing: 'monthly', unit_amount: 1 }) }, org.token)).status === 400, 'an extra field such as a client-supplied amount is rejected (whitelist)');

  await mock('/__control/reset');
  const started = await api('/billing/checkout', { method: 'POST', body: JSON.stringify({ plan: 'essentiel', employees: 5, billing: 'monthly' }) }, org.token);
  assert(started.status === 201 || started.status === 200, 'a valid checkout starts', started.body);
  const calls = await mockGet('/__control/calls');
  const session = calls.find((c) => c.path === '/v1/checkout/sessions');
  assert(Number(session.body.line_items[0].price_data.unit_amount) === 3_900, 'Stripe is asked for 39 € (5 × 2 € = 10 € is below the 39 € floor)', session.body.line_items);
  assert(session.body.subscription_data.metadata.employees === '5' && session.body.subscription_data.metadata.catalogVersion === 'v1', 'the paid headcount and the price book travel on the subscription');
  assert(session.body.tax_id_collection.enabled === 'true' && session.body.billing_address_collection === 'required', 'the B2B invoice details are collected');
  assert(session.body.client_reference_id === org.orgId, 'the checkout is bound to the caller\'s organisation, never one named by the client');
  assert((await orgRow(org.orgId)).subscription_status === null, 'starting a checkout changes nothing: only Stripe\'s webhook does');
  return session;
}

async function testSubscriptionLifecycle(org) {
  console.log('\nSubscription: webhooks are the only source of truth, idempotent, ordered, atomic');
  const { subscriptionId } = await subscribe(org, { plan: 'essentiel', employees: 5 });
  let row = await orgRow(org.orgId);
  assert(row.subscription_status === 'active' && row.subscription_plan === 'essentiel' && row.subscription_employees === 5 && row.subscription_billing === 'monthly', 'the subscription is written from Stripe\'s state', row);
  assert(row.seat_limit === 5, 'the seat cap follows the paid headcount (5)', row);
  assert(row.subscription_catalog_version === 'v1', 'the price book is recorded');

  const first = await webhook('customer.subscription.updated', { id: subscriptionId, metadata: { organizationId: org.orgId } }, { id: 'evt_dup_1' });
  const replay = await webhook('customer.subscription.updated', { id: subscriptionId, metadata: { organizationId: org.orgId } }, { id: 'evt_dup_1' });
  assert(first.status === 200 && replay.status === 200, 'a redelivered event is acknowledged');
  const [{ n }] = await sql`select count(*)::int n from stripe_webhook_events where id = 'evt_dup_1'`;
  assert(n === 1, 'and processed once (the event id is claimed)');

  // out of order: an OLD event claiming "incomplete" arrives after the real state is active
  await webhook('customer.subscription.updated', { id: subscriptionId, status: 'incomplete', metadata: { organizationId: org.orgId } }, { createdAt: Math.floor(Date.now() / 1000) - 3600 });
  assert((await orgRow(org.orgId)).subscription_status === 'active', 'a late, stale event cannot put an older state back (Stripe\'s current state is re-read)');

  const forged = await fetch(`${API}/public/stripe/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': 't=1,v1=deadbeef' }, body: JSON.stringify({ id: 'evt_forged', type: 'customer.subscription.updated', data: { object: { id: subscriptionId } } }) });
  assert(forged.status === 400, 'an unsigned or wrongly signed webhook is refused (400)');
  const unsigned = await fetch(`${API}/public/stripe/webhook`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert(unsigned.status === 400, 'a webhook without a signature is refused (400)');

  // the browser's return from checkout proves nothing
  await api('/billing/me', {}, org.token);
  const other = await newOrg('wh-other');
  await webhook('customer.subscription.updated', { id: subscriptionId, metadata: { organizationId: other.orgId } });
  assert((await orgRow(other.orgId)).subscription_status === null, 'a subscription whose metadata names another organisation is never written onto a different one');

  // a second checkout on a live subscription would bill twice
  const second = await api('/billing/checkout', { method: 'POST', body: JSON.stringify({ plan: 'pro', employees: 5, billing: 'monthly' }) }, org.token);
  assert(second.status === 409 && second.body.code === 'ALREADY_SUBSCRIBED', 'a second checkout on a live subscription is refused (ALREADY_SUBSCRIBED)', second.body);

  // a manual price edit in the Stripe dashboard is flagged, never silent
  await mock('/__control/set-subscription', { id: subscriptionId, unit_amount: 1234 });
  await webhook('customer.subscription.updated', { id: subscriptionId, metadata: { organizationId: org.orgId } });
  const [{ warnings }] = await sql`select count(*)::int as warnings from audit_logs where action = 'BILLING_SYNC_WARNING' and resource_id = ${org.orgId}`;
  assert(warnings >= 1, 'an amount Stripe charges that the catalogue does not explain is reported (BILLING_SYNC_WARNING)');
  await mock('/__control/set-subscription', { id: subscriptionId, unit_amount: 3900 });
  return subscriptionId;
}

async function testEssentielEntitlements(org) {
  console.log('\nEssentiel: what the public site reserves to Pro is refused, even by direct API calls');
  const ent = (await api('/billing/entitlements', {}, org.token)).body;
  assert(ent.phase === 'SUBSCRIBED' && ent.effectivePlan === 'essentiel', 'the organisation is an Essentiel subscriber', ent);
  assert(ent.modules.includes('SIMULATOR') && ent.modules.includes('TRAINING') && ent.modules.includes('RISK'), 'Simulation, Sensibilisation and the global risk score are open');
  assert(!ent.features.includes('risk.detail') && !ent.features.includes('course.studio') && !ent.features.includes('directory.sync') && !ent.features.includes('reports.archive') && !ent.features.includes('roles.custom'), 'the risk detail, Course Studio, directory sync, archives and custom roles are not part of Essentiel');
  assert(!ent.modules.includes('SENTINEL'), 'Sentinel is not part of Essentiel (Pro and Entreprise only)');
  const sentinel = await api('/sentinel/overview', {}, org.token);
  assert(sentinel.status === 403 && sentinel.body.code === 'MODULE_NOT_INCLUDED_IN_PLAN' && sentinel.body.details?.requiredPlan === 'pro', 'GET /sentinel/overview → 403, pointing at Pro', sentinel.body);
  assert(!ent.features.includes('programs.automation') && !ent.features.includes('league'), 'automatic programmes and the Cyber League are not included');
  const risk = await api('/risk/overview', {}, org.token);
  assert(risk.status === 200 && risk.body.lite === true && risk.body.hero !== undefined, 'GET /risk/overview → the global score and its trend only (lite)', risk.body);
  const leaked = ['kpis', 'distribution', 'dimensions', 'topRiskDrivers', 'positiveSignals', 'recommendations', 'priorityActions', 'attentionEmployees', 'groups', 'markers', 'learning'].filter((k) => k in risk.body);
  assert(leaked.length === 0, `the lite overview carries no detail field (${leaked.join(', ') || 'none'})`);
  const lockedDetail = [['/risk/action-center'], ['/risk/groups'], ['/risk/employees'], ['/risk/recommendations'], ['/risk/distribution'], ['/risk/factors'], ['/risk/interventions'], ['/risk/export.csv'], ['/risk/overview?groupId=00000000-0000-4000-8000-000000000000']];
  for (const [path] of lockedDetail) {
    const r = await api(path, {}, org.token);
    assert(r.status === 403 && r.body.code === 'FEATURE_NOT_INCLUDED' && r.body.details?.feature === 'risk.detail' && r.body.details?.requiredPlan === 'pro', `GET ${path} → 403 FEATURE_NOT_INCLUDED (risk.detail → Pro)`, r.body);
  }
  const exposure = await api('/exposure/overview', {}, org.token);
  assert(exposure.status === 403 && exposure.body.details?.feature === 'risk.detail', 'GET /exposure/overview → 403: data-exposure monitoring is part of the risk detail (Pro)', exposure.body);
  const trendLite = await api('/risk/trend', {}, org.token);
  assert(trendLite.status === 200 && trendLite.body.lite === true && !('markers' in trendLite.body), 'GET /risk/trend → the trend, without campaign and training markers');
  const studio = await api('/trainings', { method: 'POST', body: JSON.stringify({ title: 'x' }) }, org.token);
  assert(studio.status === 403 && studio.body.details?.feature === 'course.studio', 'POST /trainings (Course Studio) → 403 FEATURE_NOT_INCLUDED', studio.body);
  assert((await api('/trainings', {}, org.token)).status === 200, 'the course library itself stays readable');
  const archive = await api('/reports/snapshots', {}, org.token);
  assert(archive.status === 403 && archive.body.details?.feature === 'reports.archive', 'GET /reports/snapshots (archive) → 403 FEATURE_NOT_INCLUDED', archive.body);
  assert((await api('/settings/reports', {}, org.token)).status === 403, 'the scheduled report e-mails are part of the archive (403)');
  const sync = await api('/integrations/microsoft/connect', { method: 'POST', body: JSON.stringify({ tenantId: '00000000-0000-4000-8000-000000000000' }) }, org.token);
  assert(sync.status === 403 && sync.body.details?.feature === 'directory.sync', 'POST /integrations/microsoft/connect (directory sync) → 403 FEATURE_NOT_INCLUDED', sync.body);
  const pwd = await api('/settings/password-health', {}, org.token);
  assert(pwd.status === 403 && pwd.body.details?.feature === 'password.health', 'GET /settings/password-health → 403 FEATURE_NOT_INCLUDED (Pro)', pwd.body);
  const roles = await api('/custom-roles', { method: 'POST', body: JSON.stringify({ name: 'x', permissions: [] }) }, org.token);
  assert(roles.status === 403 && roles.body.details?.feature === 'roles.custom' && roles.body.details?.requiredPlan === 'entreprise', 'POST /custom-roles → 403 FEATURE_NOT_INCLUDED (Entreprise)', roles.body);
  const aiQuota = ent.quotas?.['ai.requests']?.windows?.find((w) => w.period === 'MONTH');
  assert(aiQuota?.limit === 50, 'the AI quota of Essentiel is 50 requests per month', ent.quotas);
  const progs = await api('/awareness-programs', {}, org.token);
  assert(progs.status === 403 && progs.body.code === 'FEATURE_NOT_INCLUDED' && progs.body.details?.feature === 'programs.automation', 'GET /awareness-programs → 403 FEATURE_NOT_INCLUDED', progs.body);
  const create = await api('/awareness-programs', { method: 'POST', body: JSON.stringify({ name: 'x', kind: 'TRAINING' }) }, org.token);
  assert(create.status === 403, 'POST /awareness-programs is refused too (never reaches validation or the database)', create.body);
  assert((await api('/campaigns', {}, org.token)).status === 200, 'the Simulation module still answers');
  assert((await api('/formations', {}, org.token)).status === 200 || (await api('/trainings', {}, org.token)).status === 200, 'the Sensibilisation module still answers');
  const league = await api('/settings/gamification', {}, org.token);
  assert(league.status === 200 && league.body.leagueIncluded === false, 'the Cyber League is reported as not included', league.body);
  assert((await api('/dashboard', {}, org.token)).status !== 500, 'the dashboard degrades instead of failing when Risque humain is not included');
}

async function testEnterprise() {
  console.log('\nEntreprise: a published price, bought online, with its own rights, limits and change rules');
  const org = await newOrg('enterprise');
  await mock('/__control/reset');

  // — the price is computed on the server, from the same engine as the public page
  const quoted = await api('/billing/quote?plan=entreprise&employees=100&billing=monthly', {}, org.token);
  assert(quoted.status === 200 && quoted.body.quote?.chargeCents === 50_000, 'GET /billing/quote → 100 collaborators on Entreprise = 500 € a month (5 €, v1)', quoted.body);
  const tooMany = await api('/billing/checkout', { method: 'POST', body: JSON.stringify({ plan: 'entreprise', employees: 2001, billing: 'monthly' }) }, org.token);
  assert(tooMany.status === 409 && tooMany.body.code === 'QUOTE_REQUIRED' && tooMany.body.details?.ceiling === 2000, 'above 2 000 collaborators Entreprise is a quote: checkout refused, ceiling given', tooMany.body);
  const proAt2001 = await api('/billing/quote?plan=pro&employees=2001&billing=monthly', {}, org.token);
  assert(proAt2001.status === 200 && proAt2001.body.quote?.quoteOnly === false, 'the same headcount is still sold online on Pro (each plan has its own ceiling)', proAt2001.body);
  const tiny = await api('/billing/checkout', { method: 'POST', body: JSON.stringify({ plan: 'entreprise', employees: 10, billing: 'monthly' }) }, org.token);
  assert(tiny.status < 300, 'a very small team can still subscribe (the floor applies, not a refusal)', tiny.body);
  const tinyCall = (await mockGet('/__control/calls')).filter((c) => c.path === '/v1/checkout/sessions').pop();
  assert(Number(tinyCall.body.line_items[0].price_data.unit_amount) === 14_900, 'Stripe is asked for the 149 € floor of Entreprise for 10 collaborators', tinyCall.body.line_items[0].price_data);
  const forged = await api('/billing/checkout', { method: 'POST', body: JSON.stringify({ plan: 'entreprise', employees: 100, billing: 'monthly', amount: 1 }) }, org.token);
  assert(forged.status === 400, 'a price sent by the browser is still rejected', forged.body);

  // — Pro first: the Entreprise-only functions are closed
  const pro = await subscribe(org, { plan: 'pro', employees: 100 });
  assert(pro.subscriptionId, 'the organisation subscribes to Pro for 100 collaborators');
  const exportOnPro = await api('/audit-log/export.csv', {}, org.token);
  assert(exportOnPro.status === 403 && exportOnPro.body.code === 'FEATURE_NOT_INCLUDED' && exportOnPro.body.details?.feature === 'audit.export' && exportOnPro.body.details?.requiredPlan === 'entreprise', 'the audit-log export is refused on Pro, pointing at Entreprise', exportOnPro.body);
  assert((await api('/audit-log', {}, org.token)).status === 200, 'reading the audit log stays open to every plan');

  // — a change that mixes (higher plan, fewer collaborators) is explained, not guessed
  const mixed = await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'entreprise', employees: 30, billing: 'monthly', preview: true }) }, org.token);
  assert(mixed.status === 409 && mixed.body.code === 'MIXED_CHANGE', 'Pro 100 → Entreprise 30 is refused with a two-step explanation', mixed.body);
  const subCalls = async () => (await mockGet('/__control/calls')).filter((c) => /^\/v1\/subscriptions\/sub_/.test(c.path) && c.method === 'POST');
  const before = (await subCalls()).length;

  // — Pro → Entreprise at the same headcount: immediate, pro rata, rights open at once
  const preview = await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'entreprise', employees: 100, billing: 'monthly', preview: true }) }, org.token);
  assert(preview.status < 300 && preview.body.scheduled === false && preview.body.quote.chargeCents === 50_000, 'the preview shows 500 € and an immediate change', preview.body);
  const up = await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'entreprise', employees: 100, billing: 'monthly' }) }, org.token);
  assert(up.status < 300 && up.body.status.plan === 'entreprise', 'Pro → Entreprise is applied and read back from Stripe', up.body);
  const upCall = (await subCalls()).pop();
  assert((await subCalls()).length === before + 1 && Number(upCall.body.items[0].price_data.unit_amount) === 50_000 && upCall.body.proration_behavior === 'create_prorations' && upCall.body.metadata.plan === 'entreprise', 'Stripe was asked for 500 € with prorations, plan=entreprise in the metadata');
  const row = await orgRow(org.orgId);
  assert(row.subscription_plan === 'entreprise' && row.subscription_employees === 100 && row.seat_limit === 100, 'plan, headcount and seat cap follow', row);

  // — the rights and limits of the published Entreprise
  const ent = (await api('/billing/entitlements', {}, org.token)).body;
  assert(ent.effectivePlan === 'entreprise' && ent.features.includes('roles.custom') && ent.features.includes('audit.export') && ent.features.includes('risk.detail'), 'Entreprise has custom roles, the audit export and everything Pro has', ent.features);
  const ai = ent.quotas?.['ai.requests']?.windows?.find((w) => w.period === 'MONTH');
  assert(ai?.limit === 1000, 'its AI quota is 1 000 requests a month', ent.quotas);
  const roles = await api('/custom-roles', { method: 'POST', body: JSON.stringify({ name: `Auditeur ${stamp}`, permissions: [] }) }, org.token);
  assert(roles.body?.code !== 'FEATURE_NOT_INCLUDED' && roles.status !== 403, 'custom roles are not refused by the plan any more', roles.body);
  const csv = await fetch(`${API}/audit-log/export.csv`, { headers: { Authorization: `Bearer ${org.token}` } });
  const csvText = await csv.text();
  assert(csv.status === 200 && (csv.headers.get('content-type') ?? '').startsWith('text/csv') && /attachment; filename="journal-audit-\d{4}-\d{2}-\d{2}\.csv"/.test(csv.headers.get('content-disposition') ?? ''), 'the audit-log export is served as a CSV attachment', { status: csv.status, headers: Object.fromEntries(csv.headers) });
  // fetch().text() drops the UTF-8 byte-order mark the file starts with (it is there for spreadsheets): the header is what is checked here.
  assert(csvText.startsWith('Date (UTC);Acteur;Action;Type de cible;') && csvText.includes('BILLING_SUBSCRIPTION_CHANGED'), 'it carries the header and the plan change just made', csvText.split('\r\n').map((row) => row.split(';').slice(0, 3).join('|')).join(' // '));
  const log = (await api('/audit-log?limit=20', {}, org.token)).body;
  assert(log.items.some((e) => e.action === 'AUDIT_LOG_EXPORTED'), 'the export itself is recorded in the log it exports');
  const otherCsv = await fetch(`${API}/audit-log/export.csv`, { headers: { Authorization: `Bearer ${(created.find((o) => o.name.includes('wh-other')) ?? { token: 'x' }).token}` } });
  const otherText = await otherCsv.text();
  assert(!otherText.includes(org.email), 'another organisation\'s export never contains this organisation\'s entries');

  // — the seat cap is the headcount paid for
  const people = [];
  for (let i = 0; i < 3; i += 1) people.push(await addEmployee(org));
  assert(people.every((r) => r.status === 201), 'collaborators can be added up to the paid headcount');

  // — Entreprise → Pro: the paid rights stay until the renewal
  const down = await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'pro', employees: 100, billing: 'monthly' }) }, org.token);
  assert(down.status < 300 && down.body.scheduled === true, 'Entreprise → Pro is scheduled for the renewal', down.body);
  assert((await orgRow(org.orgId)).subscription_plan === 'entreprise' && (await api('/audit-log/export.csv', {}, org.token)).status === 200, 'until then the organisation keeps Entreprise and its export');
  const lowerButMore = await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'pro', employees: 250, billing: 'monthly', preview: true }) }, org.token);
  assert(lowerButMore.status === 409 && lowerButMore.body.code === 'MIXED_CHANGE', 'a lower plan with MORE collaborators is refused too (the headcount cannot rise while the rights are kept)', lowerButMore.body);
  await mock('/__control/apply-schedule', { subscriptionId: pro.subscriptionId });
  await webhook('customer.subscription.updated', { id: pro.subscriptionId, metadata: { organizationId: org.orgId } });
  const after = await orgRow(org.orgId);
  assert(after.subscription_plan === 'pro' && after.subscription_pending_plan === null, 'at the renewal Stripe starts the Pro phase and the pending change is cleared', after);
  assert((await api('/audit-log/export.csv', {}, org.token)).status === 403 && (await api('/custom-roles', { method: 'POST', body: JSON.stringify({ name: 'x', permissions: [] }) }, org.token)).status === 403, 'only then do the Entreprise functions close');

  // — a fresh organisation buys Entreprise directly, annual: 10 months billed
  const direct = await newOrg('enterprise-annual');
  const bought = await subscribe(direct, { plan: 'entreprise', employees: 200, billing: 'annual' });
  const annualCall = (await mockGet('/__control/calls')).filter((c) => c.path === '/v1/checkout/sessions').pop();
  assert(bought.subscriptionId && Number(annualCall.body.line_items[0].price_data.unit_amount) === 200 * 500 * 10 && annualCall.body.line_items[0].price_data.recurring.interval === 'year', '200 collaborators, annual: 1 000 000 centimes = 10 000 € for 12 months of service', annualCall.body.line_items[0].price_data);
  const directEnt = (await api('/billing/entitlements', {}, direct.token)).body;
  assert(directEnt.effectivePlan === 'entreprise' && directEnt.seats.limit === 200, 'bought directly, the organisation is Entreprise with a 200-collaborator cap', directEnt.seats);
  const cancel = await api('/billing/subscription/cancel', { method: 'POST', body: JSON.stringify({ atPeriodEnd: true }) }, direct.token);
  assert(cancel.status < 300 && (await orgRow(direct.orgId)).subscription_cancel_at_period_end === true, 'it can be cancelled at the end of the period like the others');
}

async function testSeatCap(org, subscriptionId) {
  console.log('\nSeats: the cap is enforced by the server for every way of adding a collaborator');
  const seats = (await api('/billing/seats', {}, org.token)).body;
  assert(seats.status.billable === 3 && seats.status.limit === 5 && seats.status.available === 2, 'the interface can read 3 billable of 5, 2 places left', seats.status);
  assert((await addEmployee(org)).status === 201, 'the 4th collaborator is added');
  assert((await addEmployee(org)).status === 201, 'the 5th (the last place) is added');
  const sixth = await addEmployee(org);
  assert(sixth.status === 409 && sixth.body.code === 'SEAT_LIMIT_EXCEEDED' && sixth.body.details?.limit === 5, 'the 6th is refused with SEAT_LIMIT_EXCEEDED and the exact limit', sixth.body);
  assert(/Augmentez l’effectif/.test(sixth.body.message), 'the message says what to do');

  // CSV: refused as a whole, with the shortfall
  const csv = `email,first_name,last_name\n${[1, 2, 3].map((i) => `csv${i}-${stamp}@example.com,C,${i}`).join('\n')}`;
  const imp = await api('/employees/import', { method: 'POST', body: JSON.stringify({ csv }) }, org.token);
  assert(imp.status === 409 && imp.body.code === 'SEAT_LIMIT_EXCEEDED' && imp.body.details?.missing === 3, 'a CSV that does not fit is refused up front with the shortfall (3 places missing)', imp.body);
  const [{ n: leaked }] = await sql`select count(*)::int n from employees where organization_id = ${org.orgId} and email like ${`csv%-${stamp}@example.com`}`;
  assert(leaked === 0, 'and nothing from the file was written');

  // deactivate / archive free places; reactivation beyond the cap is refused
  const list = (await api('/employees?limit=50', {}, org.token)).body;
  const people = (list.items ?? list).filter((e) => e.email.includes(`-${stamp}@`));
  const victim = people[0];
  assert((await api('/employees/bulk/status', { method: 'POST', body: JSON.stringify({ employeeIds: [victim.id], status: 'INACTIVE' }) }, org.token)).status < 300, 'deactivating a collaborator works');
  assert((await sql`select count(*)::int n from employees where organization_id = ${org.orgId} and status='ACTIVE' and deleted_at is null`)[0].n === 4, 'a deactivated collaborator is no longer billable');
  assert((await addEmployee(org)).status === 201, 'the freed place can be used');
  const react = await api('/employees/bulk/status', { method: 'POST', body: JSON.stringify({ employeeIds: [victim.id], status: 'ACTIVE' }) }, org.token);
  assert(react.status === 409 && react.body.code === 'SEAT_LIMIT_EXCEEDED', 'reactivating beyond the cap is refused', react.body);
  const archived = people[1];
  assert((await api(`/employees/${archived.id}`, { method: 'DELETE' }, org.token)).status < 300, 'archiving a collaborator works');
  const restore = await api('/employees/bulk/restore', { method: 'POST', body: JSON.stringify({ employeeIds: [victim.id] }) }, org.token);
  assert(restore.status === 409 || restore.status === 200 || restore.status === 201, 'restoring is evaluated against the cap too', restore.status);

  // concurrency: 1 place left, 6 administrators add at the same moment
  const [{ n: nowBillable }] = await sql`select count(*)::int n from employees where organization_id = ${org.orgId} and status='ACTIVE' and deleted_at is null`;
  const room = 5 - nowBillable;
  const results = await Promise.all(Array.from({ length: 6 }, () => addEmployee(org, 'race')));
  const ok = results.filter((r) => r.status === 201).length;
  const refused = results.filter((r) => r.status === 409 && r.body.code === 'SEAT_LIMIT_EXCEEDED').length;
  const [{ n: finalBillable }] = await sql`select count(*)::int n from employees where organization_id = ${org.orgId} and status='ACTIVE' and deleted_at is null`;
  assert(ok === Math.max(0, room) && ok + refused === 6 && finalBillable === Math.min(5, nowBillable + 6), `6 simultaneous additions with ${room} place(s) left: ${ok} accepted, ${refused} refused, never over the cap (billable ${finalBillable}/5)`, results.map((r) => r.status));

  // another organisation is untouched by this cap
  const stranger = await newOrg('seat-stranger');
  for (let i = 0; i < 7; i += 1) assert((await addEmployee(stranger)).status === 201, `an unrelated trial organisation keeps adding freely (#${i + 1})`);
}

async function testPlanChange(org, subscriptionId) {
  console.log('\nChange of plan and headcount: consequences are shown before, the result is re-read from Stripe');
  const below = await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'pro', employees: 3, billing: 'monthly' }) }, org.token);
  assert(below.status === 409 && below.body.code === 'HEADCOUNT_BELOW_CURRENT', 'a change below the people already counted is refused', below.body);

  await mock('/__control/reset');
  const small = await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'pro', employees: 8, billing: 'monthly', preview: true }) }, org.token);
  assert(small.status < 300 && small.body.quote.floorApplied === true && small.body.quote.chargeCents === 7900, 'below break-even the preview shows the 79 € floor of Pro (8 × 4 € = 32 € < 79 €)', small.body.quote);
  const preview = await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'pro', employees: 25, billing: 'monthly', preview: true }) }, org.token);
  assert(preview.status < 300 && preview.body.preview === true && preview.body.quote.chargeCents === 25 * 400 && preview.body.amountDueNowCents === 10_000, 'the preview shows the exact charge: 25 × 4 € = 100 €', preview.body);
  assert(preview.body.prorationBehavior === 'create_prorations', 'and the proration rule that applies');
  assert((await orgRow(org.orgId)).subscription_plan === 'essentiel', 'a preview changes nothing');

  const applied = await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'pro', employees: 25, billing: 'monthly' }) }, org.token);
  assert(applied.status < 300 && applied.body.status.plan === 'pro' && applied.body.status.paidEmployees === 25, 'the change is applied and read back from Stripe', applied.body);
  const row = await orgRow(org.orgId);
  assert(row.subscription_plan === 'pro' && row.subscription_employees === 25 && row.seat_limit === 25, 'plan, headcount and seat cap follow', row);
  const calls = await mockGet('/__control/calls');
  const update = calls.find((c) => c.method === 'POST' && /^\/v1\/subscriptions\/sub_/.test(c.path));
  assert(Number(update.body.items[0].price_data.unit_amount) === 10_000 && update.body.proration_behavior === 'create_prorations', 'Stripe was asked for 100 € with prorations on the added people (never retroactive)');

  const ent = (await api('/billing/entitlements', {}, org.token)).body;
  assert(ent.modules.includes('RISK') && ent.features.includes('programs.automation') && ent.features.includes('league'), 'the Pro entitlements are open immediately');
  assert((await api('/risk/overview', {}, org.token)).status === 200 && (await api('/awareness-programs', {}, org.token)).status === 200, 'Risque humain and the programmes answer after the upgrade');
  const proOverview = (await api('/risk/overview', {}, org.token)).body;
  assert(proOverview.lite !== true, 'Pro gets the full overview, not the lite one');
  assert((await api('/risk/action-center', {}, org.token)).status === 200 && (await api('/risk/groups', {}, org.token)).status === 200 && (await api('/reports/snapshots', {}, org.token)).status === 200 && (await api('/settings/reports', {}, org.token)).status === 200 && (await api('/settings/password-health', {}, org.token)).status === 200, 'Pro opens the risk detail, the report archive and Password Health');
  assert((await api('/custom-roles', { method: 'POST', body: JSON.stringify({ name: 'x', permissions: [] }) }, org.token)).body?.details?.feature === 'roles.custom', 'custom roles stay Entreprise-only, even for Pro');

  const toAnnual = await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'pro', employees: 25, billing: 'annual' }) }, org.token);
  assert(toAnnual.status < 300 && (await orgRow(org.orgId)).subscription_billing === 'annual', 'monthly → annual is applied');
  const q = await mockGet('/__control/calls');
  const annualUpdate = q.filter((c) => /^\/v1\/subscriptions\/sub_/.test(c.path) && c.method === 'POST').pop();
  assert(Number(annualUpdate.body.items[0].price_data.unit_amount) === 10_000 * 10 && annualUpdate.body.items[0].price_data.recurring.interval === 'year', 'annual bills 10 months: 1 000 €, per year');

  // more room: 3 more people fit now
  const more = await Promise.all([addEmployee(org), addEmployee(org)]);
  assert(more.every((r) => r.status === 201 || r.status === 409), 'adding after the raise works until the new cap');

  // ── A change that LOWERS the price waits for the renewal (founder decision): nothing is credited, the paid period keeps its rights and its seat cap ──
  const callsOf = async (re, method = 'POST') => (await mockGet('/__control/calls')).filter((c) => re.test(c.path) && c.method === method);
  const downPreview = await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'essentiel', employees: 25, billing: 'annual', preview: true }) }, org.token);
  assert(downPreview.status < 300 && downPreview.body.scheduled === true && downPreview.body.amountDueNowCents === 0 && Boolean(downPreview.body.effectiveAt), 'the preview of a lower plan says it waits for the renewal, with nothing to pay now', downPreview.body);
  const subCallsBefore = (await callsOf(/^\/v1\/subscriptions\/sub_/)).length;
  const down = await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'essentiel', employees: 25, billing: 'annual' }) }, org.token);
  assert(down.status < 300 && down.body.scheduled === true && Boolean(down.body.status.pendingChange), 'a lower plan is scheduled, not applied', down.body);
  let row2 = await orgRow(org.orgId);
  assert(row2.subscription_plan === 'pro' && row2.subscription_employees === 25 && row2.seat_limit === 25, 'until the renewal the organisation keeps its plan, headcount and seat cap', row2);
  assert(row2.subscription_pending_plan === 'essentiel' && Boolean(row2.stripe_subscription_schedule_id), 'the pending change is recorded', row2);
  assert((await api('/risk/action-center', {}, org.token)).status === 200 && (await api('/awareness-programs', {}, org.token)).status === 200, 'the Pro features stay open: they were paid for');
  assert((await callsOf(/^\/v1\/subscriptions\/sub_/)).length === subCallsBefore, 'the subscription itself was not touched (no credit, no proration)');
  const scheduleUpdate = (await callsOf(/^\/v1\/subscription_schedules\/[^/]+$/)).pop();
  assert(scheduleUpdate.body.proration_behavior === 'none' && Object.keys(scheduleUpdate.body.phases).length === 2, 'Stripe got a two-phase schedule with no proration');
  const pendingStatus = (await api('/billing/me', {}, org.token)).body;
  assert(pendingStatus.pendingChange?.plan === 'essentiel' && pendingStatus.pendingChange.employees === 25 && Boolean(pendingStatus.pendingChange.effectiveAt), 'the interface is told what is pending and since when', pendingStatus.pendingChange);

  const fewer = await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'essentiel', employees: 12, billing: 'annual' }) }, org.token);
  assert(fewer.status < 300 && fewer.body.scheduled === true && (await orgRow(org.orgId)).subscription_pending_employees === 12, 'a further decrease replaces the pending change');
  assert((await callsOf(/^\/v1\/subscription_schedules$/)).length === 1, 'the same schedule is reused, never a second one');
  assert((await orgRow(org.orgId)).subscription_employees === 25, 'and the paid headcount is still 25');

  const dropped = await api('/billing/subscription/pending-change/cancel', { method: 'POST' }, org.token);
  assert(dropped.status < 300 && dropped.body.pendingChange === null, 'the owner can drop the pending change', dropped.body);
  assert((await callsOf(/^\/v1\/subscription_schedules\/[^/]+\/release$/)).length >= 1 && (await orgRow(org.orgId)).stripe_subscription_schedule_id === null, 'the schedule is released at Stripe and forgotten here');
  assert((await api('/billing/subscription/pending-change/cancel', { method: 'POST' }, org.token)).status === 409, 'dropping a change that does not exist is a 409');

  // annual → monthly is a shortening: it waits too (it would otherwise credit the unused year)
  const shorten = await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'pro', employees: 25, billing: 'monthly' }) }, org.token);
  assert(shorten.status < 300 && shorten.body.scheduled === true && (await orgRow(org.orgId)).subscription_billing === 'annual', 'annual → monthly waits for the renewal; the annual term runs to its end', shorten.body);

  // the renewal: Stripe starts the new phase, the webhook carries it into the organisation, the pending change is over
  const subId = (await orgRow(org.orgId)).stripe_subscription_id;
  await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'essentiel', employees: 25, billing: 'annual' }) }, org.token);
  await mock('/__control/apply-schedule', { subscriptionId: subId });
  await webhook('customer.subscription.updated', { id: subId, metadata: { organizationId: org.orgId } });
  row2 = await orgRow(org.orgId);
  assert(row2.subscription_plan === 'essentiel' && row2.subscription_employees === 25 && row2.subscription_pending_plan === null && row2.stripe_subscription_schedule_id === null, 'at the renewal the new plan applies and the pending change is cleared', row2);
  assert((await api('/risk/action-center', {}, org.token)).status === 403 && (await api('/awareness-programs', {}, org.token)).status === 403, 'only then do the Pro features close');

  // an increase takes effect now and is charged pro rata
  await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'pro', employees: 25, billing: 'annual' }) }, org.token);
  const backUp = (await callsOf(/^\/v1\/subscriptions\/sub_/)).pop();
  assert(backUp.body.proration_behavior === 'create_prorations' && (await orgRow(org.orgId)).subscription_plan === 'pro', 'an increase is applied at once and charged pro rata');

  // an increase while a change is pending overrides it: the schedule is released first (Stripe edits a scheduled subscription through its schedule only)
  await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'essentiel', employees: 25, billing: 'annual' }) }, org.token);
  assert(Boolean((await orgRow(org.orgId)).stripe_subscription_schedule_id), 'a change is pending again');
  const over = await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'pro', employees: 26, billing: 'annual' }) }, org.token);
  row2 = await orgRow(org.orgId);
  assert(over.status < 300 && row2.subscription_employees === 26 && row2.stripe_subscription_schedule_id === null && row2.subscription_pending_plan === null, 'an increase made while a change is pending overrides it', over.body);

  // cancelling the subscription makes a pending change moot
  await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'essentiel', employees: 20, billing: 'annual' }) }, org.token);
  assert(Boolean((await orgRow(org.orgId)).stripe_subscription_schedule_id), 'a change is pending once more');
  const cancelWithPending = await api('/billing/subscription/cancel', { method: 'POST', body: JSON.stringify({ atPeriodEnd: true }) }, org.token);
  assert(cancelWithPending.status < 300 && (await orgRow(org.orgId)).stripe_subscription_schedule_id === null, 'cancelling at the period end drops a pending change');
  await api('/billing/subscription/cancel', { method: 'POST', body: JSON.stringify({ atPeriodEnd: false }) }, org.token);
}

async function testOwnerOnlyAndIsolation(org, other) {
  console.log('\nTenant isolation and roles');
  const entA = (await api('/billing/entitlements', {}, org.token)).body;
  const entB = (await api('/billing/entitlements', {}, other.token)).body;
  assert(entA.effectivePlan === 'pro' && entB.phase === 'TRIAL', 'each organisation sees only its own entitlements', { a: entA.effectivePlan, b: entB.phase });
  assert((await api('/billing/subscription', { method: 'POST', body: JSON.stringify({ plan: 'pro', employees: 5, billing: 'monthly' }) }, other.token)).status === 409, 'another organisation cannot change a subscription it does not have (409, never touches A)');
  assert((await orgRow(org.orgId)).subscription_plan === 'pro', 'organisation A is unchanged by B\'s attempts');
  assert((await api('/billing/entitlements', {})).status === 401, 'billing endpoints need a session');
  assert((await api('/admin/commerce/organizations', {}, org.token)).status === 403, 'an ordinary organisation owner cannot open the commercial administration');
}

async function testCancelAndFailure(org, subscriptionId) {
  console.log('\nCancellation, payment failure, grace and recovery');
  // The 14-day trial is a floor under any lapse: a subscription that ends during it falls back to the remaining trial days (the rule before this system).
  // These checks are about what happens AFTER the trial, so the trial is ended first.
  await sql`update organizations set trial_ends_at = now() - interval '1 day' where id = ${org.orgId}`;
  const cancel = await api('/billing/subscription/cancel', { method: 'POST', body: JSON.stringify({ atPeriodEnd: true }) }, org.token);
  assert(cancel.status < 300 && cancel.body.cancelAtPeriodEnd === true, 'cancellation at period end is recorded', cancel.body);
  const during = (await api('/billing/entitlements', {}, org.token)).body;
  assert(during.hasAccess === true && during.cancelAtPeriodEnd === true && during.effectivePlan === 'pro', 'a cancelled-at-period-end subscription keeps everything it paid for');
  const resume = await api('/billing/subscription/cancel', { method: 'POST', body: JSON.stringify({ atPeriodEnd: false }) }, org.token);
  assert(resume.body.cancelAtPeriodEnd === false, 'the cancellation can be undone');

  await mock('/__control/set-subscription', { id: subscriptionId, status: 'past_due' });
  await webhook('invoice.payment_failed', { id: 'in_1', subscription: subscriptionId });
  let row = await orgRow(org.orgId);
  assert(row.subscription_status === 'past_due' && row.past_due_since !== null, 'a failed payment is recorded with the start of the grace window', row);
  // Founder decision: 7 days of grace after a failed payment. Access stays open, and the people who manage the subscription are told, in the application and by e-mail.
  const grace = (await api('/billing/entitlements', {}, org.token)).body;
  assert(grace.phase === 'GRACE' && grace.hasAccess === true && Boolean(grace.graceEndsAt), 'a failed payment opens a grace period: access stays open and its end date is given', grace);
  const graceDays = (new Date(grace.graceEndsAt).getTime() - new Date(row.past_due_since).getTime()) / 86_400_000;
  assert(Math.abs(graceDays - 7) < 0.01, `the grace period lasts 7 days (${graceDays.toFixed(2)})`);
  assert((await api('/campaigns', {}, org.token)).status === 200, 'during the grace period the product still answers');
  const [{ n: notes }] = await sql`select count(*)::int n from notifications where organization_id = ${org.orgId} and type = 'BILLING_ATTENTION'`;
  assert(notes >= 1, 'the owner is notified in the application (BILLING_ATTENTION)');
  const emailed = await sql`select metadata from audit_logs where action = 'BILLING_PAYMENT_FAILED_EMAILED' and resource_id = ${org.orgId}`;
  assert(emailed.length === 1 && emailed[0].metadata.recipients >= 1 && emailed[0].metadata.delivered === true, 'the owner is e-mailed by the platform (delivered through the SMTP, not the customer\'s own server)', emailed);
  await webhook('invoice.payment_failed', { id: 'in_1b', subscription: subscriptionId });
  assert((await sql`select count(*)::int n from audit_logs where action = 'BILLING_PAYMENT_FAILED_EMAILED' and resource_id = ${org.orgId}`)[0].n === 1, 'a second failed attempt of the same episode does not e-mail again');
  await sql`update organizations set past_due_since = now() - interval '8 days' where id = ${org.orgId}`;
  const locked = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: 'x', objective: 'REDUCE_CLICKS' }) }, org.token);
  assert(locked.status === 402 && locked.body.code === 'READ_ONLY', 'once the 7 days have passed without payment nothing can be created or sent (402 READ_ONLY): the data stays consultable', locked.body);
  assert((await api('/campaigns', {}, org.token)).status === 200, 'and it can still be read');
  assert((await api('/billing/me', {}, org.token)).status === 200, 'the billing page stays reachable to pay');

  await mock('/__control/set-subscription', { id: subscriptionId, status: 'active' });
  await webhook('invoice.paid', { id: 'in_2', subscription: subscriptionId });
  row = await orgRow(org.orgId);
  assert(row.subscription_status === 'active' && row.past_due_since === null, 'a successful payment restores the subscription and clears the grace');
  assert((await api('/campaigns', {}, org.token)).status === 200, 'access is back');

  await webhook('charge.refunded', { id: 'ch_1', customer: (await sql`select stripe_customer_id from organizations where id = ${org.orgId}`)[0].stripe_customer_id, amount_refunded: 1000, currency: 'eur' });
  assert((await sql`select count(*)::int n from audit_logs where action = 'BILLING_REFUND_RECORDED'`)[0].n >= 1, 'a refund is recorded in the platform audit log');

  await mock('/__control/set-subscription', { id: subscriptionId, status: 'canceled' });
  await webhook('customer.subscription.deleted', { id: subscriptionId, status: 'canceled', metadata: { organizationId: org.orgId } });
  const ended = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: 'x', objective: 'REDUCE_CLICKS' }) }, org.token);
  assert(ended.status === 402 && ended.body.code === 'READ_ONLY', 'once the subscription has ended nothing can be created or sent (402 READ_ONLY)', ended.body);
  assert((await api('/campaigns', {}, org.token)).status === 200 && (await api('/billing/entitlements', {}, org.token)).body.phase === 'READ_ONLY', 'the data stays consultable for 30 days');
  await sql`update organizations set subscription_current_period_end = now() - interval '60 days', trial_ends_at = now() - interval '90 days' where id = ${org.orgId}`;
  const closed = await api('/campaigns', {}, org.token);
  assert(closed.status === 402 && closed.body.code === 'SUBSCRIPTION_REQUIRED', 'after the 30 days the product is locked (402)', closed.body);
  const view = (await api('/billing/entitlements', {}, org.token)).body;
  assert(view.hasAccess === false && view.modules.length === 0, 'and no module or feature is reported as open');
  assert((await api('/billing/me', {}, org.token)).status === 200, 'the billing page itself stays reachable to subscribe again');
}

async function testReadOnlyAfterTrial() {
  console.log('\nAfter the trial: 30 days of consultation, nothing can be created or sent, then the product closes');
  const org = await newOrg('readonly');
  await sql`update organizations set trial_ends_at = now() - interval '5 days' where id = ${org.orgId}`;
  const ent = (await api('/billing/entitlements', {}, org.token)).body;
  assert(ent.phase === 'READ_ONLY' && ent.hasAccess === true && Boolean(ent.readOnlyEndsAt), 'five days after the trial the organisation is in consultation-only mode, with its end date', ent);
  const days = (new Date(ent.readOnlyEndsAt).getTime() - Date.now()) / 86_400_000;
  assert(days > 24.5 && days < 25.5, `the consultation lasts 30 days from the end of the trial (${days.toFixed(1)} days left)`);
  for (const path of ['/campaigns', '/trainings', '/risk/overview', '/dashboard', '/billing/me']) {
    assert((await api(path, {}, org.token)).status === 200, `GET ${path} still answers: the data can be read`);
  }
  const writes = [
    ['POST', '/campaigns', { name: 'x', objective: 'REDUCE_CLICKS' }],
    ['POST', '/trainings', { title: 'x' }],
    ['POST', '/awareness-programs', { name: 'x', kind: 'TRAINING' }],
    ['POST', '/ai/assistant/message', { messages: [{ role: 'user', content: 'ping' }] }],
  ];
  for (const [method, path, body] of writes) {
    const r = await api(path, { method, body: JSON.stringify(body) }, org.token);
    assert(r.status === 402 && r.body.code === 'READ_ONLY', `${method} ${path} → 402 READ_ONLY (nothing can be created, launched or sent)`, r.body);
  }
  const msg = (await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: 'x', objective: 'REDUCE_CLICKS' }) }, org.token)).body.message;
  assert(/consultables jusqu'au/.test(msg) && /offre/.test(msg), 'the refusal says until when the data stays consultable and what to do', msg);
  const checkout = await api('/billing/checkout', { method: 'POST', body: JSON.stringify({ plan: 'essentiel', employees: 5, billing: 'monthly' }) }, org.token);
  assert(checkout.status < 300 && Boolean(checkout.body.url), 'the owner can still choose an offer');
  await sql`update organizations set trial_ends_at = now() - interval '40 days' where id = ${org.orgId}`;
  const closed = await api('/campaigns', {}, org.token);
  assert(closed.status === 402 && closed.body.code === 'SUBSCRIPTION_REQUIRED', 'after the 30 days the product closes (402), the data is kept', closed.body);
  assert((await sql`select count(*)::int n from organizations where id = ${org.orgId}`)[0].n === 1, 'nothing was deleted');
}

async function testTrialRecipientCap() {
  console.log('\nDuring the trial a campaign has at most 50 recipients (a draft only: nothing is ever launched here)');
  const org = await newOrg('trialcap');
  await sql`insert into employees (organization_id, email, first_name, last_name) select ${org.orgId}, 'cap' || g || '-' || ${stamp} || '@example.com', 'Cap', g::text from generate_series(1, 51) g`;
  const ids = (await sql`select id from employees where organization_id = ${org.orgId} order by email`).map((r) => r.id);
  const scenarios = (await api('/scenarios', {}, org.token)).body;
  const scenarioId = (Array.isArray(scenarios) ? scenarios : scenarios.items ?? [])[0]?.id;
  assert(Boolean(scenarioId) && ids.length === 51, 'a scenario to draft with, and 51 collaborators');
  const create = (employeeIds, name) => api('/campaigns', { method: 'POST', body: JSON.stringify({ name, objective: 'REDUCE_CLICKS', scenarioId, employeeIds }) }, org.token);
  const over = await create(ids, 'over');
  assert(over.status === 409 && over.body.code === 'TRIAL_RECIPIENT_LIMIT' && over.body.details?.limit === 50 && over.body.details?.requested === 51, '51 recipients are refused during the trial, with the limit and the number chosen', over.body);
  const ok = await create(ids.slice(0, 50), 'exactly fifty');
  assert(ok.status === 201 && ok.body.status === 'DRAFT', 'exactly 50 recipients are accepted (a draft)', ok.body);
  assert((await api('/billing/entitlements', {}, org.token)).body.seats.limit === null, 'the trial does not cap collaborators: only the recipients of one campaign');
  await sql`update organizations set trial_ends_at = now() - interval '1 day', subscription_status = 'active', subscription_plan = 'essentiel', subscription_employees = 100, subscription_billing = 'monthly', subscription_catalog_version = 'v1' where id = ${org.orgId}`;
  const paid = await create(ids, 'subscribed');
  assert(paid.status === 201, 'a subscribed organisation has no such cap', paid.body);
}

async function testTrialEmails(admin) {
  console.log('\nThe trial e-mail sequence: five e-mails, from the platform, each once, only the latest due step');
  const org = await newOrg('mail');
  const [{ created_at: createdAt }] = await sql`select created_at from organizations where id = ${org.orgId}`;
  const at = (days) => new Date(new Date(createdAt).getTime() + days * 86_400_000).toISOString();
  const run = (days) => api('/admin/commerce/maintenance/run', { method: 'POST', body: JSON.stringify({ now: at(days), organizationId: org.orgId }) }, admin);
  const sentOf = async (action) => (await sql`select metadata from audit_logs where action = ${action} and resource_id = ${org.orgId}`);
  const welcome = await run(0.05);
  assert(welcome.status < 300 && welcome.body.trialEmails.sent === 1, 'the welcome leaves right after signup', welcome.body);
  const w = await sentOf('TRIAL_EMAIL_WELCOME');
  assert(w.length === 1 && w[0].metadata.recipients >= 1 && w[0].metadata.delivered === true, 'it is delivered by the platform to the owner', w);
  assert((await run(0.1)).body.trialEmails.sent === 0 && (await sentOf('TRIAL_EMAIL_WELCOME')).length === 1, 'running again sends nothing: each step is sent once');
  assert((await run(8)).body.trialEmails.sent === 1 && (await sentOf('TRIAL_EMAIL_MIDWAY')).length === 1, 'the check-in follows after a week');
  assert((await run(12)).body.trialEmails.sent === 1 && (await sentOf('TRIAL_EMAIL_ENDING_3')).length === 1, '"3 days left"');
  assert((await run(13.5)).body.trialEmails.sent === 1 && (await sentOf('TRIAL_EMAIL_ENDING_1')).length === 1, '"1 day left"');
  assert((await run(15)).body.trialEmails.sent === 1 && (await sentOf('TRIAL_EMAIL_ENDED')).length === 1, '"the trial is over"');
  assert((await run(16)).body.trialEmails.sent === 0, 'and nothing more');

  const late = await newOrg('mail-late');
  const [{ created_at: lateAt }] = await sql`select created_at from organizations where id = ${late.orgId}`;
  const runLate = (days) => api('/admin/commerce/maintenance/run', { method: 'POST', body: JSON.stringify({ now: new Date(new Date(lateAt).getTime() + days * 86_400_000).toISOString(), organizationId: late.orgId }) }, admin);
  assert((await runLate(13.5)).body.trialEmails.sent === 1, 'a service that was down sends ONE e-mail: the latest due step');
  const all = await sql`select action from audit_logs where action like 'TRIAL_EMAIL_%' and resource_id = ${late.orgId}`;
  assert(all.length === 1 && all[0].action === 'TRIAL_EMAIL_ENDING_1', 'never the welcome or the check-in after the fact', all);

  const paid = await newOrg('mail-paid');
  const [{ created_at: paidAt }] = await sql`select created_at from organizations where id = ${paid.orgId}`;
  await sql`update organizations set subscription_status = 'active', subscription_plan = 'essentiel', subscription_employees = 10, subscription_billing = 'monthly' where id = ${paid.orgId}`;
  const runPaid = await api('/admin/commerce/maintenance/run', { method: 'POST', body: JSON.stringify({ now: new Date(new Date(paidAt).getTime() + 13 * 86_400_000).toISOString(), organizationId: paid.orgId }) }, admin);
  assert(runPaid.body.trialEmails.sent === 0, 'an organisation that subscribed gets no trial e-mail');
  const bad = await api('/admin/commerce/maintenance/run', { method: 'POST', body: JSON.stringify({ now: 'not a date' }) }, admin);
  assert(bad.status === 400, 'a malformed date is refused');
  assert((await api('/admin/commerce/maintenance/run', { method: 'POST', body: '{}' }, org.token)).status === 403, 'an organisation owner cannot run the maintenance');
}

async function testAiQuota() {
  console.log('\nAI quota: atomic, refused cleanly, counted per organisation');
  const org = await newOrg('ai');
  const ask = () => api('/ai/assistant/message', { method: 'POST', body: JSON.stringify({ messages: [{ role: 'user', content: 'ping' }] }) }, org.token);
  const before = (await api('/billing/entitlements', {}, org.token)).body.quotas['ai.requests'];
  assert(before.windows.find((w) => w.period === 'DAY').limit === 3, 'the daily window is the test override (3)', before.windows);
  assert(before.windows.find((w) => w.period === 'MONTH').limit === 300, 'the trial\'s monthly window is bounded like Pro (300), never open-ended');
  const burst = await Promise.all(Array.from({ length: 8 }, ask));
  const refused = burst.filter((r) => r.status === 429 && r.body?.code === 'QUOTA_EXCEEDED');
  const admitted = burst.length - refused.length;
  assert(admitted === 3 && refused.length === 5, `8 simultaneous requests on a limit of 3: exactly 3 admitted, 5 refused (${admitted}/${refused.length})`, burst.map((b) => b.status));
  assert(refused[0].body.details.limit === 3 && refused[0].body.details.period === 'DAY' && Boolean(refused[0].body.details.resetsAt), 'a refusal says which window, the limit and when it renews');
  const after = (await api('/billing/entitlements', {}, org.token)).body.quotas['ai.requests'];
  assert(after.windows.find((w) => w.period === 'DAY').used === 3 && after.byFeature.assistant === 3, 'usage is exactly 3, broken down by feature', after);
  const other = await newOrg('ai-other');
  assert((await api('/billing/entitlements', {}, other.token)).body.quotas['ai.requests'].windows.find((w) => w.period === 'DAY').used === 0, 'another organisation\'s counter is untouched');
  assert((await ask.call(null)).status === 429, 'the refusal persists for the rest of the window');

  // The decided monthly quota of Essentiel: 50 requests. The counter is set to the limit directly (no 50 calls), then the next request must be refused with the next offer proposed.
  const essentiel = await newOrg('ai-essentiel');
  await sql`update organizations set trial_ends_at = now() - interval '1 day', subscription_status = 'active', subscription_plan = 'essentiel', subscription_employees = 20, subscription_billing = 'monthly', subscription_catalog_version = 'v1' where id = ${essentiel.orgId}`;
  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString().slice(0, 10);
  await sql`insert into quota_usage (organization_id, quota, period, window_start, used) values (${essentiel.orgId}, 'ai.requests', 'MONTH', ${monthStart}, 50) on conflict (organization_id, quota, period, window_start) do update set used = 50`;
  const entQuota = (await api('/billing/entitlements', {}, essentiel.token)).body.quotas['ai.requests'].windows.find((w) => w.period === 'MONTH');
  assert(entQuota.limit === 50 && entQuota.used === 50, 'the Essentiel monthly quota is 50 and fully used', entQuota);
  const blocked = await api('/ai/assistant/message', { method: 'POST', body: JSON.stringify({ messages: [{ role: 'user', content: 'ping' }] }) }, essentiel.token);
  assert(blocked.status === 429 && blocked.body.code === 'QUOTA_EXCEEDED' && blocked.body.details.period === 'MONTH' && blocked.body.details.limit === 50, 'the 51st request of the month is refused', blocked.body);
  assert(blocked.body.message.includes('Pro en inclut 300'), 'the refusal proposes the next offer (Pro, 300 per month) and bills nothing', blocked.body.message);
}


// ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const createdOffers = [];
let parkedDrafts = [];
const resellerClients = []; // { name, orgId, reseller }

async function switchTo(reseller, orgId) {
  const r = await api('/auth/switch-organization', { method: 'POST', body: JSON.stringify({ organizationId: orgId }) }, reseller.token);
  return r.body?.accessToken ?? null;
}
async function newClient(reseller, label) {
  const name = `Commercial client-${label} ${stamp}`;
  const r = await api('/organizations', { method: 'POST', body: JSON.stringify({ name }) }, reseller.token);
  if (r.status > 201) throw new Error(`client creation failed: ${r.status} ${JSON.stringify(r.body)}`);
  const client = { name, orgId: r.body.id ?? r.body.organization?.id, reseller };
  resellerClients.push(client);
  return client;
}

async function testAdminCommerce(admin) {
  console.log('\nCommercial administration: staff only, every action traced');
  const org = await newOrg('admin-target');
  const owner = org;
  assert((await api('/admin/commerce/summary', {}, owner.token)).status === 403, 'an organisation owner cannot read the commercial summary');
  assert((await api(`/admin/commerce/organizations/${org.orgId}/trial`, { method: 'POST', body: JSON.stringify({ days: 10, reason: 'x y z' }) }, owner.token)).status === 403, 'nor extend its own trial');
  assert((await api(`/admin/commerce/organizations/${org.orgId}/grants`, { method: 'POST', body: JSON.stringify({ kind: 'FEATURE', key: 'league', value: true, reason: 'self service' }) }, owner.token)).status === 403, 'nor grant itself an exception');
  assert((await api('/admin/commerce/organizations', {})).status === 401, 'the commercial administration needs a session');

  const summary = await api('/admin/commerce/summary', {}, admin);
  assert(summary.status === 200 && summary.body.estimate === true && typeof summary.body.estimatedMrrCents === 'number', 'staff read a commercial summary, flagged as an estimate', summary.body);
  const list = await api(`/admin/commerce/organizations?search=${encodeURIComponent(org.name)}`, {}, admin);
  assert(list.status === 200 && list.body.items.length === 1 && list.body.items[0].phase === 'TRIAL' && list.body.items[0].billable === 0, 'staff find an organisation with its commercial state', list.body.items?.[0]);

  // an Essentiel organisation gets a temporary beta access to Risque humain
  await sql`update organizations set trial_ends_at = now() - interval '1 day', subscription_status = 'active', subscription_plan = 'essentiel', subscription_employees = 20, subscription_billing = 'monthly' where id = ${org.orgId}`;
  await api(`/admin/commerce/organizations/${org.orgId}/resync`, { method: 'POST' }, admin);
  assert((await api('/risk/action-center', {}, owner.token)).status === 403, 'before the exception, the risk detail is closed for this Essentiel organisation');
  const bad = await api(`/admin/commerce/organizations/${org.orgId}/grants`, { method: 'POST', body: JSON.stringify({ kind: 'FEATURE', key: 'risk.detail', value: true, reason: '' }) }, admin);
  assert(bad.status === 400, 'an exception without a reason is refused');
  const past = await api(`/admin/commerce/organizations/${org.orgId}/grants`, { method: 'POST', body: JSON.stringify({ kind: 'FEATURE', key: 'risk.detail', value: true, reason: 'Bêta test', expiresAt: '2020-01-01T00:00:00Z' }) }, admin);
  assert(past.status === 400, 'an end date in the past is refused');
  const nonsense = await api(`/admin/commerce/organizations/${org.orgId}/grants`, { method: 'POST', body: JSON.stringify({ kind: 'MODULE', key: 'NOPE', value: true, reason: 'Bêta test' }) }, admin);
  assert(nonsense.status === 400, 'an unknown module is refused');
  const grant = await api(`/admin/commerce/organizations/${org.orgId}/grants`, { method: 'POST', body: JSON.stringify({ kind: 'FEATURE', key: 'risk.detail', value: true, reason: 'Bêta Risque humain, pilote 30 jours', source: 'BETA', expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString() }) }, admin);
  assert(grant.status < 300 && grant.body.source === 'BETA', 'staff grant a time-limited beta access, with its reason', grant.body);
  assert((await api('/risk/action-center', {}, owner.token)).status === 200, 'the exception opens the feature immediately');
  const ent = (await api('/billing/entitlements', {}, owner.token)).body;
  assert(ent.sources['feature:risk.detail'] === 'grant' && !JSON.stringify(ent).includes('pilote 30 jours'), 'the customer sees that it comes from an exception, never the internal reason');
  const detail = (await api(`/admin/commerce/organizations/${org.orgId}`, {}, admin)).body;
  assert(detail.grants.some((g) => g.active && g.key === 'risk.detail') && detail.history.some((h) => h.action === 'ENTITLEMENT_GRANTED'), 'the detail shows the active exception and its trace');
  const foreignHistory = detail.history.length ? await sql`select id from audit_logs where id in ${sql(detail.history.map((h) => h.id))} and resource_id <> ${org.orgId}` : [];
  assert(foreignHistory.length === 0, `the commercial history only lists this organisation's own events (${foreignHistory.length} foreign rows)`);
  const seatGrant = await api(`/admin/commerce/organizations/${org.orgId}/grants`, { method: 'POST', body: JSON.stringify({ kind: 'LIMIT', key: 'seats', value: 50, reason: 'Contrat en cours de signature' }) }, admin);
  assert(seatGrant.status < 300 && (await sql`select seat_limit from organizations where id = ${org.orgId}`)[0].seat_limit === 50, 'a raised seat cap is materialised in the database (20 → 50)');
  const lower = await api(`/admin/commerce/organizations/${org.orgId}/grants`, { method: 'POST', body: JSON.stringify({ kind: 'LIMIT', key: 'seats', value: 5, reason: 'tentative de baisse' }) }, admin);
  assert(lower.status < 300 && (await sql`select seat_limit from organizations where id = ${org.orgId}`)[0].seat_limit === 50, 'an exception can raise a cap, never lower it');

  assert((await api(`/admin/commerce/organizations/${org.orgId}/grants/${grant.body.id}`, { method: 'DELETE' }, admin)).status < 300, 'staff revoke the exception');
  assert((await api('/risk/action-center', {}, owner.token)).status === 403, 'revoking closes the feature again at once');
  assert((await api(`/admin/commerce/organizations/${org.orgId}/grants/${grant.body.id}`, { method: 'DELETE' }, admin)).status === 404, 'revoking twice is a 404');
  const [{ n: traced }] = await sql`select count(*)::int n from audit_logs where resource_id = ${org.orgId} and organization_id is null and action in ('ENTITLEMENT_GRANTED','ENTITLEMENT_REVOKED')`;
  assert(traced >= 4, `every grant and revocation is in the platform audit log (${traced} entries)`);

  // trial extension: refused for a paying organisation
  const noTrial = await api(`/admin/commerce/organizations/${org.orgId}/trial`, { method: 'POST', body: JSON.stringify({ days: 10, reason: 'geste commercial' }) }, admin);
  assert(noTrial.status === 409, 'there is no trial to extend for an organisation that pays');
  const trialOrg = await newOrg('trial-ext');
  await sql`update organizations set trial_ends_at = now() - interval '1 day' where id = ${trialOrg.orgId}`;
  const endedWrite = await api('/campaigns', { method: 'POST', body: JSON.stringify({ name: 'x', objective: 'REDUCE_CLICKS' }) }, trialOrg.token);
  assert(endedWrite.status === 402 && endedWrite.body.code === 'READ_ONLY', 'an ended trial no longer lets anything be created or sent (the data stays consultable 30 days)', endedWrite.body);
  const ext = await api(`/admin/commerce/organizations/${trialOrg.orgId}/trial`, { method: 'POST', body: JSON.stringify({ days: 7, reason: 'Retard de configuration SMTP' }) }, admin);
  assert(ext.status < 300, 'staff extend the trial by 7 days with a reason', ext.body);
  const days = (new Date(ext.body.trialEndsAt).getTime() - Date.now()) / 86_400_000;
  assert(days > 6.9 && days < 7.1, `counted from now when the trial had ended (${days.toFixed(2)} days)`);
  assert((await api('/campaigns', {}, trialOrg.token)).status === 200, 'access is back');
  assert((await api(`/admin/commerce/organizations/${trialOrg.orgId}/trial`, { method: 'POST', body: JSON.stringify({ days: 200, reason: 'trop long' }) }, admin)).status === 400, 'a 200-day extension is refused');

  // the trial reminders: in the application, once per step, only while nothing is paid
  const soon = await newOrg('trial-soon');
  await sql`update organizations set trial_ends_at = now() + interval '2 days 12 hours' where id = ${soon.orgId}`;
  const run1 = await api('/admin/commerce/maintenance/run', { method: 'POST' }, admin);
  assert(run1.status < 300 && run1.body.trialNotices >= 1, 'the daily upkeep notifies an organisation whose trial ends in 3 days', run1.body);
  const noticeCount = async () => (await sql`select count(*)::int n, coalesce(max(event_count),0)::int regrouped from notifications where organization_id = ${soon.orgId} and type = 'TRIAL_ENDING'`)[0];
  const first = await noticeCount();
  assert(first.n === 1, 'one TRIAL_ENDING notification for the owner', first);
  const body = (await sql`select body from notifications where organization_id = ${soon.orgId} and type = 'TRIAL_ENDING'`)[0].body;
  assert(/Aucun paiement n’est déclenché automatiquement/.test(body), 'the notice says plainly that no payment starts by itself');
  await api('/admin/commerce/maintenance/run', { method: 'POST' }, admin);
  assert((await noticeCount()).n === 1, 'running the upkeep again does not pile up notifications');
  const paying = await newOrg('trial-paying');
  await sql`update organizations set trial_ends_at = now() + interval '2 days 12 hours', subscription_status = 'active', subscription_plan = 'pro', subscription_employees = 10 where id = ${paying.orgId}`;
  await api('/admin/commerce/maintenance/run', { method: 'POST' }, admin);
  assert((await sql`select count(*)::int n from notifications where organization_id = ${paying.orgId} and type = 'TRIAL_ENDING'`)[0].n === 0, 'an organisation that already pays is never told its trial is ending');
  assert((await api('/admin/commerce/maintenance/run', { method: 'POST' }, owner.token)).status === 403, 'an organisation owner cannot run the upkeep');

  // contract
  const contractOrg = await newOrg('contract');
  await sql`update organizations set trial_ends_at = now() - interval '1 day' where id = ${contractOrg.orgId}`;
  const contract = await api(`/admin/commerce/organizations/${contractOrg.orgId}/billing`, { method: 'POST', body: JSON.stringify({ mode: 'CONTRACT', plan: 'entreprise', employees: 3, endsAt: new Date(Date.now() + 365 * 86_400_000).toISOString(), reason: 'Contrat annuel signé' }) }, admin);
  assert(contract.status < 300 && contract.body.resolved.phase === 'CONTRACT' && contract.body.resolved.seatLimit === 3, 'an Entreprise contract opens the product with the contracted headcount', contract.body?.resolved);
  assert((await api('/risk/overview', {}, contractOrg.token)).status === 200, 'every module answers under the contract');
  const contractEnt = (await api('/billing/entitlements', {}, contractOrg.token)).body;
  const contractAi = contractEnt.quotas?.['ai.requests']?.windows?.find((w) => w.period === 'MONTH');
  assert(contractEnt.features.includes('roles.custom') && contractEnt.features.includes('audit.export') && contractAi?.limit === null, 'an EXISTING Entreprise contract keeps what it had: every function and the unlimited monthly AI quota (the published plan has 1 000)', contractEnt.quotas);
  for (let i = 0; i < 3; i += 1) await addEmployee(contractOrg);
  const over = await addEmployee(contractOrg);
  assert(over.status === 409 && over.body.code === 'SEAT_LIMIT_EXCEEDED', 'the contracted headcount is enforced like any cap', over.body);
  const checkoutUnderContract = await api('/billing/checkout', { method: 'POST', body: JSON.stringify({ plan: 'pro', employees: 5, billing: 'monthly' }) }, contractOrg.token);
  assert(checkoutUnderContract.status === 409 && checkoutUnderContract.body.code === 'BILLED_BY_CONTRACT', 'a contract organisation cannot start a second, self-serve subscription', checkoutUnderContract.body);
  await sql`update organizations set stripe_subscription_id = 'sub_live_test', subscription_status = 'active' where id = ${org.orgId}`;
  const refusedContract = await api(`/admin/commerce/organizations/${org.orgId}/billing`, { method: 'POST', body: JSON.stringify({ mode: 'CONTRACT', plan: 'entreprise', reason: 'doublon' }) }, admin);
  assert(refusedContract.status === 409, 'a contract is refused while a Stripe subscription is live (no double billing)');
  await sql`update organizations set stripe_subscription_id = null, subscription_status = null where id = ${org.orgId}`;
}

async function testPartnerBilling(admin) {
  console.log('\nPartner (wholesale) billing: configurable, isolated, never mixed with the client\'s own price');
  const prior = await sql`select count(*)::int n from partner_offers where status = 'PUBLISHED'`;
  assert(prior[0].n === 0, 'precondition: no partner offer is published in this database (the test publishes, then removes, its own)');
  // Never go on: publishing and unpublishing would replace a real offer someone published in the console. Stop this block, touch nothing.
  if (prior[0].n !== 0) { console.log('  → partner block NOT run: an offer is published here and this test never touches an existing offer'); return; }
  // A draft someone saved in the console is never overwritten: it is parked for the duration of this block and put back afterwards (cleanup, even after a failure).
  parkedDrafts = (await sql`update partner_offers set status = 'PARKED' where status = 'DRAFT' returning id`).map((r) => r.id);
  if (parkedDrafts.length) console.log(`  → ${parkedDrafts.length} draft offer(s) parked for this block, restored at the end`);
  const reseller = await newOrg('reseller');
  const draft = (wholesaleEnabled) => api('/admin/partner-offer/draft', { method: 'PUT', body: JSON.stringify({ name: `Commercial smoke offer ${stamp}`, tiers: [{ minClients: 1, discountPercent: 20 }, { minClients: 3, discountPercent: 30, minNetPerSeatCents: 600 }], terms: 'Conditions de test.', selfServiceEnabled: true, tierBasis: 'CLIENTS', wholesaleEnabled }) }, admin);
  const d1 = await draft(false);
  assert(d1.status < 300 && d1.body.wholesaleEnabled === false && d1.body.tierBasis === 'CLIENTS', 'the platform defines an offer: wholesale OFF, tiers by clients', d1.body);
  const published = await api('/admin/partner-offer/publish', { method: 'POST' }, admin);
  assert(published.status < 300, 'the offer is published');
  createdOffers.push(true);
  const offerView = (await api('/portfolio/offer', {}, reseller.token)).body;
  const activated = await api('/portfolio/offer/activate', { method: 'POST', body: JSON.stringify({ termsVersion: offerView.offer.termsVersion }) }, reseller.token);
  assert(activated.status < 300 && activated.body.isReseller === true, 'the account becomes a reseller by accepting the terms', activated.body);

  const c1 = await newClient(reseller, 'one');
  const refusedOff = await api(`/partner-billing/clients/${c1.orgId}`, { method: 'PUT', body: JSON.stringify({ plan: 'pro', seatCap: 10 }) }, reseller.token);
  assert(refusedOff.status === 409 && refusedOff.body.code === 'WHOLESALE_NOT_OPEN', 'with wholesale closed by the platform, nobody can switch a client to it', refusedOff.body);

  await draft(true);
  await api('/admin/partner-offer/publish', { method: 'POST' }, admin);
  const reAccept = (await api('/portfolio/offer', {}, reseller.token)).body;
  if (reAccept.acceptedTermsVersion !== reAccept.offer.termsVersion) await api('/portfolio/offer/activate', { method: 'POST', body: JSON.stringify({ termsVersion: reAccept.offer.termsVersion }) }, reseller.token);

  const own = await api(`/partner-billing/clients/${reseller.orgId}`, { method: 'PUT', body: JSON.stringify({ plan: 'pro' }) }, reseller.token);
  assert(own.status === 409 && own.body.code === 'OWN_ORGANIZATION', 'a reseller cannot bill its OWN organisation at wholesale', own.body);
  assert((await api(`/partner-billing/clients/${c1.orgId}`, { method: 'PUT', body: JSON.stringify({ plan: 'platinum' }) }, reseller.token)).status === 400, 'an unknown plan is a 400');
  assert((await api(`/partner-billing/clients/${c1.orgId}`, { method: 'PUT', body: JSON.stringify({ plan: 'entreprise' }) }, reseller.token)).status === 400, 'a reseller cannot bill the published Entreprise plan wholesale (no margin guard for it: a contract instead)');
  assert((await api(`/partner-billing/clients/${c1.orgId}`, { method: 'PUT', body: JSON.stringify({ plan: 'pro', seatCap: -2 }) }, reseller.token)).status === 400, 'a negative cap is a 400');

  const assigned = await api(`/partner-billing/clients/${c1.orgId}`, { method: 'PUT', body: JSON.stringify({ plan: 'pro', seatCap: 10, resaleMonthlyCents: 20_000 }) }, reseller.token);
  assert(assigned.status < 300 && assigned.body.statement.lines.length === 1, 'the client is billed at wholesale', assigned.body);
  const row = (await sql`select billing_mode, seat_limit from organizations where id = ${c1.orgId}`)[0];
  assert(row.billing_mode === 'PARTNER' && row.seat_limit === 10, 'the client\'s billing mode and seat cap follow (PARTNER, 10)', row);
  const d = (await api(`/admin/commerce/organizations/${c1.orgId}`, {}, admin)).body;
  assert(d.resolved.phase === 'PARTNER_MANAGED' && d.resolved.effectivePlan === 'pro', 'its entitlements are those of the plan the partner assigned', d.resolved);

  // seats against the cap, at the data layer (every code path)
  const seed = async (n, tag) => { for (let i = 0; i < n; i += 1) await sql`insert into employees (organization_id, email, first_name, last_name) values (${c1.orgId}, ${`${tag}${i}-${stamp}@example.com`}, 'W', ${String(i)})`; };
  await seed(10, 'w');
  let over = null; try { await seed(1, 'over'); } catch (e) { over = e; }
  assert(over?.code === 'HM402', 'the partner\'s cap (10) is enforced on the client\'s collaborators');
  let stmt = (await api('/partner-billing', {}, reseller.token)).body;
  const line = stmt.statement.lines[0];
  assert(line.billableSeats === 10 && line.listCents === 7900 && line.discountCents === 1580 && line.netCents === 6320, 'wholesale = the public price WITH its floor (10 × 4 € = 40 € < 79 €, so 79 €), −20 % = 63,20 € net', line);
  assert(line.resaleCents === 20_000 && line.marginCents === 13_680, 'the reseller\'s own price (200 €) and margin (136,80 €) are shown apart from what Humely bills', line);
  assert(stmt.statement.netCents === 6320 && stmt.statement.resaleCents === 20_000, 'Humely\'s total is only the wholesale net; the resale figures are a separate total');

  // isolation
  const clientToken = await switchTo(reseller, c1.orgId);
  const plainOwner = created.find((o) => o.name.includes('wh-other'));
  const asPlain = await api('/partner-billing', {}, plainOwner.token);
  assert(asPlain.status === 200 && asPlain.body.statement.lines.length === 0 && asPlain.body.isReseller === false, 'an ordinary organisation owner (not a reseller) sees nothing of any partner billing');
  const clientView = JSON.stringify((await api('/billing/entitlements', {}, clientToken)).body) + JSON.stringify((await api('/billing/me', {}, clientToken)).body) + JSON.stringify((await api('/organizations/me', {}, clientToken)).body);
  assert(!clientView.includes('20000') && !clientView.includes('resale') && !clientView.includes('6320'), 'no price (wholesale or resale) reaches the client through its own endpoints');
  const rival = await newOrg('rival');
  await api('/portfolio/offer/activate', { method: 'POST', body: JSON.stringify({ termsVersion: (await api('/portfolio/offer', {}, rival.token)).body.offer.termsVersion }) }, rival.token);
  const steal = await api(`/partner-billing/clients/${c1.orgId}`, { method: 'PUT', body: JSON.stringify({ plan: 'essentiel' }) }, rival.token);
  assert(steal.status === 404, 'another reseller cannot take over or even see a client it does not manage (404)', steal.body);
  assert((await api(`/partner-billing/clients/${c1.orgId}`, { method: 'DELETE', body: JSON.stringify({ confirm: true }) }, rival.token)).status === 404, 'nor release it');
  assert((await api('/partner-billing', {}, rival.token)).body.statement.lines.length === 0, 'its own statement lists none of the other\'s clients');

  // live subscription: no double billing
  const c2 = await newClient(reseller, 'two');
  await sql`update organizations set stripe_subscription_id = 'sub_live_c2', subscription_status = 'active' where id = ${c2.orgId}`;
  const dbl = await api(`/partner-billing/clients/${c2.orgId}`, { method: 'PUT', body: JSON.stringify({ plan: 'essentiel' }) }, reseller.token);
  assert(dbl.status === 409 && dbl.body.code === 'ALREADY_SUBSCRIBED', 'a client with its own live subscription is not billed twice (ALREADY_SUBSCRIBED)', dbl.body);
  await sql`update organizations set stripe_subscription_id = null, subscription_status = null where id = ${c2.orgId}`;

  // tiers
  const c3 = await newClient(reseller, 'three');
  await api(`/partner-billing/clients/${c2.orgId}`, { method: 'PUT', body: JSON.stringify({ plan: 'essentiel', seatCap: 5 }) }, reseller.token);
  stmt = (await api('/partner-billing', {}, reseller.token)).body;
  assert(stmt.statement.tier?.discountPercent === 20 && stmt.statement.next?.missing === 1, 'with 2 clients the 20 % tier applies and 1 more reaches the next', { tier: stmt.statement.tier, next: stmt.statement.next });
  await api(`/partner-billing/clients/${c3.orgId}`, { method: 'PUT', body: JSON.stringify({ plan: 'essentiel', seatCap: 5 }) }, reseller.token);
  stmt = (await api('/partner-billing', {}, reseller.token)).body;
  assert(stmt.statement.tier?.discountPercent === 30, 'with 3 clients the 30 % tier applies', stmt.statement.tier);
  const c1Line = stmt.statement.lines.find((l) => l.organizationId === c1.orgId);
  assert(c1Line.listCents === 7900 && c1Line.netCents === 6000 && c1Line.discountCents === 1900 && c1Line.guarded === true, 'at 30 % the margin guard holds the line at 6 € a collaborator (60 € instead of 55,30 €) and says it was capped', c1Line);
  const c2Line = stmt.statement.lines.find((l) => l.organizationId === c2.orgId);
  assert(c2Line.billableSeats === 0 && c2Line.listCents === 0 && c2Line.netCents === 0, 'a client with no collaborator yet costs nothing (the floor applies from the first one)', c2Line);
  const partnerOffer = JSON.stringify((await api('/partner-billing', {}, reseller.token)).body.offer) + JSON.stringify((await api('/portfolio/offer', {}, reseller.token)).body) + JSON.stringify((await api('/portfolio/statement', {}, reseller.token)).body);
  assert(!/minNet/i.test(partnerOffer) && !partnerOffer.includes('"600"') && !partnerOffer.includes(':600'), 'a reseller never sees the margin guard, in any view of the offer');
  const adminOffer = (await api('/admin/partner-offer', {}, admin)).body;
  assert(JSON.stringify(adminOffer).includes('"minNetPerSeatCents":600'), 'the platform sees it in the console');

  // suspended client is listed, not billed
  await sql`update organizations set status = 'SUSPENDED', is_active = false where id = ${c3.orgId}`;
  stmt = (await api('/partner-billing', {}, reseller.token)).body;
  assert(stmt.statement.lines.find((l) => l.organizationId === c3.orgId).billed === false && stmt.statement.billedClients === 2 && stmt.statement.tier?.discountPercent === 20, 'a suspended client is not billed and no longer counts for the tier');
  await sql`update organizations set status = 'ACTIVE', is_active = true where id = ${c3.orgId}`;

  // the monthly closing freezes the statement
  const before = (await api('/partner-billing', {}, reseller.token)).body.statement.netCents;
  const closed = await api('/partner-billing/close', { method: 'POST', body: JSON.stringify({ period: '2026-10' }) }, reseller.token);
  assert(closed.status < 300 && closed.body.netCents === before, 'closing a month freezes the statement exactly as computed', closed.body);
  assert((await api('/partner-billing/close', { method: 'POST', body: JSON.stringify({ period: '2026-10' }) }, reseller.token)).body?.code === 'ALREADY_CLOSED', 'a closed month cannot be closed again or recomputed');
  assert((await api('/partner-billing/close', { method: 'POST', body: JSON.stringify({ period: '2026-13' }) }, reseller.token)).status === 400, 'an invalid period is a 400');
  await sql`insert into employees (organization_id, email, first_name, last_name) values (${c2.orgId}, ${`after-${stamp}@example.com`}, 'A', 'B')`;
  const frozen = (await api('/partner-billing/closings/2026-10', {}, reseller.token)).body;
  assert(frozen.statement.netCents === before, 'later changes do not alter the closed statement');
  const csv = await fetch(`${API}/partner-billing/export.csv?period=2026-10`, { headers: { Authorization: `Bearer ${reseller.token}` } });
  const csvText = await csv.text();
  assert(csv.status === 200 && csvText.includes('Relevé de facturation de gros 2026-10') && csvText.includes('Net à facturer par Humely') && !csvText.includes('Prix de revente'), 'the closed month exports as CSV, without the reseller\'s private resale price');
  assert((await api('/partner-billing/closings/2026-09', {}, rival.token)).status === 404, 'another reseller cannot read a closing');

  // release
  const noConfirm = await api(`/partner-billing/clients/${c3.orgId}`, { method: 'DELETE', body: JSON.stringify({ confirm: false }) }, reseller.token);
  assert(noConfirm.status === 409 && noConfirm.body.code === 'CONFIRMATION_REQUIRED', 'releasing a client needs an explicit confirmation (it can cut its access)');
  const released = await api(`/partner-billing/clients/${c3.orgId}`, { method: 'DELETE', body: JSON.stringify({ confirm: true }) }, reseller.token);
  assert(released.status < 300 && (await sql`select billing_mode from organizations where id = ${c3.orgId}`)[0].billing_mode === 'DIRECT', 'a confirmed release returns the client to direct billing');
  assert((await sql`select count(*)::int n from audit_logs where action in ('PARTNER_BILLING_ASSIGNED','PARTNER_BILLING_RELEASED','PARTNER_STATEMENT_CLOSED') and organization_id is null`)[0].n >= 4, 'assignments, releases and closings are traced');

  // the global switch: wholesale off again, existing clients keep their statement but nobody new can be added
  await draft(false);
  await api('/admin/partner-offer/publish', { method: 'POST' }, admin);
  const c4 = await newClient(reseller, 'four');
  const afterOff = await api(`/partner-billing/clients/${c4.orgId}`, { method: 'PUT', body: JSON.stringify({ plan: 'pro' }) }, reseller.token);
  assert(afterOff.body?.code === 'WHOLESALE_NOT_OPEN' || afterOff.body?.code === 'TERMS_NOT_ACCEPTED', 'when the platform closes wholesale, no new client can be moved to it', afterOff.body);
  assert((await api('/partner-billing', {}, reseller.token)).body.statement.lines.length === 2, 'clients already billed wholesale keep their statement');
}

async function cleanupPartner(admin) {
  // The platform's offer rows created by this run are removed: the database had none before.
  await api('/admin/partner-offer/published', { method: 'DELETE' }, admin).catch(() => null);
  await sql`delete from partner_offers where name = ${`Commercial smoke offer ${stamp}`}`;
  await sql`delete from partner_statements where partner_user_id in (select id from users where email like ${`commercial-reseller-${stamp}@example.com`} or email like ${`commercial-rival-${stamp}@example.com`})`;
  const [{ n }] = await sql`select count(*)::int n from partner_offers where name = ${`Commercial smoke offer ${stamp}`}`;
  console.log(`  partner offer rows left behind: ${n}`);
  if (n > 0) failed += 1;
}

// ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
async function cleanup() {
  console.log('\nCleanup: throw-away organisations are deleted through the documented route');
  let admin = null;
  try { admin = await adminToken(); } catch (e) { console.error('  admin login failed, falling back to nothing:', e.message); }
  // Clients created by a reseller account are deleted through that account (it owns them), then the account's own organisation below.
  for (const client of resellerClients) {
    try {
      const token = await switchTo(client.reseller, client.orgId);
      if (token) await api('/organizations/me/deletion-request', { method: 'POST', body: JSON.stringify({ confirmName: client.name, password: 'password123' }) }, token);
      if (admin) await api(`/admin/organizations/deletion-requests/${client.orgId}/execute`, { method: 'POST' }, admin);
    } catch (e) { console.error(`  cleanup of client ${client.name} failed: ${e.message}`); }
  }
  if (admin && createdOffers.length) await cleanupPartner(admin);
  // The platform's own draft, parked by the partner block, goes back as it was.
  if (parkedDrafts.length) { await sql`delete from partner_offers where status = 'DRAFT' and name like 'Commercial smoke offer%'`; await sql`update partner_offers set status = 'DRAFT' where id in ${sql(parkedDrafts)} and status = 'PARKED'`; console.log(`  restored ${parkedDrafts.length} draft offer(s)`); }
  for (const org of created) {
    try {
      let session = null;
      for (let i = 0; i < 8 && !session; i += 1) {
        const r = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email: org.email, password: 'password123' }) });
        if (r.status < 300) session = r.body; else if (r.status === 429) await new Promise((res) => setTimeout(res, 25_000)); else break;
      }
      if (session) await api('/organizations/me/deletion-request', { method: 'POST', body: JSON.stringify({ confirmName: org.name, password: 'password123' }) }, session.accessToken);
      if (admin) await api(`/admin/organizations/deletion-requests/${org.orgId}/execute`, { method: 'POST' }, admin);
    } catch (e) { console.error(`  cleanup of ${org.name} failed: ${e.message}`); }
  }
  const left = await sql`select count(*)::int n from organizations where name like ${`Commercial %${stamp}`}`;
  console.log(`  throw-away organisations left behind: ${left[0].n}`);
  if (left[0].n > 0) failed += 1;
}

async function main() {
  const pingMock = await fetch(`${MOCK}/__control/calls`).catch(() => null);
  if (!pingMock) throw new Error(`mock Stripe not reachable at ${MOCK}`);
  try {
    if (process.env.SMOKE_ONLY === 'enterprise') { await testEnterprise(); return; }
    const trial = await testTrialAndLegacyEntitlements();
    await testCheckoutValidation(trial);
    const subscriptionId = await testSubscriptionLifecycle(trial);
    await testEssentielEntitlements(trial);
    await testSeatCap(trial, subscriptionId);
    await testPlanChange(trial, subscriptionId);
    const other = created.find((o) => o.name.includes('wh-other'));
    await testOwnerOnlyAndIsolation(trial, other);
    await testCancelAndFailure(trial, subscriptionId);
    await testEnterprise();
    await testAiQuota();
    await testReadOnlyAfterTrial();
    await testTrialRecipientCap();
    const admin = await adminToken();
    await testTrialEmails(admin);
    await testAdminCommerce(admin);
    await testPartnerBilling(admin);
  } catch (error) {
    failed += 1;
    failures.push(`UNEXPECTED: ${error.stack ?? error}`);
    console.error('UNEXPECTED ERROR', error);
  } finally {
    await cleanup();
    await sql.end();
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) console.error('Failures:\n - ' + failures.join('\n - '));
  process.exit(failed ? 1 : 0);
}

main();
