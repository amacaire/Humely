"use client";

import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { playerButton } from './PlayerShell';
import { DIFFICULTY_LABEL, type TrainingDifficulty } from '../../lib/training';

type Props = {
  title: string;
  description: string;
  thumbnailUrl: string | null;
  sectionCount: number;
  questionCount: number;
  /** How many contents the course holds (the studio's preview and the real player both know it). */
  contentCount?: number;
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

/** The course's real cover screen — what it is about, what a learner walks away able to do, how long and how hard — shown once before the first content. Shared by the
 * real learner player (cours/[token]/page.tsx) and the studio's own "preview from the top" (CoursePreview.tsx), so previewing a course means seeing exactly what a learner
 * would, not skipping straight past the one screen that sets expectations for the whole course.
 *
 * Reading order, on every screen size: the cover (when there is one), the title, the description, the practical facts in one line, what will be learned, and the single
 * action. Nothing is boxed: the page is the surface. */
export function CourseIntro({ title, description, thumbnailUrl, sectionCount, questionCount, contentCount, durationMinutes, difficulty, objectives, actionLabel, onStart, busy, disabled, errorMessage, note }: Props) {
  const cleanObjectives = objectives.filter(Boolean);
  const facts: Array<{ key: string; label: string; value: string }> = [
    ...(durationMinutes ? [{ key: 'duration', label: 'Durée', value: `environ ${durationMinutes} min` }] : []),
    ...(difficulty ? [{ key: 'difficulty', label: 'Niveau', value: DIFFICULTY_LABEL[difficulty] }] : []),
    ...(contentCount && contentCount > 0 ? [{ key: 'contents', label: 'Contenu', value: `${contentCount} étape${contentCount > 1 ? 's' : ''}` }] : sectionCount > 1 ? [{ key: 'sections', label: 'Contenu', value: `${sectionCount} parties` }] : []),
    ...(questionCount > 0 ? [{ key: 'questions', label: 'Évaluation', value: `${questionCount} question${questionCount > 1 ? 's' : ''}` }] : []),
  ];

  return (
    <div className="w-full">
      {thumbnailUrl && (
        // The whole 16:9 banner is shown (object-cover only protects against odd ratios); never stretched.
        // eslint-disable-next-line @next/next/no-img-element -- an arbitrary https cover chosen by the organization, not a known asset
        <img src={thumbnailUrl} alt="" className="mb-8 aspect-video w-full rounded-xl object-cover ring-1 ring-slate-200 dark:ring-slate-800" />
      )}

      <h1 className="text-[2.25rem] font-semibold leading-[1.1] tracking-tight text-slate-950 dark:text-slate-50 sm:text-5xl">{title}</h1>
      {description && <p className="mt-5 text-lg leading-8 text-slate-600 dark:text-slate-400 sm:text-xl sm:leading-9">{description}</p>}

      {facts.length > 0 && (
        <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-3 border-y border-slate-200 py-4 dark:border-slate-800">
          {facts.map((f) => (
            <div key={f.key}>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{f.label}</dt>
              <dd className="mt-0.5 text-[15px] font-semibold text-slate-900 dark:text-slate-100">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {cleanObjectives.length > 0 && (
        <section aria-labelledby="course-objectives" className="mt-10">
          <h2 id="course-objectives" className="text-sm font-semibold text-slate-900 dark:text-slate-100">Ce que vous allez apprendre</h2>
          <ul className="mt-4 space-y-3">
            {cleanObjectives.map((o, i) => (
              <li key={i} className="flex items-start gap-3 text-base leading-7 text-slate-700 dark:text-slate-300">
                <span aria-hidden className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300"><Check size={12} strokeWidth={3} /></span>{o}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-10 space-y-3">
        {note && <div className="text-sm">{note}</div>}
        <button type="button" onClick={onStart} disabled={busy || disabled} className={`${playerButton.next} h-12 w-full px-8 text-base sm:w-auto`}>{busy ? 'Chargement…' : actionLabel}</button>
        {errorMessage && <p role="alert" className="text-sm text-rose-700 dark:text-rose-400">{errorMessage}</p>}
      </div>
    </div>
  );
}
