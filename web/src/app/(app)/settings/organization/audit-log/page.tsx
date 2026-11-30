"use client";

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Download, History, Loader2, Lock, Search } from 'lucide-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiFetch, bearerHeaders, getAccessToken, getApiOrigin } from '../../../../../lib/api';
import { useEntitlements } from '../../../../../lib/entitlements';
import { useToast } from '../../../../../lib/toast-context';
import { currentLocale, useT } from '../../../../../lib/i18n';
import { actionsMatching, auditActionLabel, auditChangeLines, isSensitiveAction } from '../../../../../lib/audit-labels';
import { NO_FILTER, PERIOD_PRESETS, activeFilters, auditQuery, isAutomatic, type AuditFilterState, type PeriodId } from '../../../../../lib/audit-view';
import { FilterChips, SearchField, SelectField } from '../../../../../components/access/kit/fields';
import { ActorLine, SensitiveMark, TargetLine } from '../../../../../components/access/audit/AuditParts';
import { AuditDetail } from '../../../../../components/access/audit/AuditDetail';
import type { AuditEntry, AuditLogPage, Facets } from '../../../../../components/access/audit/audit-types';
import { focusRing, panel, quietButton } from '../../../../../components/ui/button-styles';

const LIMIT = 50;
const ROW_GRID = 'md:grid md:grid-cols-[8.5rem_minmax(0,1.5fr)_minmax(0,2fr)_minmax(0,1.2fr)] md:items-start md:gap-x-5';
const dateInput = 'h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus-visible:border-violet-400 focus-visible:ring-2 focus-visible:ring-violet-400/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

