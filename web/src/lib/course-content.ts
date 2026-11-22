// Client mirror of api/src/training/course-content.ts — types, factories and a lightweight validator kept in sync by hand (the
// same choice already made elsewhere in this codebase: no code is shared between the web and api packages). The server is
// always the authority; this file exists so the studio's UI (the publish checklist) gets instant feedback without a round
// trip, never so the client can be trusted instead of the server.

// A minimum dwell time before "Suivant" unlocks for this one slide (see course-player/use-min-read-gate.ts) — 0 or
// omitted means no gate. Kept in sync with api/src/training/course-content.ts's own MAX_MIN_READ_SECONDS.
export const MAX_MIN_READ_SECONDS = 600;

// Mirrors api/src/training/course-content.ts's MAX_ITEMS_PER_COURSE: a course is capped as a whole, never per section.
export const MAX_COURSE_ITEMS = 100;

export type SlideItem = { id: string; type: 'SLIDE'; title: string; content: string; minReadSeconds?: number };

/** `tone: 'warning'` is the "Point d'attention" style of the Text content: the same title and body, shown as a warning. Omitted = the plain key point. */
export type KeyPointItem = { id: string; type: 'KEY_POINT'; title: string; body: string; tone?: 'warning' };
export type SecurityTipItem = { id: string; type: 'SECURITY_TIP'; title: string; body: string };
export type ChecklistItem = { id: string; type: 'CHECKLIST'; title: string; items: string[] };
export type SummaryItem = { id: string; type: 'SUMMARY'; title: string; points: string[] };

export const MAX_HOTSPOT_ZONES = 12;
export const EMAIL_HOTSPOT_FIELDS = ['sender', 'subject', 'body'] as const;
export type EmailHotspotField = (typeof EMAIL_HOTSPOT_FIELDS)[number];
export const EMAIL_HOTSPOT_MODES = ['explore', 'tour'] as const;
export type EmailHotspotMode = (typeof EMAIL_HOTSPOT_MODES)[number];
// A line/fragment of a reconstructed message. `field` places it in the "Humely Mail" layout (sender/subject/body
// — the same slots a simulation's own teachable moment uses, see GuidedTour.tsx); omitted means a body paragraph.
// `clickable: false` is plain connective text (a greeting, a line break); a clickable zone is either a genuine
// indicator (`suspicious: true`) or a harmless decoy — finding every real indicator among a few honest
// distractors is itself part of what `explore` mode exercises.
export type EmailHotspotZone = { id: string; text: string; field?: EmailHotspotField; clickable: boolean; suspicious: boolean; label: string; explanation: string };
// `explore`: click whatever looks suspicious, get an answer on the spot. `tour`: a guided, animated walkthrough
// of the SAME message stepping through its suspicious zones one at a time — the debrief after `explore`.
export type EmailHotspotItem = { id: string; type: 'EMAIL_HOTSPOT'; title: string; instruction: string; mode: EmailHotspotMode; zones: EmailHotspotZone[] };

export const MIN_QUESTION_OPTIONS = 2;
export const MAX_QUESTION_OPTIONS = 6;

export const QUESTION_KINDS = ['SINGLE', 'MULTIPLE', 'TRUE_FALSE', 'ORDERING'] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];
export const QUESTION_KIND_LABEL: Record<QuestionKind, string> = { SINGLE: 'Choix unique', MULTIPLE: 'Choix multiple', TRUE_FALSE: 'Vrai / Faux', ORDERING: 'Remise en ordre' };
export type QuestionOption = { id: string; text: string };

// Mirrors api/src/training/course-content.ts: quiz settings, all optional and omitted at their default, so a question written before they
// existed scores and displays exactly as it always did.
export const QUESTION_DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const;
export type QuestionDifficulty = (typeof QUESTION_DIFFICULTIES)[number];
export const QUESTION_DIFFICULTY_LABEL: Record<QuestionDifficulty, string> = { EASY: 'Facile', MEDIUM: 'Moyen', HARD: 'Difficile' };
export const MAX_QUESTION_POINTS = 10;
export const MAX_QUESTION_ATTEMPTS = 3;
export const MAX_HINT_LENGTH = 500;
export const MAX_OPTION_FEEDBACK_LENGTH = 500;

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
  hint?: string;
  points?: number;
  difficulty?: QuestionDifficulty;
  maxAttempts?: number;
  shuffle?: boolean;
  required?: boolean;
  optionFeedback?: Record<string, string>;
};

