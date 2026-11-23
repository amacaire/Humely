"use client";

import { Check, CheckCircle2, Eye, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PlayerFooter } from './PlayerFooter';
import { PlayerShell, playerButton, type PlayerSegment } from './PlayerShell';
import { CourseIntro } from './CourseIntro';
import { useMinReadGate } from './use-min-read-gate';
import { CourseItemView } from '../course-studio/CourseItemView';
import { CourseFilesProvider, studioFileUrlHook } from '../course-studio/course-files';
import { apiFetch, HttpError } from '../../lib/api';
import { useRequireAuth } from '../../lib/auth-context';
import { ORG_SCOPE, type TrainingScopeConfig } from '../../lib/training-scope';
import { flattenCourseItems, isImmersiveItem, type CourseDocument } from '../../lib/course-content';
import { arrowsMoveTheCourse, blockedReason, navigationOf, nextBlocked, playerWidthOf, remainingRequired, tocEntries } from '../../lib/course-flow';
import { friendlyError, type TrainingDetail } from '../../lib/training';

/**
 * Full-screen course preview for either catalogue. `mode` says WHAT is played: the studio's saved draft, or (from a library card) the
 * published version of a course the person can read. Nothing here ever writes anything.
 */
export function CoursePreview({ scope = ORG_SCOPE, mode = 'draft' }: { scope?: TrainingScopeConfig; mode?: 'draft' | 'published' }) {
  const ready = useRequireAuth();
  const { trainingId } = useParams<{ trainingId: string }>();
  const startParam = Number(useSearchParams().get('start') ?? 0);

  const retry = (count: number, cause: unknown) => !(cause instanceof HttpError && cause.status < 500) && count < 1;
  const trainingQuery = useQuery<TrainingDetail>({ queryKey: [scope.queryRoot, 'detail', trainingId], queryFn: () => apiFetch(`${scope.apiBase}/${trainingId}`), enabled: ready, retry });
  const contentQuery = useQuery<{ content: CourseDocument }>({ queryKey: [scope.queryRoot, 'preview-content', mode, trainingId], queryFn: () => apiFetch(`${scope.apiBase}/${trainingId}/${mode === 'published' ? 'published-content' : 'content'}`), enabled: ready, retry, staleTime: 0, gcTime: 0 });

  const fileUrlHook = useMemo(() => studioFileUrlHook(scope, trainingId), [scope, trainingId]);
  const items = contentQuery.data ? flattenCourseItems(contentQuery.data.content) : [];
  const sectionIds = [...new Set(items.map((f) => f.sectionId))];
  const [position, setPosition] = useState<{ index: number; run: number }>({ index: Number.isFinite(startParam) ? Math.max(0, startParam) : 0, run: 0 });
  // "Preview from the top" (no explicit start index) shows the real cover screen first, exactly like a learner would
  // see it — "preview from here" (a specific item, via a non-zero start index) skips straight past it.
  const [showIntro, setShowIntro] = useState(!Number.isFinite(startParam) || startParam <= 0);
  // Completing is required to move on here too — exactly like the real course: a question, or an inbox investigation,
  // a person could silently skip past would let them "finish" a course while never actually having engaged with what
  // it tests. A QUESTION counts as done once answered (right or wrong); an INBOX_INVESTIGATION only once solved —
  // see InboxInvestigationView's own `onSolved`.
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  // "Terminer" on the last content ends the preview on its own closing screen (it used to jump straight back to the cover, which felt like an error).
  const [finished, setFinished] = useState(false);
  const index = Math.min(position.index, Math.max(items.length - 1, 0));
  const current = items[index];
  const last = items.length > 0 && index === items.length - 1;
  // The course's own settings (navigation, going back) apply to the preview exactly as to the real course — see lib/course-flow.ts.
  const nav = navigationOf(contentQuery.data?.content.settings);
  const isDone = (item: { id: string }) => completedIds.has(item.id);
  const { locked: timeLocked, remaining: timeRemaining } = useMinReadGate(current ? `${position.run}-${current.item.id}` : undefined, current?.item.type === 'SLIDE' ? current.item.minReadSeconds : undefined);
  const blocked = nextBlocked(current?.item, current ? isDone(current.item) : true, timeLocked, nav.free);
  const remaining = remainingRequired(items.map((f) => f.item), isDone);
  const finishBlocked = last && nav.free && remaining > 0;
  const currentSectionIndex = current ? sectionIds.indexOf(current.sectionId) : 0;
  const segments: PlayerSegment[] = sectionIds.map((id, i) => {
    const sectionItems = items.filter((f) => f.sectionId === id);
    const total = sectionItems.length || 1;
    const positionInSection = sectionItems.findIndex((f) => f.item.id === current?.item.id) + 1;
    const done = i < currentSectionIndex ? total : i > currentSectionIndex ? 0 : positionInSection;
    return { title: sectionItems[0]?.sectionTitle ?? '', fill: done / total };
  });

  const go = (delta: number) => {
    if (delta > 0 && blocked) return;
    if (delta < 0 && !nav.canGoBack) return;
    setPosition((p) => ({ ...p, index: Math.max(0, Math.min(p.index + delta, Math.max(items.length - 1, 0))) }));
  };
  const reset = () => { setPosition((p) => ({ index: 0, run: p.run + 1 })); setCompletedIds(new Set()); setShowIntro(true); setFinished(false); };

  // The arrows move through the course — unless they already mean something where the focus is (a field, a choice among options, a dialog): see lib/course-flow.ts.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      if (showIntro || finished) return;
      const t = e.target as HTMLElement | null;
      const target = t ? { tag: t.tagName, editable: t.isContentEditable, inChoiceGroup: Boolean(t.closest('[role="radiogroup"], [role="group"], [role="listbox"], [role="slider"], [role="tablist"], [role="menu"]')), inDialog: Boolean(t.closest('[role="dialog"]')) } : null;
      if (!arrowsMoveTheCourse(target, e)) return;
      go(e.key === 'ArrowRight' ? 1 : -1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `go` closes over exactly these, all listed.
  }, [items.length, blocked, nav.canGoBack, showIntro, finished]);

  useEffect(() => { if (trainingQuery.data?.title) document.title = mode === 'draft' ? `Aperçu — ${trainingQuery.data.title}` : trainingQuery.data.title; }, [trainingQuery.data?.title, mode]);

  if (!ready) return null;
  const error = trainingQuery.error ?? contentQuery.error;

  // The "you're previewing a draft, nothing is saved" disclaimer only makes sense for a draft still being authored — a
  // PUBLISHED course opened from the library (mode: 'published') should feel like the real thing, not a lesser preview.
  // Framed as a MODE, not a warning: a slim strip in the brand's own violet, not the generic amber alert bar every other
  // LMS preview uses — nothing here is actually wrong, so it shouldn't read as one.
  const banner = mode === 'draft' ? (
    <div className="flex shrink-0 items-center justify-between gap-3 bg-slate-100 px-4 py-1 sm:px-6 dark:bg-slate-900">
      <p className="flex min-w-0 items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400"><Eye size={13} className="shrink-0" aria-hidden /><span className="truncate"><span className="sm:hidden">Aperçu : rien n&apos;est enregistré</span><span className="max-sm:hidden">Mode aperçu : rien n&apos;est enregistré.</span></span></p>
      <button type="button" onClick={reset} className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md px-1 text-xs font-semibold text-slate-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300"><RotateCcw size={12} aria-hidden />Recommencer</button>
    </div>
  ) : undefined;
  const exit = mode === 'draft' ? { href: scope.editHref(trainingId), label: 'Retour à l’édition' } : { href: scope.listHref, label: 'Quitter' };
  const footer = (
    <PlayerFooter
      index={index}
      total={items.length}
      canGoBack={nav.canGoBack}
      free={nav.free}
      onBack={() => go(-1)}
      onNext={() => (last ? setFinished(true) : go(1))}
      nextDisabled={items.length === 0 || blocked || finishBlocked}
      nextTitle={finishBlocked ? `Il reste ${remaining} contenu${remaining > 1 ? 's' : ''} à terminer : ouvrez le sommaire` : blocked ? blockedReason(current?.item, timeLocked) : undefined}
      nextLabel={timeLocked ? `Patientez ${timeRemaining}s` : last ? 'Terminer la formation' : 'Suivant'}
      isLast={last}
      entries={tocEntries(items.map((f) => f.item), isDone).map((e) => ({ ...e, title: (items[e.index].item as { title?: string }).title || (items[e.index].item as { prompt?: string }).prompt || '' }))}
      remaining={remaining}
      onGo={(i) => setPosition((p) => ({ ...p, index: i }))}
    />
  );

  if (!error && contentQuery.data && trainingQuery.data && showIntro) {
    const questionCount = items.filter((f) => f.item.type === 'QUESTION').length;
    return (
      <PlayerShell title={trainingQuery.data.title} itemKey="intro" banner={banner} exit={exit}>
        <CourseIntro
          title={trainingQuery.data.title}
          description={trainingQuery.data.description}
          thumbnailUrl={trainingQuery.data.thumbnailUrl}
          sectionCount={sectionIds.length}
          questionCount={questionCount}
          contentCount={items.length}
          durationMinutes={trainingQuery.data.durationMinutes}
          difficulty={trainingQuery.data.difficulty}
          objectives={contentQuery.data.content.objectives}
          actionLabel="Commencer l’aperçu"
          onStart={() => setShowIntro(false)}
          disabled={items.length === 0}
        />
      </PlayerShell>
    );
  }

  if (!error && contentQuery.data && trainingQuery.data && finished) {
    const questionCount = items.filter((f) => f.item.type === 'QUESTION').length;
    return (
      <PlayerShell title={trainingQuery.data.title} itemKey="done" banner={banner} exit={exit} segments={segments.map((x) => ({ ...x, fill: 1 }))}>
        <div className="w-full">
          <span aria-hidden className="flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"><CheckCircle2 size={30} /></span>
          <h1 className="mt-6 text-[2.25rem] font-semibold leading-[1.1] tracking-tight text-slate-950 dark:text-slate-50 sm:text-5xl">Vous avez parcouru toute la formation</h1>
          <p className="mt-5 text-lg leading-8 text-slate-600 dark:text-slate-400">
            {items.length} contenu{items.length > 1 ? 's' : ''}{questionCount > 0 ? `, dont ${questionCount} question${questionCount > 1 ? 's' : ''}` : ''}. {mode === 'draft' ? 'C’était un aperçu : aucune réponse n’a été enregistrée et aucun score n’est calculé.' : 'Aucune réponse n’a été enregistrée.'}
          </p>
          {contentQuery.data.content.objectives.filter(Boolean).length > 0 && (
            <section aria-labelledby="course-learned" className="mt-9">
              <h2 id="course-learned" className="text-sm font-semibold text-slate-900 dark:text-slate-100">Ce que cette formation apprend</h2>
              <ul className="mt-3 space-y-2.5">
                {contentQuery.data.content.objectives.filter(Boolean).map((o, i) => (
                  <li key={i} className="flex items-start gap-3 text-base leading-7 text-slate-700 dark:text-slate-300"><span aria-hidden className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"><Check size={12} strokeWidth={3} /></span>{o}</li>
                ))}
              </ul>
            </section>
          )}
          <div className="mt-10 flex flex-wrap items-center gap-3">
            <Link href={exit.href} className={`${playerButton.next} max-sm:w-full`}>{exit.label}</Link>
            <button type="button" onClick={reset} className={`${playerButton.reset} max-sm:w-full max-sm:justify-center`}><RotateCcw size={15} aria-hidden />Recommencer l’aperçu</button>
          </div>
        </div>
      </PlayerShell>
    );
  }

  return (
    <CourseFilesProvider value={fileUrlHook}>
    <PlayerShell
      title={trainingQuery.data?.title ?? ''}
      eyebrow={current && sectionIds.length > 1 ? `Partie ${currentSectionIndex + 1} sur ${sectionIds.length} · ${current.sectionTitle}` : undefined}
      segments={current ? segments : undefined}
      itemKey={`${position.run}-${current?.item.id ?? 'empty'}`}
      immersive={isImmersiveItem(current?.item) && !error}
      width={playerWidthOf(current?.item)}
      exit={exit}
      announcement={current ? `Contenu ${index + 1} sur ${items.length}` : undefined}
      banner={banner}
      footer={footer}
    >
      {error ? (
        <div role="alert" className="py-6 text-center"><p className="text-base text-slate-700 dark:text-slate-300">{friendlyError(error)}</p><Link href={exit.href} className={`${playerButton.reset} mt-5`}>{exit.label}</Link></div>
      ) : !contentQuery.data ? (
        <div role="status" aria-label="Chargement" className="space-y-4 motion-reduce:animate-none"><div className="h-9 w-2/3 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /><div className="h-4 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /><div className="h-4 w-5/6 animate-pulse rounded bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /><div className="h-4 w-2/3 animate-pulse rounded bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /></div>
      ) : !current ? (
        <div className="py-6 text-center"><p className="text-base text-slate-700 dark:text-slate-300">Cette formation ne contient encore aucun contenu.</p><Link href={exit.href} className={`${playerButton.reset} mt-5`}>{exit.label}</Link></div>
      ) : (
        <CourseItemView item={current.item} player onItemCompleted={() => setCompletedIds((s) => new Set(s).add(current.item.id))} />
      )}
    </PlayerShell>
    </CourseFilesProvider>
  );
}
