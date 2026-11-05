// The Course Studio's content document — the declarative "course tree" a training version stores (see
// docs/training/course-studio.md). A slide is deliberately simple — a title and one rich-text field, the same shape as
// usecure/uLearn's own slide editor — rather than a set of structured layouts: fewer decisions for the author.
//
// This file stays a PURE, dependency-free validator (like common/template-compiler/block-schema.ts) so it can be
// unit-tested directly: it checks a slide's `content` is a string within bounds, but does NOT sanitize the HTML itself —
// `sanitize-html` (rich-text.ts) is an ESM package Jest cannot import here (the same reason block-schema.ts never imports
// it either). Sanitization happens one layer up, in TrainingService, right after validateCourseDocument succeeds — see
// `sanitizeCourseDocument` there. Every OTHER text field (titles, question prompts, explanations, checklist/summary lines)
// stays PLAIN TEXT ONLY: no HTML is ever accepted there, so the renderer never needs dangerouslySetInnerHTML for them.

export const MAX_SLIDE_CONTENT_LENGTH = 20_000;
// A minimum dwell time before "Suivant" unlocks for this one slide — authored per slide (not every slide needs
// pacing), enforced client-side in the player (see course-player/use-min-read-gate.ts); 0 or omitted = no gate.
export const MAX_MIN_READ_SECONDS = 600; // 10 minutes — generous ceiling against a mistyped value, not a real use case

export type SlideItem = { id: string; type: 'SLIDE'; title: string; content: string; minReadSeconds?: number };

export type KeyPointItem = { id: string; type: 'KEY_POINT'; title: string; body: string };
export type SecurityTipItem = { id: string; type: 'SECURITY_TIP'; title: string; body: string };
export type ChecklistItem = { id: string; type: 'CHECKLIST'; title: string; items: string[] };
export type SummaryItem = { id: string; type: 'SUMMARY'; title: string; points: string[] };

export const MAX_HOTSPOT_ZONES = 12;
export const EMAIL_HOTSPOT_FIELDS = ['sender', 'subject', 'body'] as const;
export type EmailHotspotField = (typeof EMAIL_HOTSPOT_FIELDS)[number];
export const EMAIL_HOTSPOT_MODES = ['explore', 'tour'] as const;
export type EmailHotspotMode = (typeof EMAIL_HOTSPOT_MODES)[number];
// A line/fragment of a reconstructed message (email, SMS…). `field` places it in the "Humely Mail" layout (the
// same sender/subject/body slots a simulation's own teachable moment uses — see GuidedTour.tsx) — omitted means
// a body paragraph. `clickable: false` is plain connective text (a line break, a greeting) the learner cannot
// interact with; a clickable zone is either a genuine indicator (`suspicious: true`) or a deliberate decoy — a
// plausible-looking but harmless fragment (`suspicious: false`) — so finding every real indicator among a few
// honest distractors is itself part of what this exercises.
export type EmailHotspotZone = { id: string; text: string; field?: EmailHotspotField; clickable: boolean; suspicious: boolean; label: string; explanation: string };
// `explore`: the learner clicks whatever looks suspicious and gets an answer on the spot (no set order). `tour`:
// a guided, animated walkthrough of the SAME message that steps through its suspicious zones one at a time —
// meant to run right after `explore`, as the debrief that explains what the learner should have caught.
export type EmailHotspotItem = { id: string; type: 'EMAIL_HOTSPOT'; title: string; instruction: string; mode: EmailHotspotMode; zones: EmailHotspotZone[] };

export const QUESTION_KINDS = ['SINGLE', 'MULTIPLE', 'TRUE_FALSE'] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];
export type QuestionOption = { id: string; text: string };
export type QuestionItem = {
  id: string;
  type: 'QUESTION';
  kind: QuestionKind;
  prompt: string;
  description: string;
  options: QuestionOption[];
  correctOptionIds: string[];
  explanationCorrect: string;
  explanationIncorrect: string;
};

