"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useId, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { dateTime, RECOMMENDATION_STATUS_LABEL, SEVERITY_META, type Recommendation, type RecommendationStatus } from '../../lib/sentinel';
import { SEVERITY_BAR } from '../../lib/sentinel-overview';
import { EFFORT_HELP, EFFORT_LABEL, findingsHref, findingsLine, hasChange, PRIORITY_META, SOURCE_NAME, STATUS_HELP } from '../../lib/sentinel-recommendations';
import { useToast } from '../../lib/toast-context';
import { inputClass, primaryButtonClass } from './ui';

const STATUSES = Object.keys(RECOMMENDATION_STATUS_LABEL) as RecommendationStatus[];
const SEVERITY_TEXT: Record<string, string> = { CRITICAL: 'text-rose-700 dark:text-rose-300', HIGH: 'text-orange-700 dark:text-orange-300', MEDIUM: 'text-amber-800 dark:text-amber-300', LOW: 'text-sky-800 dark:text-sky-300', INFO: 'text-slate-600 dark:text-slate-400' };
const heading = 'text-[13px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400';
const link = 'rounded-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300';

/** A neutral mark: the priority is a place in the queue, not a severity, so it borrows none of the severity colours. */
export function PriorityBadge({ priority }: { priority: string }) {
  const meta = PRIORITY_META[priority] ?? { label: priority, meaning: '' };
  const tone = priority === 'P1' ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
    : priority === 'P2' ? 'border-slate-500 text-slate-900 dark:border-slate-400 dark:text-slate-100'
    : 'border-slate-300 text-slate-600 dark:border-slate-600 dark:text-slate-300';
  return (
    <span title={meta.meaning} className={`inline-flex h-5 shrink-0 items-center rounded border px-1.5 text-[11px] font-bold tabular-nums leading-none ${tone}`}>
      <span className="sr-only">Priorité </span>{meta.label}
    </span>
  );
}

export function StatusPill({ status }: { status: RecommendationStatus }) {
  const tone = {
    OPEN: 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300',
    IN_PROGRESS: 'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-200',
    DECLARED_DONE: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200',
    RISK_ACCEPTED: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200',
  }[status];
  return <span className={`inline-flex items-center rounded-full border px-2 py-px text-xs font-semibold ${tone}`}>{RECOMMENDATION_STATUS_LABEL[status]}</span>;
}

function SeverityMark({ severity }: { severity: Recommendation['maxSeverity'] }) {
  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold ${SEVERITY_TEXT[severity]}`} title="Sévérité du constat ouvert le plus grave">
      <span aria-hidden className={`size-2 rounded-full ${SEVERITY_BAR[severity]}`} /><span className="sr-only">Constat le plus grave : </span>{SEVERITY_META[severity].label}
    </span>
  );
}

/**
 * One recommendation of the list: its place in the processing order, what to do, why, and what it rests on. The heading's button unfolds it in
 * place; the address keeps its anchor (#KEY), the overview's link.
 */
export function RecommendationRow({ item, rank, open, onToggle, canManage, sources, onSaved }: {
  item: Recommendation; rank: number | undefined; open: boolean; onToggle: () => void; canManage: boolean; sources: string[]; onSaved: (key: string, status: RecommendationStatus) => void;
}) {
  const detailId = `${item.key}-detail`;
  return (
    <li id={item.key} className="scroll-mt-24">
      <h3>
        <button type="button" aria-expanded={open} aria-controls={detailId} onClick={onToggle}
          className="group grid w-full grid-cols-[minmax(0,1fr)_1rem] gap-x-4 px-4 py-4 text-left outline-none hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 sm:grid-cols-[2.25rem_minmax(0,1fr)_1rem] sm:px-5 dark:hover:bg-slate-800/40 dark:focus-visible:bg-slate-800/40">
          <span aria-hidden className="hidden pt-px text-lg font-semibold tabular-nums leading-6 text-slate-400 sm:block dark:text-slate-500">{rank ?? '–'}</span>
          <span className="min-w-0">
            <span className="flex items-start gap-2">
              <span className="mt-0.5"><PriorityBadge priority={item.priority} /></span>
              <span className="text-[15px] font-semibold leading-6 text-slate-950 group-hover:underline dark:text-slate-50">
                {rank !== undefined && <span className="sr-only">Rang {rank} dans l’ordre de traitement. </span>}{item.title}
              </span>
            </span>
            <span className="mt-1 block text-[13px] leading-5 text-slate-600 dark:text-slate-400">{item.risk}</span>
            <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] leading-5 sm:gap-x-2 text-slate-600 dark:text-slate-400">
              <SeverityMark severity={item.maxSeverity} />
              <span aria-hidden className="hidden text-slate-300 sm:inline dark:text-slate-600">·</span>
              <span className="tabular-nums">{findingsLine(item)}</span>
              <span aria-hidden className="hidden text-slate-300 sm:inline dark:text-slate-600">·</span>
              <span title={EFFORT_HELP}>Effort {(EFFORT_LABEL[item.effort] ?? item.effort).toLowerCase()}</span>
              {item.status !== 'OPEN' && <StatusPill status={item.status} />}
            </span>
          </span>
          <ChevronDown size={16} aria-hidden className={`mt-1 shrink-0 text-slate-400 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
        </button>
      </h3>
      <div id={detailId} hidden={!open}>
        {open && <RecommendationDetail item={item} canManage={canManage} sources={sources} onSaved={onSaved} />}
      </div>
    </li>
  );
}

