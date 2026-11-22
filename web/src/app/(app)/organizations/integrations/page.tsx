"use client";

import { useState } from 'react';
import { Check, Copy, KeyRound, Loader2, Plug, Send, Trash2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import { DELIVERY_LABEL, curlExample, keyState, type ApiKeyRow, type DeliveryRow, type IntegrationsMeta, type WebhookRow } from '../../../../lib/portfolio-advanced';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { ConfirmActionDialog } from '../../../../components/campaigns/ConfirmActionDialog';
import { PortfolioNav } from '../../../../components/portfolio/PortfolioNav';

const field = 'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-800 dark:bg-slate-900';
const card = 'rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900';
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

/** A secret shown ONCE: said so, copyable, and gone when the person closes it. */
function OnceSecret({ title, secret, onDone }: { title: string; secret: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div role="status" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-500/40 dark:bg-amber-500/10">
      <p className="text-sm font-bold text-amber-950 dark:text-amber-100">{title}</p>
      <p className="mt-1 text-xs text-amber-900 dark:text-amber-200">Copiez-la maintenant : elle ne sera plus jamais affichée (seule son empreinte est conservée).</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded-lg bg-white px-3 py-2 text-xs text-slate-900 dark:bg-slate-900 dark:text-slate-100">{secret}</code>
        <button type="button" onClick={() => { void navigator.clipboard?.writeText(secret).then(() => setCopied(true)); }} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-amber-400 px-3 text-xs font-semibold text-amber-950 outline-none hover:bg-amber-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-amber-100 dark:hover:bg-amber-500/20">{copied ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}{copied ? 'Copiée' : 'Copier'}</button>
        <button type="button" onClick={onDone} className="inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-3 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 dark:bg-violet-600">J’ai copié la clé</button>
      </div>
    </div>
  );
}

function Deliveries({ webhookId }: { webhookId: string }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data } = useQuery<DeliveryRow[]>({ queryKey: ['portfolio-deliveries', webhookId], queryFn: () => apiFetch(`/portfolio/integrations/webhooks/${webhookId}/deliveries`) });
  const redeliver = useMutation({
    mutationFn: (id: string) => apiFetch<DeliveryRow>(`/portfolio/integrations/webhooks/${webhookId}/deliveries/${id}/redeliver`, { method: 'POST', body: '{}' }),
    onSuccess: (d) => { void queryClient.invalidateQueries({ queryKey: ['portfolio-deliveries', webhookId] }); toast[d.status === 'DELIVERED' ? 'success' : 'error'](d.status === 'DELIVERED' ? 'Envoi remis.' : `Envoi non remis : ${d.lastError ?? 'erreur'}`); },
  });
  if (!data) return <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">Chargement des envois…</p>;
  if (data.length === 0) return <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">Aucun envoi pour l’instant.</p>;
  return (
    <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200 text-xs dark:divide-slate-800 dark:border-slate-800">
      {data.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
          <span className="min-w-0"><span className="font-semibold text-slate-900 dark:text-slate-100">{d.event}</span> <span className="text-slate-600 dark:text-slate-400">· {date(d.createdAt)} · {d.attempts} tentative{d.attempts > 1 ? 's' : ''}{d.lastError ? ` · ${d.lastError}` : ''}</span></span>
          <span className="flex items-center gap-2">
            <span className={`font-semibold ${d.status === 'DELIVERED' ? 'text-emerald-800 dark:text-emerald-300' : d.status === 'FAILED' ? 'text-rose-700 dark:text-rose-300' : 'text-amber-800 dark:text-amber-300'}`}>{DELIVERY_LABEL[d.status]}{d.status === 'PENDING' && d.nextAttemptAt ? ` (nouvel essai ${date(d.nextAttemptAt)})` : ''}</span>
            {d.status !== 'DELIVERED' && <button type="button" onClick={() => redeliver.mutate(d.id)} disabled={redeliver.isPending} className="min-h-8 rounded-lg px-2 font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 dark:hover:bg-violet-500/10">Renvoyer</button>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * "Intégrations" — the partner API for a PSA or a CRM (create a client, invite people, import employees) and the webhooks that tell your software what happened.
 * Reserved to reseller accounts. A key acts as YOUR account: in each client, your own rights decide. Secrets are shown once.
 */
export default function IntegrationsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const reseller = Boolean(user?.canCreateOrganizations);
  const meta = useQuery<IntegrationsMeta>({ queryKey: ['portfolio-integrations-meta'], queryFn: () => apiFetch('/portfolio/integrations/meta'), enabled: reseller });
  const keys = useQuery<ApiKeyRow[]>({ queryKey: ['portfolio-keys'], queryFn: () => apiFetch('/portfolio/integrations/keys'), enabled: reseller });
  const hooks = useQuery<WebhookRow[]>({ queryKey: ['portfolio-webhooks'], queryFn: () => apiFetch('/portfolio/integrations/webhooks'), enabled: reseller });

  const [keyName, setKeyName] = useState('');
  const [keyScopes, setKeyScopes] = useState<string[]>(['organizations:read']);
  const [keyDays, setKeyDays] = useState('');
  const [secret, setSecret] = useState<{ title: string; value: string } | null>(null);
  const [revoking, setRevoking] = useState<ApiKeyRow | null>(null);
  const [hookUrl, setHookUrl] = useState('');
  const [hookEvents, setHookEvents] = useState<string[]>(['organization.created']);
  const [open, setOpen] = useState<string | null>(null);
  const refresh = () => { for (const k of ['portfolio-keys', 'portfolio-webhooks']) void queryClient.invalidateQueries({ queryKey: [k] }); };
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Action impossible');

  const createKey = useMutation({
    mutationFn: () => apiFetch<{ secret: string; name: string }>('/portfolio/integrations/keys', { method: 'POST', body: JSON.stringify({ name: keyName, scopes: keyScopes, ...(keyDays ? { expiresInDays: Number(keyDays) } : {}) }) }),
    onSuccess: (r) => { setSecret({ title: `Clé « ${r.name} »`, value: r.secret }); setKeyName(''); refresh(); }, onError: fail,
  });
  const revoke = useMutation({ mutationFn: (id: string) => apiFetch(`/portfolio/integrations/keys/${id}`, { method: 'DELETE' }), onSuccess: () => { setRevoking(null); refresh(); toast.success('Clé révoquée.'); }, onError: fail });
  const createHook = useMutation({
    mutationFn: () => apiFetch<{ secret: string; url: string }>('/portfolio/integrations/webhooks', { method: 'POST', body: JSON.stringify({ url: hookUrl, events: hookEvents }) }),
    onSuccess: (r) => { setSecret({ title: 'Secret de signature du webhook', value: r.secret }); setHookUrl(''); refresh(); }, onError: fail,
  });
  const toggleHook = useMutation({ mutationFn: (w: WebhookRow) => apiFetch(`/portfolio/integrations/webhooks/${w.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: !w.enabled }) }), onSuccess: refresh, onError: fail });
  const removeHook = useMutation({ mutationFn: (id: string) => apiFetch(`/portfolio/integrations/webhooks/${id}`, { method: 'DELETE' }), onSuccess: () => { refresh(); toast.success('Webhook supprimé.'); }, onError: fail });
  const ping = useMutation({
    mutationFn: (id: string) => apiFetch<DeliveryRow>(`/portfolio/integrations/webhooks/${id}/ping`, { method: 'POST', body: '{}' }),
    onSuccess: (d, id) => { void queryClient.invalidateQueries({ queryKey: ['portfolio-deliveries', id] }); toast[d.status === 'DELIVERED' ? 'success' : 'error'](d.status === 'DELIVERED' ? 'Test remis.' : `Test non remis : ${d.lastError ?? 'erreur'}`); }, onError: fail,
  });
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <div className="mx-auto max-w-[1450px] space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Intégrations</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">API partenaire et webhooks, pour relier votre outil de gestion (PSA, CRM) à vos clients.</p>
      </div>
      <PortfolioNav />

      {!reseller ? <EmptyState icon={Plug} title="Réservé aux revendeurs" description="L’API partenaire est ouverte aux comptes revendeur. Voir « Offre partenaire »." />
        : (
          <>
            {secret && <OnceSecret title={secret.title} secret={secret.value} onDone={() => setSecret(null)} />}

            <section aria-labelledby="keys-title" className={card}>
              <h3 id="keys-title" className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100"><KeyRound size={15} aria-hidden />Clés d’API</h3>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Une clé agit comme votre compte : chez chaque client, ce sont vos propres droits qui décident. Retirer votre statut de revendeur les arrête toutes.</p>
              {(keys.data ?? []).length > 0 && (
                <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {keys.data!.map((k) => (
                    <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs">
                      <span className="min-w-0"><span className="font-semibold text-slate-900 dark:text-slate-100">{k.name}</span> <code className="text-slate-600 dark:text-slate-400">{k.prefix}…</code><span className="block text-slate-600 dark:text-slate-400">{keyState(k)} · {k.scopes.length} autorisation{k.scopes.length > 1 ? 's' : ''} · dernière utilisation {k.lastUsedAt ? date(k.lastUsedAt) : 'jamais'}</span></span>
                      {k.usable && <button type="button" onClick={() => setRevoking(k)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 font-semibold text-rose-700 outline-none hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-500 dark:text-rose-300 dark:hover:bg-rose-500/10"><Trash2 size={12} aria-hidden />Révoquer</button>}
                    </li>
                  ))}
                </ul>
              )}
              <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); createKey.mutate(); }}>
                <div className="flex flex-wrap gap-3">
                  <div className="min-w-[220px] flex-1"><label htmlFor="key-name" className="text-xs font-semibold text-slate-700 dark:text-slate-300">Nom de la clé</label><input id="key-name" value={keyName} onChange={(e) => setKeyName(e.target.value)} maxLength={80} placeholder="Mon PSA" className={`${field} mt-1`} /></div>
                  <div className="w-40"><label htmlFor="key-days" className="text-xs font-semibold text-slate-700 dark:text-slate-300">Expire dans (jours)</label><input id="key-days" type="number" min={1} max={730} value={keyDays} onChange={(e) => setKeyDays(e.target.value)} placeholder="Jamais" className={`${field} mt-1`} /></div>
                </div>
                <fieldset><legend className="text-xs font-semibold text-slate-700 dark:text-slate-300">Autorisations</legend>
                  <div className="mt-1 grid gap-1 sm:grid-cols-2">{(meta.data?.scopes ?? []).map((s) => <label key={s.value} className="flex min-h-9 cursor-pointer items-center gap-2 text-xs text-slate-800 dark:text-slate-200"><input type="checkbox" checked={keyScopes.includes(s.value)} onChange={() => setKeyScopes(toggle(keyScopes, s.value))} className="h-4 w-4 rounded border-slate-300 text-violet-600" />{s.label}</label>)}</div>
                </fieldset>
                <button type="submit" disabled={!keyName.trim() || keyScopes.length === 0 || createKey.isPending} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500">{createKey.isPending && <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden />}Créer la clé</button>
              </form>
            </section>

            <section aria-labelledby="hooks-title" className={card}>
              <h3 id="hooks-title" className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100"><Send size={15} aria-hidden />Webhooks</h3>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Humely appelle votre adresse (HTTPS, publique) avec un événement JSON signé <code>X-Humely-Signature</code> (HMAC-SHA256 de « horodatage.corps »). Un envoi raté est retenté avec un délai croissant ; un webhook qui échoue 20 fois de suite se désactive.</p>
              {(hooks.data ?? []).map((w) => (
                <div key={w.id} className="mt-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 break-all text-xs font-semibold text-slate-900 dark:text-slate-100">{w.url}<span className="block font-normal text-slate-600 dark:text-slate-400">{w.events.length} événement{w.events.length > 1 ? 's' : ''} · {w.enabled ? 'Actif' : `Désactivé${w.disabledReason ? ` — ${w.disabledReason}` : ''}`}{w.consecutiveFailures > 0 ? ` · ${w.consecutiveFailures} échec${w.consecutiveFailures > 1 ? 's' : ''} d’affilée` : ''}</span></span>
                    <span className="flex flex-wrap items-center gap-1">
                      <button type="button" onClick={() => ping.mutate(w.id)} disabled={ping.isPending} className="min-h-9 rounded-lg px-2.5 text-xs font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 dark:hover:bg-violet-500/10">Envoyer un test</button>
                      <button type="button" onClick={() => toggleHook.mutate(w)} className="min-h-9 rounded-lg px-2.5 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-300 dark:hover:bg-slate-800">{w.enabled ? 'Désactiver' : 'Réactiver'}</button>
                      <button type="button" onClick={() => setOpen(open === w.id ? null : w.id)} aria-expanded={open === w.id} className="min-h-9 rounded-lg px-2.5 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-300 dark:hover:bg-slate-800">Envois</button>
                      <button type="button" onClick={() => removeHook.mutate(w.id)} aria-label={`Supprimer le webhook ${w.url}`} className="min-h-9 rounded-lg px-2.5 text-xs font-semibold text-rose-700 outline-none hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-500 dark:text-rose-300 dark:hover:bg-rose-500/10">Supprimer</button>
                    </span>
                  </div>
                  {open === w.id && <Deliveries webhookId={w.id} />}
                </div>
              ))}
              <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); createHook.mutate(); }}>
                <div><label htmlFor="hook-url" className="text-xs font-semibold text-slate-700 dark:text-slate-300">Adresse (https://…)</label><input id="hook-url" value={hookUrl} onChange={(e) => setHookUrl(e.target.value)} maxLength={2000} placeholder="https://psa.exemple.fr/humely/webhook" className={`${field} mt-1`} /></div>
                <fieldset><legend className="text-xs font-semibold text-slate-700 dark:text-slate-300">Événements</legend>
                  <div className="mt-1 grid gap-1 sm:grid-cols-2">{(meta.data?.events ?? []).map((ev) => <label key={ev.value} className="flex min-h-9 cursor-pointer items-center gap-2 text-xs text-slate-800 dark:text-slate-200"><input type="checkbox" checked={hookEvents.includes(ev.value)} onChange={() => setHookEvents(toggle(hookEvents, ev.value))} className="h-4 w-4 rounded border-slate-300 text-violet-600" />{ev.label}</label>)}</div>
                </fieldset>
                <button type="submit" disabled={!hookUrl.trim() || hookEvents.length === 0 || createHook.isPending} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500">{createHook.isPending && <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden />}Ajouter le webhook</button>
              </form>
            </section>

            <section aria-labelledby="doc-title" className={card}>
              <h3 id="doc-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">Utiliser l’API</h3>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Création d’un client avec invitation de son dirigeant. <code>Idempotency-Key</code> : un nouvel envoi de la même requête ne crée pas un second client. Le lien d’invitation n’est jamais renvoyé par l’API : il part par e-mail.</p>
              <pre className="mt-2 overflow-x-auto rounded-xl bg-slate-950 p-3 text-[11px] leading-5 text-slate-100">{curlExample(meta.data?.baseUrl ?? '/api/v1/partner', typeof window === 'undefined' ? '' : `${window.location.protocol}//${window.location.hostname}:3001`)}</pre>
              <ul className="mt-3 list-disc space-y-0.5 pl-5 text-xs text-slate-700 dark:text-slate-300">
                <li><code>GET /organizations</code> — vos clients</li>
                <li><code>POST /organizations</code> — créer un client (modèle, propriétaire)</li>
                <li><code>POST /organizations/:id/invitations</code> — inviter des personnes</li>
                <li><code>POST /organizations/:id/employees/import</code> — importer un CSV de collaborateurs</li>
              </ul>
            </section>
          </>
        )}
      {revoking && <ConfirmActionDialog tone="danger" title={`Révoquer la clé « ${revoking.name} » ?`} description="Les logiciels qui l’utilisent seront refusés immédiatement. Cette action est définitive." confirmLabel="Révoquer" pending={revoke.isPending} onCancel={() => setRevoking(null)} onConfirm={() => revoke.mutate(revoking.id)} />}
    </div>
  );
}