export const MAX_INBOX_EMAILS = 8;
export const MAX_INBOX_ATTACHMENTS = 5;
export const MAX_INBOX_LINKS = 8;
export const MAX_EMAIL_BODY_LENGTH = 4000;
export const INBOX_ATTACHMENT_KINDS = ['pdf', 'image', 'doc', 'spreadsheet'] as const;
export type InboxAttachmentKind = (typeof INBOX_ATTACHMENT_KINDS)[number];
// A simulated attachment: there is no real file, `preview` IS its entire content — the plain-text description shown
// when the learner opens it (e.g. an invoice's amount and IBAN). Same reasoning as EmailHotspotZone: fabricated
// content, never an upload, so there is nothing to sanitize beyond the usual plain-text length cap.
export type InboxAttachment = { id: string; name: string; kind: InboxAttachmentKind; preview: string };
// A link as the learner can inspect it (hover/click to reveal `displayUrl`) WITHOUT ever navigating anywhere — there is
// no real destination, only what the message claims the link points to. `suspicious` is author-only bookkeeping (never
// rendered ahead of the learner's own decision), consistent with EmailHotspotZone's own `suspicious` flag.
export type InboxLink = { id: string; text: string; displayUrl: string; suspicious: boolean };
// One message in the inbox investigation. `body` is plain text (paragraphs separated by a blank line), not rich HTML —
// unlike SLIDE, an author never needs more than that to write a convincing fake email, and it avoids a second
// HTML-sanitization surface for content whose whole point is to be examined, not to look beautiful. `isFraudulent` is
// sent to the client like QUESTION's correctOptionIds already is (see CourseContentError's module header): correctness
// here is likewise never a server-enforced secret, only a UI-level reveal gated on the learner's own confirmation.
export type InboxEmail = {
  id: string;
  fromName: string;
  fromEmail: string;
  subject: string;
  preview: string;
  date: string;
  body: string;
  attachments: InboxAttachment[];
  links: InboxLink[];
  isFraudulent: boolean;
  explanation: string;
};
// A free-exploration inbox: several realistic emails, exactly one of them fraudulent, the learner reads freely (no
// forced order) and flags the one they believe is the trap. Shape validation stays loose (2-MAX_INBOX_EMAILS, any
// number fraudulent) — the real completeness rules (at least 2 emails, exactly one fraudulent) are publish-time only,
// the same split already used for QUESTION and EMAIL_HOTSPOT.
export type InboxInvestigationItem = { id: string; type: 'INBOX_INVESTIGATION'; title: string; instruction: string; emails: InboxEmail[]; debriefReflex: string };

// A short branching decision scenario: a realistic situation in a few steps (an email, then a call, then a colleague…),
// each step offering a handful of actions. Every choice carries its own feedback and an outcome — `continue` (a sound
// move: go on to `nextStepId`), `retry` (not fatal, but not the right move: choose again), `fail` (the situation ends
// badly: the consequences are shown, then the learner resumes at that decision) or `success` (the scenario is won).
// Deterministic by construction: no randomness, no score — like INBOX_INVESTIGATION, it is practice with feedback, not
// a graded question, and the whole branch map is sent to the client. `channel` only dresses the situation (a call, an
// email…); `speaker` is who is talking, shown with it.
export const MAX_SCENARIO_STEPS = 8;
export const MIN_SCENARIO_CHOICES = 2;
export const MAX_SCENARIO_CHOICES = 4;
export const SCENARIO_CHANNELS = ['email', 'phone', 'message', 'meeting', 'note'] as const;
export type ScenarioChannel = (typeof SCENARIO_CHANNELS)[number];
export const SCENARIO_OUTCOMES = ['continue', 'retry', 'fail', 'success'] as const;
export type ScenarioOutcome = (typeof SCENARIO_OUTCOMES)[number];
export type ScenarioChoice = { id: string; text: string; feedback: string; outcome: ScenarioOutcome; nextStepId?: string };
export type ScenarioStep = { id: string; channel: ScenarioChannel; speaker: string; situation: string; prompt: string; choices: ScenarioChoice[] };
export type ScenarioItem = { id: string; type: 'SCENARIO'; title: string; context: string; steps: ScenarioStep[]; debrief: string };

// An association game: the learner links short extracts (a line from a message, a call…) to the technique each one uses. All of the
// game lives in the item — mechanisms (name, definition, the right reflex, an icon and a colour from fixed lists) and cards (the
// extract, where it comes from, the mechanism it belongs to and WHY) — so a new game is new content, never new code. Like
// INBOX_INVESTIGATION it is practice with feedback, not a graded question: the answers travel with the document and are only
// withheld by the interface until the learner validates.
export const MAX_MATCH_MECHANISMS = 10;
export const MAX_MATCH_CARDS = 16;
export const MIN_MATCH_MECHANISMS = 2;
export const MATCH_ICONS = ['clock', 'crown', 'lock', 'gauge', 'handshake', 'sparkles', 'alert', 'route', 'eye', 'mail', 'phone', 'euro'] as const;
export type MatchIcon = (typeof MATCH_ICONS)[number];
export const MATCH_TONES = ['rose', 'violet', 'indigo', 'amber', 'emerald', 'fuchsia', 'orange', 'sky', 'teal', 'slate'] as const;
export type MatchTone = (typeof MATCH_TONES)[number];
export type MatchMechanism = { id: string; label: string; definition: string; reflex: string; icon: MatchIcon; tone: MatchTone };
export type MatchCard = { id: string; text: string; source: string; mechanismId: string; explanation: string };
export type MatchingGameItem = { id: string; type: 'MATCHING_GAME'; title: string; subtitle: string; intro: string; rules: string[]; mechanisms: MatchMechanism[]; cards: MatchCard[]; debrief: string };

