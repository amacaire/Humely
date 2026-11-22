import { CourseContentError, effectiveSettings, emptyCourseDocument, validateCourseDocument, validateForPublish, type CourseDocument } from './course-content';

const slide = (over: Partial<{ id: string; title: string; content: string }> = {}) => ({ id: 's1', type: 'SLIDE', title: 'Titre', content: '<p>Corps</p>', ...over });
const question = (over: Record<string, unknown> = {}) => ({
  id: 'q1', type: 'QUESTION', kind: 'SINGLE', prompt: 'Bonne question ?', description: '',
  options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], correctOptionIds: ['a'],
  explanationCorrect: 'Parce que.', explanationIncorrect: 'En fait non.', ...over,
});
const doc = (sections: unknown[], objectives: unknown[] = []): unknown => ({ version: 1, objectives, sections });
const section = (items: unknown[]) => ({ id: 'sec1', title: 'Section', items });

describe('validateCourseDocument — structure', () => {
  it('accepts a well-formed empty document', () => {
    expect(validateCourseDocument(emptyCourseDocument())).toEqual({ version: 1, objectives: [], sections: [] });
  });
  it('accepts a document with a slide and a question', () => {
    const result = validateCourseDocument(doc([section([slide(), question()])]));
    expect(result.sections[0].items).toHaveLength(2);
  });
  it('rejects anything that is not a plain object, or the wrong version', () => {
    for (const bad of [null, undefined, 'x', 42, [], { version: 2, objectives: [], sections: [] }]) {
      expect(() => validateCourseDocument(bad)).toThrow(CourseContentError);
    }
  });
  it('rejects too many sections', () => {
    expect(() => validateCourseDocument(doc(Array.from({ length: 21 }, () => section([]))))).toThrow(CourseContentError);
  });
  it('caps a course as a WHOLE (100 contents), not per section: the studio keeps everything in one section, so the 16th content must be accepted', () => {
    const items = (n: number, prefix = 's') => Array.from({ length: n }, (_, i) => slide({ id: `${prefix}${i}` }));
    expect(validateCourseDocument(doc([section(items(16))])).sections[0].items).toHaveLength(16);
    expect(validateCourseDocument(doc([section(items(100))])).sections[0].items).toHaveLength(100);
    expect(() => validateCourseDocument(doc([section(items(101))]))).toThrow(/100 au plus/);
    // The cap counts every section together.
    expect(() => validateCourseDocument(doc([section(items(60, 'a')), { id: 'sec2', title: 'Suite', items: items(41, 'b') }]))).toThrow(/Trop de contenus/);
  });
  it('caps the objectives list and each objective’s length', () => {
    expect(() => validateCourseDocument(doc([], Array.from({ length: 13 }, () => 'x')))).toThrow(CourseContentError);
    expect(() => validateCourseDocument(doc([], ['a'.repeat(301)]))).toThrow(CourseContentError);
    expect(validateCourseDocument(doc([], ['Reconnaître un lien suspect'])).objectives).toEqual(['Reconnaître un lien suspect']);
  });
});

describe('validateCourseDocument — slide (title + rich text, uLearn-style)', () => {
  it('accepts a title and rich-text content', () => {
    const result = validateCourseDocument(doc([section([slide({ title: 'Bienvenue', content: '<p>Un <b>texte</b> riche.</p>' })])]));
    expect(result.sections[0].items[0]).toEqual({ id: 's1', type: 'SLIDE', title: 'Bienvenue', content: '<p>Un <b>texte</b> riche.</p>' });
  });
  it('accepts the content string as-is at this layer — sanitization (rich-text.ts) happens one layer up, in TrainingService, not here (see the file header)', () => {
    const result = validateCourseDocument(doc([section([slide({ content: '<p>safe</p><script>alert(1)</script>' })])]));
    expect((result.sections[0].items[0] as { content: string }).content).toBe('<p>safe</p><script>alert(1)</script>');
  });
  it('rejects a title over the length cap, but not rich content near its own (much larger) cap', () => {
    expect(() => validateCourseDocument(doc([section([slide({ title: 'x'.repeat(201) })])]))).toThrow(CourseContentError);
    expect(() => validateCourseDocument(doc([section([slide({ content: `<p>${'x'.repeat(19_000)}</p>` })])]))).not.toThrow();
    expect(() => validateCourseDocument(doc([section([slide({ content: 'x'.repeat(20_001) })])]))).toThrow(CourseContentError);
  });
});

describe('validateCourseDocument — pedagogical blocks', () => {
  it('validates key point, security tip, checklist and summary', () => {
    const items = [
      { id: 'k', type: 'KEY_POINT', title: 'À retenir', body: 'B' },
      { id: 't', type: 'SECURITY_TIP', title: 'Conseil', body: 'B' },
      { id: 'c', type: 'CHECKLIST', title: 'Checklist', items: ['Vérifier', 'Signaler'] },
      { id: 'r', type: 'SUMMARY', title: 'Résumé', points: ['Point 1'] },
    ];
    expect(validateCourseDocument(doc([section(items)])).sections[0].items).toHaveLength(4);
  });
  it('keeps the warning tone of a key point, and writes nothing for a plain one (courses saved before it existed are unchanged)', () => {
    const [warning, plain] = validateCourseDocument(doc([section([{ id: 'w', type: 'KEY_POINT', title: 'Attention', body: 'B', tone: 'warning' }, { id: 'p', type: 'KEY_POINT', title: 'À retenir', body: 'B' }])])).sections[0].items;
    expect(warning).toEqual({ id: 'w', type: 'KEY_POINT', title: 'Attention', body: 'B', tone: 'warning' });
    expect(plain).toEqual({ id: 'p', type: 'KEY_POINT', title: 'À retenir', body: 'B' });
    expect('tone' in plain).toBe(false);
  });
  it('ignores any other tone instead of storing it', () => {
    const [item] = validateCourseDocument(doc([section([{ id: 'k', type: 'KEY_POINT', title: 'T', body: 'B', tone: 'danger' }])])).sections[0].items;
    expect('tone' in item).toBe(false);
  });
  it('rejects a checklist/summary with too many lines', () => {
    expect(() => validateCourseDocument(doc([section([{ id: 'c', type: 'CHECKLIST', title: 'x', items: Array.from({ length: 13 }, () => 'x') }])]))).toThrow(CourseContentError);
  });
  it('rejects an unknown item type outright (never silently dropped)', () => {
    expect(() => validateCourseDocument(doc([section([{ id: 'x', type: 'HOTSPOT' }])]))).toThrow(CourseContentError);
  });
});

