"use client";

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, Check, Clock, CreditCard, ExternalLink, Loader2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, isStripeNotConfigured } from '../../../../../lib/api';
import { useToast } from '../../../../../lib/toast-context';
import { useAuth } from '../../../../../lib/auth-context';
import { SettingsPageHeader } from '../../../../../components/settings/SettingsPageHeader';
import { PRICING_PLANS, type BillingPeriod, type PlanId } from '../../../../../lib/pricing';

type BillingStatus = { configured: boolean; hasCustomer: boolean; status: string | null; plan: PlanId | null; billing: BillingPeriod | null; currentPeriodEnd: string | null; trialEndsAt: string | null; hasProductAccess: boolean };

const ACTIVE_STATUSES = new Set(['active', 'trialing']);
const STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  active: { label: 'Actif', tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  trialing: { label: 'Essai en cours', tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  past_due: { label: 'Paiement en retard', tone: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  unpaid: { label: 'Impayé', tone: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
  canceled: { label: 'Résilié', tone: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' },
  incomplete: { label: 'Paiement en attente', tone: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  incomplete_expired: { label: 'Paiement expiré', tone: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' },
  paused: { label: 'En pause', tone: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' },
};

function PlanPicker({ onSubscribe, pending }: { onSubscribe: (input: { plan: PlanId; employees: number; billing: BillingPeriod }) => void; pending: boolean }) {
  const [employees, setEmployees] = useState(25);
  const [billing, setBilling] = useState<BillingPeriod>('monthly');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <label className="flex items-center gap-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
          Collaborateurs
          <input type="number" min={1} max={10_000} value={employees} onChange={(e) => setEmployees(Math.max(1, Math.min(10_000, Number(e.target.value) || 1)))} className="h-10 w-24 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100 dark:focus:ring-violet-500/20" />
        </label>
        <div className="flex items-center gap-1 rounded-full border border-slate-200 dark:border-slate-800 p-1">
          {(['monthly', 'annual'] as const).map((b) => (
            <button key={b} type="button" onClick={() => setBilling(b)} className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${billing === b ? 'bg-violet-600 text-white' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'}`}>
              {b === 'monthly' ? 'Mensuel' : 'Annuel (2 mois offerts)'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {PRICING_PLANS.map((plan) => (
          <div key={plan.id} className={`rounded-2xl border p-6 ${plan.highlight ? 'border-violet-300 bg-violet-50/40 dark:bg-violet-500/5' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'}`}>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{plan.name}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{plan.tagline}</p>
            <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-400">
              {plan.includes.slice(0, 4).map((item) => (
                <li key={item} className="flex gap-2"><Check size={14} aria-hidden className="mt-0.5 shrink-0 text-violet-600" />{item}</li>
              ))}
            </ul>
            <button
              type="button"
              disabled={pending}
              onClick={() => onSubscribe({ plan: plan.id, employees, billing })}
              className={`mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold outline-none disabled:cursor-not-allowed disabled:opacity-60 ${plan.highlight ? 'bg-violet-600 text-white hover:bg-violet-500' : 'border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-violet-300 hover:text-violet-700'}`}
            >
              {pending ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <CreditCard size={15} aria-hidden />}
              S’abonner à {plan.name}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function OrganizationSubscriptionPage() {
  const toast = useToast();
  // Subscribing, changing plan, invoices and cancelling are the OWNER's (the API re-checks the role in the database on every call).
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const queryClient = useQueryClient();
  const params = useSearchParams();
  const checkoutResult = params.get('checkout');

  const { data: billingStatus, isLoading } = useQuery<BillingStatus>({ queryKey: ['billing', 'me'], queryFn: () => apiFetch('/billing/me') });

  // Checkout completes asynchronously (the webhook, not this redirect, is what actually confirms payment — see
  // billing.service.ts) — a short refetch window catches the normal case where it lands a second or two after
  // the browser does, instead of showing "no subscription yet" right after a successful payment.
  useEffect(() => {
    if (checkoutResult !== 'success') return;
    toast.success('Paiement reçu — activation en cours.');
    const attempts = [1500, 3000, 5000];
    const timers = attempts.map((ms) => setTimeout(() => void queryClient.invalidateQueries({ queryKey: ['billing', 'me'] }), ms));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fire once for this landing, not on every toast/queryClient identity change.
  }, [checkoutResult]);

  const checkout = useMutation({
    mutationFn: (input: { plan: PlanId; employees: number; billing: BillingPeriod }) => apiFetch<{ url: string }>('/billing/checkout', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: (result) => { window.location.href = result.url; },
    onError: (cause) => toast.error(isStripeNotConfigured(cause) ? 'La facturation en ligne n’est pas encore configurée.' : cause instanceof Error ? cause.message : 'Impossible de démarrer le paiement.'),
  });

  const portal = useMutation({
    mutationFn: () => apiFetch<{ url: string }>('/billing/portal', { method: 'POST' }),
    onSuccess: (result) => { window.location.href = result.url; },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Impossible d’ouvrir le portail de facturation.'),
  });

  const active = billingStatus && ACTIVE_STATUSES.has(billingStatus.status ?? '');
  const statusInfo = billingStatus?.status ? STATUS_LABEL[billingStatus.status] : null;

  // Frozen at mount, not read fresh at every render (an impure `Date.now()` call during render is a React
  // purity violation) — a page sitting open for days doesn't need the countdown to tick live.
  const [now] = useState(() => Date.now());
  // Only meaningful for an organization with no active/trialing Stripe subscription yet — once `active` is
  // true, trialEndsAt no longer matters (see api/src/modules/subscription-access.ts, the real enforcement).
  // `trialEndsAt` is null for every organization grandfathered in before this column existed — nothing to show.
  const trialEndsAt = !active && billingStatus?.trialEndsAt ? new Date(billingStatus.trialEndsAt) : null;
  const daysLeft = trialEndsAt ? Math.max(0, Math.ceil((trialEndsAt.getTime() - now) / (24 * 60 * 60 * 1000))) : null;

  return (
    <div className="space-y-6">
      <SettingsPageHeader title="Abonnement & facturation" description="Votre formule, le moyen de paiement et les factures de l’organisation." />

      {!isOwner && (
        <p role="note" className="rounded-xl bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">L’abonnement et la facturation sont réservés au propriétaire de l’organisation : vous pouvez les consulter, pas les modifier.</p>
      )}

      {trialEndsAt && (
        billingStatus?.hasProductAccess ? (
          <div className="flex items-center gap-3 rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 px-5 py-4 text-sm text-indigo-800 dark:text-indigo-200">
            <Clock size={18} aria-hidden className="shrink-0" />
            <p>Essai gratuit — {daysLeft === 0 ? 'dernier jour' : `encore ${daysLeft} jour${daysLeft! > 1 ? 's' : ''}`} avant qu’un abonnement actif soit nécessaire pour continuer à utiliser Simulation, Sensibilisation et Risques Humains.</p>
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-5 py-4 text-sm text-rose-800 dark:text-rose-200">
            <AlertTriangle size={18} aria-hidden className="shrink-0" />
            <p>Votre période d’essai est terminée. Choisissez une offre ci-dessous pour continuer à utiliser Humely.</p>
          </div>
        )
      )}

      {isLoading ? (
        <p className="text-sm text-slate-400 dark:text-slate-500">Chargement…</p>
      ) : !billingStatus?.configured ? (
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-6 py-14 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500"><CreditCard size={20} aria-hidden /></span>
          <p className="max-w-md text-sm text-slate-500 dark:text-slate-400">La facturation en ligne n’est pas encore activée côté serveur (clé Stripe manquante). Le mécanisme de paiement existe et fonctionne — il attend une configuration.</p>
        </section>
      ) : billingStatus.hasCustomer && billingStatus.status ? (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <p className="text-lg font-bold text-slate-900 dark:text-slate-100">{billingStatus.plan ? PRICING_PLANS.find((p) => p.id === billingStatus.plan)?.name ?? billingStatus.plan : 'Abonnement'}</p>
                {statusInfo && <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusInfo.tone}`}>{statusInfo.label}</span>}
              </div>
              {billingStatus.currentPeriodEnd && (
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {active ? 'Prochain renouvellement' : 'Fin de la période en cours'} : {new Date(billingStatus.currentPeriodEnd).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
                  {billingStatus.billing && ` · facturation ${billingStatus.billing === 'annual' ? 'annuelle' : 'mensuelle'}`}
                </p>
              )}
            </div>
            {isOwner && <button type="button" disabled={portal.isPending} onClick={() => portal.mutate()} className="inline-flex items-center gap-2 rounded-full border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200 outline-none hover:border-violet-300 hover:text-violet-700 disabled:cursor-not-allowed disabled:opacity-60">
              {portal.isPending ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <ExternalLink size={15} aria-hidden />}
              Gérer mon abonnement et mes factures
            </button>}
          </div>
          <p className="mt-4 text-xs text-slate-400 dark:text-slate-500">Moyen de paiement, factures, changement de formule et résiliation se gèrent depuis le portail Stripe sécurisé — jamais stocké par Humely.</p>
        </section>
      ) : (
        <>
          {isOwner && <PlanPicker onSubscribe={(input) => checkout.mutate(input)} pending={checkout.isPending} />}
          {isOwner && billingStatus.hasCustomer && (
            <button type="button" disabled={portal.isPending} onClick={() => portal.mutate()} className="inline-flex items-center gap-2 text-sm font-semibold text-violet-700 hover:underline disabled:opacity-60 dark:text-violet-300">
              <ExternalLink size={14} aria-hidden />Consulter mes factures et mon moyen de paiement
            </button>
          )}
          {!isOwner && <p className="text-sm text-slate-500 dark:text-slate-400">Aucun abonnement actif pour le moment. Le propriétaire de l’organisation peut choisir une formule.</p>}
        </>
      )}
    </div>
  );
}
