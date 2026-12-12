// The guided tour of /produits/simulation: its chapters, the messages between the marketing page and the framed demonstration
// (/demo/simulation), and the pure rules of the demonstration. No React here; tested in tour-model.test.ts.

export const CHAPTERS = [
  { id: 'scenario', short: 'Scénario', title: 'Un scénario complet, en un clic', text: 'L’e-mail, la page affichée après le clic et le parcours pédagogique sont déjà prêts. Prévisualisez, puis choisissez.' },
  { id: 'destinataires', short: 'Destinataires', title: 'Vos équipes, sans tableur', text: 'Des groupes, des personnes, ou les deux. Le total est exact, et personne ne reçoit le message deux fois.' },
  { id: 'envoi', short: 'Envoi', title: 'L’envoi, quand vous voulez', text: 'Tout de suite, à la date de votre choix, ou en brouillon. Une formation et le rapport PDF peuvent suivre automatiquement.' },
  { id: 'reception', short: 'Réception', title: 'Un message crédible', text: 'Il arrive dans la messagerie habituelle de vos collaborateurs. Faites comme l’un d’eux : cliquez.' },
  { id: 'lecon', short: 'Leçon', title: 'La leçon, au moment du clic', text: 'Celui qui clique découvre aussitôt ce qu’il fallait repérer, indice par indice, sur le message qu’il a reçu.' },
  { id: 'resultats', short: 'Résultats', title: 'Des résultats qui disent quoi faire', text: 'Ce que chacun a fait, ce qui dépasse les seuils de vigilance, et l’action à mener en premier.' },
] as const;

export type ChapterId = (typeof CHAPTERS)[number]['id'];
export const CHAPTER_IDS = CHAPTERS.map((c) => c.id) as ChapterId[];
export const isChapter = (value: unknown): value is ChapterId => typeof value === 'string' && (CHAPTER_IDS as string[]).includes(value);
export const chapterIndex = (id: ChapterId) => CHAPTER_IDS.indexOf(id);

// ---- messages between the page and the framed demonstration ----------------------------------------------------------------------------------

export const TOUR_SOURCE = 'humely-tour';

/** Page → demonstration. */
export type TourCommand = { source: typeof TOUR_SOURCE; type: 'goto'; chapter: ChapterId } | { source: typeof TOUR_SOURCE; type: 'restart' };
/** Demonstration → page. */
export type TourEvent =
  | { source: typeof TOUR_SOURCE; type: 'ready' }
  | { source: typeof TOUR_SOURCE; type: 'chapter'; chapter: ChapterId }
  | { source: typeof TOUR_SOURCE; type: 'finished' };

/** A message from the other side, or null: same origin, our namespace, a known type and a known chapter — anything else is ignored. */
export function readCommand(data: unknown): TourCommand | null {
  if (!data || typeof data !== 'object') return null;
  const m = data as Record<string, unknown>;
  if (m.source !== TOUR_SOURCE) return null;
  if (m.type === 'restart') return { source: TOUR_SOURCE, type: 'restart' };
  if (m.type === 'goto' && isChapter(m.chapter)) return { source: TOUR_SOURCE, type: 'goto', chapter: m.chapter };
  return null;
}

export function readEvent(data: unknown): TourEvent | null {
  if (!data || typeof data !== 'object') return null;
  const m = data as Record<string, unknown>;
  if (m.source !== TOUR_SOURCE) return null;
  if (m.type === 'ready' || m.type === 'finished') return { source: TOUR_SOURCE, type: m.type };
  if (m.type === 'chapter' && isChapter(m.chapter)) return { source: TOUR_SOURCE, type: 'chapter', chapter: m.chapter };
  return null;
}

// ---- where an application link leads, inside the demonstration -------------------------------------------------------------------------------

export type LinkOutcome = { kind: 'chapter'; chapter: ChapterId } | { kind: 'external'; href: string } | { kind: 'explain'; label: string } | { kind: 'ignore' };

/** What a page of the application is called, for the sentence that says where a link would have led. */
const PAGE_NAMES: Array<[RegExp, string]> = [
  [/^\/campaigns\/[^/]+\/report\/?$/, 'le rapport de la campagne'],
  [/^\/campaigns\/library/, 'la bibliothèque de modèles'],
  [/^\/campaigns\/[^/]+\/?$/, 'la page de la campagne'],
  [/^\/campaigns\/?$/, 'la liste des campagnes'],
  [/^\/settings\/smtp/, 'le réglage du serveur d’envoi'],
  [/^\/settings\/report-button/, 'le réglage du bouton de signalement'],
  [/^\/settings/, 'la configuration'],
  [/^\/employees/, 'la page Employés'],
  [/^\/(formations|training|programs)/, 'les formations'],
  [/^\/risk/, 'le module Risque humain'],
  [/^\/dashboard/, 'le tableau de bord'],
];

/**
 * A link clicked inside the demonstration never leaves it: the demo campaign's report opens the « Résultats » chapter, the sample PDF downloads,
 * a page of the site opens in the visitor's own window (sign-up, contact), and any other page of the application is named instead of opened
 * (it would ask for an account). Fragments stay in the page.
 */
