"use client";

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { formatDateIn } from '../../lib/format-locale';
import type { ReportDeliveryDetail, ReportSnapshotSummary } from '../../lib/report-overview';
import { Modal } from '../ui/Modal';

const when = (iso: string) => formatDateIn(new Date(iso), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Who received one report, and the attempts behind it. It names the addresses, so it is offered to those who manage the sending only. */
export function DeliveryDetailDialog({ report, onClose }: { report: ReportSnapshotSummary | null; onClose: () => void }) {
  const t = useT();
  const { data, isError, isLoading } = useQuery<ReportDeliveryDetail>({ queryKey: ['report-deliveries', report?.id], queryFn: () => apiFetch(`/reports/snapshots/${report!.id}/deliveries`), enabled: report !== null });
  const STATE = { sent: t('Reçu'), failed: t('Non reçu'), pending: t('Envoi en cours'), none: t('Pas encore envoyé') };
  const TRIGGER = { SCHEDULED: t('automatique'), RETRY: t('nouvelle tentative'), MANUAL: t('renvoi manuel') };
  const STATUS = { SENT: t('envoyé'), FAILED: t('échec'), PENDING: t('en cours') };
  const TONE = { sent: 'text-emerald-700 dark:text-emerald-300', failed: 'text-rose-700 dark:text-rose-300', pending: 'text-slate-600 dark:text-slate-300', none: 'text-slate-600 dark:text-slate-300' };

  return (
    <Modal open={report !== null} onClose={onClose} title={t('Envoi : {name}', { name: report?.name ?? '' })} description={t('Les destinataires actuels et chaque tentative d’envoi, de la plus récente à la plus ancienne.')}
      footer={<button type="button" onClick={onClose} className="inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-200 dark:hover:bg-slate-800">{t('Fermer')}</button>}>
      {isLoading && <p className="text-sm text-slate-600 dark:text-slate-400">{t('Chargement…')}</p>}
      {isError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{t('Le détail n’a pas pu être chargé.')}</p>}
      {data && (
        <div className="space-y-6">
          <section aria-labelledby="dd-recipients">
            <h3 id="dd-recipients" className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Destinataires actuels')}</h3>
            {data.recipients.length === 0 ? <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{t('Aucun destinataire n’est configuré.')}</p> : (
              <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                {data.recipients.map((r) => (
                  <li key={r.recipient} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
                    <span className="min-w-0 break-all font-medium text-slate-900 dark:text-slate-100">{r.recipient}</span>
                    <span className={`font-semibold ${TONE[r.state]}`}>{STATE[r.state]}{r.lastError ? <span className="block text-xs font-normal text-slate-600 dark:text-slate-400">{r.lastError}</span> : null}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="dd-history">
            <h3 id="dd-history" className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Historique des tentatives')}</h3>
            {data.history.length === 0 ? <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{t('Aucune tentative d’envoi n’a été enregistrée pour ce rapport.')}</p> : (
              <ul className="mt-2 divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {data.history.map((h, i) => (
                  <li key={`${h.recipient}-${h.attemptedAt}-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5">
                    <span className="min-w-0 break-all text-slate-800 dark:text-slate-200">{h.recipient}</span>
                    <span className="text-xs text-slate-600 dark:text-slate-400">{when(h.attemptedAt)} · {TRIGGER[h.trigger]} · <span className={h.status === 'SENT' ? 'font-semibold text-emerald-700 dark:text-emerald-300' : h.status === 'FAILED' ? 'font-semibold text-rose-700 dark:text-rose-300' : ''}>{STATUS[h.status]}</span>{h.error ? ` — ${h.error}` : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Modal>
  );
}