const day = (iso: string) => new Date(iso).toLocaleDateString(currentLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
const time = (iso: string) => new Date(iso).toLocaleTimeString(currentLocale(), { hour: '2-digit', minute: '2-digit' });
const fullDateTime = (iso: string) => new Date(iso).toLocaleString(currentLocale(), { dateStyle: 'long', timeStyle: 'short' });

/** The CSV export is a function of the Entreprise offer: the button is there when the offer has it, an explanation (not an error) when it does not. The API refuses the call regardless. */
function ExportControl({ query, count, filtered }: { query: string; count: number | undefined; filtered: boolean }) {
  const t = useT();
  const { hasFeature, data: entitlements } = useEntitlements();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (entitlements && !hasFeature('audit.export')) {
    return <p className="flex max-w-xs items-start gap-2 text-sm text-slate-700 dark:text-slate-300"><Lock size={14} aria-hidden className="mt-1 shrink-0" /><span>{t('L’export du journal en CSV est inclus dans l’offre Entreprise.')} <Link href="/settings/organization/subscription#offres" className={`rounded font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300 ${focusRing}`}>{t('Voir les offres')}</Link></span></p>;
  }
  const download = async () => {
    setBusy(true);
    try {
      const response = await fetch(`${getApiOrigin()}/api/v1/audit-log/export.csv${query ? `?${query}` : ''}`, { headers: bearerHeaders(getAccessToken()) });
      if (!response.ok) throw new Error(response.status === 403 ? t('Votre rôle ne permet pas d’exporter le journal.') : t('L’export a échoué.'));
      const url = URL.createObjectURL(await response.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = `journal-audit-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(filtered ? t('Export du journal filtré téléchargé.') : t('Export du journal téléchargé.'));
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : t('L’export a échoué.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <button type="button" onClick={download} disabled={busy} className={quietButton}>
        {busy ? <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <Download size={16} aria-hidden />}{t('Exporter en CSV')}
      </button>
      <p className="text-xs text-slate-600 dark:text-slate-400">{filtered ? t('{count, plural, one {Exporte l’entrée qui correspond aux filtres} other {Exporte les # entrées qui correspondent aux filtres}}', { count: count ?? 0 }) : t('Exporte tout le journal')}</p>
    </div>
  );
}

/** The period, as a row of choices people read at once — and a custom range when none of them fits. */
function PeriodPicker({ period, custom, onChange }: { period: PeriodId; custom: { from: string; to: string }; onChange: (period: PeriodId, custom: { from: string; to: string }) => void }) {
  const t = useT();
  const choices = [...PERIOD_PRESETS, { id: 'custom' as const, label: 'Personnalisée' }];
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div role="radiogroup" aria-label={t('Période')} className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {choices.map((choice) => (
          <button key={choice.id} type="button" role="radio" aria-checked={period === choice.id} onClick={() => onChange(choice.id, custom)} className={`min-h-8 rounded-lg px-3 text-[13px] font-semibold transition-colors motion-reduce:transition-none ${focusRing} ${period === choice.id ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-950 dark:text-slate-100' : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-slate-100'}`}>{t(choice.label)}</button>
        ))}
      </div>
      {period === 'custom' && (
        <div className="hub-reveal flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">{t('Du')}<input type="date" value={custom.from} max={custom.to || undefined} onChange={(e) => onChange('custom', { ...custom, from: e.target.value })} className={dateInput} /></label>
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">{t('au')}<input type="date" value={custom.to} min={custom.from || undefined} onChange={(e) => onChange('custom', { ...custom, to: e.target.value })} className={dateInput} /></label>
        </div>
      )}
    </div>
  );
}

/**
 * Configuration › Membres & accès › Journal d'audit: who did what, on what, and when — searchable, filterable, one event opened in full, and exportable exactly as filtered.
 * Everything shown is what the API recorded; automatic events (the platform's own work) are told apart and can be hidden.
 */
export default function AuditLogPage() {
  const t = useT();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<AuditFilterState>(NO_FILTER);
  const [debounced, setDebounced] = useState('');
  const [opened, setOpened] = useState<AuditEntry | null>(null);
  // What can be filtered on comes with every answer; the last one is kept for turning a typed text into action codes.
  const [lastFacets, setLastFacets] = useState<Facets | null>(null);
  const patch = (next: Partial<AuditFilterState>) => { setFilters((f) => ({ ...f, ...next })); setPage(1); };

  // The search box is typed into freely; the log is asked a moment after the last key.
  useEffect(() => {
    const timer = window.setTimeout(() => { setDebounced(filters.text.replace(/\s+/g, ' ').trim()); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [filters.text]);

  const effective: AuditFilterState = useMemo(() => ({ ...filters, text: debounced }), [filters, debounced]);
  // The server cannot read the labels the interface shows: it is told which actions' labels contain the text.
  const qActionsFor = (facets: Facets | null) => (debounced.length >= 2 ? actionsMatching(debounced, (facets?.actions ?? []).map((a) => a.action)) : []);

  const { data, isLoading, isError, isFetching, isPlaceholderData, refetch } = useQuery<AuditLogPage>({
    queryKey: ['audit-log', page, effective.text.length >= 2 ? effective.text : '', effective.action, effective.actor, effective.period, effective.custom.from, effective.custom.to, effective.hideAutomatic],
    queryFn: async () => {
      const p = auditQuery(effective, qActionsFor(lastFacets));
      p.set('page', String(page)); p.set('limit', String(LIMIT));
      const result = await apiFetch<AuditLogPage>(`/audit-log?${p.toString()}`);
      if (result.facets) setLastFacets(result.facets);
      return result;
    },
    placeholderData: keepPreviousData,
  });

  const facets = data?.facets ?? lastFacets;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const actionOptions = [...(facets?.actions ?? [])].map((a) => ({ ...a, label: auditActionLabel(a.action) })).sort((x, y) => x.label.localeCompare(y.label, currentLocale()));
  const chips = activeFilters(effective, (code) => auditActionLabel(code), (iso) => day(`${iso}T12:00:00`));
  const filtered = chips.length > 0;
  const reset = () => { setFilters(NO_FILTER); setDebounced(''); setPage(1); };
  const removeChip = (key: string) => {
    if (key === 'text') { setFilters((f) => ({ ...f, text: '' })); setDebounced(''); }
    else if (key === 'action') patch({ action: '' });
    else if (key === 'actor') patch({ actor: '' });
    else if (key === 'period') patch({ period: 'all', custom: { from: '', to: '' } });
    else if (key === 'automatic') patch({ hideAutomatic: false });
    setPage(1);
  };
  const exportQuery = auditQuery(effective, qActionsFor(facets)).toString();
  const retention = data?.retentionDays ? (data.retentionDays >= 365 && data.retentionDays % 365 === 0 ? t('{count, plural, one {# an} other {# ans}}', { count: data.retentionDays / 365 }) : t('{count, plural, one {# jour} other {# jours}}', { count: data.retentionDays })) : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <p className="pt-2 text-sm text-slate-600 dark:text-slate-400" aria-live="polite">
          {data ? <><strong className="font-semibold text-slate-950 dark:text-slate-100">{t('{count, plural, one {# événement} other {# événements}}', { count: data.total })}</strong>{filtered ? ` ${t('correspondent aux filtres')}` : ''}</> : t('Chargement…')}
        </p>
        <div id="audit-export"><ExportControl query={exportQuery} count={data?.total} filtered={filtered} /></div>
      </div>

      <div role="search" aria-label={t('Filtrer le journal')} className="space-y-3">
        <SearchField value={filters.text} onChange={(text) => setFilters((f) => ({ ...f, text }))} label={t('Rechercher dans le journal')} placeholder={t('Rechercher une action, une personne, une cible ou un identifiant')} />
        <div className="grid gap-2.5 sm:grid-cols-2">
          <SelectField label={t('Type d’action')} value={filters.action} onChange={(action) => patch({ action })}>
            <option value="">{t('Toutes les actions')}</option>
            {actionOptions.map((a) => <option key={a.action} value={a.action}>{a.label} ({a.count})</option>)}
          </SelectField>
          <SelectField label={t('Acteur')} value={filters.actor} onChange={(actor) => patch({ actor })}>
            <option value="">{t('Tous les acteurs')}</option>
            {(facets?.actors ?? []).map((a) => <option key={a.actor} value={a.actor}>{a.automatic ? t('Plateforme (automatique)') : a.actor} ({a.count})</option>)}
          </SelectField>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <PeriodPicker period={filters.period} custom={filters.custom} onChange={(period, custom) => patch({ period, custom })} />
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm text-slate-800 dark:text-slate-200">
            <input type="checkbox" checked={filters.hideAutomatic} onChange={(e) => patch({ hideAutomatic: e.target.checked })} className="h-4 w-4 accent-violet-600" />
            {t('Masquer les événements automatiques')}
          </label>
        </div>
        <FilterChips items={chips} onRemove={removeChip} onReset={reset} />
      </div>

      {isLoading ? (
        <div role="status" aria-label={t('Chargement du journal')} className={`${panel} space-y-4 p-5`}>{[0, 1, 2, 3, 4].map((i) => <div key={i} className="flex items-center gap-4"><span className="h-9 w-9 animate-pulse rounded-full bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /><span className="h-4 w-1/2 animate-pulse rounded bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /></div>)}</div>
      ) : isError && !data ? (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          {t('Impossible de charger le journal d’audit.')} <button type="button" onClick={() => refetch()} className="font-semibold underline">{t('Réessayer')}</button>
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className={`${panel} flex flex-col items-center px-6 py-14 text-center`}>
          <span aria-hidden className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{filtered ? <Search size={20} /> : <History size={20} />}</span>
          <p className="mt-4 text-base font-semibold text-slate-950 dark:text-slate-100">{filtered ? t('Aucun résultat') : t('Aucune action enregistrée')}</p>
          <p className="mt-1 max-w-sm text-sm text-slate-600 dark:text-slate-400">{filtered ? t('Aucune entrée du journal ne correspond à ces filtres.') : t('Les changements de réglages, de rôles et de permissions, les exports et les autres actions sensibles apparaîtront ici dès qu’ils auront lieu.')}</p>
          {filtered && <button type="button" onClick={reset} className={`${quietButton} mt-4`}>{t('Réinitialiser les filtres')}</button>}
        </div>
      ) : (
        <>
          <div id="audit-list" aria-busy={isFetching && isPlaceholderData} className={`${panel} overflow-hidden transition-opacity motion-reduce:transition-none ${isFetching && isPlaceholderData ? 'opacity-60' : ''}`}>
            <div aria-hidden className={`hidden border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300 ${ROW_GRID}`}>
              <span>{t('Date')}</span><span>{t('Acteur')}</span><span>{t('Action')}</span><span>{t('Cible')}</span>
            </div>
            <ol className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.items.map((entry) => {
                const auto = isAutomatic(entry.actorEmail);
                const lines = auditChangeLines(entry.action, entry.metadata);
                return (
                  <li key={entry.id}>
                    <button type="button" onClick={() => setOpened(entry)} aria-label={t('Voir le détail : {action}, {date}', { action: auditActionLabel(entry.action), date: fullDateTime(entry.createdAt) })} className={`block w-full px-5 py-4 text-left hover:bg-slate-50/80 focus-visible:bg-slate-50 dark:hover:bg-slate-800/40 ${ROW_GRID} ${focusRing} focus-visible:ring-inset`}>
                      <span className="flex items-baseline justify-between gap-3 md:block">
                        <time dateTime={entry.createdAt} className="block text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100">{day(entry.createdAt)}</time>
                        <time dateTime={entry.createdAt} className="block text-xs tabular-nums text-slate-600 dark:text-slate-400">{time(entry.createdAt)}</time>
                      </span>
                      <span className={`mt-2 block min-w-0 md:mt-0 ${auto ? 'opacity-90' : ''}`}><ActorLine email={entry.actorEmail} /></span>
                      <span className="mt-2 block min-w-0 md:mt-0">
                        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5"><span className="text-sm font-semibold text-slate-950 dark:text-slate-100">{auditActionLabel(entry.action)}</span>{isSensitiveAction(entry.action) && <SensitiveMark />}</span>
                        {lines.slice(0, 2).map((line) => <span key={line} className="mt-0.5 block text-[13px] text-slate-700 dark:text-slate-300">{line}</span>)}
                      </span>
                      <span className="mt-2 block min-w-0 md:mt-0"><TargetLine entry={entry} /></span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          <nav aria-label={t('Pagination du journal')} className="flex items-center justify-between gap-3 text-sm text-slate-600 dark:text-slate-400">
            <span>{t('Page {page} sur {total}', { page: data.page, total: totalPages })}</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} aria-label={t('Page précédente')} className={`${quietButton} h-10 w-10 !px-0`}><ChevronLeft size={16} aria-hidden /></button>
              <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages} aria-label={t('Page suivante')} className={`${quietButton} h-10 w-10 !px-0`}><ChevronRight size={16} aria-hidden /></button>
            </div>
          </nav>
        </>
      )}

      {retention && <p className="flex items-start gap-2 text-[13px] leading-5 text-slate-600 dark:text-slate-400"><History size={14} aria-hidden className="mt-0.5 shrink-0" />{t('Le journal est conservé {duration} : les entrées plus anciennes sont effacées automatiquement. Exportez ce dont vous avez besoin plus longtemps.', { duration: retention })}</p>}

      <AuditDetail entry={opened} onClose={() => setOpened(null)} />
    </div>
  );
}
