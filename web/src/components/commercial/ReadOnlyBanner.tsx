'use client';

import Link from 'next/link';
import { Eye } from 'lucide-react';
import { useEntitlements } from '../../lib/entitlements';
import { useAuth } from '../../lib/auth-context';
import { useLocale, useT } from '../../lib/i18n';

const day = (iso: string, locale: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * After the trial, without a subscription, the data stays consultable for 30 days: reports can be read and exported, nothing can be created, launched or sent.
 * Said once, at the top of every page, with the date and the one way out. The server refuses the writes regardless (api: READ_ONLY).
 */
export function ReadOnlyBanner() {
  const t = useT();
  const locale = useLocale();
  const { data } = useEntitlements();
  const { user } = useAuth();
  if (!data || data.phase !== 'READ_ONLY') return null;
  const isOwner = user?.role === 'OWNER';
  return (
    <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 md:px-8 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
      <div className="mx-auto flex max-w-[1450px] flex-wrap items-center gap-x-4 gap-y-2">
        <Eye size={17} aria-hidden className="shrink-0" />
        <p className="min-w-0 flex-1">
          <strong className="font-semibold">{data.readOnlyEndsAt ? t('Votre essai est terminé : vos données restent consultables jusqu’au {date}.', { date: day(data.readOnlyEndsAt, locale) }) : t('Votre essai est terminé : vos données restent consultables.')}</strong>{' '}
          {t('Vous pouvez lire et exporter vos résultats ; créer, lancer ou envoyer demande une offre. Rien n’est supprimé.')}
        </p>
        {isOwner
          ? <Link href="/settings/organization/subscription#offres" className="shrink-0 rounded-full bg-amber-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 dark:bg-amber-200 dark:text-amber-950">{t('Choisir une offre')}</Link>
          : <span className="shrink-0 text-xs">{t('Seul le propriétaire peut choisir une offre.')}</span>}
      </div>
    </div>
  );
}