const hotspotZone = (over: Partial<{ id: string; text: string; field: string; clickable: boolean; suspicious: boolean; label: string; explanation: string }> = {}) => ({
  id: 'z1', text: 'De : rh@exemple-suspect.com', clickable: true, suspicious: true, label: 'Expéditeur', explanation: 'Domaine inhabituel.', ...over,
});

describe('validateCourseDocument — email hotspot', () => {
  it('validates a well-formed email hotspot, defaulting clickable/suspicious/mode when omitted', () => {
    const result = validateCourseDocument(doc([section([{ id: 'h', type: 'EMAIL_HOTSPOT', title: 'Analysez cet email', instruction: 'Cliquez sur les éléments suspects.', zones: [hotspotZone({ field: 'sender' }), { id: 'z2', text: 'Bonjour,' }] }])]));
    const item = result.sections[0].items[0] as { mode: string; zones: Array<{ field?: string; clickable: boolean; suspicious: boolean }> };
    expect(item.mode).toBe('explore');
    expect(item.zones).toHaveLength(2);
    expect(item.zones[0].field).toBe('sender');
    expect(item.zones[1]).toMatchObject({ clickable: true, suspicious: false, label: '', explanation: '' });
    expect(item.zones[1].field).toBeUndefined();
  });
  it('accepts an explicit tour mode and ignores an unknown field value', () => {
    const result = validateCourseDocument(doc([section([{ id: 'h', type: 'EMAIL_HOTSPOT', title: 'x', mode: 'tour', zones: [hotspotZone({ field: 'nonsense' })] }])]));
    const item = result.sections[0].items[0] as { mode: string; zones: Array<{ field?: string }> };
    expect(item.mode).toBe('tour');
    expect(item.zones[0].field).toBeUndefined();
  });
  it('rejects too many zones, duplicate zone ids, or an empty zone text', () => {
    expect(() => validateCourseDocument(doc([section([{ id: 'h', type: 'EMAIL_HOTSPOT', title: 'x', zones: Array.from({ length: 13 }, (_, i) => hotspotZone({ id: `z${i}` })) }])]))).toThrow(CourseContentError);
    expect(() => validateCourseDocument(doc([section([{ id: 'h', type: 'EMAIL_HOTSPOT', title: 'x', zones: [hotspotZone({ id: 'dup' }), hotspotZone({ id: 'dup' })] }])]))).toThrow(CourseContentError);
    expect(() => validateCourseDocument(doc([section([{ id: 'h', type: 'EMAIL_HOTSPOT', title: 'x', zones: [hotspotZone({ text: '' })] }])]))).toThrow(CourseContentError);
  });
});

const inboxEmail = (over: Record<string, unknown> = {}) => ({
  id: 'e1', fromName: 'Camille', fromEmail: 'camille@exemple.com', subject: 'Sujet', preview: 'Aperçu', date: 'Hier',
  body: 'Bonjour,\n\nMerci.', attachments: [], links: [], isFraudulent: false, explanation: 'Rien de suspect.', ...over,
});

describe('validateCourseDocument — inbox investigation', () => {
  it('validates a well-formed inbox with attachments and links, defaulting booleans when omitted', () => {
    const result = validateCourseDocument(doc([section([{
      id: 'inbox', type: 'INBOX_INVESTIGATION', title: 'Votre boîte mail', instruction: 'Trouvez le piège.',
      debriefReflex: 'Vérifiez toujours.',
      emails: [
        inboxEmail({ id: 'e1', attachments: [{ id: 'a1', name: 'facture.pdf', kind: 'pdf', preview: '120€' }], links: [{ id: 'l1', text: 'Voir', displayUrl: 'exemple.com' }] }),
        inboxEmail({ id: 'e2', isFraudulent: true }),
      ],
    }])]));
    const item = result.sections[0].items[0] as { emails: Array<{ attachments: Array<{ kind: string }>; links: Array<{ suspicious: boolean }>; isFraudulent: boolean }> };
    expect(item.emails).toHaveLength(2);
    expect(item.emails[0].attachments[0].kind).toBe('pdf');
    expect(item.emails[0].links[0].suspicious).toBe(false);
    expect(item.emails[1].isFraudulent).toBe(true);
  });
  it('defaults an unknown attachment kind to doc', () => {
    const result = validateCourseDocument(doc([section([{ id: 'inbox', type: 'INBOX_INVESTIGATION', title: 'x', emails: [inboxEmail({ attachments: [{ id: 'a1', name: 'x', kind: 'nonsense', preview: '' }] })] }])]));
    const item = result.sections[0].items[0] as { emails: Array<{ attachments: Array<{ kind: string }> }> };
    expect(item.emails[0].attachments[0].kind).toBe('doc');
  });
  it('rejects too many emails or duplicate email ids', () => {
    expect(() => validateCourseDocument(doc([section([{ id: 'inbox', type: 'INBOX_INVESTIGATION', title: 'x', emails: Array.from({ length: 9 }, (_, i) => inboxEmail({ id: `e${i}` })) }])]))).toThrow(CourseContentError);
    expect(() => validateCourseDocument(doc([section([{ id: 'inbox', type: 'INBOX_INVESTIGATION', title: 'x', emails: [inboxEmail({ id: 'dup' }), inboxEmail({ id: 'dup' })] }])]))).toThrow(CourseContentError);
  });
});

