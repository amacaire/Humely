"use client";

import { Mail } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import type { ReportSettings } from '../../lib/report-overview';
import { Modal } from '../ui/Modal';
import { EmailRecipientsInput } from '../EmailRecipientsInput';

/** The organization's own schedule: whether to e-mail a generated report automatically, at what frequency, to whom.
 * Generation itself is unconditional (a monthly/quarterly archive entry always appears) — this only controls whether
 * anyone gets notified by e-mail when it does (api/src/reports/report-scheduler.service.ts). */
export function ReportScheduleModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery<ReportSettings>({ queryKey: ['report-settings'], queryFn: () => apiFetch('/settings/reports'), enabled: open });

  // Derived from the fetched settings until the person edits something — no effect needed to "sync" it: `draft` only ever
  // holds a value once an onChange below sets one, and is reset to null (falling back to the fetched value again) whenever
  // the modal is dismissed, so a cancelled edit never leaks into the next time it's opened.
  const [draft, setDraft] = useState<ReportSettings | null>(null);
  const form = draft ?? data ?? { enabled: false, frequency: 'MONTHLY' as const, recipients: [], sendOnCampaignCompletion: false };
  const close = () => { setDraft(null); onClose(); };

  const save = useMutation({
    mutationFn: () => apiFetch<ReportSettings>('/settings/reports', { method: 'PUT', body: JSON.stringify(form) }),
    onSuccess: (saved) => { queryClient.setQueryData(['report-settings'], saved); toast.success('Paramètres d’envoi enregistrés.'); close(); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Enregistrement impossible.'),
  });

  return (
    <Modal
      open={open}
      onClose={close}
      title="Envoi automatique des rapports"
      description="Un rapport peut être envoyé par e-mail automatiquement — périodiquement et/ou dès la fin de chaque campagne — sans avoir à venir le consulter ici."
      footer={
        <>
          <button type="button" onClick={close} className="min-h-10 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">Annuler</button>
          <button type="button" onClick={() => save.mutate()} disabled={save.isPending} className="min-h-10 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">{save.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
        </>
      }
    >
      <div className="space-y-5">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">Destinataires</span>
          <EmailRecipientsInput value={form.recipients} onChange={(recipients) => setDraft({ ...form, recipients })} />
          <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500">{form.recipients.length === 0 ? 'Aucun destinataire : aucun rapport ne partira par e-mail tant qu’une adresse n’est pas ajoutée.' : `${form.recipients.length} destinataire${form.recipients.length > 1 ? 's' : ''} — partagés par les deux envois ci-dessous.`}</p>
        </label>

        <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
          <span>
            <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200"><Mail size={14} className="text-slate-400 dark:text-slate-500" aria-hidden />Rapport périodique</span>
            <span className="mt-0.5 block text-xs text-slate-400 dark:text-slate-500">Désactivé : les rapports restent disponibles ici, sans e-mail.</span>
          </span>
          <input type="checkbox" checked={form.enabled} onChange={(e) => setDraft({ ...form, enabled: e.target.checked })} className="h-5 w-5 shrink-0 accent-slate-950" />
        </label>

        <fieldset disabled={!form.enabled} className="space-y-5 disabled:opacity-40">
          <div role="group" aria-label="Fréquence" className="flex rounded-lg border border-slate-200 dark:border-slate-800 p-1">
            {(['MONTHLY', 'QUARTERLY'] as const).map((f) => (
              <button key={f} type="button" aria-pressed={form.frequency === f} onClick={() => setDraft({ ...form, frequency: f })} className={`min-h-9 flex-1 rounded-md text-sm font-semibold ${form.frequency === f ? 'bg-slate-950 text-white' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                {f === 'MONTHLY' ? 'Mensuel' : 'Trimestriel'}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
          <span>
            <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200"><Mail size={14} className="text-slate-400 dark:text-slate-500" aria-hidden />Rapport de campagne</span>
            <span className="mt-0.5 block text-xs text-slate-400 dark:text-slate-500">Envoie aussi le rapport PDF de chaque campagne de phishing, à la fin de sa période d’observation (7 jours après son envoi par défaut, le temps que les destinataires réagissent), en plus du rapport périodique.</span>
          </span>
          <input type="checkbox" checked={form.sendOnCampaignCompletion} onChange={(e) => setDraft({ ...form, sendOnCampaignCompletion: e.target.checked })} className="h-5 w-5 shrink-0 accent-slate-950" />
        </label>
      </div>
    </Modal>
  );
}
