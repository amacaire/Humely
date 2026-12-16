"use client";

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useRef, useState } from 'react';
import { FindingDrawer } from '../../../../components/sentinel/FindingDrawer';
import { buttonClass, cardClass, FilterSelect, FindingStateChip, LoadError, Loading, PageHeader, SearchBox, SeverityChip } from '../../../../components/sentinel/ui';
import { Pagination } from '../../../../components/ui/Pagination';
import { apiFetch } from '../../../../lib/api';
import { downloadCsv } from '../../../../lib/course-learning';
import { useAuth } from '../../../../lib/auth-context';
import { dateTime, SCOPE_LABEL, SEVERITIES, SEVERITY_META, TREND_LABEL, type Finding, type Paged, CONFIDENCE_META } from '../../../../lib/sentinel';
import { useToast } from '../../../../lib/toast-context';

const CATEGORIES = [{ value: '', label: 'Toutes les catégories' }, { value: 'MFA', label: 'MFA' }, { value: 'PRIVILEGE', label: 'Privilèges' }, { value: 'HYGIENE', label: 'Hygiène' }, { value: 'HYBRID', label: 'Hybride' }, { value: 'COLLECTION', label: 'Collecte' }];

function FindingsContent() {
  const initial = useSearchParams();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const [state, setState] = useState(initial.get('state') ?? 'OPEN');
  const [severity, setSeverity] = useState(initial.get('severity') ?? '');
  const [category, setCategory] = useState(initial.get('category') ?? '');
  const [scope, setScope] = useState('');
  const [search, setSearch] = useState('');
  const [input, setInput] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [selected, setSelected] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSearch = (value: string) => {
    setInput(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { setSearch(value); setPage(1); }, 300);
  };
  const set = (setter: (v: string) => void) => (value: string) => { setter(value); setPage(1); };
  const filters = { state, ...(severity ? { severity } : {}), ...(category ? { category } : {}), ...(scope ? { scope } : {}), ...(search ? { search } : {}) };
  const params = new URLSearchParams({ page: String(page), limit: String(limit), ...filters });
  const query = useQuery<Paged<Finding>>({ queryKey: ['sentinel', 'findings', params.toString()], queryFn: () => apiFetch(`/sentinel/findings?${params}`), placeholderData: keepPreviousData });

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadCsv(`/sentinel/findings/export.csv?${new URLSearchParams(filters)}`, 'sentinel-constats.csv');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'L’export n’a pas abouti.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Constats" description="Ce que les contrôles ont observé, avec la preuve. Un constat ne disparaît que si une collecte complète ne le voit plus : une collecte échouée ou partielle ne résout rien.">
        {hasPermission('sentinel.export') && <button type="button" onClick={() => void exportCsv()} disabled={exporting} className={buttonClass}><Download size={15} aria-hidden />{exporting ? 'Export…' : 'Exporter en CSV'}</button>}
      </PageHeader>
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={input} onChange={onSearch} label="Rechercher un sujet" />
        <FilterSelect label="État" value={state} onChange={set(setState)} options={[{ value: 'OPEN', label: 'Ouverts' }, { value: 'NOT_VERIFIABLE', label: 'Non vérifiables' }, { value: 'RESOLVED', label: 'Résolus' }]} />
        <FilterSelect label="Sévérité" value={severity} onChange={set(setSeverity)} options={[{ value: '', label: 'Toutes les sévérités' }, ...SEVERITIES.map((s) => ({ value: s, label: SEVERITY_META[s].label }))]} />
        <FilterSelect label="Catégorie" value={category} onChange={set(setCategory)} options={CATEGORIES} />
        <FilterSelect label="Périmètre" value={scope} onChange={set(setScope)} options={[{ value: '', label: 'Cloud, local et hybride' }, { value: 'CLOUD', label: 'Cloud' }, { value: 'LOCAL', label: 'Local' }, { value: 'HYBRID', label: 'Hybride' }]} />
      </div>
      {query.isLoading ? <Loading /> : query.isError ? <LoadError error={query.error} onRetry={() => void query.refetch()} /> : query.data && query.data.data.length === 0 ? (
        <div className={`${cardClass} px-6 py-10 text-center`}>
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Aucun constat ne correspond à ces filtres.</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">Cela ne veut pas dire qu’il n’y a aucun risque : les contrôles non vérifiables ou non exécutés sont listés sur la vue d’ensemble.</p>
        </div>
      ) : query.data && (
        <div className={`${cardClass} overflow-hidden`}>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {query.data.data.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => setSelected(f.id)} className="grid w-full gap-1.5 px-4 py-3 text-left hover:bg-slate-50 md:grid-cols-[6.5rem_minmax(0,1fr)_minmax(0,14rem)] md:items-center md:gap-4 dark:hover:bg-slate-800/50">
                  <span><SeverityChip severity={f.severity} /></span>
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{f.ruleName}</span><span className="block truncate text-xs text-slate-500 dark:text-slate-400">{f.subjectLabel} · {SCOPE_LABEL[f.subjectScope]}{f.environment && f.environment !== SCOPE_LABEL[f.subjectScope] ? ` · ${f.environment}` : ''}{f.confidence && f.confidence !== 'CONFIRMED' ? ` · ${CONFIDENCE_META[f.confidence].label}` : ''}{f.exception?.active ? ' · Exception documentée, non comptée' : ''}</span></span>
                  <span className="flex flex-wrap items-center gap-2 text-xs text-slate-500 md:justify-end dark:text-slate-400"><FindingStateChip state={f.state} />{TREND_LABEL[f.trend]}<span title={`Dernière observation : ${dateTime(f.lastObservedAt)}`}>· {new Date(f.lastObservedAt).toLocaleDateString('fr-FR')}</span></span>
                </button>
              </li>
            ))}
          </ul>
          <Pagination page={query.data.page} pageSize={query.data.limit} total={query.data.total} onPageChange={setPage} onPageSizeChange={(size) => { setLimit(size); setPage(1); }} />
        </div>
      )}
      <FindingDrawer findingId={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

export default function SentinelFindingsPage() {
  return <Suspense fallback={<Loading />}><FindingsContent /></Suspense>;
}
