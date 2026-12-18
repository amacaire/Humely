"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, MoreHorizontal, RefreshCw, Rocket, ShieldCheck, Unplug } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { apiFetch } from '../../lib/api';
import { DATASET_LABEL, DATASET_META, dateTime, errorMessage, runProgressLabel, type Connection, type DatasetStatus, type Run } from '../../lib/sentinel';
import { ago, fleetSummary, type AgentRelease } from '../../lib/sentinel-agents';
import { accountsRead, checkResult, connectionView, datasetGaps, type AccessCheck, type Fact, type Issue, type Tone } from '../../lib/sentinel-connections';
import { useToast } from '../../lib/toast-context';
import { useSingleFire } from '../../lib/use-single-fire';
import { Notice } from '../automation-detail/parts';
import { surface } from '../training-report/report-parts';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { DropdownMenu } from '../ui/DropdownMenu';
import { AdAgentsPanel, DeployAgentWizard } from './ad-agents';
import { CollectionStrip, DirectoryCover, filledButton, KIND_NAME, menuTrigger, outlineButton, RunState, runTrigger, StateChip } from './connection-parts';
import { LoadError, Loading, useErr } from './ui';

const TONE_TEXT: Record<Tone, string> = { emerald: 'text-slate-950 dark:text-slate-50', slate: 'text-slate-950 dark:text-slate-50', violet: 'text-slate-950 dark:text-slate-50', amber: 'text-amber-800 dark:text-amber-300', rose: 'text-rose-700 dark:text-rose-300' };
const NOTICE_TONE = { rose: 'danger', amber: 'warning', slate: 'neutral' } as const;
const smallClass = 'text-xs leading-5 text-slate-500 dark:text-slate-400';
const linkClass = 'text-[13px] font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300';

function FactItem({ label, fact, children }: { label: string; fact: Fact; children?: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-1"><p className={`text-[15px] font-semibold leading-6 ${TONE_TEXT[fact.tone]}`}>{fact.value}</p>{fact.detail && <p className={smallClass}>{fact.detail}</p>}{children}</dd>
    </div>
  );
}

const DATASET_DOT: Record<DatasetStatus, string> = { COMPLETE: 'bg-emerald-500', PARTIAL: 'bg-amber-400', DENIED: 'bg-amber-500', LICENSE_REQUIRED: 'bg-slate-400', ERROR: 'bg-rose-500', NOT_COLLECTED: 'bg-slate-300 dark:bg-slate-600' };

/** What the last collection read, the gaps first: a control that depends on one of them does not conclude. */
function DatasetsPanel({ connection }: { connection: Connection }) {
  const rows = Object.entries(connection.coverage ?? {}).sort(([, a], [, b]) => Number(a.status === 'COMPLETE') - Number(b.status === 'COMPLETE'));
  const foreign = connection.posture?.foreignMembers ?? 0;
  return (
    <>
      {rows.length === 0 ? <p className="text-sm text-slate-600 dark:text-slate-400">Rien n’a encore été lu.</p> : (
        <ul className="grid gap-x-12 lg:grid-cols-2">
          {rows.map(([key, d]) => (
            <li key={key} className="flex items-baseline gap-4 border-b border-slate-100 py-2.5 text-sm dark:border-slate-800">
              <span className="min-w-0 flex-1 font-medium text-slate-900 dark:text-slate-100">{DATASET_LABEL[key] ?? key}{d.status !== 'COMPLETE' && d.lastCompleteAt && <span className={`block font-normal ${smallClass}`}>Lu en entier le {dateTime(d.lastCompleteAt)}</span>}</span>
              <span className="flex items-center gap-2 text-[13px] text-slate-600 dark:text-slate-400"><span aria-hidden className={`size-2 shrink-0 rounded-full ${DATASET_DOT[d.status] ?? 'bg-slate-300'}`} />{DATASET_META[d.status]?.label ?? d.status}</span>
              <span className="w-12 text-right font-semibold tabular-nums text-slate-950 dark:text-slate-50">{typeof d.count === 'number' && d.status === 'COMPLETE' ? d.count.toLocaleString('fr-FR') : <span className="font-normal text-slate-400 dark:text-slate-500">—</span>}</span>
            </li>
          ))}
        </ul>
      )}
      {connection.kind === 'AD' && <p className={`mt-4 max-w-3xl ${smallClass}`}>Ce domaine uniquement, pas toute la forêt{foreign > 0 ? ` : ${foreign} membre${foreign > 1 ? 's' : ''} de groupes sensibles viennent d’ailleurs et ne sont pas résolus` : ''}. La MFA ne se vérifie pas dans Active Directory.</p>}
    </>
  );
}