// A password-strength and cracking-time simulator. The calculation lives in the web app and runs in the learner's browser (the typed password never
// reaches the server, which is why the item holds no password and no result): the document only carries the texts around it. Practice with
// feedback, like INBOX_INVESTIGATION — not a graded question.
export type PasswordSimulatorItem = { id: string; type: 'PASSWORD_SIMULATOR'; title: string; intro: string; debrief: string };

export type CourseItem = SlideItem | KeyPointItem | SecurityTipItem | ChecklistItem | SummaryItem | QuestionItem | EmailHotspotItem | InboxInvestigationItem | ScenarioItem | MatchingGameItem | PasswordSimulatorItem;
export type CourseSection = { id: string; title: string; items: CourseItem[] };
export type CourseDocument = { version: 1; objectives: string[]; sections: CourseSection[] };

export function emptyCourseDocument(): CourseDocument {
  return { version: 1, objectives: [], sections: [] };
}

// --- validation --------------------------------------------------------------------------------------------------------

const MAX_SECTIONS = 20;
const MAX_ITEMS_PER_SECTION = 15;
const MAX_SHORT_TEXT = 200; // title, question prompt
const MAX_LONG_TEXT = 2000; // body, description, explanations
const MAX_LIST_ITEM_TEXT = 300; // one checklist/summary line, one objective
const MAX_LIST_ITEMS = 12; // checklist items, summary points, objectives
const MIN_OPTIONS = 2;
const MAX_OPTIONS = 6;

export class CourseContentError extends Error {}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function checkString(v: unknown, field: string, maxLength: number, { allowEmpty = true }: { allowEmpty?: boolean } = {}): string {
  if (typeof v !== 'string' || v.length > maxLength || (!allowEmpty && v.trim().length === 0)) throw new CourseContentError(`${field}: texte invalide.`);
  return v;
}

/** `undefined`/`null`/`0` all mean "no minimum" — only a genuine positive value is kept, so a slide the author never
 * touched this setting on serializes identically to one explicitly turned off. */
function checkMinReadSeconds(v: unknown, field: string): number | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > MAX_MIN_READ_SECONDS) throw new CourseContentError(`${field}: durée invalide.`);
  return v > 0 ? v : undefined;
}

function checkStringList(v: unknown, field: string, maxItems: number, itemMaxLength: number): string[] {
  if (!Array.isArray(v) || v.length > maxItems) throw new CourseContentError(`${field}: liste invalide.`);
  return v.map((entry, index) => checkString(entry, `${field}[${index}]`, itemMaxLength));
}

function checkId(v: unknown, field: string): string {
  return checkString(v, field, 100, { allowEmpty: false });
}

function validateQuestion(raw: Record<string, unknown>, id: string): QuestionItem {
  if (!QUESTION_KINDS.includes(raw.kind as QuestionKind)) throw new CourseContentError(`${id}: type de question inconnu.`);
  const kind = raw.kind as QuestionKind;

  let options: QuestionOption[];
  if (kind === 'TRUE_FALSE') {
    // Fixed, well-known pair — never authored freely, so no length/uniqueness edge cases to validate.
    options = [{ id: 'true', text: 'Vrai' }, { id: 'false', text: 'Faux' }];
  } else {
    if (!Array.isArray(raw.options) || raw.options.length < MIN_OPTIONS || raw.options.length > MAX_OPTIONS) throw new CourseContentError(`${id}: entre ${MIN_OPTIONS} et ${MAX_OPTIONS} réponses sont requises.`);
    options = raw.options.map((entry: unknown, index: number) => {
      if (!isPlainObject(entry)) throw new CourseContentError(`${id}: réponse invalide.`);
      return { id: checkId(entry.id, `option[${index}].id`), text: checkString(entry.text, `option[${index}].text`, MAX_SHORT_TEXT) };
    });
    const ids = new Set(options.map((o) => o.id));
    if (ids.size !== options.length) throw new CourseContentError(`${id}: identifiants de réponse en double.`);
  }

  const optionIds = new Set(options.map((o) => o.id));
  if (!Array.isArray(raw.correctOptionIds) || !raw.correctOptionIds.every((v) => typeof v === 'string' && optionIds.has(v))) throw new CourseContentError(`${id}: bonne(s) réponse(s) invalide(s).`);
  const correctOptionIds = [...new Set(raw.correctOptionIds as string[])];
  // A DRAFT may be incomplete (a question that was just added has a blank prompt, blank answers and no correct answer yet —
  // autosave must accept that); only the SHAPE is enforced here. Completeness is what validateForPublish blocks on.
  if (kind !== 'MULTIPLE' && correctOptionIds.length > 1) throw new CourseContentError(`${id}: une seule bonne réponse est possible.`);

  return {
    id,
    type: 'QUESTION',
    kind,
    prompt: checkString(raw.prompt, 'prompt', MAX_SHORT_TEXT),
    description: checkString(raw.description ?? '', 'description', MAX_LONG_TEXT),
    options,
    correctOptionIds,
    explanationCorrect: checkString(raw.explanationCorrect ?? '', 'explanationCorrect', MAX_LONG_TEXT),
    explanationIncorrect: checkString(raw.explanationIncorrect ?? '', 'explanationIncorrect', MAX_LONG_TEXT),
  };
}

