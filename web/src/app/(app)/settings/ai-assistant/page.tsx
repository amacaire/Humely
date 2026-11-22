"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { tx, useT } from '../../../../lib/i18n';
import { useToast } from '../../../../lib/toast-context';
import { SaveBar } from '../../../../components/settings/SaveBar';
import { AiUsagePanel } from '../../../../components/commercial/AiUsagePanel';

type Settings = { enabled: boolean; showWidget: boolean };

const TOGGLES: { key: keyof Settings; label: string; hint: string; needs?: keyof Settings }[] = [
  { key: 'enabled', label: tx('Activer l’assistant IA'), hint: tx('Interrupteur général pour toute l’organisation : le chat « Assistant Humely » et la génération de templates par IA (« Générer avec l’IA », « Optimiser le prompt ») sur les pages de templates. Désactivé, les trois actions renvoient une erreur claire plutôt que de disparaître silencieusement.') },
  { key: 'showWidget', label: tx('Afficher l’icône de l’assistant'), hint: tx('La bulle flottante visible dans le coin de l’écran, pour tout le monde dans l’organisation. La désactiver masque uniquement cette icône — « Générer avec l’IA » et « Optimiser le prompt » restent disponibles sur les pages de templates.'), needs: 'enabled' },
];

export default function AiAssistantSettingsPage() {
  const t = useT();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery<Settings>({ queryKey: ['ai-assistant-settings'], queryFn: () => apiFetch('/settings/ai-assistant') });
  // Staged, like every other settings page here: sent only when "Enregistrer" is pressed, dropped on "Annuler".
  const [draft, setDraft] = useState<Partial<Settings>>({});
  const form: Settings | undefined = data ? { ...data, ...draft } : undefined;
  const changed = data ? (Object.keys(draft) as (keyof Settings)[]).filter((k) => draft[k] !== data[k]) : [];
  const save = useMutation({
    mutationFn: () => apiFetch<Settings>('/settings/ai-assistant', { method: 'PUT', body: JSON.stringify(Object.fromEntries(changed.map((k) => [k, draft[k]]))) }),
    onSuccess: (saved) => {
      queryClient.setQueryData(['ai-assistant-settings'], saved);
      // The floating widget's own visibility (web/src/app/(app)/layout.tsx) reads this same data off
      // the already-mounted `['organization', 'me']` query, not this page's own — without refetching
      // it too, toggling "Afficher l'icône" here would only take effect after a manual page reload.
      void queryClient.invalidateQueries({ queryKey: ['organization', 'me'] });
      setDraft({});
      toast.success(t('Réglages enregistrés.'));
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible')),
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Assistant IA')}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{t('L’assistant s’appuie sur un modèle tiers (via OpenRouter) : les messages envoyés, les descriptions de scénario et toute image jointe lui sont transmis pour générer une réponse. Aucune donnée n’est enregistrée par ce service au-delà du temps de traitement de la requête.')}</p>
      </div>

      <section className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        {TOGGLES.map((toggle) => {
          const blocked = Boolean(toggle.needs && form && !form[toggle.needs]);
          return (
            <label key={toggle.key} className={`flex items-start justify-between gap-4 p-5 ${canManage && form && !blocked ? 'cursor-pointer' : 'opacity-60'}`}>
              <span className="min-w-0"><span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{t(toggle.label)}</span><span className="mt-0.5 block text-xs leading-5 text-slate-500 dark:text-slate-400">{t(toggle.hint)}</span></span>
              <input type="checkbox" role="switch" checked={Boolean(form?.[toggle.key])} disabled={!canManage || !form || blocked || save.isPending} onChange={(e) => setDraft((d) => ({ ...d, [toggle.key]: e.target.checked }))} className="mt-1 h-5 w-9 shrink-0 accent-violet-600" />
            </label>
          );
        })}
      </section>

      <AiUsagePanel />

      {canManage && <SaveBar dirty={changed.length > 0} saving={save.isPending} summary={changed.map((k) => t(TOGGLES.find((toggle) => toggle.key === k)?.label ?? k))} onSave={() => save.mutate()} onCancel={() => setDraft({})} />}
    </div>
  );
}
