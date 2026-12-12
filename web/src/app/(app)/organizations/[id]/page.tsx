"use client";

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState, type KeyboardEvent } from 'react';
import { ArrowLeft, Loader2, LogOut, Star, Tag, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpError, isLastOwnerProtected } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import { useEnterOrganization } from '../../../../lib/use-enter-organization';
import { auditActionLabel } from '../../../../lib/audit-labels';
import { roleLabelOf } from '../../../../lib/portfolio';
import { COMMERCIAL_OPTIONS } from '../../../../lib/portfolio-tools';
import { STATUS_EFFECT, STATUS_LABEL, activityLabel, campaignStatusLabel, riskText, statusActions, subscriptionCell, type ClientSummary, type OrgStatus } from '../../../../lib/portfolio-view';
import { OrgAvatar } from '../../../../components/OrgAvatar';
import { ConfirmActionDialog } from '../../../../components/campaigns/ConfirmActionDialog';
import { ConfirmDeleteDialog } from '../../../../components/ui/ConfirmDeleteDialog';
import { SignalLine, StatusBadge } from '../../../../components/portfolio/Signals';
import { ClientSharePanel } from '../../../../components/portfolio/ClientSharePanel';
import { MetricStrip, ViewSwitch, focus, panel, type Metric } from '../../../../components/portfolio/kit';

const card = `${panel} p-5`;
const h2 = 'text-sm font-semibold text-slate-950 dark:text-slate-100';
type Tab = 'notes' | 'partage' | 'gerer';
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * One client at a glance — WITHOUT entering it. Every section is what the API chose to send for this person's permissions in THAT organisation
 * (GET /portfolio/:id): a section that is not there is one they may not see, and is simply absent. "Ouvrir l'espace" is the only thing here that
 * changes the session, and it is an explicit click.
 */
