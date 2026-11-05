import { Clock, RefreshCw, ShieldCheck } from 'lucide-react';
import type { UiDict } from '../../lib/learning-i18n';

/** Full-page states: neutral, never alarming, and always saying that there is nothing the person has to do. */
export function StateScreen({ kind, ui, onRetry }: { kind: 'loading' | 'invalid' | 'expired' | 'error'; ui: UiDict; onRetry?: () => void }) {
  if (kind === 'loading') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-800 text-sm text-slate-500 dark:text-slate-400" role="status" aria-live="polite">{ui.loading}</main>
    );
  }
  const copy = {
    invalid: { title: ui.invalidTitle, body: ui.invalidBody, icon: <ShieldCheck size={32} /> },
    expired: { title: ui.expiredTitle, body: ui.expiredBody, icon: <Clock size={32} /> },
    error: { title: ui.errorTitle, body: ui.errorBody, icon: <RefreshCw size={32} /> },
  }[kind];
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-800 px-4">
      <div className="max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center" role={kind === 'error' ? 'alert' : undefined}>
        <span className="mx-auto block w-fit text-slate-400 dark:text-slate-500" aria-hidden>{copy.icon}</span>
        <h1 className="mt-4 text-lg font-bold text-slate-900 dark:text-slate-100">{copy.title}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">{copy.body}</p>
        {kind === 'error' && onRetry && (
          <button type="button" onClick={onRetry} className="mt-5 min-h-11 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white">{ui.retry}</button>
        )}
      </div>
    </main>
  );
}
