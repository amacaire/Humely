"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { apiFetch } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { useToast } from '../../../../../lib/toast-context';

/** Same bounds as api/src/common/privacy-settings.ts. */
type PrivacySettings = { minGroupSize: number; resultsRetentionMonths: number | null; observationDays: number };
const OBSERVATION_MIN = 1;
const OBSERVATION_MAX = 90;
const FLOOR = 3;
const RETENTION_CHOICES: Array<{ value: number | null; label: string }> = [
  { value: null, label: 'Jusqu’à l’effacement de la personne' },
  { value: 6, label: '6 mois' },
  { value: 12, label: '12 mois' },
  { value: 24, label: '24 mois' },
  { value: 36, label: '36 mois' },
];
const CEILING = 50;
const RECOMMENDED = 5;

export default function OrganizationHumanRiskSettingsPage() {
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
    onSuccess: (saved) => {
      queryClient.setQueryData(['privacy-settings'], saved);
      void queryClient.invalidateQueries({ queryKey: ['reports'] });
      void queryClient.invalidateQueries({ queryKey: ['risk'] });
      setDraft(null);
      setRetentionDraft(undefined);
      setObservationDraft(null);
      toast.success('Réglages enregistrés. Les indicateurs de Risque humain sont recalculés en arrière-plan.');
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Enregistrement impossible'),
  });

  if (!canManage) return <p className="text-sm text-slate-500 dark:text-slate-400">Vous n’avez pas la permission de consulter ces réglages.</p>;
  if (!data) return <div role="status" className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none"><span className="sr-only">Chargement…</span></div>;

  const value = draft ?? String(data.minGroupSize);
  const parsed = Number(value);
  const valid = Number.isInteger(parsed) && parsed >= FLOOR && parsed <= CEILING;
  const retention = retentionDraft === undefined ? data.resultsRetentionMonths : retentionDraft;
  const observation = observationDraft ?? String(data.observationDays);
  const observationParsed = Number(observation);
  const observationValid = Number.isInteger(observationParsed) && observationParsed >= OBSERVATION_MIN && observationParsed <= OBSERVATION_MAX;
  const dirty = (draft !== null && parsed !== data.minGroupSize) || retention !== data.resultsRetentionMonths || (observationDraft !== null && observationParsed !== data.observationDays);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Human Risk</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">Réglages de mesure et de confidentialité des résultats : seuil d’affichage des groupes (Rapports, Risque humain, Cyber League), période d’observation des campagnes et durée de conservation des résultats individuels.</p>
      </div>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <label htmlFor="min-group-size" className="block text-sm font-semibold text-slate-900 dark:text-slate-100">Taille minimale d’un groupe affiché</label>
        <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
          En dessous de ce nombre de personnes, les chiffres d’un groupe (service, département, groupe manuel) ne sont pas affichés : un taux calculé sur 2 ou 3 personnes revient presque à montrer un résultat individuel. Recommandé : {RECOMMENDED}. Entre {FLOOR} et {CEILING}.
        </p>
        <div className="mt-4 flex items-center gap-3">
          <input id="min-group-size" type="number" inputMode="numeric" min={FLOOR} max={CEILING} step={1} value={value} onChange={(e) => setDraft(e.target.value)} aria-invalid={!valid} aria-describedby="min-group-size-error" className="h-11 w-24 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
          <span className="text-sm text-slate-600 dark:text-slate-400">personnes</span>
        </div>
        {!valid && <p id="min-group-size-error" className="mt-2 text-xs text-rose-600">Saisissez un nombre entier entre {FLOOR} et {CEILING}.</p>}
      </section>

      <ul className="space-y-2 rounded-2xl bg-slate-50 dark:bg-slate-800 p-4 text-xs leading-5 text-slate-600 dark:text-slate-400">
        <li className="flex items-start gap-2"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden /><span><strong>Rapports</strong> : l’analyse par population masque les groupes plus petits, et un filtre sur un tel groupe n’affiche aucun chiffre, sauf pour les rôles autorisés à voir les résultats individuels.</span></li>
        <li className="flex items-start gap-2"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden /><span><strong>Risque humain</strong> : le score d’un groupe n’est calculé et affiché qu’à partir de ce nombre de personnes mesurées ; un changement relance le calcul en arrière-plan.</span></li>
        <li className="flex items-start gap-2"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden /><span><strong>Cyber League</strong> : le classement par équipes, l’objectif collectif et les indicateurs de pilotage masquent les groupes plus petits.</span></li>
        <li className="flex items-start gap-2"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden /><span>Le masquage est appliqué côté serveur, y compris dans les exports PDF. Chaque modification est inscrite au journal d’audit.</span></li>
      </ul>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <label htmlFor="observation-days" className="block text-sm font-semibold text-slate-900 dark:text-slate-100">Période d’observation d’une campagne</label>
        <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
          Le temps laissé aux destinataires pour réagir après le dernier envoi. À son terme, les résultats deviennent définitifs, le score est calculé et le rapport PDF part par e-mail ; les réactions plus tardives ne sont plus comptées. Plus elle est longue, plus vous prenez en compte les personnes absentes, mais plus les résultats arrivent tard. Recommandé : 7. Entre {OBSERVATION_MIN} et {OBSERVATION_MAX}.
        </p>
        <div className="mt-4 flex items-center gap-3">
          <input id="observation-days" type="number" inputMode="numeric" min={OBSERVATION_MIN} max={OBSERVATION_MAX} step={1} value={observation} onChange={(e) => setObservationDraft(e.target.value)} aria-invalid={!observationValid} aria-describedby={observationValid ? 'observation-days-note' : 'observation-days-error'} className="h-11 w-24 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm" />
          <span className="text-sm text-slate-600 dark:text-slate-400">jours</span>
        </div>
        {observationValid
          ? <p id="observation-days-note" className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">S’applique aux campagnes dont l’envoi se termine après l’enregistrement : une campagne déjà terminée garde sa durée.</p>
          : <p id="observation-days-error" className="mt-2 text-xs text-rose-600">Saisissez un nombre entier entre {OBSERVATION_MIN} et {OBSERVATION_MAX}.</p>}
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <label htmlFor="results-retention" className="block text-sm font-semibold text-slate-900 dark:text-slate-100">Durée de conservation des résultats individuels</label>
        <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
          Au-delà de cette durée après le lancement d’une campagne, ses résultats sont pseudonymisés chaque nuit : les chiffres de la campagne (taux, score, entonnoir) restent identiques, mais plus rien ne permet de savoir qui a cliqué, saisi ou signalé. Le parcours pédagogique de cette campagne et le niveau de robustesse de mot de passe éventuel sont supprimés. Irréversible.
        </p>
        <select id="results-retention" value={retention === null ? '' : String(retention)} onChange={(e) => setRetentionDraft(e.target.value === '' ? null : Number(e.target.value))} className="mt-4 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm">
          {RETENTION_CHOICES.map((c) => <option key={c.label} value={c.value === null ? '' : String(c.value)}>{c.label}</option>)}
        </select>
        {retention !== null && retention !== data.resultsRetentionMonths && <p role="status" className="mt-2 text-xs text-amber-700 dark:text-amber-400">Les résultats des campagnes lancées il y a plus de {retention} mois seront pseudonymisés dès la nuit prochaine.</p>}
      </section>

      <div className="flex items-center gap-3">
        <button type="button" disabled={!dirty || !valid || !observationValid || save.isPending} onClick={() => save.mutate({ minGroupSize: parsed, resultsRetentionMonths: retention, observationDays: observationParsed })} className="min-h-11 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-offset-2 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-40">{save.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
        {(draft !== null || retentionDraft !== undefined || observationDraft !== null) && <button type="button" onClick={() => { setDraft(null); setRetentionDraft(undefined); setObservationDraft(null); }} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">Annuler</button>}
      </div>
    </div>
  );
}
