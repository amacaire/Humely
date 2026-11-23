"use client";

import { CheckCircle2, Download, Home, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RewardBanner } from '../../../components/gamification/RewardBanner';
import { CourseItemView } from '../../../components/course-studio/CourseItemView';
import { CourseFilesProvider, learnerFileUrlHook } from '../../../components/course-studio/course-files';
import { CourseIntro } from '../../../components/course-player/CourseIntro';
import { LearnerQuestion } from '../../../components/course-player/LearnerQuestion';
import { PlayerFooter } from '../../../components/course-player/PlayerFooter';
import { PlayerShell, playerButton, type PlayerSegment } from '../../../components/course-player/PlayerShell';
import { useMinReadGate } from '../../../components/course-player/use-min-read-gate';
import { publicApiFetch, publicApiUrl, PublicApiError } from '../../../lib/api';
import type { AnsweredQuestion, CompletionResult, Correction, PlayerItem, PlayerQuestion, PublicCourse } from '../../../lib/course-learning';
import { isImmersiveItem } from '../../../lib/course-content';
import { blockedReason, navigationOf, nextBlocked, playerWidthOf, remainingRequired, tocEntries } from '../../../lib/course-flow';
import { portalLinkApi } from '../../../lib/employee-portal';

type Phase = 'intro' | 'playing' | 'done';

const PORTAL_REDIRECT_DELAY_MS = 5000;
type FlatItem = { item: PlayerItem; sectionIndex: number; sectionTitle: string };

/** A circular score gauge: starts empty and fills to the real score just after mount, via a CSS transition on
 * stroke-dashoffset rather than a fixed keyframe (globals.css's `lx-draw` always draws to 100% — a variable score needs
 * its own target). Color tiers stay encouraging: even a low score gets a calm color, never a harsh red. */
function ScoreRing({ score }: { score: number }) {
  const [ready, setReady] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setReady(true)); return () => cancelAnimationFrame(id); }, []);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - (ready ? score : 0) / 100);
  const tier = score >= 80 ? { ring: '#7c3aed', text: 'text-violet-600' } : score >= 50 ? { ring: '#4f46e5', text: 'text-indigo-600' } : { ring: '#64748b', text: 'text-slate-500' };
  return (
    <div className="relative mx-auto flex h-32 w-32 items-center justify-center">
      <svg viewBox="0 0 120 120" className="h-32 w-32 -rotate-90">
        <circle cx="60" cy="60" r={radius} fill="none" stroke="#f1f5f9" strokeWidth="10" />
        <circle
          cx="60" cy="60" r={radius} fill="none" stroke={tier.ring} strokeWidth="10" strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-[1100ms] ease-out motion-reduce:transition-none"
        />
      </svg>
      <span className={`absolute text-3xl font-bold tracking-tight ${tier.text}`}>{score}%</span>
    </div>
  );
}

/**
 * The real course, opened from a person's secret link. Same frame as the studio's preview, but everything is recorded: each answer
 * is graded by the server, the score comes back from `complete`, and a new attempt can be started any time (best score is kept).
 */
/** The space could not open from the course: the way there that needs nothing from this page. */
function PortalFallback() {
  return <p role="alert" className="text-sm text-slate-600">Votre espace n’a pas pu s’ouvrir. <Link href="/mon-espace" className="font-semibold text-violet-700 underline">Recevoir mon lien par e-mail</Link></p>;
}

