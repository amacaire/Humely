"use client";

import { Moon, Sun } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import { applyTheme, resolveTheme, type ThemePreference } from '../lib/theme';
import { useT } from '../lib/i18n';
import { TOOL_BUTTON, TOOL_ICON } from './nav/topbar-styles';

type Preferences = { theme: ThemePreference };

/**
 * One click, next to the notification bell, to flip between light and dark right now — the full
 * Système/Clair/Sombre picker still lives in Réglages → Mon compte → Préférences for the "follow the
 * OS" choice, which a binary toggle can't express; this always lands on an explicit LIGHT or DARK.
 * Shares the same `['me','preferences']` query the rest of the app reads, so a change here is
 * reflected immediately everywhere (the settings page's own control, the authenticated layout's
 * `applyTheme` effect) without a reload.
 */
export function ThemeToggle() {
  const t = useT();
  const queryClient = useQueryClient();
  const { data: preferences } = useQuery<Preferences>({ queryKey: ['me', 'preferences'], queryFn: () => apiFetch('/me/preferences') });
  const current = resolveTheme(preferences?.theme);

  const save = useMutation({
    mutationFn: (theme: ThemePreference) => apiFetch<Preferences>('/me/preferences', { method: 'PUT', body: JSON.stringify({ theme }) }),
    onSuccess: (saved) => {
      queryClient.setQueryData(['me', 'preferences'], saved);
      applyTheme(saved.theme); // repaint immediately, don't wait on the layout effect's own re-render
    },
  });

  return (
    <button
      type="button"
      onClick={() => save.mutate(current === 'dark' ? 'LIGHT' : 'DARK')}
      disabled={save.isPending}
      aria-label={current === 'dark' ? t('Passer en mode clair') : t('Passer en mode sombre')}
      title={current === 'dark' ? t('Mode clair') : t('Mode sombre')}
      className={TOOL_BUTTON}
    >
      {current === 'dark' ? <Sun {...TOOL_ICON} aria-hidden /> : <Moon {...TOOL_ICON} aria-hidden />}
    </button>
  );
}