export const MAX_INBOX_EMAILS = 8;
export const MAX_INBOX_ATTACHMENTS = 5;
export const MAX_INBOX_LINKS = 8;
export const MAX_EMAIL_BODY_LENGTH = 4000;
export const INBOX_ATTACHMENT_KINDS = ['pdf', 'image', 'doc', 'spreadsheet'] as const;
export type InboxAttachmentKind = (typeof INBOX_ATTACHMENT_KINDS)[number];
export const INBOX_ATTACHMENT_KIND_LABEL: Record<InboxAttachmentKind, string> = { pdf: 'PDF', image: 'Image', doc: 'Document', spreadsheet: 'Tableur' };
// A simulated attachment: there is no real file, `preview` IS its entire content (the plain-text description shown
// when the learner opens it). Mirrors api/src/training/course-content.ts's own InboxAttachment.
export type InboxAttachment = { id: string; name: string; kind: InboxAttachmentKind; preview: string };
// A link the learner can inspect (reveal `displayUrl`) without ever navigating anywhere — there is no real
// destination. `suspicious` is author-only bookkeeping, never shown ahead of the learner's own decision.
export type InboxLink = { id: string; text: string; displayUrl: string; suspicious: boolean };
// `body` is plain text (paragraphs separated by a blank line), not rich HTML — unlike SLIDE, an author never needs
// more than that to write a convincing fake email. `isFraudulent` is sent to the client like QUESTION's
// correctOptionIds already is: never a server-enforced secret, only a UI-level reveal gated on confirmation.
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
// A free-exploration inbox: several realistic emails, exactly one fraudulent (enforced only at publish time, like
// EMAIL_HOTSPOT's own completeness rules) — the learner reads freely and flags the one they believe is the trap.
export type InboxInvestigationItem = { id: string; type: 'INBOX_INVESTIGATION'; title: string; instruction: string; emails: InboxEmail[]; debriefReflex: string };

// Mirrors api/src/training/course-content.ts's ScenarioItem: a short branching decision scenario, every choice with its
// own feedback and outcome (continue to another step / retry this one / fail and resume here / succeed).
export const MAX_SCENARIO_STEPS = 8;
export const MIN_SCENARIO_CHOICES = 2;
export const MAX_SCENARIO_CHOICES = 4;
export const SCENARIO_CHANNELS = ['email', 'phone', 'message', 'meeting', 'note'] as const;
export type ScenarioChannel = (typeof SCENARIO_CHANNELS)[number];
export const SCENARIO_CHANNEL_LABEL: Record<ScenarioChannel, string> = { email: 'E-mail', phone: 'Appel', message: 'Message', meeting: 'En personne', note: 'Situation' };
export const SCENARIO_OUTCOMES = ['continue', 'retry', 'fail', 'success'] as const;
export type ScenarioOutcome = (typeof SCENARIO_OUTCOMES)[number];
export const SCENARIO_OUTCOME_LABEL: Record<ScenarioOutcome, string> = { continue: 'Bon choix, étape suivante', retry: 'À revoir, nouvel essai', fail: 'Mauvaise issue', success: 'Issue réussie' };
export type ScenarioChoice = { id: string; text: string; feedback: string; outcome: ScenarioOutcome; nextStepId?: string };
export type ScenarioStep = { id: string; channel: ScenarioChannel; speaker: string; situation: string; prompt: string; choices: ScenarioChoice[] };
export type ScenarioItem = { id: string; type: 'SCENARIO'; title: string; context: string; steps: ScenarioStep[]; debrief: string };

// Mirrors api/src/training/course-content.ts's AssociationItem: elements to link — two columns, the learner draws a line from each left
// element to the right one it goes with. Each pair is one left text and the right text matched to it; the interface shows the right column in
// another order and checks the links in the learner's browser (practice with feedback, never a graded question).
export const MIN_ASSOCIATION_PAIRS = 2;
export const MAX_ASSOCIATION_PAIRS = 8;
export const MAX_ASSOCIATION_TEXT = 160;
export type AssociationPair = { id: string; left: string; right: string };
export type AssociationItem = { id: string; type: 'ASSOCIATION'; title: string; instruction: string; pairs: AssociationPair[]; debrief: string };

