"use client";

import Link from 'next/link';
import { AlertTriangle, CalendarClock, CalendarOff, CheckCircle2, Clock, Eye, Loader2, Play, XCircle } from 'lucide-react';
import { Notice, Section, primaryButton, secondaryButton } from '../automation-detail/parts';
import { formatNextRun, zoneLabel } from '../programs/program-schedule';
import { cycleFigures, cycleSentence, nextCycleKind, plural, type Preview } from './training-detail-model';

export type NextCycleProgram = {
  status: string;
  timezone: string;
  startAt: string | null;
  nextRunAt: string | null;
  pendingProposal: { id: string; trainingTitle: string | null; targetCount: number; reason: string | null } | null;
};

export type NextCycleProps = {
  program: NextCycleProgram;
  preview: Preview | undefined;
  previewState: 'loading' | 'error' | 'ok';
  automationPaused: boolean;
  canOperate: boolean;
  now: Date;
  busy: boolean;
  onResume: () => void;
  onActivate: () => void;
  onApprove: (runId: string) => void;
  onDismiss: (runId: string) => void;
  onRetry: () => void;
};

/** What the engine WOULD do, from today's situation, in the words the programme's rules are applied in: who is targeted, who receives a course, who receives nothing and why. */
function Outcome({ preview, theoretical }: { preview: Preview; theoretical: boolean }) {
  const f = cycleFigures(preview);
  const cell = 'min-w-0 px-4 py-3 first:pl-0 sm:px-6 sm:first:pl-0';
  return (
    <div>
      <p className="text-base font-semibold leading-6 text-slate-950 dark:text-slate-50">{cycleSentence(f)}</p>
      <dl className="mt-4 grid grid-cols-3 divide-x divide-slate-100 dark:divide-slate-800">
        <div className={cell}><dd className="text-2xl font-semibold tabular-nums text-slate-950 dark:text-slate-50">{f.targeted}</dd><dt className="mt-1 text-xs leading-4 text-slate-500 dark:text-slate-400">{f.targeted > 1 ? 'personnes ciblées' : 'personne ciblée'}</dt></div>
        <div className={cell}><dd className={`text-2xl font-semibold tabular-nums ${f.receiving > 0 ? 'text-violet-700 dark:text-violet-300' : 'text-slate-950 dark:text-slate-50'}`}>{f.receiving}</dd><dt className="mt-1 text-xs leading-4 text-slate-500 dark:text-slate-400">{f.receiving > 1 ? 'recevront une formation' : 'recevra une formation'}</dt></div>
        <div className={cell}><dd className="text-2xl font-semibold tabular-nums text-slate-950 dark:text-slate-50">{f.notReceiving}</dd><dt className="mt-1 text-xs leading-4 text-slate-500 dark:text-slate-400">{f.notReceiving > 1 ? 'ne recevront rien' : 'ne recevra rien'}</dt></div>
      </dl>

      {f.receiving > 0 && Boolean(preview.byTraining?.length) && (
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Qui recevrait quoi</h3>
          <ul className="mt-3 space-y-3">
            {preview.byTraining!.map((t) => (
              <li key={t.trainingId} className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/60">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <Link href={`/formations/reports/courses/${t.trainingId}`} className="font-medium text-slate-900 underline-offset-2 hover:text-violet-700 hover:underline dark:text-slate-100">{t.title}</Link>
                  <span className="text-sm text-slate-500 dark:text-slate-400">{plural(t.count, 'personne', 'personnes')}</span>
                </div>
                {t.recipients.length > 0 && (
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {t.recipients.slice(0, 8).map((r) => <li key={r.employeeId}><Link href={`/formations/reports/users/${r.employeeId}`} className="inline-flex min-h-7 items-center rounded-full bg-white px-2.5 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-200 hover:text-violet-700 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">{r.name}</Link></li>)}
                    {t.recipients.length > 8 && <li className="inline-flex min-h-7 items-center px-1 text-xs text-slate-500 dark:text-slate-400">et {t.recipients.length - 8} autre{t.recipients.length - 8 > 1 ? 's' : ''}</li>}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {f.notReceiving > 0 && f.exclusions.length > 0 && (
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Pourquoi {plural(f.notReceiving, 'personne ne reçoit', 'personnes ne reçoivent')} rien</h3>
          <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
            {f.exclusions.map((e) => (
              <li key={e.code} className="flex gap-4 py-3 first:pt-0">
                <span className="w-8 shrink-0 text-right text-lg font-semibold tabular-nums text-slate-950 dark:text-slate-50">{e.people}</span>
                <div className="min-w-0"><p className="text-sm font-medium text-slate-900 dark:text-slate-100">{e.title}</p><p className="mt-0.5 text-sm leading-5 text-slate-600 dark:text-slate-400">{e.detail}</p></div>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm leading-5 text-slate-500 dark:text-slate-400">Ce n’est pas une anomalie : le programme applique ses règles d’éligibilité, personne par personne{theoretical ? ' — et les recalculera à la reprise' : ' — et les recalculera juste avant le cycle'}.</p>
        </div>
      )}
    </div>
  );
}

/**
 * The most important block of the page: what happens next. Five shapes, never confused — a PLAN (active programme, a saved date the scheduler keeps), a theoretical PREVIEW (a paused or draft
 * programme: what it WOULD do, drawn dashed and labelled so), a proposal waiting for a decision, a suspension / a block (said in words), and an archive.
 */
export function NextCycleSection(p: NextCycleProps) {
  const zone = p.program.timezone || 'Europe/Paris';
  const preview = p.preview;
  const kind = nextCycleKind({ status: p.program.status, automationPaused: p.automationPaused, hasProposal: Boolean(p.program.pendingProposal), nextRunAt: p.program.nextRunAt, blocked: Boolean(preview?.blocked) });
  const outcome = p.previewState === 'loading'
    ? <div role="status" className="space-y-3"><span className="sr-only">Chargement de l’aperçu…</span><div className="h-6 w-2/3 animate-pulse rounded bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /><div className="h-16 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /></div>
    : p.previewState === 'error' || !preview
      ? <p role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-slate-600 dark:text-slate-300"><span className="flex items-center gap-2"><AlertTriangle size={16} aria-hidden className="text-amber-600" />L’aperçu n’a pas pu être calculé. Rien n’a été modifié.</span><button type="button" onClick={p.onRetry} className="font-semibold text-violet-700 underline underline-offset-2 dark:text-violet-300">Réessayer</button></p>
      : null;

  const lead = kind === 'planned' ? 'Ce que le programme fera à sa prochaine exécution.' : kind === 'proposal' ? 'Un cycle attend votre décision.' : 'Ce que le programme ferait, et pourquoi il ne s’exécute pas.';

  return (
    <Section id="next-cycle" title="Prochain cycle" lead={lead}>
      {kind === 'archived' && <Notice tone="neutral" title="Programme archivé">Plus aucun cycle n’est généré. Restaurez-le pour le remettre en pause, puis reprenez-le.</Notice>}

      {kind === 'proposal' && p.program.pendingProposal && (
        <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-5 dark:border-violet-500/30 dark:bg-violet-500/10">
          <p className="flex items-center gap-2 text-sm font-semibold text-violet-800 dark:text-violet-200"><Clock size={16} aria-hidden />Cycle en attente de votre accord</p>
          <p className="mt-2 text-base font-semibold text-slate-950 dark:text-slate-50">{plural(p.program.pendingProposal.targetCount, 'personne recevrait', 'personnes recevraient')} une formation{p.program.pendingProposal.trainingTitle ? ` : ${p.program.pendingProposal.trainingTitle}` : ''}.</p>
          {p.program.pendingProposal.reason && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{p.program.pendingProposal.reason}</p>}
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Rien n’a encore été assigné ni envoyé.</p>
          {p.canOperate && (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => p.onApprove(p.program.pendingProposal!.id)} disabled={p.busy} className={primaryButton}><CheckCircle2 size={15} aria-hidden />Approuver…</button>
              <button type="button" onClick={() => p.onDismiss(p.program.pendingProposal!.id)} disabled={p.busy} className={secondaryButton}><XCircle size={15} aria-hidden />Écarter</button>
            </div>
          )}
        </div>
      )}

      {kind === 'planned' && p.program.nextRunAt && (() => {
        const when = formatNextRun(p.program.nextRunAt, zone, p.now);
        return (
          <>
            <div className="flex items-start gap-4 rounded-xl border border-violet-200 bg-violet-50/60 p-5 dark:border-violet-500/30 dark:bg-violet-500/10">
              <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white text-violet-700 dark:bg-violet-500/20 dark:text-violet-200"><CalendarClock size={21} /></span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-violet-800 dark:text-violet-200">Exécution planifiée</p>
                <p className="mt-0.5 text-xl font-semibold tracking-tight text-slate-950 dark:text-slate-50">{when.dayLong} à <span className="whitespace-nowrap">{when.time}</span></p>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{when.relative} · {zoneLabel(zone)}</p>
              </div>
            </div>
            <div className="mt-6">{outcome ?? <Outcome preview={preview!} theoretical={false} />}</div>
            {!outcome && <p className="mt-4 text-xs leading-5 text-slate-500 dark:text-slate-400">Prévision calculée aujourd’hui : l’audience et l’éligibilité peuvent évoluer d’ici l’exécution.</p>}
          </>
        );
      })()}

      {(kind === 'preview-paused' || kind === 'preview-draft' || kind === 'suspended') && (
        <>
          {kind === 'suspended'
            ? <Notice tone="warning" title="Suspendu pour toute l’organisation">Aucun cycle n’est préparé tant que la suspension dure. Levez-la depuis la liste des programmes ; l’aperçu ci-dessous est théorique.</Notice>
            : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-800/50">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200"><CalendarOff size={16} aria-hidden />{kind === 'preview-paused' ? 'Aucune exécution planifiée' : 'Pas encore activé'}</p>
                <p className="mt-1 text-sm leading-5 text-slate-600 dark:text-slate-300">{kind === 'preview-paused' ? 'Le programme est en pause : il ne s’exécutera pas. Reprenez-le pour rétablir le calendrier.' : 'Rien n’est assigné avant l’activation. Vérifiez la configuration, puis activez le programme.'}</p>
                {p.canOperate && <button type="button" onClick={kind === 'preview-paused' ? p.onResume : p.onActivate} disabled={p.busy} className={`${primaryButton} mt-4`}>{p.busy ? <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Play size={15} aria-hidden />}{kind === 'preview-paused' ? 'Reprendre' : 'Vérifier et activer'}</button>}
              </div>
            )}
          <div className="mt-6 rounded-xl border border-dashed border-slate-200 p-5 dark:border-slate-700/70">
            <p className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300"><Eye size={13} aria-hidden />Aperçu théorique — ce n’est pas une exécution planifiée</p>
            {outcome ?? <Outcome preview={preview!} theoretical />}
            {!outcome && <p className="mt-4 text-xs leading-5 text-slate-500 dark:text-slate-400">{kind === 'preview-draft' ? 'Calculé sur l’historique réel de vos collaborateurs : rien n’est envoyé avant l’activation.' : 'Calculé aujourd’hui sur l’historique réel : ce que ferait le programme s’il s’exécutait maintenant.'}</p>}
          </div>
        </>
      )}

      {kind === 'blocked' && <Notice tone="warning" title="Le prochain cycle ne pourrait rien faire">{preview?.reason ?? 'Aucune formation ou aucune personne ne permet de lancer ce cycle.'} Corrigez les paramètres pour que le calendrier reprenne son cours.</Notice>}
      {kind === 'none' && <p className="text-sm text-slate-600 dark:text-slate-300">Aucune exécution n’est prévue pour le moment.</p>}
    </Section>
  );
}
