#!/usr/bin/env node
// HTTP-level checks of the Course Creator's second generation, end to end, on the dev database: the converted Humely catalogue as models, the
// minimal creation, the activity library and its server-side rules, completion, and the generated-course quality gate.
// It creates two throw-away organisations and erases them in a `finally` (procedure of .claude/rules/api.md).
//
// Usage: node test/course-creator-v2-smoke.mjs [API_URL]     (SMOKE_ADMIN_PASSWORD if the platform admin's password is not the seed's)

import { execSync } from 'node:child_process';
const API_URL = process.argv[2] ?? process.env.API_URL ?? 'http://localhost:3001/api/v1';
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';

let passed = 0;
let failed = 0;
const ok = (condition, message) => { if (condition) { passed += 1; console.log(`  ✓ ${message}`); } else { failed += 1; console.error(`  ✗ ${message}`); } };
async function api(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: response.status, body: json, text };
}

const stamp = Date.now();
const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v);
const same = (a, b) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
const orgs = [];
async function signup(label) {
  const name = `Creator ${label} ${stamp}`;
  const email = `creator-${label}-${stamp}@example.com`;
  const r = await api('/auth/signup', { method: 'POST', body: { name: `Owner ${label}`, organizationName: name, email, password: 'password123' } });
  if (r.status >= 300) throw new Error(`signup ${label}: ${r.status} ${r.text}`);
  orgs.push({ name, email, id: r.body.user.tenantId });
  return r.body;
}

const CATALOGUE = ['Reconnaître un email de phishing', 'Bien réagir face à un email suspect', 'Comprendre le phishing', 'Sécuriser ses mots de passe', 'Les risques de l’ingénierie sociale'];

