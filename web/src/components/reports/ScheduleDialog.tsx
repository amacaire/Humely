"use client";

import { Check, Loader2, Mail, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { useToast } from '../../lib/toast-context';
import type { ReportSchedule, ReportSettings } from '../../lib/report-overview';
import { EmailRecipientsInput } from '../EmailRecipientsInput';
import { Modal } from '../ui/Modal';

const FALLBACK: ReportSettings = { enabled: false, frequency: 'MONTHLY', recipients: [], sendOnCampaignCompletion: false };

/**
 * The organisation's report sending, in one place: who receives it, how often, and what exactly leaves. It says plainly what WILL happen — a schedule switched on with nobody to
 * send to is shown as inactive, never as active — and the sentence under the form always reflects what is currently chosen (what is sent, to whom, when, over which scope).
 * The periodic report needs the archive feature of the offer; the campaign report and the recipients do not (the server refuses what the offer does not include).
 */
export function ScheduleDialog({ open, onClose, schedule, canPeriodic }: { open: boolean; onClose: () => void; schedule?: ReportSchedule; /** The offer includes the archive (periodic report). */ canPeriodic: boolean }) {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, isError, refetch } = useQuery<ReportSettings>({ queryKey: ['report-settings'], queryFn: () => apiFetch('/settings/reports'), enabled: open });
  // Edits live in `draft`; until the first change the form is the saved settings. Cleared on close so a cancelled edit never leaks into the next opening.
  const [draft, setDraft] = useState<ReportSettings | null>(null);
  const form = draft ?? data ?? FALLBACK;
  const close = () => { setDraft(null); onClose(); };

  const save = useMutation({
    mutationFn: () => apiFetch<ReportSettings>('/settings/reports', { method: 'PUT', body: JSON.stringify(form) }),
    onSuccess: (saved) => {
      queryClient.setQueryData(['report-settings'], saved);
      void queryClient.invalidateQueries({ queryKey: ['report-schedule'] });
      void queryClient.invalidateQueries({ queryKey: ['report-snapshots'] });
      toast.success(saved.enabled && saved.recipients.length > 0 ? t('Envoi programmé : les rapports partiront automatiquement.') : t('Paramètres enregistrés.'));
      close();
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible.')),
  });

  const periodic = form.enabled && canPeriodic;
  const nobody = form.recipients.length === 0;
  const zone = schedule?.timeZone ?? 'Europe/Paris';
  const hour = schedule?.generationHour ?? 4;
  const SUMMARY = periodic
    ? nobody
      ? t('Rien ne sera envoyé tant qu’aucune adresse n’est ajoutée : le rapport périodique est inactif.')
      : form.frequency === 'MONTHLY'
        ? t('Le 1er de chaque mois, dès {hour} h (heure de {zone}), le rapport du mois écoulé est figé puis envoyé à {count, plural, one {# destinataire} other {# destinataires}}. Il couvre toute l’organisation : clics, saisies d’identifiants, signalements et score de sensibilisation.', { hour, zone, count: form.recipients.length })
        : t('Le 1er janvier, avril, juillet et octobre, dès {hour} h (heure de {zone}), le rapport du trimestre écoulé est figé puis envoyé à {count, plural, one {# destinataire} other {# destinataires}}. Il couvre toute l’organisation : clics, saisies d’identifiants, signalements et score de sensibilisation.', { hour, zone, count: form.recipients.length })
    : t('Aucun rapport périodique n’est envoyé. Les rapports restent disponibles dans la page, à la demande.');

  return (
    <Modal
      open={open}
      onClose={close}
      variant="form"
      icon={<Mail size={18} />}
      title={t('Programmer l’envoi des rapports')}
      description={t('Choisissez qui reçoit les rapports et quand. Chaque envoi est enregistré : vous voyez, rapport par rapport, qui l’a reçu.')}
      footer={
        <>
          <button type="button" onClick={close} className="inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold text-slate-600 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:bg-slate-800">{t('Annuler')}</button>
          <button type="button" onClick={() => save.mutate()} disabled={save.isPending || (!data && !isError)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:opacity-60 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-900">
            {save.isPending ? <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Check size={15} aria-hidden />}{save.isPending ? t('Enregistrement…') : t('Enregistrer')}
          </button>
        </>
      }
    >
      {isError ? (
        <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{t('Les paramètres n’ont pas pu être chargés.')} <button type="button" onClick={() => void refetch()} className="font-semibold underline">{t('Réessayer')}</button></p>
      ) : (
        <div className="space-y-6">
          <div>
            <label htmlFor="report-recipients" className="block text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Destinataires')}</label>
            <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Les mêmes adresses reçoivent le rapport périodique et, si vous l’activez, le rapport de chaque campagne.')}</p>
            <div className="mt-2"><EmailRecipientsInput inputId="report-recipients" value={form.recipients} onChange={(recipients) => setDraft({ ...form, recipients })} max={20} /></div>
          </div>

          <section aria-labelledby="periodic-title" className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
            <label className="flex items-start justify-between gap-4">
              <span>
                <span id="periodic-title" className="block text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Rapport périodique')}</span>
                <span className="mt-0.5 block text-[13px] leading-5 text-slate-600 dark:text-slate-400">{canPeriodic ? t('Un rapport figé, chaque mois ou chaque trimestre.') : t('Non inclus dans l’offre actuelle de l’organisation.')}</span>
              </span>
              <input type="checkbox" role="switch" checked={periodic} disabled={!canPeriodic} onChange={(e) => setDraft({ ...form, enabled: e.target.checked })} className="mt-1 h-5 w-5 shrink-0 accent-slate-950 dark:accent-violet-500" />
            </label>
            {periodic && (
              <div role="group" aria-label={t('Fréquence')} className="mt-4 flex rounded-xl border border-slate-200 p-1 dark:border-slate-700">
                {(['MONTHLY', 'QUARTERLY'] as const).map((f) => (
                  <button key={f} type="button" aria-pressed={form.frequency === f} onClick={() => setDraft({ ...form, frequency: f })} className={`min-h-10 flex-1 rounded-lg text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${form.frequency === f ? 'bg-slate-950 text-white dark:bg-violet-600' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{f === 'MONTHLY' ? t('Mensuel') : t('Trimestriel')}</button>
                ))}
              </div>
            )}
          </section>

          <label className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
            <span>
              <span className="block text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Rapport de chaque campagne')}</span>
              <span className="mt-0.5 block text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Envoie le PDF d’une campagne à la fin de sa période d’observation (7 jours après son dernier envoi par défaut), le temps que les destinataires réagissent.')}</span>
            </span>
            <input type="checkbox" role="switch" checked={form.sendOnCampaignCompletion} onChange={(e) => setDraft({ ...form, sendOnCampaignCompletion: e.target.checked })} className="mt-1 h-5 w-5 shrink-0 accent-slate-950 dark:accent-violet-500" />
          </label>

          <p aria-live="polite" className={`flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm leading-6 ${periodic && nobody ? 'bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200' : 'bg-slate-50 text-slate-700 dark:bg-slate-800/60 dark:text-slate-200'}`}>
            {periodic && nobody && <TriangleAlert size={16} aria-hidden className="mt-1 shrink-0" />}
            <span><span className="font-semibold">{t('Ce qui sera envoyé :')}</span> {SUMMARY}</span>
          </p>
        </div>
      )}
    </Modal>
  );
}
