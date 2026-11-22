// What the e-mail creation page decides, as pure functions: how the few guided choices become the free-text brief the generator already understands, which starting points are offered,
// which variables a generated draft uses. No React here. The generator itself is unchanged: it still receives `{ kind, brief, image? }` (api/src/ai/template-generation.*) — the
// guided fields only write a better brief, in plain French, so nothing the server validates or secures is bypassed.

/** The server refuses a longer brief (api/src/ai/template-generation.controller.ts MAX_BRIEF_LENGTH). */
export const BRIEF_MAX = 2000;
/** What the person writes freely: the rest of the budget is kept for the guided lines. */
export const DESCRIPTION_MAX = 1400;

export type Tone = 'professional' | 'urgent' | 'friendly';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';

export const TONES: Array<{ value: Tone; label: string; line: string }> = [
  { value: 'professional', label: 'Professionnel', line: 'Ton professionnel, posé et courtois.' },
  { value: 'urgent', label: 'Urgent', line: 'Ton urgent mais professionnel : une échéance proche, sans exagération.' },
  { value: 'friendly', label: 'Cordial', line: 'Ton cordial et détendu, comme entre collègues.' },
];

/** The same three levels as the scenario library, said as what they change in the message. */
export const DIFFICULTIES: Array<{ value: Difficulty; label: string; hint: string; line: string }> = [
  { value: 'EASY', label: 'Facile', hint: 'Des indices bien visibles', line: 'Niveau de difficulté : facile — le message contient des indices évidents (adresse d’expéditeur douteuse, ton alarmiste, formulation maladroite) pour s’entraîner à les repérer.' },
  { value: 'MEDIUM', label: 'Intermédiaire', hint: 'Plausible, quelques indices', line: 'Niveau de difficulté : intermédiaire — un message plausible, avec quelques indices à repérer (urgence, formulation un peu inhabituelle).' },
  { value: 'HARD', label: 'Difficile', hint: 'Très soigné, indices subtils', line: 'Niveau de difficulté : difficile — un message très soigné et crédible, avec seulement un ou deux indices subtils.' },
];

/** Starting points: a scenario sentence to adjust, and the category it belongs to. Each is something the generator can really build (headings, paragraphs, a button, an alert — a link to the simulation). */
export type Suggestion = { id: string; label: string; text: string; category: string };
export const SUGGESTIONS: Suggestion[] = [
  { id: 'account', label: 'Mise à jour du compte', category: 'IT', text: 'Un e-mail du service informatique qui informe les collaborateurs que leur compte professionnel doit être mis à jour avant la fin de la semaine, avec un bouton pour confirmer leurs informations.' },
  { id: 'document', label: 'Document partagé', category: 'Collaboration', text: 'Un collègue partage un document sur l’espace de stockage de l’entreprise (« Point budget — version à relire ») et invite à le consulter grâce à un bouton.' },
  { id: 'invoice', label: 'Facture à consulter', category: 'Finance', text: 'Un fournisseur envoie une facture en attente de validation, avec un bouton pour la consulter sur son portail avant la date d’échéance.' },
  { id: 'parcel', label: 'Colis non livré', category: 'Livraison', text: 'Un transporteur indique qu’un colis n’a pas pu être livré et propose de replanifier la livraison grâce à un lien.' },
  { id: 'hr', label: 'Message des RH', category: 'RH', text: 'Le service RH annonce qu’un nouveau document (règlement intérieur) est disponible dans l’espace collaborateur et doit être consulté avant vendredi.' },
  { id: 'security', label: 'Alerte de sécurité', category: 'IT', text: 'Une alerte de sécurité signale une connexion inhabituelle sur le compte du collaborateur et lui demande de vérifier son activité sans attendre.' },
  { id: 'meeting', label: 'Invitation à une réunion', category: 'Collaboration', text: 'Un partenaire invite à une réunion en visioconférence, avec un bouton pour rejoindre et confirmer sa présence.' },
];

/** The categories offered when naming the template — the historical five, plus those the starting points above belong to. */
export const CATEGORIES = ['Général', 'Finance', 'RH', 'IT', 'Microsoft 365', 'Livraison', 'Collaboration'];

export type BriefInput = {
  description: string;
  /** Who the message pretends to come from. */
  sender: string;
  tone: Tone | null;
  difficulty: Difficulty | null;
  /** What the readers should learn to spot. */
  goal: string;
  /** The language the message is written in, as a label ("English"); null = the default (French), nothing to say. */
  language: string | null;
};

/** The guided lines, in reading order — only the ones the person filled in. */
export function guidedLines(input: BriefInput): string[] {
  const line = (label: string, value: string) => (value.trim() ? `${label} : ${value.trim().replace(/[.\s]+$/, '')}.` : null);
  return [
    line('Expéditeur imité', input.sender),
    input.tone ? TONES.find((t) => t.value === input.tone)?.line ?? null : null,
    input.difficulty ? DIFFICULTIES.find((d) => d.value === input.difficulty)?.line ?? null : null,
    line('Objectif pédagogique', input.goal),
    input.language ? `Rédige le message en ${input.language}.` : null,
  ].filter((l): l is string => l !== null);
}

/** The brief sent to the generator: what the person wrote, then the guided lines. Never longer than the server accepts: if it would be, the description is cut (never the guided lines). */
export function composeBrief(input: BriefInput): string {
  return joinBrief(input.description, guidedLines(input));
}

/** A description followed by guided lines, never longer than the server accepts: if it would be, the description is cut (never the lines). */
export function joinBrief(description: string, lines: string[]): string {
  const tail = lines.length > 0 ? `\n${lines.join('\n')}` : '';
  const room = Math.max(0, BRIEF_MAX - tail.length);
  return `${description.trim().slice(0, room)}${tail}`.trim();
}

/** Whether the description is enough to ask: a few words, not a single one. */
export const describedEnough = (description: string) => description.trim().split(/\s+/).filter(Boolean).length >= 3;

export type DraftVariable = { token: string; label: string };

/** The `{{variables}}` a generated document really uses (the generator may only use the known ones: an unknown one stays displayed as typed). */
export function variablesOf(blocks: unknown, known: ReadonlyArray<{ token: string; label: string }>): { used: DraftVariable[]; unknown: string[] } {
  const found = [...new Set([...JSON.stringify(blocks ?? {}).matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]))];
  const byToken = new Map(known.map((v) => [v.token, v.label]));
  return { used: found.filter((t) => byToken.has(t)).map((token) => ({ token, label: byToken.get(token)! })), unknown: found.filter((t) => !byToken.has(t)) };
}

/** What the generator's own error codes mean for the person, in plain words (the server's message stays the fallback). */
export function aiErrorMessage(error: { code?: string; status?: number; message?: string } | null | undefined): { title: string; text: string; manual: boolean } {
  const code = error?.code;
  if (code === 'AI_ASSISTANT_DISABLED') return { title: 'L’assistant IA est désactivé', text: 'Un administrateur peut l’activer dans les paramètres de l’organisation. En attendant, vous pouvez créer votre modèle à la main.', manual: true };
  if (code === 'QUOTA_EXCEEDED' || error?.status === 429) return { title: 'Limite d’utilisation atteinte', text: error?.message || 'Le quota de générations de votre offre est atteint pour cette période.', manual: true };
  if (error?.status === 403) return { title: 'Action non autorisée', text: error?.message || 'Votre rôle ne permet pas de générer un modèle.', manual: true };
  return { title: 'La génération n’a pas abouti', text: error?.message || 'Réessayez dans un instant, ou reformulez votre description.', manual: false };
}
