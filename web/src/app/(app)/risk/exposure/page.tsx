"use client";

import { AlertTriangle, KeyRound, RefreshCw, Search, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import { EXPOSURE_META, EXPOSURE_ORDER, relativeDays, type ExposureLevel, type ExposureList, type ExposureOverview } from '../../../../lib/risk';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { ExposureConsent } from '../../../../components/risk/ExposureConsent';
import { useExposureSettings } from '../../../../components/risk/use-exposure-settings';
import { Pagination } from '../../../../components/ui/Pagination';

function LevelChip({ level }: { level: ExposureLevel }) {
  const meta = EXPOSURE_META[level];
  const Icon = meta.icon;
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${meta.chip}`}><Icon size={12} aria-hidden />{meta.label}</span>;
}

export default function ExposurePage() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canManageSettings = hasPermission('organization.settings.manage');
  const canScan = hasPermission('risk.manage');
  const canList = hasPermission('risk.individual.view');
  const [level, setLevel] = useState('');
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [confirmDisable, setConfirmDisable] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const overview = useQuery<ExposureOverview>({
    queryKey: ['exposure', 'overview'],
    queryFn: () => apiFetch('/exposure/overview'),
    // While the first scan runs (a rate-limited provider makes it slow), the page follows its progress.
    refetchInterval: (query) => (query.state.data?.enabled && (query.state.data.progress?.pending ?? 0) > 0 ? 5000 : false),
  });
  const o = overview.data;
  const params = new URLSearchParams({ page: String(page), limit: '25', ...(level ? { level } : {}), ...(search ? { search } : {}) });
  const list = useQuery<ExposureList>({
    // The overview's counters are part of the key: when the scan advances, the list refetches (it would otherwise keep showing the first results).
    queryKey: ['exposure', 'employees', params.toString(), o?.progress?.checked ?? 0],
    queryFn: () => apiFetch(`/exposure/employees?${params}`),
    enabled: Boolean(o?.enabled) && canList,
    placeholderData: (previous) => previous,
    refetchInterval: (query) => (o && (o.progress?.pending ?? 0) > 0 && query.state.data ? 5000 : false),
  });

  const settings = useExposureSettings();
  const scan = useMutation({
    mutationFn: () => apiFetch('/exposure/scan', { method: 'POST' }),
    onSuccess: () => { toast.success('Analyse relancée pour les personnes à actualiser.'); void queryClient.invalidateQueries({ queryKey: ['exposure'] }); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });

  const onSearch = (value: string) => {
    setSearchInput(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { setSearch(value); setPage(1); }, 300);
  };

  const header = (
    <div className="min-w-0">
      <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Fuites de données</h2>
      <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">Les collaborateurs dont l’adresse professionnelle apparaît dans une fuite publique, et quoi leur demander. Ce n’est pas une faute de leur part : ces fuites viennent de services tiers piratés.</p>
    </div>
  );

  if (overview.isLoading) return <div className="space-y-5">{header}<div role="status" aria-label="Chargement" className="h-48 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /></div>;
  if (overview.isError || !o) return <div className="space-y-5">{header}<p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">Impossible de charger cette page. <button type="button" onClick={() => void overview.refetch()} className="font-semibold underline">Réessayer</button></p></div>;

  if (!o.enabled) return <div className="space-y-5">{header}<ExposureConsent canManage={canManageSettings} onEnable={() => settings.mutate(true)} pending={settings.isPending} /></div>;

  const p = o.progress;
  const done = p ? p.checked + p.unavailable : 0;
  // The bar counts results actually obtained: a lookup that failed is not progress.
  const percent = p && p.eligible > 0 ? Math.round((p.checked / p.eligible) * 100) : 100;
  const levels = o.levels;
  const maxLevel = levels ? Math.max(1, ...EXPOSURE_ORDER.map((l) => levels[l])) : 1;

  const total = list.data?.total ?? null;
  const card = 'rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        {header}
        <div className="flex flex-wrap gap-2">
          {canScan && <button type="button" onClick={() => scan.mutate()} disabled={scan.isPending || (p?.pending ?? 0) > 0} title={(p?.pending ?? 0) > 0 ? 'Une analyse est déjà en cours' : 'Vérifie les personnes à actualiser : jamais vérifiées, adresse modifiée, résultat de plus de 30 jours ou vérification à retenter'} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"><RefreshCw size={14} aria-hidden className={scan.isPending ? 'animate-spin motion-reduce:animate-none' : ''} />Relancer l’analyse</button>}
          {canManageSettings && <button type="button" onClick={() => setConfirmDisable(true)} disabled={settings.isPending} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-rose-200 bg-white px-3.5 text-sm font-semibold text-rose-700 outline-none hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-300 disabled:opacity-50 dark:border-rose-500/30 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-500/10"><Trash2 size={14} aria-hidden />Désactiver</button>}
        </div>
      </div>

      {p && (
        <section aria-label="Avancement de l’analyse" className={`${card} p-5`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <p className="font-semibold text-slate-800 dark:text-slate-200">{p.pending > 0 ? `Analyse en cours : ${done} sur ${p.eligible} collaborateurs` : `${p.checked} collaborateur${p.checked > 1 ? 's' : ''} analysé${p.checked > 1 ? 's' : ''} sur ${p.eligible}`}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{o.lastCheckedAt ? `Dernière vérification ${relativeDays(o.lastCheckedAt).toLowerCase()} · renouvelée tous les 30 jours` : 'Aucune vérification terminée'}</p>
          </div>
          <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Avancement de l’analyse" className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-violet-500 transition-[width] motion-reduce:transition-none" style={{ width: `${percent}%` }} /></div>
          {p.pending > 0 && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Le prestataire limite le nombre de vérifications par minute : l’analyse se poursuit en arrière-plan et cette page se met à jour toute seule.</p>}
          {p.unavailable > 0 && <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-800 dark:text-amber-300"><AlertTriangle size={13} aria-hidden className="mt-0.5 shrink-0" /><span>{p.unavailable} vérification{p.unavailable > 1 ? 's' : ''} n’{p.unavailable > 1 ? 'ont' : 'a'} pas pu aboutir (service du prestataire indisponible) : ces personnes ne sont <strong>pas</strong> comptées comme « sans fuite » ; une nouvelle tentative aura lieu automatiquement.</span></p>}
        </section>
      )}

      {o.affectedHidden ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">Quelques collaborateurs (moins de {o.minGroupSize ?? 5}) sont concernés. Pour protéger les personnes, le détail n’est visible qu’avec la permission d’accès aux scores individuels.</p>
      ) : levels && (
        <section aria-label="Résultats" className={`${card} grid gap-5 p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)]`}>
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400"><ShieldAlert size={14} aria-hidden className="text-rose-500" />Dans au moins une fuite</p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-slate-950 dark:text-slate-100">{o.affected ?? 0}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">collaborateur{(o.affected ?? 0) > 1 ? 's' : ''}{p ? ` sur ${p.checked} analysé${p.checked > 1 ? 's' : ''}` : ''}</p>
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400"><KeyRound size={14} aria-hidden className="text-orange-500" />Mot de passe en clair exposé</p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-slate-950 dark:text-slate-100">{o.plainTextPasswords ?? 0}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">à traiter en priorité</p>
          </div>
          <div>
            <h3 className="text-xs font-medium text-slate-500 dark:text-slate-400">Répartition par niveau d’exposition</h3>
            <ul className="mt-2 space-y-1.5">{EXPOSURE_ORDER.map((l) => <li key={l} className="flex items-center gap-2 text-xs"><span className="w-24 shrink-0 text-slate-600 dark:text-slate-400">{EXPOSURE_META[l].label}</span><span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className={`block h-full rounded-full ${EXPOSURE_META[l].bar}`} style={{ width: `${(levels[l] / maxLevel) * 100}%` }} /></span><span className="w-7 text-right font-semibold tabular-nums text-slate-700 dark:text-slate-300">{levels[l]}</span></li>)}</ul>
          </div>
        </section>
      )}

      {canList ? (
        <section aria-labelledby="exposure-list" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 id="exposure-list" className="text-base font-semibold text-slate-900 dark:text-slate-100">Collaborateurs concernés{total !== null ? <span className="ml-1.5 font-normal text-slate-500 dark:text-slate-400">({total})</span> : null}</h3>
            <div className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex sm:w-auto">
              <label className="relative min-w-0"><span className="sr-only">Rechercher un nom</span><Search size={14} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" /><input type="search" value={searchInput} onChange={(e) => onSearch(e.target.value)} placeholder="Rechercher un nom…" className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 sm:w-56 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500" /></label>
              <label><span className="sr-only">Niveau d’exposition</span><select value={level} onChange={(e) => { setLevel(e.target.value); setPage(1); }} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"><option value="">Tous les niveaux</option>{EXPOSURE_ORDER.filter((l) => l !== 'NONE').map((l) => <option key={l} value={l}>{EXPOSURE_META[l].label}</option>)}</select></label>
            </div>
          </div>
          {list.data?.limitedToGroups && <p role="note" className="rounded-lg bg-violet-50 px-3 py-2 text-[13px] leading-5 text-violet-900 dark:bg-violet-500/10 dark:text-violet-200">Votre accès est limité à certains groupes : cette liste ne montre que leurs membres. Les chiffres ci-dessus portent sur toute l’organisation.</p>}
          {list.isLoading && !list.data ? <div role="status" aria-label="Chargement" className="h-32 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /> : list.isError ? (
            <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">La liste n’a pas pu se charger. <button type="button" onClick={() => void list.refetch()} className="font-semibold underline">Réessayer</button></p>
          ) : list.data && list.data.items.length === 0 ? (
            (level || search)
              ? <div className={`${card} px-6 py-10 text-center`}><p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Personne ne correspond à ces filtres.</p><button type="button" onClick={() => { setLevel(''); setSearch(''); setSearchInput(''); setPage(1); }} className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Réinitialiser les filtres</button></div>
              : <EmptyState icon={ShieldCheck} title={(p?.pending ?? 0) > 0 ? 'Analyse en cours' : 'Aucun collaborateur concerné'} description={(p?.pending ?? 0) > 0 ? 'Les premiers résultats apparaissent au fil de l’analyse.' : 'Aucune adresse analysée n’apparaît dans une fuite de données publique connue.'} />
          ) : (
            <div className={`${card} overflow-hidden`}>
              <table className="hidden w-full table-fixed text-left text-sm md:table">
                <caption className="sr-only">Collaborateurs dont l’adresse apparaît dans une fuite de données</caption>
                <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  <tr><th scope="col" className="w-[22%] px-4 py-3">Collaborateur</th><th scope="col" className="w-[13%] px-4 py-3">Niveau</th><th scope="col" className="w-[9%] px-4 py-3 text-right">Fuites</th><th scope="col" className="w-[16%] px-4 py-3">Mot de passe en clair</th><th scope="col" className="px-4 py-3">Services concernés</th><th scope="col" className="w-[12%] px-4 py-3">Vérifié</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {list.data?.items.map((e) => (
                    <tr key={e.employeeId} className="align-top hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="max-w-0 truncate px-4 py-3 font-semibold text-slate-900 dark:text-slate-100" title={e.name}>{e.name}</td>
                      <td className="px-4 py-3"><LevelChip level={e.level} /></td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">{e.breaches}</td>
                      <td className="px-4 py-3">{e.plainTextPasswords > 0 ? <span className="inline-flex items-center gap-1 font-semibold text-orange-700 dark:text-orange-300"><KeyRound size={12} aria-hidden />Oui ({e.plainTextPasswords})</span> : <span className="text-slate-500 dark:text-slate-400">Non</span>}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400"><ServiceList services={e.services} /></td>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{relativeDays(e.checkedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
                {list.data?.items.map((e) => (
                  <li key={e.employeeId} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-2"><span className="min-w-0 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{e.name}</span><LevelChip level={e.level} /></div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{e.breaches} fuite{e.breaches > 1 ? 's' : ''}{e.plainTextPasswords > 0 ? <span className="font-semibold text-orange-700 dark:text-orange-300"> · mot de passe en clair exposé</span> : ''} · vérifié {relativeDays(e.checkedAt).toLowerCase()}</p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400"><ServiceList services={e.services} /></p>
                  </li>
                ))}
              </ul>
              {list.data && <Pagination page={list.data.page} pageSize={list.data.limit} total={list.data.total} onPageChange={setPage} />}
            </div>
          )}
        </section>
      ) : <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">La liste nominative nécessite la permission d’accès aux scores individuels.</p>}

      <section aria-labelledby="exposure-advice" className={`${card} p-5`}>
        <h3 id="exposure-advice" className="text-sm font-semibold text-slate-900 dark:text-slate-100">Que demander aux personnes concernées ?</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-600 dark:text-slate-400">
          <li>Renouveler le mot de passe des services listés — en priorité s’il a été réutilisé, au travail ou ailleurs.</li>
          <li>Utiliser un mot de passe différent par service, avec un gestionnaire de mots de passe.</li>
          <li>Activer l’authentification à deux facteurs partout où c’est possible.</li>
          <li>Se méfier des e-mails qui reprennent le nom d’un service touché par la fuite.</li>
        </ul>
      </section>
      <p className="flex items-start gap-2 text-[11px] leading-4 text-slate-500 dark:text-slate-400"><ShieldCheck size={13} aria-hidden className="mt-0.5 shrink-0" />Détection activée par {o.acknowledgedBy ?? 'un administrateur'}{o.acknowledgedAt ? ` le ${new Date(o.acknowledgedAt).toLocaleDateString('fr-FR')}` : ''}. Source : {o.provider === 'HACKMYIP' ? 'HackMyIP (base XposedOrNot)' : o.provider}. Ces résultats n’entrent pas dans le score de risque humain.</p>

      <ConfirmDialog
        open={confirmDisable}
        onClose={() => setConfirmDisable(false)}
        onConfirm={() => settings.mutate(false, { onSettled: () => setConfirmDisable(false) })}
        pending={settings.isPending}
        title="Désactiver la détection des fuites ?"
        consequences={['Tous les résultats enregistrés sont supprimés, pour toute l’organisation.', 'Plus aucune adresse n’est transmise au prestataire.', 'La réactiver demandera une nouvelle confirmation et une nouvelle analyse complète.']}
        confirmLabel="Désactiver et supprimer les résultats"
      />
    </div>
  );
}

/** The services a person was found in. At most 20 names are kept (see the consent text) — said when the list is cut. */
function ServiceList({ services }: { services: string[] }) {
  if (services.length === 0) return <span className="text-slate-500 dark:text-slate-400">—</span>;
  return <span className="line-clamp-2" title={services.join(', ')}>{services.join(', ')}{services.length >= 20 ? ' (20 premiers)' : ''}</span>;
}
