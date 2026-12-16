"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Cloud, Copy, Plus, RefreshCw, Server, ShieldCheck, Trash2, Unplug } from 'lucide-react';
import { useState } from 'react';
import { buttonClass, cardClass, Chip, inputClass, LoadError, Loading, PageHeader, primaryButtonClass } from '../../../../components/sentinel/ui';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { Modal } from '../../../../components/ui/Modal';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { connectionHealth, DATASET_LABEL, DATASET_META, dateTime, errorMessage, RUN_META, runProgressLabel, toneChip, type Agent, type Connection, type ConnectionList, type Run } from '../../../../lib/sentinel';
import { useToast } from '../../../../lib/toast-context';

const COLLECTED = ['Identifiant, nom, UPN, état et type de chaque compte', 'Attributs de synchronisation, pour relier le compte à l’AD', 'Méthodes MFA enregistrées et dernière connexion', 'Rôles d’annuaire attribués, permanents ou éligibles', 'Politiques d’accès conditionnel et sécurité par défaut'];
const NOT_COLLECTED = 'Aucun mot de passe, aucun contenu de messagerie, aucun fichier. Aucune permission d’écriture : Sentinel ne peut rien modifier dans votre tenant.';

function useErr() {
  const toast = useToast();
  return (cause: unknown) => toast.error(cause instanceof Error ? cause.message : 'Action impossible');
}

function ConnectMicrosoftModal({ open, onClose, list }: { open: boolean; onClose: () => void; list: ConnectionList }) {
  const onError = useErr();
  const [tenantId, setTenantId] = useState('');
  const connect = useMutation({
    mutationFn: () => apiFetch<{ authorizationUrl: string }>('/sentinel/connections/microsoft', { method: 'POST', body: JSON.stringify({ tenantId: tenantId.trim() }) }),
    onSuccess: ({ authorizationUrl }) => { window.location.href = authorizationUrl; },
    onError,
  });
  return (
    <Modal open={open} onClose={onClose} title="Connecter Microsoft 365" description="Un administrateur général de votre tenant va accorder à Humely Sentinel un accès en lecture seule." width="lg" footer={<><button type="button" onClick={onClose} className={buttonClass}>Annuler</button><button type="button" disabled={!tenantId.trim() || connect.isPending || !list.microsoftConfigured} onClick={() => connect.mutate()} className={primaryButtonClass}>Continuer vers Microsoft</button></>}>
      <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
        {!list.microsoftConfigured && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">{errorMessage('NOT_CONFIGURED')}</p>}
        <div><h3 className="font-semibold text-slate-900 dark:text-slate-100">Ce qui est lu</h3><ul className="mt-1 list-disc space-y-0.5 pl-5">{COLLECTED.map((c) => <li key={c}>{c}</li>)}</ul></div>
        <p className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/50"><ShieldCheck size={15} aria-hidden className="mt-0.5 shrink-0 text-emerald-600" />{NOT_COLLECTED}</p>
        <div><h3 className="font-semibold text-slate-900 dark:text-slate-100">Permissions demandées (lecture seule)</h3><ul className="mt-1 space-y-1 text-xs">{list.requiredPermissions.map((p) => <li key={p.permission}><code className="font-semibold">{p.permission}</code> : {p.purpose}</li>)}</ul></div>
        <div><h3 className="font-semibold text-slate-900 dark:text-slate-100">Deux étapes chez Microsoft</h3><ol className="mt-1 list-decimal space-y-0.5 pl-5"><li>Un administrateur accorde l’accès en lecture seule.</li><li>Il se connecte ensuite à ce même annuaire : Sentinel vérifie qu’il en est administrateur général ou administrateur de rôle privilégié avant de le relier à votre organisation.</li></ol></div>
        <p className="text-xs text-slate-500 dark:text-slate-400">Prérequis : une licence Entra ID P1 rend l’accès conditionnel et les dernières connexions lisibles, P2 les rôles éligibles. Sans elles, ces contrôles s’affichent « non vérifiables », jamais comme satisfaits.</p>
        <label className="block"><span className="font-semibold text-slate-900 dark:text-slate-100">Identifiant de l’annuaire (tenant ID)</span><input value={tenantId} onChange={(e) => setTenantId(e.target.value)} placeholder="00000000-0000-0000-0000-000000000000" autoComplete="off" spellCheck={false} className={`${inputClass} mt-1 font-mono`} /><span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">Centre d’administration Microsoft Entra, page Vue d’ensemble.</span></label>
      </div>
    </Modal>
  );
}

function ConnectAdModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const client = useQueryClient();
  const onError = useErr();
  const [label, setLabel] = useState('');
  const create = useMutation({
    mutationFn: () => apiFetch('/sentinel/connections/ad', { method: 'POST', body: JSON.stringify({ label: label.trim() }) }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: ['sentinel'] }); setLabel(''); onClose(); },
    onError,
  });
  return (
    <Modal open={open} onClose={onClose} title="Connecter un Active Directory" description="Un agent installé chez vous lit l’annuaire et envoie les résultats en HTTPS sortant." footer={<><button type="button" onClick={onClose} className={buttonClass}>Annuler</button><button type="button" disabled={label.trim().length < 2 || create.isPending} onClick={() => create.mutate()} className={primaryButtonClass}>Créer la connexion</button></>}>
      <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
        <ul className="list-disc space-y-1 pl-5"><li>Aucun port entrant à ouvrir, aucun contrôleur de domaine exposé.</li><li>Lecture seule, sans droits Domain Admin. Humely ne peut envoyer aucune commande à l’agent.</li><li>Un domaine par connexion : ce n’est pas un inventaire de toute la forêt.</li></ul>
        <label className="block"><span className="font-semibold text-slate-900 dark:text-slate-100">Nom de cette connexion</span><input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} placeholder="Domaine du siège" className={`${inputClass} mt-1`} /></label>
      </div>
    </Modal>
  );
}

