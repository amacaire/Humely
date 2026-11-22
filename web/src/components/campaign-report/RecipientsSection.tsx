"use client";

import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Eye, Flag, Globe, KeyRound, Minus, MousePointerClick, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CARD, SectionHeading, TONE } from './parts';
import { Modal } from '../ui/Modal';
import { PasswordStrengthBadge } from '../password-health/PasswordStrengthBadge';
import { apiFetch } from '../../lib/api';
import { tx, useLocale, useT } from '../../lib/i18n';

type Behavior = 'SAFE' | 'INTERMEDIATE' | 'AT_RISK';

export type RecipientRow = {
  recipientId: string;
  name: string;
  email: string;
  status: string;
  opened: boolean;
  clicked: boolean;
  visited: boolean;
  submitted: boolean;
  reported: boolean;
  score: number;
  badge: Behavior;
  passwordStrength?: string | null;
  lastInteractionAt: string | null;
};
type TimelineEvent = { eventType: string; occurredAt: string };

const EVENT_LABELS: Record<string, string> = {
  QUEUED: tx('Mis en file d’envoi'), SENT: tx('E-mail envoyé'), FAILED: tx('Échec d’envoi'), OPENED: tx('E-mail ouvert'),
  CLICKED: tx('Lien cliqué'), VISITED: tx('Page de simulation visitée'), FORM_SUBMITTED: tx('Identifiants saisis (compromis)'), REPORTED: tx('E-mail signalé'),
};

const BEHAVIOR = {
  SAFE: { tone: TONE.good, label: tx('Comportement sûr') },
  INTERMEDIATE: { tone: TONE.watch, label: tx('À surveiller') },
  AT_RISK: { tone: TONE.alert, label: tx('À accompagner') },
} as const;

