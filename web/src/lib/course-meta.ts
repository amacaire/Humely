import { metaLine, type TrainingCardData } from './training';

/** What tells two courses apart when their titles are the same: theme, length and level, and whose it is (Humely's or the organisation's). */
export function courseMeta(course: Pick<TrainingCardData, 'category' | 'durationMinutes' | 'difficulty' | 'isPlatform'>): string {
  return [course.category, metaLine(course), course.isPlatform ? 'Humely' : 'Votre organisation'].filter(Boolean).join(' · ');
}
