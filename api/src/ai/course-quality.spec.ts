import type { CourseItem, CourseSection, QuestionItem } from '../training/course-content';
import { correctionMessage, refersToSource, reviewGenerated, shouldRegenerate } from './course-quality';

const section = (items: CourseItem[]): CourseSection[] => [{ id: 's', title: '', items }];
const teach = (id: string, title = `Titre ${id}`, body = 'Un texte suffisamment long pour être un vrai contenu pédagogique.'): CourseItem => ({ id, type: 'KEY_POINT', title, body });
const question = (id: string, over: Partial<QuestionItem> = {}): QuestionItem => ({
  id, type: 'QUESTION', kind: 'SINGLE', prompt: `Que faites-vous face au message ${id} ?`, description: '',
  options: [{ id: `${id}a`, text: 'Je clique sur le lien' }, { id: `${id}b`, text: 'Je le signale à l’équipe sécurité' }, { id: `${id}c`, text: 'Je le transfère à un collègue' }],
  correctOptionIds: [`${id}b`], explanationCorrect: 'Signaler protège tout le monde.', explanationIncorrect: 'Cliquer ou transférer expose l’entreprise.', ...over,
});

describe('refersToSource', () => {
  it.each([
    'Selon le document, laquelle de ces propositions est exacte ?',
    'D’après le texte fourni, que faut-il faire ?',
    'Le document indique que les mots de passe doivent faire douze caractères.',
    'Dans la section « Notions à maîtriser », on trouve…',
    'Quel rôle le COMEX joue-t-il dans le projet décrit ?',
    'Comme mentionné dans le PDF, il faut signaler.',
    'Le cahier des charges précise ce point.',
    '<p>Selon le document source, vous devez…</p>',
  ])('flags a reference to the document: %s', (text) => expect(refersToSource(text)).toBe(true));

  it.each([
    'Selon votre politique de sécurité, un mot de passe fait douze caractères.',
    'Ouvrez le document PDF joint seulement si vous attendiez ce message.',
    'Un expéditeur inconnu vous envoie un fichier : que faites-vous ?',
    'La section Finance vous demande un virement urgent.',
    'Le texte du message est rempli de fautes.',
  ])('does not flag a legitimate sentence: %s', (text) => expect(refersToSource(text)).toBe(false));
});

