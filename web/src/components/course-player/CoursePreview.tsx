"use client";

import { Eye, RotateCcw } from 'lucide-react';
import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PlayerFooter } from './PlayerFooter';
import { PlayerShell, type PlayerSegment } from './PlayerShell';
import { CourseIntro } from './CourseIntro';
import { useMinReadGate } from './use-min-read-gate';
import { CourseItemView } from '../course-studio/CourseItemView';
import { CourseFilesProvider, studioFileUrlHook } from '../course-studio/course-files';
import { apiFetch, HttpError } from '../../lib/api';
import { useRequireAuth } from '../../lib/auth-context';
import { ORG_SCOPE, type TrainingScopeConfig } from '../../lib/training-scope';
import { flattenCourseItems, isImmersiveItem, type CourseDocument } from '../../lib/course-content';
import { blockedReason, navigationOf, nextBlocked, remainingRequired, tocEntries } from '../../lib/course-flow';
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
  const reset = () => { setPosition((p) => ({ index: 0, run: p.run + 1 })); setCompletedIds(new Set()); setShowIntro(true); };

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `go` closes over exactly these three, all listed.
  }, [items.length, blocked, nav.canGoBack]);

  useEffect(() => { if (trainingQuery.data?.title) document.title = mode === 'draft' ? `Aperçu — ${trainingQuery.data.title}` : trainingQuery.data.title; }, [trainingQuery.data?.title, mode]);

  if (!ready) return null;
  const error = trainingQuery.error ?? contentQuery.error;

  // The "you're previewing a draft, nothing is saved" disclaimer only makes sense for a draft still being authored — a
  // PUBLISHED course opened from the library (mode: 'published') should feel like the real thing, not a lesser preview.
  // Framed as a MODE, not a warning: a slim strip in the brand's own violet, not the generic amber alert bar every other
  // LMS preview uses — nothing here is actually wrong, so it shouldn't read as one.
  const banner = mode === 'draft' ? (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-violet-100 dark:border-violet-900/40 bg-violet-50/70 dark:bg-violet-500/10 px-5 py-2">
      <p className="flex items-center gap-2 text-xs font-medium text-violet-700 dark:text-violet-300"><Eye size={13} className="shrink-0" aria-hidden />Mode aperçu — rien n&apos;est enregistré ici.</p>
      <button type="button" onClick={reset} className="inline-flex items-center gap-1 text-xs font-semibold text-violet-600 dark:text-violet-300 outline-none hover:underline focus-visible:underline"><RotateCcw size={12} aria-hidden />Réinitialiser</button>
    </div>
  ) : undefined;
  const footer = (
    <PlayerFooter
      index={index}
      total={items.length}
      canGoBack={nav.canGoBack}
      free={nav.free}
      onBack={() => go(-1)}
      onNext={() => (last ? reset() : go(1))}
      nextDisabled={items.length === 0 || blocked || finishBlocked}
      nextTitle={finishBlocked ? `Il reste ${remaining} contenu${remaining > 1 ? 's' : ''} à terminer : ouvrez le sommaire` : blocked ? blockedReason(current?.item, timeLocked) : undefined}
      nextLabel={timeLocked ? `Patientez ${timeRemaining}s` : last ? 'Terminer' : 'Suivant'}
      isLast={last}
      entries={tocEntries(items.map((f) => f.item), isDone).map((e) => ({ ...e, title: (items[e.index].item as { title?: string }).title || (items[e.index].item as { prompt?: string }).prompt || '' }))}
      remaining={remaining}
      onGo={(i) => setPosition((p) => ({ ...p, index: i }))}
    />
  );

  if (!error && contentQuery.data && trainingQuery.data && showIntro) {
    const questionCount = items.filter((f) => f.item.type === 'QUESTION').length;
    return (
      <PlayerShell title={trainingQuery.data.title} itemKey="intro" banner={banner}>
        <CourseIntro
          title={trainingQuery.data.title}
          description={trainingQuery.data.description}
          thumbnailUrl={trainingQuery.data.thumbnailUrl}
          sectionCount={sectionIds.length}
          questionCount={questionCount}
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

  return (
    <CourseFilesProvider value={fileUrlHook}>
    <PlayerShell
      title={trainingQuery.data?.title ?? ''}
      eyebrow={current && sectionIds.length > 1 ? `Partie ${currentSectionIndex + 1} sur ${sectionIds.length} · ${current.sectionTitle}` : undefined}
      segments={current ? segments : undefined}
      itemKey={`${position.run}-${current?.item.id ?? 'empty'}`}
      immersive={isImmersiveItem(current?.item) && !error}
      banner={banner}
      footer={footer}
    >
      {error ? (
        <p role="alert" className="p-2 text-center text-sm text-slate-500 dark:text-slate-400">{friendlyError(error)}</p>
      ) : !contentQuery.data ? (
        <div role="status" aria-label="Chargement" className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />
      ) : !current ? (
        <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500 dark:text-slate-400">Cette formation ne contient encore aucun contenu.</p>
      ) : (
        <CourseItemView item={current.item} player onItemCompleted={() => setCompletedIds((s) => new Set(s).add(current.item.id))} />
      )}
    </PlayerShell>
    </CourseFilesProvider>
  );
}
