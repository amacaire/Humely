import { CreditCard } from 'lucide-react';
import Link from 'next/link';
import { HttpError } from '../../lib/api';
import { tx, useT } from '../../lib/i18n';

/** The features the callers name, in French with their article: shown in the interface language. */
const KNOWN_FEATURES: readonly string[] = [tx('la Cyber League')];

/** The API's 402 SUBSCRIPTION_REQUIRED (trial over without an active subscription — api/src/modules/subscription-access.ts). */
export function isSubscriptionRequired(error: unknown): boolean {
  return error instanceof HttpError && error.status === 402;
}

/** Shown instead of a generic error when a paid feature is closed because the trial is over. */
export function SubscriptionRequiredNotice({ feature, canManage }: { feature: string; canManage: boolean }) {
  const t = useT();
  const featureLabel = KNOWN_FEATURES.includes(feature) ? t(feature) : feature;
  return (
    <div role="status" className="rounded-3xl border border-amber-200 bg-amber-50 p-8 text-center dark:border-amber-900 dark:bg-amber-950/30">
      <CreditCard size={24} aria-hidden className="mx-auto text-amber-600" />
      <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">{t('Votre période d’essai est terminée')}</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-600 dark:text-slate-400">{t('Ajoutez un moyen de paiement pour continuer à utiliser {feature}. Les données sont conservées : tout reprend dès l’abonnement actif.', { feature: featureLabel })}</p>
      {canManage && <Link href="/settings/organization/subscription" className="mt-4 inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800">{t('Voir l’abonnement')}</Link>}
    </div>
  );
}
