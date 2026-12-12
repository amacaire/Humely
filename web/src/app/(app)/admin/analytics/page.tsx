"use client";

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, Link2, MousePointerClick, UserPlus, Wand2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';

type EventName = 'page_view' | 'pricing_cta_clicked' | 'pricing_advisor_completed' | 'signup_submitted' | 'signup_succeeded' | 'signup_failed' | 'studio_demo_used' | 'studio_demo_cta_clicked' | 'simulation_tour_started' | 'simulation_tour_finished' | 'simulation_tour_cta_clicked';
type Summary = {
  rangeDays: number;
  totalsByEvent: { name: EventName; count: number }[];
  topPaths: { path: string; count: number }[];
  topReferrers: { referrer: string; count: number }[];
  pricingCtaByPlan: { plan: string; count: number }[];
  signupFunnel: { submitted: number; succeeded: number; failed: number; conversionRate: number | null };
};

const RANGE_OPTIONS = [7, 30, 90];

function KpiCard({ icon: Icon, label, value, hint }: { icon: React.ElementType; label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300"><Icon size={17} aria-hidden /></span>
      <p className="mt-3 text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{value}</p>
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      {hint && <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">{hint}</p>}
    </div>
  );
}

function BreakdownTable({ title, rows, labelHeader }: { title: string; rows: { label: string; count: number }[]; labelHeader: string }) {
  const total = rows.reduce((n, r) => n + r.count, 0) || 1;
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</p>
      {rows.length === 0 ? (
        <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">Aucune donnée sur cette période.</p>
      ) : (
        <table className="mt-3 w-full text-left text-xs">
          <thead className="text-[10px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">
            <tr><th className="pb-2">{labelHeader}</th><th className="pb-2 text-right">Événements</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((r) => (
              <tr key={r.label}>
                <td className="truncate py-2 pr-3 font-medium text-slate-700 dark:text-slate-300">{r.label}</td>
                <td className="py-2 text-right">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className="block h-full rounded-full bg-violet-500" style={{ width: `${Math.round((r.count / total) * 100)}%` }} /></span>
                    <span className="tabular-nums text-slate-500 dark:text-slate-400">{r.count}</span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

const PLAN_LABEL: Record<string, string> = { essentiel: 'Essentiel', pro: 'Pro' };

export default function AdminAnalyticsPage() {
  const { user } = useAuth();
  const [rangeDays, setRangeDays] = useState(30);

  const { data, isLoading } = useQuery<Summary>({
    queryKey: ['admin-marketing-events', rangeDays],
    queryFn: () => apiFetch(`/admin/marketing-events/summary?rangeDays=${rangeDays}`),
    enabled: Boolean(user?.isPlatformAdmin),
  });

  if (!user?.isPlatformAdmin) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;
  }

  const byName = new Map((data?.totalsByEvent ?? []).map((r) => [r.name, r.count]));
  const funnel = data?.signupFunnel;

  return (
    <div className="space-y-6 pb-16">
      <Link href="/admin" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Administration</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Trafic & conversion du site marketing</h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-500 dark:text-slate-400">Mesure d’audience de première partie, sans cookie ni identifiant persistant : une session dure le temps d’un onglet ouvert. Rien de personnel n’est jamais collecté.</p>
        </div>
        <div className="flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
          {RANGE_OPTIONS.map((d) => (
            <button key={d} type="button" onClick={() => setRangeDays(d)} className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${rangeDays === d ? 'bg-violet-600 text-white' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'}`}>{d} j</button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-400 dark:text-slate-500">Chargement…</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <KpiCard icon={MousePointerClick} label="Pages vues" value={String(byName.get('page_view') ?? 0)} />
            <KpiCard icon={Link2} label="Clics sur un CTA de prix" value={String(byName.get('pricing_cta_clicked') ?? 0)} />
            <KpiCard icon={Wand2} label="Questionnaire « quelle offre » terminé" value={String(byName.get('pricing_advisor_completed') ?? 0)} />
            <KpiCard
              icon={UserPlus}
              label="Taux de conversion inscription"
              value={funnel?.conversionRate != null ? `${Math.round(funnel.conversionRate * 100)}%` : '—'}
              hint={funnel ? `${funnel.succeeded} réussie(s) sur ${funnel.submitted} tentative(s)${funnel.failed ? `, ${funnel.failed} échec(s)` : ''}` : undefined}
            />
            <KpiCard icon={Wand2} label="Démonstration de l’éditeur essayée" value={String(byName.get('studio_demo_used') ?? 0)} hint="Page Simulation, première action du visiteur" />
            <KpiCard icon={UserPlus} label="Inscriptions lancées depuis la démonstration" value={String(byName.get('studio_demo_cta_clicked') ?? 0)} hint="Clics sur « Créer le mien »" />
            <KpiCard icon={Wand2} label="Visite guidée commencée" value={String(byName.get('simulation_tour_started') ?? 0)} hint={`Page Simulation · ${byName.get('simulation_tour_finished') ?? 0} menée(s) jusqu’au bout`} />
            <KpiCard icon={UserPlus} label="Appels à l’action depuis la visite" value={String(byName.get('simulation_tour_cta_clicked') ?? 0)} hint="Essai ou devis, depuis la section « Visite guidée »" />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <BreakdownTable title="Pages les plus vues" labelHeader="Page" rows={(data?.topPaths ?? []).map((r) => ({ label: r.path, count: r.count }))} />
            <BreakdownTable title="D’où viennent les visiteurs" labelHeader="Référent" rows={(data?.topReferrers ?? []).map((r) => ({ label: r.referrer, count: r.count }))} />
            <BreakdownTable title="Formule choisie au clic" labelHeader="Offre" rows={(data?.pricingCtaByPlan ?? []).map((r) => ({ label: PLAN_LABEL[r.plan] ?? r.plan, count: r.count }))} />
          </div>
        </>
      )}
    </div>
  );
}
