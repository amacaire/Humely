"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '../../../../lib/auth-context';
import { tx, useLocale, useT } from '../../../../lib/i18n';
import { gamificationApi } from '../../../../lib/gamification-api';
import type { DisplayMode, GamificationSettings } from '../../../../lib/gamification-types';
import { useToast } from '../../../../lib/toast-context';
import { SubscriptionRequiredNotice, isSubscriptionRequired } from '../../../../components/billing/SubscriptionRequiredNotice';
import { SaveBar } from '../../../../components/settings/SaveBar';
import { SettingsFacts, SettingsSection, SettingsToggle } from '../../../../components/settings/SettingsForm';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { leagueVisibility, sensitiveLeagueChanges } from '../../../../lib/league-settings';
import { Eye, Users } from 'lucide-react';

/** The Cyber League competition itself — reserved to the Pro plan (api: billing/plan-features.ts). */
const RANKING_KEYS = new Set<keyof GamificationSettings>(['leaderboard', 'leaderboardTeams', 'recognition', 'leaderboardIndividual']);

type ToggleKey = keyof Omit<GamificationSettings, 'displayMode' | 'enabledAt' | 'leagueIncluded'>;
const TOGGLES: { key: ToggleKey; label: string; hint: string; needs?: keyof GamificationSettings }[] = [
  { key: 'enabled', label: tx('Activer la Cyber League'), hint: tx('Interrupteur général. Désactivé, plus rien n’est attribué ni affiché ; l’historique reste conservé.') },
  { key: 'xp', label: tx('Points d’expérience (XP) et niveaux'), hint: tx('Récompense les signalements, formations et simulations bien gérées.'), needs: 'enabled' },
  { key: 'badges', label: tx('Badges'), hint: tx('Réussites à débloquer, avec des paliers Bronze à Platine.'), needs: 'enabled' },
  { key: 'challenges', label: tx('Défis'), hint: tx('Défi hebdomadaire et défis personnels.'), needs: 'xp' },
  { key: 'streaks', label: tx('Séries'), hint: tx('Bons réflexes consécutifs. Une période sans campagne ne casse jamais une série.'), needs: 'enabled' },
  { key: 'leaderboard', label: tx('Classements'), hint: tx('Autorise l’affichage de classements (les deux options ci-dessous en dépendent).'), needs: 'xp' },
  { key: 'leaderboardTeams', label: tx('Classement par équipes'), hint: tx('Scores normalisés ; les groupes sous le seuil de confidentialité de l’organisation (Paramètres → Human Risk) sont masqués, comme dans les Rapports et le Risque humain.'), needs: 'leaderboard' },
  { key: 'recognition', label: tx('Podium et « Employé Cyber du Mois »'), hint: tx('Met à l’honneur les 3 premiers de chaque mois et décerne le titre à la clôture, parmi les collaborateurs qui ont choisi de participer. Ne montre que le podium, pas le classement complet ; l’affichage suit le mode ci-dessous.'), needs: 'leaderboard' },
  { key: 'cyberHealth', label: tx('« Mon Cyber Health » dans Mon espace'), hint: tx('Une section personnelle, sans note ni classement : où en sont ses réflexes, ses points forts et ses prochaines étapes. Indépendante de la Cyber League : elle reste disponible si celle-ci est désactivée.') },
  { key: 'managerNames', label: tx('Les managers voient les noms'), hint: tx('Les personnes qui peuvent voir les employés voient le classement avec le nom des participants, et le niveau, les points et les badges de chacun (liste et fiche employé). Chaque collaborateur en est informé sur sa page Cyber League et dans « Mon espace ». Désactivé, les managers voient exactement ce que voient les collaborateurs.'), needs: 'enabled' },
  { key: 'leaderboardIndividual', label: tx('Classement individuel'), hint: tx('Désactivé par défaut. À activer si votre culture s’y prête ; l’affichage reste protégé par le mode ci-dessous.'), needs: 'leaderboard' },
];

const MODES: { value: DisplayMode; label: string; hint: string }[] = [
  { value: 'ANONYMOUS', label: tx('Anonyme'), hint: tx('Niveau et rang uniquement (« Sentinelle #3 »). Recommandé.') },
  { value: 'INITIALS', label: tx('Initiales'), hint: tx('Initiales de la personne (« C.D. »).') },
  { value: 'NAMES', label: tx('Prénom et initiale'), hint: tx('Prénom et initiale du nom (« Camille D. »).') },
];