function validateEmailHotspotZone(raw: unknown, field: string): EmailHotspotZone {
  if (!isPlainObject(raw)) throw new CourseContentError(`${field}: zone invalide.`);
  const zoneField = typeof raw.field === 'string' && (EMAIL_HOTSPOT_FIELDS as readonly string[]).includes(raw.field) ? (raw.field as EmailHotspotField) : undefined;
  return {
    id: checkId(raw.id, `${field}.id`),
    text: checkString(raw.text, `${field}.text`, MAX_LONG_TEXT, { allowEmpty: false }),
    ...(zoneField ? { field: zoneField } : {}),
    clickable: typeof raw.clickable === 'boolean' ? raw.clickable : true,
    suspicious: typeof raw.suspicious === 'boolean' ? raw.suspicious : false,
    label: checkString(raw.label ?? '', `${field}.label`, MAX_SHORT_TEXT),
    explanation: checkString(raw.explanation ?? '', `${field}.explanation`, MAX_LONG_TEXT),
  };
}

function validateInboxAttachment(raw: unknown, field: string): InboxAttachment {
  if (!isPlainObject(raw)) throw new CourseContentError(`${field}: pièce jointe invalide.`);
  const kind = (INBOX_ATTACHMENT_KINDS as readonly string[]).includes(raw.kind as string) ? (raw.kind as InboxAttachmentKind) : 'doc';
  return { id: checkId(raw.id, `${field}.id`), name: checkString(raw.name ?? '', `${field}.name`, MAX_SHORT_TEXT), kind, preview: checkString(raw.preview ?? '', `${field}.preview`, MAX_LONG_TEXT) };
}

function validateInboxLink(raw: unknown, field: string): InboxLink {
  if (!isPlainObject(raw)) throw new CourseContentError(`${field}: lien invalide.`);
  return {
    id: checkId(raw.id, `${field}.id`),
    text: checkString(raw.text ?? '', `${field}.text`, MAX_SHORT_TEXT),
    displayUrl: checkString(raw.displayUrl ?? '', `${field}.displayUrl`, MAX_LONG_TEXT),
    suspicious: typeof raw.suspicious === 'boolean' ? raw.suspicious : false,
  };
}

function validateInboxEmail(raw: unknown, field: string): InboxEmail {
  if (!isPlainObject(raw)) throw new CourseContentError(`${field}: email invalide.`);
  if (!Array.isArray(raw.attachments) || raw.attachments.length > MAX_INBOX_ATTACHMENTS) throw new CourseContentError(`${field}: liste de pièces jointes invalide.`);
  if (!Array.isArray(raw.links) || raw.links.length > MAX_INBOX_LINKS) throw new CourseContentError(`${field}: liste de liens invalide.`);
  return {
    id: checkId(raw.id, `${field}.id`),
    fromName: checkString(raw.fromName ?? '', `${field}.fromName`, MAX_SHORT_TEXT),
    fromEmail: checkString(raw.fromEmail ?? '', `${field}.fromEmail`, MAX_SHORT_TEXT),
    subject: checkString(raw.subject ?? '', `${field}.subject`, MAX_SHORT_TEXT),
    preview: checkString(raw.preview ?? '', `${field}.preview`, MAX_LIST_ITEM_TEXT),
    date: checkString(raw.date ?? '', `${field}.date`, 60),
    body: checkString(raw.body ?? '', `${field}.body`, MAX_EMAIL_BODY_LENGTH),
    attachments: raw.attachments.map((a, i) => validateInboxAttachment(a, `${field}.attachments[${i}]`)),
    links: raw.links.map((l, i) => validateInboxLink(l, `${field}.links[${i}]`)),
    isFraudulent: typeof raw.isFraudulent === 'boolean' ? raw.isFraudulent : false,
    explanation: checkString(raw.explanation ?? '', `${field}.explanation`, MAX_LONG_TEXT),
  };
}

