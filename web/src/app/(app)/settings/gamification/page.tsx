"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '../../../../lib/auth-context';
import { tx, useLocale, useT } from '../../../../lib/i18n';
import { gamificationApi } from '../../../../lib/gamification-api';
import type { DisplayMode, GamificationSettings } from '../../../../lib/gamification-types';
import { useToast } from '../../../../lib/toast-context';
import { SubscriptionRequiredNotice, isSubscriptionRequired } from '../../../../components/billing/SubscriptionRequiredNotice';
import { HelpLink } from '../../../../components/help/HelpLink';

/** The Cyber League competition itself — reserved to the Pro plan (api: billing/plan-features.ts). */
const RANKING_KEYS = new Set<keyof GamificationSettings>(['leaderboard', 'leaderboardTeams', 'recognition', 'leaderboardIndividual']);

const TOGGLES: { key: keyof Omit<GamificationSettings, 'displayMode' | 'enabledAt' | 'leagueIncluded'>; label: string; hint: string; needs?: keyof GamificationSettings }[] = [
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

export default function GamificationSettingsPage() {
  const t = useT();
  const locale = useLocale();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, error } = useQuery({ queryKey: ['gamification-settings'], queryFn: gamificationApi.settings, retry: (n, e) => !isSubscriptionRequired(e) && n < 2 });
  const [draft, setDraft] = useState<GamificationSettings | null>(null);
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
  const disabled = (needs?: keyof GamificationSettings, key?: keyof GamificationSettings) => !canManage || (!leagueIncluded && key !== undefined && RANKING_KEYS.has(key)) || (needs ? !form[needs] : false);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Cyber League</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{t('Choisissez ce que vos collaborateurs voient. Les réglages prudents sont appliqués par défaut : classement par équipes, podium mensuel, classement individuel complet désactivé, affichage anonyme. Dans tous les cas, seuls les collaborateurs qui ont choisi de participer apparaissent sur le podium et dans les classements : les autres gardent leurs points pour eux.')}</p>
        <p className="mt-2"><HelpLink slug="activer-cyber-league" label={t('Guide : activer la Cyber League')} /></p>
      </div>

      {!leagueIncluded && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          {t('Les classements de la Cyber League (podium du mois, « Employé Cyber du Mois », classement, palmarès et équipes) sont inclus dans l’offre Pro. Vos collaborateurs gagnent déjà des XP, des niveaux et des badges, et relèvent des défis.')}{' '}
          {canManage && <Link href="/settings/organization/subscription" className="font-semibold underline">{t('Voir les offres')}</Link>}
        </p>
      )}

      <section className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        {TOGGLES.map((toggle) => (
          <label key={toggle.key} className={`flex items-start justify-between gap-4 p-5 ${disabled(toggle.needs, toggle.key) ? 'opacity-60' : 'cursor-pointer'}`}>
            <span className="min-w-0"><span className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{t(toggle.label)}{RANKING_KEYS.has(toggle.key) && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-700 dark:bg-violet-950 dark:text-violet-300">Pro</span>}</span><span className="mt-0.5 block text-xs leading-5 text-slate-500 dark:text-slate-400">{t(toggle.hint)}</span></span>
            <input type="checkbox" role="switch" checked={Boolean(form[toggle.key])} disabled={disabled(toggle.needs, toggle.key)} onChange={(e) => set({ [toggle.key]: e.target.checked })} className="mt-1 h-5 w-9 shrink-0 accent-violet-600" />
          </label>
        ))}
      </section>

      <fieldset disabled={!canManage || !leagueIncluded || !(form.leaderboardIndividual || form.recognition) || !form.leaderboard || !form.enabled} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 disabled:opacity-60">
        <legend className="px-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Affichage des personnes (podium et classement individuel)')}</legend>
        <div className="mt-2 space-y-2">
          {MODES.map((m) => (
            <label key={m.value} className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-100 dark:border-slate-800 p-3 has-[:checked]:border-violet-300 has-[:checked]:bg-violet-50">
              <input type="radio" name="displayMode" value={m.value} checked={form.displayMode === m.value} onChange={() => set({ displayMode: m.value })} className="mt-1 accent-violet-600" />
              <span><span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{t(m.label)}</span><span className="block text-xs text-slate-500 dark:text-slate-400">{t(m.hint)}</span></span>
            </label>
          ))}
        </div>
      </fieldset>

      <p className="flex items-start gap-2 rounded-2xl bg-slate-50 dark:bg-slate-800 p-4 text-xs leading-5 text-slate-600 dark:text-slate-400"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden />{t('L’XP ne remplace pas le score de Risque humain et ne l’influence pas. Aucun classement n’affiche de clics, d’erreurs ou de score de risque, et les badges ne sont jamais disciplinaires. Le masquage est appliqué côté serveur, pour les collaborateurs comme pour les managers : ceux-ci ne voient les noms que si vous activez « Les managers voient les noms », et vos collaborateurs en sont alors informés.')}</p>

      {canManage ? (
        <div className="flex items-center gap-3">
          <button type="button" disabled={!draft || save.isPending} onClick={() => draft && save.mutate(draft)} className="min-h-11 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-offset-2 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-40">{save.isPending ? t('Enregistrement…') : t('Enregistrer')}</button>
          {draft && <button type="button" onClick={() => setDraft(null)} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">{t('Annuler')}</button>}
          {form.enabledAt && <span className="text-xs text-slate-400 dark:text-slate-500">{t('Activée le {date}', { date: new Date(form.enabledAt).toLocaleDateString(locale) })}</span>}
        </div>
      ) : <p className="text-xs text-slate-500 dark:text-slate-400">{t('Vous n’avez pas la permission de modifier ces réglages.')}</p>}
    </div>
  );
}
