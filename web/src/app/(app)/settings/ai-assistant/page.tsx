"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { tx, useT } from '../../../../lib/i18n';
import { useToast } from '../../../../lib/toast-context';
import { SaveBar } from '../../../../components/settings/SaveBar';
import { AiUsagePanel } from '../../../../components/commercial/AiUsagePanel';
import { SettingsFacts, SettingsSection, SettingsToggle } from '../../../../components/settings/SettingsForm';

type Settings = { enabled: boolean; showWidget: boolean };

const LABELS: Record<keyof Settings, string> = { enabled: tx('Assistant IA'), showWidget: tx('Icône de l’assistant') };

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

  const enabled = Boolean(form?.enabled);
  const set = (patch: Partial<Settings>) => setDraft((d) => ({ ...d, ...patch }));

  return (
    <div className="space-y-6">
      <SettingsSection id="ai-section" title={t('Assistant IA')} description={t('Une aide à l’écriture dans Humely, pour toute l’organisation.')}>
        <SettingsToggle
          id="ai-enabled"
          label={t('Activer l’assistant IA')}
          description={t('Interrupteur général pour toute l’organisation : le chat « Assistant Humely » et la génération de templates par IA (« Générer avec l’IA », « Optimiser le prompt ») sur les pages de templates. Désactivé, les trois actions renvoient une erreur claire plutôt que de disparaître silencieusement.')}
          checked={enabled}
          disabled={!canManage || !form || save.isPending}
          onChange={(next) => set({ enabled: next })}
        />
        <SettingsToggle
          id="ai-widget"
          label={t('Afficher l’icône de l’assistant')}
          description={t('La bulle flottante visible dans le coin de l’écran, pour tout le monde dans l’organisation. La désactiver masque uniquement cette icône — « Générer avec l’IA » et « Optimiser le prompt » restent disponibles sur les pages de templates.')}
          checked={Boolean(form?.showWidget)}
          disabled={!canManage || !form || !enabled || save.isPending}
          onChange={(next) => set({ showWidget: next })}
          consequence={enabled ? undefined : { off: t('Disponible une fois l’assistant activé.') }}
        />
      </SettingsSection>

      <section aria-labelledby="ai-data" className="rounded-2xl border border-slate-200/80 bg-white px-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 id="ai-data" className="border-b border-slate-100 py-4 text-base font-semibold text-slate-950 dark:border-slate-800 dark:text-slate-100">{t('Traitement des données')}</h2>
        <SettingsFacts
          items={[
            { label: t('Un modèle tiers :'), text: t('l’assistant s’appuie sur un modèle tiers (via OpenRouter).') },
            { label: t('Ce qui lui est transmis :'), text: t('les messages envoyés, les descriptions de scénario et toute image jointe, pour générer une réponse.') },
            { label: t('Ce qui est conservé :'), text: t('aucune donnée n’est enregistrée par ce service au-delà du temps de traitement de la requête.') },
          ]}
        />
      </section>

      <div id="ai-usage"><AiUsagePanel /></div>

      {canManage && <SaveBar dirty={changed.length > 0} saving={save.isPending} summary={changed.map((k) => t(LABELS[k]))} onSave={() => save.mutate()} onCancel={() => setDraft({})} />}
    </div>
  );
}
