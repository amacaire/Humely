'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, Cloud, Loader2, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { tr, tx, useT } from '../../lib/i18n';
import { Modal } from '../ui/Modal';
import Link from 'next/link';
import { lockInfo, useEntitlements } from '../../lib/entitlements';
import { EntraSetupPanel } from './EntraSetupPanel';
import { GoogleSetupPanel } from './GoogleSetupPanel';
import { DIRECTORY_PROVIDERS, type DirectoryProvider } from './directory-providers';

type Status = { configured: boolean; connections: { id: string; tenantId: string; tenantName: string | null }[] };

const TENANT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Same rule as the API (google-oauth.ts isWorkspaceDomain), after the same normalisation. */
const normalizeDomain = (value: string) => value.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^@/, '').replace(/\/+$/, '');
const DOMAIN = /^(?=.{3,253}$)((?!-)[a-z0-9-]{1,63}(?<!-)\.)+(xn--[a-z0-9-]+|[a-z]{2,63})$/;

const PROVIDERS: DirectoryProvider[] = ['microsoft', 'google'];

const JOURNEY: Record<DirectoryProvider, { title: string; text: string }[]> = {
  microsoft: [
    { title: tx('Saisir l’identifiant'), text: tx('L’identifiant de votre annuaire Microsoft 365.') },
    { title: tx('Autoriser'), text: tx('Un administrateur accepte la lecture, une seule fois.') },
    { title: tx('Relier'), text: tx('Retour dans Humely, prêt à importer.') },
  ],
  google: [
    { title: tx('Saisir le domaine'), text: tx('Le domaine principal de votre Google Workspace.') },
    { title: tx('Autoriser'), text: tx('Un super administrateur Google accepte la lecture de l’annuaire.') },
    { title: tx('Relier'), text: tx('Retour dans Humely, prêt à importer.') },
  ],
};

/**
 * Connection flow for the organisation's directory: Microsoft 365 (the admin pastes the tenant id, then consents at Microsoft) or Google Workspace
 * (the admin types the primary domain, then a Workspace administrator authorises a read-only access at Google). Never a way to sign in to Humely.
 * `initialProvider` / `initialDomain` open it on a given directory, e.g. to renew a Google authorisation.
 */