// Mirrors api/src/training/course-content.ts's MatchingGameItem: an association game — the learner links short extracts to the technique each
// one uses. The whole game (mechanisms with their definition and reflex, cards with the mechanism they belong to and why) is content, so a new
// game never needs new code. Practice with feedback, not a graded question: the answers are in the document, the interface withholds them.
export const MAX_MATCH_MECHANISMS = 10;
export const MAX_MATCH_CARDS = 16;
export const MIN_MATCH_MECHANISMS = 2;
export const MATCH_ICONS = ['clock', 'crown', 'lock', 'gauge', 'handshake', 'sparkles', 'alert', 'route', 'eye', 'mail', 'phone', 'euro'] as const;
export type MatchIcon = (typeof MATCH_ICONS)[number];
export const MATCH_ICON_LABEL: Record<MatchIcon, string> = { clock: 'Horloge', crown: 'Couronne', lock: 'Cadenas', gauge: 'Jauge', handshake: 'Poignée de main', sparkles: 'Étincelles', alert: 'Alerte', route: 'Chemin détourné', eye: 'Œil', mail: 'E-mail', phone: 'Téléphone', euro: 'Euro' };
export const MATCH_TONES = ['rose', 'violet', 'indigo', 'amber', 'emerald', 'fuchsia', 'orange', 'sky', 'teal', 'slate'] as const;
export type MatchTone = (typeof MATCH_TONES)[number];
export const MATCH_TONE_LABEL: Record<MatchTone, string> = { rose: 'Rose', violet: 'Violet', indigo: 'Indigo', amber: 'Ambre', emerald: 'Émeraude', fuchsia: 'Fuchsia', orange: 'Orange', sky: 'Ciel', teal: 'Sarcelle', slate: 'Ardoise' };
export type MatchMechanism = { id: string; label: string; definition: string; reflex: string; icon: MatchIcon; tone: MatchTone };
export type MatchCard = { id: string; text: string; source: string; mechanismId: string; explanation: string };
export type MatchingGameItem = { id: string; type: 'MATCHING_GAME'; title: string; subtitle: string; intro: string; rules: string[]; mechanisms: MatchMechanism[]; cards: MatchCard[]; debrief: string };

// Mirrors api/src/training/course-content.ts's PasswordSimulatorItem: a password-strength and cracking-time simulator. The calculation lives in
// the code (lib/password-simulator) and runs in the learner's browser, so the item only carries the texts around it. Practice, not a question.
export type PasswordSimulatorItem = { id: string; type: 'PASSWORD_SIMULATOR'; title: string; intro: string; debrief: string };

// Mirrors api/src/training/course-content.ts's EngagementItem: a written commitment the learner confirms with a box. The server records who
// confirmed it, when, on which version — a trace of having taken note, never a legal signature.
export type EngagementItem = { id: string; type: 'ENGAGEMENT'; title: string; statement: string; checkboxLabel: string };
/** What the box says when the author left its sentence empty (same text as the API's DEFAULT_ENGAGEMENT_LABEL). */
export const DEFAULT_ENGAGEMENT_LABEL = 'J’ai lu et compris ce qui précède.';

// Mirrors api/src/training/course-content.ts's DocumentItem / VideoItem: files live in private storage and are only referenced by id.
export type DocumentItem = { id: string; type: 'DOCUMENT'; title: string; description: string; assetId: string; fileName: string; fileSize: number };
export type VideoSource = 'upload' | 'embed';
export type VideoItem = { id: string; type: 'VIDEO'; title: string; description: string; source: VideoSource; assetId: string; embedUrl: string; posterUrl: string; captionsAssetId: string; transcript: string; mustWatch: boolean };

