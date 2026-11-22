"use client";

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, ArrowRight, Check, Clock, CreditCard, ExternalLink, Info, Loader2, Minus, Users, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, isStripeNotConfigured, HttpError } from '../../../../../lib/api';
import { useToast } from '../../../../../lib/toast-context';
import { useAuth } from '../../../../../lib/auth-context';
import { SettingsPageHeader } from '../../../../../components/settings/SettingsPageHeader';
import { PRICING_PLANS, estimatePrice, ANNUAL_MONTHS_OFFERED, type BillingPeriod, type PlanId } from '../../../../../lib/pricing';
import { ENTITLEMENTS_KEY, useEntitlements } from '../../../../../lib/entitlements';
import { BETA_MODULES, FEATURES, MODULE_LABELS, PLAN_ENTITLEMENTS, PLAN_MARKETING } from '../../../../../lib/commercial/catalog';
import { IncludeMark } from '../../../../../components/marketing/IncludeMark';
import { currentLocale, tr, tx, useT } from '../../../../../lib/i18n';

type BillingStatus = {
  configured: boolean; hasCustomer: boolean; status: string | null; plan: PlanId | null; billing: BillingPeriod | null; currentPeriodEnd: string | null; trialEndsAt: string | null;
  hasProductAccess: boolean; phase: string; billingMode: string; cancelAtPeriodEnd: boolean; paidEmployees: number | null; catalogVersion: string | null; graceEndsAt: string | null;
  pendingChange: { plan: PlanId; employees: number | null; billing: BillingPeriod | null; effectiveAt: string | null } | null;
};
type ChangePreview = { preview: true; scheduled?: boolean; effectiveAt?: string | null; quote: { chargeCents: number; baseMonthlyCents: number; floorApplied: boolean }; amountDueNowCents: number; prorationBehavior: 'create_prorations' | 'none'; nextRenewalChargeCents: number };
type SeatImpact = { status: { billable: number; limit: number | null; available: number | null; overLimit: boolean; usedPercent: number | null }; impact: { targetEmployees: number; monthlyDeltaCents: number; chargeDeltaCents: number; toChargeCents: number; billing: BillingPeriod } | null };

const STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  active: { label: tx('Actif'), tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  trialing: { label: tx('Essai en cours'), tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  past_due: { label: tx('Paiement en retard'), tone: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  unpaid: { label: tx('Impayé'), tone: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
  canceled: { label: tx('Résilié'), tone: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' },
  incomplete: { label: tx('Paiement en attente'), tone: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  incomplete_expired: { label: tx('Paiement expiré'), tone: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' },
  paused: { label: tx('En pause'), tone: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' },
};

// Read at call time: every caller renders inside a component that re-renders when the language changes (useT).
const eur = (cents: number) => (cents / 100).toLocaleString(currentLocale(), { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const eur0 = (v: number) => v.toLocaleString(currentLocale(), { style: 'currency', currency: 'EUR', maximumFractionDigits: v % 1 === 0 ? 0 : 2 });
const day = (iso: string) => new Date(iso).toLocaleDateString(currentLocale(), { day: 'numeric', month: 'long', year: 'numeric' });
const card = 'rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6';

/** What changes between two plans, in words: what is gained and what would close. */
function planDiff(from: PlanId | null, to: PlanId) {
  const a = from ? PLAN_ENTITLEMENTS[from] : null;
  const b = PLAN_ENTITLEMENTS[to];
  if (!a) return { gained: [] as string[], lost: [] as string[] };
  // A module still in beta (Sentinel) is named as such: it is not sold as a finished function.
  const labelOf = (k: string, kind: 'm' | 'f') => (kind === 'm' ? `${MODULE_LABELS[k as keyof typeof MODULE_LABELS]}${(BETA_MODULES as readonly string[]).includes(k) ? tr(' (bêta)') : ''}` : FEATURES[k as keyof typeof FEATURES].label);
  return {
    gained: [...b.modules.filter((m) => !a.modules.includes(m)).map((m) => labelOf(m, 'm')), ...b.features.filter((f) => !a.features.includes(f)).map((f) => labelOf(f, 'f'))],
    lost: [...a.modules.filter((m) => !b.modules.includes(m)).map((m) => labelOf(m, 'm')), ...a.features.filter((f) => !b.features.includes(f)).map((f) => labelOf(f, 'f'))],
  };
}

/** `daysLeft` is the SERVER's count (entitlements.trialDaysLeft): never recomputed from the browser's clock. */
function StatusBanner({ status, daysLeft }: { status: BillingStatus; daysLeft: number | null }) {
  const t = useT();
  if (status.billingMode === 'PARTNER') {
    return <Banner tone="indigo" icon={<Info size={18} aria-hidden />}>{t('Votre abonnement est géré et facturé par votre prestataire. Les offres et les prix se règlent avec lui : il n’y a rien à payer ici.')}</Banner>;
  }
  if (status.billingMode === 'CONTRACT') {
    return <Banner tone="indigo" icon={<Info size={18} aria-hidden />}>{status.currentPeriodEnd ? t('Votre organisation est sous contrat Entreprise jusqu’au {date}.', { date: day(status.currentPeriodEnd) }) : t('Votre organisation est sous contrat Entreprise.')} {t('Pour toute modification, contactez l’équipe Humely.')}</Banner>;
  }
  if (status.phase === 'TRIAL' && daysLeft !== null) {
    return (
      <Banner tone="indigo" icon={<Clock size={18} aria-hidden />}>
        <strong className="font-semibold">{daysLeft === 0 ? t('Essai gratuit : dernier jour') : t('{count, plural, one {Essai gratuit : encore # jour} other {Essai gratuit : encore # jours}}', { count: daysLeft })}</strong> {t('(jusqu’au {date}). Toutes les fonctions sont ouvertes.', { date: day(status.trialEndsAt!) })}
        {' '}{t('Aucun paiement n’est déclenché automatiquement : sans abonnement, l’accès aux produits s’arrête à la fin de l’essai.')}
      </Banner>
    );
  }
  if (status.phase === 'READ_ONLY') return <Banner tone="amber" icon={<Info size={18} aria-hidden />}>{t('Votre essai est terminé : vos données restent consultables, mais rien ne peut être créé ni envoyé. Choisissez une offre ci-dessous pour continuer ; rien n’est supprimé.')}</Banner>;
  if (status.phase === 'EXPIRED') return <Banner tone="rose" icon={<AlertTriangle size={18} aria-hidden />}>{t('Votre période d’essai est terminée. Choisissez une offre ci-dessous pour continuer à utiliser Humely.')}</Banner>;
  if (status.phase === 'GRACE' && status.graceEndsAt) return <Banner tone="amber" icon={<AlertTriangle size={18} aria-hidden />}>{t('Le dernier paiement a échoué. Mettez à jour votre moyen de paiement avant le {date} pour éviter une interruption.', { date: day(status.graceEndsAt) })}</Banner>;
  if (status.status === 'past_due') return <Banner tone="amber" icon={<AlertTriangle size={18} aria-hidden />}>{t('Le dernier paiement a échoué : mettez à jour votre moyen de paiement depuis le portail de facturation.')}</Banner>;
  if (status.cancelAtPeriodEnd && status.currentPeriodEnd) return <Banner tone="amber" icon={<Info size={18} aria-hidden />}>{t('Votre abonnement se terminera le {date}. D’ici là, tout reste disponible ; vous pouvez annuler cette résiliation.', { date: day(status.currentPeriodEnd) })}</Banner>;
  return null;
}

function Banner({ tone, icon, children }: { tone: 'indigo' | 'rose' | 'amber'; icon: React.ReactNode; children: React.ReactNode }) {
  const tones = {
    indigo: 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200',
    rose: 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200',
    amber: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200',
  };
  return <div role="status" className={`flex items-start gap-3 rounded-2xl border px-5 py-4 text-sm leading-6 ${tones[tone]}`}><span className="mt-0.5 shrink-0">{icon}</span><p>{children}</p></div>;
}

function SeatsPanel({ isOwner, onRaise }: { isOwner: boolean; onRaise: (target: number) => void }) {
  const t = useT();
  const [add, setAdd] = useState(5);
  const { data } = useQuery<SeatImpact>({ queryKey: ['billing', 'seats', add], queryFn: () => apiFetch(`/billing/seats?add=${add}`), staleTime: 15_000 });
  if (!data) return null;
  const { status, impact } = data;
  const percent = status.usedPercent ?? 0;
  const tone = status.overLimit || percent >= 100 ? 'bg-rose-500' : percent >= 90 ? 'bg-amber-500' : 'bg-violet-500';
  return (
    <section aria-labelledby="seats-title" className={card}>
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"><Users size={17} aria-hidden /></span>
        <div>
          <h4 id="seats-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Collaborateurs')}</h4>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('Compte les collaborateurs actifs. Un collaborateur archivé, désactivé ou effacé n’est pas compté.')}</p>
        </div>
      </div>
      <dl className="mt-5 grid grid-cols-3 gap-4 text-center">
        <div><dd className="text-2xl font-bold text-slate-900 dark:text-slate-100">{status.billable}</dd><dt className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('facturables')}</dt></div>
        <div><dd className="text-2xl font-bold text-slate-900 dark:text-slate-100">{status.limit ?? '∞'}</dd><dt className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('inclus dans l’abonnement')}</dt></div>
        <div><dd className="text-2xl font-bold text-slate-900 dark:text-slate-100">{status.available ?? '∞'}</dd><dt className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('places disponibles')}</dt></div>
      </dl>
      {status.limit !== null && (
        <div className="mt-4" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={t('Places utilisées')}>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className={`h-full rounded-full ${tone}`} style={{ width: `${percent}%` }} /></div>
        </div>
      )}
      {status.limit !== null && status.available === 0 && <p className="mt-3 text-xs font-medium text-rose-700 dark:text-rose-300">{t('La limite est atteinte : il n’est plus possible d’ajouter ou de réactiver un collaborateur avant d’augmenter l’effectif.')}</p>}
      {impact && (
        <div className="mt-5 rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-800/50">
          <label className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-300">
            {t('Et si j’ajoutais')}
            <input type="number" min={1} max={5000} value={add} onChange={(e) => setAdd(Math.max(1, Math.min(5000, Number(e.target.value) || 1)))} className="h-9 w-20 rounded-lg border border-slate-200 bg-white px-2 text-center dark:border-slate-700 dark:bg-slate-900" aria-label={t('Nombre de collaborateurs à ajouter')} />
            {t('{count, plural, one {collaborateur ?} other {collaborateurs ?}}', { count: add })}
          </label>
          <p className="mt-2 text-slate-600 dark:text-slate-400">
            {impact.monthlyDeltaCents > 0
              ? <>{t('L’effectif passerait à')} <strong>{impact.targetEmployees}</strong> : <strong>{t('+{amount} par mois', { amount: eur(impact.monthlyDeltaCents) })}</strong> ({impact.billing === 'annual' ? t('soit {amount} de plus par an', { amount: eur(impact.chargeDeltaCents) }) : t('sur votre prochaine facture')}).</>
              : <>{t('Cela tient dans l’effectif déjà payé : aucun changement de prix.')}</>}
          </p>
          {isOwner && impact.monthlyDeltaCents > 0 && <button type="button" onClick={() => onRaise(impact.targetEmployees)} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-full border border-violet-300 px-4 text-sm font-semibold text-violet-700 hover:bg-violet-50 dark:border-violet-500/40 dark:text-violet-300 dark:hover:bg-violet-500/10">{t('Passer à {count} collaborateurs', { count: impact.targetEmployees })} <ArrowRight size={14} aria-hidden /></button>}
        </div>
      )}
    </section>
  );
}

function PlanPicker({ current, initialEmployees, minEmployees, onChoose, pending, mode }: { current: BillingStatus; initialEmployees: number; minEmployees: number; onChoose: (input: { plan: PlanId; employees: number; billing: BillingPeriod }) => void; pending: boolean; mode: 'subscribe' | 'change' }) {
  const t = useT();
  const [employees, setEmployees] = useState(Math.max(initialEmployees, minEmployees));
  const [billing, setBilling] = useState<BillingPeriod>(current.billing ?? 'monthly');
  const clamped = Math.max(minEmployees, employees);
  const belowMin = employees < minEmployees;

  return (
    <div id="offres" className="space-y-5 scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div>
          <label className="flex items-center gap-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
            {t('Collaborateurs')}
            <input type="number" min={minEmployees} max={10_000} value={employees} onChange={(e) => setEmployees(Math.max(1, Math.min(10_000, Number(e.target.value) || 1)))} className="h-10 w-24 rounded-lg border border-slate-200 bg-white px-2 text-center dark:border-slate-700 dark:bg-slate-950" />
          </label>
          {belowMin && <p role="alert" className="mt-1.5 text-xs text-amber-700 dark:text-amber-300">{t('{count, plural, one {Vous comptez déjà # collaborateur : l’abonnement doit en couvrir au moins autant.} other {Vous comptez déjà # collaborateurs : l’abonnement doit en couvrir au moins autant.}}', { count: minEmployees })}</p>}
        </div>
        <div className="flex items-center gap-1 rounded-full border border-slate-200 dark:border-slate-800 p-1" role="group" aria-label={t('Périodicité')}>
          {(['monthly', 'annual'] as const).map((b) => (
            <button key={b} type="button" aria-pressed={billing === b} onClick={() => setBilling(b)} className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${billing === b ? 'bg-violet-600 text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'}`}>
              {b === 'monthly' ? t('Mensuel') : t('Annuel ({count} mois offerts)', { count: ANNUAL_MONTHS_OFFERED })}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {PRICING_PLANS.map((plan) => {
          const estimate = estimatePrice(plan.id, clamped, billing);
          const isCurrent = mode === 'change' && current.plan === plan.id && current.billing === billing && current.paidEmployees === clamped;
          const diff = mode === 'change' ? planDiff(current.plan, plan.id) : { gained: [], lost: [] };
          return (
            <div key={plan.id} className={`flex flex-col rounded-2xl border p-6 ${plan.highlight ? 'border-violet-300 bg-violet-50/40 dark:bg-violet-500/5' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{plan.name}</p>
                {plan.highlight && <span className="rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">{t('Recommandée aux PME')}</span>}
              </div>
              <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{plan.tagline}</p>
              {estimate.quoteOnly ? (
                <>
                  <p className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">{t('Sur devis')}</p>
                  <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Au-delà de {count} collaborateurs, {plan} n’a plus de prix affiché.', { count: estimate.ceiling.toLocaleString(currentLocale()), plan: plan.name })}</p>
                </>
              ) : (
                <>
                  <p className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">{eur0(estimate.displayMonthly)}<span className="text-sm font-medium text-slate-500"> {t('/ mois')}</span></p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {t('{count, plural, one {HT · # collaborateur} other {HT · # collaborateurs}}', { count: clamped })}{estimate.minimumApplied ? ` · ${t('minimum mensuel de {amount} appliqué', { amount: eur0(plan.minimum) })}` : ''}
                    {billing === 'annual' ? ` · ${t('facturé {amount} par an', { amount: eur0(estimate.chargePerCycle) })}` : ''}
                  </p>
                </>
              )}
              {!estimate.quoteOnly && estimate.lines.length > 1 && (
                <ul className="mt-2 space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {estimate.lines.map((l) => <li key={l.from}>{l.from}–{l.to} : {l.count} × {eur0(l.perEmployee)}</li>)}
                </ul>
              )}
              <ul className="mt-4 flex-1 space-y-2 text-xs text-slate-600 dark:text-slate-400">
                {plan.includes.slice(0, 5).map((item) => <li key={item} className="flex gap-2"><IncludeMark item={item} size={14} />{item}</li>)}
              </ul>
              {mode === 'change' && (diff.gained.length > 0 || diff.lost.length > 0) && !isCurrent && (
                <div className="mt-4 space-y-1 rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
                  {diff.gained.length > 0 && <p className="text-emerald-700 dark:text-emerald-300"><strong className="font-semibold">{t('Vous gagnez :')}</strong> {diff.gained.join(', ')}</p>}
                  {diff.lost.length > 0 && <p className="text-amber-800 dark:text-amber-300"><strong className="font-semibold">{t('Vous perdez l’accès à :')}</strong> {diff.lost.join(', ')}</p>}
                </div>
              )}
              {estimate.quoteOnly ? (
                <a href="/contact?sujet=devis" className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:border-violet-300 dark:border-slate-700 dark:text-slate-200">{t('Demander un devis')} <ArrowRight size={14} aria-hidden /></a>
              ) : (
              <button
                type="button"
                disabled={pending || belowMin || isCurrent}
                onClick={() => onChoose({ plan: plan.id, employees: clamped, billing })}
                className={`mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-60 ${plan.highlight ? 'bg-indigo-600 text-white hover:bg-indigo-500' : 'border border-slate-300 text-slate-800 hover:border-violet-300 dark:border-slate-700 dark:text-slate-200'}`}
              >
                {pending ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <CreditCard size={15} aria-hidden />}
                {isCurrent ? t('Votre offre actuelle') : mode === 'change' ? t('Passer à {plan}', { plan: plan.name }) : t('S’abonner à {plan}', { plan: plan.name })}
              </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
        <div>
          <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Un effectif très important, plusieurs organisations, des conditions de contrat particulières ?')}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('Au-delà du prix affiché, l’offre Entreprise se construit avec l’équipe Humely.')}</p>
        </div>
        <a href="/contact?sujet=devis" className="inline-flex min-h-10 items-center gap-2 rounded-full border border-slate-300 px-5 text-sm font-semibold text-slate-800 hover:border-violet-300 hover:text-violet-700 dark:border-slate-700 dark:text-slate-200">{t('Demander un devis')} <ArrowRight size={14} aria-hidden /></a>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">{t('Prix en euros hors taxes. Le montant affiché est celui qui sera demandé au paiement ; la TVA applicable est ajoutée sur la page de paiement.')}</p>
    </div>
  );
}

function ChangeDialog({ target, onClose, onConfirm, pending }: { target: { plan: PlanId; employees: number; billing: BillingPeriod }; onClose: () => void; onConfirm: () => void; pending: boolean }) {
  const t = useT();
  const { data, isLoading, error } = useQuery<ChangePreview>({
    queryKey: ['billing', 'preview', target],
    queryFn: () => apiFetch('/billing/subscription', { method: 'POST', body: JSON.stringify({ ...target, preview: true }) }),
    staleTime: 0, gcTime: 0, retry: false,
  });
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="change-title" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4">
          <h4 id="change-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">{t('Confirmer le changement')}</h4>
          <button type="button" onClick={onClose} aria-label={t('Fermer')} className="rounded-full p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={18} aria-hidden /></button>
        </div>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{PLAN_MARKETING[target.plan].name} · {t('{count, plural, one {# collaborateur} other {# collaborateurs}}', { count: target.employees })} · {target.billing === 'annual' ? t('annuel') : t('mensuel')}</p>
        <div className="mt-4 min-h-24 rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-800/60">
          {isLoading ? <p className="flex items-center gap-2 text-slate-500"><Loader2 size={14} className="animate-spin" aria-hidden />{t('Calcul du montant exact…')}</p>
            : error ? <p role="alert" className="text-rose-700 dark:text-rose-300">{error instanceof Error ? error.message : t('Aperçu impossible.')}</p>
            : data && (
              <dl className="space-y-2">
                {data.scheduled && <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs leading-5 text-indigo-900 dark:bg-indigo-500/10 dark:text-indigo-200"><strong className="font-semibold">{data.effectiveAt ? t('Ce changement prend effet au renouvellement, le {date}.', { date: day(data.effectiveAt) }) : t('Ce changement prend effet au renouvellement.')}</strong> {t('Jusqu’alors, vous gardez votre offre actuelle et tout ce qu’elle inclut. Aucun avoir n’est émis pour la période déjà payée.')}</p>}
                <div className="flex justify-between gap-4"><dt className="text-slate-600 dark:text-slate-400">{t('À régler maintenant')}</dt><dd className="font-bold text-slate-900 dark:text-slate-100">{eur(data.amountDueNowCents)}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-slate-600 dark:text-slate-400">{t('Puis, à chaque renouvellement')}</dt><dd className="font-semibold text-slate-900 dark:text-slate-100">{t('{amount} HT', { amount: eur(data.nextRenewalChargeCents) })}</dd></div>
                <p className="pt-1 text-xs text-slate-500 dark:text-slate-400">{data.scheduled ? t('Le nouveau montant sera facturé à partir de ce renouvellement.') : data.prorationBehavior === 'create_prorations' ? t('Le montant à régler maintenant correspond au changement, au prorata de la période en cours : jamais une facturation rétroactive.') : t('Le changement s’applique dès maintenant.')} {t('Montants hors taxes.')}</p>
              </dl>
            )}
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className="min-h-10 rounded-full border border-slate-300 px-5 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300">{t('Annuler')}</button>
          <button type="button" onClick={onConfirm} disabled={pending || isLoading || Boolean(error)} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60">{pending && <Loader2 size={14} className="animate-spin" aria-hidden />}{t('Confirmer')}</button>
        </div>
      </div>
    </div>
  );
}

export default function OrganizationSubscriptionPage() {
  const t = useT();
  const toast = useToast();
  // Subscribing, changing the subscription, invoices and cancelling are the OWNER's (the API re-checks the role in the database on every call).
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const queryClient = useQueryClient();
  const params = useSearchParams();
  const checkoutResult = params.get('checkout');
  const { data: entitlements } = useEntitlements();

  const { data: billingStatus, isLoading } = useQuery<BillingStatus>({ queryKey: ['billing', 'me'], queryFn: () => apiFetch('/billing/me') });
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: ['billing'] }); void queryClient.invalidateQueries({ queryKey: ENTITLEMENTS_KEY }); };

  // Checkout completes asynchronously (the webhook, not this redirect, is what actually confirms payment): a short refetch window catches the normal case
  // where it lands a second or two after the browser does.
  useEffect(() => {
    if (checkoutResult !== 'success') return;
    toast.success(tr('Paiement reçu — activation en cours.'));
    const timers = [1500, 3000, 5000].map((ms) => setTimeout(refresh, ms));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fire once for this landing.
  }, [checkoutResult]);

  const checkout = useMutation({
    mutationFn: (input: { plan: PlanId; employees: number; billing: BillingPeriod }) => apiFetch<{ url: string }>('/billing/checkout', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: (result) => { window.location.href = result.url; },
    onError: (cause) => toast.error(isStripeNotConfigured(cause) ? tr('La facturation en ligne n’est pas encore configurée.') : cause instanceof Error ? cause.message : tr('Impossible de démarrer le paiement.')),
  });
  const [pendingChange, setPendingChange] = useState<{ plan: PlanId; employees: number; billing: BillingPeriod } | null>(null);
  const change = useMutation<{ scheduled?: boolean; effectiveAt?: string | null }, Error, { plan: PlanId; employees: number; billing: BillingPeriod }>({
    mutationFn: (input) => apiFetch<{ scheduled?: boolean; effectiveAt?: string | null }>('/billing/subscription', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: (result) => { toast.success(result?.scheduled ? (result.effectiveAt ? tr('Changement programmé pour le {date}.', { date: day(result.effectiveAt) }) : tr('Changement programmé pour le renouvellement.')) : tr('Abonnement mis à jour.')); setPendingChange(null); refresh(); },
    onError: (cause) => { toast.error(cause instanceof HttpError ? cause.message : tr('Le changement a échoué.')); setPendingChange(null); },
  });
  const portal = useMutation({
    mutationFn: () => apiFetch<{ url: string }>('/billing/portal', { method: 'POST' }),
    onSuccess: (result) => { window.location.href = result.url; },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : tr('Impossible d’ouvrir le portail de facturation.')),
  });
  const dropPending = useMutation({
    mutationFn: () => apiFetch('/billing/subscription/pending-change/cancel', { method: 'POST' }),
    onSuccess: () => { toast.success(tr('Changement annulé : votre offre actuelle continue.')); refresh(); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : tr('Action impossible.')),
  });
  const cancel = useMutation({
    mutationFn: (atPeriodEnd: boolean) => apiFetch('/billing/subscription/cancel', { method: 'POST', body: JSON.stringify({ atPeriodEnd }) }),
    onSuccess: (_r, atPeriodEnd) => { toast.success(atPeriodEnd ? tr('Résiliation programmée à la fin de la période.') : tr('Résiliation annulée.')); refresh(); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : tr('Action impossible.')),
  });

  const subscribed = Boolean(billingStatus && billingStatus.plan && ['active', 'trialing', 'past_due'].includes(billingStatus.status ?? '') && billingStatus.billingMode === 'DIRECT');
  const managedElsewhere = billingStatus?.billingMode === 'PARTNER' || billingStatus?.billingMode === 'CONTRACT';
  const statusInfo = billingStatus?.status ? STATUS_LABEL[billingStatus.status] : null;
  const billable = entitlements?.seats.billable ?? 1;
  const initialEmployees = useMemo(() => Math.max(billingStatus?.paidEmployees ?? 0, billable, 25), [billingStatus?.paidEmployees, billable]);

  return (
    <div className="space-y-6">
      <SettingsPageHeader title={t('Abonnement & facturation')} description={t('Votre offre, le nombre de collaborateurs, le moyen de paiement et les factures de l’organisation.')} />

      {!isOwner && <p role="note" className="rounded-xl bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{t('L’abonnement et la facturation sont réservés au propriétaire de l’organisation : vous pouvez les consulter, pas les modifier.')}</p>}

      {billingStatus && <StatusBanner status={billingStatus} daysLeft={entitlements?.trialDaysLeft ?? null} />}

      {billingStatus?.pendingChange && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 px-5 py-4 text-sm leading-6 text-indigo-900 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200">
          <Info size={18} aria-hidden className="shrink-0" />
          <p className="min-w-0 flex-1">
            <strong className="font-semibold">{billingStatus.pendingChange.effectiveAt ? t('Changement programmé pour le {date} :', { date: day(billingStatus.pendingChange.effectiveAt) }) : t('Changement programmé :')}</strong>{' '}
            {PLAN_MARKETING[billingStatus.pendingChange.plan].name}{billingStatus.pendingChange.employees ? ` · ${t('{count, plural, one {# collaborateur} other {# collaborateurs}}', { count: billingStatus.pendingChange.employees })}` : ''}{billingStatus.pendingChange.billing ? ` · ${billingStatus.pendingChange.billing === 'annual' ? t('annuel') : t('mensuel')}` : ''}.
            {' '}{t('Jusqu’à cette date, vous gardez votre offre actuelle et tout ce qui est inclus.')}
          </p>
          {isOwner && <button type="button" onClick={() => dropPending.mutate()} disabled={dropPending.isPending} className="shrink-0 rounded-full border border-indigo-300 px-4 py-1.5 text-xs font-semibold hover:bg-indigo-100 disabled:opacity-60 dark:border-indigo-500/40 dark:hover:bg-indigo-500/20">{t('Annuler ce changement')}</button>}
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-slate-400 dark:text-slate-500">{t('Chargement…')}</p>
      ) : !billingStatus?.configured ? (
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-6 py-14 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500"><CreditCard size={20} aria-hidden /></span>
          <p className="max-w-md text-sm text-slate-500 dark:text-slate-400">{t('La facturation en ligne n’est pas encore activée sur ce serveur. Le mécanisme de paiement est en place : il s’active dès que les clés du prestataire de paiement sont configurées.')}</p>
        </section>
      ) : (
        <>
          {subscribed && billingStatus && (
            <section className={card}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-lg font-bold text-slate-900 dark:text-slate-100">{billingStatus.plan ? PLAN_MARKETING[billingStatus.plan].name : t('Abonnement')}</p>
                    {statusInfo && <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusInfo.tone}`}>{t(statusInfo.label)}</span>}
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {billingStatus.paidEmployees ? t('{count, plural, one {# collaborateur} other {# collaborateurs}}', { count: billingStatus.paidEmployees }) : ''}
                    {billingStatus.billing ? ` · ${billingStatus.billing === 'annual' ? t('facturation annuelle') : t('facturation mensuelle')}` : ''}
                    {billingStatus.currentPeriodEnd ? ` · ${billingStatus.cancelAtPeriodEnd ? t('se termine le {date}', { date: day(billingStatus.currentPeriodEnd) }) : t('prochain renouvellement {date}', { date: day(billingStatus.currentPeriodEnd) })}` : ''}
                  </p>
                </div>
                {isOwner && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={portal.isPending} onClick={() => portal.mutate()} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:border-violet-300 disabled:opacity-60 dark:border-slate-700 dark:text-slate-300">
                      {portal.isPending ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <ExternalLink size={15} aria-hidden />}{t('Moyen de paiement et factures')}
                    </button>
                    {billingStatus.cancelAtPeriodEnd
                      ? <button type="button" disabled={cancel.isPending} onClick={() => cancel.mutate(false)} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:border-violet-300 dark:border-slate-700 dark:text-slate-300">{t('Annuler la résiliation')}</button>
                      : <button type="button" disabled={cancel.isPending} onClick={() => { if (window.confirm(t('Résilier à la fin de la période payée ? Tout reste disponible jusque-là.'))) cancel.mutate(true); }} className="inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold text-slate-600 hover:text-rose-700 dark:text-slate-400"><Minus size={14} aria-hidden />{t('Résilier à la fin de la période')}</button>}
                  </div>
                )}
              </div>
            </section>
          )}

          {!managedElsewhere && <SeatsPanel isOwner={isOwner && subscribed} onRaise={(target) => billingStatus?.plan && setPendingChange({ plan: billingStatus.plan, employees: target, billing: billingStatus.billing ?? 'monthly' })} />}

          {!managedElsewhere && isOwner && billingStatus && (
            <>
              <h4 className="pt-2 text-sm font-bold text-slate-900 dark:text-slate-100">{subscribed ? t('Changer d’offre, d’effectif ou de périodicité') : t('Choisir une offre')}</h4>
              <PlanPicker
                current={billingStatus}
                initialEmployees={initialEmployees}
                minEmployees={Math.max(1, billable)}
                mode={subscribed ? 'change' : 'subscribe'}
                pending={checkout.isPending}
                onChoose={(input) => (subscribed ? setPendingChange(input) : checkout.mutate(input))}
              />
            </>
          )}
          {!managedElsewhere && !isOwner && !subscribed && <p className="text-sm text-slate-500 dark:text-slate-400">{t('Aucun abonnement actif pour le moment. Le propriétaire de l’organisation peut choisir une offre.')}</p>}
          {!managedElsewhere && !subscribed && isOwner && billingStatus?.hasCustomer && (
            <button type="button" disabled={portal.isPending} onClick={() => portal.mutate()} className="inline-flex items-center gap-2 text-sm font-semibold text-violet-700 hover:underline disabled:opacity-60 dark:text-violet-300"><ExternalLink size={14} aria-hidden />{t('Consulter mes factures et mon moyen de paiement')}</button>
          )}
          <p className="text-xs text-slate-400 dark:text-slate-500">{t('Le moyen de paiement n’est jamais stocké par Humely : il est géré par le prestataire de paiement sécurisé.')} <Link href="/rgpd" className="underline">{t('Politique de confidentialité')}</Link>.</p>
        </>
      )}

      {pendingChange && <ChangeDialog target={pendingChange} onClose={() => setPendingChange(null)} onConfirm={() => change.mutate(pendingChange)} pending={change.isPending} />}
    </div>
  );
}