export function DirectorySyncDialog({ open, onClose, returnTo, initialProvider = 'microsoft', initialDomain = '' }: { open: boolean; onClose: () => void; returnTo?: string; initialProvider?: DirectoryProvider; initialDomain?: string }) {
  const t = useT();
  const toast = useToast();
  const { hasFeature, data: entitlements } = useEntitlements();
  const [provider, setProvider] = useState<DirectoryProvider>(initialProvider);
  const [tenantId, setTenantId] = useState('');
  const [domain, setDomain] = useState(initialDomain);
  const info = DIRECTORY_PROVIDERS[provider];
  const validTenant = TENANT_ID.test(tenantId.trim());
  const validDomain = DOMAIN.test(normalizeDomain(domain));
  const valid = provider === 'microsoft' ? validTenant : validDomain;

  const microsoft = useQuery<Status>({ queryKey: DIRECTORY_PROVIDERS.microsoft.statusKey, queryFn: () => apiFetch(DIRECTORY_PROVIDERS.microsoft.apiBase), enabled: open && provider === 'microsoft' });
  const google = useQuery<Status>({ queryKey: DIRECTORY_PROVIDERS.google.statusKey, queryFn: () => apiFetch(DIRECTORY_PROVIDERS.google.apiBase), enabled: open && provider === 'google' });
  const { data: status, isLoading } = provider === 'microsoft' ? microsoft : google;

  const connect = useMutation({
    mutationFn: () => apiFetch<{ authorizationUrl: string }>(`${info.apiBase}/connect`, { method: 'POST', body: JSON.stringify(provider === 'microsoft' ? { tenantId: tenantId.trim(), returnTo } : { domain: normalizeDomain(domain), returnTo }) }),
    onSuccess: ({ authorizationUrl }) => { window.location.assign(authorizationUrl); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : tr('Connexion impossible')),
  });

  const configured = status?.configured === true;
  const apiOrigin = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
  const redirectUri = `${apiOrigin}/api/v1${info.apiBase}/callback`;
  const ready = Boolean(status && configured);
  const included = hasFeature('directory.sync');
  const lock = lockInfo('feature', 'directory.sync', entitlements?.effectivePlan ?? null);

  // The API refuses the connection to an offer without the directory sync (api: FeatureGuard); this is the explanation.
  if (!included) {
    return (
      <Modal open={open} onClose={onClose} title={lock.title} description={lock.requiredPlanName ? t('Inclus dans l’offre {plan}', { plan: lock.requiredPlanName }) : undefined}>
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-400">{lock.benefit} {t('L’import par fichier CSV reste disponible avec votre offre.')}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/settings/organization/subscription#offres" onClick={onClose} className="inline-flex min-h-10 items-center rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-500">{t('Comparer les offres')}</Link>
          <button type="button" onClick={onClose} className="min-h-10 rounded-full border border-slate-200 px-5 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300">{t('Fermer')}</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      width="xl"
      title={t('Connecter votre annuaire')}
      description={t('Importez vos collaborateurs depuis {provider}, en quelques clics. Cet accès sert uniquement à l’import : personne ne se connecte à Humely avec ce compte.', { provider: info.label })}
      footer={ready ? (
        <>
          <button type="button" onClick={onClose} disabled={connect.isPending} className="min-h-10 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800">{t('Annuler')}</button>
          <button
            type="button"
            disabled={connect.isPending || !valid}
            onClick={() => connect.mutate()}
            title={!valid ? (provider === 'microsoft' ? t('Saisissez l’identifiant de l’annuaire') : t('Saisissez le domaine de votre Google Workspace')) : undefined}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-violet-600 dark:hover:bg-violet-500"
          >
            {connect.isPending ? <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <Cloud size={14} aria-hidden />}
            {provider === 'microsoft' ? t('Se connecter avec Microsoft 365') : t('Autoriser avec Google Workspace')}
          </button>
        </>
      ) : undefined}
    >
      <div className="space-y-5">
        <div role="tablist" aria-label={t('Fournisseur d’annuaire')} className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-800/60">
          {PROVIDERS.map((key) => (
            <button key={key} type="button" role="tab" aria-selected={provider === key} onClick={() => setProvider(key)} className={`flex min-h-9 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-violet-500 ${provider === key ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}`}>
              {key === 'microsoft' ? 'Microsoft Entra ID' : 'Google Workspace'}
            </button>
          ))}
        </div>

        {isLoading && <div role="status" className="h-48 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none"><span className="sr-only">{t('Chargement…')}</span></div>}

        {status && !configured && (provider === 'microsoft' ? <EntraSetupPanel redirectUri={redirectUri} /> : <GoogleSetupPanel redirectUri={redirectUri} />)}

        {ready && status && (
          <>
            {status.connections.length > 0 && (
              <p className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs leading-5 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"><CheckCircle2 size={15} aria-hidden className="mt-0.5 shrink-0" />{provider === 'google' ? t('{count, plural, one {# annuaire {provider} déjà relié : vous pouvez en ajouter un autre, ou renouveler l’autorisation d’un annuaire existant en saisissant son domaine.} other {# annuaires {provider} déjà reliés : vous pouvez en ajouter un autre, ou renouveler l’autorisation d’un annuaire existant en saisissant son domaine.}}', { count: status.connections.length, provider: info.label }) : t('{count, plural, one {# annuaire {provider} déjà relié : vous pouvez en ajouter un autre.} other {# annuaires {provider} déjà reliés : vous pouvez en ajouter un autre.}}', { count: status.connections.length, provider: info.label })}</p>
            )}

            <ol className="grid gap-3 sm:grid-cols-3">
              {JOURNEY[provider].map((step, index) => (
                <li key={step.title} className="flex items-start gap-2.5">
                  <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-50 text-[11px] font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">{index + 1}</span>
                  <div><p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{t(step.title)}</p><p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-400">{t(step.text)}</p></div>
                </li>
              ))}
            </ol>

            {provider === 'microsoft' ? (
              <div>
                <label htmlFor="tenant-id" className="text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Identifiant de l’annuaire (tenant ID)')}</label>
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
                    ? t('Ce format ne ressemble pas à un identifiant Microsoft.')
                    : <>{t('Dans le portail Entra :')} <strong>{t('Vue d’ensemble → ID de l’annuaire (tenant)')}</strong>.</>}
                </p>
              </div>
            ) : (
              <div>
                <label htmlFor="workspace-domain" className="text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Domaine principal de votre Google Workspace')}</label>
                <input
                  id="workspace-domain"
                  data-autofocus
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  placeholder="entreprise.fr"
                  autoComplete="off"
                  spellCheck={false}
                  inputMode="url"
                  aria-invalid={domain.length > 0 && !validDomain}
                  aria-describedby="workspace-domain-help"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 aria-[invalid=true]:border-rose-400 dark:border-slate-800 dark:bg-slate-900"
                />
                <p id="workspace-domain-help" className={`mt-1.5 text-xs leading-5 ${domain.length > 0 && !validDomain ? 'text-rose-700 dark:text-rose-300' : 'text-slate-600 dark:text-slate-400'}`}>
                  {domain.length > 0 && !validDomain
                    ? t('Saisissez un nom de domaine, par exemple entreprise.fr.')
                    : <>{t('Dans la console d’administration Google :')} <strong>{t('Compte → Domaines → Gérer les domaines')}</strong>. {t('Google vous demandera de choisir un compte administrateur de ce domaine.')}</>}
                </p>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">{t('Ce que Humely lit')}</p>
              <ul className="mt-2 space-y-2 text-xs leading-5 text-slate-600 dark:text-slate-400">
                <li className="flex gap-2"><UserCheck size={14} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-400" />{t(info.reads)}</li>
                <li className="flex gap-2"><Lock size={14} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-400" />{t(info.neverReads)}</li>
                <li className="flex gap-2"><ShieldCheck size={14} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-400" />{provider === 'google' ? t('Aucun mot de passe demandé ni conservé. L’autorisation est chiffrée et retirée chez Google à la déconnexion.') : t('Aucun mot de passe demandé ni conservé.')}</li>
              </ul>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400">{t('Déconnexion possible à tout moment. Les collaborateurs importés restent dans Humely.')}</p>
          </>
        )}
      </div>
    </Modal>
  );
}
