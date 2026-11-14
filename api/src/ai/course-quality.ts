// Pure module (Jest-testable): the server-side quality gate every AI-proposed course goes through BEFORE the author sees it. The model's answer is
// never trusted: a content that cannot work for a learner (empty, a question without a right answer, answers that contradict each other, a
// repeated question, a question that points at a document the learner never sees) is removed and reported; softer defects (a missing
// explanation, a repeated title, a weak structure) are reported as notes. Nothing is invented or "fixed" silently, and nothing is ever published.

import type { CourseItem, CourseSection, QuestionItem } from '../training/course-content';

export type QualityKind = 'empty' | 'invalid' | 'no-correct-answer' | 'inconsistent-answers' | 'source-reference' | 'duplicate' | 'missing-explanation' | 'structure';
export type QualityIssue = {
  kind: QualityKind;
  /** The content concerned; absent for a defect of the course as a whole. */
  itemId?: string;
  /** A short label of that content, for the author ("Question : Que faire…"). */
  label?: string;
  message: string;
  /** true = the content cannot reach a learner as it is: it is removed from the proposal. */
  drop: boolean;
};

const stripHtml = (html: string): string => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const norm = (text: string): string => text.toLowerCase().replace(/[‐-―'’‘"“”«»(),.;:!?]/g, ' ').replace(/\s+/g, ' ').trim();

// A learner never sees the document the course was written from, so any sentence that points at it is a defect. "Votre politique", "la charte de
// l'entreprise" are NOT flagged: the learner knows their own policy. Only a reference to a file/text/extract as such is.
const FILE_NOUN = '(?:document|documents|texte|extrait|passage|pdf|fichier|source|cahier des charges|énoncé|brief)';
const SOURCE_REFERENCES: RegExp[] = [
  new RegExp(`\\b(?:selon|d['’]après|suivant|conformément à|tel que décrit dans|comme (?:indiqué|mentionné|précisé|expliqué|cité|décrit)(?: dans)?)\\s+(?:le|la|ce|cet|cette|les|l['’]|un|une)\\s*${FILE_NOUN}\\b`, 'i'),
  new RegExp(`\\b(?:le|ce|cet|cette|la|les)\\s+${FILE_NOUN}\\s+(?:indique|précise|cite|mentionne|explique|prévoit|stipule|décrit|présente|donne|liste|énumère|dit|affirme|rappelle|fournit|contient|évoque)\\b`, 'i'),
  new RegExp(`\\b(?:dans|par|dans l['’]|via)\\s+(?:le|ce|cet|cette|la|l['’])\\s*${FILE_NOUN}\\s+(?:fourni|source|ci-dessus|ci-dessous|présenté|importé|mentionné|cité)\\b`, 'i'),
  new RegExp(`\\b${FILE_NOUN}\\s+(?:fourni|source|ci-dessus|ci-dessous|importé|mentionné|cité)\\b`, 'i'),
  new RegExp(`\\b(?:cités?|mentionnés?|décrits?|présentés?|listés?|indiqués?|précisés?|évoqués?)\\s+(?:dans|par)\\s+(?:le|ce|cet|cette|la)\\s+${FILE_NOUN}\\b`, 'i'),
  /\b(?:section|partie|chapitre|paragraphe|rubrique)\s+[«"“]/i,
  /\b(?:le|ce)\s+projet\s+(?:décrit|présenté|mentionné)\b/i,
];
export function refersToSource(text: string): boolean {
  const plain = stripHtml(text);
  return SOURCE_REFERENCES.some((pattern) => pattern.test(plain));
}

/** Every piece of text a learner would read in this content. */
export function learnerText(item: CourseItem): string[] {
  switch (item.type) {
    case 'SLIDE': return [item.title, stripHtml(item.content)];
    case 'KEY_POINT': case 'SECURITY_TIP': return [item.title, item.body];
    case 'CHECKLIST': return [item.title, ...item.items];
    case 'SUMMARY': return [item.title, ...item.points];
    case 'QUESTION': return [item.prompt, item.description, ...item.options.map((o) => o.text), item.explanationCorrect, item.explanationIncorrect, item.hint ?? ''];
    default: return [];
  }
}

function labelOf(item: CourseItem): string {
  const trim = (s: string) => (s.length > 70 ? `${s.slice(0, 67)}…` : s);
  if (item.type === 'QUESTION') return `Question : ${trim(item.prompt) || '(sans intitulé)'}`;
  return trim(item.title) || '(sans titre)';
}

const STOP = new Set(['le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'd', 'l', 'et', 'ou', 'à', 'a', 'au', 'aux', 'en', 'que', 'qui', 'quoi', 'est', 'sont', 'ce', 'cet', 'cette', 'ces', 'vous', 'votre', 'vos', 'pour', 'par', 'sur', 'dans', 'avec', 'sans', 'ne', 'pas', 'plus', 'si', 'il', 'elle', 'on', 'se', 'sa', 'son', 'ses']);
function tokens(text: string): Set<string> {
  return new Set(norm(text).split(' ').filter((w) => w.length > 2 && !STOP.has(w)));
}
function similarity(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let shared = 0;
  for (const w of ta) if (tb.has(w)) shared += 1;
  return shared / (ta.size + tb.size - shared);
}

function questionIssues(q: QuestionItem): Array<Omit<QualityIssue, 'itemId' | 'label'>> {
  const issues: Array<Omit<QualityIssue, 'itemId' | 'label'>> = [];
  if (!q.prompt.trim()) { issues.push({ kind: 'empty', message: 'La question n’a pas d’intitulé.', drop: true }); return issues; }
  const texts = q.options.map((o) => norm(o.text));
  if (q.kind !== 'TRUE_FALSE' && (q.options.length < 2 || texts.some((t) => !t))) { issues.push({ kind: 'inconsistent-answers', message: 'Moins de deux réponses, ou une réponse vide.', drop: true }); return issues; }
  if (q.correctOptionIds.length === 0) { issues.push({ kind: 'no-correct-answer', message: 'Aucune bonne réponse n’est définie.', drop: true }); return issues; }
  if (q.kind !== 'TRUE_FALSE' && new Set(texts).size !== texts.length) issues.push({ kind: 'inconsistent-answers', message: 'Deux réponses sont identiques.', drop: true });
  if (q.kind === 'SINGLE' && q.correctOptionIds.length !== 1) issues.push({ kind: 'inconsistent-answers', message: 'Un choix unique avec plusieurs bonnes réponses.', drop: true });
  if (q.kind === 'MULTIPLE' && q.correctOptionIds.length >= q.options.length) issues.push({ kind: 'inconsistent-answers', message: 'Toutes les réponses sont bonnes : la question ne vérifie rien.', drop: true });
  if (!q.explanationCorrect.trim() || !q.explanationIncorrect.trim()) issues.push({ kind: 'missing-explanation', message: 'Il manque l’explication de la réponse.', drop: false });
  return issues;
}

function emptyIssue(item: CourseItem): string | null {
  switch (item.type) {
    case 'SLIDE': return !item.title.trim() || stripHtml(item.content).length < 40 ? 'Diapositive vide ou trop courte.' : null;
    case 'KEY_POINT': case 'SECURITY_TIP': return !item.title.trim() || item.body.trim().length < 15 ? 'Titre ou texte manquant.' : null;
    case 'CHECKLIST': return !item.title.trim() || item.items.filter((l) => l.trim()).length < 2 ? 'Une checklist a besoin d’un titre et d’au moins deux lignes.' : null;
    case 'SUMMARY': return !item.title.trim() || item.points.filter((l) => l.trim()).length < 2 ? 'Un récapitulatif a besoin d’un titre et d’au moins deux points.' : null;
    default: return null;
  }
}

export type GeneratedReview = {
  /** The proposal without the contents that cannot work. */
  sections: CourseSection[];
  /** Removed from the proposal. */
  dropped: QualityIssue[];
  /** Kept, but worth the author's attention. */
  notes: QualityIssue[];
};

export function reviewGenerated(sections: CourseSection[], objectives: string[] = []): GeneratedReview {
  const dropped: QualityIssue[] = [];
  const notes: QualityIssue[] = [];
  const flat = sections.flatMap((s) => s.items);
  const droppedIds = new Set<string>();
  const add = (item: CourseItem, issue: Omit<QualityIssue, 'itemId' | 'label'>) => {
    const full: QualityIssue = { ...issue, itemId: item.id, label: labelOf(item) };
    if (issue.drop) { dropped.push(full); droppedIds.add(item.id); } else notes.push(full);
  };

  const keptPrompts: Array<{ prompt: string }> = [];
  const keptTitles = new Map<string, string>();
  const keptBodies: Array<{ id: string; body: string }> = [];
  for (const item of flat) {
    const empty = emptyIssue(item);
    if (empty) { add(item, { kind: 'empty', message: empty, drop: true }); continue; }
    const referring = learnerText(item).some(refersToSource);
    if (referring) add(item, { kind: 'source-reference', message: 'Renvoie à un document que l’apprenant ne voit pas.', drop: item.type === 'QUESTION' });
    if (droppedIds.has(item.id)) continue;
    if (item.type === 'QUESTION') {
      for (const issue of questionIssues(item)) add(item, issue);
      if (droppedIds.has(item.id)) continue;
      const repeated = keptPrompts.some((k) => similarity(k.prompt, item.prompt) >= 0.8);
      if (repeated) { add(item, { kind: 'duplicate', message: 'Cette question répète une autre question.', drop: true }); continue; }
      keptPrompts.push({ prompt: item.prompt });
    } else {
      const title = norm('title' in item ? item.title : '');
      if (title && keptTitles.has(title)) add(item, { kind: 'duplicate', message: 'Même titre qu’un autre contenu.', drop: false });
      if (title) keptTitles.set(title, item.id);
      const body = item.type === 'SLIDE' ? stripHtml(item.content) : item.type === 'KEY_POINT' || item.type === 'SECURITY_TIP' ? item.body : '';
      if (body.length > 40) {
        const twin = keptBodies.find((k) => similarity(k.body, body) >= 0.85);
        if (twin) add(item, { kind: 'duplicate', message: 'Ce texte répète un autre contenu.', drop: false });
        keptBodies.push({ id: item.id, body });
      }
    }
  }
  for (const text of objectives) if (refersToSource(text)) notes.push({ kind: 'source-reference', message: `Un objectif renvoie à un document que l’apprenant ne voit pas : « ${text.slice(0, 80)} ».`, drop: false });

  const keptSections = sections.map((s) => ({ ...s, items: s.items.filter((i) => !droppedIds.has(i.id)) })).filter((s) => s.items.length > 0);
  const kept = keptSections.flatMap((s) => s.items);
  if (kept.length > 0) {
    if (kept[0].type === 'QUESTION') notes.push({ kind: 'structure', message: 'La formation commence par une question : un contenu qui explique devrait venir avant.', drop: false });
    if (!kept.some((i) => i.type === 'QUESTION')) notes.push({ kind: 'structure', message: 'Aucune question valide : ajoutez-en pour vérifier que l’essentiel est compris.', drop: false });
    if (kept.every((i) => i.type === 'QUESTION')) notes.push({ kind: 'structure', message: 'Aucun contenu qui explique : la formation n’est composée que de questions.', drop: false });
  }
  return { sections: keptSections, dropped, notes };
}

const hasQuestion = (review: GeneratedReview): boolean => review.sections.some((s) => s.items.some((i) => i.type === 'QUESTION'));

/** One regeneration is worth its cost only when the defects are the kind a second try fixes and there are enough of them to matter — or when the course
 * has no question at all, which a training cannot do without. */
export function shouldRegenerate(review: GeneratedReview, total: number): boolean {
  if (total === 0) return true;
  const kept = total - review.dropped.length;
  if (kept > 0 && !hasQuestion(review)) return true;
  return review.dropped.some((d) => d.kind === 'source-reference') || review.dropped.length >= 2 || kept < Math.min(4, total);
}

/** What the model is told on the corrective try: the defects, by position, never the whole proposal again. */
export function correctionMessage(review: GeneratedReview, flatBefore: CourseItem[]): string {
  const lines = review.dropped.map((d) => {
    const position = flatBefore.findIndex((i) => i.id === d.itemId) + 1;
    return `- ${position > 0 ? `contenu n°${position}` : 'un contenu'} (${d.label ?? ''}) : ${d.message}`;
  });
  if (review.sections.length > 0 && !hasQuestion(review)) lines.push('- la proposition ne contient aucune question valide : ajoute les questions demandées (mises en situation, une bonne réponse, explications).');
  return `Ta proposition précédente a été contrôlée et pose ces problèmes :\n${lines.join('\n')}\nRefais la proposition COMPLÈTE en les corrigeant : l'apprenant ne voit jamais le document source (ne le mentionne jamais, ne dis jamais « selon le document »), chaque question a une bonne réponse claire, des réponses distinctes et plausibles, et une explication. Ne répète aucune question.`;
}