function validateScenarioChoice(raw: unknown, field: string): ScenarioChoice {
  if (!isPlainObject(raw)) throw new CourseContentError(`${field}: choix invalide.`);
  const outcome = (SCENARIO_OUTCOMES as readonly string[]).includes(raw.outcome as string) ? (raw.outcome as ScenarioOutcome) : 'retry';
  const nextStepId = raw.nextStepId === undefined || raw.nextStepId === null || raw.nextStepId === '' ? undefined : checkString(raw.nextStepId, `${field}.nextStepId`, 100);
  return {
    id: checkId(raw.id, `${field}.id`),
    text: checkString(raw.text ?? '', `${field}.text`, MAX_LIST_ITEM_TEXT),
    feedback: checkString(raw.feedback ?? '', `${field}.feedback`, MAX_LONG_TEXT),
    outcome,
    // Only a `continue` choice leads somewhere: a stale target left on another outcome is dropped, not stored.
    ...(outcome === 'continue' && nextStepId ? { nextStepId } : {}),
  };
}

function validateScenarioStep(raw: unknown, field: string): ScenarioStep {
  if (!isPlainObject(raw)) throw new CourseContentError(`${field}: étape invalide.`);
  if (!Array.isArray(raw.choices) || raw.choices.length > MAX_SCENARIO_CHOICES) throw new CourseContentError(`${field}: au plus ${MAX_SCENARIO_CHOICES} choix par étape.`);
  const choices = raw.choices.map((c, i) => validateScenarioChoice(c, `${field}.choices[${i}]`));
  if (new Set(choices.map((c) => c.id)).size !== choices.length) throw new CourseContentError(`${field}: identifiants de choix en double.`);
  const channel = (SCENARIO_CHANNELS as readonly string[]).includes(raw.channel as string) ? (raw.channel as ScenarioChannel) : 'note';
  return {
    id: checkId(raw.id, `${field}.id`),
    channel,
    speaker: checkString(raw.speaker ?? '', `${field}.speaker`, MAX_SHORT_TEXT),
    situation: checkString(raw.situation ?? '', `${field}.situation`, MAX_LONG_TEXT),
    prompt: checkString(raw.prompt ?? '', `${field}.prompt`, MAX_SHORT_TEXT),
    choices,
  };
}

function validateMatchMechanism(raw: unknown, field: string): MatchMechanism {
  if (!isPlainObject(raw)) throw new CourseContentError(`${field}: mécanisme invalide.`);
  return {
    id: checkId(raw.id, `${field}.id`),
    label: checkString(raw.label ?? '', `${field}.label`, MAX_SHORT_TEXT),
    definition: checkString(raw.definition ?? '', `${field}.definition`, MAX_LONG_TEXT),
    reflex: checkString(raw.reflex ?? '', `${field}.reflex`, MAX_LONG_TEXT),
    icon: (MATCH_ICONS as readonly string[]).includes(raw.icon as string) ? (raw.icon as MatchIcon) : 'alert',
    tone: (MATCH_TONES as readonly string[]).includes(raw.tone as string) ? (raw.tone as MatchTone) : 'slate',
  };
}

function validateMatchCard(raw: unknown, field: string): MatchCard {
  if (!isPlainObject(raw)) throw new CourseContentError(`${field}: carte invalide.`);
  return {
    id: checkId(raw.id, `${field}.id`),
    text: checkString(raw.text ?? '', `${field}.text`, MAX_LONG_TEXT),
    source: checkString(raw.source ?? '', `${field}.source`, MAX_SHORT_TEXT),
    // Whether it points at an existing mechanism is a publish-time rule (like the rest of a game's completeness), so a draft in progress can be saved.
    mechanismId: checkString(raw.mechanismId ?? '', `${field}.mechanismId`, MAX_SHORT_TEXT),
    explanation: checkString(raw.explanation ?? '', `${field}.explanation`, MAX_LONG_TEXT),
  };
}

