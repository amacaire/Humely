"use client";

import Link from 'next/link';
import { ArrowRight, CalendarClock, ChevronDown, Info } from 'lucide-react';
import { useState } from 'react';
import { CARD, SectionHeading } from '../campaign-report/parts';
import { splitAction } from '../campaign-report/wording';
import { useT, type TFunction } from '../../lib/i18n';
import { useCanOpen } from '../../lib/use-can-open';
import type { ActionView, Urgency } from '../../lib/simulation-results';

const URGENCY_STYLE: Record<Urgency, string> = {
  urgent: 'bg-rose-50 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300',
  important: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  preventive: 'bg-sky-50 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300',
};
const urgencyLabel = (t: TFunction, u: Urgency) => ({ urgent: t('Urgent'), important: t('Important'), preventive: t('Préventif') })[u];
const linkLabel = (t: TFunction, label: NonNullable<ActionView['destination']>['label']) => ({
  people: t('Accompagner les personnes concernées'), groups: t('Voir les groupes'), training: t('Choisir une formation'), 'training-follow-up': t('Suivre les formations'), 'report-button': t('Configurer le bouton « Signaler »'),
})[label];

/**
 * « What to do »: the rules engine's recommendations, each tied to the figure that triggers it. An action reads as: the gesture, what was observed, why it
 * matters, what to expect and how to know it worked. The urgency is a plain reading of what triggers it (see URGENCY). A link appears only when the page it
 * leads to exists and the member may open it — no dead button. The recommendations are suggestions: Humely does not act by itself.
 */
export function ActionsSection({ actions, insufficient }: { actions: ActionView[]; insufficient: boolean }) {
  const t = useT();
  return (
    <section id="recommandations" aria-labelledby="recommandations-title" className="scroll-mt-24">
      <SectionHeading id="recommandations-title" title={t('Ce qu’il serait utile de faire')} description={t('Des suggestions, classées par urgence. Chacune existe parce qu’un chiffre de cette page la déclenche, et dit lequel.')} />
      {actions.length === 0 ? (
        <div className={`${CARD} px-6 py-8 text-sm leading-6 text-slate-600 dark:text-slate-300`}>{insufficient ? t('Échantillon trop réduit pour recommander une action : élargissez la période ou lancez davantage d’envois.') : t('Aucune action recommandée : aucun repère de vigilance n’est dépassé sur cette période.')}</div>
      ) : (
        <ol className="space-y-3">{actions.map((a, i) => <ActionItem key={a.id} action={a} index={i + 1} defaultOpen={i === 0} />)}</ol>
      )}
    </section>
  );
}

function ActionItem({ action, index, defaultOpen }: { action: ActionView; index: number; defaultOpen: boolean }) {
  const t = useT();
  const canOpen = useCanOpen();
  const [open, setOpen] = useState(defaultOpen);
  const parts = splitAction(action.action);
  const dest = action.destination && canOpen(action.destination.href) ? action.destination : null;
  const panel = `action-${action.id}`;
  return (
    <li className={`${CARD} p-5 md:p-6`}>
      <div className="flex items-start gap-4">
        <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">{index}</span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${URGENCY_STYLE[action.urgency]}`}>{urgencyLabel(t, action.urgency)}</span>
            {action.horizon && <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400"><CalendarClock size={12} aria-hidden />{action.horizon.replace(/^Suggestion\s*:\s*/, '').replace(/^./, (c) => c.toUpperCase())}</span>}
          </p>
          <h3 className="mt-2 text-[17px] font-semibold leading-6 text-slate-950 dark:text-slate-50">{parts.headline}</h3>
          {parts.how && <p className="mt-1 text-[15px] leading-6 text-slate-600 dark:text-slate-300">{parts.how}</p>}
          <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300"><span className="font-semibold text-slate-800 dark:text-slate-200">{t('Pourquoi : ')}</span>{action.trigger} <span className="text-slate-500 dark:text-slate-400">{action.figure}.</span></p>

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
            {dest && <Link href={dest.href} className="inline-flex min-h-9 items-center gap-1.5 rounded text-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300">{linkLabel(t, dest.label)}<ArrowRight size={14} aria-hidden /></Link>}
            <button type="button" aria-expanded={open} aria-controls={panel} onClick={() => setOpen((v) => !v)} className="inline-flex min-h-9 items-center gap-1 rounded text-sm font-medium text-slate-600 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-400 dark:hover:text-slate-100">
              {open ? t('Masquer le détail') : t('Voir le détail')}<ChevronDown size={14} aria-hidden className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {open && (
            <div id={panel} className="mt-3 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
                <div><dt className="text-slate-500 dark:text-slate-400">{t('Qui est concerné')}</dt><dd className="mt-0.5 leading-6 text-slate-900 dark:text-slate-100">{action.scope}</dd></div>
                <div><dt className="text-slate-500 dark:text-slate-400">{t('Effet attendu')}</dt><dd className="mt-0.5 leading-6 text-slate-900 dark:text-slate-100">{action.expected}</dd></div>
                <div className="sm:col-span-2"><dt className="text-slate-500 dark:text-slate-400">{t('Comment vérifier que cela a fonctionné')}</dt><dd className="mt-0.5 leading-6 text-slate-900 dark:text-slate-100">{action.measure}</dd></div>
              </dl>
              {parts.flags && <p className="text-sm leading-6 text-slate-600 dark:text-slate-300"><span className="font-semibold text-slate-800 dark:text-slate-200">{t('Signes d’alerte du scénario : ')}</span>{parts.flags}.</p>}
              {action.caveat && <p className="flex items-start gap-2 rounded-xl bg-slate-50 px-3.5 py-3 text-sm leading-6 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300"><Info size={15} aria-hidden className="mt-1 shrink-0" />{action.caveat}</p>}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}
