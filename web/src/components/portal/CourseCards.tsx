"use client";

import { ArrowRight, CircleCheck, Download } from 'lucide-react';
import { courseActionLabel, courseFacts, courseHint, courseMeta, courseStatus, portalDate, type CourseStatusTone, type PortalCourse } from '../../lib/portal-view';
import type { PortalTraining } from '../../lib/employee-portal';
import { CourseCover } from '../training/CourseCover';

const BRAND = 'bg-[#4F39F6] hover:bg-[#4330d6]';
const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-[#4F39F6] focus-visible:ring-offset-2';

/** A status is a word with a quiet dot: the word carries the meaning, the colour only supports it (no red: nobody is being judged). */
const TONE: Record<CourseStatusTone, { dot: string; text: string }> = {
  todo: { dot: 'bg-slate-400', text: 'text-slate-700' },
  progress: { dot: 'bg-[#4F39F6]', text: 'text-[#4F39F6]' },
  retry: { dot: 'bg-amber-500', text: 'text-amber-800' },
  overdue: { dot: 'bg-amber-500', text: 'text-amber-800' },
  done: { dot: 'bg-emerald-500', text: 'text-emerald-800' },
};

function Status({ course }: { course: PortalCourse }) {
  const status = courseStatus(course);
  if (!status) return null;
  const tone = TONE[status.tone];
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] font-semibold ${tone.text}`}>
      {status.tone === 'done' ? <CircleCheck size={14} aria-hidden /> : <span aria-hidden className={`size-2 rounded-full ${tone.dot}`} />}
      {status.label}
    </span>
  );
}

function Meta({ course }: { course: PortalCourse }) {
  const meta = courseMeta(course);
  if (meta.length === 0) return null;
  return <p className="text-sm text-slate-700">{meta.join(' · ')}</p>;
}

/** The one course to do now: its real cover, what it is, how long it takes, and the one button — whose words say what happens. */
export function FeaturedCourse({ course, starting, busy, onStart }: { course: PortalCourse; starting: boolean; busy: boolean; onStart: (id: string) => void }) {
  const hint = courseHint(course);
  return (
    <section aria-labelledby="next-action" className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
      <div className="grid items-center gap-5 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:gap-8">
        <CourseCover url={course.thumbnailUrl} category={course.category} className="w-full rounded-xl" />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-semibold text-[#4F39F6]">
            <span>À faire maintenant</span>
            <Status course={course} />
          </p>
          <h2 id="next-action" className="mt-2 text-balance text-2xl font-bold leading-tight tracking-tight text-slate-950">{course.title}</h2>
          {course.description && <p className="mt-2.5 line-clamp-3 text-[15px] leading-6 text-slate-700">{course.description}</p>}
          <div className="mt-3"><Meta course={course} /></div>
          <div className="mt-5">
            <button type="button" disabled={busy} onClick={() => onStart(course.id)} className={`group inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-6 text-[15px] font-semibold text-white disabled:opacity-60 sm:w-auto ${BRAND} ${FOCUS}`}>
              {starting ? 'Ouverture…' : courseActionLabel(course)}
              <ArrowRight size={17} aria-hidden className="transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
            </button>
            {hint && <p className="mt-2.5 text-sm text-slate-600">{hint}</p>}
          </div>
        </div>
      </div>
    </section>
  );
}

/** The next courses, as smaller cards of the same family: the cover is what lets a person tell them apart at a glance. */
export function CourseTile({ course, starting, busy, onStart }: { course: PortalCourse; starting: boolean; busy: boolean; onStart: (id: string) => void }) {
  const facts = courseFacts(course);
  return (
    <li className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <CourseCover url={course.thumbnailUrl} category={course.category} className="w-full" />
      <div className="flex min-w-0 flex-1 flex-col p-5">
        <Status course={course} />
        <h3 className="mt-1.5 text-balance text-base font-semibold leading-snug text-slate-950">{course.title}</h3>
        {facts && <p className="mt-1 text-sm text-slate-600">{facts}</p>}
        <button type="button" disabled={busy} onClick={() => onStart(course.id)} className={`mt-5 inline-flex min-h-11 items-center justify-center gap-1.5 self-start rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-50 ${FOCUS}`}>
          {starting ? 'Ouverture…' : courseActionLabel(course)}
        </button>
      </div>
    </li>
  );
}

/** A finished course: its cover small, when it was done, and its certificate — a proof to keep, not an item still to do. */
export function DoneRow({ course, downloading, onCertificate }: { course: PortalTraining; downloading: boolean; onCertificate: (c: PortalTraining) => void }) {
  return (
    <li className="flex items-center gap-4 px-4 py-3 sm:px-5">
      <CourseCover url={course.thumbnailUrl} category={course.category} className="hidden w-24 shrink-0 rounded-lg sm:block" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium text-slate-950" title={course.title}>{course.title}</p>
        <p className="mt-0.5 text-sm text-slate-600">{course.completedAt ? `Terminée le ${portalDate(course.completedAt)}` : 'Terminée'}{course.score !== null ? ` · ${course.score} %` : ''}</p>
      </div>
      {/* A course whose author turned the certificate off has none: no button that would only lead to an error. */}
      {course.certificate !== false && (
        <button type="button" disabled={downloading} onClick={() => onCertificate(course)} className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-50 ${FOCUS}`} aria-label={`Télécharger le certificat de « ${course.title} »`}>
          <Download size={15} aria-hidden /><span className="max-sm:sr-only">{downloading ? 'Préparation…' : 'Certificat'}</span>
        </button>
      )}
    </li>
  );
}