function EnrollModal({ connectionId, onClose }: { connectionId: string | null; onClose: () => void }) {
  const client = useQueryClient();
  const onError = useErr();
  const [name, setName] = useState('');
  const [issued, setIssued] = useState<{ enrollmentToken: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const issue = useMutation({
    mutationFn: () => apiFetch<{ enrollmentToken: string; expiresAt: string }>(`/sentinel/connections/${connectionId}/agents`, { method: 'POST', body: JSON.stringify({ name: name.trim() }) }),
    onSuccess: (body) => { setIssued(body); void client.invalidateQueries({ queryKey: ['sentinel', 'connections'] }); },
    onError,
  });
  const close = () => { setIssued(null); setName(''); setCopied(false); onClose(); };
  return (
    <Modal open={Boolean(connectionId)} onClose={close} title="Enrôler un agent" description="Le jeton ne sert qu’une fois, expire sous 24 heures et n’est affiché qu’ici." width="lg" footer={issued ? <button type="button" onClick={close} className={primaryButtonClass}>Terminé</button> : <><button type="button" onClick={close} className={buttonClass}>Annuler</button><button type="button" disabled={name.trim().length < 2 || issue.isPending} onClick={() => issue.mutate()} className={primaryButtonClass}>Créer le jeton</button></>}>
      {!issued ? (
        <label className="block text-sm"><span className="font-semibold text-slate-900 dark:text-slate-100">Nom de l’agent</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="Serveur de gestion, siège" className={`${inputClass} mt-1`} /></label>
      ) : (
        <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
          <p role="status" className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Copiez ce jeton maintenant : il ne sera plus jamais affiché. Il expire le {dateTime(issued.expiresAt)}.</p>
          <div className="flex items-center gap-2"><code className="min-w-0 grow break-all rounded-xl bg-slate-100 p-3 text-xs dark:bg-slate-800">{issued.enrollmentToken}</code><button type="button" aria-label="Copier le jeton" onClick={() => void navigator.clipboard.writeText(issued.enrollmentToken).then(() => setCopied(true))} className={buttonClass}>{copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}</button></div>
          <p className="text-xs">Sur la machine de l’agent, sous l’identité qui le fera tourner :</p>
          <pre className="overflow-x-auto rounded-xl bg-slate-100 p-3 text-xs dark:bg-slate-800">{`$env:HUMELY_ENROLLMENT_TOKEN = "<le jeton>"\nnode src\\cli.mjs enroll --config C:\\ProgramData\\HumelySentinel\\config.json\nnode src\\cli.mjs run --config C:\\ProgramData\\HumelySentinel\\config.json`}</pre>
          <p className="text-xs text-slate-500 dark:text-slate-400">Installation, compte de lecture, tâche planifiée et désinstallation : voir le guide de l’agent (docs/integrations/sentinel-ad-agent.md).</p>
        </div>
      )}
    </Modal>
  );
}

function RunsList({ connectionId, live }: { connectionId: string; live: boolean }) {
  const query = useQuery<Run[]>({ queryKey: ['sentinel', 'runs', connectionId], queryFn: () => apiFetch(`/sentinel/connections/${connectionId}/runs`), refetchInterval: live ? 3000 : false });
  if (query.isLoading) return <Loading />;
  if (query.isError) return <LoadError error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data || query.data.length === 0) return <p className="text-sm text-slate-500 dark:text-slate-400">Aucune collecte pour l’instant.</p>;
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
      {query.data.map((run) => (
        <li key={run.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-xs text-slate-600 dark:text-slate-400">
          <Chip meta={RUN_META[run.status]} />
          <span>{dateTime(run.finishedAt ?? run.startedAt ?? run.createdAt)}</span>
          <span>{run.trigger === 'AGENT' ? 'Agent' : run.trigger === 'AUTO' ? 'Automatique' : 'Manuelle'}</span>
          {typeof run.counts.users === 'number' && <span>{run.counts.users} comptes</span>}
          {runProgressLabel(run) && <span className="text-violet-700 dark:text-violet-300">{runProgressLabel(run)}{run.lastActivityAt ? ` · dernière activité ${dateTime(run.lastActivityAt)}` : ''}</span>}
          {run.errorCode && <span className="text-rose-700 dark:text-rose-300">{errorMessage(run.errorCode)}</span>}
        </li>
      ))}
    </ul>
  );
}