export type CourseItem = SlideItem | KeyPointItem | SecurityTipItem | ChecklistItem | SummaryItem | QuestionItem | EmailHotspotItem | InboxInvestigationItem | ScenarioItem | MatchingGameItem | AssociationItem | PasswordSimulatorItem | EngagementItem | DocumentItem | VideoItem;
export type CourseItemType = CourseItem['type'];
export type CourseSection = { id: string; title: string; items: CourseItem[] };
export type CourseDocument = { version: 1; objectives: string[]; sections: CourseSection[]; settings?: CourseSettings };

// Mirrors api/src/training/course-content.ts's CourseSettings: the learner's path through THIS course. Optional, stored only when it differs
// from the default, so an existing course behaves exactly as before.
export type NavigationMode = 'linear' | 'free';
export type CourseSettings = { navigation?: NavigationMode; allowBack?: boolean; passingScore?: number; requireFinalAssessment?: boolean; certificate?: boolean };
export type EffectiveCourseSettings = { navigation: NavigationMode; allowBack: boolean; passingScore: number | null; requireFinalAssessment: boolean; certificate: boolean };
export function effectiveSettings(doc: { settings?: CourseSettings } | undefined): EffectiveCourseSettings {
  const s = doc?.settings ?? {};
  return { navigation: s.navigation ?? 'linear', allowBack: s.allowBack ?? true, passingScore: s.passingScore ?? null, requireFinalAssessment: s.requireFinalAssessment ?? false, certificate: s.certificate ?? true };
}

/** A settings object holding only what differs from the default (what the server stores), `undefined` when nothing does. */
export function compactSettings(settings: CourseSettings): CourseSettings | undefined {
  const out: CourseSettings = {};
  if (settings.navigation === 'free') out.navigation = 'free';
  if (settings.allowBack === false) out.allowBack = false;
  if (typeof settings.passingScore === 'number') out.passingScore = settings.passingScore;
  if (settings.requireFinalAssessment === true) out.requireFinalAssessment = true;
  if (settings.certificate === false) out.certificate = false;
  return Object.keys(out).length > 0 ? out : undefined;
}

export function emptyCourseDocument(): CourseDocument {
  return { version: 1, objectives: [], sections: [] };
}

let idCounter = 0;
/** Client-side-unique ids (same technique as the template block editor's `newBlockId`) — never trusted as-is by the server,
 * which only checks shape and uniqueness within the document it receives. */
export function newItemId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

// --- factories: one blank item per type, so "+ Ajouter" always inserts something already valid --------------------------

