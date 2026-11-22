"use client";

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { LANGUAGES, setLanguage, tr, useLanguage, useT, type Language } from '../../lib/i18n';
import { useToast } from '../../lib/toast-context';

type Preferences = { theme: 'SYSTEM' | 'LIGHT' | 'DARK'; language: Language };

/**
 * The interface language is personal, like the theme: it follows the account across organisations. It applies the moment it is chosen and is saved
 * on its own (no "Enregistrer" step), then put back if the save fails, so the screen never shows a language the account does not have.
 */
export function LanguageSwitcher({ id = 'ui-language' }: { id?: string }) {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const current = useLanguage();

  const save = useMutation({
    mutationFn: (language: Language) => apiFetch<Preferences>('/me/preferences', { method: 'PUT', body: JSON.stringify({ language }) }),
    onMutate: (language) => {
      const previous = current;
      setLanguage(language);
      queryClient.setQueryData<Preferences>(['me', 'preferences'], (old) => (old ? { ...old, language } : old));
      return { previous };
    },
    onSuccess: (saved) => queryClient.setQueryData(['me', 'preferences'], saved),
    onError: (cause, _language, context) => {
      if (context) {
        setLanguage(context.previous);
        queryClient.setQueryData<Preferences>(['me', 'preferences'], (old) => (old ? { ...old, language: context.previous } : old));
      }
      toast.error(cause instanceof Error ? cause.message : tr('Enregistrement impossible'));
    },
  });

  return (
    <div role="group" aria-label={t('Langue de l’application')} id={id} className="flex flex-wrap gap-2">
      {LANGUAGES.map((l) => (
        <button
          key={l.value}
          type="button"
          lang={l.value}
          aria-pressed={current === l.value}
          disabled={save.isPending}
          onClick={() => { if (l.value !== current) save.mutate(l.value); }}
          className={`min-h-11 min-w-32 rounded-xl border px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-1 disabled:opacity-60 ${current === l.value ? 'border-slate-950 bg-slate-950 text-white dark:border-violet-500 dark:bg-violet-600' : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}
