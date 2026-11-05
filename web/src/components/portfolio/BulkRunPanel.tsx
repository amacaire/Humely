"use client";

import { AlertTriangle, CheckCircle2, CircleSlash, Eye, Loader2, MinusCircle } from 'lucide-react';
import { useState } from 'react';
import { canApply, outcomeLabel, sortResults, type BulkOutcome, type BulkResult, type BulkRun } from '../../lib/portfolio-tools';
import { Modal } from '../ui/Modal';

const TONE: Record<BulkOutcome, string> = {
  OK: 'text-emerald-800 dark:text-emerald-300',
  SKIPPED: 'text-slate-600 dark:text-slate-400',
  REFUSED: 'text-amber-800 dark:text-amber-300',
  FAILED: 'text-rose-700 dark:text-rose-300',
};
const ICON: Record<BulkOutcome, typeof CheckCircle2> = { OK: CheckCircle2, SKIPPED: MinusCircle, REFUSED: CircleSlash, FAILED: AlertTriangle };

/** One verdict: an icon AND a word (colour only reinforces), the client's name, and what was (or would be) done or why not. */
export function ResultRow({ result, dryRun, detail }: { result: BulkResult; dryRun: boolean; detail?: React.ReactNode }) {
  const Icon = ICON[result.outcome];
  return (
    <li className="px-4 py-2.5 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-0.5">
        <span className="min-w-0 break-words font-semibold text-slate-900 dark:text-slate-100">{result.organizationName}</span>
        <span className={`inline-flex shrink-0 items-center gap-1 font-semibold ${TONE[result.outcome]}`}><Icon size={12} aria-hidden />{outcomeLabel(result.outcome, dryRun)}</span>
      </div>
      <p className="mt-0.5 break-words text-slate-600 dark:text-slate-400">{result.message}</p>
      {detail}
    </li>
  );
}

/**
 * The same three steps for every grouped action: say what you want (the form), SEE what it would do in each client (a preview that writes,
 * sends and records nothing), then apply it. A change to the form throws the preview away — what is applied is always what was just previewed.
 * Each client's verdict is its own: one refusal never stops the others, and the result says which went through and which did not.
 */
type PanelProps = {
  open: boolean; onClose: () => void; title: string; description?: string; children?: React.ReactNode;
  /** The form is complete enough to preview. */
  ready: boolean;
  /** Changes whenever a value of the form changes: the preview no longer matches it. */
  formKey: string;
  run: (dryRun: boolean) => Promise<BulkRun>;
  applyLabel: string;
  previewLabel?: string;
  danger?: boolean;
  renderDetail?: (result: BulkResult) => React.ReactNode;
  onApplied?: (run: BulkRun) => void;
  helper?: React.ReactNode;
};

/** Closed: nothing is mounted — so reopening always starts from a clean preview, with no state to reset. */
export function BulkRunPanel(props: PanelProps) {
  return props.open ? <OpenPanel {...props} /> : null;
}

function OpenPanel({ onClose, title, description, children, ready, formKey, run, applyLabel, previewLabel = 'Voir l’aperçu', danger = false, renderDetail, onApplied, helper }: PanelProps) {
  // What was shown is remembered WITH the form it was made for. When the form changes, the preview and the result are dropped for good — coming
  // back to the same values does not bring a stale preview back (the clients may have changed since). "Adjusting state while rendering" is
  // React's own pattern for this: it re-renders at once, before anything is painted.
  const [store, setStore] = useState<{ key: string; preview: BulkRun | null; applied: BulkRun | null; error: string }>({ key: formKey, preview: null, applied: null, error: '' });
  const [busy, setBusy] = useState<'preview' | 'apply' | null>(null);
  if (store.key !== formKey) setStore({ key: formKey, preview: null, applied: null, error: '' });
  const { preview, applied, error } = store;
  const shown = applied ?? preview;

  async function go(dryRun: boolean) {
    const key = formKey;
    setBusy(dryRun ? 'preview' : 'apply');
    try {
      const result = await run(dryRun);
      setStore({ key, preview: dryRun ? result : (store.key === key ? store.preview : null), applied: dryRun ? null : result, error: '' });
      if (!dryRun) onApplied?.(result);
    } catch (cause) {
      setStore({ key, preview: store.key === key ? store.preview : null, applied: null, error: cause instanceof Error ? cause.message : 'L’action n’a pas pu être exécutée.' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <Modal
      open
      onClose={() => !busy && onClose()}
      title={title}
      description={description}
      width="xl"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy !== null} className="min-h-10 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{applied ? 'Fermer' : 'Annuler'}</button>
          {!applied && (
            <button type="button" onClick={() => void go(true)} disabled={!ready || busy !== null} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800">
              {busy === 'preview' ? <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <Eye size={13} aria-hidden />}{preview ? 'Actualiser l’aperçu' : previewLabel}
            </button>
          )}
          {!applied && canApply(preview) && (
            <button type="button" onClick={() => void go(false)} disabled={busy !== null} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-50 ${danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-slate-950 hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500'}`}>
              {busy === 'apply' && <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden />}{applyLabel}
            </button>
          )}
        </div>
      }
    >
      <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
        {children}
        {helper}
        {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">{error}</p>}
        <div aria-live="polite">
          {shown && (
            <section aria-label={applied ? 'Résultat' : 'Aperçu'}>
              <p className={`rounded-lg px-3 py-2 text-xs font-semibold ${applied ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200' : 'bg-violet-50 text-violet-900 dark:bg-violet-500/10 dark:text-violet-200'}`}>{shown.headline}</p>
              <ul className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {sortResults(shown.results).map((r) => <ResultRow key={r.organizationId} result={r} dryRun={shown.dryRun} detail={renderDetail?.(r)} />)}
              </ul>
              {applied && <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-400">Chaque organisation touchée a une entrée dans son historique, avec l’identifiant de lot {applied.batchId.slice(0, 8)}.</p>}
            </section>
          )}
        </div>
      </div>
    </Modal>
  );
}