describe('validateCourseDocument — questions', () => {
  it('accepts SINGLE with exactly one correct answer', () => {
    expect(validateCourseDocument(doc([section([question()])])).sections[0].items[0]).toMatchObject({ kind: 'SINGLE', correctOptionIds: ['a'] });
  });
  it('accepts an incomplete draft question (blank prompt, blank answers, no correct answer yet) — autosave must not fail', () => {
    const blank = question({ prompt: '', options: [{ id: 'a', text: '' }, { id: 'b', text: '' }], correctOptionIds: [], explanationCorrect: '', explanationIncorrect: '' });
    expect(() => validateCourseDocument(doc([section([blank])]))).not.toThrow();
  });
  it('rejects SINGLE with two correct answers', () => {
    expect(() => validateCourseDocument(doc([section([question({ correctOptionIds: ['a', 'b'] })])]))).toThrow(CourseContentError);
  });
  it('accepts MULTIPLE with zero, one or several correct answers', () => {
    const opts = { options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }, { id: 'c', text: 'C' }] };
    expect(() => validateCourseDocument(doc([section([question({ kind: 'MULTIPLE', ...opts, correctOptionIds: ['a', 'c'] })])]))).not.toThrow();
    expect(() => validateCourseDocument(doc([section([question({ kind: 'MULTIPLE', ...opts, correctOptionIds: [] })])]))).not.toThrow();
  });
  it('TRUE_FALSE always has exactly the Vrai/Faux pair, ignoring any supplied options', () => {
    const result = validateCourseDocument(doc([section([question({ kind: 'TRUE_FALSE', correctOptionIds: ['true'], options: [{ id: 'z', text: 'ignored' }] })])]));
    expect(result.sections[0].items[0]).toMatchObject({ kind: 'TRUE_FALSE', options: [{ id: 'true', text: 'Vrai' }, { id: 'false', text: 'Faux' }] });
  });
  it('rejects a correct-answer id that is not one of the options (no dangling reference)', () => {
    expect(() => validateCourseDocument(doc([section([question({ correctOptionIds: ['nope'] })])]))).toThrow(CourseContentError);
  });
  it('rejects fewer than 2 or more than 6 options for SINGLE/MULTIPLE', () => {
    expect(() => validateCourseDocument(doc([section([question({ options: [{ id: 'a', text: 'A' }], correctOptionIds: ['a'] })])]))).toThrow(CourseContentError);
    const seven = Array.from({ length: 7 }, (_, i) => ({ id: `o${i}`, text: `O${i}` }));
    expect(() => validateCourseDocument(doc([section([question({ options: seven, correctOptionIds: ['o0'] })])]))).toThrow(CourseContentError);
  });
  it('rejects duplicate option ids', () => {
    expect(() => validateCourseDocument(doc([section([question({ options: [{ id: 'a', text: 'A' }, { id: 'a', text: 'A2' }] })])]))).toThrow(CourseContentError);
  });
  it('rejects an unknown question kind', () => {
    expect(() => validateCourseDocument(doc([section([question({ kind: 'RANKING' })])]))).toThrow(CourseContentError);
  });
});

describe('security: plain-text fields (title, prompt, explanations, checklist/summary lines) store XSS-shaped input inert', () => {
  const payloads = ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '<a href="javascript:alert(1)">click</a>', 'javascript:alert(document.cookie)'];
  it('accepts XSS-shaped strings in plain-text fields as literal text (never interpreted — only the slide’s content field is HTML at all)', () => {
    for (const payload of payloads) {
      const result = validateCourseDocument(doc([section([{ id: 'k', type: 'KEY_POINT', title: payload, body: payload }])]));
      expect(result.sections[0].items[0]).toMatchObject({ title: payload, body: payload });
    }
  });
});

describe('validateForPublish — incomplete questions block publishing', () => {
  it('blocks a question with no prompt, an empty answer or no correct answer', () => {
    const blank = question({ prompt: '', options: [{ id: 'a', text: '' }, { id: 'b', text: 'B' }], correctOptionIds: [] });
    const result = validateForPublish({ version: 1, objectives: [], sections: [section([blank]) as CourseDocument['sections'][number]] });
    expect(result.blocking).toEqual(['Une question n’a pas d’intitulé.', 'Une question a une réponse sans texte.', 'Une question n’a pas de bonne réponse définie.']);
  });
});

describe('validateForPublish — a checklist, never a score', () => {
  const baseline: CourseDocument = { version: 1, objectives: ['Objectif'], sections: [section([slide(), question()]) as CourseDocument['sections'][number]] };

  it('blocks only when there is truly nothing to publish', () => {
    expect(validateForPublish(emptyCourseDocument()).blocking).toEqual(['Ajoutez au moins un contenu à votre formation.']);
    expect(validateForPublish({ version: 1, objectives: [], sections: [section([]) as CourseDocument['sections'][number]] }).blocking.length).toBe(1);
  });
  it('never blocks on missing objectives, missing questions or missing feedback — those are warnings', () => {
    expect(validateForPublish(baseline).blocking).toEqual([]);
  });
  it('warns (does not block) when there is content but no objectives and no question', () => {
    const doc2: CourseDocument = { version: 1, objectives: [], sections: [section([slide()]) as CourseDocument['sections'][number]] };
    const result = validateForPublish(doc2);
    expect(result.blocking).toEqual([]);
    expect(result.warnings).toContain('Aucun objectif pédagogique défini.');
    expect(result.warnings).toContain('Aucune question interactive : envisagez d’ajouter un QCM.');
  });
  it('warns about a question with no feedback, without blocking', () => {
    const withGaps: CourseDocument = { version: 1, objectives: ['x'], sections: [section([slide(), question({ explanationCorrect: '', explanationIncorrect: '' })]) as CourseDocument['sections'][number]] };
    const result = validateForPublish(withGaps);
    expect(result.blocking).toEqual([]);
    expect(result.warnings).toContain('Une question n’a pas d’explication de feedback complète.');
  });
  it('has zero warnings for a genuinely complete course', () => {
    expect(validateForPublish(baseline)).toEqual({ blocking: [], warnings: [], suggestions: [] });
  });
});

