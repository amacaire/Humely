import type { CourseItemType } from './course-content';
import type { TrainingDifficulty } from './training';

/** Mirrors api/src/training/training-model.ts (+ GET /trainings/models): a published Humely course a new course can start from, summarised for the gallery. */
export type TrainingModel = {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty: TrainingDifficulty | null;
  durationMinutes: number | null;
  thumbnailUrl: string | null;
  contentCount: number;
  questionCount: number;
  interactiveCount: number;
  outline: Array<{ type: CourseItemType; label: string }>;
};

export const ALL_THEMES = 'all';

/** The themes present in the gallery, in a stable order, so the filter only offers what exists. */
export function themesOf(models: readonly TrainingModel[]): string[] {
  return [...new Set(models.map((m) => m.category))].sort((a, b) => a.localeCompare(b, 'fr'));
}

export function filterModels(models: readonly TrainingModel[], theme: string): TrainingModel[] {
  return theme === ALL_THEMES ? [...models] : models.filter((m) => m.category === theme);
}

/** "5 contenus · 2 questions": what the model is made of, in the words of the gallery. */
export function modelSizeLabel(model: Pick<TrainingModel, 'contentCount' | 'questionCount' | 'interactiveCount'>): string {
  const parts = [`${model.contentCount} contenu${model.contentCount > 1 ? 's' : ''}`];
  if (model.questionCount > 0) parts.push(`${model.questionCount} question${model.questionCount > 1 ? 's' : ''}`);
  if (model.interactiveCount > 0) parts.push(`${model.interactiveCount} activité${model.interactiveCount > 1 ? 's' : ''} interactive${model.interactiveCount > 1 ? 's' : ''}`);
  return parts.join(' · ');
}
