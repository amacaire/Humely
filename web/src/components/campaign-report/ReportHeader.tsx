"use client";

import Link from 'next/link';
import { ArrowLeft, Download, FileText, Link2 } from 'lucide-react';
import { STATUS_LABEL, type CampaignStatus } from '../campaigns/campaign-utils';
import { formatDateIn } from '../../lib/format-locale';
import { useLocale, useT } from '../../lib/i18n';
import type { CampaignReport } from './report-model';

const DOT: Record<string, string> = {
  COMPLETED: 'bg-emerald-500', RUNNING: 'bg-sky-500', QUEUED: 'bg-sky-500', PAUSED: 'bg-amber-500', FAILED: 'bg-rose-500', CANCELLED: 'bg-slate-400',
};

const secondary = 'inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 motion-reduce:transition-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800';

/**
 * Compact on purpose: what this report is about (name, state, when, who, which lure) and what can be done with it. Nothing else competes with the verdict below.
 */
export function ReportHeader({
  report, campaignId, canExportPdf, canExportCsv, canShare, shareActive, pdfPending, onPdf, onCsv, onShare,
}: {
  report: CampaignReport;
  campaignId: string;
  canExportPdf: boolean;
  canExportCsv: boolean;
  canShare: boolean;
  shareActive: boolean;
  pdfPending: boolean;
  onPdf: () => void;
  onCsv: () => void;
  onShare: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const { campaign, kpis } = report;
  const date = (iso: string | null) => (iso ? formatDateIn(new Date(iso), { day: 'numeric', month: 'long', year: 'numeric' }, locale) : null);
  const started = date(campaign.startedAt);
  const completed = date(campaign.completedAt);
  const status = STATUS_LABEL[campaign.status as CampaignStatus] ? t(STATUS_LABEL[campaign.status as CampaignStatus]) : campaign.status;

  return (
    <header>
      <Link href={`/campaigns/${campaignId}`} className="inline-flex min-h-9 items-center gap-1.5 rounded text-sm font-medium text-slate-500 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-400 dark:hover:text-slate-100">
        <ArrowLeft size={14} aria-hidden />{t('Retour à la campagne')}
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 flex-1 basis-[22rem]">
          <h1 className="break-words text-2xl font-bold tracking-tight text-slate-950 md:text-[28px] md:leading-9 dark:text-slate-50">{campaign.name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200"><span aria-hidden className={`h-2 w-2 rounded-full ${DOT[campaign.status] ?? 'bg-slate-400'}`} />{status}</span>
            {started && <><span aria-hidden className="hidden sm:inline">·</span><span>{completed && campaign.status === 'COMPLETED' ? t('Du {from} au {to}', { from: started, to: completed }) : t('Lancée le {date}', { date: started })}</span></>}
            {/* A scope blanked for confidentiality returns no figure at all: "0 destinataire" would be a false statement, so nothing is said. */}
            {!report.privacy?.suppressed && <><span aria-hidden className="hidden sm:inline">·</span><span>{t('{count, plural, one {{count} destinataire} other {{count} destinataires}}', { count: kpis.targeted })}</span></>}
            {campaign.observationDays ? <><span aria-hidden className="hidden sm:inline">·</span><span>{t('{count, plural, one {# jour d’observation} other {# jours d’observation}}', { count: campaign.observationDays })}</span></> : null}
          </p>
          {campaign.scenario && (
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {t('Scénario : {name} ({category})', { name: campaign.scenario.name, category: campaign.scenario.category })}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canShare && (
            <button type="button" onClick={onShare} className={secondary}>
              <Link2 size={14} aria-hidden />{shareActive ? t('Lien de partage actif') : t('Partager le rapport')}
            </button>
          )}
          {canExportCsv && (
            <button type="button" onClick={onCsv} className={secondary}><Download size={14} aria-hidden />{t('Exporter en CSV')}</button>
          )}
          {canExportPdf && (
            <button
              type="button"
              onClick={onPdf}
              disabled={pdfPending}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-950 px-3.5 text-sm font-semibold text-white outline-none transition-colors hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white"
            >
              <FileText size={14} aria-hidden />{pdfPending ? t('Génération…') : t('Télécharger le rapport PDF')}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
