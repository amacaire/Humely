"use client";

import { CheckCircle2, Clock, Gauge, HelpCircle, Layers, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { playerButton } from './PlayerShell';
import { DIFFICULTY_LABEL, type TrainingDifficulty } from '../../lib/training';

type Props = {
  title: string;
  description: string;
  thumbnailUrl: string | null;
  sectionCount: number;
  questionCount: number;
  durationMinutes: number | null;
  difficulty: TrainingDifficulty | null;
  objectives: string[];
  actionLabel: string;
  onStart: () => void;
  busy?: boolean;
  /** Disables the start button without changing its label (unlike `busy`) — e.g. a course with no content yet. */
  disabled?: boolean;
  errorMessage?: string | null;
  note?: ReactNode;
};

/** The course's real cover screen — what it covers, how long it takes, how hard it is, what a learner walks away
 * knowing — shown once before the first item. Shared by the real learner player (cours/[token]/page.tsx) and the
 * studio's own "preview from the top" (CoursePreview.tsx), so previewing a course means seeing exactly what a
 * learner would, not skipping straight past the one screen that sets expectations for the whole course.
 *
 * Reading order: what the course is (title, description), what the learner will know (objectives), then the practical
 * facts and the single action. On a wide screen the objectives and the action sit side by side; on a phone they stack in
 * that same order, so the start button is never separated from the title by a decorative block. */
export function CourseIntro({ title, description, thumbnailUrl, sectionCount, questionCount, durationMinutes, difficulty, objectives, actionLabel, onStart, busy, disabled, errorMessage, note }: Props) {
  const cleanObjectives = objectives.filter(Boolean);
  const facts: Array<{ key: string; icon: typeof Clock; label: string; value: string }> = [
    ...(durationMinutes ? [{ key: 'duration', icon: Clock, label: 'Durée', value: `environ ${durationMinutes} min` }] : []),
    ...(difficulty ? [{ key: 'difficulty', icon: Gauge, label: 'Niveau', value: DIFFICULTY_LABEL[difficulty] }] : []),
    ...(sectionCount > 1 ? [{ key: 'sections', icon: Layers, label: 'Contenu', value: `${sectionCount} parties` }] : []),
    ...(questionCount > 0 ? [{ key: 'questions', icon: HelpCircle, label: 'Évaluation', value: `${questionCount} question${questionCount > 1 ? 's' : ''}` }] : []),
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-10 py-4">
      {thumbnailUrl && (
        // A fixed short height cropped most of a typical 16:9 cover illustration away — aspect-video instead lets
        // the whole banner breathe, whatever its native size (object-cover still protects against odd ratios).
        // eslint-disable-next-line @next/next/no-img-element -- an arbitrary https cover chosen by the organization, not a known asset
        <img src={thumbnailUrl} alt="" className="aspect-video w-full rounded-2xl object-cover shadow-sm" />
      )}

      <header className="space-y-4 text-center">
        <h1 className="text-3xl font-bold leading-tight tracking-tight text-slate-950 dark:text-slate-100 sm:text-4xl">{title}</h1>
        {description && <p className="mx-auto max-w-2xl text-base leading-7 text-slate-600 dark:text-slate-400">{description}</p>}
      </header>

      <div className={`grid gap-5 ${cleanObjectives.length > 0 ? 'md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]' : ''}`}>
        {cleanObjectives.length > 0 && (
          <section aria-labelledby="course-objectives" className="rounded-2xl border border-violet-100 bg-violet-50/50 p-6 dark:border-violet-500/20 dark:bg-violet-500/10">
            <h2 id="course-objectives" className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-violet-700 dark:text-violet-300"><Sparkles size={14} aria-hidden />À l’issue de ce cours, vous saurez</h2>
            <ul className="mt-4 space-y-3">
              {cleanObjectives.map((o, i) => <li key={i} className="flex items-start gap-3 text-[15px] leading-6 text-violet-950 dark:text-violet-100"><CheckCircle2 size={18} className="mt-0.5 shrink-0 text-violet-500" aria-hidden />{o}</li>)}
            </ul>
          </section>
        )}

        <section aria-label="Démarrer le cours" className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {facts.length > 0 && (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
              {facts.map((f) => (
                <div key={f.key} className="min-w-0">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400"><f.icon size={13} aria-hidden />{f.label}</dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{f.value}</dd>
                </div>
              ))}
            </dl>
          )}

          <div className="mt-auto space-y-3">
            {note && <div className="text-center text-sm">{note}</div>}
            <button type="button" onClick={onStart} disabled={busy || disabled} className={`${playerButton.next} w-full justify-center px-8 py-3 text-base shadow-lg shadow-violet-900/10`}>{busy ? 'Chargement…' : actionLabel}</button>
            {errorMessage && <p role="alert" className="text-center text-sm text-rose-600 dark:text-rose-400">{errorMessage}</p>}
          </div>
        </section>
      </div>
    </div>
  );
}
