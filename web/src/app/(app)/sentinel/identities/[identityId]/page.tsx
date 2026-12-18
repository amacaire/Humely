"use client";

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useSyncExternalStore } from 'react';
import { AccountHeader, AttributesSection, AuthActivityPanel, CorrelationPanel, FindingsSection, PrivilegesSection, TechnicalPanel } from '../../../../../components/sentinel/account-parts';
import { FindingDrawer } from '../../../../../components/sentinel/FindingDrawer';
import { cardClass, LoadError, Loading } from '../../../../../components/sentinel/ui';
import { apiFetch, HttpError } from '../../../../../lib/api';
import { shortDate, type IdentityDetail } from '../../../../../lib/sentinel';
import { LIST_RETURN_KEY, listReturn } from '../../../../../lib/sentinel-identities';

/** One retry, not three: an error after a few seconds beats a long skeleton. */
const ONE_RETRY = 1;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const noSubscription = () => () => {};
const storedReturn = () => { try { return window.sessionStorage.getItem(LIST_RETURN_KEY); } catch { return null; } };

function Skeleton() {
  return (
    <div role="status" aria-label="Chargement du compte" className="space-y-6">
      <div className={`${cardClass} h-48 animate-pulse motion-reduce:animate-none`} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]"><div className={`${cardClass} h-72 animate-pulse motion-reduce:animate-none`} /><div className={`${cardClass} h-72 animate-pulse motion-reduce:animate-none`} /></div>
    </div>
  );
}

/**
 * One account, as read in one directory: who it is, the findings on it and the evidence each rests on, the privileges it holds and how, its configuration,
 * sign-in posture and activity. Everything comes from GET /sentinel/identities/:id; the open finding lives in the address (?finding=).
 */
function AccountPage() {
  const { identityId } = useParams<{ identityId: string }>();
  const params = useSearchParams();
  const finding = params.get('finding');
  const openFinding = finding && UUID.test(finding) ? finding : null;
  const query = useQuery<IdentityDetail>({ queryKey: ['sentinel', 'identity', identityId], queryFn: () => apiFetch(`/sentinel/identities/${identityId}`), retry: (count, error) => count < ONE_RETRY && !(error instanceof HttpError && error.status === 404) });
  // Back to the list as it was left, filters included (stored by the list itself).
  const ret = listReturn(useSyncExternalStore(noSubscription, storedReturn, () => null));
  const setFinding = (id: string | null) => {
    const next = new URLSearchParams(window.location.search);
    if (id) next.set('finding', id); else next.delete('finding');
    const text = next.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${text ? `?${text}` : ''}${window.location.hash}`);
  };
  const a = query.data;
  const back = <Link href={ret.href} className="inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-violet-800 hover:underline dark:text-slate-300 dark:hover:text-violet-200"><ArrowLeft size={14} aria-hidden />{ret.label}</Link>;

  if (query.isLoading) return <div className="space-y-4">{back}<Skeleton /></div>;
  if (query.isError && query.error instanceof HttpError && query.error.status === 404) {
    return (
      <div className="space-y-4">{back}
        <div className={`${cardClass} px-6 py-12 text-center`}>
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Compte introuvable</p>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">Ce compte n’existe pas dans l’inventaire de votre organisation. Le lien est peut-être erroné.</p>
        </div>
      </div>
    );
  }
  if (query.isError || !a) return <div className="space-y-4">{back}<LoadError error={query.error} onRetry={() => void query.refetch()} /></div>;

  return (
    <div className="space-y-6">
      {back}
      <AccountHeader account={a} />
      {a.missingSince && <p role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">Ce compte n’est plus renvoyé par l’annuaire depuis le {shortDate(a.missingSince)} (supprimé, ou hors du périmètre lu). Ce qui suit est sa dernière image connue, conservée pour l’historique.</p>}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <FindingsSection account={a} onOpen={setFinding} />
          <PrivilegesSection account={a} />
          <AttributesSection account={a} />
        </div>
        <aside className="min-w-0 space-y-6" aria-label="Authentification, activité et détails techniques">
          <AuthActivityPanel account={a} />
          <TechnicalPanel account={a} />
          <CorrelationPanel account={a} />
        </aside>
      </div>
      <FindingDrawer findingId={openFinding} onClose={() => setFinding(null)} />
    </div>
  );
}

export default function SentinelIdentityPage() {
  return <Suspense fallback={<Loading />}><AccountPage /></Suspense>;
}