export default function CoursePlayerPage() {
  const { token } = useParams<{ token: string }>();
  const base = `/public/course/${encodeURIComponent(token)}`;
  const [course, setCourse] = useState<PublicCourse | null>(null);
  const [loadError, setLoadError] = useState<'invalid' | 'error' | null>(null);
  const [phase, setPhase] = useState<Phase>('intro');
  const [index, setIndex] = useState(0);
  const [answered, setAnswered] = useState<Record<string, AnsweredQuestion>>({});
  // Nothing here is graded or persisted (same family as EMAIL_HOTSPOT): a local, session-only record of which
  // INBOX_INVESTIGATION, SCENARIO or MATCHING_GAME screens have been genuinely solved, so "Suivant" can require it the same way a QUESTION
  // already requires an answer — see InboxInvestigationView's own `onSolved`.
  const [solvedInvestigations, setSolvedInvestigations] = useState<Set<string>>(new Set());
  // Written commitments (ENGAGEMENT contents) already confirmed — held by the server, so they survive a reload.
  const [acknowledged, setAcknowledged] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<CompletionResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(false);
  const [portalBusy, setPortalBusy] = useState(false);
  const [portalError, setPortalError] = useState(false);
  // Bumped on every `start()` (first attempt or a retake) so a timed slide's dwell time is never skipped by landing
  // back on the very same first slide — the same "run" concept CoursePreview's own `position.run` already uses.
  const [runKey, setRunKey] = useState(0);
  // The number of the attempt being played: it seeds the order of shuffled answers, so it stays the same across a reload.
  const [attemptNumber, setAttemptNumber] = useState(1);

  const goToPortal = useCallback(async (finished = false) => {
    setPortalBusy(true);
    setPortalError(false);
    try {
      const { path } = await portalLinkApi.fromCourse(token);
      window.location.href = finished ? `${path}?terminee=1` : path;
    } catch { setPortalBusy(false); setPortalError(true); }
  }, [token]);

  // Once a course is genuinely finished, the person lands on their own space by itself — the buttons stay for
  // anyone who wants it now. Below the organization's minimum passing score, the course isn't finished yet
  // (status RETAKE_REQUIRED), so there is nothing to redirect to: the person stays here and retries instead.
  const done = phase === 'done' && result !== null && result.status === 'COMPLETED';
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => void goToPortal(true), PORTAL_REDIRECT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [done, goToPortal]);

  const items = useMemo<FlatItem[]>(
    () => course?.course.sections.flatMap((s, sectionIndex) => s.items.map((item) => ({ item, sectionIndex, sectionTitle: s.title }))) ?? [],
    [course],
  );
  const sectionCount = course?.course.sections.length ?? 0;
  // Must run unconditionally, before the early returns below — it owns its own timer state and can't skip renders.
  const current = items[index];
  const { locked: timeLocked, remaining: timeRemaining } = useMinReadGate(current ? `${runKey}-${current.item.id}` : undefined, current?.item.type === 'SLIDE' ? current.item.minReadSeconds : undefined);

  useEffect(() => {
    let cancelled = false;
    publicApiFetch<PublicCourse>(base)
      .then((data) => {
        if (cancelled) return;
        setCourse(data);
        setAcknowledged(new Set(data.acknowledged ?? []));
        if (data.attempt) {
          const list = data.course.sections.flatMap((s) => s.items);
          // A question with tries left is still open: resume there, not past it.
          const firstOpen = list.findIndex((item) => item.type === 'QUESTION' && !data.attempt!.answered[item.id]?.final);
          setAnswered(data.attempt.answered);
          setAttemptNumber(data.attempt.attemptNumber);
          setIndex(firstOpen === -1 ? Math.max(list.length - 1, 0) : firstOpen);
          setPhase('playing');
        }
      })
      .catch((cause) => { if (!cancelled) setLoadError(cause instanceof PublicApiError && cause.status === 404 ? 'invalid' : 'error'); });
    return () => { cancelled = true; };
  }, [base]);

  useEffect(() => { if (course?.title) document.title = course.title; }, [course?.title]);

  // Tell the server which content is open (its id, nothing else) so an unfinished attempt shows where people stop. Best effort: it must never
  // disturb the learner, so a failure is ignored.
  const openItemId = phase === 'playing' ? current?.item.id : undefined;
  useEffect(() => {
    if (!openItemId) return;
    void publicApiFetch(`${base}/progress`, { method: 'POST', body: JSON.stringify({ itemId: openItemId }) }).catch(() => undefined);
  }, [base, openItemId]);

  const start = async () => {
    setBusy(true);
    setActionError(false);
    try {
      const attempt = await publicApiFetch<{ attemptNumber: number; answered: Record<string, AnsweredQuestion> }>(`${base}/start`, { method: 'POST' });
      setAnswered(attempt.answered);
      setAttemptNumber(attempt.attemptNumber);
      setSolvedInvestigations(new Set());
      setIndex(0);
      setResult(null);
      setPhase('playing');
      setRunKey((k) => k + 1);
    } catch { setActionError(true); } finally { setBusy(false); }
  };

  const answer = useCallback(async (question: PlayerQuestion, optionIds: string[]): Promise<Correction> => {
    const correction = await publicApiFetch<Correction>(`${base}/answer`, { method: 'POST', body: JSON.stringify({ questionId: question.id, optionIds }) });
    setAnswered((a) => ({ ...a, [question.id]: { ...correction, optionIds } }));
    return correction;
  }, [base]);

  const acknowledge = useCallback(async (itemId: string) => {
    await publicApiFetch(`${base}/acknowledge`, { method: 'POST', body: JSON.stringify({ itemId }) });
    setAcknowledged((s) => new Set(s).add(itemId));
  }, [base]);

  const finish = async () => {
    setBusy(true);
    setActionError(false);
    try {
      setResult(await publicApiFetch<CompletionResult>(`${base}/complete`, { method: 'POST' }));
      setPhase('done');
    } catch { setActionError(true); } finally { setBusy(false); }
  };

  if (loadError) {
    return (
      <PlayerShell title="">
        <p role="alert" className="p-2 text-center text-sm text-slate-500">{loadError === 'invalid' ? <>Ce lien n’est plus valide. Retrouvez vos formations depuis <Link href="/mon-espace" className="font-semibold text-violet-700 underline">votre espace</Link> : indiquez votre adresse, le lien vous est envoyé par e-mail.</> : 'Le cours n’a pas pu être chargé. Réessayez dans un instant.'}</p>
      </PlayerShell>
    );
  }
  if (!course) return <PlayerShell title=""><div role="status" aria-label="Chargement" className="h-64 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none" /></PlayerShell>;

  if (phase === 'intro') {
    const retake = course.attemptCount > 0;
    return (
      <PlayerShell branding={course.branding} title={course.title} itemKey="intro">
        <CourseIntro
          title={course.title}
          description={course.description}
          thumbnailUrl={course.thumbnailUrl}
          sectionCount={sectionCount}
          questionCount={course.questionCount}
          contentCount={items.length}
          durationMinutes={course.durationMinutes}
          difficulty={course.difficulty}
          objectives={course.course.objectives}
          actionLabel={retake ? 'Recommencer le cours' : 'Commencer le cours'}
          onStart={() => void start()}
          busy={busy}
          disabled={items.length === 0}
          errorMessage={actionError ? 'Impossible de démarrer le cours. Réessayez.' : null}
          note={retake && course.bestScore !== null ? <p className="text-sm text-slate-500 dark:text-slate-400">Votre meilleure note : <span className="font-semibold text-slate-800 dark:text-slate-200">{course.bestScore}%</span></p> : undefined}
        />
      </PlayerShell>
    );
  }

  if (phase === 'done' && result) {
    const retakeRequired = result.status === 'RETAKE_REQUIRED';
    if (retakeRequired) {
      return (
        <PlayerShell branding={course.branding} title={course.title} itemKey="done">
          <div className="space-y-5 py-2 text-center">
            <ScoreRing score={result.score ?? 0} />
            <h1 className="text-2xl font-bold text-slate-950">Pas encore — recommencez le cours</h1>
            <p className="text-base text-slate-500">Score obtenu : <span className="font-semibold text-slate-800">{result.score}%</span> — note minimale requise : <span className="font-semibold text-slate-800">{result.requiredScore}%</span>.</p>
            <p className="text-sm text-slate-500">{result.correctCount} bonne{result.correctCount > 1 ? 's' : ''} réponse{result.correctCount > 1 ? 's' : ''} sur {result.questionCount}. Aucune limite de tentatives : reprenez le cours dès que vous le souhaitez.</p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button type="button" onClick={() => void start()} disabled={busy} className={`${playerButton.next} px-8 py-3 text-base shadow-lg shadow-violet-900/10`}><RotateCcw size={15} aria-hidden />{busy ? 'Chargement…' : 'Recommencer le cours'}</button>
              <button type="button" onClick={() => void goToPortal()} disabled={portalBusy} className={playerButton.back}><Home size={15} aria-hidden />{portalBusy ? 'Chargement…' : 'Mon espace'}</button>
            </div>
            {portalError && <PortalFallback />}
          </div>
        </PlayerShell>
      );
    }
    const scored = result.score !== null;
    const tierMessage = !scored ? null : result.score! >= 80 ? 'Excellent travail !' : result.score! >= 50 ? 'Bien joué !' : 'Bonne prise en main — n’hésitez pas à revoir le cours.';
    return (
      <PlayerShell branding={course.branding} title={course.title} itemKey="done">
        <div className="space-y-5 py-2 text-center">
          {scored ? (
            <>
              <ScoreRing score={result.score!} />
              <h1 className="text-2xl font-bold text-slate-950">{tierMessage}</h1>
              <p className="text-base text-slate-500">{result.correctCount} bonne{result.correctCount > 1 ? 's' : ''} réponse{result.correctCount > 1 ? 's' : ''} sur {result.questionCount}</p>
              {result.bestScore !== null && result.bestScore > (result.score ?? 0) && <p className="text-sm text-slate-500">Votre meilleure note reste de <span className="font-semibold text-slate-800">{result.bestScore}%</span>.</p>}
            </>
          ) : (
            <>
              <span className="lx-pop mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"><CheckCircle2 size={36} aria-hidden /></span>
              <h1 className="text-2xl font-bold text-slate-950">Cours terminé</h1>
              <p className="text-base text-slate-500">Merci d’avoir suivi cette formation.</p>
            </>
          )}
          {result.reward && <div className="mx-auto max-w-md text-left"><RewardBanner reward={result.reward} /></div>}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {course.course.settings?.certificate !== false && <a href={publicApiUrl(`${base}/certificate.pdf`)} className={playerButton.reset}><Download size={15} aria-hidden />Télécharger mon certificat</a>}
            <button type="button" onClick={() => void start()} disabled={busy} className={playerButton.back}><RotateCcw size={15} aria-hidden />{busy ? 'Chargement…' : 'Recommencer le cours'}</button>
            <button type="button" onClick={() => void goToPortal()} disabled={portalBusy} className={playerButton.back}><Home size={15} aria-hidden />{portalBusy ? 'Chargement…' : 'Mon espace'}</button>
          </div>
          {portalError ? <PortalFallback /> : <p className="text-xs text-slate-500">Redirection vers votre espace personnel dans quelques secondes…</p>}
        </div>
      </PlayerShell>
    );
  }

  const last = index === items.length - 1;
  // What the course's own settings say about moving around (see lib/course-flow.ts, shared with the studio's preview).
  const nav = navigationOf(course.course.settings);
  const isDone = (item: { id: string; type: string }) => (item.type === 'QUESTION' ? answered[item.id]?.final === true : item.type === 'ENGAGEMENT' ? acknowledged.has(item.id) : solvedInvestigations.has(item.id));
  const blocked = nextBlocked(current?.item, current ? isDone(current.item) : true, timeLocked, nav.free);
  const remaining = remainingRequired(items.map((f) => f.item), isDone);
  // In free navigation the end of the course is what is gated: every required content must be done before "Terminer".
  const finishBlocked = last && nav.free && remaining > 0;
  // One segment per section, each filled by how far through IT we are — a single bar that still carries chapter
  // structure, rather than a chapter-dots row stacked on top of a separate overall-progress bar.
  const segments: PlayerSegment[] = Array.from({ length: Math.max(sectionCount, 1) }, (_, i) => {
    const sectionItems = items.filter((f) => f.sectionIndex === i);
    const total = sectionItems.length || 1;
    const positionInSection = sectionItems.findIndex((f) => f.item.id === current?.item.id) + 1;
    const done = i < (current?.sectionIndex ?? 0) ? total : i > (current?.sectionIndex ?? 0) ? 0 : positionInSection;
    return { title: sectionItems[0]?.sectionTitle ?? '', fill: done / total };
  });
  const footer = (
    <PlayerFooter
      index={index}
      total={items.length}
      canGoBack={nav.canGoBack}
      free={nav.free}
      onBack={() => setIndex((i) => Math.max(i - 1, 0))}
      onNext={() => (last ? void finish() : setIndex((i) => i + 1))}
      nextDisabled={busy || blocked || finishBlocked}
      nextTitle={finishBlocked ? `Il reste ${remaining} contenu${remaining > 1 ? 's' : ''} à terminer : ouvrez le sommaire` : blockedReason(current?.item, timeLocked) && blocked ? blockedReason(current?.item, timeLocked) : undefined}
      nextLabel={timeLocked ? `Patientez ${timeRemaining}s` : last ? (busy ? 'Enregistrement…' : 'Terminer la formation') : 'Suivant'}
      isLast={last}
      entries={tocEntries(items.map((f) => f.item), isDone).map((e) => ({ ...e, title: (items[e.index].item as { title?: string; prompt?: string }).title || (items[e.index].item as { prompt?: string }).prompt || '' }))}
      remaining={remaining}
      onGo={setIndex}
    />
  );

  // The mailbox owns the whole window (see PlayerShell's `immersive`).
  const immersive = isImmersiveItem(current?.item);
  return (
    <CourseFilesProvider value={learnerFileUrlHook(base)}>
    <PlayerShell
      branding={course.branding}
      title={course.title}
      eyebrow={sectionCount > 1 ? `Partie ${(current?.sectionIndex ?? 0) + 1} sur ${sectionCount} · ${current?.sectionTitle}` : undefined}
      segments={segments}
      itemKey={current?.item.id}
      footer={footer}
      immersive={immersive}
      width={playerWidthOf(current?.item)}
      announcement={current ? `Contenu ${index + 1} sur ${items.length}` : undefined}
      banner={immersive && actionError ? <p role="alert" className="shrink-0 bg-rose-50 px-4 py-2 text-sm text-rose-700">Votre progression n’a pas pu être enregistrée. Réessayez.</p> : undefined}
    >
      {current && (current.item.type === 'QUESTION'
        ? <LearnerQuestion key={current.item.id} question={current.item} answered={answered[current.item.id]} seed={String(attemptNumber)} onAnswer={(ids) => answer(current.item as PlayerQuestion, ids)} />
        : <CourseItemView key={current.item.id} item={current.item} player onItemCompleted={() => setSolvedInvestigations((s) => new Set(s).add(current.item.id))} onAcknowledge={acknowledge} acknowledged={acknowledged.has(current.item.id)} />)}
      {actionError && !immersive && <p role="alert" className="mt-6 text-sm text-rose-600">Votre progression n’a pas pu être enregistrée. Réessayez.</p>}
    </PlayerShell>
    </CourseFilesProvider>
  );
}
