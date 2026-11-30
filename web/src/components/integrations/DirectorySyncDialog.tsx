'use client';

import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowRight, Building2, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { lockInfo, useEntitlements } from '../../lib/entitlements';
import { tr, useT } from '../../lib/i18n';
import { checkDomain, checkTenantId, journeyStatuses, type DirectoryReturn } from '../../lib/directory-connect';
import { Modal } from '../ui/Modal';
import { ConnectJourney } from './ConnectJourney';
import { DirectoryConnectResult } from './DirectoryConnectResult';
import { DirectoryIdentifierField } from './DirectoryIdentifierField';
import { DirectoryProviderChoice, type Availability } from './DirectoryProviderChoice';
import { DirectoryTrustPanel } from './DirectoryTrustPanel';
import { ProviderUnavailable } from './ProviderUnavailable';
import { ServerSetupChecklist, type OperatorSetup } from './ServerSetupChecklist';
import { DIRECTORY_PROVIDERS, type DirectoryProvider } from './directory-providers';

type Status = { configured: boolean; connections: { id: string; tenantId: string; tenantName: string | null }[]; /** Platform administrators only (api: status). */ setup?: OperatorSetup };

const OTHER: Record<DirectoryProvider, DirectoryProvider> = { microsoft: 'google', google: 'microsoft' };

/**
 * Connection flow for the organisation's directory: Microsoft 365 (the admin pastes the tenant id, then consents at Microsoft) or Google Workspace
 * (the admin types the primary domain, then a Workspace administrator authorises a read-only access at Google). Never a way to sign in to Humely.
 *
 * One screen, in the order a person decides: which directory → what to give and what happens next → what is authorised. A provider the server has
 * not activated says so (and, for the Humely team only, shows the setup checklist) instead of offering a button that cannot work.
 * `initialProvider` / `initialDomain` open it on a given directory, e.g. to renew a Google authorisation; `initialResult` opens it on the outcome of
 * a return from the provider (employees page); `onChooseUsers` is what « Choisir les collaborateurs » does after a success.
 */