const SHOWN_RUNS = 6;
function HistoryPanel({ runs, error, retry }: { runs: Run[] | undefined; error: unknown; retry: () => void }) {
  const [all, setAll] = useState(false);
  if (error) return <LoadError error={error} onRetry={retry} />;
  if (!runs) return <Loading />;
  if (runs.length === 0) return <p className="text-sm text-slate-600 dark:text-slate-400">Aucune collecte pour l’instant.</p>;
  const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  const time = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return (
    <>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {(all ? runs : runs.slice(0, SHOWN_RUNS)).map((run) => {
          const at = run.finishedAt ?? run.startedAt ?? run.createdAt;
          return (
            <li key={run.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 gap-y-1 py-3 text-sm sm:grid-cols-[9.5rem_7rem_minmax(0,1fr)_7rem]">
              <span className="font-medium text-slate-900 dark:text-slate-100">{day(at)} <span className="font-normal text-slate-500 dark:text-slate-400">{time(at)}</span></span>
              <RunState status={run.status} />
              <span className={`text-slate-600 dark:text-slate-400 ${run.errorCode ? 'max-sm:col-span-2' : ''}`}>{run.errorCode ? <span className="text-rose-700 dark:text-rose-300">{errorMessage(run.errorCode)}</span> : typeof run.counts.users === 'number' ? `${run.counts.users.toLocaleString('fr-FR')} compte${run.counts.users > 1 ? 's' : ''} lu${run.counts.users > 1 ? 's' : ''}` : ''}</span>
              <span className="text-right text-[13px] text-slate-500 max-sm:hidden dark:text-slate-400">{runTrigger(run)}</span>
            </li>
          );
        })}
      </ul>
      {runs.length > SHOWN_RUNS && <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={`mt-2 min-h-9 ${linkClass}`}>{all ? 'Voir moins' : `Voir les ${runs.length - SHOWN_RUNS} précédentes`}</button>}
    </>
  );
}

type Panel = 'machines' | 'data' | 'history';

/**
 * One directory, laid out like a training programme: its name and state, the one action it needs, its facts, the last two weeks of collection, then the machines, the data and
 * the history on demand. A dashed card is a directory whose setup is not finished.
 */
export function ConnectionCard({ connection, requiredPermissions, canManage, release, now, startDeploying = false, expanded = true }: { connection: Connection; requiredPermissions: number; canManage: boolean; release: AgentRelease | undefined; now: number; /** A connection just created opens on its next step. */ startDeploying?: boolean; /** Opens on its first panel (few directories on the page). */ expanded?: boolean }) {
  const client = useQueryClient();
  const onError = useErr();
  const toast = useToast();
  const entra = connection.kind === 'ENTRA';
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [wizard, setWizard] = useState(startDeploying);
  const [chosen, setChosen] = useState<Panel | null | undefined>(undefined);
  const [check, setCheck] = useState<AccessCheck | null>(null);
  const view = connectionView(connection, now, requiredPermissions, check);
  const { live } = view;

  // Awaited by every mutation: its button stays busy until the list shows the new state, so a second click cannot ask twice.
  const refresh = () => client.invalidateQueries({ queryKey: ['sentinel'] });
  const sync = useMutation({ mutationFn: () => apiFetch(`/sentinel/connections/${connection.id}/sync`, { method: 'POST' }), onSuccess: () => { setCheck(null); toast.success('Collecte demandée.'); return refresh(); }, onError });
  const verify = useMutation({ mutationFn: () => apiFetch<AccessCheck>(`/sentinel/connections/${connection.id}/check`, { method: 'POST' }), onMutate: () => setCheck(null), onSuccess: (body) => { setCheck(body); return refresh(); }, onError });
  const revoke = useMutation({ mutationFn: () => apiFetch(`/sentinel/connections/${connection.id}`, { method: 'DELETE' }), onSuccess: async () => { await refresh(); setConfirmRevoke(false); }, onError });
  const autoSync = useMutation({ mutationFn: (enabled: boolean) => apiFetch(`/sentinel/connections/${connection.id}/auto-sync`, { method: 'PATCH', body: JSON.stringify({ enabled }) }), onSuccess: (_, enabled) => { toast.success(enabled ? 'Collecte quotidienne activée.' : 'Collecte quotidienne désactivée.'); return refresh(); }, onError });

  const startSync = useSingleFire(() => sync.mutate(), sync.isPending);
  const startVerify = useSingleFire(() => verify.mutate(), verify.isPending);
  const startAutoSync = useSingleFire(() => autoSync.mutate(!connection.autoSyncEnabled), autoSync.isPending);
  const confirmedRevoke = useSingleFire(() => revoke.mutate(), revoke.isPending);

  // The connection is marked finished a moment before its run: polling follows the run.
  const runs = useQuery<Run[]>({
    queryKey: ['sentinel', 'runs', connection.id, connection.lastRunAt],
    queryFn: () => apiFetch(`/sentinel/connections/${connection.id}/runs`),
    placeholderData: keepPreviousData,
    refetchInterval: (q) => (live || q.state.data?.some((r) => r.status === 'QUEUED' || r.status === 'RUNNING') ? 3000 : false),
  });
  const progress = live ? runs.data?.map(runProgressLabel).find(Boolean) : null;

  const { total, gaps } = datasetGaps(connection);
  const read = total - gaps.length;
  const accounts = accountsRead(connection);
  const result = check && checkResult(check);
  // Once collected, a domain is named after itself (API): not said twice.
  const identifier = entra ? connection.tenantId : connection.domainName !== connection.label ? connection.domainName : null;
  const titleId = `connection-${connection.id}`;
  const unfinished = view.issues.some((i) => i.key === 'setup' || i.key === 'awaiting');
  const machines = fleetSummary(connection.agents, now).live;

  const panels: Array<{ id: Panel; label: string; count?: string }> = [
    ...(!entra && (connection.agents.length > 0 || (connection.enrollmentKeys ?? []).length > 0) ? [{ id: 'machines' as const, label: 'Machines', count: String(machines) }] : []),
    ...(total > 0 ? [{ id: 'data' as const, label: 'Données lues', count: `${read}/${total}` }] : []),
    ...((runs.data?.length ?? 0) > 0 || runs.isError ? [{ id: 'history' as const, label: 'Historique' }] : []),
  ];
  const panel = chosen === undefined ? (expanded ? (panels[0]?.id ?? null) : null) : panels.some((p) => p.id === chosen) ? chosen : null;

  // One action in view: the one that answers the first issue (filled), or the usual one when all is well (outlined). The rest is in the menu.
  const needed = view.issues.find((i) => i.action)?.action;
  const action: Issue['action'] = needed ?? (entra ? 'sync' : 'deploy');
  const actionClass = needed ? filledButton : outlineButton;
  const actionButton = live && action === 'sync' ? null
    : action === 'sync' ? <button type="button" disabled={sync.isPending} onClick={startSync} className={actionClass}><RefreshCw size={15} aria-hidden className={sync.isPending ? 'animate-spin motion-reduce:animate-none' : ''} />Lancer une collecte</button>
    : action === 'check' ? <button type="button" disabled={verify.isPending} onClick={startVerify} className={actionClass}><ShieldCheck size={15} aria-hidden />{verify.isPending ? 'Vérification…' : 'Vérifier l’autorisation'}</button>
    : <button type="button" onClick={() => setWizard(true)} className={actionClass}><Rocket size={15} aria-hidden />Déployer un agent</button>;
  const menu = [
    ...(entra && action !== 'sync' ? [{ label: 'Lancer une collecte', icon: <RefreshCw size={15} />, onClick: startSync, disabled: live || sync.isPending, hint: live ? 'Une collecte est déjà en cours.' : 'Relit l’annuaire tout de suite.' }] : []),
    ...(entra && action !== 'check' ? [{ label: 'Vérifier l’autorisation', icon: <ShieldCheck size={15} />, onClick: startVerify, disabled: verify.isPending, hint: 'Demande à Microsoft ce qui est accordé, sans lancer de collecte.' }] : []),
    ...(entra ? [{ label: connection.autoSyncEnabled ? 'Désactiver la collecte quotidienne' : 'Activer la collecte quotidienne', icon: <CalendarClock size={15} />, onClick: startAutoSync, disabled: autoSync.isPending, hint: connection.autoSyncEnabled ? 'Les données ne seront relues qu’à la demande.' : 'L’annuaire sera relu chaque nuit.' }] : []),
    ...(!entra && action !== 'deploy' ? [{ label: 'Déployer un agent', icon: <Rocket size={15} />, onClick: () => setWizard(true) }] : []),
    ...(entra ? (['separator'] as const) : []),
    { label: 'Déconnecter…', icon: <Unplug size={15} />, onClick: () => setConfirmRevoke(true), danger: true, hint: 'Arrête la lecture ; les données déjà lues sont conservées.' },
  ];

  return (
    <section id={`annuaire-${connection.id}`} aria-labelledby={titleId} className={`scroll-mt-6 overflow-hidden ${surface} ${unfinished ? 'border-dashed !border-slate-300 dark:!border-slate-700' : ''}`}>
      <div className="flex flex-col lg:flex-row">
        <DirectoryCover kind={connection.kind} className="h-24 shrink-0 lg:h-auto lg:w-36" />
        <div className="min-w-0 flex-1 p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-[13px] text-slate-500 dark:text-slate-400">{KIND_NAME[connection.kind]}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <h3 id={titleId} className="min-w-0 text-xl font-semibold leading-7 tracking-tight text-slate-950 [overflow-wrap:anywhere] dark:text-slate-50">{connection.label}</h3>
                <StateChip tone={view.tone} label={view.label} live={live} announce />
              </div>
              {identifier && <p className="mt-1 select-all font-mono text-xs text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">{identifier}</p>}
            </div>
            {canManage && <div className="flex shrink-0 items-center gap-1.5">{actionButton}<DropdownMenu ariaLabel={`Autres actions pour ${connection.label}`} trigger={<MoreHorizontal size={18} aria-hidden />} triggerClassName={menuTrigger} items={menu} /></div>}
          </div>

          {(view.issues.length > 0 || result) && (
            <div className="mt-5 space-y-2.5">
              {view.issues.map((issue) => (
                <Notice key={issue.key} tone={NOTICE_TONE[issue.tone]} title={issue.title} role={issue.tone === 'rose' ? 'alert' : undefined}>
                  <p className="[overflow-wrap:anywhere]">{issue.detail}</p>
                  {issue.next && <p className="mt-1.5">{issue.next}</p>}
                  {!canManage && issue.action && <p className="mt-1.5 font-medium">Une personne ayant le droit de gérer les environnements Sentinel peut s’en charger.</p>}
                </Notice>
              ))}
              {result && <p role="status" className={`border-l-2 py-0.5 pl-3 text-sm leading-6 [overflow-wrap:anywhere] ${result.tone === 'emerald' ? 'border-emerald-500 text-slate-700 dark:text-slate-300' : result.tone === 'amber' ? 'border-amber-500 text-amber-900 dark:text-amber-200' : 'border-rose-500 text-rose-800 dark:text-rose-200'}`}>{result.text}</p>}
            </div>
          )}

          {/* Before any machine is installed there is no fact to state: the next step says it all. */}
          {!unfinished && (
            <>
              <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1fr)]">
                <FactItem label="Dernière collecte réussie" fact={connection.lastSuccessAt ? { tone: connection.stale ? 'amber' : 'slate', value: ago(connection.lastSuccessAt, now).replace(/^./, (c) => c.toUpperCase()), detail: dateTime(connection.lastSuccessAt) } : { tone: 'slate', value: 'Aucune' }}>
                  {progress && <p className="text-xs leading-5 text-violet-700 dark:text-violet-300">En cours : {progress.charAt(0).toLowerCase() + progress.slice(1)}</p>}
                </FactItem>
                <FactItem label="Comptes lus" fact={accounts !== null ? { tone: 'slate', value: accounts.toLocaleString('fr-FR'), detail: gaps.length > 0 ? `lecture partielle : ${read}/${total}` : 'lecture complète' } : { tone: 'slate', value: total > 0 ? 'Lecture incomplète' : 'Aucun' }} />
                <FactItem label={entra ? 'Autorisation Microsoft' : 'Agents'} fact={view.access} />
                {entra
                  ? <FactItem label="Collecte quotidienne" fact={connection.autoSyncEnabled ? { tone: 'slate', value: 'Activée', detail: 'chaque nuit' } : { tone: 'slate', value: 'Désactivée', detail: 'seulement à la demande' }} />
                  : <FactItem label="Prochaines collectes" fact={{ tone: 'slate', value: 'Lancées par l’agent', detail: 'une par jour par défaut' }} />}
              </dl>
              {!runs.isError && <div className="mt-6 empty:hidden"><CollectionStrip runs={runs.data} createdAt={connection.createdAt} now={now} /></div>}
            </>
          )}
        </div>
      </div>

      {panels.length > 0 && (
        <div className="border-t border-slate-200 dark:border-slate-800">
          <div role="group" aria-label={`Détails de ${connection.label}`} className="flex flex-wrap gap-1 px-4 py-3 sm:px-5">
            {panels.map((p) => {
              const open = panel === p.id;
              return <button key={p.id} type="button" aria-expanded={open} aria-controls={`${titleId}-panel`} onClick={() => setChosen(open ? null : p.id)} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none ${open ? 'bg-slate-950 text-white dark:bg-slate-100 dark:text-slate-950' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{p.label}{p.count && <span className={`text-xs tabular-nums ${open ? 'opacity-70' : 'text-slate-400 dark:text-slate-500'}`}>{p.count}</span>}</button>;
            })}
          </div>
          <div id={`${titleId}-panel`} hidden={!panel} className="px-5 pb-6 pt-1 sm:px-6">
            {panel === 'machines' && <AdAgentsPanel connection={connection} release={release} canManage={canManage} now={now} />}
            {panel === 'data' && <DatasetsPanel connection={connection} />}
            {panel === 'history' && <HistoryPanel runs={runs.data} error={runs.isError ? runs.error : null} retry={() => void runs.refetch()} />}
          </div>
        </div>
      )}

      {!entra && canManage && <DeployAgentWizard connection={connection} release={release} open={wizard} onClose={() => setWizard(false)} />}
      <ConfirmDialog
        open={confirmRevoke} onClose={() => setConfirmRevoke(false)} onConfirm={confirmedRevoke} pending={revoke.isPending}
        title={`Déconnecter ${connection.label} ?`}
        description="Toute collecte s’arrête immédiatement, y compris celle en cours."
        consequences={[
          ...(entra ? ['Le consentement reste chez Microsoft : pour le retirer, supprimez l’application dans Entra (Applications d’entreprise > Humely Sentinel).'] : ['Ses agents et ses jetons de déploiement sont révoqués. Désinstallez aussi l’agent des machines.']),
          'Les données déjà collectées sont conservées et les constats ouverts deviennent « non vérifiables », jusqu’à la suppression des données.',
          entra ? 'Reconnecter cet annuaire plus tard créera une nouvelle connexion et redemandera l’accord d’un administrateur.' : 'Reconnecter ce domaine plus tard créera une nouvelle connexion, avec de nouveaux agents.',
        ]}
        confirmLabel="Déconnecter"
      />
    </section>
  );
}