function validateItem(raw: unknown): CourseItem {
  if (!isPlainObject(raw)) throw new CourseContentError('Contenu invalide.');
  const id = checkId(raw.id, 'id');
  switch (raw.type) {
    case 'SLIDE': {
      const minReadSeconds = checkMinReadSeconds(raw.minReadSeconds, 'minReadSeconds');
      return { id, type: 'SLIDE', title: checkString(raw.title, 'title', MAX_SHORT_TEXT), content: checkString(raw.content, 'content', MAX_SLIDE_CONTENT_LENGTH), ...(minReadSeconds !== undefined ? { minReadSeconds } : {}) };
    }
    case 'KEY_POINT':
      return { id, type: 'KEY_POINT', title: checkString(raw.title, 'title', MAX_SHORT_TEXT), body: checkString(raw.body, 'body', MAX_LONG_TEXT) };
    case 'SECURITY_TIP':
      return { id, type: 'SECURITY_TIP', title: checkString(raw.title, 'title', MAX_SHORT_TEXT), body: checkString(raw.body, 'body', MAX_LONG_TEXT) };
    case 'CHECKLIST':
      return { id, type: 'CHECKLIST', title: checkString(raw.title, 'title', MAX_SHORT_TEXT), items: checkStringList(raw.items, 'items', MAX_LIST_ITEMS, MAX_LIST_ITEM_TEXT) };
    case 'SUMMARY':
      return { id, type: 'SUMMARY', title: checkString(raw.title, 'title', MAX_SHORT_TEXT), points: checkStringList(raw.points, 'points', MAX_LIST_ITEMS, MAX_LIST_ITEM_TEXT) };
    case 'QUESTION':
      return validateQuestion(raw, id);
    case 'EMAIL_HOTSPOT': {
      if (!Array.isArray(raw.zones) || raw.zones.length > MAX_HOTSPOT_ZONES) throw new CourseContentError(`${id}: liste de zones invalide.`);
      const zones = raw.zones.map((z, i) => validateEmailHotspotZone(z, `${id}.zones[${i}]`));
      if (new Set(zones.map((z) => z.id)).size !== zones.length) throw new CourseContentError(`${id}: identifiants de zone en double.`);
      const mode = (EMAIL_HOTSPOT_MODES as readonly string[]).includes(raw.mode as string) ? (raw.mode as EmailHotspotMode) : 'explore';
      return { id, type: 'EMAIL_HOTSPOT', title: checkString(raw.title, 'title', MAX_SHORT_TEXT), instruction: checkString(raw.instruction ?? '', 'instruction', MAX_LONG_TEXT), mode, zones };
    }
    case 'INBOX_INVESTIGATION': {
      if (!Array.isArray(raw.emails) || raw.emails.length > MAX_INBOX_EMAILS) throw new CourseContentError(`${id}: liste d’emails invalide.`);
      const emails = raw.emails.map((e, i) => validateInboxEmail(e, `${id}.emails[${i}]`));
      if (new Set(emails.map((e) => e.id)).size !== emails.length) throw new CourseContentError(`${id}: identifiants d’email en double.`);
      return {
        id,
        type: 'INBOX_INVESTIGATION',
        title: checkString(raw.title, 'title', MAX_SHORT_TEXT),
        instruction: checkString(raw.instruction ?? '', 'instruction', MAX_LONG_TEXT),
        emails,
        debriefReflex: checkString(raw.debriefReflex ?? '', 'debriefReflex', MAX_LONG_TEXT),
      };
    }
    case 'SCENARIO': {
      if (!Array.isArray(raw.steps) || raw.steps.length > MAX_SCENARIO_STEPS) throw new CourseContentError(`${id}: au plus ${MAX_SCENARIO_STEPS} étapes.`);
      const steps = raw.steps.map((st, i) => validateScenarioStep(st, `${id}.steps[${i}]`));
      if (new Set(steps.map((st) => st.id)).size !== steps.length) throw new CourseContentError(`${id}: identifiants d’étape en double.`);
      return {
        id,
        type: 'SCENARIO',
        title: checkString(raw.title, 'title', MAX_SHORT_TEXT),
        context: checkString(raw.context ?? '', 'context', MAX_LONG_TEXT),
        steps,
        debrief: checkString(raw.debrief ?? '', 'debrief', MAX_LONG_TEXT),
      };
    }
    case 'MATCHING_GAME': {
      if (!Array.isArray(raw.mechanisms) || raw.mechanisms.length > MAX_MATCH_MECHANISMS) throw new CourseContentError(`${id}: au plus ${MAX_MATCH_MECHANISMS} mécanismes.`);
      if (!Array.isArray(raw.cards) || raw.cards.length > MAX_MATCH_CARDS) throw new CourseContentError(`${id}: au plus ${MAX_MATCH_CARDS} cartes.`);
      const mechanisms = raw.mechanisms.map((m, i) => validateMatchMechanism(m, `${id}.mechanisms[${i}]`));
      const cards = raw.cards.map((c, i) => validateMatchCard(c, `${id}.cards[${i}]`));
      if (new Set(mechanisms.map((m) => m.id)).size !== mechanisms.length) throw new CourseContentError(`${id}: identifiants de mécanisme en double.`);
      if (new Set(cards.map((c) => c.id)).size !== cards.length) throw new CourseContentError(`${id}: identifiants de carte en double.`);
      return {
        id,
        type: 'MATCHING_GAME',
        title: checkString(raw.title, 'title', MAX_SHORT_TEXT),
        subtitle: checkString(raw.subtitle ?? '', 'subtitle', MAX_SHORT_TEXT),
        intro: checkString(raw.intro ?? '', 'intro', MAX_LONG_TEXT),
        rules: checkStringList(raw.rules ?? [], 'rules', MAX_LIST_ITEMS, MAX_LIST_ITEM_TEXT),
        mechanisms,
        cards,
        debrief: checkString(raw.debrief ?? '', 'debrief', MAX_LONG_TEXT),
      };
    }
    case 'PASSWORD_SIMULATOR':
      return {
        id,
        type: 'PASSWORD_SIMULATOR',
        title: checkString(raw.title ?? '', 'title', MAX_SHORT_TEXT),
        intro: checkString(raw.intro ?? '', 'intro', MAX_LONG_TEXT),
        debrief: checkString(raw.debrief ?? '', 'debrief', MAX_LONG_TEXT),
      };
    default:
      throw new CourseContentError(`Type de contenu inconnu: ${String(raw.type)}.`);
  }
}

