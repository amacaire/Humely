import { AlertTriangle, CheckCircle2, CircleDashed, Loader2, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Tone } from '../../lib/integrations-status';

const ICON = { ok: CheckCircle2, attention: AlertTriangle, error: XCircle, busy: Loader2, neutral: CircleDashed };
const TINT: Record<Tone, string> = {
  ok: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  attention: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  error: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  busy: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  neutral: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

/**
 * The state of a configuration, said once, at the top of its page: an icon whose SHAPE tells the state (check, triangle, cross, spinner, dashed circle), a sentence,
 * what it means for the person, and the one action that moves it forward. The page's other content is below; nothing here is decoration.
 */
export function StatusPanel({ tone, title, detail, action, children }: { tone: Tone; title: string; detail?: ReactNode; action?: ReactNode; children?: ReactNode }) {
  const Icon = ICON[tone];
  return (
    <div role="status" className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${TINT[tone]}`}><Icon size={19} className={tone === 'busy' ? 'animate-spin motion-reduce:animate-none' : ''} /></span>
        <div className="min-w-0 flex-1">
          <p className="break-words text-base font-semibold text-slate-950 dark:text-slate-100">{title}</p>
          {detail && <p className="mt-0.5 text-sm leading-6 text-slate-600 dark:text-slate-400">{detail}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}
