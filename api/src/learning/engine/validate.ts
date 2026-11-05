import { LOCALES, type TeachableMoment } from './types';

export interface ContentIssue {
  level: 'error' | 'warning';
  code: string;
  message: string;
}

/**
 * Publication check for a learning experience (used by the admin preview and by tests).
 * Errors block publication; warnings mean "simple scenario", not "broken".
 */
export function validateTeachableMoment(m: TeachableMoment): { ok: boolean; issues: ContentIssue[] } {
  const issues: ContentIssue[] = [];
  const err = (code: string, message: string) => issues.push({ level: 'error', code, message });
  const warn = (code: string, message: string) => issues.push({ level: 'warning', code, message });

  if (!/^PHISHING_[A-Z0-9]+_V\d+$/.test(m.contentVersion)) err('VERSION', 'contentVersion manquante ou invalide.');
  if (!(LOCALES as readonly string[]).includes(m.locale)) err('LOCALE', 'Langue non supportée.');
  if (m.learningObjectives.length < 1) err('OBJECTIVES', 'Au moins un objectif pédagogique est requis.');
  if (m.actions.steps.length < 2) err('ACTIONS', 'Au moins deux actions recommandées sont requises.');
  if (m.quiz.length < 2) err('QUIZ', 'Au moins deux questions de quiz sont requises.');
  for (const q of m.quiz) if (q.options.length < 2) err('QUIZ_OPTIONS', `La question « ${q.id} » a moins de deux réponses.`);
  if (m.redFlags.length < 2) (m.scenario.present ? warn : err)('RED_FLAGS', 'Au moins deux indices sont attendus.');
  // Detected flags come from a generic analysis of the message: they can miss the real tell or point at a harmless detail.
  if (m.flagsSource === 'detected') warn('FLAGS_AUTO_DETECTED', 'Les indices de ce scénario sont détectés automatiquement. Renseignez les « Points d’attention pédagogiques » du scénario pour garantir qu’ils correspondent au vrai piège.');

  const haystack = { sender: `${m.scenario.senderName ?? ''} ${m.scenario.senderEmail ?? ''}`.toLowerCase(), subject: (m.scenario.subject ?? '').toLowerCase() };
  const bodyMarks = new Set(m.scenario.body.flat().filter((s) => s.kind === 'mark' || (s.kind === 'link' && s.flagId)).map((s) => (s.kind === 'mark' || s.kind === 'link' ? s.flagId : undefined)));
  for (const flag of m.redFlags) {
    const text = flag.target.text?.toLowerCase();
    if (flag.target.field === 'sender' && text && !haystack.sender.includes(text)) err('SELECTOR', `L’indice « ${flag.id} » vise une valeur absente de l’expéditeur.`);
    if (flag.target.field === 'subject' && text && !haystack.subject.includes(text)) err('SELECTOR', `L’indice « ${flag.id} » vise une valeur absente de l’objet.`);
    if (flag.target.field === 'body' && !bodyMarks.has(flag.id)) err('SELECTOR', `L’indice « ${flag.id} » n’est pas ancré dans le message.`);
    if (flag.target.field === 'link' && !m.scenario.body.flat().some((seg) => seg.kind === 'link')) err('SELECTOR', `L’indice « ${flag.id} » vise un lien absent du message.`);
    if (flag.source === 'ANALYSIS' && flag.evidence && flag.target.field !== 'none') {
      const source = `${haystack.sender} ${haystack.subject} ${m.scenario.body.flat().map((s) => s.text).join(' ').toLowerCase()}`;
      if (!source.includes(flag.evidence.toLowerCase())) err('EVIDENCE', `L’indice « ${flag.id} » cite une valeur absente du message.`);
    }
  }
  return { ok: !issues.some((i) => i.level === 'error'), issues };
}
