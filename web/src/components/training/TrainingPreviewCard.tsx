import { Clock, Sparkles } from 'lucide-react';
import { DIFFICULTY_LABEL, formatDuration, type TrainingDifficulty } from '../../lib/training';
import { TrainingThumbnail } from './TrainingThumbnail';

export type PreviewDraft = { title: string; description: string; category: string; difficulty: TrainingDifficulty | null; durationMinutes: number | null; thumbnailUrl: string | null };

/**
 * A live, non-interactive preview of the card this course will become in "Mes formations" — so a title, a description or a cover image
 * can be judged in context instead of blind, before anything is sent to the server. Deliberately not the real <TrainingCard/> (there is no
 * id, no link, no server-derived author/date yet): a visual approximation, clearly labelled as a preview.
 */
export function TrainingPreviewCard({ draft }: { draft: PreviewDraft }) {
  const meta = [formatDuration(draft.durationMinutes), draft.difficulty ? DIFFICULTY_LABEL[draft.difficulty] : null].filter(Boolean).join(' · ');
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
      <TrainingThumbnail url={draft.thumbnailUrl} category={draft.category} className="aspect-video border-b border-slate-100 dark:border-slate-800" />
      <div className="p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">{draft.category}</span>
          <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-800/60">Brouillon</span>
        </div>
        <h3 className="mt-2 text-[15px] font-bold leading-snug text-slate-950 dark:text-slate-100">{draft.title.trim() || 'Titre de la formation'}</h3>
        <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-xs leading-5 text-slate-500 dark:text-slate-400">{draft.description.trim() || 'La description apparaîtra ici.'}</p>
        {meta && <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400"><Clock size={12} aria-hidden />{meta}</p>}
      </div>
    </div>
  );
}

export function PreviewLabel() {
  return <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"><Sparkles size={13} aria-hidden className="text-violet-500" />Aperçu de la carte dans « Mes formations »</p>;
}
