"use client";

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { MousePointerClick, ShieldCheck, Target } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { HumelyMark } from '../../../components/brand/HumelyLogo';
import { publicApiFetch, PublicApiError } from '../../../lib/api';
import { FunnelChart, type FunnelStep } from '../../../components/analytics/FunnelChart';
import { DonutChart } from '../../../components/analytics/DonutChart';
import { BEHAVIOR_LABELS } from '../../../lib/report-overview';
import { OBJECTIVE_LABEL } from '../../../components/campaigns/campaign-utils';

type SharedReport = {
  organization: { name: string; logoDataUrl: string | null };
  campaign: {
    id: string;
    name: string;
    status: string;
    objective: string;
    startedAt: string | null;
    completedAt: string | null;
    scenario: { name: string; category: string } | null;
  };
  funnel: FunnelStep[];
  behaviorBreakdown: Record<string, number>;
  kpis: {
    targeted: number;
    openRate: number;
    openDetectedUnique: number;
    openInferredUnique: number;
    clickRate: number;
    submissionRate: number;
    reportRate: number;
    awarenessScore: number;
    scoreExplanation: string;
  };
  narrative: string[];
  insights: string[];
};

const pct = (v: number) => `${Math.round(v * 100)}%`;
const dateFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-slate-50">
      <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-10 sm:px-6">{children}</div>
      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-400">
        <a href="https://humely.io" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-slate-500 hover:text-slate-700">
          <HumelyMark height={16} decorative />Rapport généré avec Humely — en savoir plus sur nos simulations
        </a>
      </footer>
    </main>
  );
}

function Notice({ title, description }: { title: string; description: string }) {
  return (
    <Shell>
      <div role="status" className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
        <h1 className="text-lg font-bold text-slate-900">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
      </div>
    </Shell>
  );
}

export default function SharedCampaignReportPage() {
  const { token } = useParams<{ token: string }>();

  const { data, isLoading, error } = useQuery<SharedReport, PublicApiError>({
    queryKey: ['public-campaign-report', token],
    queryFn: () => publicApiFetch<SharedReport>(`/public/report/${token}`),
    retry: false,
  });

  if (isLoading) return <Notice title="Chargement…" description="Le rapport arrive dans un instant." />;
  if (error) return <Notice title="Lien invalide" description="Ce lien de partage n’est plus valide. Demandez-en un nouveau à la personne qui vous l’a envoyé." />;
  if (!data) return null;

  const hasSent = data.kpis.targeted > 0 && data.funnel.some((s) => s.key === 'sent' && s.unique > 0);
  const behaviorSlices = Object.entries(data.behaviorBreakdown)
    .filter(([, v]) => v > 0)
    .map(([key, value]) => ({ key, value, label: BEHAVIOR_LABELS[key]?.label ?? key, color: BEHAVIOR_LABELS[key]?.color ?? '#94a3b8' }));

  return (
    <Shell>
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {data.organization.logoDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- a stored data: URL, never a remote host next/image would need to be configured for.
            <img src={data.organization.logoDataUrl} alt="" className="h-9 w-9 rounded-lg object-contain" />
          ) : (
            <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-600 text-sm font-bold text-white">{data.organization.name.charAt(0).toUpperCase()}</span>
          )}
          <div>
            <p className="text-sm font-bold text-slate-900">{data.organization.name}</p>
            <p className="text-xs text-slate-400">Rapport de simulation de phishing — partagé en lecture seule</p>
          </div>
        </div>
        <Link href="/" className="hidden items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-slate-600 sm:flex"><HumelyMark height={16} decorative />Humely</Link>
      </header>

      <div className="rounded-3xl border border-slate-200 bg-white p-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">{data.campaign.name}</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          {OBJECTIVE_LABEL[data.campaign.objective] ?? data.campaign.objective} · {data.kpis.targeted} destinataires
          {data.campaign.scenario && <> · Scénario : {data.campaign.scenario.name}</>}
          {data.campaign.completedAt && <> · Terminée le {dateFmt.format(new Date(data.campaign.completedAt))}</>}
        </p>
      </div>

      {!hasSent ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Cette campagne n’a pas encore été lancée.</div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { label: 'Taux de clic', value: pct(data.kpis.clickRate), icon: MousePointerClick },
              { label: 'Taux de signalement', value: pct(data.kpis.reportRate), icon: ShieldCheck },
              { label: 'Score de sensibilisation', value: `${data.kpis.awarenessScore}/100`, icon: Target },
            ].map(({ label, value, icon: Icon }) => (
              <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <p className="text-2xl font-bold text-slate-950">{value}</p>
                  <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-violet-600"><Icon size={14} /></span>
                </div>
                <p className="mt-1 text-xs font-medium text-slate-400">{label}</p>
              </div>
            ))}
          </div>
          <p className="text-xs leading-5 text-slate-500">Ouvertures (indicatif) : {pct(data.kpis.openRate)}. Chiffre peu fiable : certaines messageries préchargent les images, d’autres bloquent le pixel de suivi.</p>

          <div className="grid gap-4 md:grid-cols-[1.3fr_1fr]">
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-sm font-bold text-slate-900">Parcours des destinataires</h2>
              <div className="mt-5"><FunnelChart steps={data.funnel} /></div>
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-sm font-bold text-slate-900">Répartition des comportements</h2>
              <div className="mt-5 flex justify-center">
                {behaviorSlices.length === 0 ? <p className="py-8 text-sm text-slate-400">Pas de données.</p> : <DonutChart slices={behaviorSlices} />}
              </div>
            </section>
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-sm font-bold text-slate-900">Analyse</h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">{data.narrative.map((line) => <li key={line}>{line}</li>)}</ul>
            {data.insights.length > 0 && (
              <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-sm text-amber-900">{data.insights.map((line) => <li key={line}>• {line}</li>)}</ul>
            )}
          </section>
        </>
      )}
    </Shell>
  );
}