export function linkOutcome(href: string, demoCampaignIds: string[] = []): LinkOutcome {
  if (!href || href.startsWith('#') || href.startsWith('javascript:')) return { kind: 'ignore' };
  let path: string;
  try {
    const url = new URL(href, 'https://site.invalid');
    if (url.origin !== 'https://site.invalid') return { kind: 'explain', label: 'un site extérieur' };
    path = url.pathname;
  } catch {
    return { kind: 'ignore' };
  }
  if (path.startsWith('/marketing/') && path.endsWith('.pdf')) return { kind: 'ignore' };
  if (/^\/(signup|contact|tarification)(\/|$)/.test(path)) return { kind: 'external', href };
  const report = path.match(/^\/campaigns\/([^/]+)\/report\/?$/);
  if (report && demoCampaignIds.includes(report[1])) return { kind: 'chapter', chapter: 'resultats' };
  const named = PAGE_NAMES.find(([pattern]) => pattern.test(path));
  return { kind: 'explain', label: named ? named[1] : 'une autre page de l’application' };
}

// ---- dates -----------------------------------------------------------------------------------------------------------------------------------

const DAY = 86_400_000;

/** The generated campaign ended on `referenceEnd`; the tour shows it as ended three days before the visit (every date moves together). */
export function dateShift(referenceEnd: string, now: number): number {
  const end = Date.parse(referenceEnd);
  return Number.isFinite(end) ? now - 3 * DAY - end : 0;
}

export const shiftIso = (value: string | null, shift: number) => (value ? new Date(Date.parse(value) + shift).toISOString() : value);

// ---- the fictional organisation's people ------------------------------------------------------------------------------------------------------

export type TourEmployee = { id: string; email: string; firstName: string; lastName: string; groups: Array<{ id: string; name: string }> };
export type TourGroup = { id: string; name: string; memberCount: number };

const FIRST = ['Camille', 'Léa', 'Hugo', 'Inès', 'Théo', 'Manon', 'Nathan', 'Chloé', 'Lucas', 'Sarah', 'Louis', 'Emma', 'Jules', 'Jade', 'Adam', 'Alice', 'Gabriel', 'Lina', 'Arthur', 'Zoé', 'Raphaël', 'Rose', 'Paul', 'Anna'];
const LAST = ['Laurent', 'Garnier', 'Perrin', 'Roux', 'Morel', 'Faure', 'Blanc', 'Guérin', 'Muller', 'Henry', 'Rousseau', 'Mathieu', 'Gautier', 'Chevalier', 'Lambert', 'Bonnet', 'François', 'Dupuis', 'Marchand', 'Picard', 'Renard', 'Aubert', 'Lefèvre', 'Mercier'];
/** The same five groups as the generated report, the same number of people (48). */
export const TOUR_GROUPS: Array<{ id: string; name: string; size: number }> = [
  { id: 'g-commercial', name: 'Commercial', size: 12 },
  { id: 'g-compta', name: 'Comptabilité', size: 6 },
  { id: 'g-support', name: 'Support client', size: 12 },
  { id: 'g-etudes', name: 'Bureau d’études', size: 12 },
  { id: 'g-direction', name: 'Direction', size: 6 },
];

const ascii = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');

/** 48 fictional people of « Exemple SAS », deterministic, at a reserved domain (.example) that no mailbox can exist under. */
export function tourPeople(): { employees: TourEmployee[]; groups: TourGroup[] } {
  const employees: TourEmployee[] = [];
  let n = 0;
  for (const group of TOUR_GROUPS) {
    for (let i = 0; i < group.size; i += 1) {
      const firstName = FIRST[n % FIRST.length];
      const lastName = LAST[(n * 7 + 3) % LAST.length];
      employees.push({ id: `p${n + 1}`, firstName, lastName, email: `${ascii(firstName)}.${ascii(lastName)}@exemple-sas.example`, groups: [{ id: group.id, name: group.name }] });
      n += 1;
    }
  }
  employees.sort((a, b) => a.lastName.localeCompare(b.lastName, 'fr') || a.firstName.localeCompare(b.firstName, 'fr'));
  return { employees, groups: TOUR_GROUPS.map((g) => ({ id: g.id, name: g.name, memberCount: g.size })) };
}

/** Real titles of Humely's own courses (the platform catalogue), offered after the click in step 3. */
export const TOUR_TRAININGS = [
  { id: 't-reconnaitre', title: 'Reconnaître un email de phishing' },
  { id: 't-reagir', title: 'Bien réagir face à un email suspect' },
  { id: 't-president', title: 'Comment déjouer la fraude au président et le faux RIB ?' },
  { id: 't-mfa', title: 'Comprendre le MFA' },
  { id: 't-mdp', title: 'Sécuriser ses mots de passe' },
];

/** The demo answers a quiz question from the key the engine returned with the moment, exactly as the admin preview does (learning-preview). */
export function answerFromKey(keys: Array<{ questionId: string; correct: number[]; explanationCorrect: string; explanationIncorrect: string }>, quizIds: string[], questionId: string, answers: number[]) {
  const key = keys.find((k) => k.questionId === questionId);
  if (!key) return null;
  const correct = answers.length === key.correct.length && key.correct.every((c) => answers.includes(c));
  const last = quizIds[quizIds.length - 1] === questionId;
  return { correct, correctAnswers: key.correct, explanation: correct ? key.explanationCorrect : key.explanationIncorrect, alreadyAnswered: false, quizCompleted: last, completed: false };
}
