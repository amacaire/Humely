"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Server, Trash2, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { MicrosoftLogo } from '../../../../components/integrations/provider-logos';
import { AgentReleaseCard } from '../../../../components/sentinel/ad-agents';
import { ConnectAdDialog, ConnectMicrosoftDialog } from '../../../../components/sentinel/connect-dialogs';
import { darkButton, DirectoryCover, filledButton, KIND_NAME, outlineButton } from '../../../../components/sentinel/connection-parts';
import { ConnectionCard } from '../../../../components/sentinel/ConnectionCard';
import { ConnectionsOverview } from '../../../../components/sentinel/ConnectionsOverview';
import { inputClass, LoadError, Loading, useErr } from '../../../../components/sentinel/ui';
import { SectionHead, surface } from '../../../../components/training-report/report-parts';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { DropdownMenu } from '../../../../components/ui/DropdownMenu';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { dateTime, errorMessage, type Connection, type ConnectionList } from '../../../../lib/sentinel';
import { awaitingEnrollment, type AgentRelease } from '../../../../lib/sentinel-agents';
import { isLive, microsoftReturn, SETTINGS_BOUNDS, settingsErrors, type SentinelSettings } from '../../../../lib/sentinel-connections';
import { useToast } from '../../../../lib/toast-context';
import { useSingleFire } from '../../../../lib/use-single-fire';

type Dialog = 'entra' | 'ad' | null;

/** A directory one can connect, as a tile of the course library: its cover, what it is, what it takes, and the way in. */
function DirectoryTile({ kind, title, text, needs, children }: { kind: Connection['kind']; title: string; text: string; needs: string[]; children: ReactNode }) {
  return (
    <article className={`flex flex-col overflow-hidden ${surface}`}>
      <DirectoryCover kind={kind} className="h-40" />
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <p className="text-[13px] text-slate-500 dark:text-slate-400">{kind === 'ENTRA' ? 'Annuaire cloud' : 'Domaine local'}</p>
        <h3 className="mt-0.5 text-xl font-semibold tracking-tight text-slate-950 dark:text-slate-50">{title}</h3>
        <p className="mt-2 text-[15px] leading-6 text-slate-600 dark:text-slate-400">{text}</p>
        <p className="mt-5 text-[13px] font-semibold text-slate-950 dark:text-slate-100">Ce qu’il vous faut</p>
        <ul className="mt-1.5 divide-y divide-slate-100 text-sm leading-6 text-slate-700 dark:divide-slate-800 dark:text-slate-300">{needs.map((n) => <li key={n} className="py-2">{n}</li>)}</ul>
        <div className="mt-auto pt-6">{children}</div>
      </div>
    </article>
  );
}

function FirstConnection({ list, canManage, onChoose }: { list: ConnectionList; canManage: boolean; onChoose: (dialog: Dialog) => void }) {
  return (
    <section aria-label="Aucun environnement connecté" className="space-y-5">
      {!canManage && <p className={`${surface} px-5 py-4 text-sm leading-6 text-slate-700 dark:text-slate-300`}>Aucun annuaire n’est connecté. Une personne ayant le droit de gérer les environnements Sentinel doit le faire.</p>}
      <div className="grid gap-5 lg:grid-cols-2">
        <DirectoryTile kind="ENTRA" title="Microsoft 365" text="Comptes, méthodes MFA enregistrées, rôles d’administration et accès conditionnel. Rien à installer." needs={['Un administrateur général ou de rôle privilégié', 'L’identifiant de votre annuaire Microsoft Entra']}>
          {!list.microsoftConfigured ? <p className="text-sm text-slate-500 dark:text-slate-400">Cette connexion n’est pas encore activée sur ce serveur.</p> : canManage && <button type="button" onClick={() => onChoose('entra')} className={filledButton}>Connecter Microsoft 365</button>}
        </DirectoryTile>
        <DirectoryTile kind="AD" title="Active Directory" text="Comptes et groupes sensibles d’un domaine, lus par un agent installé chez vous. La MFA ne s’y vérifie pas." needs={['Un ou deux serveurs Windows membres du domaine', 'Un accès HTTPS sortant, sans port entrant à ouvrir']}>
          {canManage && <button type="button" onClick={() => onChoose('ad')} className={filledButton}>Connecter un Active Directory</button>}
        </DirectoryTile>
      </div>
    </section>
  );
}

