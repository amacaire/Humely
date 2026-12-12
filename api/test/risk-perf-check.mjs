#!/usr/bin/env node
// Measures (does not assert) the Risque humain module on an organisation of N people (default 2000), on the dev database: the duration of a full
// calculation, then each read endpoint cold (right after a calculation, caches empty) and warm. Synthetic behaviour is written straight into the dev
// database on top of ONE real campaign created through the API (fake SMTP): N recipients, every one « sent », a quarter clicking, a fifth reporting, in
// 20 groups. Throw-away organisation erased in a `finally`. Usage: node test/risk-perf-check.mjs [N]

import { execFileSync } from 'node:child_process';

const API_URL = process.env.API_URL ?? 'http://localhost:3001/api/v1';
const N = Number(process.argv[2] ?? 2000);
const sql = (statement) => execFileSync('docker', ['exec', '-i', 'phishaware-postgres', 'sh', '-c', 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'], { input: statement }).toString().trim();
async function api(path, { method = 'GET', body, token } = {}, attempt = 0) {
  // Node's fetch keeps sockets alive: one closed by the server during a long SQL step is retried once.
  if (attempt === 0) { try { return await api(path, { method, body, token }, 1); } catch { return api(path, { method, body, token }, 2); } }
  const response = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const buffer = Buffer.from(await response.arrayBuffer());
  let json = null; try { json = JSON.parse(buffer.toString()); } catch { /* binary */ }
  return { status: response.status, body: json, bytes: buffer.length };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const uuid = (v) => { if (!/^[0-9a-f-]{36}$/.test(v ?? '')) throw new Error(`unexpected id ${v}`); return v; };
const stamp = Date.now();
const org = { name: `Risk perf ${stamp}`, email: `risk-perf-${stamp}@example.com`, id: null };

try {
  const s = await api('/auth/signup', { method: 'POST', body: { name: 'Owner', organizationName: org.name, email: org.email, password: 'password123' } });
  org.id = uuid(s.body.user.tenantId); const T = s.body.accessToken;
  const seed = (await api('/employees', { method: 'POST', token: T, body: { email: `perf-seed-${stamp}@example.com`, firstName: 'Seed', lastName: 'Perf' } })).body;
  const scenarios = (await api('/scenarios', { token: T })).body;
  const campaign = (await api('/campaigns', { method: 'POST', token: T, body: { name: `Perf ${stamp}`, objective: 'REDUCE_CLICKS', scenarioId: scenarios[0]?.id, employeeIds: [seed.id] } })).body;
  await api(`/campaigns/${campaign.id}/launch`, { method: 'POST', token: T });
  for (let i = 0; i < 60 && (await api(`/campaigns/${campaign.id}`, { token: T })).body.status !== 'COMPLETED'; i += 1) await sleep(1500);
  const O = org.id; const C = uuid(campaign.id);
  sql(`insert into employees (organization_id, email, first_name, last_name) select '${O}', 'perf' || g || '-${stamp}@example.com', 'Perf' || g, 'Person' from generate_series(1, ${N}) g;
       insert into campaign_recipients (campaign_id, employee_id, status, tracking_token_hash) select '${C}', e.id, 'SENT', md5(e.id::text || '${stamp}') from employees e where e.organization_id = '${O}' and e.email like 'perf%-${stamp}@example.com' and e.email not like 'perf-seed%';
       insert into campaign_events (organization_id, campaign_id, campaign_recipient_id, employee_id, event_type, occurred_at)
         select '${O}', '${C}', r.id, r.employee_id, 'SENT', now() - interval '20 days' from campaign_recipients r where r.campaign_id = '${C}';
       insert into campaign_events (organization_id, campaign_id, campaign_recipient_id, employee_id, event_type, occurred_at)
         select '${O}', '${C}', r.id, r.employee_id, 'CLICKED', now() - interval '19 days' from campaign_recipients r where r.campaign_id = '${C}' and (abs(hashtext(r.id::text)) % 4) = 0;
       insert into campaign_events (organization_id, campaign_id, campaign_recipient_id, employee_id, event_type, occurred_at)
         select '${O}', '${C}', r.id, r.employee_id, 'REPORTED', now() - interval '19 days' from campaign_recipients r where r.campaign_id = '${C}' and (abs(hashtext(r.id::text)) % 5) = 1;
       insert into groups (organization_id, name) select '${O}', 'Perf groupe ' || g from generate_series(1, 20) g;
       insert into employee_groups (employee_id, group_id)
         select e.id, (select id from groups gr where gr.organization_id = '${O}' and gr.name = 'Perf groupe ' || (1 + abs(hashtext(e.id::text)) % 20)) from employees e where e.organization_id = '${O}' and e.email like 'perf%-${stamp}@example.com';`);
  console.log(`organisation of ${sql(`select count(*) from employees where organization_id = '${O}'`)} people, ${sql(`select count(*) from campaign_events where organization_id = '${O}'`)} events, 20 groups`);

  const runsBefore = Number(sql(`select count(*) from risk_calculation_runs where organization_id = '${O}' and trigger = 'MANUAL'`));
  const started = Date.now();
  await api('/risk/recalculate', { method: 'POST', token: T });
  let run = '';
  for (let i = 0; i < 400; i += 1) {
    run = sql(`select status || '|' || coalesce(duration_ms, -1) from risk_calculation_runs where organization_id = '${O}' and trigger = 'MANUAL' order by started_at desc limit 1 offset 0`);
    if (Number(sql(`select count(*) from risk_calculation_runs where organization_id = '${O}' and trigger = 'MANUAL' and status <> 'RUNNING'`)) > runsBefore) break;
    await sleep(1000);
  }
  console.log(`full calculation: ${run} (status|duration ms), ${Date.now() - started} ms from the request`);

  const someone = sql(`select employee_id from risk_snapshots where organization_id = '${O}' and score is not null limit 1`);
  const group = sql(`select id from groups where organization_id = '${O}' limit 1`);
  const rule = ((await api('/risk/action-center', { token: T })).body?.items ?? []).find((i) => i.reviewHref)?.code ?? 'REPEATED_PHISHING_FAILURE';
  await api('/risk/recalculate', { method: 'POST', token: T }); // empties every cache
  await sleep(1000);
  for (let i = 0; i < 400 && sql(`select count(*) from risk_calculation_runs where organization_id = '${O}' and status = 'RUNNING'`) !== '0'; i += 1) await sleep(1000);
  const endpoints = ['/risk/overview?period=90d', '/risk/overview?period=1y', `/risk/overview?period=90d&groupId=${group}`, '/risk/action-center', '/risk/employees', `/risk/employees?rule=${rule}`, '/risk/employees?support=PRIORITY&sort=score', '/risk/employees?behavior=learn', `/risk/employees/${someone}`, '/risk/groups', '/risk/groups/history?period=1y', '/risk/export.csv?period=90d', '/risk/export.pdf?period=90d'];
  console.log('\nendpoint                                   cold ms   warm ms   status   bytes');
  for (const path of endpoints) {
    const t0 = Date.now(); const first = await api(path, { token: T }); const cold = Date.now() - t0;
    const t1 = Date.now(); await api(path, { token: T }); const warm = Date.now() - t1;
    console.log(`${path.replace(/[0-9a-f-]{36}/g, ':id').padEnd(42)} ${String(cold).padStart(7)}   ${String(warm).padStart(7)}   ${String(first.status).padStart(6)}   ${first.bytes}`);
  }
} catch (error) {
  console.error('crashed:', error);
} finally {
  const admin = await api('/auth/admin/login', { method: 'POST', body: { email: 'clara@humely.io', password: 'password' } });
  const login = await api('/auth/login', { method: 'POST', body: { email: org.email, password: 'password123' } });
  if (login.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: login.body.accessToken, body: { confirmName: org.name, password: 'password123' } });
  const erased = org.id && admin.body?.accessToken ? await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.body.accessToken }) : null;
  console.log(erased && erased.status < 300 ? `\ncleanup: ${org.name} erased` : `\n!! organisation NOT erased: ${org.name} (${org.id})`);
}