export function createSlide(): SlideItem {
  return { id: newItemId('slide'), type: 'SLIDE', title: '', content: '' };
}
export function createKeyPoint(): KeyPointItem {
  return { id: newItemId('key'), type: 'KEY_POINT', title: '', body: '' };
}
export function createSecurityTip(): SecurityTipItem {
  return { id: newItemId('tip'), type: 'SECURITY_TIP', title: '', body: '' };
}
export function createChecklist(): ChecklistItem {
  return { id: newItemId('check'), type: 'CHECKLIST', title: '', items: [''] };
}
export function createSummary(): SummaryItem {
  return { id: newItemId('sum'), type: 'SUMMARY', title: '', points: [''] };
}
export function createQuestion(kind: QuestionKind = 'SINGLE'): QuestionItem {
  const options: QuestionOption[] = kind === 'TRUE_FALSE' ? [{ id: 'true', text: 'Vrai' }, { id: 'false', text: 'Faux' }] : [{ id: newItemId('opt'), text: '' }, { id: newItemId('opt'), text: '' }];
  return { id: newItemId('q'), type: 'QUESTION', kind, prompt: '', description: '', options, correctOptionIds: [], explanationCorrect: '', explanationIncorrect: '' };
}
export function createEmailHotspotZone(suspicious = false): EmailHotspotZone {
  return { id: newItemId('zone'), text: '', clickable: true, suspicious, label: '', explanation: '' };
}
export function createEmailHotspot(): EmailHotspotItem {
  return { id: newItemId('hotspot'), type: 'EMAIL_HOTSPOT', title: '', instruction: 'Cliquez sur les éléments de ce message qui vous semblent suspects.', mode: 'explore', zones: [createEmailHotspotZone(true)] };
}
export function createInboxEmail(isFraudulent = false): InboxEmail {
  return { id: newItemId('mail'), fromName: '', fromEmail: '', subject: '', preview: '', date: '', body: '', attachments: [], links: [], isFraudulent, explanation: '' };
}
export function createInboxAttachment(): InboxAttachment {
  return { id: newItemId('att'), name: '', kind: 'pdf', preview: '' };
}
export function createInboxLink(): InboxLink {
  return { id: newItemId('link'), text: '', displayUrl: '', suspicious: false };
}
export function createInboxInvestigation(): InboxInvestigationItem {
  return {
    id: newItemId('inbox'),
    type: 'INBOX_INVESTIGATION',
    title: '',
    instruction: 'Explorez librement votre boîte de réception, puis signalez le message qui vous semble frauduleux.',
    emails: [createInboxEmail(false), createInboxEmail(false), createInboxEmail(true)],
    debriefReflex: '',
  };
}
export function createScenarioChoice(outcome: ScenarioOutcome = 'retry'): ScenarioChoice {
  return { id: newItemId('choice'), text: '', feedback: '', outcome };
}
export function createScenarioStep(): ScenarioStep {
  return { id: newItemId('step'), channel: 'note', speaker: '', situation: '', prompt: 'Que faites-vous ?', choices: [createScenarioChoice('success'), createScenarioChoice('fail')] };
}
export function createMatchMechanism(): MatchMechanism {
  return { id: newItemId('mech'), label: '', definition: '', reflex: '', icon: 'alert', tone: 'violet' };
}
export function createMatchCard(mechanismId = ''): MatchCard {
  return { id: newItemId('card'), text: '', source: '', mechanismId, explanation: '' };
}
export function createAssociationPair(): AssociationPair {
  return { id: newItemId('pair'), left: '', right: '' };
}
export function createAssociation(): AssociationItem {
  return { id: newItemId('assoc'), type: 'ASSOCIATION', title: '', instruction: 'Reliez chaque élément de gauche à celui de droite qui lui correspond.', pairs: [createAssociationPair(), createAssociationPair()], debrief: '' };
}
export function createMatchingGame(): MatchingGameItem {
  const first = createMatchMechanism();
  const second = { ...createMatchMechanism(), icon: 'lock' as MatchIcon, tone: 'indigo' as MatchTone };
  return {
    id: newItemId('game'),
    type: 'MATCHING_GAME',
    title: '',
    subtitle: '',
    intro: 'Reliez chaque extrait à la technique de manipulation qu’il utilise.',
    rules: ['Cliquez sur un extrait, puis sur un mécanisme — ou glissez l’extrait sur le mécanisme.', 'Vous pouvez changer d’avis avant de valider.'],
    mechanisms: [first, second],
    cards: [createMatchCard(first.id), createMatchCard(second.id)],
    debrief: '',
  };
}
export function createPasswordSimulator(): PasswordSimulatorItem {
  return { id: newItemId('simulator'), type: 'PASSWORD_SIMULATOR', title: 'Testez la solidité d’un mot de passe', intro: 'Saisissez un mot de passe d’essai (plutôt que celui que vous utilisez déjà) et découvrez combien de temps il résisterait à un pirate.', debrief: '' };
}
export function createEngagement(): EngagementItem {
  return { id: newItemId('engagement'), type: 'ENGAGEMENT', title: 'Engagement', statement: '', checkboxLabel: '' };
}
export function createDocument(): DocumentItem {
  return { id: newItemId('document'), type: 'DOCUMENT', title: '', description: '', assetId: '', fileName: '', fileSize: 0 };
}
export function createVideo(): VideoItem {
  return { id: newItemId('video'), type: 'VIDEO', title: '', description: '', source: 'upload', assetId: '', embedUrl: '', posterUrl: '', captionsAssetId: '', transcript: '', mustWatch: false };
}
export function createScenario(): ScenarioItem {
  return { id: newItemId('scenario'), type: 'SCENARIO', title: '', context: '', steps: [createScenarioStep()], debrief: '' };
}
export function createSection(): CourseSection {
  return { id: newItemId('sec'), title: '', items: [] };
}