function RevokedList() {
  const client = useQueryClient();
  const onError = useErr();
  const [purging, setPurging] = useState<{ id: string; label: string } | null>(null);
  const query = useQuery<Array<{ id: string; kind: string; label: string; revokedAt: string }>>({ queryKey: ['sentinel', 'revoked'], queryFn: () => apiFetch('/sentinel/connections/revoked') });
  const purge = useMutation({ mutationFn: (id: string) => apiFetch(`/sentinel/connections/${id}/data`, { method: 'DELETE' }), onSuccess: async () => { await client.invalidateQueries({ queryKey: ['sentinel'] }); setPurging(null); }, onError });
  const confirmedPurge = useSingleFire(() => { if (purging) purge.mutate(purging.id); }, purge.isPending);
  if (!query.data || query.data.length === 0) return null;
  return (
    <section aria-labelledby="sentinel-revoked" className="space-y-4">
      <SectionHead id="sentinel-revoked" title="Annuaires déconnectés" hint="Plus rien n’y est lu. Leurs données restent tant que vous ne les supprimez pas." />
      <ul className={`${surface} divide-y divide-slate-100 dark:divide-slate-800`}>
        {query.data.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4 sm:px-6">
            <span className="min-w-0"><span className="block text-[15px] font-semibold text-slate-800 [overflow-wrap:anywhere] dark:text-slate-200">{c.label}</span><span className="block text-[13px] leading-5 text-slate-500 dark:text-slate-400">{c.kind === 'ENTRA' ? KIND_NAME.ENTRA : KIND_NAME.AD} · déconnecté le {dateTime(c.revokedAt)}</span></span>
            <button type="button" onClick={() => setPurging({ id: c.id, label: c.label })} className={`${outlineButton} !text-rose-700 dark:!text-rose-300`}><Trash2 size={15} aria-hidden />Supprimer ses données</button>
          </li>
        ))}
      </ul>
      <ConfirmDialog open={Boolean(purging)} onClose={() => setPurging(null)} onConfirm={confirmedPurge} pending={purge.isPending} title={`Supprimer les données de ${purging?.label ?? ''} ?`} description="Cette action est définitive." consequences={['Les comptes, privilèges, corrélations et constats collectés sont effacés.', 'L’historique des indicateurs déjà calculés reste, sans aucun nom.']} requireText={purging?.label} confirmLabel="Supprimer définitivement" />
    </section>
  );
}

const SETTINGS: Array<{ key: keyof SentinelSettings; label: string; unit: string; help: string }> = [
  { key: 'inactivityDays', label: 'Un compte est inactif après', unit: 'jours', help: 'Élargi de 14 jours pour l’AD, dont la date de connexion est répliquée avec retard.' },
  { key: 'staleAfterHours', label: 'Les données sont obsolètes après', unit: 'heures', help: 'Au-delà, les contrôles ne concluent plus sur l’annuaire.' },
  { key: 'retentionDays', label: 'L’historique est conservé', unit: 'jours', help: 'Constats résolus, comptes disparus et collectes. Réduire ce délai efface les plus anciens la nuit suivante.' },
];

