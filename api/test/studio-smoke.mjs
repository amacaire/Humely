#!/usr/bin/env node
// HTTP-level checks of the Creator Studio's server side (autosave conflicts, version history, asset library, favourites, brand
// kits, isolation between organisations). Run against a live API on the dev database; it creates two throw-away organisations
// and erases them in a `finally` (procedure of .claude/rules/api.md).
//
// Usage: node test/studio-smoke.mjs [API_URL]     (SMOKE_ADMIN_PASSWORD if the platform admin's password is not the seed's)

const API_URL = process.argv[2] ?? process.env.API_URL ?? 'http://localhost:3001/api/v1';
const ORIGIN = API_URL.replace(/\/api\/v1\/?$/, '');
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';

let passed = 0;
let failed = 0;
const ok = (condition, message) => { if (condition) { passed += 1; console.log(`  ✓ ${message}`); } else { failed += 1; console.error(`  ✗ ${message}`); } };

async function api(path, { method = 'GET', body, token, form } = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: { ...(form ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}

const stamp = Date.now();
const orgs = [];
async function signup(label) {
  const name = `Studio ${label} ${stamp}`;
  const email = `studio-${label}-${stamp}@example.com`;
  const r = await api('/auth/signup', { method: 'POST', body: { name: `Owner ${label}`, organizationName: name, email, password: 'password123' } });
  if (r.status >= 300) throw new Error(`signup ${label}: ${r.status} ${JSON.stringify(r.body)}`);
  orgs.push({ name, email, id: r.body.user.tenantId });
  return r.body;
}

// A real 1x1 PNG, and files that must be refused.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const upload = (token, bytes, filename, type, extra = {}) => {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type }), filename);
  for (const [k, v] of Object.entries(extra)) form.append(k, v);
  return api('/studio/assets', { method: 'POST', token, form });
};

const text = (id, value, extra = {}) => ({ id, type: 'TEXT', container: { backgroundColor: null, paddingTop: 8, paddingBottom: 8, paddingX: 0 }, props: { text: value, align: 'left', color: '#374151', fontSize: 15, bold: false, italic: false, underline: false, ...extra } });
const docOf = (blocks, tokens = {}) => ({ version: 1, blocks, designTokens: { primaryColor: '#2563eb', backgroundColor: '#f3f4f6', backgroundImage: null, cardBackgroundColor: null, verticalAlign: 'top', fontFamily: 'Helvetica, Arial, sans-serif', contentWidth: 600, ...tokens } });
const pageBody = (name, blocks, extra = {}) => ({ name, description: '', category: 'Général', contentType: 'HTML', editorMode: 'VISUAL', blocks, ...extra });

try {
  const A = await signup('a');
  const B = await signup('b');
  const TA = A.accessToken;
  const TB = B.accessToken;

  console.log('\nAutosave: optimistic concurrency');
  const created = await api('/page-templates', { method: 'POST', token: TA, body: pageBody('Page A', docOf([text('t1', 'Premier')])) });
  ok(created.status === 201, `a visual page is created (got ${created.status})`);
  const id = created.body.id;
  const stamp0 = created.body.updatedAt;
  const first = await api(`/page-templates/${id}`, { method: 'PATCH', token: TA, body: pageBody('Page A', docOf([text('t1', 'Deuxième')]), { baseUpdatedAt: stamp0 }) });
  ok(first.status === 200 && first.body.blocks.blocks[0].props.text === 'Deuxième', 'a save based on the current stamp is accepted');
  const stale = await api(`/page-templates/${id}`, { method: 'PATCH', token: TA, body: pageBody('Page A', docOf([text('t1', 'Écrasement')]), { baseUpdatedAt: stamp0 }) });
  ok(stale.status === 409 && stale.body?.code === 'TEMPLATE_CONFLICT' && stale.body?.details?.currentUpdatedAt, `a save based on a STALE stamp is refused with the current one (got ${stale.status} ${stale.body?.code})`);
  const after = await api(`/page-templates/${id}`, { token: TA });
  ok(after.body.blocks.blocks[0].props.text === 'Deuxième', 'and the stale save changed nothing');
  const fresh = await api(`/page-templates/${id}`, { method: 'PATCH', token: TA, body: pageBody('Page A', docOf([text('t1', 'Troisième')]), { baseUpdatedAt: first.body.updatedAt }) });
  ok(fresh.status === 200, 'a save based on the stamp the previous save returned is accepted');
  // Two saves racing from the same stamp: exactly one may win.
  const base = fresh.body.updatedAt;
  const race = await Promise.all([1, 2, 3].map((n) => api(`/page-templates/${id}`, { method: 'PATCH', token: TA, body: pageBody('Page A', docOf([text('t1', `Course ${n}`)]), { baseUpdatedAt: base }) })));
  const wins = race.filter((r) => r.status === 200).length;
  ok(wins === 1 && race.filter((r) => r.status === 409).length === 2, `three simultaneous saves from one stamp: one wins, two get a conflict (wins=${wins})`);
  ok((await api(`/page-templates/${id}`, { method: 'PATCH', token: TA, body: pageBody('Page A', docOf([text('t1', 'Sans base')])) })).status === 200, 'a save without a base stamp still works (older clients)');

  console.log('\nVersion history');
  const versions = await api(`/studio/templates/page/${id}/versions`, { token: TA });
  ok(versions.status === 200 && versions.body.length >= 1, `the first saves left a history (${versions.body?.length})`);
  ok(versions.body.some((v) => v.label === 'Version d’origine'), 'the state the first save replaced is kept as "Version d’origine"');
  ok(versions.body.length <= 3, `autosave did NOT create a version per save (${versions.body.length} versions after ${7} saves)`);
  const original = versions.body.find((v) => v.label === 'Version d’origine');
  const checkpoint = await api(`/studio/templates/page/${id}/versions`, { method: 'POST', token: TA, body: { label: 'Avant restauration' } });
  ok(checkpoint.status === 201 && checkpoint.body.source === 'MANUAL', 'a named checkpoint is created');
  const content = await api(`/studio/templates/page/${id}/versions/${original.id}`, { token: TA });
  ok(content.body.blocks.blocks[0].props.text === 'Premier', 'the original version holds the original content');
  const restored = await api(`/studio/templates/page/${id}/versions/${original.id}/restore`, { method: 'POST', token: TA });
  ok(restored.status === 201 && restored.body.blocks.blocks[0].props.text === 'Premier', `restoring puts the original content back (got ${restored.status})`);
  ok(restored.body.body.includes('Premier'), 'and the stored page body is re-rendered from it');
  const afterRestore = await api(`/studio/templates/page/${id}/versions`, { token: TA });
  ok(afterRestore.body.some((v) => v.source === 'RESTORE'), 'the state the restoration replaced is itself kept (a restoration can be undone)');
  ok((await api(`/studio/templates/page/${id}/versions`, { token: TB })).status === 404, 'another organisation cannot read this history');
  ok((await api(`/studio/templates/page/${id}/versions/${original.id}/restore`, { method: 'POST', token: TB })).status === 404, 'nor restore a version of it');

  console.log('\nQuick rename and favourites');
  const renamed = await api(`/studio/templates/page/${id}/meta`, { method: 'PATCH', token: TA, body: { name: 'Page A renommée' } });
  ok(renamed.status === 200 && renamed.body.name === 'Page A renommée', 'quick rename works without resending the document');
  ok((await api(`/page-templates/${id}`, { token: TA })).body.blocks.blocks[0].props.text === 'Premier', 'and leaves the content untouched');
  ok((await api(`/studio/templates/page/${id}/meta`, { method: 'PATCH', token: TB, body: { name: 'Vol' } })).status === 404, 'another organisation cannot rename it');
  ok((await api(`/studio/favorites/page/${id}`, { method: 'PUT', token: TA })).status === 200, 'a template can be bookmarked');
  ok((await api('/studio/favorites', { token: TA })).body.page.includes(id), 'the bookmark is listed');
  ok((await api('/studio/favorites', { token: TB })).body.page.length === 0, 'bookmarks are personal: the other organisation sees none');
  ok((await api(`/studio/favorites/page/${id}`, { method: 'PUT', token: TB })).status === 404, 'a foreign template cannot be bookmarked');
  ok((await api(`/studio/favorites/page/${id}`, { method: 'DELETE', token: TA })).status === 200 && !(await api('/studio/favorites', { token: TA })).body.page.includes(id), 'a bookmark can be removed');

  console.log('\nAsset library');
  const asset = await upload(TA, PNG, 'logo.png', 'image/png', { name: 'Logo test', category: 'Logos' });
  ok(asset.status === 201 && asset.body.mime === 'image/png' && asset.body.width === 1 && asset.body.category === 'Logos', `a PNG is stored (got ${asset.status})`);
  const assetId = asset.body.id;
  const publicGet = await fetch(`${ORIGIN}/studio-assets/${assetId}`);
  ok(publicGet.status === 200 && publicGet.headers.get('content-type') === 'image/png' && publicGet.headers.get('x-content-type-options') === 'nosniff', 'the image is served publicly (recipients are not signed in) with nosniff');
  ok((publicGet.headers.get('content-security-policy') ?? '').includes("default-src 'none'"), 'with a locked-down content security policy');
  ok((await fetch(`${ORIGIN}/studio-assets/00000000-0000-4000-8000-000000000000`)).status === 404 && (await fetch(`${ORIGIN}/studio-assets/not-an-id`)).status === 404, 'an unknown or malformed id is a plain 404');
  const svg = await upload(TA, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'x.svg', 'image/svg+xml');
  ok(svg.status === 400, `an SVG is refused (got ${svg.status})`);
  const lying = await upload(TA, Buffer.from('<html><script>alert(1)</script></html>'), 'photo.png', 'image/png');
  ok(lying.status === 400, `a file that only CLAIMS to be a PNG is refused (got ${lying.status})`);
  const gif = await upload(TA, Buffer.from('R0lGODlhAQABAAAAACw=', 'base64'), 'a.gif', 'image/gif');
  ok(gif.status === 400, `a GIF is refused (got ${gif.status})`);
  const huge = await upload(TA, Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024)]), 'big.png', 'image/png');
  ok(huge.status >= 400 && huge.status < 500, `a file over 2 MB is refused (got ${huge.status})`);
  const tail = await upload(TA, Buffer.concat([PNG, Buffer.from('<script>alert(1)</script>')]), 'tail.png', 'image/png');
  if (tail.status === 201) {
    const bytes = Buffer.from(await (await fetch(`${ORIGIN}/studio-assets/${tail.body.id}`)).arrayBuffer());
    ok(!bytes.includes(Buffer.from('<script>')), 'bytes appended after a valid image never reach the served file (it is re-encoded)');
  } else ok(true, 'a PNG with trailing bytes is refused outright');
  ok((await api('/studio/assets', { token: TA })).body.some((a) => a.id === assetId), 'the library lists it');
  ok((await api('/studio/assets?search=logo%20test', { token: TA })).body.some((a) => a.id === assetId), 'search finds it by name');
  ok((await api('/studio/assets?category=Illustrations', { token: TA })).body.every((a) => a.id !== assetId), 'the category filter excludes it elsewhere');
  ok(!(await api('/studio/assets', { token: TB })).body.some((a) => a.id === assetId), 'another organisation does not see it');
  ok((await api(`/studio/assets/${assetId}`, { method: 'PATCH', token: TA, body: { name: 'Logo renommé', category: 'Icônes' } })).status === 200, 'it can be renamed and re-categorised');
  ok((await api(`/studio/assets/${assetId}`, { method: 'PATCH', token: TB, body: { name: 'Vol' } })).status === 404, 'another organisation cannot rename it');
  ok((await api(`/studio/assets/${assetId}`, { method: 'DELETE', token: TB })).status === 404, 'nor delete it');

  console.log('\nAssets in templates');
  const image = { id: 'i1', type: 'IMAGE', container: { backgroundColor: null, paddingTop: 8, paddingBottom: 8, paddingX: 0 }, props: { src: `asset:${assetId}`, alt: 'Logo', width: 120, align: 'center', href: null, borderRadius: 0 } };
  const withAsset = await api('/page-templates', { method: 'POST', token: TA, body: pageBody('Page avec logo', docOf([image], { backgroundAssetId: assetId })) });
  ok(withAsset.status === 201 && withAsset.body.body.includes(`/studio-assets/${assetId}`), `a page can use the asset; its stored body points at the public URL (got ${withAsset.status})`);
  ok(withAsset.body.body.includes(`background-image:url(/studio-assets/${assetId})`), 'including as page background (the sanitizer keeps this API\'s own asset URL)');
  const foreign = await api('/page-templates', { method: 'POST', token: TB, body: pageBody('Vol de logo', docOf([image])) });
  ok(foreign.status >= 400 && foreign.status < 500 && foreign.body?.code === 'ASSET_NOT_FOUND', `another organisation cannot reference the asset (got ${foreign.status} ${foreign.body?.code})`);
  const fakeRef = await api('/page-templates', { method: 'POST', token: TA, body: pageBody('Ref inconnue', docOf([{ ...image, props: { ...image.props, src: 'asset:00000000-0000-4000-8000-000000000000' } }])) });
  ok(fakeRef.status >= 400 && fakeRef.status < 500, `an unknown asset reference is refused (got ${fakeRef.status})`);
  const emailImage = await api('/email-templates', { method: 'POST', token: TA, body: { name: 'Mail avec logo', subject: 'Test', contentType: 'HTML', editorMode: 'VISUAL', blocks: docOf([image]) } });
  ok(emailImage.status === 201 && /src="https?:\/\/[^"]+\/studio-assets\//.test(emailImage.body.body), `an e-mail gets an ABSOLUTE asset URL (a mail client has no base) (got ${emailImage.status})`);
  const inUse = await api(`/studio/assets/${assetId}`, { method: 'DELETE', token: TA });
  ok(inUse.status === 409 && inUse.body?.code === 'ASSET_IN_USE' && inUse.body.details.usageCount >= 2, `an asset still used cannot be deleted (got ${inUse.status} ${inUse.body?.code})`);
  const hostile = await api('/page-templates', { method: 'POST', token: TA, body: { name: 'HTML hostile', contentType: 'HTML', editorMode: 'HTML', body: `<div style="background-image:url(https://evil.example/studio-assets/${assetId});box-shadow:0 0 0 1px red">x</div>` } });
  ok(hostile.status === 201 && !hostile.body.body.includes('evil.example'), 'a hand-written page cannot point a background at another host');
  await api(`/page-templates/${withAsset.body.id}`, { method: 'DELETE', token: TA });
  await api(`/email-templates/${emailImage.body.id}`, { method: 'DELETE', token: TA });
  const freed = await api(`/studio/assets/${assetId}`, { method: 'DELETE', token: TA });
  ok(freed.status === 200, `once nothing uses it, the asset can be deleted (got ${freed.status})`);
  ok((await fetch(`${ORIGIN}/studio-assets/${assetId}`)).status === 404, 'and it is gone');

  console.log('\nBrand kits');
  const kit = await api('/studio/brand-kits', { method: 'POST', token: TA, body: { name: 'Identité test', tokens: { primaryColor: '#7c3aed', secondaryColor: 'red;background:url(x)', cardRadius: 20, buttonRadius: 999, fontFamily: 'a{b}' } } });
  ok(kit.status === 201 && kit.body.tokens.primaryColor === '#7c3aed' && kit.body.tokens.secondaryColor === '#0f172a' && kit.body.tokens.buttonRadius === 8 && kit.body.tokens.fontFamily === 'Helvetica, Arial, sans-serif', 'a kit is stored with every value validated');
  ok((await api('/studio/brand-kits', { token: TB })).body.length === 0, 'kits are per organisation');
  ok((await api(`/studio/brand-kits/${kit.body.id}`, { method: 'DELETE', token: TB })).status === 404, 'another organisation cannot delete it');
  ok((await api(`/studio/brand-kits/${kit.body.id}`, { method: 'DELETE', token: TA })).status === 200, 'its organisation can');

  console.log('\nDeleting a template takes its history with it');
  const doomed = await api('/page-templates', { method: 'POST', token: TA, body: pageBody('À supprimer', docOf([text('t', 'x')])) });
  await api(`/page-templates/${doomed.body.id}`, { method: 'PATCH', token: TA, body: pageBody('À supprimer', docOf([text('t', 'y')]), { baseUpdatedAt: doomed.body.updatedAt }) });
  ok((await api(`/studio/templates/page/${doomed.body.id}/versions`, { token: TA })).body.length >= 1, 'it had a history');
  await api(`/page-templates/${doomed.body.id}`, { method: 'DELETE', token: TA });
  ok((await api(`/studio/templates/page/${doomed.body.id}/versions`, { token: TA })).status === 404, 'the template and its history are gone');

  console.log('\nE-mail Studio: blank start, new blocks, safety');
  const emailBase = { subject: 'Objet de départ', category: 'Général', language: 'fr', contentType: 'HTML', editorMode: 'VISUAL' };
  const blank = await api('/email-templates', { method: 'POST', token: TA, body: { name: 'Mail vierge', ...emailBase, blocks: docOf([]) } });
  ok(blank.status === 201 && blank.body.blocks.blocks.length === 0 && blank.body.body.length > 0, `a blank e-mail (no block at all) is a valid template (got ${blank.status})`);
  const box = { backgroundColor: null, paddingTop: 8, paddingBottom: 8, paddingX: 0 };
  const rich = [
    text('r1', 'Bonjour **{{first_name}}** voir [le site](https://exemple.fr) et [piège](javascript:alert(1)) <script>alert(1)</script>'),
    { id: 'l1', type: 'LIST', container: box, props: { ordered: true, items: ['Un', 'Deux **gras**'], color: '#374151', fontSize: 15, align: 'left' } },
    { id: 'q1', type: 'QUOTE', container: box, props: { text: 'Citation', author: 'Marie', accentColor: '#2563eb', color: '#374151', fontSize: 16 } },
    { id: 't1', type: 'TABLE', container: box, props: { rows: [['A', 'B'], ['1', '2']], header: true, borderColor: '#e5e7eb', headerBackground: '#f3f4f6', color: '#374151', fontSize: 14 } },
    { id: 'b1', type: 'BUTTON', container: box, props: { text: 'Consulter', href: '{{link}}', align: 'center', backgroundColor: '#2563eb', textColor: '#ffffff', borderRadius: 8, fullWidth: false, bold: true, paddingY: 14, paddingX: 24 } },
  ];
  const richMail = await api('/email-templates', { method: 'POST', token: TA, body: { name: 'Mail riche', ...emailBase, blocks: docOf(rich) } });
  const html = richMail.body?.body ?? '';
  ok(richMail.status === 201 && html.includes('<ol') && html.includes('<strong>gras</strong>') && html.includes('— Marie') && html.includes('>2</td>'), `list, quote and table are rendered into the stored body (got ${richMail.status})`);
  ok(html.includes('href="https://exemple.fr"') && !/href="javascript/i.test(html) && !html.includes('<script') && html.includes('&lt;script&gt;'), 'a javascript: link typed in a text never becomes a link, and a <script> is shown as text');
  ok(/<table[^>]*\swidth="600"/.test(html), 'the content table carries a width attribute (Outlook)');
  ok((await api('/email-templates', { method: 'POST', token: TA, body: { name: 'Table biscornue', ...emailBase, blocks: docOf([{ ...rich[3], props: { ...rich[3].props, rows: [['a', 'b'], ['c']] } }]) } })).status === 400, 'a ragged table is refused');

  console.log('\nE-mail Studio: message preview');
  const withText = docOf([text('p1', 'Bonjour {{first_name}}, voyez {{inconnue}}'), ...rich.slice(1, 2)], {});
  withText.preheader = 'Aperçu pour {{company_name}} & associés';
  const prev = await api('/email-templates/preview-message', { method: 'POST', token: TA, body: { blocks: withText, subject: 'Dupont & Fils : {{first_name}}', language: 'en' } });
  ok(prev.status === 201 || prev.status === 200, `preview-message answers (got ${prev.status})`);
  const m = prev.body ?? {};
  ok(m.subject === 'Dupont & Fils : Jean', `the subject is substituted as plain text, not HTML-escaped (got ${JSON.stringify(m.subject)})`);
  ok(m.preheader === 'Aperçu pour Exemple SARL & associés', `so is the preheader (got ${JSON.stringify(m.preheader)})`);
  ok(typeof m.html === 'string' && m.html.startsWith('<!doctype html><html lang="en">') && m.html.includes('<title>Dupont &amp; Fils : Jean</title>'), 'the HTML is a complete document with language and title');
  ok(m.html?.includes('Bonjour Jean') && m.html.includes('{{inconnue}}'), 'known variables are replaced with fictitious data; an unknown one stays visible');
  ok(m.text?.includes('Bonjour Jean') && m.text.includes('1. Un'), `the plain-text part is generated (got ${JSON.stringify(m.text?.slice(0, 60))})`);
  ok(m.plainText?.state === 'auto' && /^[0-9a-f]{16}$/.test(m.plainText.hash), 'it reports the text version state and fingerprint');
  const manualDoc = { ...withText, plainText: { text: 'Mon texte', basedOn: m.plainText?.hash } };
  const manual = await api('/email-templates/preview-message', { method: 'POST', token: TA, body: { blocks: manualDoc, subject: 's' } });
  ok(manual.body?.text === 'Mon texte' && manual.body.plainText.state === 'manual', 'a hand-written text version is used as written');
  const moved = await api('/email-templates/preview-message', { method: 'POST', token: TA, body: { blocks: { ...manualDoc, blocks: [...withText.blocks, text('p9', 'Nouveau')] }, subject: 's' } });
  ok(moved.body?.text === 'Mon texte' && moved.body.plainText.state === 'stale', 'once the blocks move on it is flagged stale, never replaced');
  ok((await api('/email-templates/preview-message', { method: 'POST', token: TA, body: { blocks: { version: 1, blocks: 'x', designTokens: {} }, subject: 's' } })).status === 400, 'an invalid document is a 400');
  ok((await api('/email-templates/preview-message', { method: 'POST', body: { blocks: withText, subject: 's' } })).status === 401, 'preview needs a signed-in user');

  console.log('\nE-mail Studio: test message');
  const own = `studio-a-${stamp}@example.com`;
  const stranger = await api('/email-templates/send-test', { method: 'POST', token: TA, body: { blocks: withText, subject: 'Test', to: 'inconnu@autre-domaine.example' } });
  ok(stranger.status === 400 && /vous-même ou à un membre/.test(stranger.body?.message ?? ''), `a test cannot go to someone outside the organisation (got ${stranger.status})`);
  ok((await api('/email-templates/send-test', { method: 'POST', token: TA, body: { blocks: withText, subject: 'Test', to: 'pas-une-adresse' } })).status === 400, 'nor to something that is not an address');
  ok((await api('/email-templates/send-test', { method: 'POST', token: TB, body: { blocks: withText, subject: 'Test', to: own } })).status === 400, 'another organisation cannot send to this one\'s member');
  const sent = await api('/email-templates/send-test', { method: 'POST', token: TA, body: { blocks: withText, subject: 'Test', to: own } });
  if (sent.status === 201 || sent.status === 200) ok(sent.body?.sent === true && sent.body.to === own, 'a test goes to the author');
  else ok(sent.status === 400 && /serveur d.envoi/.test(sent.body?.message ?? ''), `no SMTP: an honest refusal, not a fake success (got ${sent.status} ${sent.body?.message})`);
  console.log(`    (test send answered ${sent.status})`);
  const campaignsAfter = await api('/campaigns', { token: TA });
  ok(Array.isArray(campaignsAfter.body) ? campaignsAfter.body.length === 0 : (campaignsAfter.body?.items ?? campaignsAfter.body?.data ?? []).length === 0, 'a test creates no campaign');
  let throttled = false;
  for (let i = 0; i < 8 && !throttled; i += 1) throttled = (await api('/email-templates/send-test', { method: 'POST', token: TA, body: { blocks: withText, subject: 'Test', to: own } })).status === 429;
  ok(throttled, 'repeated tests are rate-limited (429)');

  console.log('\nE-mail Studio: reusable components');
  const comp = await api('/studio/custom-blocks', { method: 'POST', token: TA, body: { name: '  Signature  RH ', category: 'Pieds', kind: 'email', blocks: [text('s1', 'Cordialement, **{{company_name}}**')] } });
  ok(comp.status === 201 && comp.body.name === 'Signature RH' && comp.body.category === 'Pieds' && comp.body.kind === 'email', `a component is created with a cleaned name (got ${comp.status})`);
  ok((await api('/studio/custom-blocks', { method: 'POST', token: TA, body: { name: 'Piège', kind: 'both', blocks: [{ id: 'x', type: 'BUTTON', container: box, props: { text: 'x', href: 'javascript:alert(1)', align: 'center', backgroundColor: '#000000', textColor: '#ffffff', borderRadius: 0, fullWidth: false, bold: false, paddingY: 10, paddingX: 10 } }] } })).status === 400, 'a component with an unsafe link is refused');
  ok((await api('/studio/custom-blocks', { method: 'POST', token: TA, body: { name: 'Vide', kind: 'both', blocks: [] } })).status === 400, 'an empty component is refused');
  ok((await api('/studio/custom-blocks', { method: 'POST', token: TA, body: { name: 'Image volée', kind: 'both', blocks: [{ id: 'i', type: 'IMAGE', container: box, props: { src: 'asset:00000000-0000-4000-8000-000000000000', alt: 'x', width: 100, align: 'center', href: null, borderRadius: 0 } }] } })).status >= 400, 'a component cannot reference an image of nobody');
  ok((await api('/studio/custom-blocks?kind=email', { token: TA })).body.length === 1 && (await api('/studio/custom-blocks?kind=page', { token: TA })).body.length === 0, 'an e-mail component is not offered to pages');
  ok((await api('/studio/custom-blocks', { token: TB })).body.length === 0, 'components are per organisation');
  ok((await api(`/studio/custom-blocks/${comp.body.id}`, { method: 'PATCH', token: TB, body: { name: 'Vol' } })).status === 404, 'another organisation cannot rename one');
  const renamedComp = await api(`/studio/custom-blocks/${comp.body.id}`, { method: 'PATCH', token: TA, body: { name: 'Signature RH v2', isFavorite: true } });
  ok(renamedComp.status === 200 && renamedComp.body.name === 'Signature RH v2' && renamedComp.body.isFavorite === true, 'it can be renamed and favourited');
  const copy = await api(`/studio/custom-blocks/${comp.body.id}/duplicate`, { method: 'POST', token: TA });
  ok(copy.status === 201 && copy.body.name === 'Signature RH v2 (copie)' && copy.body.isFavorite === false && copy.body.id !== comp.body.id, `it can be duplicated (got ${copy.status} ${copy.body?.name})`);
  ok((await api('/studio/custom-blocks', { token: TA })).body[0].id === comp.body.id, 'favourites come first');
  ok((await api(`/studio/custom-blocks/${copy.body.id}`, { method: 'DELETE', token: TB })).status === 404, 'another organisation cannot delete one');
  ok((await api(`/studio/custom-blocks/${copy.body.id}`, { method: 'DELETE', token: TA })).status === 200 && (await api(`/studio/custom-blocks/${comp.body.id}`, { method: 'DELETE', token: TA })).status === 200, 'its organisation can delete them');
  ok((await api('/studio/custom-blocks', { token: TA })).body.length === 0, 'and they are gone');
} catch (error) {
  failed += 1;
  console.error('  ✗ crashed:', error);
} finally {
  // Erasure of the throw-away organisations: the owner asks, the platform admin executes.
  let admin = null;
  for (let attempt = 0; attempt < 3 && !admin; attempt += 1) {
    const r = await api('/auth/admin/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
    if (r.status === 200 || r.status === 201) admin = r.body;
    else if (r.status === 429) await new Promise((resolve) => setTimeout(resolve, 65_000));
    else break;
  }
  for (const org of orgs) {
    const login = await api('/auth/login', { method: 'POST', body: { email: org.email, password: 'password123' } });
    if (login.body?.accessToken) await api('/organizations/me/deletion-request', { method: 'POST', token: login.body.accessToken, body: { confirmName: org.name, password: 'password123' } });
    if (admin) {
      const executed = await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.accessToken });
      ok(executed.status < 300, `cleanup: ${org.name} erased (got ${executed.status})`);
    } else console.error(`!! platform admin login failed — organisation NOT erased: ${org.name} (${org.id})`);
  }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