export const ITEM_TYPE_LABEL: Record<CourseItemType, string> = { SLIDE: 'Texte', KEY_POINT: 'Point à retenir', SECURITY_TIP: 'Conseil sécurité', CHECKLIST: 'Checklist', SUMMARY: 'Récapitulatif', QUESTION: 'Question', EMAIL_HOTSPOT: 'Email à analyser', INBOX_INVESTIGATION: 'Enquête boîte mail', SCENARIO: 'Scénario à choix', MATCHING_GAME: 'Jeu d’association', ASSOCIATION: 'Éléments à relier', PASSWORD_SIMULATOR: 'Simulateur de mot de passe', ENGAGEMENT: 'Engagement', DOCUMENT: 'Document', VIDEO: 'Vidéo' };

/** The name of a content as the author sees it: the type's label, except that a key point shown as a warning is a "Point d'attention". */
export function itemKindLabel(item: Pick<CourseItem, 'type'> & { tone?: string }): string {
  return item.type === 'KEY_POINT' && item.tone === 'warning' ? 'Point d’attention' : ITEM_TYPE_LABEL[item.type];
}

/** Items that take the whole window in the learner player (PlayerShell's `immersive`): the mailbox, the single-message examination (the
 * guided `tour` debrief of that message stays in the course card) and the association game, which scrolls inside its own area. */
export const isImmersiveItem = (item: { type: string; mode?: string } | undefined): boolean => item?.type === 'INBOX_INVESTIGATION' || item?.type === 'MATCHING_GAME' || (item?.type === 'EMAIL_HOTSPOT' && item.mode === 'explore');

export type FlatCourseItem = { item: CourseItem; sectionId: string; sectionTitle: string; index: number };

/** The document flattened into a single ordered sequence — the "Diapo précédente/suivante" walkthrough (studio focus mode
 * and the preview) both need one global order across sections, not a per-section one. */
export function flattenCourseItems(doc: CourseDocument): FlatCourseItem[] {
  let index = 0;
  return doc.sections.flatMap((section) => section.items.map((item) => ({ item, sectionId: section.id, sectionTitle: section.title, index: index++ })));
}

export function isHttpsImageUrl(raw: string): boolean {
  return /^https:\/\/\S+$/.test(raw.trim());
}

// --- publish checklist (mirrors validateForPublish) — a preview shown instantly in the UI; the server re-checks regardless ---

export type PublishValidation = { blocking: string[]; warnings: string[]; suggestions: string[] };