function AgentRow({ agent, canManage }: { agent: Agent; canManage: boolean }) {
  const client = useQueryClient();
  const onError = useErr();
  const [confirm, setConfirm] = useState(false);
  const revoke = useMutation({ mutationFn: () => apiFetch(`/sentinel/agents/${agent.id}`, { method: 'DELETE' }), onSuccess: () => { setConfirm(false); void client.invalidateQueries({ queryKey: ['sentinel'] }); }, onError });
  const state = agent.status === 'REVOKED' ? 'Révoqué' : agent.status === 'PENDING' ? `En attente d’enrôlement, jeton valable jusqu’au ${dateTime(agent.enrollmentExpiresAt)}` : `Actif · dernier contact ${dateTime(agent.lastSeenAt)} · version ${agent.agentVersion ?? 'inconnue'}`;
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
      <span className="min-w-0"><span className="font-medium text-slate-900 dark:text-slate-100">{agent.name}</span><span className="block text-xs text-slate-500 dark:text-slate-400">{state}{agent.health?.lastError ? ` · dernière erreur : ${errorMessage(agent.health.lastError)}` : ''}</span></span>
      {canManage && agent.status !== 'REVOKED' && <button type="button" onClick={() => setConfirm(true)} className={buttonClass}>Révoquer</button>}
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={() => revoke.mutate()} pending={revoke.isPending} title="Révoquer cet agent ?" description="Ses requêtes seront refusées dès maintenant." consequences={['La collecte en cours, s’il y en a une, est marquée comme échouée.', 'Il faudra enrôler un nouvel agent pour reprendre.', 'Désinstallez aussi l’agent sur la machine.']} confirmLabel="Révoquer l’agent" />
    </li>
  );
}

