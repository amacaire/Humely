// A local stand-in for the parts of the Stripe API Humely's billing uses, so the subscription flows can be tested end to end WITHOUT any Stripe
// account, any real card or any real payment. Same idea as mock-graph-server.mjs: the API is started with
//   STRIPE_SECRET_KEY=sk_test_mock STRIPE_WEBHOOK_SECRET=whsec_mock STRIPE_API_TEST_BASE_URL=http://127.0.0.1:4620
// (the base-URL override is honoured on loopback only, never in production: billing/stripe-client.service.ts).
// It keeps customers, checkout sessions, subscriptions and products in memory, answers the SDK's form-encoded calls, and exposes /__control/* so a test
// can complete a "payment", change a subscription's state, or read back what the API sent. It tests OUR code paths; it is not Stripe's behaviour.
import http from 'node:http';

const PORT = Number(process.env.MOCK_STRIPE_PORT ?? 4620);
const state = { customers: new Map(), sessions: new Map(), subscriptions: new Map(), products: new Map(), schedules: new Map(), calls: [], seq: 1 };
const id = (prefix) => `${prefix}_mock_${state.seq++}`;

/** Stripe form encoding: a[b][0][c]=v → nested object / array. */
function parseForm(body) {
  const out = {};
  for (const [rawKey, value] of new URLSearchParams(body)) {
    const path = rawKey.replace(/\]/g, '').split('[');
    let node = out;
    path.forEach((part, i) => {
      const last = i === path.length - 1;
      const nextIsIndex = !last && /^\d+$/.test(path[i + 1]);
      if (last) node[part] = value;
      else { node[part] ??= nextIsIndex ? [] : {}; node = node[part]; }
    });
  }
  return out;
}

const periodEnd = (interval) => Math.floor(Date.now() / 1000) + (interval === 'year' ? 365 : 30) * 86400;
const send = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json', 'request-id': 'req_mock' }); res.end(JSON.stringify(body)); };
const notFound = (res, what) => send(res, 404, { error: { type: 'invalid_request_error', code: 'resource_missing', message: `No such ${what}` } });

function subscriptionObject(sub) {
  return { object: 'subscription', ...sub };
}

function applyItems(sub, items) {
  const first = items?.[0];
  if (!first) return;
  const priceData = first.price_data ?? {};
  const item = sub.items.data[0];
  item.price = {
    id: item.price?.id ?? id('price'), object: 'price', currency: priceData.currency ?? 'eur', unit_amount: Number(priceData.unit_amount ?? item.price?.unit_amount),
    recurring: { interval: priceData.recurring?.interval ?? item.price?.recurring?.interval ?? 'month' }, product: priceData.product ?? item.price?.product ?? null,
  };
  item.current_period_end = periodEnd(item.price.recurring.interval);
}

