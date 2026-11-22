"use client";

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../../lib/api';
import { useToast } from '../../../../../lib/toast-context';
import { tx, useT } from '../../../../../lib/i18n';
import { SettingsPageHeader } from '../../../../../components/settings/SettingsPageHeader';
import { SaveBar } from '../../../../../components/settings/SaveBar';
import { LanguageSwitcher } from '../../../../../components/i18n/LanguageSwitcher';

type Preferences = { theme: 'SYSTEM' | 'LIGHT' | 'DARK'; language?: 'fr' | 'en' };

const THEMES: { value: Preferences['theme']; label: string }[] = [
  { value: 'SYSTEM', label: tx('Système') },
  { value: 'LIGHT', label: tx('Clair') },
  { value: 'DARK', label: tx('Sombre') },
];
const FIELD_LABELS: Record<keyof Preferences, string> = { theme: tx('Apparence'), language: tx('Langue') };

/** Personal — follows the account across every organization it belongs to. Two different people in
 * the SAME organization can each have their own theme and language (see docs/architecture/settings.md). No personal time zone (dates follow
 * the organisation's). The language applies and is saved on its own (LanguageSwitcher), the theme goes through "Enregistrer". */
export default function PreferencesPage() {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery<Preferences>({ queryKey: ['me', 'preferences'], queryFn: () => apiFetch('/me/preferences') });

  const [draft, setDraft] = useState<Partial<Preferences>>({});
  const form: Preferences | undefined = data ? { ...data, ...draft } : undefined;
  const changed = data ? (Object.keys(draft) as (keyof Preferences)[]).filter((k) => draft[k] !== data[k]) : [];

  const save = useMutation({
    mutationFn: () => apiFetch<Preferences>('/me/preferences', { method: 'PUT', body: JSON.stringify(draft) }),
    onSuccess: (saved) => { queryClient.setQueryData(['me', 'preferences'], saved); setDraft({}); toast.success(t('Préférences enregistrées.')); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible')),
  });

  return (
    <div className="space-y-6">
      <SettingsPageHeader title={t('Préférences')} description={t('Ces réglages sont personnels : ils suivent votre compte, quelle que soit l’organisation affichée.')} />

      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5 dark:border-slate-800 dark:bg-slate-900">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Apparence')}</span>
          <div className="flex gap-2">
            {THEMES.map((theme) => (
              <button
                key={theme.value}
                type="button"
                onClick={() => setDraft((d) => ({ ...d, theme: theme.value }))}
                aria-pressed={form?.theme === theme.value}
                className={`min-h-10 flex-1 rounded-lg border px-3 text-sm font-semibold ${form?.theme === theme.value ? 'border-slate-950 bg-slate-950 text-white dark:border-violet-500 dark:bg-violet-600' : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`}
              >
                {t(theme.label)}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500">{t('« Système » suit le réglage d’apparence de votre appareil et se met à jour automatiquement s’il change.')}</p>
        </label>

        <div>
          <span id="pref-language-label" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Langue de l’application')}</span>
          <LanguageSwitcher id="pref-language" />
          <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500">{t('S’applique tout de suite, sans passer par « Enregistrer ». Les écrans pas encore traduits restent en français.')}</p>
        </div>

        <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-xs leading-5 text-slate-600 dark:bg-slate-800 dark:text-slate-400">{t('Les dates s’affichent à l’heure de votre appareil. Les heures des rapports, de la Cyber League, des campagnes programmées et des automatisations suivent le fuseau de l’organisation (Paramètres → Général).')}</p>
      </section>

      <SaveBar dirty={changed.length > 0} saving={save.isPending} summary={changed.map((k) => t(FIELD_LABELS[k]))} onSave={() => save.mutate()} onCancel={() => setDraft({})} />
    </div>
  );
}
