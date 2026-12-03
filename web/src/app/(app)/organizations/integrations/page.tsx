"use client";

import { useState } from 'react';
import { Check, Copy, KeyRound, Loader2, Plug, Plus, Send, Trash2, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import { DELIVERY_LABEL, curlExample, keyState, type ApiKeyRow, type DeliveryRow, type IntegrationsMeta, type WebhookRow } from '../../../../lib/portfolio-advanced';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { ConfirmActionDialog } from '../../../../components/campaigns/ConfirmActionDialog';
import { PortfolioShell } from '../../../../components/portfolio/PortfolioShell';
import { MetricStrip, Note, StateLabel, ViewSwitch, control, focus, panel, type Tone } from '../../../../components/portfolio/kit';

const quiet = `inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800 ${focus}`;
const primary = `inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500 ${focus}`;
const small = `inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 ${focus}`;
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const DELIVERY_TONE: Record<DeliveryRow['status'], Tone> = { DELIVERED: 'good', PENDING: 'warn', FAILED: 'bad' };
const keyTone = (k: ApiKeyRow): Tone => (k.revokedAt ? 'muted' : k.usable ? 'good' : 'bad');

type View = 'cles' | 'webhooks' | 'api';

/** Copies a text, and says so; when the browser refuses, the text is selected for a manual copy. */
function CopyButton({ text, label = 'Copier' }: { text: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = () => { void (navigator.clipboard?.writeText(text).then(() => setState('copied'), () => setState('failed')) ?? Promise.resolve(setState('failed'))); };
  return <button type="button" onClick={copy} className={quiet}>{state === 'copied' ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}{state === 'copied' ? 'Copié' : state === 'failed' ? 'Copie refusée : sélectionnez le texte' : label}</button>;
}

/** A secret shown ONCE: said so, copyable, and gone when the person closes it. */
function OnceSecret({ title, secret, onDone }: { title: string; secret: string; onDone: () => void }) {
  return (
    <div role="status" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-500/40 dark:bg-amber-500/10">
      <p className="text-sm font-bold text-amber-950 dark:text-amber-100">{title}</p>
      <p className="mt-1 text-xs text-amber-900 dark:text-amber-200">Copiez-la maintenant : elle ne sera plus jamais affichée (seule son empreinte est conservée).</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 select-all break-all rounded-lg bg-white px-3 py-2 text-xs text-slate-900 dark:bg-slate-900 dark:text-slate-100">{secret}</code>
        <CopyButton text={secret} />
        <button type="button" onClick={onDone} className={primary}>J’ai copié la clé</button>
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
  if (!data) return <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">Chargement des envois…</p>;
  if (data.length === 0) return <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">Aucun envoi pour l’instant.</p>;
  return (
    <ul className="divide-y divide-slate-100 border-t border-slate-100 bg-slate-50/60 text-xs dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-800/30">
      {data.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2">
          <span className="min-w-0"><span className="font-semibold text-slate-900 dark:text-slate-100">{d.event}</span> <span className="text-slate-600 dark:text-slate-400">· {date(d.createdAt)} · {d.attempts} tentative{d.attempts > 1 ? 's' : ''}{d.lastError ? ` · ${d.lastError}` : ''}</span></span>
          <span className="flex items-center gap-2">
            <StateLabel tone={DELIVERY_TONE[d.status]} className="!text-xs">{DELIVERY_LABEL[d.status]}{d.status === 'PENDING' && d.nextAttemptAt ? ` (nouvel essai ${date(d.nextAttemptAt)})` : ''}</StateLabel>
            {d.status !== 'DELIVERED' && <button type="button" onClick={() => redeliver.mutate(d.id)} disabled={redeliver.isPending} className={`${small} text-violet-700 dark:text-violet-300`}>Renvoyer</button>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * "Intégrations" — the partner API for a PSA or a CRM (create a client, invite people, import employees) and the webhooks that tell your software what happened.
 * Reserved to reseller accounts. A key acts as YOUR account: in each client, your own rights decide. Secrets are shown once.
 *
 * Three views, one at a time (keys, webhooks, how to call the API): what exists comes first, creating something is a button — not a form left open under every list.
 */
export default function IntegrationsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const reseller = Boolean(user?.canCreateOrganizations);
  const meta = useQuery<IntegrationsMeta>({ queryKey: ['portfolio-integrations-meta'], queryFn: () => apiFetch('/portfolio/integrations/meta'), enabled: reseller });
  const keys = useQuery<ApiKeyRow[]>({ queryKey: ['portfolio-keys'], queryFn: () => apiFetch('/portfolio/integrations/keys'), enabled: reseller });
  const hooks = useQuery<WebhookRow[]>({ queryKey: ['portfolio-webhooks'], queryFn: () => apiFetch('/portfolio/integrations/webhooks'), enabled: reseller });

  const [view, setView] = useState<View>('cles');
  const [newKey, setNewKey] = useState(false);
  const [newHook, setNewHook] = useState(false);
  const [keyName, setKeyName] = useState('');
  const [keyScopes, setKeyScopes] = useState<string[]>(['organizations:read']);
  const [keyDays, setKeyDays] = useState('');
  const [secret, setSecret] = useState<{ title: string; value: string } | null>(null);
  const [revoking, setRevoking] = useState<ApiKeyRow | null>(null);
  const [removingHook, setRemovingHook] = useState<WebhookRow | null>(null);
  const [hookUrl, setHookUrl] = useState('');
  const [hookEvents, setHookEvents] = useState<string[]>(['organization.created']);
  const [open, setOpen] = useState<string | null>(null);
  const refresh = () => { for (const k of ['portfolio-keys', 'portfolio-webhooks']) void queryClient.invalidateQueries({ queryKey: [k] }); };
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Action impossible');
  const scopeLabel = (v: string) => meta.data?.scopes.find((s) => s.value === v)?.label ?? v;
  const eventLabel = (v: string) => meta.data?.events.find((s) => s.value === v)?.label ?? v;

  const createKey = useMutation({
    mutationFn: () => apiFetch<{ secret: string; name: string }>('/portfolio/integrations/keys', { method: 'POST', body: JSON.stringify({ name: keyName, scopes: keyScopes, ...(keyDays ? { expiresInDays: Number(keyDays) } : {}) }) }),
    onSuccess: (r) => { setSecret({ title: `Clé « ${r.name} »`, value: r.secret }); setKeyName(''); setKeyDays(''); setNewKey(false); refresh(); }, onError: fail,
  });
  const revoke = useMutation({ mutationFn: (id: string) => apiFetch(`/portfolio/integrations/keys/${id}`, { method: 'DELETE' }), onSuccess: () => { setRevoking(null); refresh(); toast.success('Clé révoquée.'); }, onError: fail });
  const createHook = useMutation({
    mutationFn: () => apiFetch<{ secret: string; url: string }>('/portfolio/integrations/webhooks', { method: 'POST', body: JSON.stringify({ url: hookUrl, events: hookEvents }) }),
    onSuccess: (r) => { setSecret({ title: 'Secret de signature du webhook', value: r.secret }); setHookUrl(''); setNewHook(false); refresh(); }, onError: fail,
  });
  const toggleHook = useMutation({ mutationFn: (w: WebhookRow) => apiFetch(`/portfolio/integrations/webhooks/${w.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: !w.enabled }) }), onSuccess: refresh, onError: fail });
  const removeHook = useMutation({ mutationFn: (id: string) => apiFetch(`/portfolio/integrations/webhooks/${id}`, { method: 'DELETE' }), onSuccess: () => { setRemovingHook(null); refresh(); toast.success('Webhook supprimé.'); }, onError: (e) => { setRemovingHook(null); fail(e); } });
  const ping = useMutation({
    mutationFn: (id: string) => apiFetch<DeliveryRow>(`/portfolio/integrations/webhooks/${id}/ping`, { method: 'POST', body: '{}' }),
    onSuccess: (d, id) => { void queryClient.invalidateQueries({ queryKey: ['portfolio-deliveries', id] }); toast[d.status === 'DELIVERED' ? 'success' : 'error'](d.status === 'DELIVERED' ? 'Test remis.' : `Test non remis : ${d.lastError ?? 'erreur'}`); }, onError: fail,
  });
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const keyList = keys.data ?? [];
  const hookList = hooks.data ?? [];
  const usableKeys = keyList.filter((k) => k.usable).length;
  const failing = hookList.filter((h) => !h.enabled || h.consecutiveFailures > 0).length;
  const apiOrigin = typeof window === 'undefined' ? '' : `${window.location.protocol}//${window.location.hostname}:3001`;
  const example = curlExample(meta.data?.baseUrl ?? '/api/v1/partner', apiOrigin);

  return (
    <PortfolioShell title="Intégrations" description="API partenaire et webhooks, pour relier votre outil de gestion (PSA, CRM) à vos clients." scoped={false}>
      {!reseller ? <EmptyState icon={Plug} title="Réservé aux revendeurs" description="L’API partenaire est ouverte aux comptes revendeur. Voir « Offre et facturation »." />
        : (
          <>
            {secret && <OnceSecret title={secret.title} secret={secret.value} onDone={() => setSecret(null)} />}
            <MetricStrip label="Les intégrations en chiffres" items={[
              { key: 'keys', label: 'Clés d’API utilisables', value: usableKeys, detail: keyList.length === 0 ? 'aucune clé créée' : `sur ${keyList.length} créée${keyList.length > 1 ? 's' : ''}` },
              { key: 'hooks', label: 'Webhooks', value: hookList.length, detail: hookList.length === 0 ? 'aucun webhook' : failing > 0 ? `${failing} à vérifier (désactivé ou en échec)` : 'tous actifs, sans échec' , tone: failing > 0 ? 'warn' : 'neutral' },
            ]} />
            <ViewSwitch<View> label="Vue des intégrations" value={view} onChange={setView} options={[
              { value: 'cles', label: 'Clés d’API', count: keyList.length },
              { value: 'webhooks', label: 'Webhooks', count: hookList.length },
              { value: 'api', label: 'Utiliser l’API' },
            ]} />

            {view === 'cles' && (
              <section aria-labelledby="keys-title" className={`${panel} overflow-hidden`}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
                  <div><h2 id="keys-title" className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-100"><KeyRound size={15} aria-hidden />Clés d’API</h2><div className="mt-0.5"><Note>Une clé agit comme votre compte : chez chaque client, ce sont vos propres droits qui décident. Retirer votre statut de revendeur les arrête toutes.</Note></div></div>
                  <button type="button" onClick={() => setNewKey((v) => !v)} aria-expanded={newKey} aria-controls="new-key" className={quiet}>{newKey ? <><X size={14} aria-hidden />Fermer</> : <><Plus size={14} aria-hidden />Nouvelle clé</>}</button>
                </div>
                {newKey && (
                  <form id="new-key" className="space-y-3 border-b border-slate-100 bg-slate-50/60 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/30" onSubmit={(e) => { e.preventDefault(); createKey.mutate(); }}>
                    <div className="flex flex-wrap gap-3">
                      <div className="min-w-[220px] flex-1"><label htmlFor="key-name" className="text-xs font-semibold text-slate-700 dark:text-slate-300">Nom de la clé</label><input id="key-name" value={keyName} onChange={(e) => setKeyName(e.target.value)} maxLength={80} placeholder="Mon PSA" className={`${control} mt-1 w-full`} /></div>
                      <div className="w-40"><label htmlFor="key-days" className="text-xs font-semibold text-slate-700 dark:text-slate-300">Expire dans (jours)</label><input id="key-days" type="number" min={1} max={730} value={keyDays} onChange={(e) => setKeyDays(e.target.value)} placeholder="Jamais" className={`${control} mt-1 w-full`} /></div>
                    </div>
                    <fieldset><legend className="text-xs font-semibold text-slate-700 dark:text-slate-300">Autorisations</legend>
                      <div className="mt-1 grid gap-1 sm:grid-cols-2">{(meta.data?.scopes ?? []).map((s) => <label key={s.value} className="flex min-h-9 cursor-pointer items-center gap-2 text-sm text-slate-800 dark:text-slate-200"><input type="checkbox" checked={keyScopes.includes(s.value)} onChange={() => setKeyScopes(toggle(keyScopes, s.value))} className="h-4 w-4 rounded border-slate-300 text-violet-600" />{s.label}</label>)}</div>
                    </fieldset>
                    <button type="submit" disabled={!keyName.trim() || keyScopes.length === 0 || createKey.isPending} className={primary}>{createKey.isPending && <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden />}Créer la clé</button>
                  </form>
                )}
                {keys.isLoading ? <p role="status" className="px-5 py-5 text-sm text-slate-600 dark:text-slate-400">Chargement…</p>
                  : keyList.length === 0 ? <p className="px-5 py-6 text-sm text-slate-700 dark:text-slate-300">Aucune clé pour l’instant. Créez-en une pour que votre outil puisse appeler l’API.</p>
                  : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                      {keyList.map((k) => (
                        <li key={k.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-5 py-3">
                          <div className="min-w-0">
                            <p className="flex flex-wrap items-baseline gap-x-2 text-sm"><span className="font-semibold text-slate-950 dark:text-slate-100">{k.name}</span><code className="text-xs text-slate-600 dark:text-slate-400">{k.prefix}…</code></p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-slate-600 dark:text-slate-400"><StateLabel tone={keyTone(k)} className="!text-xs">{keyState(k)}</StateLabel><span>dernière utilisation : {k.lastUsedAt ? date(k.lastUsedAt) : 'jamais'}</span></p>
                            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">Autorisations : {k.scopes.map(scopeLabel).join(', ') || 'aucune'}</p>
                          </div>
                          {k.usable && <button type="button" onClick={() => setRevoking(k)} className={`${small} text-rose-700 dark:text-rose-300`}><Trash2 size={13} aria-hidden />Révoquer</button>}
                        </li>
                      ))}
                    </ul>
                  )}
              </section>
            )}

            {view === 'webhooks' && (
              <section aria-labelledby="hooks-title" className={`${panel} overflow-hidden`}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
                  <div><h2 id="hooks-title" className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-100"><Send size={15} aria-hidden />Webhooks</h2><div className="mt-0.5"><Note>Humely appelle votre adresse (HTTPS, publique) avec un événement JSON signé <code>X-Humely-Signature</code> (HMAC-SHA256 de « horodatage.corps »). Un envoi raté est retenté avec un délai croissant ; un webhook qui échoue 20 fois de suite se désactive.</Note></div></div>
                  <button type="button" onClick={() => setNewHook((v) => !v)} aria-expanded={newHook} aria-controls="new-hook" className={quiet}>{newHook ? <><X size={14} aria-hidden />Fermer</> : <><Plus size={14} aria-hidden />Nouveau webhook</>}</button>
                </div>
                {newHook && (
                  <form id="new-hook" className="space-y-3 border-b border-slate-100 bg-slate-50/60 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/30" onSubmit={(e) => { e.preventDefault(); createHook.mutate(); }}>
                    <div><label htmlFor="hook-url" className="text-xs font-semibold text-slate-700 dark:text-slate-300">Adresse (https://…)</label><input id="hook-url" value={hookUrl} onChange={(e) => setHookUrl(e.target.value)} maxLength={2000} placeholder="https://psa.exemple.fr/humely/webhook" className={`${control} mt-1 w-full`} /></div>
                    <fieldset><legend className="text-xs font-semibold text-slate-700 dark:text-slate-300">Événements</legend>
                      <div className="mt-1 grid gap-1 sm:grid-cols-2">{(meta.data?.events ?? []).map((ev) => <label key={ev.value} className="flex min-h-9 cursor-pointer items-center gap-2 text-sm text-slate-800 dark:text-slate-200"><input type="checkbox" checked={hookEvents.includes(ev.value)} onChange={() => setHookEvents(toggle(hookEvents, ev.value))} className="h-4 w-4 rounded border-slate-300 text-violet-600" />{ev.label}</label>)}</div>
                    </fieldset>
                    <button type="submit" disabled={!hookUrl.trim() || hookEvents.length === 0 || createHook.isPending} className={primary}>{createHook.isPending && <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden />}Ajouter le webhook</button>
                  </form>
                )}
                {hooks.isLoading ? <p role="status" className="px-5 py-5 text-sm text-slate-600 dark:text-slate-400">Chargement…</p>
                  : hookList.length === 0 ? <p className="px-5 py-6 text-sm text-slate-700 dark:text-slate-300">Aucun webhook pour l’instant. Ajoutez une adresse pour que votre outil soit prévenu des événements.</p>
                  : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                      {hookList.map((w) => (
                        <li key={w.id}>
                          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 py-3">
                            <div className="min-w-0">
                              <p className="break-all text-sm font-semibold text-slate-950 dark:text-slate-100">{w.url}</p>
                              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-slate-600 dark:text-slate-400"><StateLabel tone={w.enabled ? (w.consecutiveFailures > 0 ? 'warn' : 'good') : 'bad'} className="!text-xs">{w.enabled ? 'Actif' : `Désactivé${w.disabledReason ? ` — ${w.disabledReason}` : ''}`}</StateLabel>{w.consecutiveFailures > 0 && <span>{w.consecutiveFailures} échec{w.consecutiveFailures > 1 ? 's' : ''} d’affilée</span>}</p>
                              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">Événements : {w.events.map(eventLabel).join(', ')}</p>
                            </div>
                            <span className="flex flex-wrap items-center gap-1">
                              <button type="button" onClick={() => ping.mutate(w.id)} disabled={ping.isPending} className={`${small} text-violet-700 dark:text-violet-300`}>Envoyer un test</button>
                              <button type="button" onClick={() => toggleHook.mutate(w)} disabled={toggleHook.isPending} className={`${small} text-slate-700 dark:text-slate-300`}>{w.enabled ? 'Désactiver' : 'Réactiver'}</button>
                              <button type="button" onClick={() => setOpen(open === w.id ? null : w.id)} aria-expanded={open === w.id} className={`${small} text-slate-700 dark:text-slate-300`}>Envois</button>
                              <button type="button" onClick={() => setRemovingHook(w)} aria-label={`Supprimer le webhook ${w.url}`} className={`${small} text-rose-700 dark:text-rose-300`}><Trash2 size={13} aria-hidden /></button>
                            </span>
                          </div>
                          {open === w.id && <Deliveries webhookId={w.id} />}
                        </li>
                      ))}
                    </ul>
                  )}
              </section>
            )}

            {view === 'api' && (
              <section aria-labelledby="doc-title" className={`${panel} p-5`}>
                <h2 id="doc-title" className="text-sm font-semibold text-slate-950 dark:text-slate-100">Utiliser l’API</h2>
                <div className="mt-1"><Note>Création d’un client avec invitation de son dirigeant. <code>Idempotency-Key</code> : un nouvel envoi de la même requête ne crée pas un second client. Le lien d’invitation n’est jamais renvoyé par l’API : il part par e-mail.</Note></div>
                <pre tabIndex={0} aria-label="Exemple de requête" className="mt-3 overflow-x-auto rounded-xl bg-slate-950 p-3 text-[11px] leading-5 text-slate-100">{example}</pre>
                <div className="mt-2"><CopyButton text={example} label="Copier l’exemple" /></div>
                <h3 className="mt-4 text-xs font-semibold text-slate-700 dark:text-slate-300">Ce que l’API permet</h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
                  <li><code>GET /organizations</code> — vos clients</li>
                  <li><code>POST /organizations</code> — créer un client (modèle, propriétaire)</li>
                  <li><code>POST /organizations/:id/invitations</code> — inviter des personnes</li>
                  <li><code>POST /organizations/:id/employees/import</code> — importer un CSV de collaborateurs</li>
                </ul>
              </section>
            )}
          </>
        )}
      {revoking && <ConfirmActionDialog tone="danger" title={`Révoquer la clé « ${revoking.name} » ?`} description="Les logiciels qui l’utilisent seront refusés immédiatement. Cette action est définitive." confirmLabel="Révoquer" pending={revoke.isPending} onCancel={() => setRevoking(null)} onConfirm={() => revoke.mutate(revoking.id)} />}
      {removingHook && <ConfirmActionDialog tone="danger" title="Supprimer ce webhook ?" description={`${removingHook.url} ne sera plus appelé, et son historique d’envois disparaît.`} confirmLabel="Supprimer le webhook" pending={removeHook.isPending} onCancel={() => setRemovingHook(null)} onConfirm={() => removeHook.mutate(removingHook.id)} />}
    </PortfolioShell>
  );
}
