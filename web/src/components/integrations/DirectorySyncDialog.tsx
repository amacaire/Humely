'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, Cloud, Loader2, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { Modal } from '../ui/Modal';
import Link from 'next/link';
import { lockInfo, useEntitlements } from '../../lib/entitlements';
import { EntraSetupPanel } from './EntraSetupPanel';

type Status = { configured: boolean; connections: { id: string; tenantId: string; tenantName: string | null }[] };
type Provider = 'microsoft' | 'google';

const TENANT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PROVIDERS: { key: Provider; label: string; available: boolean }[] = [
  { key: 'microsoft', label: 'Microsoft Entra ID', available: true },
  { key: 'google', label: 'Google Workspace', available: false },
];

const JOURNEY = [
  { title: 'Saisir l’identifiant', text: 'L’identifiant de votre annuaire Microsoft 365.' },
  { title: 'Autoriser', text: 'Un administrateur accepte la lecture, une seule fois.' },
  { title: 'Relier', text: 'Retour dans Humely, prêt à importer.' },
];

/** Connection flow for the organisation's directory: the admin pastes the directory identifier, then consents once at Microsoft. Built on the shared Modal, like the app's other dialogs. */
export function DirectorySyncDialog({ open, onClose, returnTo }: { open: boolean; onClose: () => void; returnTo?: string }) {
  const toast = useToast();
  const { hasFeature, data: entitlements } = useEntitlements();
  const [provider, setProvider] = useState<Provider>('microsoft');
  const [tenantId, setTenantId] = useState('');
  const validTenant = TENANT_ID.test(tenantId.trim());

  const { data: status, isLoading } = useQuery<Status>({
    queryKey: ['microsoft-integration'],
    queryFn: () => apiFetch('/integrations/microsoft'),
    enabled: open,
  });

  const connect = useMutation({
    mutationFn: () => apiFetch<{ authorizationUrl: string }>('/integrations/microsoft/connect', { method: 'POST', body: JSON.stringify({ tenantId: tenantId.trim(), returnTo }) }),
    onSuccess: ({ authorizationUrl }) => { window.location.assign(authorizationUrl); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Connexion impossible'),
  });

  const configured = status?.configured === true;
  const redirectUri = `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'}/api/v1/integrations/microsoft/callback`;
  const ready = provider === 'microsoft' && status && configured;
  const included = hasFeature('directory.sync');
  const info = lockInfo('feature', 'directory.sync', entitlements?.effectivePlan ?? null);

  // The API refuses the connection to an offer without the directory sync (api: FeatureGuard); this is the explanation.
  if (!included) {
    return (
      <Modal open={open} onClose={onClose} title={info.title} description={info.requiredPlanName ? `Inclus dans l’offre ${info.requiredPlanName}` : undefined}>
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-400">{info.benefit} L’import par fichier CSV reste disponible avec votre offre.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/settings/organization/subscription#offres" onClick={onClose} className="inline-flex min-h-10 items-center rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-500">Comparer les offres</Link>
          <button type="button" onClick={onClose} className="min-h-10 rounded-full border border-slate-200 px-5 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300">Fermer</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      width="xl"
      title="Connecter votre annuaire"
      description="Importez vos collaborateurs depuis Microsoft 365, en quelques clics."
      footer={ready ? (
        <>
          <button type="button" onClick={onClose} disabled={connect.isPending} className="min-h-10 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800">Annuler</button>
          <button
            type="button"
            disabled={connect.isPending || !validTenant}
            onClick={() => connect.mutate()}
            title={!validTenant ? 'Saisissez l’identifiant de l’annuaire' : undefined}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-violet-600 dark:hover:bg-violet-500"
          >
            {connect.isPending ? <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <Cloud size={14} aria-hidden />}
            Se connecter avec Microsoft 365
          </button>
        </>
      ) : undefined}
    >
      <div className="space-y-5">
        <div role="tablist" aria-label="Fournisseur d’annuaire" className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-800/60">
          {PROVIDERS.map((p) => (
            <button key={p.key} type="button" role="tab" aria-selected={provider === p.key} disabled={!p.available} onClick={() => setProvider(p.key)} className={`flex min-h-9 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-violet-500 ${provider === p.key ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'} disabled:cursor-not-allowed disabled:opacity-60`}>
              {p.label}
              {!p.available && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">Bientôt</span>}
            </button>
          ))}
        </div>

        {provider === 'google' && <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">La connexion à Google Workspace sera disponible prochainement.</p>}

        {provider === 'microsoft' && isLoading && <div role="status" className="h-48 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none"><span className="sr-only">Chargement…</span></div>}

        {provider === 'microsoft' && status && !configured && <EntraSetupPanel redirectUri={redirectUri} />}

        {ready && (
          <>
            {status.connections.length > 0 && (
              <p className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs leading-5 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"><CheckCircle2 size={15} aria-hidden className="mt-0.5 shrink-0" />{status.connections.length} annuaire{status.connections.length > 1 ? 's' : ''} déjà relié{status.connections.length > 1 ? 's' : ''} : vous pouvez en ajouter un autre.</p>
            )}

            <ol className="grid gap-3 sm:grid-cols-3">
              {JOURNEY.map((step, index) => (
                <li key={step.title} className="flex items-start gap-2.5">
                  <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-50 text-[11px] font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">{index + 1}</span>
                  <div><p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{step.title}</p><p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-400">{step.text}</p></div>
                </li>
              ))}
            </ol>

            <div>
              <label htmlFor="tenant-id" className="text-xs font-semibold text-slate-600 dark:text-slate-400">Identifiant de l’annuaire (tenant ID)</label>
              <input
                id="tenant-id"
                data-autofocus
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value)}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={tenantId.length > 0 && !validTenant}
                aria-describedby="tenant-id-help"
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 aria-[invalid=true]:border-rose-400 dark:border-slate-800 dark:bg-slate-900"
              />
              <p id="tenant-id-help" className={`mt-1.5 text-xs ${tenantId.length > 0 && !validTenant ? 'text-rose-700 dark:text-rose-300' : 'text-slate-600 dark:text-slate-400'}`}>
                {tenantId.length > 0 && !validTenant
                  ? 'Ce format ne ressemble pas à un identifiant Microsoft.'
                  : <>Dans le portail Entra : <strong>Vue d’ensemble → ID de l’annuaire (tenant)</strong>.</>}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">Ce que Humely lit</p>
              <ul className="mt-2 space-y-2 text-xs leading-5 text-slate-600 dark:text-slate-400">
                <li className="flex gap-2"><UserCheck size={14} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-400" />Nom, adresse e-mail et état du compte.</li>
                <li className="flex gap-2"><Lock size={14} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-400" />Jamais e-mails, fichiers, messages, calendriers ni Teams.</li>
                <li className="flex gap-2"><ShieldCheck size={14} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-400" />Aucun mot de passe demandé ni conservé.</li>
              </ul>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400">Déconnexion possible à tout moment. Les collaborateurs importés restent dans Humely.</p>
          </>
        )}
      </div>
    </Modal>
  );
}
