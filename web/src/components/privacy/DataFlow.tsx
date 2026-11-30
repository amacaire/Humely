'use client';

import { useT } from '../../lib/i18n';

/** Five small bars, one of them lit: « one level out of five » at a glance (decorative; the words say it). */
function Levels() {
  return (
    <span aria-hidden className="flex h-7 items-end gap-1">
      {[10, 14, 18, 22, 26].map((h, i) => <span key={h} style={{ height: h }} className={`w-2 rounded-sm ${i === 2 ? 'bg-violet-500' : 'bg-slate-200 dark:bg-slate-700'}`} />)}
    </span>
  );
}

/**
 * What happens to a typed value, in three columns read left to right: it is analysed in the browser; one level out of five is sent to Humely; the value and its fingerprint never are.
 * Typographic and calm on purpose: the trust comes from the precision of the three sentences, not from decoration. Each column has the same four lines — step, picture, statement, detail.
 */
export function DataFlow() {
  const t = useT();
  const dots = 'font-mono text-lg leading-7 tracking-wider';
  return (
    <figure aria-label={t('Ce qui se passe quand une personne saisit une valeur')}>
      <ol className="grid gap-y-7 md:grid-cols-3 md:divide-x md:divide-slate-200 dark:md:divide-slate-700">
        <li className="md:pr-6">
          <p className="text-[13px] font-semibold text-slate-600 dark:text-slate-400">{t('1 · Dans le navigateur du collaborateur')}</p>
          <p aria-hidden className={`mt-3 text-slate-500 ${dots}`}>••••••••</p>
          <p className="mt-2 text-sm font-semibold text-slate-950 dark:text-slate-100">{t('La valeur saisie est analysée sur place')}</p>
          <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('L’analyse se fait uniquement dans son navigateur, sur la page de simulation.')}</p>
        </li>
        <li className="md:px-6">
          <p className="text-[13px] font-semibold text-slate-600 dark:text-slate-400">{t('2 · Transmis à Humely')}</p>
          <div className="mt-3"><Levels /></div>
          <p className="mt-2 text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Un niveau de robustesse parmi cinq')}</p>
          <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Rien d’autre sur ce qui a été saisi.')}</p>
        </li>
        <li className="md:pl-6">
          <p className="text-[13px] font-semibold text-slate-600 dark:text-slate-400">{t('3 · Jamais transmis')}</p>
          <p aria-hidden className={`mt-3 text-slate-400 line-through ${dots}`}>••••••••</p>
          <p className="mt-2 text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Le mot de passe saisi')}</p>
          <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Ni la valeur, ni son empreinte : Humely ne les reçoit à aucun moment.')}</p>
        </li>
      </ol>
    </figure>
  );
}
