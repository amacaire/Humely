import { HttpError } from './api';

export type TrainingScope = 'PLATFORM' | 'ORGANIZATION';
export type TrainingStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type TrainingDifficulty = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

export type TrainingCardData = {
  id: string;
  scope: TrainingScope;
  isPlatform: boolean;
  title: string;
  slug: string;
  description: string;
  thumbnailUrl: string | null;
  category: string;
  difficulty: TrainingDifficulty | null;
  durationMinutes: number | null;
  status: TrainingStatus;
  authorName: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Has a published Studio version: it can be assigned and played. A legacy Humely course (seeded before the studio) has none. */
  studio: boolean;
};

export type TrainingDetail = TrainingCardData & { canEdit: boolean; contentSummary: { steps: number; questions: number } };
export type Pagination = { page: number; limit: number; total: number; totalPages: number };
export type TrainingPage = { data: TrainingCardData[]; pagination: Pagination };

/** Suggested categories. The taxonomy is free text server-side (it already holds "Fondamentaux"…), so this only feeds the pickers. */
export const TRAINING_CATEGORIES = ['Fondamentaux', 'Phishing', 'Mots de passe', 'Authentification (MFA)', 'Ingénierie sociale', 'Sécurité e-mail', 'Télétravail', 'Protection des données', 'Sécurité générale'] as const;
export const DEFAULT_CATEGORY = 'Sécurité générale';

export const DIFFICULTY_LABEL: Record<TrainingDifficulty, string> = { BEGINNER: 'Débutant', INTERMEDIATE: 'Intermédiaire', ADVANCED: 'Avancé' };
export const STATUS_LABEL: Record<TrainingStatus, string> = { DRAFT: 'Brouillon', PUBLISHED: 'Publiée', ARCHIVED: 'Archivée' };

/** All the wording of the training screens in one place (ready to move to an i18n catalogue: the project has none yet). */
export const TEXT = {
  library: { title: 'Bibliothèque de formations', subtitle: 'Des formations prêtes à l’emploi, créées et tenues à jour par Humely : parcourez-les pour développer les bons réflexes de cybersécurité.', create: 'Créer une formation' },
  mine: { title: 'Mes formations', subtitle: 'Les formations créées par votre organisation : brouillons, formations publiées (prêtes à être assignées) et formations archivées.' },
  reports: { title: 'Rapports de formation', empty: 'Les rapports de formation apparaîtront ici.' },
} as const;

export function formatDuration(minutes: number | null): string | null {
  return minutes && minutes > 0 ? `${minutes} min` : null;
}

/** "10 min · Débutant", skipping whatever is unknown. */
export function metaLine(training: Pick<TrainingCardData, 'durationMinutes' | 'difficulty'>): string {
  return [formatDuration(training.durationMinutes), training.difficulty ? DIFFICULTY_LABEL[training.difficulty] : null].filter(Boolean).join(' · ');
}

const relative = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });
/** "il y a 2 jours" / "hier" / "à l’instant" — coarse on purpose, it is a hint, not a timestamp. */
export function relativeDate(iso: string, now: Date = new Date()): string {
  const seconds = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 60) return 'à l’instant';
  const steps: Array<[Intl.RelativeTimeFormatUnit, number]> = [['minute', 60], ['hour', 3600], ['day', 86400], ['week', 604800], ['month', 2629800], ['year', 31557600]];
  let unit: Intl.RelativeTimeFormatUnit = 'minute';
  let size = 60;
  for (const [candidate, candidateSize] of steps) if (abs >= candidateSize) { unit = candidate; size = candidateSize; }
  return relative.format(Math.round(seconds / size), unit);
}

/** A person-facing message for a failed call. Never the backend's own text (it may be technical, or in another language). */
export function friendlyError(cause: unknown, action: 'load' | 'create' | 'update' | 'archive' | 'delete' = 'load'): string {
  if (cause instanceof HttpError) {
    if (cause.status === 401) return 'Votre session a expiré. Reconnectez-vous pour continuer.';
    if (cause.status === 403) return 'Vous n’avez pas les droits nécessaires pour cette action.';
    if (cause.status === 404) return 'Cette formation est introuvable ou n’est plus disponible.';
    if (cause.status === 409) return 'Cette formation ne peut plus être modifiée dans son état actuel.';
    if (cause.status === 400) return 'Certaines informations sont invalides. Vérifiez le formulaire et réessayez.';
    if (cause.status === 429) return 'Trop de tentatives. Patientez un instant avant de réessayer.';
    if (cause.status >= 500) return 'Un problème est survenu de notre côté. Réessayez dans un instant.';
  }
  const failed = { load: 'Impossible de charger les formations', create: 'Impossible de créer la formation', update: 'Impossible d’enregistrer les modifications', archive: 'Impossible d’archiver la formation', delete: 'Impossible de supprimer le brouillon' }[action];
  return `${failed}. Vérifiez votre connexion et réessayez.`;
}

export type LibrarySort = 'recent' | 'name_asc' | 'name_desc';
export type LibraryFilters = { search: string; category: string; status: '' | TrainingStatus; sort?: LibrarySort };

/** The query string of GET /trainings: only what is set, so the URL stays minimal and the server does all the filtering. */
export function libraryQuery(scope: TrainingScope, page: number, limit: number, filters: LibraryFilters): string {
  const params = new URLSearchParams({ scope, page: String(page), limit: String(limit) });
  if (filters.search.trim()) params.set('search', filters.search.trim());
  if (filters.category) params.set('category', filters.category);
  if (scope === 'ORGANIZATION' && filters.status) params.set('status', filters.status);
  if (filters.sort && filters.sort !== 'recent') params.set('sort', filters.sort);
  return params.toString();
}

/** Client-side pre-check only (fast feedback before the request) — the server (`IsUrl`) is what actually decides. http is
 * accepted alongside https because the studio's own image-upload endpoint can return a same-origin http URL in local dev. */
export function looksLikeImageUrl(value: string): boolean {
  if (!value.trim()) return false;
  try {
    return ['http:', 'https:'].includes(new URL(value.trim()).protocol);
  } catch {
    return false;
  }
}

export const DURATION_PRESETS = [5, 10, 15, 20, 30, 45, 60] as const;
