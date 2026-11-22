'use client';

import Link from 'next/link';
import { Users } from 'lucide-react';
import { useEntitlements } from '../../lib/entitlements';
import { useAuth } from '../../lib/auth-context';
import { useT } from '../../lib/i18n';

/**
 * Shown where people are added when the subscription's collaborator cap is close or reached, so nobody discovers it by hitting an error. It states where the
 * organisation stands (billable of included) and the one thing to do; the server refuses any addition beyond the cap regardless.
 */
export function SeatLimitBanner() {
  const t = useT();
  const { data } = useEntitlements();
  const { user } = useAuth();
  const seats = data?.seats;
  if (!data?.hasAccess || !seats || seats.limit === null) return null;
  const atLimit = seats.available === 0;
  const nearLimit = !atLimit && (seats.usedPercent ?? 0) >= 90;
  if (!atLimit && !nearLimit) return null;
  const isOwner = user?.role === 'OWNER';
  return (
    <div role="status" className={`flex flex-wrap items-center gap-3 rounded-2xl border px-5 py-3.5 text-sm ${atLimit ? 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200' : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200'}`}>
      <Users size={17} aria-hidden className="shrink-0" />
      <p className="min-w-0 flex-1">
        {atLimit
          ? <><strong className="font-semibold">{t('Limite atteinte : {billable} collaborateurs sur {limit} inclus.', { billable: seats.billable, limit: seats.limit })}</strong> {t('Il n’est plus possible d’en ajouter ou d’en réactiver avant d’augmenter l’effectif.')}</>
          : <><strong className="font-semibold">{t('{billable} collaborateurs sur {limit} inclus.', { billable: seats.billable, limit: seats.limit })}</strong> {t('{count, plural, one {Il reste # place.} other {Il reste # places.}}', { count: seats.available ?? 0 })}</>}
        {!isOwner && ` ${t('Seul le propriétaire de l’organisation peut modifier l’abonnement.')}`}
      </p>
      {isOwner && <Link href="/settings/organization/subscription" className="shrink-0 font-semibold underline underline-offset-2">{t('Voir l’abonnement')}</Link>}
    </div>
  );
}
