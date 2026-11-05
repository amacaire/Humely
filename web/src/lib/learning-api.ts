import { publicApiFetch } from './api';
import type { Reward } from './gamification-types';
import type { LearningView, Locale, QuizFeedbackData } from './learning-types';

// The secret token is the only identifier ever sent; bodies carry ids and integers only — never text typed by a person.
const base = (token: string) => `/public/learning/${encodeURIComponent(token)}`;

export type ClientEvent =
  | { type: 'TEACHABLE_MOMENT_STARTED'; locale?: Locale }
  | { type: 'QUIZ_STARTED' }
  | { type: 'RED_FLAG_VIEWED' | 'RED_FLAG_EXPLORED'; flagId: string }
  | { type: 'SPOT_COMPLETED'; found: number; total: number };

export const learningApi = {
  get: (token: string, lang?: Locale) => publicApiFetch<LearningView>(`${base(token)}${lang ? `?lang=${lang}` : ''}`),
  event: (token: string, event: ClientEvent) => publicApiFetch<{ recorded: boolean }>(`${base(token)}/events`, { method: 'POST', body: JSON.stringify(event) }),
  answer: (token: string, questionId: string, answers: number[]) => publicApiFetch<QuizFeedbackData>(`${base(token)}/quiz/answer`, { method: 'POST', body: JSON.stringify({ questionId, answers }) }),
  complete: (token: string) => publicApiFetch<{ completed: boolean; alreadyCompleted?: boolean; reward?: Reward | null }>(`${base(token)}/complete`, { method: 'POST' }),
};
