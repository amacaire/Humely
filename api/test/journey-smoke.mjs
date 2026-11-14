#!/usr/bin/env node
// HTTP-level checks of the two-page login journey (page_templates.next_page_template_id): the admin-only link and its rules, what each page
// serves, the hand-over between them, that a campaign freezes both pages, and that the existing submission and reveal are reused as they are.
// The browser side (the e-mail carried to the second page) needs a real browser and is not covered here.
// Run against a live API on the dev database; it creates one throw-away organisation and throw-away system pages, and erases them in a `finally`.
//
// Usage: node test/journey-smoke.mjs [API_URL]     (SMOKE_ADMIN_PASSWORD if the platform admin's password is not the seed's)

const API_URL = process.argv[2] ?? process.env.API_URL ?? 'http://localhost:3001/api/v1';
const ORIGIN = API_URL.replace(/\/api\/v1\/?$/, '');
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';

let passed = 0;
let failed = 0;
const ok = (condition, message) => { if (condition) { passed += 1; console.log(`  ✓ ${message}`); } else { failed += 1; console.error(`  ✗ ${message}`); } };
async function api(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: response.status, body: await response.json().catch(() => null) };
}

const stamp = Date.now();
const owner = { email: `journey-${stamp}@example.com`, name: `Journey ${stamp}`, password: 'password123' };
const EMAIL_PAGE = '<style>body{font-family:sans-serif}</style><h1>Connexion</h1><form><label>Adresse e-mail<input type="email" placeholder="vous@entreprise.fr"/></label><button type="submit">Suivant</button></form>';
const PASSWORD_PAGE = '<h1>Mot de passe</h1><p>Compte : <b data-hx-email>votre adresse</b></p><form><label>Mot de passe<input type="password"/></label><button type="submit">Se connecter</button></form>';
let admin = null;
let ownerToken = null;
let orgId = null;
const created = [];

