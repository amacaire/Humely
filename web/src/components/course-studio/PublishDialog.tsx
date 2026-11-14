"use client";

import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Lightbulb, Loader2, Send, XCircle } from 'lucide-react';
import type { CourseAnalysis, CourseIssue } from '../../lib/course-completion';
import { Modal } from '../ui/Modal';

function IssueLine({ issue, tone, onGoTo }: { issue: CourseIssue; tone: 'blocking' | 'warning' | 'suggestion'; onGoTo: (itemId: string) => void }) {
  const style = tone === 'blocking' ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300' : tone === 'warning' ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300' : 'bg-blue-50 dark:bg-blue-500/15 text-blue-800 dark:text-blue-300';
  const Icon = tone === 'blocking' ? XCircle : tone === 'warning' ? AlertTriangle : Lightbulb;
  return (
    <li className={`flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 text-sm ${style}`}>
      <Icon size={16} className="mt-0.5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">{issue.message}</span>
      {issue.itemId && <button type="button" onClick={() => onGoTo(issue.itemId!)} className="shrink-0 rounded-md text-xs font-semibold underline outline-none focus-visible:ring-2 focus-visible:ring-current">Voir ce contenu</button>}
    </li>
  );
}

/**
 * The last look before publishing, and what comes next. What blocks the publication (red) is separated from what only deserves a look (amber) and from plain advice (blue),
 * each with a way straight to the content concerned — the same rules the plan shows all along, never a score. Once published, the dialog turns to the natural next step:
 * assigning the training to the people who must take it.
 */
export function PublishDialog({ open, onClose, onConfirm, analysis, publishing, description, onGoTo, published, assignHref, listHref, estimatedMinutes }: {
  open: boolean; onClose: () => void; onConfirm: () => void; analysis: CourseAnalysis; publishing: boolean; description: string; onGoTo: (itemId: string) => void;
  /** The publication just succeeded: the dialog shows what to do next instead of the checklist. */
  published: boolean;
  /** Where to assign the published training (an organisation's own course); null for Humely's catalogue, which has no assignment. */
  assignHref: string | null;
  listHref: string;
  /** Shown when the duration was left to the studio: it is worked out from the contents when published. */
  estimatedMinutes: number | null;
}) {
  const canPublish = analysis.blocking.length === 0;

  if (published) {
    return (
      <Modal open={open} onClose={onClose} title="Formation publiée" width="md" footer={<>
        <button type="button" onClick={onClose} className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">{assignHref ? 'Plus tard' : 'Rester ici'}</button>
        {assignHref ? <Link href={assignHref} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400"><Send size={14} aria-hidden />Assigner à mes collaborateurs</Link> : <Link href={listHref} className="inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800">Retour à la liste</Link>}
      </>}>
        <div className="flex items-start gap-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 px-4 py-3 text-sm text-emerald-900 dark:text-emerald-200">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" aria-hidden />
          <p>{assignHref ? 'Votre formation est prête : il ne reste qu’à l’assigner aux personnes qui doivent la suivre. Chacune reçoit son lien personnel.' : 'La formation est publiée.'}</p>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Publier la formation ?"
      description={description}
      width="md"
      footer={
        <>
          <button type="button" onClick={onClose} className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">Annuler</button>
          <button type="button" onClick={onConfirm} disabled={!canPublish || publishing} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-950 dark:bg-violet-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 dark:hover:bg-violet-500 disabled:opacity-40">{publishing ? <><Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden />Publication…</> : 'Publier'}</button>
        </>
      }
    >
      <div className="space-y-4">
        {canPublish && analysis.warnings.length === 0 && (
          <p className="flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 px-3.5 py-2.5 text-sm font-medium text-emerald-800 dark:text-emerald-300"><CheckCircle2 size={16} aria-hidden />Cette formation est prête à être publiée.</p>
        )}
        {analysis.blocking.length > 0 && (
          <section aria-label="À corriger avant de publier"><h3 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-rose-700 dark:text-rose-400">À corriger avant de publier</h3><ul className="space-y-1.5">{analysis.blocking.map((issue, i) => <IssueLine key={`b${i}`} issue={issue} tone="blocking" onGoTo={onGoTo} />)}</ul></section>
        )}
        {analysis.warnings.length > 0 && (
          <section aria-label="À relire"><h3 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">{canPublish ? 'À relire (la publication reste possible)' : 'À relire'}</h3><ul className="space-y-1.5">{analysis.warnings.map((issue, i) => <IssueLine key={`w${i}`} issue={issue} tone="warning" onGoTo={onGoTo} />)}</ul></section>
        )}
        {analysis.suggestions.length > 0 && (
          <details className="text-sm"><summary className="cursor-pointer text-xs font-bold uppercase tracking-wide text-blue-700 outline-none focus-visible:underline dark:text-blue-400">Conseils ({analysis.suggestions.length})</summary><ul className="mt-1.5 space-y-1.5">{analysis.suggestions.map((issue, i) => <IssueLine key={`s${i}`} issue={issue} tone="suggestion" onGoTo={onGoTo} />)}</ul></details>
        )}
        {estimatedMinutes !== null && estimatedMinutes > 0 && <p className="text-xs text-slate-500 dark:text-slate-400">La durée indicative n’est pas renseignée : elle sera calculée d’après les contenus (environ {estimatedMinutes} min). Vous pouvez la fixer dans les réglages.</p>}
      </div>
    </Modal>
  );
}
