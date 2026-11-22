// What the question editor says about the question being written, as pure functions. Two kinds of lines, never mixed up:
//  - the requirements for publishing, which are exactly the blocking rules of `validateForPublish` (course-content.ts), said one field at a time;
//  - a few pedagogical tips, each one a measurable fact about the text (never an opinion on its meaning), shown at most three at a time.

import type { QuestionItem } from '../../lib/course-content';

export type Requirement = { id: 'prompt' | 'answers' | 'correct'; label: string; done: boolean; /** What to do, said when it is not done. */ todo: string };

const filled = (item: QuestionItem) => item.options.filter((o) => o.text.trim());

/** The requirements to publish, in the order they are written. An ordering question has no « correct answer » to mark: its order IS the answer. */
export function requirements(item: QuestionItem): Requirement[] {
  const empty = item.options.length - filled(item).length;
  const ordering = item.kind === 'ORDERING';
  const list: Requirement[] = [
    { id: 'prompt', label: 'La question est rédigée', done: item.prompt.trim().length > 0, todo: 'Rédigez la question posée à l’apprenant.' },
    { id: 'answers', label: ordering ? 'Toutes les étapes sont rédigées' : 'Toutes les réponses sont rédigées', done: item.kind === 'TRUE_FALSE' || empty === 0, todo: ordering ? `${empty} étape${empty > 1 ? 's' : ''} sans texte.` : `${empty} réponse${empty > 1 ? 's' : ''} sans texte : rédigez-les ou supprimez-les.` },
  ];
  if (!ordering) list.push({ id: 'correct', label: item.kind === 'MULTIPLE' ? 'Au moins une bonne réponse est cochée' : 'La bonne réponse est cochée', done: item.correctOptionIds.length > 0, todo: item.kind === 'MULTIPLE' ? 'Cochez chaque bonne réponse.' : 'Cochez la bonne réponse.' });
  return list;
}

const normal = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!?;:,]+$/, '');
const CATCH_ALL = /\b(toutes? (les )?(réponses|propositions)|aucune (de ces|des) (réponses|propositions)|les deux|tous? (les )?ci-dessus)\b/i;

/** Up to three tips, most useful first. Each is about something that can be seen in the text itself. */
export function tips(item: QuestionItem): string[] {
  const out: string[] = [];
  const texts = filled(item);
  const ordering = item.kind === 'ORDERING';
  const answered = !ordering && texts.length >= 2;

  if (item.explanationCorrect.trim() === '' || item.explanationIncorrect.trim() === '') {
    out.push(item.explanationCorrect.trim() === '' && item.explanationIncorrect.trim() === '' ? 'Ajoutez une explication : c’est ce que l’apprenant retient.' : 'Complétez l’explication des deux cas : l’apprenant se trompe aussi pour apprendre.');
  }
  if (item.kind !== 'TRUE_FALSE') {
    const seen = new Set<string>();
    if (texts.some((o) => { const key = normal(o.text); const dup = seen.has(key); seen.add(key); return dup; })) out.push('Deux réponses sont identiques : rendez-les distinctes.');
    if (texts.some((o) => CATCH_ALL.test(o.text))) out.push('Évitez « toutes les réponses » ou « aucune de ces réponses » : elles se devinent sans réfléchir.');
  }
  if (item.kind === 'SINGLE' && answered && item.correctOptionIds.length === 1) {
    const right = texts.find((o) => o.id === item.correctOptionIds[0]);
    const wrong = texts.filter((o) => o.id !== item.correctOptionIds[0]);
    if (right && wrong.length > 0 && right.text.trim().length >= 40 && right.text.trim().length > 1.8 * Math.max(...wrong.map((o) => o.text.trim().length))) out.push('La bonne réponse est nettement plus longue que les autres : elle se repère sans réfléchir.');
  }
  if (item.kind === 'MULTIPLE' && answered) {
    if (item.correctOptionIds.length === texts.length) out.push('Toutes les réponses sont cochées : la question n’évalue rien. Ajoutez un piège crédible.');
    else if (item.correctOptionIds.length === 1) out.push('Une seule bonne réponse est cochée : un choix unique serait plus clair.');
  }
  const hint = normal(item.hint ?? '');
  if (hint.length >= 6 && !ordering) {
    const right = texts.filter((o) => item.correctOptionIds.includes(o.id)).map((o) => normal(o.text)).filter((t) => t.length >= 6);
    if (right.some((t) => hint.includes(t))) out.push('L’indice contient la bonne réponse : donnez une piste, pas la solution.');
  }
  return out.slice(0, 3);
}

/** What the plan would show for this question: `todo` while a requirement is missing. Same rule as the publish dialog (checked against `itemIssues` in the tests). */
export const isComplete = (item: QuestionItem) => requirements(item).every((r) => r.done);