describe('validateForPublish — email hotspot', () => {
  it('blocks an email with no clickable zone at all', () => {
    const noClick: CourseDocument = { version: 1, objectives: ['x'], sections: [section([{ id: 'h', type: 'EMAIL_HOTSPOT', title: 'x', instruction: '', zones: [{ id: 'z', text: 'Bonjour,', clickable: false, suspicious: false, label: '', explanation: '' }] }]) as CourseDocument['sections'][number]] };
    expect(validateForPublish(noClick).blocking).toContain('Un email à analyser n’a aucune zone cliquable.');
  });
  it('warns, without blocking, when no zone is actually marked suspicious', () => {
    const noSuspect: CourseDocument = { version: 1, objectives: ['x'], sections: [section([{ id: 'h', type: 'EMAIL_HOTSPOT', title: 'x', instruction: '', zones: [{ id: 'z', text: 'De : rh@exemple.fr', clickable: true, suspicious: false, label: '', explanation: '' }] }]) as CourseDocument['sections'][number]] };
    const result = validateForPublish(noSuspect);
    expect(result.blocking).toEqual([]);
    expect(result.warnings).toContain('Un email à analyser n’a aucun indice suspect défini.');
  });
});

describe('validateForPublish — inbox investigation', () => {
  it('blocks fewer than 2 emails, and anything other than exactly one fraudulent email', () => {
    const tooFew: CourseDocument = { version: 1, objectives: ['x'], sections: [section([{ id: 'inbox', type: 'INBOX_INVESTIGATION', title: 'x', instruction: '', debriefReflex: '', emails: [inboxEmail({ isFraudulent: true })] }]) as CourseDocument['sections'][number]] };
    expect(validateForPublish(tooFew).blocking).toContain('Une enquête boîte mail doit contenir au moins 2 emails.');

    const noneFraudulent: CourseDocument = { version: 1, objectives: ['x'], sections: [section([{ id: 'inbox', type: 'INBOX_INVESTIGATION', title: 'x', instruction: '', debriefReflex: '', emails: [inboxEmail({ id: 'e1' }), inboxEmail({ id: 'e2' })] }]) as CourseDocument['sections'][number]] };
    expect(validateForPublish(noneFraudulent).blocking).toContain('Une enquête boîte mail doit avoir exactement un email frauduleux.');

    const twoFraudulent: CourseDocument = { version: 1, objectives: ['x'], sections: [section([{ id: 'inbox', type: 'INBOX_INVESTIGATION', title: 'x', instruction: '', debriefReflex: '', emails: [inboxEmail({ id: 'e1', isFraudulent: true }), inboxEmail({ id: 'e2', isFraudulent: true })] }]) as CourseDocument['sections'][number]] };
    expect(validateForPublish(twoFraudulent).blocking).toContain('Une enquête boîte mail doit avoir exactement un email frauduleux.');
  });
  it('accepts exactly one fraudulent email among at least two, with no blocking issue', () => {
    const ok: CourseDocument = { version: 1, objectives: ['x'], sections: [section([{ id: 'inbox', type: 'INBOX_INVESTIGATION', title: 'x', instruction: '', debriefReflex: '', emails: [inboxEmail({ id: 'e1' }), inboxEmail({ id: 'e2', isFraudulent: true })] }]) as CourseDocument['sections'][number]] };
    expect(validateForPublish(ok).blocking).toEqual([]);
  });
});

describe('SCENARIO — branching decision scenario', () => {
  const choice = (over: Record<string, unknown> = {}) => ({ id: 'c1', text: 'Je rappelle sur le numéro connu.', feedback: 'Bon réflexe.', outcome: 'success', ...over });
  const step = (over: Record<string, unknown> = {}) => ({ id: 'st1', channel: 'phone', speaker: 'Appel entrant', situation: 'Le téléphone sonne.', prompt: 'Que faites-vous ?', choices: [choice(), choice({ id: 'c2', text: 'Je paie.', outcome: 'fail' })], ...over });
  const scenario = (over: Record<string, unknown> = {}) => ({ id: 'sc', type: 'SCENARIO', title: 'Le rappel', context: 'Vendredi, 17 h.', steps: [step()], debrief: 'On vérifie.', ...over });
  const asDoc = (item: unknown) => validateCourseDocument(doc([section([item])], ['x']));

  it('accepts a well-formed scenario and keeps it as authored', () => {
    const result = asDoc(scenario()).sections[0].items[0];
    expect(result).toMatchObject({ type: 'SCENARIO', title: 'Le rappel', steps: [{ id: 'st1', channel: 'phone', choices: [{ outcome: 'success' }, { outcome: 'fail' }] }] });
    expect(validateForPublish(asDoc(scenario())).blocking).toEqual([]);
  });
  it('falls back to safe defaults for an unknown channel or outcome, and drops a target left on a non-continue choice', () => {
    const result = asDoc(scenario({ steps: [step({ channel: 'fax', choices: [choice({ outcome: 'nonsense', nextStepId: 'st1' }), choice({ id: 'c2', outcome: 'success' })] })] })).sections[0].items[0] as { steps: Array<{ channel: string; choices: Array<{ outcome: string; nextStepId?: string }> }> };
    expect(result.steps[0].channel).toBe('note');
    expect(result.steps[0].choices[0]).toEqual(expect.objectContaining({ outcome: 'retry' }));
    expect(result.steps[0].choices[0].nextStepId).toBeUndefined();
  });
  it('rejects too many steps or choices, and duplicate ids', () => {
    expect(() => asDoc(scenario({ steps: Array.from({ length: 9 }, (_, i) => step({ id: `st${i}` })) }))).toThrow(CourseContentError);
    expect(() => asDoc(scenario({ steps: [step({ choices: Array.from({ length: 5 }, (_, i) => choice({ id: `c${i}` })) })] }))).toThrow(CourseContentError);
    expect(() => asDoc(scenario({ steps: [step(), step()] }))).toThrow(CourseContentError);
    expect(() => asDoc(scenario({ steps: [step({ choices: [choice(), choice()] })] }))).toThrow(CourseContentError);
  });
  it('accepts an incomplete draft but blocks its publication with a precise reason', () => {
    const blocking = (item: unknown) => validateForPublish(asDoc(item)).blocking;
    expect(blocking(scenario({ steps: [] }))).toContain('Un scénario n’a aucune étape.');
    expect(blocking(scenario({ steps: [step({ choices: [choice()] })] }))).toContain('Chaque étape d’un scénario doit proposer au moins 2 choix.');
    expect(blocking(scenario({ steps: [step({ choices: [choice({ outcome: 'continue', nextStepId: 'nowhere' }), choice({ id: 'c2', outcome: 'fail' })] })] }))).toEqual(expect.arrayContaining(['Un choix « continuer » d’un scénario ne mène à aucune autre étape.', 'Un scénario doit avoir au moins une issue réussie.']));
    expect(blocking(scenario({ steps: [step({ prompt: '' })] }))).toContain('Une étape de scénario n’a pas de situation ou de question.');
  });
  it('accepts a continue choice that leads to another existing step', () => {
    const twoSteps = scenario({ steps: [step({ choices: [choice({ outcome: 'continue', nextStepId: 'st2' }), choice({ id: 'c2', outcome: 'fail' })] }), step({ id: 'st2' })] });
    expect(validateForPublish(asDoc(twoSteps)).blocking).toEqual([]);
  });
});

