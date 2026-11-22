"use client";

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useT } from '../../../../../lib/i18n';

/** "Facturation" used to be a page of its own, for one button (the Stripe portal). It now lives with the subscription — one place for
 * "what I pay for and how" — so the old address (bookmarks, e-mails) goes there. */
export default function OrganizationBillingRedirect() {
  const router = useRouter();
  const t = useT();
  useEffect(() => { router.replace('/settings/organization/subscription'); }, [router]);
  return <p className="text-sm text-slate-400 dark:text-slate-500">{t('Redirection vers Abonnement & facturation…')}</p>;
}