export default function ClientPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { enter, busyId, failure } = useEnterOrganization();
  const [pendingStatus, setPendingStatus] = useState<OrgStatus | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [tags, setTags] = useState<string[] | null>(null);
  const [tagInput, setTagInput] = useState('');
  const [tab, setTab] = useState<Tab>('notes');

  const { data: client, isLoading, error, refetch } = useQuery<ClientSummary>({ queryKey: ['portfolio-detail', id], queryFn: () => apiFetch(`/portfolio/${id}`), retry: false });
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: ['portfolio'] }); void queryClient.invalidateQueries({ queryKey: ['portfolio-detail', id] }); void queryClient.invalidateQueries({ queryKey: ['organizations', 'mine'] }); };

  const statusMutation = useMutation({
    mutationFn: (status: OrgStatus) => apiFetch<{ status: OrgStatus; changed: boolean }>(`/portfolio/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: (r) => { toast.success(r.status === 'ACTIVE' ? 'Organisation réactivée.' : r.status === 'SUSPENDED' ? 'Organisation suspendue.' : 'Organisation archivée.'); setPendingStatus(null); refresh(); },
    onError: (cause) => { setPendingStatus(null); toast.error(cause instanceof Error ? cause.message : 'Changement impossible'); },
  });
  const leaveMutation = useMutation({
    mutationFn: () => apiFetch(`/portfolio/${id}/leave`, { method: 'POST' }),
    onSuccess: () => { toast.success('Vous avez quitté l’organisation.'); refresh(); router.push('/organizations'); },
    onError: (cause) => { setLeaving(false); toast.error(isLastOwnerProtected(cause) || cause instanceof Error ? (cause as Error).message : 'Action impossible'); },
  });
  const privateMutation = useMutation({
    mutationFn: (body: { note?: string; tags?: string[]; commercialStatus?: string | null; favorite?: boolean }) => apiFetch<ClientSummary['private']>(`/portfolio/${id}/private`, { method: 'PUT', body: JSON.stringify(body) }),
    onSuccess: (saved, sent) => {
      setNote(null); setTags(null);
      queryClient.setQueryData<ClientSummary>(['portfolio-detail', id], (c) => (c ? { ...c, private: saved } : c));
      for (const key of ['portfolio', 'portfolio-all-clients', 'portfolio-subscriptions', 'portfolio-report']) void queryClient.invalidateQueries({ queryKey: [key] });
      toast.success(sent.favorite !== undefined ? (saved.favorite ? 'Client épinglé.' : 'Client désépinglé.') : sent.commercialStatus !== undefined ? 'Statut commercial enregistré.' : 'Note et étiquettes enregistrées.');
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Enregistrement impossible'),
  });

  if (isLoading) return <p className="text-sm text-slate-500 dark:text-slate-400">Chargement…</p>;
  if (error || !client) {
    const missing = error instanceof HttpError && (error.status === 404 || error.status === 403);
    return (
      <div className="mx-auto max-w-[1450px] space-y-4">
        <Link href="/organizations" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-800 dark:text-slate-400"><ArrowLeft size={14} aria-hidden />Mes organisations</Link>
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          {missing ? 'Cette organisation est introuvable, ou vous n’y avez plus accès.' : 'La fiche n’a pas pu être chargée.'} {!missing && <button type="button" onClick={() => void refetch()} className="font-semibold underline">Réessayer</button>}
        </div>
      </div>
    );
  }

  const isCurrent = client.id === user?.tenantId;
  const manages = client.role === 'OWNER' || client.role === 'ADMIN';
  const risk = riskText(client.risk);
  const draftNote = note ?? client.private.note;
  const draftTags = tags ?? client.private.tags;
  const dirty = note !== null || tags !== null;
  const hidden = [client.risk === null && 'le risque humain', client.recentCampaigns === null && 'les campagnes', client.team === null && 'l’équipe', client.activity === null && 'l’activité'].filter(Boolean);

  const now = new Date();
  const sub = subscriptionCell(client.subscription, now);
  const metrics: Metric[] = [
    ...(risk ? [{ key: 'risk', label: 'Risque humain', value: risk.headline, detail: risk.detail ?? undefined }] : []),
    ...(client.employeeCount !== null ? [{ key: 'emp', label: 'Collaborateurs', value: client.employeeCount, detail: client.employeeCount === 0 ? 'Aucun collaborateur importé.' : 'actifs dans l’organisation' }] : []),
    ...(client.subscription ? [{ key: 'sub', label: 'Abonnement', value: sub?.label ?? 'Aucun requis', tone: sub?.tone, detail: <>{sub?.detail}{client.deletionScheduledAt && <span className="block font-semibold text-rose-700 dark:text-rose-300">Suppression demandée — effective à partir du {fmtDate(client.deletionScheduledAt)}</span>}<span className="block">{client.role === 'OWNER' ? 'La facturation se gère depuis l’espace du client (Configuration → Abonnement).' : 'Seul le propriétaire gère l’abonnement.'}</span></> }] : []),
  ];

  function addTag() {
    const t = tagInput.replace(/\s+/g, ' ').trim().slice(0, 30);
    if (t && !draftTags.some((x) => x.toLowerCase() === t.toLowerCase()) && draftTags.length < 10) setTags([...draftTags, t]);
    setTagInput('');
  }
  const onTagKey = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(); } };

  return (
    <div className="mx-auto max-w-[1450px] space-y-5 pb-16">
      <Link href="/organizations" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 outline-none hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft size={14} aria-hidden />Mes organisations</Link>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <OrgAvatar id={client.id} name={client.name} size="lg" logoUrl={client.logoUrl} />
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100"><span className="break-words">{client.name}</span><StatusBadge status={client.status} /></h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{roleLabelOf(client)} · {client.memberCount} membre{client.memberCount > 1 ? 's' : ''} · créée le {fmtDate(client.createdAt)}{isCurrent && <> · <span className="font-semibold text-violet-700 dark:text-violet-300">organisation actuelle</span></>}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {manages && <button type="button" onClick={() => enter(client, 'settings')} disabled={busyId !== null} className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Paramètres</button>}
          <button type="button" onClick={() => enter(client, 'home')} disabled={busyId !== null} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:opacity-60 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-950">
            {busyId === client.id ? <><Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden />Ouverture…</> : isCurrent ? 'Tableau de bord' : 'Ouvrir l’espace'}
          </button>
        </div>
      </header>
      {failure?.id === client.id && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">{failure.message}</p>}

      {client.mfaRequired && <p role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100"><strong className="font-semibold">Cette organisation exige la double authentification.</strong> Tant qu’elle n’est pas activée sur votre compte, son activité, son équipe et ses chiffres ne sont pas affichés ici. <Link href="/settings/account/security" className="font-semibold underline underline-offset-2">Activer la double authentification</Link></p>}

      {client.status !== 'ACTIVE' && <p role="note" className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200"><strong className="font-semibold">Organisation {STATUS_LABEL[client.status].toLowerCase()}.</strong> {STATUS_EFFECT[client.status]}</p>}

      {client.attention.length > 0 && (
        <section aria-labelledby="attention-title" className="rounded-2xl border border-rose-200 bg-rose-50/60 p-5 dark:border-rose-500/30 dark:bg-rose-500/10">
          <h2 id="attention-title" className="text-sm font-semibold text-rose-800 dark:text-rose-200">À traiter</h2>
          <ul className="mt-2 flex flex-col gap-1.5">{client.attention.map((s) => <li key={s.code}><SignalLine signal={s} /></li>)}</ul>
        </section>
      )}

      {metrics.length > 0 && <MetricStrip label="La situation du client" items={metrics} />}

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start *:min-w-0">
        {client.team && (
          <section className={card} aria-labelledby="team-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="team-title" className={h2}>Qui a accès ({client.team.length}){client.pendingInvitations ? ` · ${client.pendingInvitations} invitation${client.pendingInvitations > 1 ? 's' : ''} en attente` : ''}</h2>
              {manages && <button type="button" onClick={() => enter(client, 'members')} disabled={busyId !== null} className={`min-h-9 rounded-lg px-2 text-sm font-semibold text-violet-700 hover:underline disabled:opacity-50 dark:text-violet-300 ${focus}`}>Gérer les membres</button>}
            </div>
            <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
              {client.team.map((m) => <li key={m.id} className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5 text-sm"><span className="min-w-0 truncate text-slate-800 dark:text-slate-200">{m.name}{m.isYou && <span className="ml-2 text-xs font-semibold text-violet-700 dark:text-violet-300">Vous</span>} <span className="text-xs text-slate-600 dark:text-slate-400">{m.email}</span></span><span className="shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-300">{roleLabelOf(m)}</span></li>)}
            </ul>
          </section>
        )}
        {(client.recentCampaigns || client.activity) && (
          <div className="space-y-6">
            {client.recentCampaigns && (
              <section className={card} aria-labelledby="camp-title">
                <h2 id="camp-title" className={h2}>Dernières campagnes</h2>
                {client.recentCampaigns.length === 0 ? <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Aucune campagne.</p> : (
                  <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                    {client.recentCampaigns.map((c) => <li key={c.id} className="flex items-baseline justify-between gap-3 py-1.5 text-sm"><span className="min-w-0 truncate text-slate-800 dark:text-slate-200">{c.name}</span><span className="shrink-0 text-xs text-slate-600 dark:text-slate-400">{campaignStatusLabel(c.status)} · {fmtDate(c.createdAt)}</span></li>)}
                  </ul>
                )}
              </section>
            )}
            {client.activity && (
              <section className={card} aria-labelledby="act-title">
                <h2 id="act-title" className={h2}>Activité récente</h2>
                {client.activity.length === 0 ? <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Rien pour l’instant.</p> : (
                  <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                    {client.activity.map((a, i) => <li key={`${a.createdAt}-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5 text-sm"><span className="text-slate-800 dark:text-slate-200">{auditActionLabel(a.action)} <span className="text-xs text-slate-600 dark:text-slate-400">· {a.actorEmail}</span></span><span className="shrink-0 text-xs text-slate-600 dark:text-slate-400">{activityLabel(a.createdAt)?.replace('actif ', '') ?? ''}</span></li>)}
                  </ul>
                )}
              </section>
            )}
          </div>
        )}
      </div>

      {hidden.length > 0 && <p className="text-xs text-slate-600 dark:text-slate-400">Vos droits dans cette organisation ne vous permettent pas de voir : {hidden.join(', ')}.</p>}

      <section aria-labelledby="mine-title" className="space-y-3">
        <h2 id="mine-title" className={h2}>Vos réglages sur ce client</h2>
        <ViewSwitch<Tab> label="Réglages sur ce client" value={tab} onChange={setTab} options={[
          { value: 'notes', label: 'Mes notes' },
          ...(manages ? [{ value: 'partage' as const, label: 'Lien en lecture seule' }] : []),
          { value: 'gerer', label: 'Gérer ce client' },
        ]} />
        {tab === 'notes' && (
          <div className={card}>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Privées : personne d’autre dans cette organisation ne les voit.</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="client-stage" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Statut commercial</label>
            <select id="client-stage" value={client.private.commercialStatus ?? ''} disabled={privateMutation.isPending} onChange={(e) => privateMutation.mutate({ commercialStatus: e.target.value || null })} className="mt-1 h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-800 dark:bg-slate-900">
              <option value="">Non renseigné</option>
              {COMMERCIAL_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <button type="button" aria-pressed={client.private.favorite} disabled={privateMutation.isPending} onClick={() => privateMutation.mutate({ favorite: !client.private.favorite })} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><Star size={13} aria-hidden className={client.private.favorite ? 'fill-amber-400 text-amber-500' : ''} />{client.private.favorite ? 'Épinglé' : 'Épingler ce client'}</button>
        </div>
        <label htmlFor="client-note" className="sr-only">Note</label>
        <textarea id="client-note" rows={4} maxLength={2000} value={draftNote} onChange={(e) => setNote(e.target.value)} placeholder="Contact principal, échéance de renouvellement, contexte…" className="mt-3 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-800 dark:bg-slate-900" />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {draftTags.map((t) => <span key={t} className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-0.5 pl-2.5 pr-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"><Tag size={10} aria-hidden />{t}<button type="button" onClick={() => setTags(draftTags.filter((x) => x !== t))} aria-label={`Retirer l’étiquette ${t}`} className="flex h-5 w-5 items-center justify-center rounded-full outline-none hover:bg-slate-200 focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:bg-slate-700"><X size={11} aria-hidden /></button></span>)}
          {draftTags.length < 10 && (
            <>
              <label htmlFor="client-tag" className="sr-only">Ajouter une étiquette</label>
              <input id="client-tag" value={tagInput} onChange={(e) => setTagInput(e.target.value)} onKeyDown={onTagKey} onBlur={addTag} maxLength={30} placeholder="Ajouter une étiquette" className="h-8 w-44 rounded-lg border border-slate-200 bg-white px-2.5 text-xs outline-none focus:border-violet-400 dark:border-slate-800 dark:bg-slate-900" />
            </>
          )}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <button type="button" disabled={!dirty || privateMutation.isPending} onClick={() => privateMutation.mutate({ ...(note !== null ? { note } : {}), ...(tags !== null ? { tags } : {}) })} className="inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500">{privateMutation.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
          {dirty && <button type="button" onClick={() => { setNote(null); setTags(null); setTagInput(''); }} className="min-h-10 rounded-xl px-3 text-xs font-semibold text-slate-600 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-300 dark:hover:bg-slate-800">Annuler</button>}
        </div>
          </div>
        )}
        {tab === 'partage' && manages && (
          <div className={card}>
            <ClientSharePanel clientId={client.id} />
          </div>
        )}
        {tab === 'gerer' && (
          <div className={`${card} space-y-4`}>
        {client.actions.changeStatus && (
          <div>
            <p className="text-sm text-slate-700 dark:text-slate-200">État : <strong className="font-semibold">{STATUS_LABEL[client.status]}</strong>. {STATUS_EFFECT[client.status]}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {statusActions(client.status).map((a) => <button key={a.to} type="button" onClick={() => setPendingStatus(a.to)} disabled={statusMutation.isPending} className={`inline-flex min-h-10 items-center rounded-xl border px-4 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 ${a.danger ? 'border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/10' : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'}`}>{a.label}</button>)}
            </div>
          </div>
        )}
        <div>
          <p className="text-sm text-slate-700 dark:text-slate-200">Quitter cette organisation (par exemple après avoir remis la main au client) : vous perdez votre accès, rien d’autre ne change.{client.role === 'OWNER' && ' Un autre propriétaire doit rester en place.'}</p>
          <button type="button" onClick={() => setLeaving(true)} disabled={isCurrent} className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><LogOut size={13} aria-hidden />Quitter l’organisation</button>
          {isCurrent && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">C’est l’organisation que vous avez ouverte : ouvrez-en une autre d’abord.</p>}
        </div>
          </div>
        )}
      </section>

      {pendingStatus && (
        <ConfirmActionDialog
          tone={pendingStatus === 'ACTIVE' ? 'primary' : 'danger'}
          title={pendingStatus === 'ACTIVE' ? `Réactiver ${client.name} ?` : pendingStatus === 'SUSPENDED' ? `Suspendre ${client.name} ?` : `Archiver ${client.name} ?`}
          description={STATUS_EFFECT[pendingStatus]}
          details={pendingStatus === 'ACTIVE' ? undefined : ['Les autres propriétaires de l’organisation en sont informés.', 'Les membres peuvent toujours se connecter et voir ses réglages.']}
          confirmLabel={pendingStatus === 'ACTIVE' ? 'Réactiver' : pendingStatus === 'SUSPENDED' ? 'Suspendre' : 'Archiver'}
          pending={statusMutation.isPending}
          onCancel={() => setPendingStatus(null)}
          onConfirm={() => statusMutation.mutate(pendingStatus)}
        />
      )}
      {leaving && (
        <ConfirmDeleteDialog
          title={`Quitter ${client.name} ?`}
          description="Vous perdez l’accès à cette organisation immédiatement."
          consequences={['L’organisation et ses données ne changent pas.', 'Vous pourrez y être invité de nouveau.', client.role === 'OWNER' ? 'Vous êtes propriétaire : l’opération est refusée si vous en êtes le seul.' : 'Vos notes privées sur ce client restent associées à votre compte.']}
          confirmLabel="Quitter l’organisation"
          pending={leaveMutation.isPending}
          onCancel={() => setLeaving(false)}
          onConfirm={() => leaveMutation.mutate()}
        />
      )}
    </div>
  );
}
