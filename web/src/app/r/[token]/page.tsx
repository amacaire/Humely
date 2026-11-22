"use client";

import { useParams } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { publicApiFetch, PublicApiError } from '../../../lib/api';
import { useT } from '../../../lib/i18n';
import { CARD, Skeleton } from '../../../components/campaign-report/parts';
import { ReportNav, type NavItem } from '../../../components/campaign-report/ReportNav';
import { buildIndicators, positiveFacts, reportSplit } from '../../../components/campaign-report/report-model';
import { SharedCover } from '../../../components/shared-report/SharedCover';
import { SharedFrame, SharedNotice } from '../../../components/shared-report/SharedFrame';
import { SharedJourney } from '../../../components/shared-report/SharedJourney';
import { SharedLessons } from '../../../components/shared-report/SharedLessons';
import { SharedMethod } from '../../../components/shared-report/SharedMethod';
import { SharedReactions } from '../../../components/shared-report/SharedReactions';
import { SharedSummary } from '../../../components/shared-report/SharedSummary';
import { lessonsOf, readingOf, type SharedReport } from '../../../components/shared-report/shared-model';

/** An unknown, revoked, expired or deactivated link all answer the same way (410): the page never says which. */
const isGone = (error: unknown) => error instanceof PublicApiError && (error.status === 410 || error.status === 404);

function LoadingReport() {
  const t = useT();
  return (
    <div role="status" aria-busy="true" className="space-y-10">
      <span className="sr-only">{t('Chargement du rapport…')}</span>
      <div><Skeleton className="h-4 w-48" /><Skeleton className="mt-5 h-10 w-3/4 max-w-xl" /><Skeleton className="mt-4 h-4 w-full max-w-2xl" /><Skeleton className="mt-2 h-4 w-2/3 max-w-xl" /></div>
      <div className={`${CARD} overflow-hidden`}>
        <div className="p-8"><Skeleton className="h-4 w-40" /><Skeleton className="mt-4 h-8 w-4/5" /><Skeleton className="mt-4 h-4 w-3/5" /></div>
        <div className="grid divide-y divide-slate-100 border-t border-slate-100 md:grid-cols-3 md:divide-x md:divide-y-0">
          {[0, 1, 2].map((i) => <div key={i} className="p-8"><Skeleton className="h-4 w-32" /><Skeleton className="mt-5 h-12 w-24" /><Skeleton className="mt-3 h-4 w-40" /><Skeleton className="mt-5 h-2 w-full" /></div>)}
        </div>
      </div>
    </div>
  );
}

export default function SharedCampaignReportPage() {
  const t = useT();
  const { token } = useParams<{ token: string }>();

  const { data, isLoading, error, refetch } = useQuery<SharedReport, PublicApiError>({
    queryKey: ['public-campaign-report', token],
    queryFn: () => publicApiFetch<SharedReport>(`/public/report/${token}`),
    // A link that is gone stays gone; a network hiccup is worth one more try.
    retry: (count, cause) => !isGone(cause) && !(cause instanceof PublicApiError && cause.status === 429) && count < 1,
  });

  useEffect(() => {
    if (data) document.title = `${data.campaign.name} — ${t('Rapport de simulation de phishing')} | Humely`;
  }, [data, t]);

  if (isLoading) return <SharedFrame><LoadingReport /></SharedFrame>;
  if (isGone(error)) {
    return (
      <SharedFrame>
        <SharedNotice title={t('Ce lien n’est plus valide')} description={t('Le rapport a peut-être expiré ou été désactivé par la personne qui vous l’a envoyé. Demandez-lui un nouveau lien.')} />
      </SharedFrame>
    );
  }
  if (error || !data) {
    const busy = error instanceof PublicApiError && error.status === 429;
    return (
      <SharedFrame>
        <SharedNotice
          title={busy ? t('Trop de consultations en peu de temps') : t('Le rapport n’a pas pu être chargé')}
          description={busy ? t('Patientez une minute, puis réessayez.') : t('Une erreur est survenue. Vérifiez votre connexion et réessayez dans un instant.')}
          action={<button type="button" onClick={() => refetch()} className="inline-flex h-10 items-center rounded-lg bg-slate-950 px-4 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2">{t('Réessayer')}</button>}
        />
      </SharedFrame>
    );
  }

  const results = data.results;
  const analysis = results?.analysis ?? null;
  const partition = analysis?.reactions ?? null;
  const indicators = results
    ? buildIndicators({ kpis: { ...results.kpis, sent: results.sent }, submissionMeasurable: results.submissionMeasurable }, results.thresholds, results.samplePolicy)
    : [];
  const facts = results ? positiveFacts({ kpis: { sent: results.sent, submittedUnique: results.kpis.submittedUnique }, submissionMeasurable: results.submissionMeasurable }, partition, results.samplePolicy) : [];

  const lessons = results ? lessonsOf({ reading: readingOf(indicators), reportedUnique: results.kpis.reportedUnique, submittedUnique: results.kpis.submittedUnique, split: partition ? reportSplit(partition) : null, facts }) : { positives: [], vigilance: [] };

  const nav: NavItem[] = results ? [
    { id: 'synthese', label: t('Synthèse') },
    ...(partition ? [{ id: 'reactions', label: t('Réactions') }] : []),
    { id: 'parcours', label: t('Parcours') },
    ...(analysis ? [{ id: 'enseignements', label: t('Enseignements') }] : []),
    { id: 'methode', label: t('Lecture des chiffres') },
  ] : [];

  return (
    <SharedFrame nav={nav.length > 0 ? <ReportNav items={nav} variant="public" /> : undefined} onPrint={results ? () => window.print() : undefined}>
      <SharedCover report={data} />

      {data.privacy.suppressed ? (
        <div role="status" className={`${CARD} flex items-start gap-4 p-6 sm:p-8`}>
          <ShieldCheck size={22} aria-hidden className="mt-0.5 shrink-0 text-slate-500" />
          <div>
            <h2 className="text-lg font-semibold text-slate-950">{t('Résultats non affichés')}</h2>
            <p className="mt-2 max-w-2xl text-[15px] leading-7 text-slate-600">{t('Cette campagne compte moins de {count} destinataires. Publier ses résultats reviendrait à montrer le comportement de personnes identifiables : ils ne sont donc pas affichés dans ce rapport partagé.', { count: data.privacy.minGroupSize })}</p>
          </div>
        </div>
      ) : !results ? (
        <div role="status" className={`${CARD} p-6 sm:p-8`}>
          <h2 className="text-lg font-semibold text-slate-950">{t('Aucun résultat à présenter')}</h2>
          <p className="mt-2 text-[15px] leading-7 text-slate-600">{t('Cette campagne n’a pas encore envoyé de message : ses résultats apparaîtront ici dès les premières réactions.')}</p>
        </div>
      ) : (
        <>
          {data.campaign.status !== 'COMPLETED' && (
            <p role="status" className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900 print:border-slate-300 print:bg-white">{t('Cette campagne n’est pas terminée : les résultats peuvent encore évoluer pendant la période d’observation.')}</p>
          )}
          <SharedSummary results={results} indicators={indicators} facts={facts} />
          {partition && <SharedReactions partition={partition} />}
          <SharedJourney results={results} />
          {analysis && <SharedLessons analysis={analysis} positives={lessons.positives} vigilance={lessons.vigilance} />}
          <SharedMethod results={results} minGroupSize={data.privacy.minGroupSize} />
        </>
      )}
    </SharedFrame>
  );
}
