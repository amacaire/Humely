"use client";

import Link from 'next/link';
import { ArrowRight, Target } from 'lucide-react';
import { BAND_META } from '../../../lib/risk';
import { namesText, scopedAction, sharedText, type BehaviorFocusEntry } from '../../../lib/risk-groups';
import { FOCUS, PANEL } from '../risk-ui';
import { MaturityGauge } from './MaturityGauge';

/** Where the whole organisation stands on the behaviour — the same bar as the comparison above, so the two can be read together. */
function OrganizationStanding({ entry }: { entry: BehaviorFocusEntry }) {
  const card = entry.card;
  if (!card || card.mastery === null) return null;
  const band = BAND_META[card.band];
  const BandIcon = band.icon;
  return (
    <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
      <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Pour l’ensemble de l’organisation</p>
      <div className="mt-1.5 flex items-end justify-between gap-3">
        <p className="flex items-baseline gap-1"><span className="text-3xl font-bold leading-none tracking-tight tabular-nums text-slate-950 dark:text-white">{card.mastery}</span><span className="text-xs text-slate-500 dark:text-slate-400">/ 100</span></p>
        <span className={`inline-flex items-center gap-1 text-xs font-bold ${band.text}`}><BandIcon size={13} aria-hidden />{band.label}</span>
      </div>
      <div className="mt-3"><MaturityGauge value={card.mastery} band={card.band} organization={null} label={`${entry.label} : ${card.mastery} sur 100, niveau ${band.label}, pour l’organisation`} /></div>
      {card.finding && <p className="mt-3 text-xs leading-5 text-slate-600 dark:text-slate-400">{card.finding}</p>}
    </div>
  );
}

/**
 * D — the behaviours the groups have to work on, gathered. It adds to the table what a column cannot: how many groups share each one, what it means, where the whole
 * organisation stands on it, and the action that exists for it. It is a lead for organising awareness, never a verdict on a team.
 */
export function BehaviorFocus({ entries }: { entries: BehaviorFocusEntry[] }) {
  const single = entries.length === 1;
  // One behaviour: text on the left, where the organisation stands on the right. Several: two cards side by side, each stacked.
  const layout = single ? 'lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]' : 'content-start';
  return (
    <div className={`grid gap-4 ${single ? '' : 'lg:grid-cols-2'}`}>
      {entries.map((entry) => {
        // The programme opens with these groups as its audience; a link that cannot take groups stays as the server gave it.
        const action = entry.card?.action ? scopedAction(entry.card.action, entry.groupIds) : null;
        return (
          <article key={entry.key} aria-labelledby={`focus-${entry.key}`} className={`${PANEL} grid gap-x-10 gap-y-5 p-5 sm:p-6 ${layout}`}>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400"><Target size={14} aria-hidden className="text-violet-700 dark:text-violet-300" />{sharedText(entry)}</p>
              <h4 id={`focus-${entry.key}`} className="mt-1.5 text-lg font-bold tracking-tight text-slate-950 dark:text-slate-100">{entry.label}</h4>
              {entry.card && <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{entry.card.definition}</p>}
              <p className="mt-4 text-[13px] leading-5 text-slate-700 dark:text-slate-300"><span className="font-semibold text-slate-900 dark:text-slate-100">Groupes concernés : </span>{namesText(entry.groups)}.</p>
              {action && (
                <div className="mt-4">
                  <Link href={action.href} className={`inline-flex min-h-9 w-fit items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-50 dark:border-slate-700 dark:text-violet-300 dark:hover:bg-violet-500/10 ${FOCUS}`}>{action.label}<ArrowRight size={12} aria-hidden /></Link>
                  {action.scoped && <p className="mt-1.5 text-[11px] leading-4 text-slate-500 dark:text-slate-400">Le programme s’ouvre prérempli avec ces groupes ; vous vérifiez avant d’enregistrer.</p>}
                </div>
              )}
            </div>
            <OrganizationStanding entry={entry} />
          </article>
        );
      })}
      <p className="text-xs leading-5 text-slate-600 lg:col-span-full dark:text-slate-400">Pour chaque groupe, c’est le comportement le moins maîtrisé parmi ceux qui ont été mesurés. Un même comportement dans plusieurs groupes oriente la sensibilisation ; il ne dit rien des personnes, ni d’une faute des équipes.</p>
    </div>
  );
}