function SettingsCard() {
  const client = useQueryClient();
  const toast = useToast();
  const onError = useErr();
  const query = useQuery<SentinelSettings>({ queryKey: ['sentinel', 'settings'], queryFn: () => apiFetch('/sentinel/settings') });
  // Typed text, not numbers: a field being emptied must stay empty, not turn into 0.
  const [draft, setDraft] = useState<Partial<Record<keyof SentinelSettings, string>>>({});
  const saved = query.data;
  const text = (key: keyof SentinelSettings) => draft[key] ?? String(saved?.[key] ?? '');
  const parse = (key: keyof SentinelSettings) => (text(key).trim() === '' ? Number.NaN : Number(text(key)));
  const values: SentinelSettings = { inactivityDays: parse('inactivityDays'), staleAfterHours: parse('staleAfterHours'), retentionDays: parse('retentionDays') };
  const errors = settingsErrors(values);
  const save = useMutation({ mutationFn: () => apiFetch('/sentinel/settings', { method: 'PUT', body: JSON.stringify(values) }), onSuccess: async () => { await client.invalidateQueries({ queryKey: ['sentinel'] }); setDraft({}); toast.success('Réglages enregistrés et analyse relancée.'); }, onError });
  if (!saved) return null;
  const changed = SETTINGS.some(({ key }) => values[key] !== saved[key]);
  return (
    <section aria-labelledby="sentinel-settings" className={`${surface} min-w-0`}>
      <form onSubmit={(e) => { e.preventDefault(); if (changed && !save.isPending && Object.keys(errors).length === 0) save.mutate(); }} noValidate>
        <div className="px-5 pt-5 sm:px-6 sm:pt-6">
          <h3 id="sentinel-settings" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">Seuils d’analyse et conservation</h3>
          <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">Communs à tous les annuaires. Enregistrer relance l’analyse des données déjà lues.</p>
        </div>
        <ul className="mt-3 divide-y divide-slate-100 px-5 pb-2 sm:px-6 dark:divide-slate-800">
          {SETTINGS.map(({ key, label, unit, help }) => (
            <li key={key} className="grid items-center gap-x-8 gap-y-2 py-4 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="min-w-0"><label htmlFor={`setting-${key}`} className="text-[15px] font-medium text-slate-950 dark:text-slate-100">{label}</label><p id={`setting-${key}-help`} className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{help}</p>{errors[key] && <p id={`setting-${key}-error`} role="alert" className="mt-1 text-[13px] font-medium text-rose-700 dark:text-rose-300">{errors[key]}</p>}</div>
              <div className="flex items-center gap-2.5"><input id={`setting-${key}`} type="number" inputMode="numeric" min={SETTINGS_BOUNDS[key].min} max={SETTINGS_BOUNDS[key].max} value={text(key)} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} aria-invalid={Boolean(errors[key])} aria-describedby={`setting-${key}-help${errors[key] ? ` setting-${key}-error` : ''}`} className={`${inputClass} !w-24 text-right tabular-nums ${errors[key] ? '!border-rose-400' : ''}`} /><span className="w-12 text-sm text-slate-600 dark:text-slate-400">{unit}</span></div>
            </li>
          ))}
        </ul>
        {changed && <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-4 sm:px-6 dark:border-slate-800"><button type="button" disabled={save.isPending} onClick={() => setDraft({})} className={outlineButton}>Annuler</button><button type="submit" disabled={save.isPending || Object.keys(errors).length > 0} className={filledButton}>{save.isPending ? 'Enregistrement…' : 'Enregistrer'}</button></div>}
      </form>
    </section>
  );
}

