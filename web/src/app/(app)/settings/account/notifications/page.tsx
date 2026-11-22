"use client";

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../../lib/api';
import { useToast } from '../../../../../lib/toast-context';
import { tx, useT } from '../../../../../lib/i18n';
import { SettingsPageHeader } from '../../../../../components/settings/SettingsPageHeader';
import { SaveBar } from '../../../../../components/settings/SaveBar';

type Prefs = { campaignCompleted: boolean; realPhishingReport: boolean; programApprovalNeeded: boolean };

const TOGGLES: { key: keyof Prefs; label: string; hint: string }[] = [
  { key: 'campaignCompleted', label: tx('Rapport de campagne prêt'), hint: tx('Une notification, avec les chiffres, quand le rapport d’une campagne que vous avez lancée est définitif (une fois la période d’observation terminée).') },
  { key: 'realPhishingReport', label: tx('Signalement réel'), hint: tx('Un employé a signalé un e-mail suspect qui n’était pas une simulation Humely. Plusieurs signalements d’un même message n’en font qu’une.') },
  { key: 'programApprovalNeeded', label: tx('Approbation de programme requise'), hint: tx('Un programme récurrent attend votre validation avant l’envoi.') },
];

/**
 * Personal notification preferences — distinct from the organization's own e-mail infrastructure
 * (from address, domains, SMTP — Organisation → E-mail). Désactiver une notification ici n’arrête
 * aucun envoi à l’ensemble de l’organisation, seulement les vôtres (voir NotificationsService).
 */
export default function NotificationsPreferencesPage() {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery<Prefs>({ queryKey: ['me', 'notifications'], queryFn: () => apiFetch('/me/notifications') });

  const [draft, setDraft] = useState<Partial<Prefs>>({});
  const form: Prefs | undefined = data ? { ...data, ...draft } : undefined;
  const changed = data ? (Object.keys(draft) as (keyof Prefs)[]).filter((k) => draft[k] !== data[k]) : [];

  const save = useMutation({
    mutationFn: () => apiFetch<Prefs>('/me/notifications', { method: 'PUT', body: JSON.stringify(draft) }),
    onSuccess: (saved) => { queryClient.setQueryData(['me', 'notifications'], saved); setDraft({}); toast.success(t('Notifications mises à jour.')); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible')),
  });

  return (
    <div className="space-y-6">
      <SettingsPageHeader title={t('Notifications')} description={t('Les notifications que vous recevez dans Humely — personnel, indépendant des autres membres de l’organisation.')} />

      <section className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        {TOGGLES.map((toggle) => (
          <label key={toggle.key} className="flex items-center justify-between gap-4 px-6 py-4 cursor-pointer">
            <span>
              <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{t(toggle.label)}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">{t(toggle.hint)}</span>
            </span>
            <span className="relative inline-flex h-6 w-11 shrink-0 items-center">
              <input
                type="checkbox"
                checked={Boolean(form?.[toggle.key])}
                disabled={!form || save.isPending}
                onChange={(e) => setDraft((d) => ({ ...d, [toggle.key]: e.target.checked }))}
                className="peer sr-only"
              />
              <span className="absolute inset-0 rounded-full bg-slate-200 dark:bg-slate-700 transition peer-checked:bg-violet-600" />
              <span className="absolute left-0.5 h-5 w-5 rounded-full bg-white dark:bg-slate-900 shadow transition peer-checked:translate-x-5" />
            </span>
          </label>
        ))}
      </section>

      <section aria-labelledby="always-sent" className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/60">
        <h3 id="always-sent" className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Toujours envoyées')}</h3>
        <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{t('Ces notifications ne se désactivent pas, car quelqu’un doit agir ou la sécurité du compte en dépend : une campagne ou un programme qui s’arrête, une synchronisation d’annuaire ou une collecte Sentinel en échec, un changement de politique de sécurité, une demande de suppression de l’organisation.')}</p>
      </section>

      <SaveBar dirty={changed.length > 0} saving={save.isPending} summary={changed.map((k) => { const label = TOGGLES.find((toggle) => toggle.key === k)?.label; return label ? t(label) : k; })} onSave={() => save.mutate()} onCancel={() => setDraft({})} />
    </div>
  );
}