describe('ASSOCIATION — elements to link', () => {
  const pair = (over: Record<string, unknown> = {}) => ({ id: 'p1', left: 'Hameçonnage', right: 'Message qui imite un tiers de confiance', ...over });
  const linking = (over: Record<string, unknown> = {}) => ({
    id: 'a1', type: 'ASSOCIATION', title: 'Reliez les notions', instruction: 'Reliez chaque terme à sa définition.', debrief: '',
    pairs: [pair(), pair({ id: 'p2', left: 'Rançongiciel', right: 'Logiciel qui chiffre vos fichiers contre une rançon' })], ...over,
  });
  const linkingDoc = (over: Record<string, unknown> = {}): CourseDocument => validateCourseDocument(doc([section([slide(), linking(over)])]));
  const blocking = (over: Record<string, unknown> = {}) => validateForPublish(linkingDoc(over)).blocking;

  it('stores well-formed elements to link as given', () => {
    const item = linkingDoc().sections[0].items[1];
    expect(item).toMatchObject({ type: 'ASSOCIATION', title: 'Reliez les notions' });
    expect((item as { pairs: unknown[] }).pairs).toHaveLength(2);
  });
  it('refuses duplicate pair ids, more than 8 pairs and a text that is too long', () => {
    expect(() => linkingDoc({ pairs: [pair(), pair()] })).toThrow(CourseContentError);
    expect(() => linkingDoc({ pairs: Array.from({ length: 9 }, (_, i) => pair({ id: `p${i}`, left: `L${i}`, right: `R${i}` })) })).toThrow(CourseContentError);
    expect(() => linkingDoc({ pairs: [pair({ left: 'x'.repeat(161) }), pair({ id: 'p2' })] })).toThrow(CourseContentError);
  });
  it('lets a draft in progress be saved (empty) but not published', () => {
    expect(blocking({ pairs: [] })).toEqual(expect.arrayContaining([expect.stringContaining('au moins 2 paires')]));
    expect(blocking({ pairs: [pair({ left: '' }), pair({ id: 'p2', left: 'B', right: 'C' })] })).toEqual(expect.arrayContaining([expect.stringContaining('côté sans texte')]));
  });
  it('blocks the same text twice on one side (the learner could not tell which is meant)', () => {
    expect(blocking({ pairs: [pair(), pair({ id: 'p2', right: 'Autre définition' })] })).toEqual(expect.arrayContaining([expect.stringContaining('deux éléments identiques')]));
    expect(blocking({ pairs: [pair({ right: ' Même ' }), pair({ id: 'p2', left: 'Autre', right: 'même' })] })).toEqual(expect.arrayContaining([expect.stringContaining('deux éléments identiques')]));
  });
  it('publishes a complete exercise, and only warns when it has no title', () => {
    expect(blocking()).toEqual([]);
    expect(validateForPublish(linkingDoc({ title: '' })).warnings).toEqual(expect.arrayContaining([expect.stringContaining('pas de titre')]));
  });
});