function validateSection(raw: unknown): CourseSection {
  if (!isPlainObject(raw)) throw new CourseContentError('Section invalide.');
  if (!Array.isArray(raw.items) || raw.items.length > MAX_ITEMS_PER_SECTION) throw new CourseContentError('Section: trop de contenus.');
  return { id: checkId(raw.id, 'id'), title: checkString(raw.title, 'title', MAX_SHORT_TEXT), items: raw.items.map(validateItem) };
}

/** Throws `CourseContentError` (a plain Error) on any structural or content problem — callers convert it to a 400, the same
 * pattern already used for `validateBlockDocument`. Never partially accepts a malformed document. */
export function validateCourseDocument(input: unknown): CourseDocument {
  if (!isPlainObject(input)) throw new CourseContentError('Document de formation invalide.');
  if (input.version !== 1) throw new CourseContentError('Version de document non supportée.');
  if (!Array.isArray(input.sections) || input.sections.length > MAX_SECTIONS) throw new CourseContentError('Trop de sections.');
  const sections = input.sections.map(validateSection);
  const objectives = checkStringList(input.objectives ?? [], 'objectives', MAX_LIST_ITEMS, MAX_LIST_ITEM_TEXT);
  return { version: 1, objectives, sections };
}

// --- publish validation: a checklist, never an arbitrary score (see docs/training/course-studio.md) -------------------

export type PublishValidation = { blocking: string[]; warnings: string[] };

