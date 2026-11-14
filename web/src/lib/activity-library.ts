import type { CourseItem } from './course-content';
import type { TrainingDifficulty } from './training';

// Mirrors api/src/training/course-activity.ts + course-activity.service.ts (GET /trainings/activity-templates): the interactive activities Humely designs and organisations pick.

export type ActivityParameterKind = 'text' | 'person';
/** A value an author may customise: what the organisation sees (the derived-form patterns never leave the server). */
export type ActivityParameter = { key: string; label: string; hint: string; kind: ActivityParameterKind; defaultValue: string; maxLength: number };

export type ActivityTemplate = {
  id: string;
  kind: string;
  title: string;
  description: string;
  objective: string;
  category: string;
  difficulty: TrainingDifficulty | null;
  durationMinutes: number | null;
  version: number;
  parameters: ActivityParameter[];
  /** The activity with its default values: what the learner would see. */
  preview: CourseItem | null;
};

export const ACTIVITY_KIND_LABEL: Record<string, string> = {
  EMAIL_HOTSPOT: 'E-mail à examiner',
  INBOX_INVESTIGATION: 'Boîte mail',
  SCENARIO: 'Scénario',
  MATCHING_GAME: 'Jeu d’association',
  PASSWORD_SIMULATOR: 'Simulateur',
};

export const initialValues = (parameters: readonly ActivityParameter[]): Record<string, string> => Object.fromEntries(parameters.map((p) => [p.key, p.defaultValue]));

/** What a typed value is refused for, in words — the same rules as the server (which has the last word). */
export function valueProblem(parameter: ActivityParameter, raw: string): string | null {
  const text = raw.replace(/[<>{}]/g, '').replace(/\s+/g, ' ').trim();
  if (text === '') return 'Indiquez une valeur.';
  if (text.length > parameter.maxLength) return `${parameter.maxLength} caractères au plus.`;
  if (parameter.kind === 'person' && text.split(' ').length < 2) return 'Indiquez le prénom et le nom.';
  return null;
}

/** The first problem of each field that has one (none = the form can be sent). */
export function formProblems(parameters: readonly ActivityParameter[], values: Record<string, string>): Record<string, string> {
  const problems: Record<string, string> = {};
  for (const parameter of parameters) {
    const problem = valueProblem(parameter, values[parameter.key] ?? '');
    if (problem) problems[parameter.key] = problem;
  }
  return problems;
}

/** The kinds present in a list of templates, in a stable order, for the filter. */
export function kindsOf(templates: readonly ActivityTemplate[]): string[] {
  const order = Object.keys(ACTIVITY_KIND_LABEL);
  return [...new Set(templates.map((t) => t.kind))].sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

/** The activity kinds as an admin sees them (the template list and the studio): the same words everywhere. */
export type AdminActivityTemplate = Omit<ActivityTemplate, 'parameters'> & {
  status: 'DRAFT' | 'PUBLISHED' | 'RETIRED';
  publishedAt: string | null;
  updatedAt: string;
  uses: number;
  content: CourseItem;
  /** Parameters in their stored shape, with the derived forms. */
  parameters: Array<ActivityParameter & { aliases: Array<{ literal: string; pattern: string }> }>;
};
export const TEMPLATE_STATUS_LABEL: Record<AdminActivityTemplate['status'], string> = { DRAFT: 'Brouillon', PUBLISHED: 'Publié', RETIRED: 'Retiré' };
