"use client";

import Link from 'next/link';
import { ArrowRight, Users } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { PRIORITY_BANDS, PRIORITY_META, type ActionCenterData, type ActionItem, type BehaviorKey, type Overview } from '../../lib/risk';
import { FOCUS, PANEL } from './risk-ui';

const BEHAVIOR_LABEL: Record<BehaviorKey, string> = { recognize: 'Reconnaître les leurres', credentials: 'Protéger ses identifiants', report: 'Signaler les menaces', learn: 'Se former et progresser' };
/** How many actions the dashboard lists before sending to the full centre. */
const SHOWN = 4;

const peopleText = (item: ActionItem, minGroupSize: number) => (item.affectedHidden ? `Moins de ${minGroupSize} personnes` : item.affected === null ? null : `${item.affected} personne${item.affected > 1 ? 's' : ''}${item.population > 0 ? ` sur ${item.population}` : ''}`);

/** Count of actions per priority — all four, always, so a « 0 critique » is information too. Icon AND word AND number: never the colour alone. */
function PriorityCounts({ bands, total }: { bands: ActionCenterData['bands']; total: number }) {
  return (
    <ul className="grid grid-cols-2 divide-x divide-slate-100 border-b border-slate-100 sm:grid-cols-4 dark:divide-slate-800 dark:border-slate-800" aria-label={`${total} action${total > 1 ? 's' : ''} par priorité`}>
      {PRIORITY_BANDS.map((band) => {
        const meta = PRIORITY_META[band];
        const Icon = meta.icon;
        const count = bands[band];
        return (
          <li key={band} className="flex items-center gap-3 px-5 py-3.5 [&:nth-child(n+3)]:border-t [&:nth-child(n+3)]:border-slate-100 sm:[&:nth-child(n+3)]:border-t-0 dark:[&:nth-child(n+3)]:border-slate-800">
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${count === 0 ? 'bg-transparent text-slate-400 ring-slate-200 dark:text-slate-500 dark:ring-slate-700' : meta.chip}`}><Icon size={15} aria-hidden /></span>
            <span className="leading-tight">
              <span className={`block text-xl font-bold tabular-nums ${count === 0 ? 'text-slate-400 dark:text-slate-500' : 'text-slate-950 dark:text-white'}`}>{count}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">{meta.label}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Item({ item, rank, minGroupSize }: { item: ActionItem; rank: number; minGroupSize: number }) {
  const meta = PRIORITY_META[item.priority.band];
  const Icon = meta.icon;
  const people = peopleText(item, minGroupSize);
  return (
    <li className="grid gap-x-6 gap-y-3 px-5 py-4 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <span aria-hidden className="w-4 text-sm font-bold tabular-nums text-slate-400 dark:text-slate-500">{rank}</span>
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${meta.chip}`}><Icon size={11} aria-hidden />Priorité {meta.label.toLowerCase()}</span>
          {people && <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300"><Users size={12} aria-hidden />{people}</span>}
          {item.behavior && <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"><span className="sr-only">Comportement visé : </span>{BEHAVIOR_LABEL[item.behavior]}</span>}
        </div>
        <h4 className="mt-1.5 pl-6 text-sm font-semibold text-slate-950 dark:text-slate-100">{item.title}</h4>
        <p className="mt-0.5 pl-6 text-xs leading-5 text-slate-600 dark:text-slate-400">{item.reason}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 pl-6 md:pl-0">
        {item.reviewHref && <Link href={item.reviewHref} className={`inline-flex min-h-9 items-center rounded-lg px-2.5 text-xs font-semibold text-slate-600 hover:text-violet-700 dark:text-slate-300 dark:hover:text-violet-300 ${FOCUS}`}>Voir les personnes</Link>}
        <Link href={item.programHref ?? item.action.href} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-slate-950 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500 ${FOCUS}`}>{item.action.label}<ArrowRight size={12} aria-hidden /></Link>
      </div>
    </li>
  );
}

function Frame({ children, total }: { children: React.ReactNode; total?: number }) {
  return (
    <div className={PANEL}>
      {children}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 sm:px-6 dark:border-slate-800">
        <p className="text-xs text-slate-500 dark:text-slate-400">Chaque action indique les chiffres qui la déclenchent ; l’effet attendu n’est jamais garanti.</p>
        <Link href="/risk/actions" className={`inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300 ${FOCUS}`}>{total && total > SHOWN ? `Les ${total} actions` : 'Centre d’actions'}<ArrowRight size={12} aria-hidden /></Link>
      </div>
    </div>
  );
}

/**
 * C — what to do now, for the whole organisation: the action centre's own data (nothing re-ranked here), counted by priority and listed from the most urgent,
 * each with its reason, the people concerned, the behaviour it targets and the existing screen that carries it out.
 */
function OrganizationActions() {
  const { data, isLoading, isError, refetch } = useQuery<ActionCenterData>({ queryKey: ['risk', 'action-center'], queryFn: () => apiFetch('/risk/action-center') });
  if (isLoading) return <div role="status" aria-label="Chargement des actions" className="h-52 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />;
  if (isError || !data) return <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">Impossible de charger les actions. <button type="button" onClick={() => void refetch()} className="font-semibold underline">Réessayer</button></p>;
  const minGroupSize = data.minGroupSize ?? 5;
  const shown = data.items.slice(0, SHOWN);
  return (
    <Frame total={data.items.length}>
      <PriorityCounts bands={data.bands} total={data.items.length} />
      {shown.length === 0 ? (
        <p className="px-6 py-8 text-center text-sm text-slate-500 dark:text-slate-400">{data.suppressed ? `Aucune action tant que la mesure repose sur moins de ${minGroupSize} personnes.` : 'Rien ne justifie d’agir pour le moment : aucune règle n’est déclenchée par les chiffres actuels.'}</p>
      ) : (
        <ol className="divide-y divide-slate-100 dark:divide-slate-800" aria-label="Actions prioritaires">{shown.map((item, i) => <Item key={item.key} item={item} rank={i + 1} minGroupSize={minGroupSize} />)}</ol>
      )}
    </Frame>
  );
}

/** For one group the action centre does not apply (it is the organisation's): the group's own recommendations, as the overview gives them. */
function GroupActions({ actions }: { actions: Overview['priorityActions'] }) {
  return (
    <div className={PANEL}>
      {actions.length === 0 ? (
        <p className="px-6 py-8 text-center text-sm text-slate-500 dark:text-slate-400">Aucune action prioritaire pour ce groupe pour le moment.</p>
      ) : (
        <ol className="divide-y divide-slate-100 dark:divide-slate-800" aria-label="Actions recommandées pour ce groupe">
          {actions.map((r, i) => (
            <li key={r.ruleCode} className="grid gap-x-6 gap-y-3 px-5 py-4 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
              <div className="min-w-0">
                <h4 className="flex gap-2 text-sm font-semibold text-slate-950 dark:text-slate-100"><span aria-hidden className="w-4 font-bold tabular-nums text-slate-400 dark:text-slate-500">{i + 1}</span>{r.title}</h4>
                <p className="mt-0.5 pl-6 text-xs leading-5 text-slate-600 dark:text-slate-400">{r.reason}</p>
              </div>
              <div className="pl-6 md:pl-0"><Link href={r.action.href} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-slate-950 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500 ${FOCUS}`}>{r.action.label}<ArrowRight size={12} aria-hidden /></Link></div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function PriorityActions({ scope, groupActions }: { scope: Overview['scope']; groupActions: Overview['priorityActions'] }) {
  return scope === 'ORGANIZATION' ? <OrganizationActions /> : <GroupActions actions={groupActions} />;
}
