#!/usr/bin/env node
// HTTP-level checks of the Course Studio's content model and the learner's course, end to end, on the dev database: the course-wide cap and
// request size, course settings, quiz settings (points, tries, hint, per-option comments), what the learner's copy never contains, the
// server-side grading and score, the course's own passing score, the certificate switch, replays and races, and tenant isolation.
// It creates two throw-away organisations and erases them in a `finally` (procedure of .claude/rules/api.md).
//
// Usage: node test/course-studio-smoke.mjs [API_URL]     (SMOKE_ADMIN_PASSWORD if the platform admin's password is not the seed's)

import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const API_URL = process.argv[2] ?? process.env.API_URL ?? 'http://localhost:3001/api/v1';
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL ?? 'clara@humely.io';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'password';

let passed = 0;
let failed = 0;
const ok = (condition, message) => { if (condition) { passed += 1; console.log(`  ✓ ${message}`); } else { failed += 1; console.error(`  ✗ ${message}`); } };
async function api(path, { method = 'GET', body, token, raw } = {}) {
  const response = await fetch(`${API_URL}${path}`, { method, headers: { ...(raw ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: response.status, body: json, text, headers: response.headers };
}

const stamp = Date.now();
const orgs = [];
async function signup(label) {
  const name = `Course ${label} ${stamp}`;
  const email = `course-${label}-${stamp}@example.com`;
  const r = await api('/auth/signup', { method: 'POST', body: { name: `Owner ${label}`, organizationName: name, email, password: 'password123' } });
  if (r.status >= 300) throw new Error(`signup ${label}: ${r.status} ${r.text}`);
  orgs.push({ name, email, id: r.body.user.tenantId });
  return r.body;
}

const slide = (i) => ({ id: `s${i}`, type: 'SLIDE', title: `Diapo ${i}`, content: '<p>x</p>' });
const option = (id, text) => ({ id, text });
const question = (over) => ({ id: 'q1', type: 'QUESTION', kind: 'SINGLE', prompt: 'Que faites-vous ?', description: '', options: [option('a', 'Je clique'), option('b', 'Je signale'), option('c', 'J’ignore')], correctOptionIds: ['b'], explanationCorrect: 'Bien vu.', explanationIncorrect: 'Il fallait signaler.', ...over });
const docOf = (items, extra = {}) => ({ version: 1, objectives: [], sections: [{ id: 'sec', title: '', items }], ...extra });

try {
  const A = await signup('a');
  const B = await signup('b');
  const TA = A.accessToken;
  const TB = B.accessToken;
  const create = async (token, title) => (await api('/trainings', { method: 'POST', token, body: { title, category: 'Test' } })).body;
  const save = async (token, id, content) => {
    const current = await api(`/trainings/${id}/content`, { token });
    return api(`/trainings/${id}/content`, { method: 'PATCH', token, body: { revision: current.body.revision, content } });
  };

  console.log('\nA course is capped as a whole, not per section');
  const big = await create(TA, 'Cap');
  ok((await save(TA, big.id, docOf(Array.from({ length: 16 }, (_, i) => slide(i))))).status === 200, 'a 16th content in one section is saved (it used to be refused with a 400)');
  ok((await save(TA, big.id, docOf(Array.from({ length: 100 }, (_, i) => slide(i))))).status === 200, 'a hundred contents are saved');
  const tooMany = await save(TA, big.id, docOf(Array.from({ length: 101 }, (_, i) => slide(i))));
  ok(tooMany.status === 400 && /100 au plus/.test(tooMany.body?.message ?? ''), `a hundred and one are refused with a clear message (${tooMany.status})`);
  const heavy = await save(TA, big.id, docOf(Array.from({ length: 20 }, (_, i) => ({ ...slide(i), content: `<p>${'x'.repeat(19_000)}</p>` }))));
  ok(heavy.status === 200, `a heavy course (~380 kB, past the general 200 kB request limit) is saved (${heavy.status})`);
  const huge = await save(TA, big.id, docOf(Array.from({ length: 80 }, (_, i) => ({ ...slide(i), content: `<p>${'x'.repeat(19_900)}</p>` }))));
  ok(huge.status === 400 || huge.status === 413, `a course past the size cap is refused, not truncated (${huge.status})`);
  const other = await api('/trainings/' + big.id + '/content', { token: TA });
  ok(other.body.content.sections[0].items.length === 20, 'and the refused save left the saved course untouched');

  console.log('\nCourse settings and quiz settings are validated and kept canonical');
  const t1 = await create(TA, 'Parcours');
  const q1 = question({ id: 'q1', points: 3, maxAttempts: 2, hint: 'Regardez l’adresse.', difficulty: 'HARD', shuffle: true, optionFeedback: { a: 'Piégé : lien imité.', b: 'Oui : on signale.', c: 'Pas suffisant.' } });
  const q2 = question({ id: 'q2', prompt: 'Deuxième question ?' });
  const settings = { navigation: 'free', allowBack: false, passingScore: 80, requireFinalAssessment: true, certificate: false };
  const saved = await save(TA, t1.id, docOf([slide(1), q1, q2], { settings }));
  ok(saved.status === 200 && saved.body.content.settings.passingScore === 80, `settings are saved (${saved.status})`);
  const stored = saved.body.content.sections[0].items[1];
  ok(stored.points === 3 && stored.maxAttempts === 2 && stored.hint && stored.optionFeedback.b, 'quiz settings are kept');
  ok(!('points' in saved.body.content.sections[0].items[2]) && !('maxAttempts' in saved.body.content.sections[0].items[2]), 'a question that never used them stays exactly as it was (no key written)');
  ok((await save(TA, t1.id, docOf([slide(1)], { settings: { passingScore: 150 } }))).status === 400, 'an impossible passing score is refused');
  ok((await save(TA, t1.id, docOf([question({ points: 0 })]))).status === 400, 'zero points is refused');
  ok((await save(TA, t1.id, docOf([question({ optionFeedback: { zzz: 'x' } })]))).status === 400, 'a comment on an unknown option is refused');
  ok((await api(`/trainings/${t1.id}/content`, { token: TB })).status === 404, 'another organisation cannot read this course\'s content');
  ok((await api(`/trainings/${t1.id}/content`, { method: 'PATCH', token: TB, body: { revision: 0, content: docOf([slide(1)]) } })).status === 404, 'nor write to it');
  await save(TA, t1.id, docOf([slide(1), q1, q2], { settings }));

  console.log('\nPublishing: the final assessment is a real condition');
  const noQuestion = await create(TA, 'Sans question');
  await save(TA, noQuestion.id, docOf([slide(1)], { settings: { requireFinalAssessment: true } }));
  const refused = await api(`/trainings/${noQuestion.id}/publish`, { method: 'POST', token: TA });
  ok(refused.status >= 400 && refused.status < 500, `a course that requires a final assessment but has no question cannot be published (${refused.status})`);
  ok((await api(`/trainings/${t1.id}/publish`, { method: 'POST', token: TA })).status < 300, 'a course with a required question can');

  console.log('\nThe learner receives no answer and no per-option comment');
  const employee = (await api('/employees', { method: 'POST', token: TA, body: { email: `learner-${stamp}@example.com`, firstName: 'Léa', lastName: 'Test' } })).body;
  const assign = await api('/training-assignments', { method: 'POST', token: TA, body: { trainingId: t1.id, employeeIds: [employee.id], sendEmail: false } });
  const link = assign.body.created[0].path;
  const L = `/public/course/${link.split('/cours/')[1]}`;
  const course = await api(L);
  const text = JSON.stringify(course.body.course);
  ok(course.status === 200 && !text.includes('correctOptionIds') && !text.includes('Bien vu') && !text.includes('Piégé'), 'neither a right answer, an explanation nor an option comment is in what the learner receives');
  const lq = course.body.course.sections[0].items[1];
  ok(lq.hint === 'Regardez l’adresse.' && lq.points === 3 && lq.maxAttempts === 2 && lq.shuffle === true, 'but the hint, points, tries and shuffle are (they are not secrets)');
  ok(course.body.course.settings.navigation === 'free' && course.body.requiredScore === 80, 'the course settings reach the player, and the course\'s own passing score wins');
  const start1 = await api(`${L}/start`, { method: 'POST' });
  ok(start1.status < 300, 'an attempt starts');

  console.log('\nTries, hint, comments and replays');
  const wrong = await api(`${L}/answer`, { method: 'POST', body: { questionId: 'q1', optionIds: ['a'] } });
  ok(wrong.body.final === false && wrong.body.correct === false && wrong.body.attemptsLeft === 1, 'a wrong first try with two allowed leaves one try');
  ok(wrong.body.optionFeedback.a === 'Piégé : lien imité.' && !('correctOptionIds' in wrong.body) && !('explanation' in wrong.body) && !JSON.stringify(wrong.body).includes('Oui : on signale'), 'and reveals neither the right answer, nor the explanation, nor the comment on the right option');
  const resumed = (await api(L)).body.attempt.answered.q1;
  ok(resumed.final === false && resumed.attemptsLeft === 1 && !('correctOptionIds' in resumed), 'a page reload in the middle shows the same open question, still without the answer');
  const [r1, r2] = await Promise.all([1, 2].map(() => api(`${L}/answer`, { method: 'POST', body: { questionId: 'q1', optionIds: ['c'] } })));
  ok(r1.body.attemptsLeft === 0 && r1.body.final === true || r2.body.final === true, 'two simultaneous submissions use exactly one try (no double count)');
  const afterRace = (await api(L)).body.attempt.answered.q1;
  ok(afterRace.final === true && afterRace.tries === 2 && afterRace.correct === false, `the question is settled after exactly two tries (tries ${afterRace.tries})`);
  const again = await api(`${L}/answer`, { method: 'POST', body: { questionId: 'q1', optionIds: ['b'] } });
  ok(again.body.correct === false && again.body.final === true, 'a settled question is never graded again: a late right answer does not change it');
  const q2wrong = await api(`${L}/answer`, { method: 'POST', body: { questionId: 'q2', optionIds: ['a'] } });
  ok(q2wrong.body.final === true && q2wrong.body.correct === false && q2wrong.body.correctOptionIds[0] === 'b', 'a question with one try (the default) is settled and corrected at the first answer');

  console.log('\nScore in points, and the course\'s own passing score');
  const done1 = await api(`${L}/complete`, { method: 'POST' });
  ok(done1.body.score === 0 && done1.body.status === 'RETAKE_REQUIRED' && done1.body.requiredScore === 80, `0 of 4 points, below this course's 80% bar: to be retaken (${done1.body.score}, ${done1.body.status})`);
  await api(`${L}/start`, { method: 'POST' });
  await api(`${L}/answer`, { method: 'POST', body: { questionId: 'q1', optionIds: ['b'] } });
  // q2 is required: finishing without it is refused (audit 2026-12-10 — the player never allowed it, the server now refuses it too).
  const skipped = await api(`${L}/complete`, { method: 'POST' });
  ok(skipped.status === 409 && skipped.body?.code === 'QUESTIONS_UNANSWERED', `finishing with a required question unanswered is refused (${skipped.status})`);
  await api(`${L}/answer`, { method: 'POST', body: { questionId: 'q2', optionIds: ['a'] } });
  const half = await api(`${L}/complete`, { method: 'POST' });
  ok(half.body.score === 75 && half.body.correctCount === 1 && half.body.status === 'RETAKE_REQUIRED', `the 3-point question right, the other wrong: 3 of 4 points = 75%, still under the 80% bar (${half.body.score})`);
  await api(`${L}/start`, { method: 'POST' });
  const ok1 = await api(`${L}/answer`, { method: 'POST', body: { questionId: 'q1', optionIds: ['b'] } });
  ok(ok1.body.final === true && ok1.body.correct === true && !('tries' in ok1.body), 'a right answer at the first try carries no "tries" noise');
  ok(ok1.body.optionFeedback.b === 'Oui : on signale.', 'and the comment on the right option');
  await api(`${L}/answer`, { method: 'POST', body: { questionId: 'q2', optionIds: ['b'] } });
  const full = await api(`${L}/complete`, { method: 'POST' });
  ok(full.body.score === 100 && full.body.status === 'COMPLETED', `everything right: 100%, completed (${full.body.score}, ${full.body.status})`);

  console.log('\nThe certificate can be turned off for a course');
  ok((await fetch(`${API_URL}${L}/certificate.pdf`)).status === 404, 'no certificate for a course whose author turned it off, even once completed');
  const t2 = await create(TA, 'Défaut');
  await save(TA, t2.id, docOf([slide(1), question({ id: 'k1' })]));
  await api(`/trainings/${t2.id}/publish`, { method: 'POST', token: TA });
  const a2 = await api('/training-assignments', { method: 'POST', token: TA, body: { trainingId: t2.id, employeeIds: [employee.id], sendEmail: false } });
  const L2 = `/public/course/${a2.body.created[0].path.split('/cours/')[1]}`;
  await api(`${L2}/start`, { method: 'POST' });
  await api(`${L2}/answer`, { method: 'POST', body: { questionId: 'k1', optionIds: ['a'] } });
  const d2 = await api(`${L2}/complete`, { method: 'POST' });
  ok(d2.body.score === 0 && d2.body.requiredScore === null && d2.body.status === 'COMPLETED', 'a course with no setting of its own behaves exactly as before: the organisation\'s (disabled) bar, a 0% still completes');
  ok((await fetch(`${API_URL}${L2}/certificate.pdf`)).status === 200, 'and has its certificate');

  console.log('\nCallout boxes in a slide\'s rich text');
  const tc = await create(TA, 'Encadrés');
  const callouts = '<blockquote data-callout="info"><p>Info</p></blockquote><blockquote data-callout="warning" onclick="x()"><p>Attention</p></blockquote><blockquote data-callout="tip"><p>Astuce</p></blockquote><blockquote data-callout="evil"><p>Autre</p></blockquote><blockquote><p>Citation</p></blockquote>';
  const savedCallouts = await save(TA, tc.id, docOf([{ ...slide(1), content: callouts }]));
  const storedHtml = savedCallouts.body?.content?.sections?.[0]?.items?.[0]?.content ?? '';
  ok(savedCallouts.status === 200 && ['info', 'warning', 'tip'].every((k) => storedHtml.includes(`data-callout="${k}"`)), `the three box kinds survive sanitising (${savedCallouts.status})`);
  ok(!/data-callout="evil"/.test(storedHtml) && !/onclick/.test(storedHtml), 'an unknown kind and an event handler are stripped');
  ok(storedHtml.includes('<blockquote><p>Citation</p></blockquote>'), 'a plain quote stays a plain quote');

  console.log('\nEngagement: a trace of having taken note');
  const te = await create(TA, 'Charte');
  const eng = { id: 'e1', type: 'ENGAGEMENT', title: 'Charte informatique', statement: 'Je signale tout message suspect.', checkboxLabel: 'Je m’engage.' };
  ok((await save(TA, te.id, docOf([slide(1), { ...eng, statement: ' ' }]))).status === 200, 'a draft with an empty engagement text is saved (drafts are never blocked)');
  ok((await api(`/trainings/${te.id}/publish`, { method: 'POST', token: TA })).status === 400, 'but it cannot be published');
  await save(TA, te.id, docOf([slide(1), eng]));
  ok((await api(`/trainings/${te.id}/publish`, { method: 'POST', token: TA })).status < 300, 'with its text, it can');
  const aE = await api('/training-assignments', { method: 'POST', token: TA, body: { trainingId: te.id, employeeIds: [employee.id], sendEmail: false } });
  const tokenE = aE.body.created[0].path.split('/cours/')[1];
  const LE = `/public/course/${tokenE}`;
  const cE = await api(LE);
  ok(cE.status === 200 && Array.isArray(cE.body.acknowledged) && cE.body.acknowledged.length === 0, 'the player starts with nothing confirmed');
  await api(`${LE}/start`, { method: 'POST' });
  const early = await api(`${LE}/complete`, { method: 'POST' });
  ok(early.status === 409 && /engagement/i.test(early.body?.message ?? ''), `the course cannot be completed before confirming (${early.status}) — enforced by the server, not only the player`);
  ok((await api(`${LE}/acknowledge`, { method: 'POST', body: { itemId: 'nope' } })).status === 400, 'an unknown commitment is refused');
  ok((await api(`${LE}/acknowledge`, { method: 'POST', body: {} })).status === 400, 'an empty request is refused');
  const ack1 = await api(`${LE}/acknowledge`, { method: 'POST', body: { itemId: 'e1' } });
  ok(ack1.status === 200 && ack1.body.itemId === 'e1' && !!ack1.body.acknowledgedAt, 'confirming records it');
  await new Promise((resolve) => setTimeout(resolve, 50));
  const ack2 = await api(`${LE}/acknowledge`, { method: 'POST', body: { itemId: 'e1' } });
  ok(ack2.status === 200 && ack2.body.acknowledgedAt === ack1.body.acknowledgedAt, 'confirming again keeps the first time (idempotent)');
  ok(JSON.stringify((await api(LE)).body.acknowledged) === '["e1"]', 'a reload still shows it confirmed');
  ok((await api(`${LE}/complete`, { method: 'POST' })).status === 200, 'then the course can be completed');
  const report = await api(`/training-reports/courses/${te.id}/acknowledgements`, { token: TA });
  ok(report.status === 200 && report.body.length === 1 && report.body[0].firstName === 'Léa' && report.body[0].itemTitle === 'Charte informatique' && report.body[0].versionNumber >= 1 && report.body[0].unchanged === true, 'the admin sees who confirmed what, when, on which version');
  ok((await api(`/training-reports/courses/${te.id}/acknowledgements`, { token: TB })).body.length === 0, 'another organisation sees nothing of it');
  ok(!JSON.stringify(cE.body).includes('statementDigest'), 'the learner never receives the fingerprint');

  console.log('\nDocuments and videos: private files');
  const API_ORIGIN = API_URL.replace(/\/api\/v1$/, '');
  const PDF = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
  const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(2000, 7)]);
  const upload = (token, trainingId, kind, bytes, name = 'f.bin') => {
    const form = new FormData();
    form.append('file', new Blob([bytes]), name);
    return api(`/trainings/${trainingId}/files${kind === undefined ? '' : `?kind=${kind}`}`, { method: 'POST', token, raw: form });
  };
  const tf = await create(TA, 'Fichiers');
  const pdfUp = await upload(TA, tf.id, 'document', PDF, '../../Charte sécurité.pdf');
  ok(pdfUp.status < 300 && /^[0-9a-f-]{36}$/.test(pdfUp.body?.assetId ?? '') && pdfUp.body.mime === 'application/pdf' && pdfUp.body.name === 'Charte sécurité.pdf' && pdfUp.body.size === PDF.length, `a PDF is uploaded; its name is cleaned of any path (${pdfUp.status})`);
  ok((await upload(TA, tf.id, 'document', Buffer.from('<html><script>alert(1)</script></html>'), 'x.pdf')).status === 400, 'HTML renamed .pdf is refused (the bytes decide)');
  ok((await upload(TA, tf.id, 'document', Buffer.alloc(0), 'x.pdf')).status === 400, 'an empty file is refused');
  ok((await upload(TA, tf.id, 'video', PDF, 'x.mp4')).status === 400, 'a PDF sent as a video is refused');
  ok((await upload(TA, tf.id, 'zip', PDF, 'x.zip')).status === 400 && (await upload(TA, tf.id, undefined, PDF, 'x.pdf')).status === 400, 'an unknown or missing kind is refused');
  const webmUp = await upload(TA, tf.id, 'video', WEBM, 'clip.webm');
  ok(webmUp.status < 300 && webmUp.body.mime === 'video/webm', 'a WebM video is uploaded');
  ok((await upload(TB, tf.id, 'document', PDF, 'x.pdf')).status === 404, 'another organisation cannot upload to this course');

  const grant = await api(`/trainings/${tf.id}/files/${pdfUp.body.assetId}/access`, { token: TA });
  ok(grant.status === 200 && /^\/api\/v1\/public\/course-files\/.+/.test(grant.body?.path ?? ''), 'an editor gets a short-lived address for the file');
  const viaGrant = await fetch(`${API_ORIGIN}${grant.body.path}`);
  const grantBytes = Buffer.from(await viaGrant.arrayBuffer());
  ok(viaGrant.status === 200 && viaGrant.headers.get('content-type') === 'application/pdf' && viaGrant.headers.get('x-content-type-options') === 'nosniff' && grantBytes.equals(PDF), 'the address serves exactly the uploaded bytes, typed and with nosniff');
  ok(/inline/.test(viaGrant.headers.get('content-disposition') ?? '') && /attachment/.test((await fetch(`${API_ORIGIN}${grant.body.path}?download=1`)).headers.get('content-disposition') ?? ''), 'inline by default, attachment on request');
  const grantTok = grant.body.path.split('/').pop();
  const webmGrant = await api(`/trainings/${tf.id}/files/${webmUp.body.assetId}/access`, { token: TA });
  const range = await fetch(`${API_ORIGIN}${webmGrant.body.path}`, { headers: { Range: 'bytes=0-99' } });
  ok(range.status === 206 && (await range.arrayBuffer()).byteLength === 100, 'a video can be read by range (seeking works)');
  ok((await fetch(`${API_ORIGIN}/api/v1/public/course-files/${grantTok.slice(0, -3)}abc`)).status === 404, 'a tampered address opens nothing');
  ok((await api(`/trainings/${tf.id}/files/${pdfUp.body.assetId}/access`, { token: TB })).status === 404, 'another organisation cannot get an address');
  const asSession = await api('/trainings', { token: grantTok });
  ok(asSession.status === 401, `a file address is no session: it cannot be used as a login token (${asSession.status})`);

  const fileDoc = (assetId) => docOf([{ id: 'doc1', type: 'DOCUMENT', title: 'Charte', description: '', assetId, fileName: 'Charte.pdf', fileSize: PDF.length }, { id: 'vid1', type: 'VIDEO', title: 'Clip', description: '', source: 'upload', assetId: webmUp.body.assetId, embedUrl: '', posterUrl: '', captionsAssetId: '', transcript: 'Texte.', mustWatch: true }]);
  ok((await save(TA, tf.id, fileDoc('b5e1b7a4-0000-4000-8000-000000000000'))).status === 200, 'a draft pointing at a file that does not exist is saved');
  const missing = await api(`/trainings/${tf.id}/publish`, { method: 'POST', token: TA });
  ok(missing.status === 400 && /fichier/i.test(missing.body?.message ?? ''), `but cannot be published (${missing.status})`);
  await save(TA, tf.id, fileDoc(pdfUp.body.assetId));
  ok((await api(`/trainings/${tf.id}/publish`, { method: 'POST', token: TA })).status < 300, 'with real files, it is published');
  const stranger = await upload(TA, big.id, 'document', PDF, 'autre.pdf'); // a file of the organisation that THIS course does not use
  const aF = await api('/training-assignments', { method: 'POST', token: TA, body: { trainingId: tf.id, employeeIds: [employee.id], sendEmail: false } });
  const LF = `/public/course/${aF.body.created[0].path.split('/cours/')[1]}`;
  const learnerPdf = await fetch(`${API_ORIGIN}/api/v1${LF}/files/${pdfUp.body.assetId}`);
  ok(learnerPdf.status === 200 && Buffer.from(await learnerPdf.arrayBuffer()).equals(PDF), 'the learner opens the document through their own link');
  ok((await fetch(`${API_ORIGIN}/api/v1${LF}/files/${stranger.body.assetId}`)).status === 404, 'but not another file of the organisation that their course does not use');
  ok((await fetch(`${API_ORIGIN}/api/v1${LF}/files/not-a-uuid`)).status === 404, 'nor a made-up id');
  const otherLink = (await api('/training-assignments', { method: 'POST', token: TB, body: { trainingId: tf.id, employeeIds: [], sendEmail: false } }));
  ok(otherLink.status >= 400, 'another organisation cannot assign this course, hence cannot get a link to its files');
  const lc = (await api(LF)).body.course.sections[0].items;
  ok(lc[0].assetId === pdfUp.body.assetId && lc[1].mustWatch === true, 'the learner\'s copy carries the file ids (not secrets) and the viewing rule');
  const dirOfA = fileURLToPath(new URL(`../storage/course-files/${orgs[0].id}`, import.meta.url));
  ok(existsSync(dirOfA), 'the files are on private storage, outside the public folder');
  ok((await fetch(`${API_ORIGIN}/uploads/course-files/${orgs[0].id}/${pdfUp.body.assetId}`)).status === 404 && (await fetch(`${API_ORIGIN}/course-files/${orgs[0].id}/${pdfUp.body.assetId}`)).status === 404, 'and no static address serves them');
  globalThis.__orgDirsToCheck = [dirOfA];

  console.log('\nOrdering question');
  const tord = await create(TA, 'Ordre');
  const steps = ['Repérer', 'Ne pas cliquer', 'Signaler', 'Supprimer'].map((text, i) => option(`s${i + 1}`, text));
  const ordQ = { id: 'ord', type: 'QUESTION', kind: 'ORDERING', prompt: 'Dans quel ordre ?', description: '', options: steps, correctOptionIds: ['s4'], explanationCorrect: 'Oui.', explanationIncorrect: 'Voici l’ordre.', maxAttempts: 3 };
  const savedOrd = await save(TA, tord.id, docOf([ordQ]));
  ok(savedOrd.status === 200 && JSON.stringify(savedOrd.body.content.sections[0].items[0].correctOptionIds) === '["s1","s2","s3","s4"]', 'the right answer is derived from the order written, whatever the client sent');
  ok((await api(`/trainings/${tord.id}/publish`, { method: 'POST', token: TA })).status < 300, 'an ordering question is published');
  const aO = await api('/training-assignments', { method: 'POST', token: TA, body: { trainingId: tord.id, employeeIds: [employee.id], sendEmail: false } });
  const LO = `/public/course/${aO.body.created[0].path.split('/cours/')[1]}`;
  const cO = await api(LO);
  const sentOrder = cO.body.course.sections[0].items[0].options.map((o) => o.id);
  ok(sentOrder.length === 4 && JSON.stringify(sentOrder) !== '["s1","s2","s3","s4"]' && !JSON.stringify(cO.body.course).includes('correctOptionIds'), 'the learner receives the steps shuffled, never in the right order, and no answer');
  await api(`${LO}/start`, { method: 'POST' });
  const wrongOrd = await api(`${LO}/answer`, { method: 'POST', body: { questionId: 'ord', optionIds: ['s2', 's1', 's3', 's4'] } });
  ok(wrongOrd.body.final === false && wrongOrd.body.attemptsLeft === 2 && !JSON.stringify(wrongOrd.body).includes('s1","s2'), 'a wrong order with a try left reveals nothing of the right one');
  ok((await api(`${LO}/answer`, { method: 'POST', body: { questionId: 'ord', optionIds: ['s1', 's2'] } })).body.final === false, 'an incomplete arrangement counts as wrong, not as an error');
  const rightOrd = await api(`${LO}/answer`, { method: 'POST', body: { questionId: 'ord', optionIds: ['s1', 's2', 's3', 's4'] } });
  ok(rightOrd.body.final === true && rightOrd.body.correct === true && JSON.stringify(rightOrd.body.correctOptionIds) === '["s1","s2","s3","s4"]', 'the right order settles the question and reveals the order');
  ok((await api(`${LO}/complete`, { method: 'POST' })).body.score === 100, 'and scores it');

  console.log('\nDrop-off: where learners stop');
  const tdo = await create(TA, 'Abandons');
  await save(TA, tdo.id, docOf([{ ...slide(1), id: 'p1' }, { ...slide(2), id: 'p2' }, { ...slide(3), id: 'p3' }]));
  await api(`/trainings/${tdo.id}/publish`, { method: 'POST', token: TA });
  const aD = await api('/training-assignments', { method: 'POST', token: TA, body: { trainingId: tdo.id, employeeIds: [employee.id], sendEmail: false } });
  const LD = `/public/course/${aD.body.created[0].path.split('/cours/')[1]}`;
  ok((await api(`${LD}/progress`, { method: 'POST', body: { itemId: 'p1' } })).status === 200, 'noting progress before any attempt is harmless');
  await api(`${LD}/start`, { method: 'POST' });
  await api(`${LD}/progress`, { method: 'POST', body: { itemId: 'p1' } });
  await api(`${LD}/progress`, { method: 'POST', body: { itemId: 'p2' } });
  ok((await api(`${LD}/progress`, { method: 'POST', body: { itemId: 'made-up' } })).status === 200, 'an unknown content is ignored, not an error');
  ok((await api(`${LD}/progress`, { method: 'POST', body: {} })).status === 400, 'an empty request is refused');
  const dropMid = await api(`/training-reports/courses/${tdo.id}/drop-off`, { token: TA });
  ok(dropMid.status === 200 && dropMid.body.started === 1 && dropMid.body.abandoned === 1 && dropMid.body.stoppedAt[0]?.itemId === 'p2' && dropMid.body.stoppedAt[0]?.title === 'Diapo 2', `an unfinished attempt is counted where it stopped (${dropMid.status})`);
  ok(!JSON.stringify(dropMid.body).includes('Léa') && !JSON.stringify(dropMid.body).includes('@'), 'and the report carries no personal data');
  await api(`${LD}/progress`, { method: 'POST', body: { itemId: 'p3' } });
  await api(`${LD}/complete`, { method: 'POST' });
  const dropEnd = await api(`/training-reports/courses/${tdo.id}/drop-off`, { token: TA });
  ok(dropEnd.body.completed === 1 && dropEnd.body.abandoned === 0 && dropEnd.body.completionPercent === 100 && dropEnd.body.stoppedAt.length === 0, 'once completed it is no longer an abandon');
  ok((await api(`${LD}/progress`, { method: 'POST', body: { itemId: 'p1' } })).status === 200 && (await api(`/training-reports/courses/${tdo.id}/drop-off`, { token: TA })).body.abandoned === 0, 'late progress on a finished attempt changes nothing');
  ok((await api(`/training-reports/courses/${tdo.id}/drop-off`, { token: TB })).status === 404, 'another organisation cannot read it');

  console.log('\nIsolation');
  ok((await api(`/training-reports/courses/${t1.id}`, { token: TB })).status === 404, 'another organisation cannot read this course\'s report');
} catch (error) {
  failed += 1;
  console.error('  ✗ crashed:', error);
} finally {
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
      ok((await api(`/admin/organizations/deletion-requests/${org.id}/execute`, { method: 'POST', token: admin.accessToken })).status < 300, `cleanup: ${org.name} erased`);
      for (const dir of globalThis.__orgDirsToCheck ?? []) if (dir.endsWith(org.id)) ok(!existsSync(dir), `cleanup: ${org.name}'s files are erased from the disk too`);
    } else console.error(`!! platform admin login failed — organisation NOT erased: ${org.name} (${org.id})`);
  }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