describe('MATCHING_GAME — association game', () => {
  const mech = (over: Record<string, unknown> = {}) => ({ id: 'm1', label: 'Urgence artificielle', definition: 'Une contrainte de temps.', reflex: 'Prendre du recul.', icon: 'clock', tone: 'rose', ...over });
  const card = (over: Record<string, unknown> = {}) => ({ id: 'c1', text: 'Avant 16 h.', source: 'E-mail', mechanismId: 'm1', explanation: 'Une contrainte de temps.', ...over });
  const game = (over: Record<string, unknown> = {}) => ({
    id: 'g1', type: 'MATCHING_GAME', title: 'Dans la tête du fraudeur', subtitle: 'Décodez', intro: 'Reliez.', rules: ['Une règle'], debrief: '',
    mechanisms: [mech(), mech({ id: 'm2', label: 'Confidentialité', icon: 'lock', tone: 'indigo' })],
    cards: [card(), card({ id: 'c2', text: 'N’en parlez à personne.', mechanismId: 'm2' })], ...over,
  });
  const gameDoc = (over: Record<string, unknown> = {}): CourseDocument => validateCourseDocument(doc([section([slide(), game(over)])]));
  const blocking = (over: Record<string, unknown> = {}) => validateForPublish(gameDoc(over)).blocking;

  it('stores a well-formed game as given', () => {
    const item = gameDoc().sections[0].items[1];
    expect(item).toMatchObject({ type: 'MATCHING_GAME', title: 'Dans la tête du fraudeur' });
    expect((item as { cards: unknown[] }).cards).toHaveLength(2);
  });
  it('falls back to a neutral icon and tone when given an unknown one, instead of storing it', () => {
    const item = gameDoc({ mechanisms: [mech({ icon: 'javascript:alert(1)', tone: 'neon' }), mech({ id: 'm2' })] }).sections[0].items[1] as { mechanisms: Array<{ icon: string; tone: string }> };
    expect(item.mechanisms[0]).toMatchObject({ icon: 'alert', tone: 'slate' });
  });
  it('refuses duplicate ids and oversized lists', () => {
    expect(() => gameDoc({ mechanisms: [mech(), mech()] })).toThrow(CourseContentError);
    expect(() => gameDoc({ cards: [card(), card()] })).toThrow(CourseContentError);
    expect(() => gameDoc({ cards: Array.from({ length: 17 }, (_, i) => card({ id: `c${i}` })) })).toThrow(CourseContentError);
    expect(() => gameDoc({ mechanisms: Array.from({ length: 11 }, (_, i) => mech({ id: `m${i}` })) })).toThrow(CourseContentError);
  });
  it('lets a draft in progress be saved (an empty game) but not published', () => {
    expect(blocking({ mechanisms: [], cards: [] })).toEqual(expect.arrayContaining([expect.stringContaining('au moins 2 mécanismes'), expect.stringContaining('aucune carte')]));
  });
  it('publishes a complete game', () => {
    expect(blocking()).toEqual([]);
  });
  it('blocks a card pointing at a mechanism that does not exist, and a mechanism no card uses', () => {
    expect(blocking({ cards: [card({ mechanismId: 'ghost' }), card({ id: 'c2', mechanismId: 'm2' })] })).toEqual(expect.arrayContaining([expect.stringContaining('reliée à aucun mécanisme existant')]));
    expect(blocking({ cards: [card()] })).toEqual(expect.arrayContaining([expect.stringContaining('ne correspond à aucune carte')]));
  });
  it('blocks empty labels and extracts, and only warns about a missing explanation', () => {
    expect(blocking({ mechanisms: [mech({ label: ' ' }), mech({ id: 'm2' })] })).toEqual(expect.arrayContaining([expect.stringContaining('n’a pas de nom')]));
    expect(blocking({ cards: [card({ text: '' }), card({ id: 'c2', mechanismId: 'm2' })] })).toEqual(expect.arrayContaining([expect.stringContaining('n’a pas de texte')]));
    const noExplanation = validateForPublish(gameDoc({ cards: [card({ explanation: '' }), card({ id: 'c2', mechanismId: 'm2' })] }));
    expect(noExplanation.blocking).toEqual([]);
    expect(noExplanation.warnings.join(' ')).toContain('pas d’explication');
  });
  it('keeps XSS-shaped text inert as plain text', () => {
    const item = gameDoc({ title: '<img src=x onerror=alert(1)>' }).sections[0].items[1] as { title: string };
    expect(item.title).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('PASSWORD_SIMULATOR — password strength simulator', () => {
  const simulator = (over: Record<string, unknown> = {}) => ({ id: 'sim1', type: 'PASSWORD_SIMULATOR', title: 'Testez', intro: 'Essayez.', debrief: 'À retenir.', ...over });
  const simDoc = (over: Record<string, unknown> = {}): CourseDocument => validateCourseDocument(doc([section([slide(), simulator(over)])]));

  it('stores the texts around the simulator, and nothing else', () => {
    const item = simDoc({ password: 'hunter2', results: [1, 2, 3], analysis: { level: 'STRONG' } }).sections[0].items[1];
    expect(item).toEqual({ id: 'sim1', type: 'PASSWORD_SIMULATOR', title: 'Testez', intro: 'Essayez.', debrief: 'À retenir.' });
    expect(JSON.stringify(item)).not.toContain('hunter2');
  });
  it('accepts an empty one (a draft in progress) and publishes it without blocking', () => {
    const document = simDoc({ title: '', intro: '', debrief: '' });
    expect(document.sections[0].items[1]).toMatchObject({ type: 'PASSWORD_SIMULATOR', title: '', intro: '', debrief: '' });
    expect(validateForPublish(document).blocking).toEqual([]);
  });
  it('refuses a text that is too long', () => {
    expect(() => simDoc({ title: 'x'.repeat(201) })).toThrow(CourseContentError);
    expect(() => simDoc({ intro: 'x'.repeat(2001) })).toThrow(CourseContentError);
  });
  it('keeps XSS-shaped text inert as plain text', () => {
    const item = simDoc({ intro: '<img src=x onerror=alert(1)>' }).sections[0].items[1] as { intro: string };
    expect(item.intro).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('quiz settings (hint, points, difficulty, tries, shuffle, required, per-option feedback)', () => {
  const one = (over: Record<string, unknown>) => validateCourseDocument(doc([section([question(over)])])).sections[0].items[0] as Record<string, unknown>;

  it('keeps nothing for a question that never used them: it serialises exactly as before', () => {
    const plain = one({});
    for (const key of ['hint', 'points', 'difficulty', 'maxAttempts', 'shuffle', 'required', 'optionFeedback']) expect(plain).not.toHaveProperty(key);
    expect(one({ points: 1, maxAttempts: 1, shuffle: false, required: true, hint: '', optionFeedback: {} })).toEqual(plain);
  });
  it('keeps what differs from the default', () => {
    expect(one({ hint: 'Indice', points: 5, difficulty: 'HARD', maxAttempts: 3, shuffle: true, required: false, optionFeedback: { a: 'Oui', b: '  ' } })).toMatchObject({
      hint: 'Indice', points: 5, difficulty: 'HARD', maxAttempts: 3, shuffle: true, required: false, optionFeedback: { a: 'Oui' },
    });
  });
  it('refuses a value out of range or of the wrong kind', () => {
    for (const bad of [{ points: 0 }, { points: 11 }, { points: 1.5 }, { points: '3' }, { maxAttempts: 0 }, { maxAttempts: 4 }, { difficulty: 'IMPOSSIBLE' }, { hint: 'x'.repeat(501) }]) {
      expect(() => one(bad)).toThrow(CourseContentError);
    }
  });
  it('refuses a comment on an option the question does not have, and an over-long comment', () => {
    expect(() => one({ optionFeedback: { zzz: 'x' } })).toThrow(/réponse inconnue/);
    expect(() => one({ optionFeedback: { a: 'x'.repeat(501) } })).toThrow(CourseContentError);
    expect(() => one({ optionFeedback: 'x' })).toThrow(CourseContentError);
  });
  it('never shuffles a true/false question', () => {
    expect(one({ kind: 'TRUE_FALSE', options: [], correctOptionIds: ['true'], shuffle: true })).not.toHaveProperty('shuffle');
  });
});

describe('course settings', () => {
  const withSettings = (settings: unknown) => validateCourseDocument({ ...(doc([section([slide()])]) as object), settings });

  it('has none, and reads as the defaults, for a course written before they existed', () => {
    expect(validateCourseDocument(doc([section([slide()])]))).not.toHaveProperty('settings');
    expect(effectiveSettings(validateCourseDocument(doc([])))).toEqual({ navigation: 'linear', allowBack: true, passingScore: null, requireFinalAssessment: false, certificate: true });
  });
  it('stores only what differs from the default', () => {
    expect(withSettings({ navigation: 'linear', allowBack: true, requireFinalAssessment: false, certificate: true })).not.toHaveProperty('settings');
    expect(withSettings({ navigation: 'free', allowBack: false, passingScore: 70, requireFinalAssessment: true, certificate: false }).settings).toEqual({ navigation: 'free', allowBack: false, passingScore: 70, requireFinalAssessment: true, certificate: false });
    expect(effectiveSettings(withSettings({ passingScore: 80 }))).toMatchObject({ passingScore: 80, navigation: 'linear' });
  });
  it('refuses invalid values', () => {
    for (const bad of [{ navigation: 'chaos' }, { allowBack: 'no' }, { passingScore: 0 }, { passingScore: 101 }, { passingScore: 70.5 }, { certificate: 1 }, 'x', []]) {
      expect(() => withSettings(bad)).toThrow(CourseContentError);
    }
  });
  it('makes the final assessment a publish condition: a scored question must exist, and not every question may be optional', () => {
    const required = (items: unknown[]) => validateCourseDocument({ ...(doc([section(items)]) as object), settings: { requireFinalAssessment: true } });
    expect(validateForPublish(required([slide()])).blocking.join(' ')).toMatch(/évaluation finale est obligatoire.*aucune question/);
    expect(validateForPublish(required([slide(), question({ required: false })])).blocking.join(' ')).toMatch(/au moins une question doit être obligatoire/);
    expect(validateForPublish(required([slide(), question()])).blocking).toEqual([]);
    // Off by default: a course with no question is still publishable (a warning only), as before.
    expect(validateForPublish(validateCourseDocument(doc([section([slide()])]))).blocking).toEqual([]);
  });
});

describe('ENGAGEMENT item', () => {
  const doc = (items: unknown[]) => ({ version: 1, objectives: [], sections: [{ id: 's', title: '', items }] });
  const engagement = { id: 'e1', type: 'ENGAGEMENT', title: 'Charte', statement: 'Je m’engage à signaler.', checkboxLabel: 'Je m’engage.' };

  it('is accepted and kept as is', () => {
    expect(validateCourseDocument(doc([engagement])).sections[0].items[0]).toEqual(engagement);
  });
  it('tolerates missing optional texts (defaults to empty strings)', () => {
    expect(validateCourseDocument(doc([{ id: 'e1', type: 'ENGAGEMENT', statement: 'x' }])).sections[0].items[0]).toEqual({ id: 'e1', type: 'ENGAGEMENT', title: '', statement: 'x', checkboxLabel: '' });
  });
  it('rejects a text that is not a string or is too long', () => {
    expect(() => validateCourseDocument(doc([{ ...engagement, statement: 5 }]))).toThrow();
    expect(() => validateCourseDocument(doc([{ ...engagement, checkboxLabel: 'x'.repeat(201) }]))).toThrow();
  });
  it('blocks publication without a statement, only warns without a title', () => {
    const noText = validateForPublish(validateCourseDocument(doc([{ ...engagement, statement: ' ' }])));
    expect(noText.blocking.join(' ')).toMatch(/Un engagement n’a pas de texte/);
    const noTitle = validateForPublish(validateCourseDocument(doc([{ ...engagement, title: '' }])));
    expect(noTitle.blocking).toEqual([]);
    expect(noTitle.warnings.join(' ')).toMatch(/pas de titre/);
  });
});

describe('DOCUMENT and VIDEO items', () => {
  const doc = (items: unknown[]) => ({ version: 1, objectives: [], sections: [{ id: 's', title: '', items }] });
  const A = '11111111-1111-4111-8111-111111111111';
  const document = { id: 'd1', type: 'DOCUMENT', title: 'Charte', description: 'À lire', assetId: A, fileName: 'charte.pdf', fileSize: 1234 };
  const video = { id: 'v1', type: 'VIDEO', title: 'Intro', description: '', source: 'upload', assetId: A, embedUrl: '', posterUrl: '', captionsAssetId: '', transcript: '', mustWatch: true };
  const first = (items: unknown[]) => validateCourseDocument(doc(items)).sections[0].items[0];

  it('keeps a document as is, and defaults what is missing (a draft with no file yet)', () => {
    expect(first([document])).toEqual(document);
    expect(first([{ id: 'd1', type: 'DOCUMENT' }])).toEqual({ id: 'd1', type: 'DOCUMENT', title: '', description: '', assetId: '', fileName: '', fileSize: 0 });
  });
  it('refuses a file id that is not a UUID (never a path or a URL) and an absurd size', () => {
    expect(() => first([{ ...document, assetId: '../../etc/passwd' }])).toThrow(/identifiant de fichier/);
    expect(() => first([{ ...document, assetId: 'https://evil.example/a.pdf' }])).toThrow();
    expect(() => first([{ ...document, fileSize: -1 }])).toThrow(/taille/);
    expect(() => first([{ ...document, fileSize: 1e12 }])).toThrow(/taille/);
  });
  it('keeps an uploaded video', () => {
    expect(first([video])).toEqual(video);
  });
  it('rebuilds an embedded video\'s player address from its id, and refuses any other host', () => {
    const embedded = first([{ ...video, source: 'embed', assetId: '', embedUrl: 'https://youtu.be/dQw4w9WgXcQ?t=5' }]);
    expect(embedded).toMatchObject({ source: 'embed', embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ' });
    expect(() => first([{ ...video, source: 'embed', embedUrl: 'https://evil.example/embed/x' }])).toThrow(/YouTube et Vimeo/);
    expect(() => first([{ ...video, source: 'embed', embedUrl: 'javascript:alert(1)' }])).toThrow(/YouTube et Vimeo/);
  });
  it('requires an http(s) cover image', () => {
    expect(first([{ ...video, posterUrl: 'https://example.com/a.png' }])).toMatchObject({ posterUrl: 'https://example.com/a.png' });
    expect(() => first([{ ...video, posterUrl: 'javascript:alert(1)' }])).toThrow(/couverture/);
  });
  it('treats anything but `true` as "may skip" and anything but "embed" as an upload', () => {
    expect(first([{ ...video, mustWatch: 'yes', source: 'weird' }])).toMatchObject({ mustWatch: false, source: 'upload' });
  });
  it('blocks publication of a document without file, a video without source; only warns about accessibility', () => {
    expect(validateForPublish(validateCourseDocument(doc([{ ...document, assetId: '' }]))).blocking.join(' ')).toMatch(/document n’a pas de fichier/);
    expect(validateForPublish(validateCourseDocument(doc([{ ...video, assetId: '' }]))).blocking.join(' ')).toMatch(/vidéo n’a pas de source/);
    expect(validateForPublish(validateCourseDocument(doc([{ ...video, source: 'embed', assetId: '', embedUrl: '' }]))).blocking.join(' ')).toMatch(/vidéo n’a pas de source/);
    const withFile = validateForPublish(validateCourseDocument(doc([document, video])));
    expect(withFile.blocking).toEqual([]);
    expect(withFile.warnings.join(' ')).toMatch(/ni sous-titres ni transcription/);
    const accessible = validateForPublish(validateCourseDocument(doc([document, { ...video, transcript: 'Bonjour.' }])));
    expect(accessible.warnings.join(' ')).not.toMatch(/sous-titres/);
  });
});

describe('ORDERING question', () => {
  const doc = (items: unknown[]) => ({ version: 1, objectives: [], sections: [{ id: 's', title: '', items }] });
  const q = { id: 'q', type: 'QUESTION', kind: 'ORDERING', prompt: 'Ordre ?', description: '', options: [{ id: 'a', text: '1' }, { id: 'b', text: '2' }, { id: 'c', text: '3' }], explanationCorrect: '', explanationIncorrect: '' };

  it('derives the right answer from the order of the options, whatever the client sent', () => {
    const kept = validateCourseDocument(doc([{ ...q, correctOptionIds: ['c'] }])).sections[0].items[0] as { correctOptionIds: string[] };
    expect(kept.correctOptionIds).toEqual(['a', 'b', 'c']);
    expect((validateCourseDocument(doc([q])).sections[0].items[0] as { correctOptionIds: string[] }).correctOptionIds).toEqual(['a', 'b', 'c']);
  });
  it('needs 2 to 6 options and never keeps a shuffle flag (it is always shuffled)', () => {
    expect(() => validateCourseDocument(doc([{ ...q, options: [{ id: 'a', text: '1' }] }]))).toThrow(/entre 2 et 6/);
    expect(validateCourseDocument(doc([{ ...q, shuffle: true }])).sections[0].items[0]).not.toHaveProperty('shuffle');
  });
  it('is publishable as soon as every step has a text', () => {
    expect(validateForPublish(validateCourseDocument(doc([q]))).blocking).toEqual([]);
    expect(validateForPublish(validateCourseDocument(doc([{ ...q, options: [{ id: 'a', text: '1' }, { id: 'b', text: '' }] }]))).blocking.join(' ')).toMatch(/réponse sans texte/);
  });
});

describe('quality control: warnings and suggestions', () => {
  const slide = (over: object) => ({ id: 's', type: 'SLIDE', title: 'T', content: '<p>Texte</p>', ...over });
  const q = { id: 'q', type: 'QUESTION', kind: 'SINGLE', prompt: 'Q ?', description: '', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], correctOptionIds: ['a'], explanationCorrect: 'x', explanationIncorrect: 'y' };
  const docOf = (items: unknown[], extra: object = {}) => ({ version: 1, objectives: ['Savoir'], sections: [{ id: 'sec', title: '', items }], ...extra });
  const check = (d: unknown) => validateForPublish(validateCourseDocument(d));

  it('warns about an empty slide, but a slide with only a title or only an image is fine', () => {
    expect(check(docOf([slide({ title: '', content: '' }), q])).warnings.join(' ')).toMatch(/diapositive est vide/);
    expect(check(docOf([slide({ title: 'Titre', content: '' }), q])).warnings.join(' ')).not.toMatch(/vide/);
    expect(check(docOf([slide({ title: '', content: '<p><img src="https://example.com/a.png"></p>' }), q])).warnings.join(' ')).not.toMatch(/vide/);
  });
  it('warns about a link without an address, not about a normal one', () => {
    expect(check(docOf([slide({ content: '<p><a>ici</a></p>' }), q])).warnings.join(' ')).toMatch(/lien/);
    expect(check(docOf([slide({ content: '<p><a href="">ici</a></p>' }), q])).warnings.join(' ')).toMatch(/lien/);
    expect(check(docOf([slide({ content: '<p><a href="https://example.com">ici</a></p>' }), q])).warnings.join(' ')).not.toMatch(/lien/);
  });
  it('warns about a passing score with nothing to score', () => {
    expect(check(docOf([slide({})], { settings: { passingScore: 80 } })).warnings.join(' ')).toMatch(/score minimum/);
    expect(check(docOf([slide({}), q], { settings: { passingScore: 80 } })).warnings.join(' ')).not.toMatch(/score minimum/);
  });
  it('only suggests (never blocks) for a very long slide, a long run of reading and an unquestioned video', () => {
    const long = check(docOf([slide({ content: `<p>${'mot '.repeat(600)}</p>` }), q]));
    expect(long.suggestions.join(' ')).toMatch(/très longue/);
    expect(long.blocking).toEqual([]);
    const run = check(docOf([...Array.from({ length: 9 }, (_, i) => slide({ id: `r${i}` })), q]));
    expect(run.suggestions.join(' ')).toMatch(/huit contenus de lecture/);
    expect(check(docOf([...Array.from({ length: 8 }, (_, i) => slide({ id: `r${i}` })), q])).suggestions.join(' ')).not.toMatch(/huit/);
    const video = { id: 'v', type: 'VIDEO', title: 'V', description: '', source: 'embed', assetId: '', embedUrl: 'https://youtu.be/dQw4w9WgXcQ', posterUrl: '', captionsAssetId: '', transcript: 'x', mustWatch: true };
    expect(check(docOf([video])).suggestions.join(' ')).toMatch(/aucune question/);
    expect(check(docOf([video, q])).suggestions.join(' ')).not.toMatch(/aucune question/);
  });
});