function BehaviorTag({ behavior }: { behavior: Behavior }) {
  const t = useT();
  const { tone, label } = BEHAVIOR[behavior];
  const Icon = behavior === 'SAFE' ? CheckCircle2 : tone.icon;
  return <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${tone.text}`}><Icon size={15} aria-hidden />{t(label)}</span>;
}

/** What the person did, in words and icons, in the order of the journey. Only what happened is listed: a row of empty marks says less than "no action". */
function Journey({ row }: { row: RecipientRow }) {
  const t = useT();
  const items: Array<{ key: string; icon: typeof Eye; label: string; className: string }> = [];
  if (row.opened) items.push({ key: 'o', icon: Eye, label: t('Ouvert'), className: 'text-slate-500 dark:text-slate-400' });
  if (row.clicked) items.push({ key: 'c', icon: MousePointerClick, label: t('Cliqué'), className: TONE.watch.text });
  else if (row.visited) items.push({ key: 'v', icon: Globe, label: t('Page visitée'), className: TONE.watch.text });
  if (row.submitted) items.push({ key: 's', icon: KeyRound, label: t('Identifiants saisis'), className: TONE.alert.text });
  if (row.reported) items.push({ key: 'r', icon: Flag, label: t('Signalé'), className: TONE.good.text });
  if (items.length === 0) return <span className="inline-flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400"><Minus size={14} aria-hidden />{t('Aucune action')}</span>;
  return (
    <ul className="flex flex-wrap gap-x-3.5 gap-y-1">
      {items.map(({ key, icon: Icon, label, className }) => <li key={key} className={`inline-flex items-center gap-1.5 text-sm font-medium ${className}`}><Icon size={14} aria-hidden />{label}</li>)}
    </ul>
  );
}

const FILTERS: Array<{ value: '' | Behavior; label: string }> = [
  { value: '', label: tx('Toutes') }, { value: 'AT_RISK', label: tx('À accompagner') }, { value: 'INTERMEDIATE', label: tx('À surveiller') }, { value: 'SAFE', label: tx('Sûres') },
];

/**
 * The nominative list — only for a reader with the right to see individuals (the page decides). Search, one-click filter by behaviour, sort and paging
 * keep the API's contract unchanged. A table on wide screens, one card per person on a phone: no horizontal scroll. `initialBadge` lets another section
 * ("voir les personnes concernées") open it already filtered.
 */
export function RecipientsSection({ campaignId, initialBadge = '' }: { campaignId: string; initialBadge?: '' | Behavior }) {
  const t = useT();
  const locale = useLocale();
  const [search, setSearch] = useState('');
  const [badge, setBadge] = useState<'' | Behavior>(initialBadge);
  const [sort, setSort] = useState('name');
  const [page, setPage] = useState(1);
  const [timelineFor, setTimelineFor] = useState<RecipientRow | null>(null);
  const [typed, setTyped] = useState('');

  const { data, isFetching, isError, refetch } = useQuery<{ items: RecipientRow[]; total: number; page: number; pageSize: number }>({
    queryKey: ['campaign-report-recipients', campaignId, search, badge, sort, page],
    queryFn: () => apiFetch(`/campaigns/${campaignId}/report/recipients?search=${encodeURIComponent(search)}&badge=${badge}&sort=${sort}&page=${page}&pageSize=20`),
    placeholderData: (prev) => prev,
  });
  const { data: timeline } = useQuery<TimelineEvent[]>({
    queryKey: ['recipient-timeline', campaignId, timelineFor?.recipientId],
    queryFn: () => apiFetch(`/campaigns/${campaignId}/report/recipients/${timelineFor!.recipientId}/timeline`),
    enabled: !!timelineFor,
  });

  const showStrength = Boolean(data?.items.some((r) => r.passwordStrength));
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  // A short pause after typing: one request per word, not per key.
  useEffect(() => {
    const id = setTimeout(() => { setSearch(typed); setPage(1); }, 250);
    return () => clearTimeout(id);
  }, [typed]);
  const filtered = search !== '' || typed !== '' || badge !== '';
  const lastSeen = (iso: string | null) => (iso ? new Date(iso).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) : t('Aucune interaction'));

  const field = 'h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

  return (
    <section id="personnes" aria-labelledby="personnes-title" className="scroll-mt-36">
      <SectionHeading id="personnes-title" title={t('Résultats individuels')} description={t('Pour accompagner : ce que chaque personne a fait pendant la simulation. Cliquez sur une personne pour voir sa chronologie.')} />
      <div className={`${CARD} overflow-hidden`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div role="group" aria-label={t('Filtrer par comportement')} className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={badge === f.value}
                onClick={() => { setBadge(f.value); setPage(1); }}
                className={`h-9 rounded-lg px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-500 motion-reduce:transition-none ${badge === f.value ? 'bg-slate-950 text-white dark:bg-slate-100 dark:text-slate-950' : 'border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`}
              >{t(f.label)}</button>
            ))}
          </div>
          <div className="ml-auto flex min-w-0 flex-1 flex-wrap justify-end gap-2 sm:flex-none">
            <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-none">
              <Search size={14} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="search" aria-label={t('Rechercher une personne')} placeholder={t('Rechercher…')} value={typed} onChange={(e) => setTyped(e.target.value)} className={`${field} w-full pl-8`} />
            </div>
            <select aria-label={t('Trier par')} value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} className={field}>
              <option value="name">{t('Trier par nom')}</option>
              <option value="score">{t('Trier par score')}</option>
              <option value="lastInteraction">{t('Trier par dernière interaction')}</option>
            </select>
          </div>
        </div>

        <div className={`transition-opacity duration-150 motion-reduce:transition-none ${isFetching && data ? 'opacity-60' : ''}`} aria-busy={isFetching}>
          {isError && !data ? (
            <div role="alert" className="px-5 py-10 text-center text-sm text-slate-600 dark:text-slate-300">
              {t('La liste n’a pas pu être chargée.')} <button type="button" onClick={() => refetch()} className="font-semibold text-violet-700 underline underline-offset-2 dark:text-violet-300">{t('Réessayer')}</button>
            </div>
          ) : !data ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400" role="status">{t('Chargement…')}</p>
          ) : data.items.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              <p>{t('Aucun résultat pour ces filtres.')}</p>
              {filtered && <button type="button" onClick={() => { setTyped(''); setSearch(''); setBadge(''); setPage(1); }} className="mt-2 font-semibold text-violet-700 underline underline-offset-2 dark:text-violet-300">{t('Réinitialiser les filtres')}</button>}
            </div>
          ) : (
            <>
              <table className="hidden w-full text-sm md:table">
                <caption className="sr-only">{t('Résultats individuels de la campagne')}</caption>
                <thead>
                  <tr className="border-b border-slate-100 text-left text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th scope="col" className="px-5 py-3 font-medium">{t('Personne')}</th>
                    <th scope="col" className="px-3 py-3 font-medium">{t('Ce qu’elle a fait')}</th>
                    <th scope="col" className="px-3 py-3 font-medium">{t('Comportement')}</th>
                    {showStrength && <th scope="col" className="px-3 py-3 font-medium">{t('Robustesse du mot de passe')}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.items.map((r) => (
                    <tr key={r.recipientId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3">
                        <button type="button" onClick={() => setTimelineFor(r)} className="-m-1 rounded p-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
                          <span className="block font-medium text-slate-900 dark:text-slate-100">{r.name}</span>
                          <span className="block text-slate-500 dark:text-slate-400">{r.email}</span>
                        </button>
                      </td>
                      <td className="px-3 py-3"><Journey row={r} /></td>
                      <td className="px-3 py-3"><BehaviorTag behavior={r.badge} /></td>
                      {showStrength && <td className="px-3 py-3"><PasswordStrengthBadge level={r.passwordStrength} /></td>}
                    </tr>
                  ))}
                </tbody>
              </table>

              <ul className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
                {data.items.map((r) => (
                  <li key={r.recipientId}>
                    <button type="button" onClick={() => setTimelineFor(r)} className="block w-full px-5 py-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500">
                      <span className="flex items-start justify-between gap-3">
                        <span className="min-w-0"><span className="block truncate font-medium text-slate-900 dark:text-slate-100">{r.name}</span><span className="block truncate text-sm text-slate-500 dark:text-slate-400">{r.email}</span></span>
                        <span className="shrink-0"><BehaviorTag behavior={r.badge} /></span>
                      </span>
                      <span className="mt-2.5 block"><Journey row={r} /></span>
                      {showStrength && r.passwordStrength && <span className="mt-2 block"><PasswordStrengthBadge level={r.passwordStrength} /></span>}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        {data && data.total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>{t('{count, plural, one {{count} personne} other {{count} personnes}}', { count: data.total })}{pages > 1 && <> · {t('page {page} sur {pages}', { page: data.page, pages })}</>}</span>
            {pages > 1 && (
              <div className="flex gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="h-9 rounded-lg border border-slate-200 px-3 font-medium text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{t('Précédent')}</button>
                <button type="button" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="h-9 rounded-lg border border-slate-200 px-3 font-medium text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{t('Suivant')}</button>
              </div>
            )}
          </div>
        )}
      </div>

      <Modal open={!!timelineFor} onClose={() => setTimelineFor(null)} title={timelineFor?.name ?? ''} description={timelineFor?.email}>
        {!timeline ? (
          <p className="text-sm text-slate-500 dark:text-slate-400" role="status">{t('Chargement…')}</p>
        ) : timeline.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('Aucune interaction enregistrée pour ce destinataire.')}</p>
        ) : (
          <ol className="space-y-4 border-l border-slate-200 pl-5 dark:border-slate-700">
            {timeline.map((event, i) => (
              <li key={i} className="relative text-sm">
                <span aria-hidden className={`absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full ${event.eventType === 'FORM_SUBMITTED' ? 'bg-rose-500' : event.eventType === 'REPORTED' ? 'bg-emerald-500' : event.eventType === 'CLICKED' || event.eventType === 'VISITED' ? 'bg-amber-500' : 'bg-slate-400'}`} />
                <p className="font-medium text-slate-900 dark:text-slate-100">{EVENT_LABELS[event.eventType] ? t(EVENT_LABELS[event.eventType]) : event.eventType}</p>
                <p className="text-slate-500 dark:text-slate-400">{lastSeen(event.occurredAt)}</p>
              </li>
            ))}
          </ol>
        )}
      </Modal>
    </section>
  );
}
