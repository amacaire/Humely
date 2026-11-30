"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, Check } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { apiFetch } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { useT } from '../../../../../lib/i18n';
import { clampInt, MIN_GROUP_CEILING, MIN_GROUP_FLOOR, MIN_GROUP_RECOMMENDED, observationConsequence, OBSERVATION_MAX, OBSERVATION_MIN, OBSERVATION_RECOMMENDED, RETENTION_CHOICES, retentionLabel, shortensRetention } from '../../../../../lib/privacy-view';
import { useToast } from '../../../../../lib/toast-context';
import { Disclosure } from '../../../../../components/privacy/Disclosure';
import { ObservationBar } from '../../../../../components/privacy/ObservationBar';
import { RetentionFlow } from '../../../../../components/privacy/RetentionFlow';
import { ThresholdDiagram } from '../../../../../components/privacy/ThresholdDiagram';
import { SaveBar } from '../../../../../components/settings/SaveBar';
import { SectionHead } from '../../../../../components/settings/SectionHead';
import { choiceChip, NumberStepper } from '../../../../../components/settings/rule-controls';
import { FormPanel } from '../../../../../components/simulations/FormBlocks';
import { ConfirmDialog } from '../../../../../components/ui/ConfirmDialog';
import { focusRing } from '../../../../../components/ui/button-styles';

/** Same bounds as api/src/common/privacy-settings.ts. */
type PrivacySettings = { minGroupSize: number; resultsRetentionMonths: number | null; observationDays: number };

const link = `inline-flex items-center gap-1 rounded text-sm font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300 ${focusRing}`;

/**
 * Configuration › Données & confidentialité › Risque humain: three rules that depend on each other — how long a campaign observes reactions, how many people a group needs for its figures to be
 * shown, how long results stay attached to a person. They are staged together and sent in one request, exactly as before; each says what it does, drawn from the value it has.
 */