try {
  admin = (await api('/auth/admin/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).body;
  const A = admin.accessToken;
  const make = async (name, body, extra = {}) => {
    const r = await api('/admin/page-templates', { method: 'POST', token: A, body: { name: `ZZ journey ${name} ${stamp}`, description: 'smoke', category: 'Général', contentType: 'HTML', body, language: 'fr', ...extra } });
    if (r.body?.id) created.push(r.body.id);
    return r.body;
  };
  const first = await make('1', EMAIL_PAGE);
  const second = await make('2', PASSWORD_PAGE);
  const third = await make('3', PASSWORD_PAGE);
  const link = (id, next, token = A) => api(`/admin/page-templates/${id}/next-page`, { method: 'PATCH', token, body: { nextPageTemplateId: next } });
  const linkAnonymously = (id, next) => api(`/admin/page-templates/${id}/next-page`, { method: 'PATCH', body: { nextPageTemplateId: next } });

  console.log('\nExisting pages are untouched');
  const all = (await api('/admin/page-templates', { token: A })).body;
  ok(all.filter((t) => !t.name.startsWith('ZZ journey')).every((t) => t.nextPageTemplateId === null), 'every other system page is still a single page');

  console.log('\nThe link: admin only, with rules');
  const su = await api('/auth/signup', { method: 'POST', body: { name: 'Owner', organizationName: owner.name, email: owner.email, password: owner.password } });
  ownerToken = su.body.accessToken; orgId = su.body.user.tenantId;
  const O = ownerToken;
  ok((await link(first.id, second.id, O)).status === 403, 'an organisation cannot link pages (403)');
  ok((await linkAnonymously(first.id, second.id)).status === 401, 'nor an anonymous caller (401)');
  ok((await link(first.id, first.id)).status === 400, 'a page cannot be its own next page');
  ok((await link(first.id, 'pas-un-uuid')).status === 400, 'an invalid id is refused');
  ok((await link(first.id, '00000000-0000-4000-8000-000000000000')).status === 400, 'an unknown page is refused');
  const orgPage = (await api('/page-templates', { method: 'POST', token: O, body: { name: `Org ${stamp}`, contentType: 'HTML', body: PASSWORD_PAGE } })).body;
  ok((await link(first.id, orgPage.id)).status === 400, 'an organisation\'s page cannot be the next page');
  const linked = await link(first.id, second.id);
  ok(linked.status === 200 && linked.body.nextPageTemplateId === second.id && linked.body.warnings.length === 0, 'an e-mail page can hand over to a password page, with no warning');
  ok((await link(second.id, third.id)).status === 400, 'a second page cannot start a journey of its own (two pages at most)');
  ok((await link(third.id, first.id)).status === 400, 'a page that has a next page cannot be a next page');
  ok((await link(third.id, second.id)).status === 200 && (await link(third.id, null)).body.nextPageTemplateId === null, 'a second page can be the next page of two first pages, and a link can be removed (null)');
  const odd = await make('odd', PASSWORD_PAGE);
  ok((await link(odd.id, second.id)).body.warnings.some((w) => /première page contient un champ de mot de passe/.test(w)), 'warnings (not refusals) say when the HTML looks wrong');
  await link(odd.id, null);

  console.log('\nA campaign freezes both pages');
  const employee = (await api('/employees', { method: 'POST', token: O, body: { email: `cible-${stamp}@example.com`, firstName: 'Cible', lastName: 'Test' } })).body;
  const scenarioId = (await api('/scenarios', { token: O })).body[0].id;
  const launch = async (name) => {
    const c = (await api('/campaigns', { method: 'POST', token: O, body: { name, objective: 'REDUCE_CLICKS', scenarioId, landingPageTemplateId: first.id, employeeIds: [employee.id] } })).body;
    const l = await api(`/campaigns/${c.id}/launch`, { method: 'POST', token: O });
    return { id: c.id, token: l.body._devTrackingUrls[0].trackingUrl.split('/t/')[1] };
  };
  const journey = await launch(`Journey ${stamp}`);
  // A campaign created while the first page had NO next page: it stays a single page.
  await link(first.id, null);
  const single = await launch(`Single ${stamp}`);
  await link(first.id, second.id);
  const get = async (path, init = {}) => { const r = await fetch(`${ORIGIN}${path}`, { redirect: 'manual', ...init }); return { status: r.status, html: await r.text(), headers: r.headers }; };

  console.log('\nThe pages served');
  const p1 = await get(`/p/${journey.token}`);
  ok(p1.status === 200 && /<form[^>]*action="[^"]*\/p\/[^"/]+\/continue"/.test(p1.html), 'page 1: its form hands over to the second page');
  ok(/<script src="[^"]*landing-journey\.js\?v=[0-9a-f]{16}"[^>]*data-role="first"/.test(p1.html), 'page 1: the e-mail script is added');
  ok(/script-src https?:\/\/[^ ;]+(;|$)/.test(p1.headers.get('content-security-policy') ?? '') && !(p1.headers.get('content-security-policy') ?? '').includes('connect-src'), 'the CSP allows the API script only, and no network connection');
  ok(!/\sname=["'](email|password)/i.test(p1.html), 'no field has a name, so nothing typed can be posted');
  const cont = await get(`/p/${journey.token}/continue`, { method: 'POST' });
  ok(cont.status === 303 && (cont.headers.get('location') ?? '').endsWith(`/p/${journey.token}/next`), 'the hand-over is a 303 to the second page');
  const p2 = await get(`/p/${journey.token}/next`);
  ok(p2.status === 200 && p2.html.includes('Mot de passe') && /<form[^>]*action="[^"]*\/p\/[^"/]+\/submit"/.test(p2.html), 'page 2: the second template, with the EXISTING submit as its form action');
  ok(/data-role="second"[^>]*data-back-url="[^"]*\/p\/[^"/]+"/.test(p2.html), 'page 2: the script knows the way back to page 1');
  ok(!/\sname=["'](email|password)/i.test(p2.html), 'page 2 has no named field either');
  ok(p1.html.includes('Suivant') && !p1.html.includes('type="password"'), 'page 1 shows the e-mail page, not the password page');

  console.log('\nA single-page campaign is untouched');
  const s1 = await get(`/p/${single.token}`);
  ok(s1.status === 200 && /action="[^"]*\/submit"/.test(s1.html) && !/\/continue/.test(s1.html) && !/landing-journey/.test(s1.html) && !(s1.headers.get('content-security-policy') ?? '').includes('script-src'), 'same as before: submits straight to /submit, no script, no script-src');
  const s2 = await get(`/p/${single.token}/next`);
  ok(s2.status === 302, `it has no second page: /next redirects as an error always does (${s2.status})`);

  console.log('\nThe existing submission and reveal are reused');
  const report = async (id) => (await api(`/campaigns/${id}/report`, { token: O })).body;
  const before = await report(journey.id);
  ok(before.kpis.visitedUnique === 1 && before.kpis.submittedUnique === 0, `the first page is the visit, and nothing is submitted yet (visited ${before.kpis.visitedUnique}, submitted ${before.kpis.submittedUnique})`);
  const submit = await get(`/p/${journey.token}/submit`, { method: 'POST' });
  ok(submit.status === 303 && (submit.headers.get('location') ?? '').endsWith(`/s/${journey.token}`), 'submitting the second page goes to the existing reveal page');
  const after = await report(journey.id);
  ok(after.kpis.submittedUnique === 1, 'and is counted as a submission, as before');

  console.log('\nThe journey is frozen with the campaign');
  const edited = await api(`/admin/page-templates/${second.id}`, { method: 'PATCH', token: A, body: { name: second.name, description: 'smoke', category: 'Général', contentType: 'HTML', body: PASSWORD_PAGE.replace('Mot de passe</h1>', 'Mot de passe MODIFIÉ</h1>') } });
  ok(edited.status === 200, 'the admin edits the second page afterwards');
  ok(!(await get(`/p/${journey.token}/next`)).html.includes('MODIFIÉ'), 'the existing campaign still serves the second page as it was');
  await link(first.id, null);
  ok((await get(`/p/${journey.token}/next`)).status === 200 && /\/continue/.test((await get(`/p/${journey.token}`)).html), 'and unlinking afterwards does not break it either');

  console.log('\nDeleting the second page');
  await link(third.id, second.id);
  const del = await api(`/admin/page-templates/${second.id}`, { method: 'DELETE', token: A });
  ok(del.status === 200, `a second page can be deleted (${del.status})`);
  ok(((await api('/admin/page-templates', { token: A })).body.find((t) => t.id === third.id)).nextPageTemplateId === null, 'its first page simply becomes a single page again');
} catch (error) {
  failed += 1;
  console.error('  ✗ crashed:', error);
} finally {
  if (ownerToken) await api('/organizations/me/deletion-request', { method: 'POST', token: ownerToken, body: { confirmName: owner.name, password: owner.password } });
  if (admin?.accessToken && orgId) ok((await api(`/admin/organizations/deletion-requests/${orgId}/execute`, { method: 'POST', token: admin.accessToken })).status < 300, `cleanup: ${owner.name} erased`);
  else if (orgId) console.error(`!! platform admin login failed — organisation NOT erased: ${owner.name} (${orgId})`);
  if (admin?.accessToken) {
    for (const id of created) await api(`/admin/page-templates/${id}`, { method: 'DELETE', token: admin.accessToken });
    const left = ((await api('/admin/page-templates', { token: admin.accessToken })).body ?? []).filter((x) => x.name.startsWith('ZZ journey') && x.name.endsWith(String(stamp)));
    ok(left.length === 0, 'cleanup: the throw-away system pages are gone');
  }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