function ConnectionCard({ connection, canManage }: { connection: Connection; canManage: boolean }) {
  const client = useQueryClient();
  const onError = useErr();
  const toast = useToast();
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [enrollFor, setEnrollFor] = useState<string | null>(null);
  const [check, setCheck] = useState<{ reachable: boolean; missing: string[]; writePermissions: string[]; errorCode: string | null } | null>(null);
  const live = connection.syncStatus === 'QUEUED' || connection.syncStatus === 'RUNNING';
  const invalidate = () => void client.invalidateQueries({ queryKey: ['sentinel'] });
  const sync = useMutation({ mutationFn: () => apiFetch(`/sentinel/connections/${connection.id}/sync`, { method: 'POST' }), onSuccess: () => { toast.success('Collecte lancée.'); invalidate(); }, onError });
  const test = useMutation({ mutationFn: () => apiFetch<NonNullable<typeof check>>(`/sentinel/connections/${connection.id}/check`, { method: 'POST' }), onSuccess: (body) => { setCheck(body); invalidate(); }, onError });
  const revoke = useMutation({ mutationFn: () => apiFetch(`/sentinel/connections/${connection.id}`, { method: 'DELETE' }), onSuccess: () => { setConfirmRevoke(false); invalidate(); }, onError });
  const autoSync = useMutation({ mutationFn: (enabled: boolean) => apiFetch(`/sentinel/connections/${connection.id}/auto-sync`, { method: 'PATCH', body: JSON.stringify({ enabled }) }), onSuccess: invalidate, onError });
  const health = connectionHealth(connection);
  const Kind = connection.kind === 'ENTRA' ? Cloud : Server;
  const datasets = Object.entries(connection.coverage ?? {});
  const failed = connection.lastRunStatus === 'FAILED';

  return (
    <section aria-label={connection.label} className={`${cardClass} p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100"><Kind size={17} aria-hidden className="shrink-0" /><span className="truncate">{connection.label}</span></h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{connection.kind === 'ENTRA' ? `Microsoft 365 · ${connection.tenantId}` : `Active Directory${connection.domainName ? ` · ${connection.domainName}` : ''}`}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Dernière collecte réussie : {dateTime(connection.lastSuccessAt)}</p>
        </div>
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${toneChip(health.tone)}`}>{live && <RefreshCw size={11} aria-hidden className="animate-spin motion-reduce:animate-none" />}{health.label}</span>
      </div>

      {failed && connection.lastErrorCode && <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">{errorMessage(connection.lastErrorCode)} Les constats existants sont conservés, sans être confirmés.</p>}
      {connection.missingPermissions.length > 0 && <p role="alert" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Permissions non accordées : {connection.missingPermissions.join(', ')}. Les contrôles qui en dépendent restent non vérifiables. Accordez-les dans Entra (Applications d’entreprise), puis vérifiez à nouveau.</p>}
      {check && <p role="status" className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700 dark:bg-slate-800/50 dark:text-slate-300">{check.reachable ? (check.missing.length === 0 ? 'Connexion vérifiée : toutes les permissions sont accordées.' : `Connexion vérifiée, permissions manquantes : ${check.missing.join(', ')}.`) : `Connexion impossible. ${errorMessage(check.errorCode)}`}</p>}
      {connection.kind === 'AD' && connection.lastSuccessAt && <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Périmètre : ce domaine uniquement, pas toute la forêt{connection.posture?.foreignMembers ? ` ; ${connection.posture.foreignMembers} membres de groupes sensibles viennent d’ailleurs et ne sont pas résolus` : ''}. La MFA n’y est pas vérifiable.</p>}

      {datasets.length > 0 && (
        <div className="mt-4">
          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Données de la dernière collecte</h4>
          <ul className="mt-1.5 grid gap-x-4 gap-y-1 sm:grid-cols-2">
            {datasets.map(([key, value]) => <li key={key} className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300"><span className="min-w-0 truncate">{DATASET_LABEL[key] ?? key}{typeof value.count === 'number' && value.status === 'COMPLETE' ? ` (${value.count})` : ''}</span><span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${DATASET_META[value.status]?.chip ?? ''}`}>{DATASET_META[value.status]?.label ?? value.status}</span></li>)}
          </ul>
        </div>
      )}

      {connection.kind === 'AD' && (
        <div className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Agents</h4>{canManage && <button type="button" onClick={() => setEnrollFor(connection.id)} className={buttonClass}><Plus size={15} aria-hidden />Enrôler un agent</button>}</div>
          {connection.agents.length === 0 ? <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Aucun agent : aucune donnée ne peut arriver. Enrôlez-en un pour commencer.</p> : <ul className="mt-1 divide-y divide-slate-100 dark:divide-slate-800">{connection.agents.map((agent) => <AgentRow key={agent.id} agent={agent} canManage={canManage} />)}</ul>}
          <EnrollModal connectionId={enrollFor} onClose={() => setEnrollFor(null)} />
        </div>
      )}

      {canManage && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          {connection.kind === 'ENTRA' && (
            <>
              <button type="button" disabled={live || sync.isPending} onClick={() => sync.mutate()} className={primaryButtonClass}><RefreshCw size={15} aria-hidden />{live ? 'Collecte en cours…' : 'Lancer une collecte'}</button>
              <button type="button" disabled={test.isPending} onClick={() => test.mutate()} className={buttonClass}>Vérifier la connexion</button>
              <label className="flex items-center gap-2 px-1 text-sm text-slate-700 dark:text-slate-300"><input type="checkbox" checked={connection.autoSyncEnabled} disabled={autoSync.isPending} onChange={(e) => autoSync.mutate(e.target.checked)} />Collecte quotidienne</label>
            </>
          )}
          <button type="button" onClick={() => setConfirmRevoke(true)} className={`${buttonClass} ml-auto text-rose-700 dark:text-rose-300`}><Unplug size={15} aria-hidden />Déconnecter</button>
        </div>
      )}
      <ConfirmDialog
        open={confirmRevoke}
        onClose={() => setConfirmRevoke(false)}
        onConfirm={() => revoke.mutate()}
        pending={revoke.isPending}
        title={`Déconnecter ${connection.label} ?`}
        description="Plus aucune collecte n’aura lieu."
        consequences={[...(connection.kind === 'AD' ? ['Ses agents sont révoqués immédiatement.'] : ['Retirez aussi l’application dans Entra (Applications d’entreprise > Humely Sentinel > Supprimer) : le consentement vit de votre côté.']), 'Les constats restent visibles comme « non vérifiables », jusqu’à la suppression des données.']}
        confirmLabel="Déconnecter"
      />
      <details className="mt-4">
        <summary className="cursor-pointer text-xs font-semibold text-slate-600 hover:underline dark:text-slate-300">Historique des collectes</summary>
        <div className="mt-2"><RunsList connectionId={connection.id} live={live} /></div>
      </details>
    </section>
  );
}

function RevokedList() {
  const client = useQueryClient();
  const onError = useErr();
  const [purging, setPurging] = useState<{ id: string; label: string } | null>(null);
  const query = useQuery<Array<{ id: string; kind: string; label: string; revokedAt: string }>>({ queryKey: ['sentinel', 'revoked'], queryFn: () => apiFetch('/sentinel/connections/revoked') });
  const purge = useMutation({ mutationFn: (id: string) => apiFetch(`/sentinel/connections/${id}/data`, { method: 'DELETE' }), onSuccess: () => { setPurging(null); void client.invalidateQueries({ queryKey: ['sentinel'] }); }, onError });
  if (!query.data || query.data.length === 0) return null;
  return (
    <section aria-labelledby="sentinel-revoked" className={`${cardClass} p-5`}>
      <h3 id="sentinel-revoked" className="text-base font-semibold text-slate-900 dark:text-slate-100">Environnements déconnectés</h3>
      <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
        {query.data.map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><span className="min-w-0 text-slate-700 dark:text-slate-300">{c.label}<span className="block text-xs text-slate-500 dark:text-slate-400">Déconnecté le {dateTime(c.revokedAt)}. Données conservées.</span></span><button type="button" onClick={() => setPurging({ id: c.id, label: c.label })} className={`${buttonClass} text-rose-700 dark:text-rose-300`}><Trash2 size={15} aria-hidden />Supprimer ses données</button></li>)}
      </ul>
      <ConfirmDialog open={Boolean(purging)} onClose={() => setPurging(null)} onConfirm={() => purging && purge.mutate(purging.id)} pending={purge.isPending} title={`Supprimer les données de ${purging?.label ?? ''} ?`} description="Cette action est définitive." consequences={['Les comptes, privilèges, corrélations et constats collectés sont effacés.', 'L’historique des indicateurs déjà calculés reste, sans aucun nom.']} requireText={purging?.label} confirmLabel="Supprimer définitivement" />
    </section>
  );
}

function SettingsCard() {
  const client = useQueryClient();
  const toast = useToast();
  const onError = useErr();
  const query = useQuery<{ inactivityDays: number; staleAfterHours: number; retentionDays: number }>({ queryKey: ['sentinel', 'settings'], queryFn: () => apiFetch('/sentinel/settings') });
  const [draft, setDraft] = useState<{ inactivityDays: number; staleAfterHours: number; retentionDays: number } | null>(null);
  const values = draft ?? query.data;
  const save = useMutation({ mutationFn: () => apiFetch('/sentinel/settings', { method: 'PUT', body: JSON.stringify(values) }), onSuccess: () => { toast.success('Réglages enregistrés et analyse relancée.'); setDraft(null); void client.invalidateQueries({ queryKey: ['sentinel'] }); }, onError });
  if (!values) return null;
  const field = (key: keyof typeof values, label: string, min: number, max: number, help: string) => (
    <label className="block text-sm"><span className="font-medium text-slate-800 dark:text-slate-200">{label}</span><input type="number" min={min} max={max} value={values[key]} onChange={(e) => setDraft({ ...values, [key]: Number(e.target.value) })} className={`${inputClass} mt-1`} /><span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{help}</span></label>
  );
  return (
    <section aria-labelledby="sentinel-settings" className={`${cardClass} p-5`}>
      <h3 id="sentinel-settings" className="text-base font-semibold text-slate-900 dark:text-slate-100">Réglages</h3>
      <div className="mt-3 grid gap-4 sm:grid-cols-3">
        {field('inactivityDays', 'Seuil d’inactivité (jours)', 30, 730, 'Élargi de 14 jours pour l’AD, à cause de la réplication de lastLogonTimestamp.')}
        {field('staleAfterHours', 'Données obsolètes après (heures)', 24, 720, 'Au-delà, les contrôles ne concluent plus sur cette source.')}
        {field('retentionDays', 'Conservation (jours)', 30, 1825, 'Constats résolus et comptes disparus. L’historique des indicateurs est gardé deux fois plus longtemps.')}
      </div>
      <button type="button" disabled={!draft || save.isPending} onClick={() => save.mutate()} className={`${primaryButtonClass} mt-3`}>Enregistrer</button>
    </section>
  );
}

export default function SentinelConnectionsPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('sentinel.connections.manage');
  const isAdmin = hasPermission('sentinel.admin');
  const [modal, setModal] = useState<'entra' | 'ad' | null>(null);
  const [notice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (params.get('connected')) return { tone: 'ok', text: 'Microsoft 365 est connecté. La première collecte est lancée : suivez-la ci-dessous.' };
    const code = params.get('error');
    return code ? { tone: 'error', text: errorMessage(code) } : null;
  });
  const query = useQuery<ConnectionList>({
    queryKey: ['sentinel', 'connections'],
    queryFn: () => apiFetch('/sentinel/connections'),
    refetchInterval: (q) => (q.state.data?.connections.some((c) => c.syncStatus === 'QUEUED' || c.syncStatus === 'RUNNING') ? 3000 : false),
  });
  return (
    <div className="space-y-5">
      <PageHeader title="Connexions" description="Les environnements que Sentinel observe, en lecture seule. Chaque jeu de données indique ce qui a vraiment été lu, et pourquoi ce qui manque manque.">
        {canManage && <><button type="button" onClick={() => setModal('entra')} className={primaryButtonClass}><Cloud size={15} aria-hidden />Connecter Microsoft 365</button><button type="button" onClick={() => setModal('ad')} className={buttonClass}><Server size={15} aria-hidden />Connecter un Active Directory</button></>}
      </PageHeader>
      {notice && <p role={notice.tone === 'error' ? 'alert' : 'status'} className={`rounded-2xl border p-4 text-sm ${notice.tone === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200' : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200'}`}>{notice.text}</p>}
      {query.isLoading ? <Loading /> : query.isError ? <LoadError error={query.error} onRetry={() => void query.refetch()} /> : query.data && (
        <>
          {query.data.connections.length === 0 ? (
            <div className={`${cardClass} px-6 py-10 text-center`}><p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Aucun environnement connecté</p><p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">{canManage ? 'Commencez par Microsoft 365 ou Active Directory : vous verrez les données lues avant d’accorder quoi que ce soit.' : 'Une personne ayant le droit de gérer les environnements doit les connecter.'}</p></div>
          ) : query.data.connections.map((connection) => <ConnectionCard key={connection.id} connection={connection} canManage={canManage} />)}
          <ConnectMicrosoftModal open={modal === 'entra'} onClose={() => setModal(null)} list={query.data} />
          <ConnectAdModal open={modal === 'ad'} onClose={() => setModal(null)} />
        </>
      )}
      {isAdmin && <RevokedList />}
      {isAdmin && <SettingsCard />}
    </div>
  );
}
