#!/usr/bin/env node
// Response times of every read the Configuration pages make (audit 2026-12-11), on a throw-away organisation with 300 employees and a few
// members: each route called 5 times, median and max printed, flagged above 800 ms. Erased in `finally`. Usage: node test/settings-perf-check.mjs
const API = process.argv[2] ?? 'http://localhost:3001/api/v1';
const api = async (p, { method = 'GET', body, token } = {}) => { const r = await fetch(`${API}${p}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { status: r.status, body: j, text: t }; };
const stamp = Date.now();
const org = { name: `Settings perf ${stamp}`, email: `settings-perf-${stamp}@example.com`, id: null };
let slow = 0, broken = 0;
try {
  const s = await api('/auth/signup', { method: 'POST', body: { name: 'Owner Perf', organizationName: org.name, email: org.email, password: 'password123' } });
  org.id = s.body.user.tenantId; const T = s.body.accessToken;
  const csv = ['email,first_name,last_name,department', ...Array.from({ length: 300 }, (_, i) => `sp${i}-${stamp}@example.com,P${i},Perf,Dept ${i % 7}`)].join('\n');
  const imported = await api('/employees/import', { method: 'POST', token: T, body: { csv } });
  if (imported.status >= 300) throw new Error(`import: ${imported.status} ${imported.text.slice(0, 200)}`);
  await api('/users/invitations', { method: 'POST', token: T, body: { emails: Array.from({ length: 8 }, (_, i) => `sp-member${i}-${stamp}@example.com`), role: 'ANALYST', permissionRevokes: [] } });
  const routes = ['/organizations/me', '/users', '/users/invitations', '/users/permission-catalog', '/custom-roles', '/audit-log?page=1&limit=25', '/settings/smtp', '/settings/privacy', '/settings/training', '/settings/training/emails', '/settings/training/reminder-reach', '/settings/learning', '/settings/gamification', '/settings/password-health', '/settings/ai-assistant', '/settings/reports', '/report-button/installation', '/integrations/google-workspace', '/integrations/microsoft', '/billing/me', '/billing/entitlements', '/onboarding/email-domain', '/organizations/me/deletion-request', '/me', '/me/preferences', '/me/notifications', '/organizations/me/export'];
  console.log(`${'route'.padEnd(44)} status  median    max`);
  for (const route of routes) {
    const times = []; let status = 0;
    for (let i = 0; i < 5; i += 1) { const t0 = performance.now(); status = (await api(route, { token: T })).status; times.push(performance.now() - t0); }
    times.sort((a, b) => a - b);
    const flag = status >= 500 ? '  ✗ 5xx' : times[2] > 800 ? '  ✗ slow' : '';
    if (status >= 500) broken += 1; else if (times[2] > 800) slow += 1;
    console.log(`${route.padEnd(44)} ${String(status).padEnd(6)} ${times[2].toFixed(0).padStart(6)} ms ${times[4].toFixed(0).padStart(6)} ms${flag}`);
  }
} finally {
  const admin = await api('/auth/admin/login', { method: 'POST', body: { email: 'clara@humely.io', password: 'password' } });
  const sess = await api('/auth/login', { method: 'POST', body: { email: org.email, password: 'password123' } });
  if (sess.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: sess.body.accessToken, body: { confirmName: org.name, password: 'password123' } });
  const er = org.id && admin.body?.accessToken ? await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.body.accessToken }) : null;
  console.log(`\ncleanup: ${er && er.status < 300 ? 'erased' : `NOT erased (${org.id})`}`);
}
console.log(`${slow} slow, ${broken} broken`);
process.exit(slow || broken ? 1 : 0);
