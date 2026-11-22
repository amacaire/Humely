'use client';

import Link from 'next/link';
import { ArrowRight, Check, Lock } from 'lucide-react';
import { lockInfo, useEntitlements } from '../../lib/entitlements';
import type { Feature, ProductModule } from '../../lib/commercial/catalog';
import { useAuth } from '../../lib/auth-context';
import { useT } from '../../lib/i18n';

type Props = { module?: ProductModule; feature?: Feature };

/**
 * What a person sees where their offer does not include something. Not an error and not a pop-up: a calm page that says what the thing is for, which offer has it,
 * and where to compare offers. Only an owner can change the subscription, so everyone else is told whom to ask. The server refuses the underlying calls
 * regardless (api/src/commercial): this is the explanation, never the protection.
 */
export function FeatureLocked({ module, feature }: Props) {
  const t = useT();
  const { data } = useEntitlements();
  const { user } = useAuth();
  const info = module ? lockInfo('module', module, data?.effectivePlan ?? null) : lockInfo('feature', feature!, data?.effectivePlan ?? null);
  const isOwner = user?.role === 'OWNER';
  return (
    <div className="mx-auto max-w-2xl py-10">
      <div className="rounded-3xl border border-violet-100 bg-gradient-to-br from-violet-50 via-white to-indigo-50/60 p-8 shadow-sm dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 sm:p-10">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"><Lock size={19} aria-hidden /></span>
        <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-violet-700 dark:text-violet-300">{info.requiredPlanName ? t('Inclus dans l’offre {plan}', { plan: info.requiredPlanName }) : t('Non inclus dans votre offre')}</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{info.title}</h1>
        {info.benefit && <p className="mt-3 text-base leading-7 text-slate-600 dark:text-slate-400">{info.benefit}</p>}
        {info.points.length > 0 && (
          <ul className="mt-6 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
            {info.points.map((p) => <li key={p} className="flex gap-2.5"><Check size={16} aria-hidden className="mt-0.5 shrink-0 text-violet-600" />{p}</li>)}
          </ul>
        )}
        <p className="mt-6 text-sm text-slate-600 dark:text-slate-400">
          {info.currentPlanName ? `${t('Votre offre actuelle : {plan}.', { plan: info.currentPlanName })} ` : ''}
          {isOwner ? t('Vous pouvez changer d’offre à tout moment ; l’effet est immédiat.') : t('Seul le propriétaire de l’organisation peut changer d’offre : transmettez-lui cette page.')}
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="/settings/organization/subscription#offres" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-indigo-600 px-6 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">
            {t('Comparer les offres')} <ArrowRight size={15} aria-hidden />
          </Link>
          <Link href="/dashboard" className="inline-flex min-h-11 items-center justify-center rounded-full border border-slate-300 px-6 text-sm font-semibold text-slate-700 hover:border-violet-300 hover:text-violet-700 dark:border-slate-700 dark:text-slate-300">{t('Retour au tableau de bord')}</Link>
        </div>
      </div>
    </div>
  );
}

/** Wraps a whole section: shows the page when the offer includes it (or while the answer is loading), the explanation otherwise. */
export function EntitlementGate({ module, feature, children }: Props & { children: React.ReactNode }) {
  const { isLoading, hasModule, hasFeature, data } = useEntitlements();
  if (isLoading || !data) return <>{children}</>;
  // An organisation with no access at all (trial over) is handled by the existing "subscription required" screens, not by a plan explanation.
  if (!data.hasAccess) return <>{children}</>;
  const included = module ? hasModule(module) : hasFeature(feature!);
  return included ? <>{children}</> : <FeatureLocked module={module} feature={feature} />;
}
