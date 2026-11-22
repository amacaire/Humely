// Pure rules of the employee profile page: which tabs exist for this member, where an old link lands, and how a record's origin is worded.

import { inFrench, type Translator } from './employee-i18n';
import { tx } from './i18n';

export type ProfileTab = 'trainings' | 'simulations' | 'changes' | 'settings';

/** Links made before the profile was reorganised keep working: they land on the tab that now holds that content. */
const LEGACY_TABS: Record<string, ProfileTab> = { overview: 'trainings', progress: 'trainings', trainings: 'trainings', campaigns: 'simulations', changes: 'changes', settings: 'settings' };

export function availableTabs(access: { trainings: boolean; simulations: boolean; settings: boolean }): ProfileTab[] {
  return [...(access.trainings ? (['trainings'] as const) : []), ...(access.simulations ? (['simulations'] as const) : []), 'changes' as const, ...(access.settings ? (['settings'] as const) : [])];
}

/** The tab to show: the one asked for (also under its old name) if the member may see it, else the first they can. */
export function resolveTab(requested: string | null | undefined, available: ProfileTab[]): ProfileTab {
  const wanted = requested ? (requested in LEGACY_TABS ? LEGACY_TABS[requested] : (requested as ProfileTab)) : undefined;
  return wanted && available.includes(wanted) ? wanted : available[0] ?? 'changes';
}

export const TAB_LABELS: Record<ProfileTab, string> = { trainings: tx('Formations'), simulations: tx('Simulations'), changes: tx('Historique'), settings: tx('Paramètres') };

/** How the person came to be here, as the record says it (employees.source), with the last directory sync when there is one. */
export function sourceWords(source: string | null | undefined, lastSyncedAt: string | null | undefined, now: Date = new Date(), t: Translator = inFrench): string | null {
  if (source === 'MICROSOFT_ENTRA') {
    if (!lastSyncedAt) return t('Synchronisé depuis Microsoft 365');
    const days = Math.floor((now.getTime() - new Date(lastSyncedAt).getTime()) / 86_400_000);
    return t('Synchronisé depuis Microsoft 365 {when}', { when: days <= 0 ? t('aujourd’hui') : days === 1 ? t('hier') : t('il y a {days} j', { days }) });
  }
  if (source === 'GOOGLE_WORKSPACE') {
    if (!lastSyncedAt) return t('Synchronisé depuis Google Workspace');
    const days = Math.floor((now.getTime() - new Date(lastSyncedAt).getTime()) / 86_400_000);
    return t('Synchronisé depuis Google Workspace {when}', { when: days <= 0 ? t('aujourd’hui') : days === 1 ? t('hier') : t('il y a {days} j', { days }) });
  }
  if (source === 'CSV') return t('Ajouté par import CSV');
  if (source === 'MANUAL') return t('Ajouté à la main');
  return null;
}