export default function OrganizationHumanRiskSettingsPage() {
  const t = useT();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery<PrivacySettings>({ queryKey: ['privacy-settings'], queryFn: () => apiFetch('/settings/privacy'), enabled: canManage });
  // The three settings are STAGED together and sent in one request by "Enregistrer": they depend on each other (what is measured, what is shown, what is kept).
  const [observationDraft, setObservationDraft] = useState<number | null>(null);
  const [sizeDraft, setSizeDraft] = useState<number | null>(null);
  // undefined = unchanged; null = "keep until erased".
  const [retentionDraft, setRetentionDraft] = useState<number | null | undefined>(undefined);
  const [confirmRetention, setConfirmRetention] = useState(false);

  const save = useMutation({
    mutationFn: (body: Partial<PrivacySettings>) => apiFetch<PrivacySettings>('/settings/privacy', { method: 'PUT', body: JSON.stringify(body) }),
    onSuccess: (saved, body) => {
      queryClient.setQueryData(['privacy-settings'], saved);
      void queryClient.invalidateQueries({ queryKey: ['reports'] });
      void queryClient.invalidateQueries({ queryKey: ['risk'] });
      setObservationDraft(null); setSizeDraft(null); setRetentionDraft(undefined);
      toast.success(body.minGroupSize !== undefined ? t('Réglages enregistrés. Les indicateurs de Risque humain sont recalculés en arrière-plan.') : body.observationDays !== undefined && Object.keys(body).length === 1 ? t('Période d’observation enregistrée.') : t('Réglages enregistrés.'));
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible')),
  });

  if (!canManage) return <p className="text-sm text-slate-600 dark:text-slate-400">{t('Vous n’avez pas la permission de consulter ces réglages.')}</p>;
  if (!data) return <div role="status" className="h-64 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">{t('Chargement…')}</span></div>;

  const observation = observationDraft ?? data.observationDays;
  const size = sizeDraft ?? data.minGroupSize;
  const retention = retentionDraft === undefined ? data.resultsRetentionMonths : retentionDraft;
  const changed = { observation: observation !== data.observationDays, size: size !== data.minGroupSize, retention: retention !== data.resultsRetentionMonths };
  const dirty = changed.observation || changed.size || changed.retention;
  // Keeping results for a SHORTER time (or for a limited time after "until erased") pseudonymises older campaigns for good: said before it happens.
  const shortens = changed.retention && shortensRetention(data.resultsRetentionMonths, retention);

  const body = (): Partial<PrivacySettings> => ({
    ...(changed.observation ? { observationDays: observation } : {}),
    ...(changed.size ? { minGroupSize: size } : {}),
    ...(changed.retention ? { resultsRetentionMonths: retention } : {}),
  });
  const submit = () => { if (shortens) setConfirmRetention(true); else save.mutate(body()); };
  const reset = () => { setObservationDraft(null); setSizeDraft(null); setRetentionDraft(undefined); };
  const rowPad = 'px-5 py-6 sm:px-6';
  const title = 'text-[15px] font-semibold text-slate-950 dark:text-slate-100';
  const lead = 'mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400';

  return (
    <div className="space-y-10">
      <section id="hr-measure" aria-labelledby="hr-measure-title" className="scroll-mt-28">
        <SectionHead id="hr-measure-title" title={t('Mesure des campagnes')} description={t('Combien de temps une campagne observe les réactions avant de donner ses résultats.')} />
        <FormPanel>
          <div id="hr-observation" className={`${rowPad} scroll-mt-28`}>
            <h3 className={title}>{t('Période d’observation d’une campagne')}</h3>
            <p className={lead}>{t('Le temps laissé aux destinataires pour réagir après le dernier envoi.')}</p>
            <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-3">
              <NumberStepper id="observation-days" label={t('Durée')} value={observation} min={OBSERVATION_MIN} max={OBSERVATION_MAX} unit={t('jours')} onChange={(v) => setObservationDraft(clampInt(v, OBSERVATION_MIN, OBSERVATION_MAX))} />
              <button type="button" onClick={() => setObservationDraft(OBSERVATION_RECOMMENDED)} aria-pressed={observation === OBSERVATION_RECOMMENDED} className={`${choiceChip(observation === OBSERVATION_RECOMMENDED)} mb-0.5`}>{observation === OBSERVATION_RECOMMENDED && <Check size={14} aria-hidden />}{t('Recommandé : {count} jours', { count: OBSERVATION_RECOMMENDED })}</button>
            </div>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">{t('Entre {min} et {max} jours.', { min: OBSERVATION_MIN, max: OBSERVATION_MAX })}</p>
            <div className="mt-6"><ObservationBar days={observation} /></div>
            <p aria-live="polite" className="mt-5 max-w-2xl border-l-2 border-violet-200 pl-3.5 text-[13px] leading-5 text-slate-700 dark:border-violet-500/40 dark:text-slate-300">{observationConsequence(observation)}</p>
            <p className="mt-3 max-w-2xl text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('S’applique aux campagnes dont l’envoi se termine après l’enregistrement : une campagne déjà terminée garde sa durée.')}</p>
          </div>
        </FormPanel>
      </section>

      <section id="hr-protection" aria-labelledby="hr-protection-title" className="scroll-mt-28">
        <SectionHead id="hr-protection-title" title={t('Protection des résultats collectifs')} description={t('Quand un groupe est trop petit pour que ses chiffres soient montrés.')} />
        <FormPanel>
          <div id="hr-threshold" className={`${rowPad} scroll-mt-28`}>
            <h3 className={title}>{t('Taille minimale d’un groupe affiché')}</h3>
            <p className={lead}>{t('En dessous de ce nombre de personnes mesurées, les chiffres collectifs ne sont pas affichés — pour un groupe (service, département, groupe manuel) comme pour l’organisation entière.')}</p>
            <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-3">
              <NumberStepper id="min-group-size" label={t('Nombre de personnes')} value={size} min={MIN_GROUP_FLOOR} max={MIN_GROUP_CEILING} unit={t('personnes')} onChange={(v) => setSizeDraft(clampInt(v, MIN_GROUP_FLOOR, MIN_GROUP_CEILING))} />
              <button type="button" onClick={() => setSizeDraft(MIN_GROUP_RECOMMENDED)} aria-pressed={size === MIN_GROUP_RECOMMENDED} className={`${choiceChip(size === MIN_GROUP_RECOMMENDED)} mb-0.5`}>{size === MIN_GROUP_RECOMMENDED && <Check size={14} aria-hidden />}{t('Recommandé : {count}', { count: MIN_GROUP_RECOMMENDED })}</button>
            </div>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">{t('Entre {min} et {max} personnes.', { min: MIN_GROUP_FLOOR, max: MIN_GROUP_CEILING })}</p>
            <div className="mt-6"><ThresholdDiagram min={size} /></div>
          </div>
          <div className={rowPad}>
            <h3 className={title}>{t('Où ce seuil s’applique')}</h3>
            <dl className="mt-3 space-y-3 text-sm leading-6">
              <div className="grid gap-x-6 sm:grid-cols-[8rem_minmax(0,1fr)]"><dt className="font-semibold text-slate-800 dark:text-slate-200">{t('Rapports')}</dt><dd className="text-slate-700 dark:text-slate-300">{t('L’analyse par population masque les groupes plus petits.')}</dd></div>
              <div className="grid gap-x-6 sm:grid-cols-[8rem_minmax(0,1fr)]"><dt className="font-semibold text-slate-800 dark:text-slate-200">{t('Risque humain')}</dt><dd className="text-slate-700 dark:text-slate-300">{t('Maturité, comportements, courbes et exports : « Données insuffisantes pour établir une mesure fiable » sous le seuil.')}</dd></div>
              <div className="grid gap-x-6 sm:grid-cols-[8rem_minmax(0,1fr)]"><dt className="font-semibold text-slate-800 dark:text-slate-200">{t('Cyber League')}</dt><dd className="text-slate-700 dark:text-slate-300">{t('Classement par équipes, objectif collectif et indicateurs de pilotage.')}</dd></div>
            </dl>
            <p className="mt-4 max-w-2xl text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Le masquage est appliqué côté serveur, y compris dans les exports PDF. Chaque modification est inscrite au journal d’audit.')}</p>
            <div className="mt-2">
              <Disclosure label={t('Voir le détail de chaque espace')}>
                <ul className="space-y-3 text-[13px] leading-5 text-slate-700 dark:text-slate-300">
                  <li><strong className="font-semibold text-slate-900 dark:text-slate-100">{t('Rapports :')}</strong> {t('l’analyse par population masque les groupes plus petits, et un filtre sur un tel groupe n’affiche aucun chiffre, sauf pour les rôles autorisés à voir les résultats individuels.')}</li>
                  <li><strong className="font-semibold text-slate-900 dark:text-slate-100">{t('Risque humain :')}</strong> {t('la maturité de l’organisation, celle d’un groupe, les comportements, les courbes et les exports n’apparaissent qu’à partir de ce nombre de personnes mesurées (« Données insuffisantes pour établir une mesure fiable » sinon). Un groupe qu’on pourrait reconstituer par différence avec d’autres chiffres est aussi masqué.')}</li>
                  <li><strong className="font-semibold text-slate-900 dark:text-slate-100">{t('Cyber League :')}</strong> {t('le classement par équipes, l’objectif collectif et les indicateurs de pilotage masquent les groupes plus petits.')}</li>
                </ul>
              </Disclosure>
            </div>
          </div>
        </FormPanel>
      </section>

      <section id="hr-retention-section" aria-labelledby="hr-retention-title" className="scroll-mt-28">
        <SectionHead id="hr-retention-title" title={t('Conservation des résultats individuels')} description={t('Combien de temps les résultats restent rattachés à une personne. Les chiffres collectifs, eux, sont toujours conservés.')} />
        <FormPanel>
          <div id="hr-retention" className={`${rowPad} scroll-mt-28`}>
            <h3 className={title} id="results-retention-label">{t('Durée de conservation')}</h3>
            <p className={lead}>{t('Au-delà de cette durée après le lancement d’une campagne, ses résultats sont pseudonymisés chaque nuit.')}</p>
            <div id="results-retention" role="radiogroup" aria-labelledby="results-retention-label" className="mt-5 flex flex-wrap gap-2">
              {RETENTION_CHOICES.map((months) => {
                const active = retention === months;
                return (
                  <label key={months ?? 'forever'} className={`${choiceChip(active)} cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400`}>
                    <input type="radio" name="results-retention" checked={active} onChange={() => setRetentionDraft(months)} className="sr-only" />
                    {active && <Check size={14} aria-hidden />}{retentionLabel(months)}
                  </label>
                );
              })}
            </div>
            {changed.retention && retention !== null && <p role="status" className="mt-3 flex max-w-2xl items-start gap-2 text-[13px] leading-5 text-amber-900 dark:text-amber-200"><AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0" />{t('Les résultats des campagnes lancées il y a plus de {count} mois seront pseudonymisés dès la nuit prochaine.', { count: retention })}</p>}
            <div className="mt-6"><RetentionFlow months={retention} /></div>
            <p className="mt-6 flex max-w-2xl items-start gap-2 border-l-2 border-amber-300 pl-3.5 text-[13px] leading-5 text-slate-800 dark:border-amber-500/60 dark:text-slate-200"><span><strong className="font-semibold">{t('Irréversible.')}</strong> {t('Une fois les résultats pseudonymisés, il n’est plus possible de savoir qui a cliqué, saisi ou signalé.')}</span></p>
            <p className="mt-4 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Cette durée s’applique aussi au niveau de robustesse de mot de passe, s’il est mesuré.')} <Link href="/settings/password-health" className={link}>{t('Voir Password Health')}<ArrowRight size={13} aria-hidden /></Link></p>
          </div>
        </FormPanel>
      </section>

      <SaveBar
        dirty={dirty}
        saving={save.isPending}
        summary={[changed.observation ? t('Période d’observation') : null, changed.size ? t('Taille minimale d’un groupe') : null, changed.retention ? t('Durée de conservation') : null].filter((x): x is string => Boolean(x))}
        onSave={submit}
        onCancel={reset}
      />

      <ConfirmDialog
        open={confirmRetention}
        onClose={() => setConfirmRetention(false)}
        onConfirm={() => { setConfirmRetention(false); save.mutate(body()); }}
        title={t('Réduire la durée de conservation ?')}
        consequences={[
          t('Les résultats des campagnes lancées il y a plus de {count} mois seront pseudonymisés dès la nuit prochaine.', { count: retention ?? 0 }),
          t('Les chiffres de ces campagnes (taux, score, entonnoir) restent identiques.'),
          t('Plus rien ne permettra de savoir qui a cliqué, saisi ou signalé ; leur parcours pédagogique et le niveau de robustesse de mot de passe éventuel sont supprimés.'),
          t('Cette action est irréversible.'),
        ]}
        confirmLabel={t('Enregistrer et pseudonymiser')}
        tone="warning"
        pending={save.isPending}
      />
    </div>
  );
}