const ANCHOR: Record<ToggleKey, string> = { enabled: 'gam-enabled', xp: 'gam-xp', badges: 'gam-badges', challenges: 'gam-challenges', streaks: 'gam-streaks', leaderboard: 'gam-leaderboard', leaderboardTeams: 'gam-teams', recognition: 'gam-recognition', cyberHealth: 'gam-health', managerNames: 'gam-managers', leaderboardIndividual: 'gam-individual' };
const toggle = (key: ToggleKey) => TOGGLES.find((x) => x.key === key)!;
const CHANGE_LABEL: Partial<Record<keyof GamificationSettings, string>> = Object.fromEntries([...TOGGLES.map((x) => [x.key, x.label]), ['displayMode', tx('Affichage des personnes (podium et classement individuel)')]]);

export default function GamificationSettingsPage() {
  const t = useT();
  const locale = useLocale();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, error } = useQuery({ queryKey: ['gamification-settings'], queryFn: gamificationApi.settings, retry: (n, e) => !isSubscriptionRequired(e) && n < 2 });
  const [draft, setDraft] = useState<GamificationSettings | null>(null);
  const [confirming, setConfirming] = useState(false);
  const form = draft ?? data;

  const save = useMutation({
    // `leagueIncluded` is read-only: the server's sanitizer drops it, nothing else to strip here.
    mutationFn: (settings: GamificationSettings) => gamificationApi.saveSettings(settings),
    onSuccess: (saved) => {
      queryClient.setQueryData(['gamification-settings'], saved);
      void queryClient.invalidateQueries({ queryKey: ['gamification'] });
      setDraft(null);
      toast.success(t('Réglages enregistrés. L’historique est pris en compte en arrière-plan.'));
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible')),
  });

  if (!form && isSubscriptionRequired(error)) return <div><SubscriptionRequiredNotice feature={t('la Cyber League')} canManage={canManage} /></div>;
  if (!form) return <div role="status" className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none"><span className="sr-only">{t('Chargement…')}</span></div>;
  const set = (patch: Partial<GamificationSettings>) => setDraft({ ...form, ...patch });
  const leagueIncluded = form.leagueIncluded !== false;
  const blocked = (key: ToggleKey) => !canManage || (!leagueIncluded && RANKING_KEYS.has(key)) || (toggle(key).needs ? !form[toggle(key).needs!] : false);
  const changedKeys = data && draft ? (Object.keys(CHANGE_LABEL) as Array<keyof GamificationSettings>).filter((k) => draft[k] !== data[k]) : [];
  const sensitive = data && draft ? sensitiveLeagueChanges(data, draft) : [];
  const visibility = leagueVisibility(form, leagueIncluded);

  const row = (key: ToggleKey, extra?: { badge?: boolean; note?: string }) => (
    <SettingsToggle
      key={key}
      id={ANCHOR[key]}
      label={t(toggle(key).label)}
      description={t(toggle(key).hint)}
      checked={Boolean(form[key])}
      disabled={blocked(key)}
      onChange={(next) => set({ [key]: next })}
      badge={extra?.badge ? <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-800 dark:bg-violet-500/20 dark:text-violet-200">{t('Pro')}</span> : undefined}
      consequence={extra?.note ? { off: extra.note } : undefined}
    />
  );

  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-sm leading-6 text-slate-700 dark:text-slate-300">{t('Choisissez ce que vos collaborateurs voient. Les réglages prudents sont appliqués par défaut : classement par équipes, podium mensuel, classement individuel complet désactivé, affichage anonyme. Dans tous les cas, seuls les collaborateurs qui ont choisi de participer apparaissent sur le podium et dans les classements : les autres gardent leurs points pour eux.')}</p>

      {!leagueIncluded && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          {t('Les classements de la Cyber League (podium du mois, « Employé Cyber du Mois », classement, palmarès et équipes) sont inclus dans l’offre Pro. Vos collaborateurs gagnent déjà des XP, des niveaux et des badges, et relèvent des défis.')}{' '}
          {canManage && <Link href="/settings/organization/subscription" className="font-semibold underline">{t('Voir les offres')}</Link>}
        </p>
      )}

      <div className="grid items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 space-y-6">
          <SettingsSection id="gam-section-activation" title={t('Activation')} description={form.enabledAt ? t('Activée le {date}', { date: new Date(form.enabledAt).toLocaleDateString(locale) }) : t('Le réglage général de la gamification.')}>
            {row('enabled')}
            {row('cyberHealth')}
          </SettingsSection>

          <SettingsSection id="gam-section-rewards" title={t('Récompenses')} description={t('Ce que gagnent vos collaborateurs en bons réflexes.')}>
            {row('xp')}
            {row('badges')}
            {row('challenges')}
            {row('streaks')}
          </SettingsSection>

          <SettingsSection id="gam-section-ranking" title={t('Classements et reconnaissance')} description={t('Réservés à l’offre Pro. Ils respectent le seuil de confidentialité de l’organisation.')}>
            {row('leaderboard', { badge: true })}
            {row('leaderboardTeams', { badge: true })}
            {row('recognition', { badge: true })}
            {row('leaderboardIndividual', { badge: true })}
          </SettingsSection>

          <SettingsSection id="gam-section-people" title={t('Ce que voient les personnes')} description={t('Les noms, côté managers, et le mode d’affichage des participants.')}>
            {row('managerNames')}
            <div id="gam-display" className="py-5">
              <fieldset disabled={!canManage || !leagueIncluded || !(form.leaderboardIndividual || form.recognition) || !form.leaderboard || !form.enabled} className="disabled:opacity-60">
                <legend className="text-sm font-medium text-slate-900 dark:text-slate-100">{t('Affichage des personnes (podium et classement individuel)')}</legend>
                <div className="mt-3 space-y-2">
                  {MODES.map((m) => (
                    <label key={m.value} className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 has-[:checked]:border-violet-300 has-[:checked]:bg-violet-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400 dark:border-slate-700 dark:has-[:checked]:border-violet-500/50 dark:has-[:checked]:bg-violet-500/10">
                      <input type="radio" name="displayMode" value={m.value} checked={form.displayMode === m.value} onChange={() => set({ displayMode: m.value })} className="mt-1 accent-violet-600" />
                      <span><span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{t(m.label)}</span><span className="block text-xs text-slate-600 dark:text-slate-400">{t(m.hint)}</span></span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          </SettingsSection>
        </div>

        <aside aria-labelledby="gam-summary" className="order-first space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 2xl:order-none 2xl:sticky 2xl:top-24">
          <h2 id="gam-summary" className="flex items-center gap-2 text-base font-semibold text-slate-950 dark:text-slate-100"><Eye size={16} aria-hidden className="text-violet-600 dark:text-violet-400" />{t('Ce que verra chacun')}</h2>
          {!visibility.active && <p className="text-[13px] leading-5 text-slate-700 dark:text-slate-300">{t('La Cyber League est désactivée : plus rien n’est attribué ni affiché ; l’historique reste conservé.')}</p>}
          <div className="grid gap-x-8 gap-y-4 md:grid-cols-2 2xl:grid-cols-1">
          <div>
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"><Users size={13} aria-hidden />{t('Vos collaborateurs')}</h3>
            {visibility.employees.length > 0 ? <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[13px] leading-5 text-slate-800 marker:text-slate-400 dark:text-slate-200">{visibility.employees.map((line) => <li key={line}>{line}</li>)}</ul> : <p className="mt-1.5 text-[13px] text-slate-600 dark:text-slate-400">{t('Rien.')}</p>}
          </div>
          {visibility.managers.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Vos managers')}</h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[13px] leading-5 text-slate-800 marker:text-slate-400 dark:text-slate-200">{visibility.managers.map((line) => <li key={line}>{line}</li>)}</ul>
            </div>
          )}
          </div>
          {visibility.never.length > 0 && <p className="border-t border-slate-100 pt-3 text-xs leading-5 text-slate-600 dark:border-slate-800 dark:text-slate-400">{visibility.never[0]}</p>}
        </aside>
      </div>

      <section aria-labelledby="gam-guards" className="rounded-2xl border border-slate-200/80 bg-white px-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 id="gam-guards" className="border-b border-slate-100 py-4 text-base font-semibold text-slate-950 dark:border-slate-800 dark:text-slate-100">{t('Garde-fous')}</h2>
        <SettingsFacts items={[{ text: t('L’XP ne remplace pas le score de Risque humain et ne l’influence pas. Aucun classement n’affiche de clics, d’erreurs ou de score de risque, et les badges ne sont jamais disciplinaires. Le masquage est appliqué côté serveur, pour les collaborateurs comme pour les managers : ceux-ci ne voient les noms que si vous activez « Les managers voient les noms », et vos collaborateurs en sont alors informés.') }]} />
      </section>

      {canManage
        ? <SaveBar dirty={changedKeys.length > 0} saving={save.isPending} summary={[...new Set(changedKeys.map((k) => t(CHANGE_LABEL[k] ?? String(k))))]} onSave={() => (sensitive.length > 0 ? setConfirming(true) : draft && save.mutate(draft))} onCancel={() => setDraft(null)} />
        : <p className="text-xs text-slate-600 dark:text-slate-400">{t('Vous n’avez pas la permission de modifier ces réglages.')}</p>}

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => { setConfirming(false); if (draft) save.mutate(draft); }}
        title={t('Enregistrer ces changements ?')}
        consequences={sensitive}
        confirmLabel={t('Enregistrer')}
        tone="warning"
        pending={save.isPending}
      />
    </div>
  );
}