export default function SentinelConnectionsPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('sentinel.connections.manage');
  const isAdmin = hasPermission('sentinel.admin');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [returned, setReturned] = useState(() => (typeof window === 'undefined' ? null : microsoftReturn(window.location.search)));
  // The outcome belongs to this visit: a reload or a shared link must not announce it again.
  useEffect(() => {
    if (window.location.search) window.history.replaceState(window.history.state, '', window.location.pathname);
  }, []);
  // Agent statuses are ages ("seen 3 h ago"): the clock moves once a minute so they do too, without refetching.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const query = useQuery<ConnectionList>({
    queryKey: ['sentinel', 'connections'],
    queryFn: () => apiFetch('/sentinel/connections'),
    // A running collection: every 3 s. A deployment key made in the last 30 minutes with machines left to enroll: every 15 s, so each agent shows up as Humely accepts it.
    refetchInterval: (q) => (q.state.data?.connections.some(isLive) ? 3000 : q.state.data?.connections.some((c) => awaitingEnrollment(c.enrollmentKeys, Date.now())) ? 15_000 : false),
  });
  const list = query.data;
  const connected = Boolean(list && list.connections.length > 0);
  const hasAd = Boolean(list?.connections.some((c) => c.kind === 'AD'));
  const release = useQuery<AgentRelease>({ queryKey: ['sentinel', 'agent-release'], queryFn: () => apiFetch('/sentinel/agent-releases/current'), enabled: hasAd, staleTime: 5 * 60_000 });
  // "Connected" is said only when the list shows a Microsoft connection: the address alone proves nothing.
  const success = returned?.kind === 'connected' && list?.connections.some((c) => c.kind === 'ENTRA');
  const failure = returned?.kind === 'error' ? errorMessage(returned.code) : null;

  return (
    <div className="space-y-8 pt-2">
      <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 max-w-xl">
          <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Connexions</h2>
          <p className="mt-2 text-[15px] leading-6 text-slate-600 dark:text-slate-400">{connected ? 'Les annuaires que Sentinel lit pour contrôler vos comptes. Il ne les modifie jamais.' : 'Choisissez l’annuaire à contrôler en premier. Sentinel le lit, sans jamais le modifier.'}</p>
        </div>
        {canManage && connected && (
          <DropdownMenu ariaLabel="Connecter un annuaire" triggerClassName={darkButton} trigger={<><Plus size={17} aria-hidden />Connecter un annuaire</>} items={[
            { label: 'Microsoft 365', icon: <MicrosoftLogo size={15} />, onClick: () => setDialog('entra'), hint: 'Annuaire cloud. Rien à installer.' },
            { label: 'Active Directory', icon: <Server size={16} />, onClick: () => setDialog('ad'), hint: 'Domaine local, lu par un agent installé chez vous.' },
          ]} />
        )}
      </header>
      {(success || failure) && (
        <div role={failure ? 'alert' : 'status'} className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${failure ? 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200' : 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200'}`}>
          <p className="min-w-0 grow leading-6">{failure ?? 'L’accès à Microsoft 365 est accordé. La première collecte démarre seule : son état s’affiche ci-dessous.'}{failure && canManage && <button type="button" onClick={() => { setReturned(null); setDialog('entra'); }} className="ml-2 font-semibold underline underline-offset-2">Recommencer</button>}</p>
          <button type="button" aria-label="Fermer ce message" onClick={() => setReturned(null)} className="-m-1 rounded-lg p-1 hover:bg-black/5 dark:hover:bg-white/10"><X size={16} aria-hidden /></button>
        </div>
      )}
      {query.isLoading ? <Loading /> : !list ? <LoadError error={query.error} onRetry={() => void query.refetch()} /> : (
        <>
          {query.isError && <p role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">L’état affiché n’a pas pu être actualisé : il date du dernier chargement réussi.<button type="button" onClick={() => void query.refetch()} className="ml-2 font-semibold underline underline-offset-2">Réessayer</button></p>}
          {list.connections.length === 0
            ? <FirstConnection list={list} canManage={canManage} onChoose={setDialog} />
            : (
              <>
                {/* With a single directory, its own card already says all of this. */}
                {list.connections.length > 1 && <ConnectionsOverview connections={list.connections} requiredPermissions={list.requiredPermissions.length} now={now} />}
                <div className="space-y-5">{list.connections.map((connection) => <ConnectionCard key={connection.id} connection={connection} requiredPermissions={list.requiredPermissions.length} canManage={canManage} release={release.data} now={now} startDeploying={connection.id === createdId} expanded={list.connections.length <= 2} />)}</div>
              </>
            )}
          <ConnectMicrosoftDialog open={dialog === 'entra'} onClose={() => setDialog(null)} list={list} />
          <ConnectAdDialog open={dialog === 'ad'} onClose={() => setDialog(null)} onCreated={setCreatedId} />
        </>
      )}
      {/* Thresholds of an analysis: nothing to set before there is something to analyse. */}
      {connected && (isAdmin || (canManage && hasAd)) && (
        <div className={`grid items-start gap-5 ${isAdmin && canManage && hasAd ? 'lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]' : ''}`}>
          {isAdmin && <SettingsCard />}
          {canManage && hasAd && <AgentReleaseCard release={release.data} />}
        </div>
      )}
      {isAdmin && <RevokedList />}
    </div>
  );
}