describe('reviewGenerated', () => {
  it('keeps a sound proposal untouched', () => {
    const review = reviewGenerated(section([teach('1'), teach('2', 'Autre titre', 'Un autre texte pédagogique, différent du premier, assez long aussi.'), question('q1')]));
    expect(review.dropped).toEqual([]);
    expect(review.notes).toEqual([]);
    expect(review.sections[0].items).toHaveLength(3);
  });

  it('removes a question that refers to the document and says why', () => {
    const review = reviewGenerated(section([teach('1'), question('q1', { prompt: 'Selon le document, que faut-il faire d’un message suspect ?' })]));
    expect(review.dropped).toHaveLength(1);
    expect(review.dropped[0]).toMatchObject({ kind: 'source-reference', itemId: 'q1', drop: true });
    expect(review.sections[0].items.map((i) => i.id)).toEqual(['1']);
  });

  it('keeps a teaching content that refers to the document, as a note the author sees', () => {
    const review = reviewGenerated(section([teach('1', 'Les règles', 'Le document précise que le mot de passe fait douze caractères au moins.'), question('q1')]));
    expect(review.dropped).toEqual([]);
    expect(review.notes.map((n) => n.kind)).toContain('source-reference');
    expect(review.sections[0].items).toHaveLength(2);
  });

  it('removes a question without a right answer, one with a single option, with identical options, and a single-choice with two right answers', () => {
    const review = reviewGenerated(section([
      teach('1'),
      question('q1', { correctOptionIds: [] }),
      question('q2', { prompt: 'Une autre question sur les pièces jointes ?', options: [{ id: 'x', text: 'Seule réponse' }], correctOptionIds: ['x'] }),
      question('q3', { prompt: 'Comment reconnaître un faux site de connexion ?', options: [{ id: 'a', text: 'Même réponse' }, { id: 'b', text: 'même  réponse' }, { id: 'c', text: 'Autre' }], correctOptionIds: ['a'] }),
      question('q4', { prompt: 'Que vérifier avant de payer une facture inhabituelle ?', correctOptionIds: ['q4a', 'q4b'] }),
    ]));
    expect(review.dropped.map((d) => d.itemId)).toEqual(['q1', 'q2', 'q3', 'q4']);
    expect(review.dropped.map((d) => d.kind)).toEqual(['no-correct-answer', 'inconsistent-answers', 'inconsistent-answers', 'inconsistent-answers']);
  });

  it('removes a multiple-choice question where every answer is right', () => {
    const q = question('q1', { kind: 'MULTIPLE', correctOptionIds: ['q1a', 'q1b', 'q1c'] });
    expect(reviewGenerated(section([teach('1'), q])).dropped[0].kind).toBe('inconsistent-answers');
  });

  it('accepts a true/false question', () => {
    const tf = question('t', { kind: 'TRUE_FALSE', options: [{ id: 'true', text: 'Vrai' }, { id: 'false', text: 'Faux' }], correctOptionIds: ['false'] });
    expect(reviewGenerated(section([teach('1'), tf])).dropped).toEqual([]);
  });

  it('removes empty contents and keeps the others', () => {
    const review = reviewGenerated(section([
      teach('1'),
      { id: 'e1', type: 'KEY_POINT', title: '', body: '' },
      { id: 'e2', type: 'SLIDE', title: 'Titre', content: '<p>court</p>' },
      { id: 'e3', type: 'CHECKLIST', title: 'À vérifier', items: ['une seule ligne'] },
    ]));
    expect(review.dropped.map((d) => d.itemId)).toEqual(['e1', 'e2', 'e3']);
    expect(review.dropped.every((d) => d.kind === 'empty')).toBe(true);
  });

  it('removes a question that repeats another and notes a repeated title', () => {
    const review = reviewGenerated(section([
      teach('1', 'Les liens'),
      teach('2', 'Les liens', 'Un texte entièrement différent sur un tout autre sujet, la double authentification.'),
      question('q1', { prompt: 'Que faire en recevant un message suspect de la banque ?' }),
      question('q2', { prompt: 'Que faire en recevant un message suspect de la banque ?' }),
    ]));
    expect(review.dropped.map((d) => [d.itemId, d.kind])).toEqual([['q2', 'duplicate']]);
    expect(review.notes.some((n) => n.kind === 'duplicate' && n.itemId === '2')).toBe(true);
  });

  it('notes a missing explanation without removing the question', () => {
    const review = reviewGenerated(section([teach('1'), question('q1', { explanationIncorrect: '' })]));
    expect(review.dropped).toEqual([]);
    expect(review.notes[0]).toMatchObject({ kind: 'missing-explanation', itemId: 'q1' });
  });

  it('notes a weak structure: question first, no question, only questions', () => {
    expect(reviewGenerated(section([question('q1'), teach('1')])).notes.some((n) => n.kind === 'structure')).toBe(true);
    expect(reviewGenerated(section([teach('1')])).notes.some((n) => /Aucune question valide/.test(n.message))).toBe(true);
    expect(reviewGenerated(section([question('q1'), question('q2', { prompt: 'Tout autre sujet : le télétravail et le Wi-Fi public ?' })])).notes.some((n) => /que de questions/.test(n.message))).toBe(true);
  });

  it('drops a section that ends up empty and flags a source-referring objective', () => {
    const sections: CourseSection[] = [{ id: 's1', title: 'A', items: [teach('1')] }, { id: 's2', title: 'B', items: [{ id: 'e', type: 'KEY_POINT', title: '', body: '' }] }];
    const review = reviewGenerated(sections, ['Nommer les référentiels cités dans le document']);
    expect(review.sections.map((s) => s.id)).toEqual(['s1']);
    expect(review.notes.some((n) => n.kind === 'source-reference' && !n.itemId)).toBe(true);
  });
});

describe('shouldRegenerate and correctionMessage', () => {
  const flat = [teach('1'), teach('2', 'T2', 'Un second texte pédagogique suffisamment long pour compter.'), teach('3', 'T3', 'Un troisième texte pédagogique suffisamment long pour compter aussi.'), teach('4', 'T4', 'Un quatrième texte pédagogique, différent, également assez long.'), question('q1', { prompt: 'Selon le document, que faire ?' })];

  it('asks for one more try when a question referred to the document', () => {
    const review = reviewGenerated(section(flat));
    expect(shouldRegenerate(review, flat.length)).toBe(true);
  });

  it('does not when the proposal is sound, or only has soft notes', () => {
    const sound = [teach('1'), teach('2', 'T2', 'Un second texte pédagogique suffisamment long pour compter.'), teach('3', 'T3', 'Un troisième texte pédagogique suffisamment long pour compter aussi.'), teach('4', 'T4', 'Un quatrième texte pédagogique, différent, également assez long.'), question('q1', { explanationCorrect: '' })];
    expect(shouldRegenerate(reviewGenerated(section(sound)), sound.length)).toBe(false);
  });

  it('asks again when the course has no question at all, and says so', () => {
    const noQuestion = [teach('1'), teach('2', 'T2', 'Un second texte pédagogique suffisamment long pour compter.'), teach('3', 'T3', 'Un troisième texte pédagogique suffisamment long pour compter aussi.'), teach('4', 'T4', 'Un quatrième texte pédagogique, différent, également assez long.')];
    const review = reviewGenerated(section(noQuestion));
    expect(shouldRegenerate(review, noQuestion.length)).toBe(true);
    expect(correctionMessage(review, noQuestion)).toContain('aucune question valide');
  });

  it('asks again when nothing usable is left', () => {
    expect(shouldRegenerate(reviewGenerated(section([])), 0)).toBe(true);
  });

  it('lists the refused contents by position, without repeating the proposal', () => {
    const message = correctionMessage(reviewGenerated(section(flat)), flat);
    expect(message).toContain('contenu n°5');
    expect(message).toContain('ne le mentionne jamais');
    expect(message.length).toBeLessThan(900);
  });
});