function RecommendationDetail({ item, canManage, sources, onSaved }: { item: Recommendation; canManage: boolean; sources: string[]; onSaved: (key: string, status: RecommendationStatus) => void }) {
  const priority = PRIORITY_META[item.priority];
  return (
    <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-5 sm:px-5 sm:pl-[4.25rem] dark:border-slate-800 dark:bg-slate-950/30">
      <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-6 text-sm leading-6 text-slate-700 dark:text-slate-300">
          <section>
            <h4 className={heading}>Pourquoi agir</h4>
            <p className="mt-1.5 max-w-prose">{item.explanation}</p>
          </section>
          <section>
            <h4 className={heading}>Étapes proposées</h4>
            <p className="mt-1 max-w-prose text-xs leading-5 text-slate-500 dark:text-slate-400">À réaliser par vos administrateurs, dans leurs propres outils. Humely n’exécute aucune de ces actions et ne modifie rien dans vos annuaires.</p>
            <ol className="mt-3 max-w-prose space-y-2.5">
              {item.steps.map((step, index) => (
                <li key={step} className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-2">
                  <span aria-hidden className="mt-0.5 inline-flex size-5 items-center justify-center rounded-full border border-slate-300 text-[11px] font-semibold tabular-nums text-slate-600 dark:border-slate-600 dark:text-slate-300">{index + 1}</span>
                  <span className="break-words">{step}</span>
                </li>
              ))}
            </ol>
          </section>
          {(item.prerequisites.length > 0 || item.license) && (
            <dl className={`grid max-w-prose gap-3 ${item.prerequisites.length > 0 && item.license ? 'sm:grid-cols-2' : ''}`}>
              {item.prerequisites.length > 0 && (
                <div>
                  <dt className={heading}>Avant de commencer</dt>
                  <dd className="mt-1"><ul className="list-disc space-y-0.5 pl-4">{item.prerequisites.map((p) => <li key={p}>{p}</li>)}</ul></dd>
                </div>
              )}
              {item.license && <div><dt className={heading}>Licence</dt><dd className="mt-1">{item.license}</dd></div>}
            </dl>
          )}
          <section className="max-w-prose rounded-xl border border-slate-200 bg-white px-3.5 py-3 dark:border-slate-800 dark:bg-slate-900">
            <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">Justification technique</h4>
            <p className="mt-1 break-words text-xs leading-5 text-slate-600 dark:text-slate-400">{item.technical}</p>
          </section>
        </div>

        <aside className="min-w-0 space-y-6 text-sm text-slate-700 dark:text-slate-300" aria-label="Origine et suivi">
          <section>
            <h4 className={heading}>À l’origine</h4>
            <p className="mt-1.5 font-semibold text-slate-900 dark:text-slate-100">{findingsLine(item)}</p>
            <ul className="mt-2 space-y-1.5">
              {item.controls.map((c) => (
                <li key={c.id}>
                  <Link href={findingsHref(c.id)} className={`${link} inline-flex items-start gap-1 text-[13px] leading-5`}>{c.name}<ArrowRight size={13} aria-hidden className="mt-1 shrink-0" /></Link>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">La liste des constats d’un contrôle montre aussi les doublons entre sources et les constats sous exception, qui ne comptent pas ici.</p>
          </section>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px] leading-5">
            <dt className="text-slate-500 dark:text-slate-400">Priorité</dt>
            <dd><span className="font-semibold text-slate-900 dark:text-slate-100">{item.priority}</span>{priority ? ` · ${priority.meaning.charAt(0).toLowerCase()}${priority.meaning.slice(1)}` : ''}</dd>
            <dt className="text-slate-500 dark:text-slate-400">Effort</dt>
            <dd><span className="font-semibold text-slate-900 dark:text-slate-100">{EFFORT_LABEL[item.effort] ?? item.effort}</span> · <span className="text-slate-600 dark:text-slate-400">{EFFORT_HELP}</span></dd>
            {sources.length > 0 && (<><dt className="text-slate-500 dark:text-slate-400">Source</dt><dd>{sources.map((s) => SOURCE_NAME[s] ?? 'Toutes sources').join(', ')}</dd></>)}
          </dl>
          <StatusPanel item={item} canManage={canManage} onSaved={onSaved} />
        </aside>
      </div>
    </div>
  );
}

type HistoryEntry = { fromStatus: RecommendationStatus | null; toStatus: RecommendationStatus; note: string | null; actor: string; at: string };

/** The declared status: who said what, when. A declaration, never an action on the directories, and it leaves findings and controls as they are. */
function StatusPanel({ item, canManage, onSaved }: { item: Recommendation; canManage: boolean; onSaved: (key: string, status: RecommendationStatus) => void }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <h4 className={heading}>Suivi</h4>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <StatusPill status={item.status} />
        {item.statusBy && item.statusAt && <span className="text-xs text-slate-500 dark:text-slate-400">par {item.statusBy}, le {dateTime(item.statusAt)}</span>}
      </div>
      {item.statusNote && <p className="mt-2 break-words border-l-2 border-slate-200 pl-2.5 text-[13px] leading-5 text-slate-700 dark:border-slate-700 dark:text-slate-300">{item.statusNote}</p>}
      {canManage
        ? <StatusForm key={`${item.status}-${item.statusAt ?? ''}`} item={item} onSaved={onSaved} />
        : <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">Lecture seule. Changer le statut demande la permission « Changer le statut des recommandations Sentinel ».</p>}
      <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">Le statut est une déclaration de votre équipe. Il ne modifie ni vos annuaires, ni les constats, ni les contrôles : un constat se ferme quand une collecte ne voit plus le risque.</p>
      <History itemKey={item.key} />
    </section>
  );
}

function StatusForm({ item, onSaved }: { item: Recommendation; onSaved: (key: string, status: RecommendationStatus) => void }) {
  const toast = useToast();
  const client = useQueryClient();
  const id = useId();
  const [status, setStatus] = useState<RecommendationStatus>(item.status);
  const [note, setNote] = useState(item.statusNote ?? '');
  const update = useMutation({
    mutationFn: () => apiFetch(`/sentinel/recommendations/${encodeURIComponent(item.key)}`, { method: 'PATCH', body: JSON.stringify({ status, ...(note.trim() ? { note: note.trim() } : {}) }) }),
    onSuccess: () => {
      onSaved(item.key, status);
      toast.success(`Statut enregistré : « ${RECOMMENDATION_STATUS_LABEL[status]} ». Rien n’a été modifié dans vos annuaires ; les constats restent ouverts jusqu’à la prochaine collecte qui ne voit plus le risque.`);
      void client.invalidateQueries({ queryKey: ['sentinel'] });
    },
  });
  const changed = hasChange(item, status, note);
  return (
    <form className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800" onSubmit={(e) => { e.preventDefault(); if (changed && !update.isPending) update.mutate(); }}>
      <fieldset>
        <legend className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">Déclarer un statut</legend>
        <div className="mt-2 space-y-1">
          {STATUSES.map((s) => (
            <label key={s} className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 has-[:checked]:bg-violet-50 dark:has-[:checked]:bg-violet-500/10">
              <input type="radio" name={`${id}-status`} value={s} checked={status === s} onChange={() => setStatus(s)} className="mt-1 size-4 accent-violet-700" />
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold leading-5 text-slate-900 dark:text-slate-100">{RECOMMENDATION_STATUS_LABEL[s]}</span>
                {status === s && <span className="block text-xs leading-5 text-slate-600 dark:text-slate-400">{STATUS_HELP[s]}</span>}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block">
        <span className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">Note <span className="font-normal text-slate-500 dark:text-slate-400">(facultative)</span></span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder={status === 'RISK_ACCEPTED' ? 'Raison de l’acceptation, échéance de revue…' : 'Ticket, personne en charge, justification…'} className={`${inputClass} mt-1 h-auto py-2 leading-5`} />
        <span className="mt-0.5 block text-right text-[11px] tabular-nums text-slate-400">{note.length}/500</span>
      </label>
      {update.isError && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{update.error instanceof Error && update.error.message ? update.error.message : 'Le statut n’a pas pu être enregistré.'} Rien n’a changé.</p>}
      <button type="submit" disabled={!changed || update.isPending} className={`${primaryButtonClass} w-full`}>{update.isPending ? 'Enregistrement…' : 'Enregistrer le statut'}</button>
    </form>
  );
}

function History({ itemKey }: { itemKey: string }) {
  const history = useQuery<HistoryEntry[]>({ queryKey: ['sentinel', 'recommendation-history', itemKey], queryFn: () => apiFetch(`/sentinel/recommendations/${encodeURIComponent(itemKey)}/history`), retry: 1 });
  return (
    <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
      <h5 className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">Historique</h5>
      {history.isLoading ? <p role="status" className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">Chargement…</p>
        : history.isError ? <p role="alert" className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">Historique indisponible. <button type="button" onClick={() => void history.refetch()} className="font-semibold underline">Réessayer</button></p>
        : !history.data || history.data.length === 0 ? <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">Aucun changement de statut enregistré.</p>
        : (
          <ol className="mt-2 space-y-2.5">
            {history.data.map((h, index) => (
              <li key={`${h.at}-${index}`} className="text-xs leading-5 text-slate-600 dark:text-slate-400">
                <span className="block font-semibold text-slate-800 dark:text-slate-200">{h.fromStatus ? `${RECOMMENDATION_STATUS_LABEL[h.fromStatus]} → ` : ''}{RECOMMENDATION_STATUS_LABEL[h.toStatus]}</span>
                <span className="block break-words">{dateTime(h.at)} · {h.actor}</span>
                {h.note && <span className="block break-words text-slate-700 dark:text-slate-300">« {h.note} »</span>}
              </li>
            ))}
          </ol>
        )}
    </div>
  );
}
