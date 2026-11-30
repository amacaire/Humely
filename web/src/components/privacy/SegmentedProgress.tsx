'use client';

import { useT } from '../../lib/i18n';
import { exposureProgressView, type ExposureProgress } from '../../lib/privacy-view';

/**
 * The scan as the API counts it: people analysed, people the provider could not answer for (never counted as clean), people still waiting. Three real parts of one bar — no estimate, no
 * invented stage. The figures are written out under it, so the bar is never the only way to read them.
 */
export function SegmentedProgress({ progress }: { progress: ExposureProgress }) {
  const t = useT();
  const view = exposureProgressView(progress);
  return (
    <div>
      <div role="img" aria-label={t('{checked} analysés, {unavailable} sans réponse du service, {pending} en attente, sur {eligible}', { checked: progress.checked, unavailable: progress.unavailable, pending: progress.pending, eligible: progress.eligible })} className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <span className="h-full bg-violet-600 transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${view.checkedPct}%` }} />
        <span className="h-full bg-amber-400" style={{ width: `${view.unavailablePct}%` }} />
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[13px] leading-5">
        <div className="flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-full bg-violet-600" /><dt className="text-slate-600 dark:text-slate-400">{t('Analysés')}</dt><dd className="font-semibold text-slate-950 dark:text-slate-100">{progress.checked}</dd></div>
        <div className="flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-full bg-slate-300 dark:bg-slate-600" /><dt className="text-slate-600 dark:text-slate-400">{t('En attente')}</dt><dd className="font-semibold text-slate-950 dark:text-slate-100">{progress.pending}</dd></div>
        {progress.unavailable > 0 && <div className="flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-full bg-amber-400" /><dt className="text-slate-600 dark:text-slate-400">{t('Sans réponse du service')}</dt><dd className="font-semibold text-slate-950 dark:text-slate-100">{progress.unavailable}</dd></div>}
      </dl>
    </div>
  );
}