export function validateForPublish(doc: CourseDocument): PublishValidation {
  const blocking: string[] = [];
  const warnings: string[] = [];
  const allItems = doc.sections.flatMap((s) => s.items);

  if (doc.sections.length === 0 || allItems.length === 0) blocking.push('Ajoutez au moins un contenu à votre formation.');
  if (doc.objectives.length === 0) warnings.push('Aucun objectif pédagogique défini.');
  if (!allItems.some((item) => item.type === 'QUESTION')) warnings.push('Aucune question interactive : envisagez d’ajouter un QCM.');

  const questions = allItems.filter((item): item is QuestionItem => item.type === 'QUESTION');
  if (questions.some((q) => !q.prompt.trim())) blocking.push('Une question n’a pas d’intitulé.');
  if (questions.some((q) => q.kind !== 'TRUE_FALSE' && q.options.some((o) => !o.text.trim()))) blocking.push('Une question a une réponse sans texte.');
  if (questions.some((q) => q.correctOptionIds.length === 0)) blocking.push('Une question n’a pas de bonne réponse définie.');

  for (const item of allItems) {
    if (item.type === 'QUESTION' && (!item.explanationCorrect.trim() || !item.explanationIncorrect.trim())) {
      warnings.push('Une question n’a pas d’explication de feedback complète.');
      break;
    }
  }

  const hotspots = allItems.filter((item): item is EmailHotspotItem => item.type === 'EMAIL_HOTSPOT');
  if (hotspots.some((h) => h.zones.filter((z) => z.clickable).length === 0)) blocking.push('Un email à analyser n’a aucune zone cliquable.');
  if (hotspots.some((h) => !h.zones.some((z) => z.suspicious))) warnings.push('Un email à analyser n’a aucun indice suspect défini.');

  const inboxes = allItems.filter((item): item is InboxInvestigationItem => item.type === 'INBOX_INVESTIGATION');
  if (inboxes.some((b) => b.emails.length < 2)) blocking.push('Une enquête boîte mail doit contenir au moins 2 emails.');
  if (inboxes.some((b) => b.emails.filter((e) => e.isFraudulent).length !== 1)) blocking.push('Une enquête boîte mail doit avoir exactement un email frauduleux.');
  if (inboxes.some((b) => b.emails.some((e) => !e.explanation.trim()))) warnings.push('Un email d’une enquête boîte mail n’a pas d’explication.');

  const scenarios = allItems.filter((item): item is ScenarioItem => item.type === 'SCENARIO');
  for (const message of scenarioPublishIssues(scenarios)) blocking.push(message);
  if (scenarios.some((sc) => sc.steps.some((st) => st.choices.some((c) => !c.feedback.trim())))) warnings.push('Un choix de scénario n’a pas de retour pour l’apprenant.');

  const games = allItems.filter((item): item is MatchingGameItem => item.type === 'MATCHING_GAME');
  for (const message of matchingGamePublishIssues(games)) blocking.push(message);
  if (games.some((g) => g.cards.some((c) => !c.explanation.trim()))) warnings.push('Une carte d’un jeu d’association n’a pas d’explication pour l’apprenant.');
  if (games.some((g) => g.mechanisms.some((m) => !m.definition.trim()))) warnings.push('Un mécanisme d’un jeu d’association n’a pas de définition.');

  return { blocking, warnings };
}

/** What makes an association game unplayable: too few mechanisms or no card, an empty label or extract, a card pointing at a mechanism
 * that does not exist, or a mechanism no card belongs to (it would be an answer that is never right). One message per kind of problem. */
export function matchingGamePublishIssues(games: MatchingGameItem[]): string[] {
  const issues = new Set<string>();
  for (const g of games) {
    const ids = new Set(g.mechanisms.map((m) => m.id));
    if (g.mechanisms.length < MIN_MATCH_MECHANISMS) issues.add(`Un jeu d’association doit proposer au moins ${MIN_MATCH_MECHANISMS} mécanismes.`);
    if (g.cards.length === 0) issues.add('Un jeu d’association n’a aucune carte.');
    if (g.mechanisms.some((m) => !m.label.trim())) issues.add('Un mécanisme d’un jeu d’association n’a pas de nom.');
    if (g.cards.some((c) => !c.text.trim())) issues.add('Une carte d’un jeu d’association n’a pas de texte.');
    if (g.cards.some((c) => !ids.has(c.mechanismId))) issues.add('Une carte d’un jeu d’association n’est reliée à aucun mécanisme existant.');
    if (g.cards.length > 0 && g.mechanisms.some((m) => !g.cards.some((c) => c.mechanismId === m.id))) issues.add('Un mécanisme d’un jeu d’association ne correspond à aucune carte.');
  }
  return [...issues];
}

/** What makes a scenario unplayable: no step, a step without a real choice, an empty choice, a "continue" leading nowhere,
 * or no way to win. Shared rule set, one message per kind of problem. */
export function scenarioPublishIssues(scenarios: ScenarioItem[]): string[] {
  const issues = new Set<string>();
  for (const sc of scenarios) {
    const stepIds = new Set(sc.steps.map((st) => st.id));
    if (sc.steps.length === 0) issues.add('Un scénario n’a aucune étape.');
    if (sc.steps.some((st) => st.choices.length < MIN_SCENARIO_CHOICES)) issues.add(`Chaque étape d’un scénario doit proposer au moins ${MIN_SCENARIO_CHOICES} choix.`);
    if (sc.steps.some((st) => !st.situation.trim() || !st.prompt.trim())) issues.add('Une étape de scénario n’a pas de situation ou de question.');
    if (sc.steps.some((st) => st.choices.some((c) => !c.text.trim()))) issues.add('Un choix de scénario n’a pas de texte.');
    if (sc.steps.some((st) => st.choices.some((c) => c.outcome === 'continue' && (!c.nextStepId || !stepIds.has(c.nextStepId) || c.nextStepId === st.id)))) issues.add('Un choix « continuer » d’un scénario ne mène à aucune autre étape.');
    if (sc.steps.length > 0 && !sc.steps.some((st) => st.choices.some((c) => c.outcome === 'success'))) issues.add('Un scénario doit avoir au moins une issue réussie.');
  }
  return [...issues];
}