const server = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => { raw += c; });
  req.on('end', () => {
    const url = new URL(req.url, 'http://x');
    const path = url.pathname;
    const body = raw ? (req.headers['content-type']?.includes('json') ? JSON.parse(raw) : parseForm(raw)) : {};
    if (!path.startsWith('/__control')) state.calls.push({ method: req.method, path, body });
    const m = (re) => path.match(re);

    // ── control endpoints (tests only) ─────────────────────────────────────────────────────────────────────────────────────────────────
    if (path === '/__control/calls') return send(res, 200, state.calls);
    if (path === '/__control/reset') { state.calls.length = 0; return send(res, 200, { ok: true }); }
    if (path === '/__control/complete-checkout') {
      const session = state.sessions.get(body.sessionId);
      if (!session) return notFound(res, 'session');
      const line = session.params.line_items[0].price_data;
      const sub = {
        id: id('sub'), customer: session.params.customer, status: body.status ?? 'active', cancel_at_period_end: false,
        metadata: session.params.subscription_data?.metadata ?? {},
        items: { data: [{ id: id('si'), object: 'subscription_item', price: { object: 'price', id: id('price'), currency: line.currency, unit_amount: Number(line.unit_amount), recurring: { interval: line.recurring.interval }, product: null }, current_period_end: periodEnd(line.recurring.interval) }] },
      };
      state.subscriptions.set(sub.id, sub);
      session.subscription = sub.id;
      return send(res, 200, { sessionId: session.id, subscriptionId: sub.id });
    }
    // The renewal: what Stripe does at the boundary of a schedule's phase. The new phase's price and metadata become the subscription's, the schedule is released.
    if (path === '/__control/apply-schedule') {
      const sub = state.subscriptions.get(body.subscriptionId);
      const schedule = sub?.schedule ? state.schedules.get(typeof sub.schedule === 'string' ? sub.schedule : sub.schedule.id) : null;
      if (!sub || !schedule) return notFound(res, 'schedule');
      const next = schedule.phases[1];
      if (!next) return send(res, 400, { error: { message: 'no second phase' } });
      applyItems(sub, next.items);
      sub.metadata = { ...sub.metadata, ...next.metadata };
      sub.schedule = null; schedule.status = 'released'; state.schedules.delete(schedule.id);
      return send(res, 200, subscriptionObject(sub));
    }
    if (path === '/__control/set-subscription') {
      const sub = state.subscriptions.get(body.id);
      if (!sub) return notFound(res, 'subscription');
      if (body.status) sub.status = body.status;
      if (body.cancel_at_period_end !== undefined) sub.cancel_at_period_end = body.cancel_at_period_end === true || body.cancel_at_period_end === 'true';
      if (body.metadata) sub.metadata = { ...sub.metadata, ...body.metadata };
      if (body.unit_amount) sub.items.data[0].price.unit_amount = Number(body.unit_amount);
      return send(res, 200, subscriptionObject(sub));
    }

    // ── the Stripe API surface ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    if (req.method === 'POST' && path === '/v1/customers') { const c = { object: 'customer', id: id('cus'), ...body }; state.customers.set(c.id, c); return send(res, 200, c); }
    if (req.method === 'POST' && path === '/v1/products') { const p = { object: 'product', id: id('prod'), ...body }; state.products.set(p.id, p); return send(res, 200, p); }
    if (req.method === 'POST' && path === '/v1/checkout/sessions') {
      const s = { object: 'checkout.session', id: id('cs'), params: body };
      state.sessions.set(s.id, s);
      return send(res, 200, { object: 'checkout.session', id: s.id, url: `http://127.0.0.1:${PORT}/pay/${s.id}`, mode: body.mode, client_reference_id: body.client_reference_id });
    }
    let match;
    if ((match = m(/^\/v1\/subscriptions\/([^/]+)$/))) {
      const sub = state.subscriptions.get(match[1]);
      if (!sub) return notFound(res, 'subscription');
      if (req.method === 'GET') return send(res, 200, subscriptionObject(sub));
      if (req.method === 'POST') {
        // Like Stripe: the items of a subscription driven by a schedule are edited through the schedule only.
        if (sub.schedule && body.items) return send(res, 400, { error: { type: 'invalid_request_error', message: 'You cannot update the items of a subscription managed by a schedule.' } });
        if (body.items) applyItems(sub, body.items);
        if (body.metadata) sub.metadata = { ...sub.metadata, ...body.metadata };
        if (body.cancel_at_period_end !== undefined) sub.cancel_at_period_end = body.cancel_at_period_end === 'true' || body.cancel_at_period_end === true;
        return send(res, 200, subscriptionObject(sub));
      }
      if (req.method === 'DELETE') { sub.status = 'canceled'; return send(res, 200, subscriptionObject(sub)); }
    }
    if (req.method === 'POST' && path === '/v1/subscription_schedules') {
      const sub = state.subscriptions.get(body.from_subscription);
      if (!sub) return notFound(res, 'subscription');
      if (sub.schedule) return send(res, 400, { error: { type: 'invalid_request_error', message: 'The subscription is already attached to a schedule.' } });
      const item = sub.items.data[0];
      const start = Math.floor(Date.now() / 1000) - 86400;
      const schedule = { object: 'subscription_schedule', id: id('sub_sched'), subscription: sub.id, status: 'active', end_behavior: 'release',
        current_phase: { start_date: start, end_date: item.current_period_end },
        phases: [{ start_date: start, end_date: item.current_period_end, items: [{ price: item.price.id, quantity: 1 }], metadata: { ...sub.metadata } }] };
      state.schedules.set(schedule.id, schedule); sub.schedule = schedule.id;
      return send(res, 200, schedule);
    }
    if ((match = m(/^\/v1\/subscription_schedules\/([^/]+)(\/release)?$/))) {
      const schedule = state.schedules.get(match[1]);
      if (!schedule) return notFound(res, 'subscription_schedule');
      if (match[2] && req.method === 'POST') {
        const sub = state.subscriptions.get(schedule.subscription); if (sub) sub.schedule = null;
        schedule.status = 'released'; state.schedules.delete(schedule.id);
        return send(res, 200, schedule);
      }
      if (req.method === 'GET') return send(res, 200, schedule);
      if (req.method === 'POST') {
        // Stripe rejects a phase list that does not start with the running phase unchanged: the mock checks the same thing.
        const phases = Object.values(body.phases ?? {}).map((p) => ({ ...p, items: Object.values(p.items ?? {}), start_date: p.start_date ? Number(p.start_date) : undefined, end_date: p.end_date ? Number(p.end_date) : undefined }));
        if (phases.length < 1 || phases[0].end_date !== schedule.phases[0].end_date) return send(res, 400, { error: { type: 'invalid_request_error', message: 'The first phase must keep its dates.' } });
        schedule.phases = phases.map((p, i) => ({ ...p, start_date: p.start_date ?? schedule.phases[0].end_date, items: p.items.map((it) => ({ ...it, price: it.price ?? { object: 'price', id: id('price'), unit_amount: Number(it.price_data?.unit_amount), currency: it.price_data?.currency, recurring: { interval: it.price_data?.recurring?.interval }, product: it.price_data?.product }, price_data: it.price_data })) }));
        schedule.proration_behavior = body.proration_behavior; schedule.end_behavior = body.end_behavior ?? schedule.end_behavior;
        return send(res, 200, schedule);
      }
    }
    if (req.method === 'POST' && path === '/v1/invoices/create_preview') {
      const items = body.subscription_details?.items;
      const amount = Number(items?.[0]?.price_data?.unit_amount ?? 0);
      return send(res, 200, { object: 'invoice', amount_due: amount, currency: 'eur', lines: { data: [] } });
    }
    if (req.method === 'POST' && path === '/v1/billing_portal/sessions') return send(res, 200, { object: 'billing_portal.session', url: `http://127.0.0.1:${PORT}/portal` });
    return send(res, 404, { error: { type: 'invalid_request_error', message: `Mock Stripe: unhandled ${req.method} ${path}` } });
  });
});

server.listen(PORT, '127.0.0.1', () => console.log(`mock Stripe on http://127.0.0.1:${PORT}`));