try {
  const A = await signup('a');
  const B = await signup('b');
  const TA = A.accessToken;
  const TB = B.accessToken;

  console.log('\nThe converted Humely catalogue courses are real Studio courses');
  const library = await api('/trainings?scope=PLATFORM&status=PUBLISHED&limit=50', { token: TA });
  const rows = library.body?.data ?? [];
  for (const title of CATALOGUE) {
    const matching = rows.filter((r) => r.title === title && r.status === 'PUBLISHED');
    const row = matching.find((r) => r.studio);
    ok(Boolean(row), `"${title}" is listed as a Studio course (assignable)`);
    if (!row) continue;
    const published = await api(`/trainings/${row.id}/published-content`, { token: TA });
    const items = published.body?.content?.sections?.flatMap((s) => s.items) ?? [];
    ok(published.status === 200 && items.length >= 4, `its published content opens for preview (${items.length} contents)`);
  }

  console.log('\nA model is copied independently');
  const model = rows.find((r) => r.title === 'Reconnaître un email de phishing' && r.studio);
  const before = (await api(`/trainings/${model.id}/published-content`, { token: TA })).body;
  const copy = (await api(`/trainings/${model.id}/duplicate`, { method: 'POST', token: TA })).body;
  ok(copy?.id && copy.id !== model.id, 'the copy is a new course');
  const copyContent = (await api(`/trainings/${copy.id}/content`, { token: TA })).body;
  ok(copyContent.content.sections[0].items.length === 5, 'with the model\'s five contents');
  const edited = structuredClone(copyContent.content);
  edited.sections[0].items[0].title = 'Titre modifié par le client';
  edited.sections[0].items.pop();
  ok((await api(`/trainings/${copy.id}/content`, { method: 'PATCH', token: TA, body: { revision: copyContent.revision, content: edited } })).status === 200, 'the copy is edited and saved');
  const after = (await api(`/trainings/${model.id}/published-content`, { token: TA })).body;
  ok(JSON.stringify(after.content) === JSON.stringify(before.content), 'the Humely model is untouched by the edit');
  ok((await api(`/trainings/${model.id}/content`, { method: 'PATCH', token: TA, body: { revision: 0, content: edited } })).status >= 400, 'and an organisation cannot write into a Humely course');
  ok((await api(`/trainings/${copy.id}/content`, { token: TB })).status >= 400, 'another organisation cannot read the copy');

  console.log('\nA catalogue course is assignable and playable');
  const employee = (await api('/employees', { method: 'POST', token: TA, body: { email: `learner-${stamp}@example.com`, firstName: 'Léa', lastName: 'Test' } })).body;
  const assign = await api('/training-assignments', { method: 'POST', token: TA, body: { trainingId: model.id, employeeIds: [employee.id], sendEmail: false } });
  ok(assign.status < 300 && assign.body.created?.length === 1, `the converted course is assigned (${assign.status})`);
  const L = `/public/course/${assign.body.created[0].path.split('/cours/')[1]}`;
  const course = await api(L);
  const flat = course.body.course.sections.flatMap((s) => s.items);
  ok(course.status === 200 && flat.length === 5 && !JSON.stringify(course.body.course).includes('correctOptionIds'), 'the learner opens it without any right answer in it');
  await api(`${L}/start`, { method: 'POST' });
  for (const q of flat.filter((i) => i.type === 'QUESTION')) await api(`${L}/answer`, { method: 'POST', body: { questionId: q.id, optionIds: [q.options[1].id] } });
  const done = await api(`${L}/complete`, { method: 'POST' });
  ok(done.status < 300 && done.body.score === 100, `the original right answers (the second option of each) score 100% (${done.body.score})`);

  console.log('\nThe model gallery and the three ways to start');
  const models = await api('/trainings/models', { token: TA });
  ok(models.status === 200 && models.body.length >= 5, `the gallery lists the published Humely courses (${models.body?.length})`);
  const phishing = models.body.find((m) => m.title === 'Reconnaître un email de phishing');
  ok(phishing && phishing.contentCount === 5 && phishing.questionCount === 2 && phishing.outline.length === 5 && phishing.outline[0].label === 'Vérifiez l’expéditeur', 'each model says how big it is and lists its contents in order');
  ok(phishing.category === 'Fondamentaux' && phishing.difficulty === 'BEGINNER' && phishing.durationMinutes === 5 && phishing.description.length > 20, 'with its theme, level, duration and description');
  ok(!JSON.stringify(models.body).includes('correctOptionIds') && !('content' in phishing), 'and never its full content, no right answer');
  ok(models.body.every((m) => m.contentCount > 0), 'no empty model is offered');

  const fromModel = await api('/trainings/from-model', { method: 'POST', token: TA, body: { modelId: phishing.id, title: '  Phishing chez Acme  ' } });
  ok(fromModel.status === 201 && fromModel.body.title === 'Phishing chez Acme' && fromModel.body.status === 'DRAFT', `a course starts from a model with the author's own title, as a draft (${fromModel.status})`);
  ok(fromModel.body.category === 'Fondamentaux' && fromModel.body.durationMinutes === 5 && fromModel.body.isPlatform === false, 'it inherits the model\'s card and belongs to the organisation');
  const fromContent = (await api(`/trainings/${fromModel.body.id}/content`, { token: TA })).body;
  ok(fromContent.content.sections[0].items.length === 5, 'with a copy of the five contents');
  const modelAfter = (await api('/trainings/models', { token: TA })).body.find((m) => m.id === phishing.id);
  ok(JSON.stringify(modelAfter) === JSON.stringify(phishing), 'the model itself is unchanged');
  ok((await api(`/trainings/${fromModel.body.id}`, { token: TB })).status === 404, 'another organisation does not see the new course');
  ok((await api('/trainings/from-model', { method: 'POST', token: TA, body: { modelId: fromModel.body.id, title: 'Copie d’une copie' } })).status === 404, 'an organisation\'s own course is not a model (only Humely\'s published courses are)');
  ok((await api('/trainings/from-model', { method: 'POST', token: TA, body: { modelId: '00000000-0000-4000-8000-000000000000', title: 'x' } })).status === 404, 'an unknown model is a 404');
  ok((await api('/trainings/from-model', { method: 'POST', token: TA, body: { modelId: phishing.id, title: '   ' } })).status === 400, 'a blank title is refused');
  ok((await api('/trainings/from-model', { method: 'POST', body: { modelId: phishing.id, title: 'x' } })).status === 401, 'signing in is required');

  const blank = await api('/trainings', { method: 'POST', token: TA, body: { title: 'Page blanche', withFirstText: true } });
  ok(blank.status === 201 && blank.body.title === 'Page blanche' && blank.body.category === 'Sécurité générale', 'a blank course needs only a title (the category is deduced)');
  const blankContent = (await api(`/trainings/${blank.body.id}/content`, { token: TA })).body;
  const blankItems = blankContent.content.sections.flatMap((s) => s.items);
  ok(blankItems.length === 1 && blankItems[0].type === 'SLIDE' && blankItems[0].title === '' && blankItems[0].content === '', 'it already holds one empty Text content to write in');
  const plain = await api('/trainings', { method: 'POST', token: TA, body: { title: 'Sans premier texte' } });
  const plainContent = (await api(`/trainings/${plain.body.id}/content`, { token: TA })).body;
  ok(plainContent.content.sections.length === 0, 'without the flag, a course starts empty as it always did');
  ok((await api('/trainings', { method: 'POST', token: TA, body: { title: 'x', withFirstText: 'oui' } })).status === 400, 'the flag must be a boolean');

  console.log('\nThe activity library: what an organisation sees and what it may do');
  const adminLogin = await api('/auth/admin/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  const TADMIN = adminLogin.body?.accessToken;
  ok(Boolean(TADMIN), 'the platform admin signs in');
  const lib = await api('/trainings/activity-templates', { token: TA });
  ok(lib.status === 200 && lib.body.length >= 7, `the library lists the published activities (${lib.body?.length})`);
  const fraud = lib.body.find((t) => t.title === 'Fraude au président : le message de 17 h 12');
  ok(fraud && fraud.kind === 'EMAIL_HOTSPOT' && fraud.objective.length > 20 && fraud.difficulty === 'INTERMEDIATE' && fraud.parameters.length === 2, 'each activity has a name, an objective, a level and its customisable parameters');
  ok(fraud.preview?.type === 'EMAIL_HOTSPOT' && fraud.preview.zones.length > 3, 'and a preview of the learner experience');
  ok(!JSON.stringify(fraud).includes('aliases') && !JSON.stringify(fraud).includes('pattern'), 'the derived-form patterns stay on the server');
  ok(fraud.parameters.map((p) => p.key).join() === 'dirigeant,domaine' && fraud.parameters[0].defaultValue === 'Alexandre Petit', 'parameters come pre-filled with relevant values');
  ok((await api('/trainings/activity-templates')).status === 401, 'the library needs a session');

  console.log('\nThe design of the library is for Humely staff only');
  ok((await api('/admin/activity-templates', { token: TA })).status === 403, 'an organisation cannot list the templates of the admin');
  ok((await api('/admin/activity-templates', { method: 'POST', token: TA, body: { item: fraud.preview, title: 'Pirate' } })).status === 403, 'nor create one');
  ok((await api(`/admin/activity-templates/${fraud.id}/retire`, { method: 'POST', token: TA })).status === 403, 'nor retire one');
  ok((await api(`/admin/activity-templates/${fraud.id}`, { method: 'PATCH', token: TA, body: { title: 'Piraté' } })).status === 403, 'nor change one');
  ok((await api(`/admin/activity-templates/${fraud.id}`, { method: 'DELETE', token: TA })).status === 403, 'nor delete one');
  ok((await api('/admin/activity-templates')).status === 401, 'and anonymous callers get a 401');

  console.log('\nUsing an activity makes an independent, personalised copy');
  const myCourse = (await api('/trainings', { method: 'POST', token: TA, body: { title: 'Fraude chez nous', withFirstText: true } })).body;
  const used = await api(`/trainings/${myCourse.id}/activities`, { method: 'POST', token: TA, body: { templateId: fraud.id, values: { dirigeant: 'Marc Durand', domaine: 'acme' } } });
  ok(used.status === 201 && used.body.item.type === 'EMAIL_HOTSPOT', `the library hands out a copy (${used.status})`);
  const sender = used.body.item.zones.find((z) => z.field === 'sender').text;
  ok(sender === 'Marc Durand — Président <m.durand@acme.fr>', `with the values filled in, derived forms included: ${sender}`);
  ok(used.body.item.id !== fraud.preview.id && /^item_/.test(used.body.item.id), 'under a new id');
  ok(!JSON.stringify(used.body.item).includes('Alexandre') && !JSON.stringify(used.body.item).includes('entreprise-groupe'), 'no trace of the template\'s defaults is left');
  const cur = (await api(`/trainings/${myCourse.id}/content`, { token: TA })).body;
  const withActivity = structuredClone(cur.content); withActivity.sections[0].items.push(used.body.item);
  const saved = await api(`/trainings/${myCourse.id}/content`, { method: 'PATCH', token: TA, body: { revision: cur.revision, content: withActivity } });
  ok(saved.status === 200, `the studio saves the course holding it (${saved.status})`);
  ok(same(saved.body.content.sections[0].items[1], used.body.item), 'exactly as handed out');

  console.log('\nAnything that did not come from the library is refused by the server');
  const forged = { ...fraud.preview, id: 'forged-1', title: 'Fabriqué à la main' };
  const base = (await api(`/trainings/${myCourse.id}/content`, { token: TA })).body;
  const tryDoc = (mutate) => { const d = structuredClone(base.content); mutate(d); return api(`/trainings/${myCourse.id}/content`, { method: 'PATCH', token: TA, body: { revision: base.revision, content: d } }); };
  const refusal = await tryDoc((d) => d.sections[0].items.push(forged));
  ok(refusal.status === 403 && refusal.body?.code === 'ACTIVITY_NOT_ALLOWED', `an activity written by hand is refused (${refusal.status} ${refusal.body?.code})`);
  const altered = await tryDoc((d) => { d.sections[0].items[1].zones[0].suspicious = !d.sections[0].items[1].zones[0].suspicious; });
  ok(altered.status === 403, 'so is a library activity altered after the fact (one flag flipped)');
  const retitled = await tryDoc((d) => { d.sections[0].items[1].title = 'Autre titre'; });
  ok(retitled.status === 403, 'even by its title');
  const scenarioByHand = await tryDoc((d) => d.sections[0].items.push({ id: 'sc', type: 'SCENARIO', title: 'À la main', context: '', debrief: '', steps: [{ id: 'a', prompt: 'Que faites-vous ?', choices: [{ id: 'c1', text: 'Je signale', outcome: 'GOOD', feedback: 'Oui', nextStepId: null }, { id: 'c2', text: 'Je clique', outcome: 'BAD', feedback: 'Non', nextStepId: null }] }] }));
  ok(scenarioByHand.status === 403, 'every kind of interactive activity is covered, not just the hotspot');
  const quizByHand = await tryDoc((d) => d.sections[0].items.push({ id: 'k', type: 'KEY_POINT', title: 'Un texte', body: 'Libre' }));
  ok(quizByHand.status === 200, 'while an ordinary content is as free as ever');
  const afterText = (await api(`/trainings/${myCourse.id}/content`, { token: TA })).body;
  const dup = structuredClone(afterText.content); dup.sections[0].items.push({ ...structuredClone(dup.sections[0].items[1]), id: 'dup-by-studio' });
  ok((await api(`/trainings/${myCourse.id}/content`, { method: 'PATCH', token: TA, body: { revision: afterText.revision, content: dup } })).status === 200, 'duplicating a library activity in the studio is accepted (same activity, new id)');
  const afterDup = (await api(`/trainings/${myCourse.id}/content`, { token: TA })).body;
  const moved = structuredClone(afterDup.content); moved.sections[0].items.reverse();
  const reordered = await api(`/trainings/${myCourse.id}/content`, { method: 'PATCH', token: TA, body: { revision: afterDup.revision, content: moved } });
  ok(reordered.status === 200, 'reordering contents, activities included, is accepted');
  const removed = structuredClone(reordered.body.content); removed.sections[0].items = removed.sections[0].items.filter((i) => i.type !== 'EMAIL_HOTSPOT');
  ok((await api(`/trainings/${myCourse.id}/content`, { method: 'PATCH', token: TA, body: { revision: reordered.body.revision, content: removed } })).status === 200, 'and deleting them');

  console.log('\nTenant isolation');
  const courseB = (await api('/trainings', { method: 'POST', token: TB, body: { title: 'Course de B', withFirstText: true } })).body;
  ok((await api(`/trainings/${myCourse.id}/activities`, { method: 'POST', token: TB, body: { templateId: fraud.id } })).status === 404, 'another organisation cannot add an activity to this course');
  const curB = (await api(`/trainings/${courseB.id}/content`, { token: TB })).body;
  const stolen = structuredClone(curB.content); stolen.sections[0].items.push(withActivity.sections[0].items[1]);
  ok((await api(`/trainings/${courseB.id}/content`, { method: 'PATCH', token: TB, body: { revision: curB.revision, content: stolen } })).status === 403, 'nor smuggle in the very activity this course was handed (the permission is per course)');
  ok((await api(`/trainings/${courseB.id}/activities`, { method: 'POST', token: TB, body: { templateId: fraud.id, values: { dirigeant: 'Paul Martin' } } })).status === 201, 'while its own course can use the library normally');

  console.log('\nValues are checked');
  const add = (values, templateId = fraud.id) => api(`/trainings/${myCourse.id}/activities`, { method: 'POST', token: TA, body: { templateId, values } });
  ok((await add({ dirigeant: 'Marc' })).status === 400, 'a person needs a first and a last name');
  ok((await add({ domaine: 'x'.repeat(41) })).status === 400, 'a value cannot exceed its length');
  ok((await add({ inconnu: 'x' })).status === 400, 'an unknown parameter is refused');
  ok((await add({ dirigeant: '   ' })).status === 400, 'an empty value is refused');
  ok((await add({ dirigeant: 7 })).status === 400, 'a value that is not text is refused');
  ok((await add({}, '00000000-0000-4000-8000-000000000000')).status === 404, 'an unknown template is a 404');
  ok((await add({}, 'pas-un-uuid')).status === 400, 'a malformed template id is a 400');
  const markup = await add({ dirigeant: '<script>x</script> Jean Dupont', domaine: '{{x}}' });
  ok(markup.status === 201 && !JSON.stringify(markup.body.item).includes('<script>') && !JSON.stringify(markup.body.item).includes('{{'), 'markup and braces typed in a value never reach the activity');
  ok((await api(`/trainings/${myCourse.id}/activities`, { method: 'POST', token: TA, body: { templateId: fraud.id, extra: 1 } })).status === 400, 'unexpected fields are refused');

  console.log('\nA template goes through draft, published and retired');
  const sample = { id: 'tpl', type: 'EMAIL_HOTSPOT', title: 'Test société', instruction: 'Examinez ce message.', mode: 'explore', zones: [{ id: 'z1', text: 'De : Marc <marc@acme-test.fr>', field: 'sender', clickable: true, suspicious: true, label: 'Domaine', explanation: 'Le domaine acme-test.fr est imité.' }, { id: 'z2', text: 'Bonjour,', field: 'body', clickable: false, suspicious: false, label: '', explanation: '' }] };
  const mk = await api('/admin/activity-templates', { method: 'POST', token: TADMIN, body: { item: sample, title: `Test ${stamp}`, description: 'Un e-mail de test.', objective: 'Tester la bibliothèque.', parameters: [{ key: 'societe', label: 'Société', defaultValue: 'acme-test' }] } });
  ok(mk.status === 201 && mk.body.status === 'DRAFT' && mk.body.kind === 'EMAIL_HOTSPOT', `an admin creates a template as a draft (${mk.status})`);
  ok(!(await api('/trainings/activity-templates', { token: TA })).body.some((t) => t.id === mk.body.id), 'an organisation does not see it');
  ok((await add({}, mk.body.id)).status === 404, 'and cannot use it, even knowing its id');
  ok((await api('/admin/activity-templates', { method: 'POST', token: TADMIN, body: { item: sample, title: 'Mauvais paramètre', parameters: [{ key: 'x', label: 'X', defaultValue: 'introuvable' }] } })).status === 400, 'a parameter whose default is not in the activity is refused');
  ok((await api('/admin/activity-templates', { method: 'POST', token: TADMIN, body: { item: { id: 'q', type: 'KEY_POINT', title: 'T', body: 'B' }, title: 'Pas une activité' } })).status === 400, 'a plain text cannot become an activity template');
  ok((await api(`/admin/activity-templates/${mk.body.id}/publish`, { method: 'POST', token: TADMIN })).status === 201, 'the admin publishes it');
  ok((await api('/trainings/activity-templates', { token: TA })).body.some((t) => t.id === mk.body.id), 'now organisations see it');
  const useTpl = await add({ societe: 'globex' }, mk.body.id);
  ok(useTpl.status === 201 && useTpl.body.item.zones[0].text === 'De : Marc <marc@globex.fr>', 'and use it, personalised');
  const curC = (await api(`/trainings/${myCourse.id}/content`, { token: TA })).body;
  const withTpl = structuredClone(curC.content); withTpl.sections[0].items.push(useTpl.body.item);
  const savedTpl = await api(`/trainings/${myCourse.id}/content`, { method: 'PATCH', token: TA, body: { revision: curC.revision, content: withTpl } });
  ok(savedTpl.status === 200, 'the course holding the copy is saved');

  const changedTemplate = JSON.parse(JSON.stringify(sample)); changedTemplate.title = 'Titre modifié par l’admin'; changedTemplate.zones[1].text = 'Salut,';
  ok((await api(`/admin/activity-templates/${mk.body.id}`, { method: 'PATCH', token: TADMIN, body: { item: changedTemplate } })).body.version === 2, 'the admin changes the template (version 2)');
  const afterChange = (await api(`/trainings/${myCourse.id}/content`, { token: TA })).body;
  ok(same(afterChange.content.sections[0].items.at(-1), useTpl.body.item), 'the course that used it is unchanged: the copy is independent');
  ok((await api(`/admin/activity-templates/${mk.body.id}/retire`, { method: 'POST', token: TADMIN })).status === 201, 'the admin retires it');
  ok(!(await api('/trainings/activity-templates', { token: TA })).body.some((t) => t.id === mk.body.id), 'it leaves the library');
  ok((await add({}, mk.body.id)).status === 404, 'and cannot be added any more');
  const stillSaves = structuredClone(afterChange.content); stillSaves.objectives = ['Un objectif de plus'];
  ok((await api(`/trainings/${myCourse.id}/content`, { method: 'PATCH', token: TA, body: { revision: afterChange.revision, content: stillSaves } })).status === 200, 'but the course using it keeps saving normally');
  ok((await api(`/admin/activity-templates/${fraud.id}`, { method: 'DELETE', token: TADMIN })).status === 409, 'a published template cannot be deleted');
  ok((await api(`/admin/activity-templates/${mk.body.id}`, { method: 'DELETE', token: TADMIN })).status === 409, 'nor a retired one');
  const draft2 = await api('/admin/activity-templates', { method: 'POST', token: TADMIN, body: { item: sample, title: `Brouillon ${stamp}`, description: 'd', objective: 'o' } });
  ok((await api(`/admin/activity-templates/${draft2.body.id}`, { method: 'DELETE', token: TADMIN })).status === 200, 'while a draft can be');
  ok((await api(`/admin/activity-templates/${mk.body.id}/publish`, { method: 'POST', token: TADMIN })).status === 201, 'a retired template can be published again');
  await api(`/admin/activity-templates/${mk.body.id}/retire`, { method: 'POST', token: TADMIN });

  console.log('\nExisting courses keep their activities');
  const fraudCourse = rows.find((r) => r.title === 'Comment déjouer la fraude au président et le faux RIB ?' && r.studio);
  const copyFraud = (await api('/trainings/from-model', { method: 'POST', token: TA, body: { modelId: fraudCourse.id, title: 'Copie de la fraude' } })).body;
  const fraudCopyContent = (await api(`/trainings/${copyFraud.id}/content`, { token: TA })).body;
  const kinds = fraudCopyContent.content.sections.flatMap((x) => x.items).map((i) => i.type);
  ok(kinds.includes('EMAIL_HOTSPOT') && kinds.includes('INBOX_INVESTIGATION') && kinds.includes('SCENARIO'), 'a copy of a Humely model keeps its interactive activities (the server copies them itself)');
  const roundTrip = structuredClone(fraudCopyContent.content); roundTrip.objectives = ['Reste modifiable'];
  ok((await api(`/trainings/${copyFraud.id}/content`, { method: 'PATCH', token: TA, body: { revision: fraudCopyContent.revision, content: roundTrip } })).status === 200, 'and the course stays editable (the activities, untouched, are accepted)');
  const fraudContent = (await api(`/trainings/${copyFraud.id}/content`, { token: TA })).body;
  const tamper = structuredClone(fraudContent.content); tamper.sections.flatMap((x) => x.items).find((i) => i.type === 'SCENARIO').title = 'Titre trafiqué';
  ok((await api(`/trainings/${copyFraud.id}/content`, { method: 'PATCH', token: TA, body: { revision: fraudContent.revision, content: tamper } })).status === 403, 'but an activity of that copy cannot be altered');
  const publishCopy = await api(`/trainings/${copyFraud.id}/publish`, { method: 'POST', token: TA });
  ok(publishCopy.status < 300, 'it can be published');
  const emp = (await api('/employees', { method: 'POST', token: TA, body: { email: `act-${stamp}@example.com`, firstName: 'Léa', lastName: 'Test' } })).body;
  const asg = await api('/training-assignments', { method: 'POST', token: TA, body: { trainingId: copyFraud.id, employeeIds: [emp.id], sendEmail: false } });
  const AL = `/public/course/${asg.body.created[0].path.split('/cours/')[1]}`;
  const learner = await api(AL);
  if (learner.status !== 200) console.error('   debug learner:', learner.status, learner.text.slice(0, 200), '| assignment:', asg.status, asg.text.slice(0, 200));
  const learnerKinds = (learner.body?.course?.sections ?? []).flatMap((x) => x.items).map((i) => i.type);
  ok(learner.status === 200 && learnerKinds.includes('EMAIL_HOTSPOT') && learnerKinds.includes('SCENARIO'), 'and the learner plays the activities');

  console.log('\nHumely\'s own catalogue is free to author');
  const platform = (await api('/admin/trainings', { method: 'POST', token: TADMIN, body: { title: `Plateforme ${stamp}`, withFirstText: true } })).body;
  const curP = (await api(`/admin/trainings/${platform.id}/content`, { token: TADMIN })).body;
  const authored = structuredClone(curP.content); authored.sections[0].items.push({ ...fraud.preview, id: 'authored-by-staff', title: 'Écrit par Humely' });
  ok((await api(`/admin/trainings/${platform.id}/content`, { method: 'PATCH', token: TADMIN, body: { revision: curP.revision, content: authored } })).status === 200, 'a platform admin writes any activity in a platform course');
  ok((await api(`/admin/trainings/${platform.id}`, { method: 'DELETE', token: TADMIN })).status === 200, 'the platform test course is archived afterwards');
  const adminList = (await api('/admin/activity-templates', { token: TADMIN })).body;
  ok(adminList.every((t) => t.uses !== undefined) && adminList.find((t) => t.id === fraud.id).uses >= 1, 'the admin list counts how often each template was used');
  await api(`/admin/activity-templates/${mk.body.id}/publish`, { method: 'POST', token: TADMIN });
  // Left behind by this test: nothing but retired/draft rows we created, removed below.
  await api(`/admin/activity-templates/${mk.body.id}/retire`, { method: 'POST', token: TADMIN });
} finally {
  // A retired template cannot be deleted through the API: the rows this run created are removed directly (dev database only).
  try { execSync(`docker exec phishaware-postgres psql -U postgres -d phishaware -c "delete from course_activity_templates where title in ('Test ${stamp}', 'Brouillon ${stamp}')"`, { stdio: 'ignore' }); } catch { /* the docker CLI is not available: nothing to clean from here */ }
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
    if (admin) ok((await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.accessToken })).status < 300, `cleanup: ${org.name} erased`);
    else console.error(`!! platform admin login failed — organisation NOT erased: ${org.name} (${org.id})`);
  }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
