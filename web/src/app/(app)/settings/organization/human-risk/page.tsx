"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { apiFetch } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { useToast } from '../../../../../lib/toast-context';
import { useT } from '../../../../../lib/i18n';

/** Same bounds as api/src/common/privacy-settings.ts. */
type PrivacySettings = { minGroupSize: number; resultsRetentionMonths: number | null; observationDays: number };
const OBSERVATION_MIN = 1;
const OBSERVATION_MAX = 90;
const FLOOR = 3;
const RETENTION_CHOICES: Array<number | null> = [null, 6, 12, 24, 36];
const CEILING = 50;
const RECOMMENDED = 5;

export default function OrganizationHumanRiskSettingsPage() {
  const t = useT();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery<PrivacySettings>({ queryKey: ['privacy-settings'], queryFn: () => apiFetch('/settings/privacy'), enabled: canManage });
  const [draft, setDraft] = useState<string | null>(null);
  const [observationDraft, setObservationDraft] = useState<string | null>(null);
  // undefined = unchanged; null = "keep until erased".
  const [retentionDraft, setRetentionDraft] = useState<number | null | undefined>(undefined);

  const save = useMutation({
    mutationFn: (body: Partial<PrivacySettings>) => apiFetch<PrivacySettings>('/settings/privacy', { method: 'PUT', body: JSON.stringify(body) }),
    onSuccess: (saved, body) => {
      queryClient.setQueryData(['privacy-settings'], saved);
      void queryClient.invalidateQueries({ queryKey: ['reports'] });
      void queryClient.invalidateQueries({ queryKey: ['risk'] });
      if (body.observationDays !== undefined) setObservationDraft(null);
      if (body.minGroupSize !== undefined) { setDraft(null); setRetentionDraft(undefined); }
      toast.success(body.observationDays !== undefined ? t('Période d’observation enregistrée.') : t('Réglages enregistrés. Les indicateurs de Risque humain sont recalculés en arrière-plan.'));
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible')),
  });

  if (!canManage) return <p className="text-sm text-slate-500 dark:text-slate-400">{t('Vous n’avez pas la permission de consulter ces réglages.')}</p>;
  if (!data) return <div role="status" className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none"><span className="sr-only">{t('Chargement…')}</span></div>;

  const value = draft ?? String(data.minGroupSize);
  const parsed = Number(value);
  const valid = Number.isInteger(parsed) && parsed >= FLOOR && parsed <= CEILING;
  const retention = retentionDraft === undefined ? data.resultsRetentionMonths : retentionDraft;
  const observation = observationDraft ?? String(data.observationDays);
  const observationParsed = Number(observation);
  const observationValid = Number.isInteger(observationParsed) && observationParsed >= OBSERVATION_MIN && observationParsed <= OBSERVATION_MAX;
  const privacyDirty = (draft !== null && parsed !== data.minGroupSize) || retention !== data.resultsRetentionMonths;
  const observationDirty = observationDraft !== null && observationParsed !== data.observationDays;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Human Risk</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{t('Deux réglages distincts : la')} <strong>{t('mesure')}</strong> {t('(combien de temps une campagne observe les réactions) et la')} <strong>{t('protection des résultats')}</strong> {t('(seuil d’affichage des chiffres collectifs, durée de conservation des résultats individuels).')}</p>
      </div>

      <h3 className="pt-2 text-xs font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">{t('Mesure')}</h3>
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <label htmlFor="observation-days" className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Période d’observation d’une campagne')}</label>
        <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
          {t('Le temps laissé aux destinataires pour réagir après le dernier envoi. À son terme, les résultats deviennent définitifs, le score est calculé et le rapport PDF part par e-mail ; les réactions plus tardives ne sont plus comptées. Plus elle est longue, plus vous prenez en compte les personnes absentes, mais plus les résultats arrivent tard. Recommandé : 7. Entre {min} et {max}.', { min: OBSERVATION_MIN, max: OBSERVATION_MAX })}
        </p>
        <div className="mt-4 flex items-center gap-3">
          <input id="observation-days" type="number" inputMode="numeric" min={OBSERVATION_MIN} max={OBSERVATION_MAX} step={1} value={observation} onChange={(e) => setObservationDraft(e.target.value)} aria-invalid={!observationValid} aria-describedby={observationValid ? 'observation-days-note' : 'observation-days-error'} className="h-11 w-24 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
          <span className="text-sm text-slate-600 dark:text-slate-400">{t('jours')}</span>
        </div>
        {observationValid
          ? <p id="observation-days-note" className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{t('S’applique aux campagnes dont l’envoi se termine après l’enregistrement : une campagne déjà terminée garde sa durée.')}</p>
          : <p id="observation-days-error" className="mt-2 text-xs text-rose-600">{t('Saisissez un nombre entier entre {min} et {max}.', { min: OBSERVATION_MIN, max: OBSERVATION_MAX })}</p>}
        <div className="mt-4 flex items-center gap-3">
          <button type="button" disabled={!observationDirty || !observationValid || save.isPending} onClick={() => save.mutate({ observationDays: observationParsed })} className="min-h-11 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-offset-2 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-40">{save.isPending ? t('Enregistrement…') : t('Enregistrer la période')}</button>
          {observationDirty && <button type="button" onClick={() => setObservationDraft(null)} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">{t('Annuler')}</button>}
        </div>
      </section>

      <h3 className="pt-4 text-xs font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">{t('Protection des résultats')}</h3>
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <label htmlFor="min-group-size" className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Taille minimale d’un groupe affiché')}</label>
        <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
          {t('En dessous de ce nombre de personnes mesurées, les chiffres collectifs ne sont pas affichés — ceux d’un groupe (service, département, groupe manuel) comme ceux de l’organisation entière : un taux calculé sur 2 ou 3 personnes revient presque à montrer un résultat individuel. Recommandé : {recommended}. Entre {min} et {max}.', { recommended: RECOMMENDED, min: FLOOR, max: CEILING })}
        </p>
        <div className="mt-4 flex items-center gap-3">
          <input id="min-group-size" type="number" inputMode="numeric" min={FLOOR} max={CEILING} step={1} value={value} onChange={(e) => setDraft(e.target.value)} aria-invalid={!valid} aria-describedby="min-group-size-error" className="h-11 w-24 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
          <span className="text-sm text-slate-600 dark:text-slate-400">{t('personnes')}</span>
        </div>
        {!valid && <p id="min-group-size-error" className="mt-2 text-xs text-rose-600">{t('Saisissez un nombre entier entre {min} et {max}.', { min: FLOOR, max: CEILING })}</p>}
      </section>

      <ul className="space-y-2 rounded-2xl bg-slate-50 dark:bg-slate-800 p-4 text-xs leading-5 text-slate-600 dark:text-slate-400">
        <li className="flex items-start gap-2"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden /><span><strong>{t('Rapports :')}</strong> {t('l’analyse par population masque les groupes plus petits, et un filtre sur un tel groupe n’affiche aucun chiffre, sauf pour les rôles autorisés à voir les résultats individuels.')}</span></li>
        <li className="flex items-start gap-2"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden /><span><strong>{t('Risque humain :')}</strong> {t('la maturité de l’organisation, celle d’un groupe, les comportements, les courbes et les exports n’apparaissent qu’à partir de ce nombre de personnes mesurées (« Données insuffisantes pour établir une mesure fiable » sinon). Un groupe qu’on pourrait reconstituer par différence avec d’autres chiffres est aussi masqué.')}</span></li>
        <li className="flex items-start gap-2"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden /><span><strong>{t('Cyber League :')}</strong> {t('le classement par équipes, l’objectif collectif et les indicateurs de pilotage masquent les groupes plus petits.')}</span></li>
        <li className="flex items-start gap-2"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden /><span>{t('Le masquage est appliqué côté serveur, y compris dans les exports PDF. Chaque modification est inscrite au journal d’audit.')}</span></li>
      </ul>


      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <label htmlFor="results-retention" className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Durée de conservation des résultats individuels')}</label>
        <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
          {t('Au-delà de cette durée après le lancement d’une campagne, ses résultats sont pseudonymisés chaque nuit : les chiffres de la campagne (taux, score, entonnoir) restent identiques, mais plus rien ne permet de savoir qui a cliqué, saisi ou signalé. Le parcours pédagogique de cette campagne et le niveau de robustesse de mot de passe éventuel sont supprimés. Irréversible.')}
        </p>
        <select id="results-retention" value={retention === null ? '' : String(retention)} onChange={(e) => setRetentionDraft(e.target.value === '' ? null : Number(e.target.value))} className="mt-4 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm">
          {RETENTION_CHOICES.map((c) => <option key={c ?? 'forever'} value={c === null ? '' : String(c)}>{c === null ? t('Jusqu’à l’effacement de la personne') : t('{count, plural, one {# mois} other {# mois}}', { count: c })}</option>)}
        </select>
        {retention !== null && retention !== data.resultsRetentionMonths && <p role="status" className="mt-2 text-xs text-amber-700 dark:text-amber-400">{t('Les résultats des campagnes lancées il y a plus de {count} mois seront pseudonymisés dès la nuit prochaine.', { count: retention })}</p>}
      </section>

      <div className="flex items-center gap-3">
        <button type="button" disabled={!privacyDirty || !valid || save.isPending} onClick={() => save.mutate({ minGroupSize: parsed, resultsRetentionMonths: retention })} className="min-h-11 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-offset-2 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-40">{save.isPending ? t('Enregistrement…') : t('Enregistrer')}</button>
        {(draft !== null || retentionDraft !== undefined) && <button type="button" onClick={() => { setDraft(null); setRetentionDraft(undefined); }} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">{t('Annuler')}</button>}
      </div>
    </div>
  );
}