export function validateForPublish(doc: CourseDocument): PublishValidation {
  const blocking: string[] = [];
  const warnings: string[] = [];
  const suggestions: string[] = [];
  const allItems = doc.sections.flatMap((s) => s.items);

  if (doc.sections.length === 0 || allItems.length === 0) blocking.push('Ajoutez au moins un contenu à votre formation.');
  if (doc.objectives.length === 0) warnings.push('Aucun objectif pédagogique défini.');
  if (!allItems.some((item) => item.type === 'QUESTION')) warnings.push('Aucune question interactive : envisagez d’ajouter un QCM.');

  const questions = allItems.filter((item): item is QuestionItem => item.type === 'QUESTION');
  if (doc.settings?.requireFinalAssessment && questions.length === 0) blocking.push('L’évaluation finale est obligatoire, mais la formation ne contient aucune question.');
  if (doc.settings?.requireFinalAssessment && questions.length > 0 && questions.every((q) => q.required === false)) blocking.push('L’évaluation finale est obligatoire : au moins une question doit être obligatoire.');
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

  const associations = allItems.filter((item): item is AssociationItem => item.type === 'ASSOCIATION');
  for (const message of associationPublishIssues(associations)) blocking.push(message);
  if (associations.some((a) => !a.title.trim())) warnings.push('Des éléments à relier n’ont pas de titre.');

  const documents = allItems.filter((item): item is DocumentItem => item.type === 'DOCUMENT');
  if (documents.some((d) => !d.assetId)) blocking.push('Un document n’a pas de fichier : importez un PDF.');
  if (documents.some((d) => !d.title.trim())) warnings.push('Un document n’a pas de titre.');

  const videos = allItems.filter((item): item is VideoItem => item.type === 'VIDEO');
  if (videos.some((v) => (v.source === 'upload' ? !v.assetId : !v.embedUrl))) blocking.push('Une vidéo n’a pas de source : importez un fichier ou collez un lien YouTube ou Vimeo.');
  if (videos.some((v) => v.source === 'upload' && !!v.assetId && !v.captionsAssetId && !v.transcript.trim())) warnings.push('Une vidéo n’a ni sous-titres ni transcription : elle sera inaccessible aux personnes sourdes ou malentendantes.');
  if (videos.some((v) => v.source === 'embed' && !!v.embedUrl && !v.transcript.trim())) warnings.push('Une vidéo externe n’a pas de transcription.');

  const engagements = allItems.filter((item): item is EngagementItem => item.type === 'ENGAGEMENT');
  if (engagements.some((e) => !e.statement.trim())) blocking.push('Un engagement n’a pas de texte : l’apprenant ne saurait pas à quoi il s’engage.');
  if (engagements.some((e) => !e.title.trim())) warnings.push('Un engagement n’a pas de titre.');

  // Quality control, in three levels: `blocking` stops a publication (the course cannot work), `warnings` are real defects a learner would notice,
  // `suggestions` are advice that never gets in the way. Nothing stylistic ever blocks.
  const slides = allItems.filter((item): item is SlideItem => item.type === 'SLIDE');
  if (slides.some((s) => !s.title.trim() && !s.content.replace(/<[^>]*>/g, '').trim() && !/<img\b/i.test(s.content))) warnings.push('Une diapositive est vide.');
  if (slides.some((s) => /<a\b(?![^>]*\bhref=)/i.test(s.content) || /<a\b[^>]*\bhref=["']\s*["']/i.test(s.content))) warnings.push('Un lien d’une diapositive n’a pas d’adresse : il ne mène nulle part.');
  if (doc.settings?.passingScore !== undefined && questions.length === 0) warnings.push('Un score minimum est défini, mais la formation ne contient aucune question : il ne servira à rien.');
  if (slides.some((s) => s.content.replace(/<[^>]*>/g, '').length > 1800)) suggestions.push('Une diapositive est très longue : une idée par diapositive se retient mieux.');
  let readingRun = 0;
  let longRun = false;
  for (const item of allItems) {
    if (item.type === 'QUESTION' || item.type === 'INBOX_INVESTIGATION' || item.type === 'SCENARIO' || item.type === 'MATCHING_GAME' || item.type === 'ASSOCIATION' || item.type === 'EMAIL_HOTSPOT' || item.type === 'PASSWORD_SIMULATOR' || item.type === 'ENGAGEMENT') readingRun = 0;
    else if (++readingRun > 8) longRun = true;
  }
  if (longRun) suggestions.push('Plus de huit contenus de lecture d’affilée : intercalez une question ou un exercice pour garder l’attention.');
  const watched = allItems.findIndex((item) => item.type === 'VIDEO' && item.mustWatch);
  if (watched !== -1 && !allItems.slice(watched + 1).some((item) => item.type === 'QUESTION')) suggestions.push('Une vidéo à regarder en entier n’est suivie d’aucune question : avoir regardé ne prouve pas avoir compris.');

  return { blocking, warnings, suggestions };
}

/** Same rules, same messages as the API's associationPublishIssues. */
export function associationPublishIssues(items: AssociationItem[]): string[] {
  const issues = new Set<string>();
  const key = (text: string) => text.trim().toLowerCase();
  for (const item of items) {
    if (item.pairs.length < MIN_ASSOCIATION_PAIRS) issues.add(`Des éléments à relier doivent contenir au moins ${MIN_ASSOCIATION_PAIRS} paires.`);
    if (item.pairs.some((pair) => !pair.left.trim() || !pair.right.trim())) issues.add('Des éléments à relier ont un côté sans texte.');
    const filled = (side: 'left' | 'right') => item.pairs.map((pair) => key(pair[side])).filter(Boolean);
    if ((['left', 'right'] as const).some((side) => new Set(filled(side)).size !== filled(side).length)) issues.add('Des éléments à relier ont deux éléments identiques du même côté.');
  }
  return [...issues];
}

/** Same rules, same messages as the API's matchingGamePublishIssues. */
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

/** Same rules, same messages as the API's scenarioPublishIssues. */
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
