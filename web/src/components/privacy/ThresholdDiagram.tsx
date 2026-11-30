'use client';

import { useT } from '../../lib/i18n';
import { thresholdExample } from '../../lib/privacy-view';

const MAX_DOTS = 12;

/** People as dots (decorative: the words carry the meaning). Beyond a dozen, a count says the rest. */
function People({ count, tone }: { count: number; tone: 'muted' | 'on' }) {
  const shown = Math.min(count, MAX_DOTS);
  return (
    <span aria-hidden className="flex flex-wrap items-center gap-1.5">
      {Array.from({ length: shown }, (_, i) => <span key={i} className={`h-3 w-3 rounded-full ${tone === 'on' ? 'bg-violet-500' : 'border border-dashed border-slate-400 dark:border-slate-500'}`} />)}
      {count > shown && <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">+{count - shown}</span>}
    </span>
  );
}

/**
 * The principle of the threshold in a few seconds: a group under it has its collective figures hidden (a rate over so few people would give away one person's result), a group at or above it
 * has them shown. It is drawn from the organisation's own number — a 5 here is the 5 the organisation set, never a fixed one.
 */
export function ThresholdDiagram({ min }: { min: number }) {
  const t = useT();
  const { hidden, shown } = thresholdExample(min);
  return (
    <figure aria-label={t('Principe du seuil de confidentialité')}>
      <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 sm:divide-x sm:divide-slate-200 dark:sm:divide-slate-700">
        <div className="space-y-3">
          <p className="text-[13px] font-semibold text-slate-600 dark:text-slate-400">{t('Groupe de {count, plural, one {# personne} other {# personnes}}', { count: hidden })}</p>
          <People count={hidden} tone="muted" />
          <p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Résultats masqués')}</p>
          <p className="text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Un taux calculé sur si peu de personnes reviendrait à montrer le résultat de l’une d’elles.')}</p>
        </div>
        <div className="space-y-3 sm:pl-8">
          <p className="text-[13px] font-semibold text-slate-600 dark:text-slate-400">{t('Groupe de {count} personnes ou plus', { count: shown })}</p>
          <People count={shown} tone="on" />
          <p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Résultats collectifs affichés')}</p>
          <p className="text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Le taux, le score et les comportements du groupe sont montrés : personne n’y est identifiable.')}</p>
        </div>
      </div>
    </figure>
  );
}
