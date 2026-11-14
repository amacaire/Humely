"use client";

import { CheckCircle2, ClipboardCheck } from 'lucide-react';
import { useId, useState } from 'react';
import { DEFAULT_ENGAGEMENT_LABEL, type EngagementItem } from '../../lib/course-content';

/** The learner's side of a written commitment: read, tick the box, confirm. In the real course `onConfirm` records it on the server (and the
 * confirmation is only shown once the server answered); in the studio's preview there is none, so it is confirmed locally and nothing is
 * stored. `confirmed` is true when the server already holds it (a reload, a second visit). */
export function EngagementView({ item, player = false, confirmed = false, onConfirm, onConfirmed }: { item: EngagementItem; player?: boolean; confirmed?: boolean; onConfirm?: () => Promise<void>; onConfirmed?: () => void }) {
  const boxId = useId();
  const [ticked, setTicked] = useState(false);
  const [done, setDone] = useState(confirmed);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const label = item.checkboxLabel.trim() || DEFAULT_ENGAGEMENT_LABEL;

  const confirm = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onConfirm?.();
      setDone(true);
      onConfirmed?.();
    } catch { setFailed(true); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-5">
      <div>
        <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-blue-700"><ClipboardCheck size={12} aria-hidden />Engagement</span>
        {item.title && <h2 className={`font-bold leading-tight text-slate-950 dark:text-slate-100 ${player ? 'text-2xl sm:text-3xl' : 'text-xl'}`}>{item.title}</h2>}
      </div>
      {item.statement && <p className={`whitespace-pre-line text-slate-700 dark:text-slate-300 ${player ? 'text-lg leading-8' : 'text-[15px] leading-7'}`}>{item.statement}</p>}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3">
          <input id={boxId} type="checkbox" checked={ticked || done} disabled={done || busy} onChange={(e) => setTicked(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-violet-600" />
          <label htmlFor={boxId} className="text-base font-medium text-slate-900 dark:text-slate-100">{label}</label>
        </div>
        {done ? (
          <p role="status" className="lx-rise mt-3 flex items-center gap-2 text-sm font-semibold text-emerald-700"><CheckCircle2 size={16} aria-hidden />Pris en compte. Merci.</p>
        ) : (
          <div className="mt-3 flex items-center gap-3">
            <button type="button" onClick={() => void confirm()} disabled={!ticked || busy} className="inline-flex min-h-10 items-center rounded-full bg-slate-950 px-5 text-sm font-semibold text-white outline-none transition-opacity hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-40">{busy ? 'Enregistrement…' : 'Je confirme'}</button>
            {failed && <span role="alert" className="text-sm text-rose-600">Votre confirmation n’a pas pu être enregistrée. Réessayez.</span>}
          </div>
        )}
      </div>
    </div>
  );
}
