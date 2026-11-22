"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { tx, useT } from '../../../../lib/i18n';
import { useToast } from '../../../../lib/toast-context';
import { SaveBar } from '../../../../components/settings/SaveBar';

type Settings = { campaignStrengthEnabled: boolean; campaignStrengthIdentified: boolean };

const TOGGLES: { key: keyof Settings; label: string; hint: string; needs?: keyof Settings }[] = [
  { key: 'campaignStrengthEnabled', label: tx('Mesurer la robustesse des valeurs saisies pendant les campagnes'), hint: tx('Désactivé par défaut. Sur les pages de simulation qui contiennent un champ mot de passe, le navigateur estime localement la robustesse de la valeur saisie et n’envoie qu’un niveau parmi cinq, jamais la valeur. Par défaut, seule une répartition anonyme par campagne (à partir de 5 mesures) apparaît dans le rapport. Informez vos collaborateurs et leurs représentants selon vos règles internes.') },
  { key: 'campaignStrengthIdentified', label: tx('Identifier la personne concernée'), hint: tx('Désactivé par défaut. Rattache le niveau (jamais la valeur) à la personne qui l’a saisi, pour l’accompagner : visible dans le rapport de campagne par les membres autorisés à voir les données individuelles, effacé si la personne est effacée, et supprimé pour tous si vous désactivez cette option. À réserver à l’accompagnement, jamais à la sanction ; vérifiez ce que vos règles internes et la réglementation exigent (information des personnes, représentants du personnel).'), needs: 'campaignStrengthEnabled' },
];

export default function PasswordHealthSettingsPage() {
  const t = useT();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery<Settings>({ queryKey: ['password-health-settings'], queryFn: () => apiFetch('/settings/password-health') });
  // Toggles are STAGED: they are sent only when "Enregistrer" is pressed, and "Annuler" drops them.
  const [draft, setDraft] = useState<Partial<Settings>>({});
  const form: Settings | undefined = data ? { ...data, ...draft } : undefined;
  const changed = data ? (Object.keys(draft) as (keyof Settings)[]).filter((k) => draft[k] !== data[k]) : [];
  const save = useMutation({
    mutationFn: () => apiFetch<Settings>('/settings/password-health', { method: 'PUT', body: JSON.stringify(Object.fromEntries(changed.map((k) => [k, draft[k]]))) }),
    onSuccess: (saved) => { queryClient.setQueryData(['password-health-settings'], saved); setDraft({}); toast.success(t('Réglages enregistrés.')); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible')),
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Password Health</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{t('Réservé à la mesure de robustesse intégrée aux pages de simulation — il n’existe pas d’outil séparé où une personne saisirait un vrai mot de passe dans l’application. L’analyse se fait uniquement dans le navigateur de la personne : Humely ne reçoit jamais le mot de passe, ni son empreinte.')}</p>
      </div>
      <section className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        {TOGGLES.map((toggle) => (
          <label key={toggle.key} className={`flex items-start justify-between gap-4 p-5 ${canManage && form && (!toggle.needs || form[toggle.needs]) ? 'cursor-pointer' : 'opacity-60'}`}>
            <span className="min-w-0"><span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{t(toggle.label)}</span><span className="mt-0.5 block text-xs leading-5 text-slate-500 dark:text-slate-400">{t(toggle.hint)}</span></span>
            <input type="checkbox" role="switch" checked={Boolean(form?.[toggle.key])} disabled={!canManage || !form || save.isPending || Boolean(toggle.needs && !form[toggle.needs])} onChange={(e) => setDraft((d) => ({ ...d, [toggle.key]: e.target.checked }))} className="mt-1 h-5 w-9 shrink-0 accent-violet-600" />
          </label>
        ))}
      </section>

      {canManage && <SaveBar dirty={changed.length > 0} saving={save.isPending} summary={changed.map((k) => t(TOGGLES.find((toggle) => toggle.key === k)?.label ?? k))} onSave={() => save.mutate()} onCancel={() => setDraft({})} />}
    </div>
  );
}
