import type { AdminActivityTemplate } from './activity-library';

// The admin's form for an activity template, as plain functions (tested): from the stored template to the editable fields and back to what the API takes.

export type AliasDraft = { literal: string; pattern: string };
export type ParameterDraft = { label: string; kind: 'text' | 'person'; defaultValue: string; hint: string; maxLength: string; aliases: AliasDraft[] };
export type TemplateDraft = { title: string; description: string; objective: string; category: string; difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | null; durationMinutes: string; parameters: ParameterDraft[] };

export const MAX_PARAMETERS = 5;
export const blankParameter = (): ParameterDraft => ({ label: '', kind: 'text', defaultValue: '', hint: '', maxLength: '60', aliases: [] });

export function draftFromTemplate(template: Pick<AdminActivityTemplate, 'title' | 'description' | 'objective' | 'category' | 'difficulty' | 'durationMinutes' | 'parameters'>): TemplateDraft {
  return {
    title: template.title,
    description: template.description,
    objective: template.objective,
    category: template.category,
    difficulty: template.difficulty,
    durationMinutes: template.durationMinutes === null ? '' : String(template.durationMinutes),
    parameters: template.parameters.map((p) => ({ label: p.label, kind: p.kind, defaultValue: p.defaultValue, hint: p.hint, maxLength: String(p.maxLength), aliases: p.aliases.map((a) => ({ ...a })) })),
  };
}

/** A parameter's key, made from its label ("Nom du dirigeant" -> "nom_du_dirigeant"), unique among the keys already taken. */
export function keyFromLabel(label: string, taken: ReadonlySet<string>): string {
  const base = label.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24) || 'parametre';
  const start = /^[a-z]/.test(base) ? base : `p_${base}`;
  let key = start;
  for (let n = 2; taken.has(key); n += 1) key = `${start.slice(0, 26)}_${n}`;
  return key;
}

/** What the form still lacks before it can be sent, in words (the server checks the rest, against the activity's own content). */
export function draftProblems(draft: TemplateDraft): string[] {
  const problems: string[] = [];
  if (!draft.title.trim()) problems.push('Donnez un nom au modèle.');
  draft.parameters.forEach((p, i) => {
    const where = `Paramètre ${i + 1}`;
    if (!p.label.trim()) problems.push(`${where} : donnez-lui un libellé.`);
    if (p.defaultValue.trim().length < 2) problems.push(`${where} : indiquez le texte qu’il remplace (au moins 2 caractères).`);
    if (p.aliases.some((a) => !a.literal.trim() || !a.pattern.trim())) problems.push(`${where} : une forme dérivée est incomplète.`);
  });
  if (draft.durationMinutes.trim() !== '' && !(Number(draft.durationMinutes) >= 1 && Number(draft.durationMinutes) <= 480)) problems.push('La durée doit être comprise entre 1 et 480 minutes.');
  return problems;
}

/** The body the API takes (without the activity itself, added by the caller when it creates or replaces it). */
export function bodyFromDraft(draft: TemplateDraft) {
  const taken = new Set<string>();
  return {
    title: draft.title.trim(),
    description: draft.description.trim(),
    objective: draft.objective.trim(),
    category: draft.category,
    difficulty: draft.difficulty,
    durationMinutes: draft.durationMinutes.trim() === '' ? null : Number(draft.durationMinutes),
    parameters: draft.parameters.map((p) => {
      const key = keyFromLabel(p.label, taken);
      taken.add(key);
      return { key, label: p.label.trim(), hint: p.hint.trim(), kind: p.kind, defaultValue: p.defaultValue.trim(), maxLength: Number(p.maxLength) || 60, aliases: p.aliases.map((a) => ({ literal: a.literal.trim(), pattern: a.pattern.trim() })) };
    }),
  };
}