export function DirectorySyncDialog({ open, onClose, returnTo, initialProvider = 'microsoft', initialDomain = '', initialResult = null, onChooseUsers }: { open: boolean; onClose: () => void; returnTo?: string; initialProvider?: DirectoryProvider; initialDomain?: string; initialResult?: DirectoryReturn | null; onChooseUsers?: () => void }) {
  const t = useT();
  const { user } = useAuth();
  const { hasFeature, data: entitlements } = useEntitlements();
  const [provider, setProvider] = useState<DirectoryProvider>(initialResult?.provider ?? initialProvider);
  const [result, setResult] = useState<DirectoryReturn | null>(initialResult);
  const [tenantId, setTenantId] = useState('');
  const [domain, setDomain] = useState(initialDomain);
  const [submitted, setSubmitted] = useState<Record<DirectoryProvider, boolean>>({ microsoft: false, google: false });
  const [left, setLeft] = useState<Record<DirectoryProvider, boolean>>({ microsoft: false, google: false });
  const [connectError, setConnectError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const included = hasFeature('directory.sync');
  const lock = lockInfo('feature', 'directory.sync', entitlements?.effectivePlan ?? null);
  const operator = Boolean(user?.isPlatformAdmin);
  const info = DIRECTORY_PROVIDERS[provider];

  // Both directories are read at once: the availability of each is shown on its own card, before anything is chosen.
  const microsoft = useQuery<Status>({ queryKey: DIRECTORY_PROVIDERS.microsoft.statusKey, queryFn: () => apiFetch(DIRECTORY_PROVIDERS.microsoft.apiBase), enabled: open && included });
  const google = useQuery<Status>({ queryKey: DIRECTORY_PROVIDERS.google.statusKey, queryFn: () => apiFetch(DIRECTORY_PROVIDERS.google.apiBase), enabled: open && included });
  const queries = { microsoft, google };
  const current = queries[provider];
  const status = current.data;
  const availability: Record<DirectoryProvider, Availability> = {
    microsoft: microsoft.data ? (microsoft.data.configured ? 'ready' : 'unavailable') : 'loading',
    google: google.data ? (google.data.configured ? 'ready' : 'unavailable') : 'loading',
  };

  const tenantCheck = checkTenantId(tenantId);
  const domainCheck = checkDomain(domain);
  const identifierValid = provider === 'microsoft' ? tenantCheck.state === 'valid' : domainCheck.state === 'valid';

  const connect = useMutation({
    mutationFn: () => {
      const identifier = provider === 'microsoft' ? { tenantId: tenantCheck.state === 'valid' ? tenantCheck.value : tenantId.trim() } : { domain: domainCheck.state === 'valid' ? domainCheck.value : domain.trim() };
      return apiFetch<{ authorizationUrl: string }>(`${info.apiBase}/connect`, { method: 'POST', body: JSON.stringify({ ...identifier, returnTo }) });
    },
    onSuccess: ({ authorizationUrl }) => { setRedirecting(true); window.location.assign(authorizationUrl); },
    onError: (cause) => setConnectError(cause instanceof Error && cause.message ? cause.message : tr('Connexion impossible')),
  });

  // Coming back with the browser's Back button from the provider restores this page as it was: the button must not stay stuck on « Redirection… ».
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => { if (event.persisted) setRedirecting(false); };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);

  function choose(next: DirectoryProvider) {
    if (redirecting || connect.isPending) return;
    setProvider(next);
    setConnectError(null);
  }

  function submit() {
    if (redirecting || connect.isPending) return;
    setSubmitted((value) => ({ ...value, [provider]: true }));
    setConnectError(null);
    if (!identifierValid) { inputRef.current?.focus(); return; }
    connect.mutate();
  }

  // The API refuses the connection to an offer without the directory sync (api: FeatureGuard); this is the explanation.
  if (!included && !result) {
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

  const title = t('Connecter votre annuaire');
  const icon = <Building2 size={20} />;
  const busy = redirecting || connect.isPending;
  const brand = provider === 'microsoft' ? 'Microsoft' : 'Google';

  // The outcome of a return from the provider replaces the form.
  if (result) {
    const connections = [...(microsoft.data?.connections ?? []), ...(google.data?.connections ?? [])];
    return (
      <Modal open={open} onClose={onClose} width="lg" variant="form" icon={icon} title={title}>
        <DirectoryConnectResult
          result={result}
          canChoose={connections.length > 0 && onChooseUsers !== undefined}
          onChooseUsers={() => { onClose(); onChooseUsers?.(); }}
          onRetry={() => { setProvider(result.provider); setResult(null); setConnectError(null); }}
          onClose={onClose}
        />
      </Modal>
    );
  }

  const ready = Boolean(status && status.configured);
  const unavailable = Boolean(status && !status.configured);
  const fallbackRedirect = `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'}/api/v1${info.apiBase}/callback`;
  const autoFocus = typeof window !== 'undefined' && window.matchMedia('(min-width: 640px)').matches;

  return (
    <Modal
      open={open}
      onClose={onClose}
      width="wide"
      variant="form"
      icon={icon}
      title={title}
      description={t('Retrouvez automatiquement vos collaborateurs dans Humely en connectant l’annuaire de votre entreprise.')}
      footer={(
        <>
          <p className="hidden max-w-sm items-start gap-2 text-xs leading-5 text-slate-600 dark:text-slate-400 sm:flex">
            {ready && <><ShieldCheck size={15} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-400" />{t('Vous serez redirigé vers {provider} pour autoriser l’accès.', { provider: brand })}</>}
          </p>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <button type="button" onClick={onClose} disabled={busy} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 max-sm:flex-none dark:border-slate-700 dark:bg-transparent dark:text-slate-200 dark:hover:bg-slate-800">{ready ? t('Annuler') : t('Fermer')}</button>
            {ready && (
              <button type="button" onClick={submit} disabled={busy} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-80 whitespace-nowrap max-sm:flex-1 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-900">
                {busy ? <><Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden />{t('Redirection vers {provider}…', { provider: brand })}</> : <>{t('Continuer vers {provider}', { provider: brand })}<ArrowRight size={15} aria-hidden /></>}
              </button>
            )}
          </div>
        </>
      )}
    >
      <div className="space-y-6 lg:min-h-[430px]">
        <DirectoryProviderChoice value={provider} onChange={choose} availability={availability} disabled={busy} autoFocusSelected={!autoFocus} />

        {current.isLoading && <div role="status" className="h-56 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">{t('Chargement…')}</span></div>}

        {current.isError && !status && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl bg-rose-50 p-4 text-sm text-rose-900 dark:bg-rose-500/10 dark:text-rose-200">
            <AlertCircle size={18} aria-hidden className="shrink-0" />
            <p className="min-w-0 flex-1">{t('Impossible de vérifier la disponibilité de cette connexion. Vérifiez votre connexion internet, puis réessayez.')}</p>
            <button type="button" onClick={() => void current.refetch()} className="min-h-10 rounded-lg border border-rose-300 px-4 text-sm font-semibold outline-none hover:bg-rose-100 focus-visible:ring-2 focus-visible:ring-rose-500 dark:border-rose-500/40 dark:hover:bg-rose-500/20">{t('Réessayer')}</button>
          </div>
        )}

        {unavailable && status && (
          <div key={`${provider}-off`} className="pt-fade space-y-6">
            <ProviderUnavailable provider={provider} alternative={availability[OTHER[provider]] === 'ready' ? OTHER[provider] : null} onUseAlternative={() => choose(OTHER[provider])} onClose={onClose} />
            {operator && <ServerSetupChecklist provider={provider} setup={status.setup ?? { redirectUri: fallbackRedirect }} />}
          </div>
        )}

        {ready && status && (
          <div key={provider} className="pt-fade grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8">
            <div className="min-w-0 space-y-6">
              {status.connections.length > 0 && (
                <p className="flex items-start gap-2.5 rounded-xl bg-emerald-50 p-3.5 text-[13px] leading-5 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200"><CheckCircle2 size={16} aria-hidden className="mt-0.5 shrink-0" />{provider === 'google' ? t('{count, plural, one {# annuaire {provider} déjà relié : vous pouvez en ajouter un autre, ou renouveler l’autorisation d’un annuaire existant en saisissant son domaine.} other {# annuaires {provider} déjà reliés : vous pouvez en ajouter un autre, ou renouveler l’autorisation d’un annuaire existant en saisissant son domaine.}}', { count: status.connections.length, provider: info.label }) : t('{count, plural, one {# annuaire {provider} déjà relié : vous pouvez en ajouter un autre.} other {# annuaires {provider} déjà reliés : vous pouvez en ajouter un autre.}}', { count: status.connections.length, provider: info.label })}</p>
              )}

              <ConnectJourney provider={provider} statuses={journeyStatuses({ identifierValid })} redirecting={busy} />

              <DirectoryIdentifierField
                provider={provider}
                value={provider === 'microsoft' ? tenantId : domain}
                onChange={(next) => { if (provider === 'microsoft') setTenantId(next); else setDomain(next); setConnectError(null); }}
                tenantCheck={tenantCheck}
                domainCheck={domainCheck}
                showErrors={submitted[provider] || left[provider]}
                disabled={busy}
                onSubmit={submit}
                autoFocus={autoFocus}
                inputRef={inputRef}
                onLeave={() => setLeft((value) => ({ ...value, [provider]: true }))}
                attempted={submitted[provider]}
              />

              {connectError && (
                <p role="alert" className="flex items-start gap-2.5 rounded-xl bg-rose-50 p-3.5 text-[13px] font-medium leading-5 text-rose-900 dark:bg-rose-500/10 dark:text-rose-200"><AlertCircle size={16} aria-hidden className="mt-0.5 shrink-0" />{connectError}</p>
              )}
            </div>

            <DirectoryTrustPanel provider={provider} />
          </div>
        )}
        <span className="sr-only" role="status">{busy ? t('Redirection vers {provider} en cours', { provider: brand }) : ''}</span>
      </div>
    </Modal>
  );
}
