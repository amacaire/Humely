"use client";

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Gauge, UserRound } from 'lucide-react';
import { useState } from 'react';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { tx, useT } from '../../../../lib/i18n';
import { retentionLabel } from '../../../../lib/privacy-view';
import { useToast } from '../../../../lib/toast-context';
import { DataFlow } from '../../../../components/privacy/DataFlow';
import { FactColumns } from '../../../../components/privacy/FactColumns';
import { SaveBar } from '../../../../components/settings/SaveBar';
import { SectionHead } from '../../../../components/settings/SectionHead';
import { RuleRow } from '../../../../components/settings/rule-controls';
import { FormPanel } from '../../../../components/simulations/FormBlocks';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { focusRing } from '../../../../components/ui/button-styles';

type Settings = { campaignStrengthEnabled: boolean; campaignStrengthIdentified: boolean };
const LABELS: Record<keyof Settings, string> = { campaignStrengthEnabled: tx('Mesure de robustesse'), campaignStrengthIdentified: tx('Identification de la personne') };
const link = `inline-flex items-center gap-1 rounded text-sm font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300 ${focusRing}`;

/**
 * Configuration › Données & confidentialité › Password Health: the strength measurement of values typed in the password fields of simulation pages. First, what really happens (analysis in the
 * browser, one level out of five sent, the value and its fingerprint never); then the two settings, kept apart — measuring, and attaching the level to a person, which depends on measuring; then who
 * sees the results and for how long. The toggles are staged and saved together, with a confirmation before anything that touches data about people.
 */
export default function PasswordHealthSettingsPage() {
  const t = useT();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery<Settings>({ queryKey: ['password-health-settings'], queryFn: () => apiFetch('/settings/password-health') });
  const privacy = useQuery<{ resultsRetentionMonths: number | null }>({ queryKey: ['privacy-settings'], queryFn: () => apiFetch('/settings/privacy'), enabled: canManage, retry: false });
  // Toggles are STAGED: they are sent only when "Enregistrer" is pressed, and "Annuler" drops them.
  const [draft, setDraft] = useState<Partial<Settings>>({});
  const [confirming, setConfirming] = useState(false);
  const form: Settings | undefined = data ? { ...data, ...draft } : undefined;
  const changed = data ? (Object.keys(draft) as (keyof Settings)[]).filter((k) => draft[k] !== data[k]) : [];
  const save = useMutation({
    mutationFn: () => apiFetch<Settings>('/settings/password-health', { method: 'PUT', body: JSON.stringify(Object.fromEntries(changed.map((k) => [k, draft[k]]))) }),
    onSuccess: (saved) => { queryClient.setQueryData(['password-health-settings'], saved); setDraft({}); toast.success(t('Réglages enregistrés.')); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible')),
  });

  // What touches data about people is said before it happens: identifying someone, and removing what was attached to people.
  const identifying = Boolean(form?.campaignStrengthIdentified && !data?.campaignStrengthIdentified);
  const withdrawing = Boolean(data?.campaignStrengthIdentified && form && !form.campaignStrengthIdentified);
  const needsConfirmation = identifying || withdrawing;
  const set = (patch: Partial<Settings>) => setDraft((d) => ({ ...d, ...patch }));
  const enabled = Boolean(form?.campaignStrengthEnabled);
  const retention = privacy.data ? retentionLabel(privacy.data.resultsRetentionMonths) : null;

  if (!form) return <div role="status" className="h-64 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">{t('Chargement…')}</span></div>;

  return (
    <div className="space-y-10">
      <section id="ph-how" aria-labelledby="ph-how-title" className="scroll-mt-28">
        <SectionHead id="ph-how-title" title={t('Comment la robustesse est mesurée')} description={t('Réservé à la mesure intégrée aux pages de simulation : il n’existe pas d’outil séparé où une personne saisirait un vrai mot de passe dans l’application.')} />
        <FormPanel className="px-5 py-6 sm:px-6"><DataFlow /></FormPanel>
      </section>

      <section id="ph-section" aria-labelledby="ph-section-title" className="scroll-mt-28">
        <SectionHead id="ph-section-title" title={t('Réglages')} description={t('Désactivée par défaut : rien n’est mesuré tant que vous ne l’activez pas.')} />
        <FormPanel>
          <RuleRow
            id="ph-enabled"
            icon={Gauge}
            title={t('Mesurer la robustesse pendant les campagnes')}
            description={(
              <dl className="mt-1 space-y-1.5">
                <div className="flex gap-2"><dt className="w-20 shrink-0 font-semibold text-slate-800 dark:text-slate-200">{t('Quand')}</dt><dd>{t('Quand une personne saisit une valeur dans un champ mot de passe.')}</dd></div>
                <div className="flex gap-2"><dt className="w-20 shrink-0 font-semibold text-slate-800 dark:text-slate-200">{t('Où')}</dt><dd>{t('Sur les pages de simulation qui contiennent un champ mot de passe.')}</dd></div>
                <div className="flex gap-2"><dt className="w-20 shrink-0 font-semibold text-slate-800 dark:text-slate-200">{t('Transmis')}</dt><dd>{t('Un niveau de robustesse parmi cinq. La valeur reste dans le navigateur.')}</dd></div>
                <div className="flex gap-2"><dt className="w-20 shrink-0 font-semibold text-slate-800 dark:text-slate-200">{t('Rapport')}</dt><dd>{t('Par défaut, une répartition anonyme par campagne, à partir de 5 mesures.')}</dd></div>
              </dl>
            )}
            checked={enabled}
            disabled={!canManage || save.isPending}
            onChange={(next) => set(next ? { campaignStrengthEnabled: true } : { campaignStrengthEnabled: false, campaignStrengthIdentified: false })}
            consequence={enabled ? t('Les prochaines pages de simulation avec un champ mot de passe mesurent la robustesse, dans le navigateur.') : t('Aucune robustesse n’est mesurée.')}
          />
          <div className="border-l-2 border-violet-200 dark:border-violet-500/40 sm:ml-6">
            <RuleRow
              id="ph-identified"
              icon={UserRound}
              title={t('Identifier la personne concernée')}
              description={(
                <>
                  <p>{t('Rattache le niveau (jamais le mot de passe) à la personne qui l’a saisi. Ce réglage dépend de la mesure ci-dessus.')}</p>
                  <ul className="mt-2 list-disc space-y-1 pl-5">
                    <li>{t('Le niveau peut apparaître dans le rapport de campagne, pour les seuls membres autorisés à consulter les données individuelles.')}</li>
                    <li>{t('Il est effacé si la personne est effacée, et supprimé pour tous si vous désactivez cette option.')}</li>
                  </ul>
                </>
              )}
              checked={Boolean(form.campaignStrengthIdentified)}
              disabled={!canManage || !enabled || save.isPending}
              onChange={(next) => set({ campaignStrengthIdentified: next })}
              consequence={enabled ? (form.campaignStrengthIdentified ? t('Le niveau est rattaché à la personne qui l’a saisi.') : t('Le niveau reste anonyme : seule la répartition par campagne est visible.')) : t('Disponible une fois la mesure activée.')}
            />
          </div>
          <div className="px-5 py-5 sm:px-6">
            <p className="max-w-2xl border-l-2 border-amber-300 pl-3.5 text-[13px] leading-5 text-slate-800 dark:border-amber-500/60 dark:text-slate-200"><strong className="font-semibold">{t('Un traitement de données à encadrer.')}</strong> {t('À réserver à l’accompagnement, jamais à la sanction. Informez vos collaborateurs et leurs représentants selon vos règles internes et la réglementation.')}</p>
          </div>
        </FormPanel>
      </section>

      <section id="ph-transparency" aria-labelledby="ph-transparency-title" className="scroll-mt-28">
        <SectionHead id="ph-transparency-title" title={t('Qui voit les résultats, et combien de temps')} />
        <FormPanel className="px-5 py-6 sm:px-6"><div>
          <FactColumns label={t('Qui voit les résultats, et combien de temps')} items={[
            { title: t('Qui voit les résultats'), text: t('Par défaut, une répartition anonyme par campagne, à partir de 5 mesures. Avec l’identification, le niveau d’une personne n’est visible que des membres autorisés à voir les données individuelles.') },
            { title: t('Combien de temps'), text: <>{t('La durée de conservation des résultats individuels s’applique aussi à ce niveau de robustesse.')} {retention && <strong className="font-semibold text-slate-800 dark:text-slate-200">{t('Actuellement : {duration}.', { duration: retention })}</strong>}</> },
          ]} />
          <p className="mt-5"><Link href="/settings/organization/human-risk#hr-retention" className={link}>{t('Régler la durée de conservation')}<ArrowRight size={13} aria-hidden /></Link></p>
        </div></FormPanel>
      </section>

      {canManage && <SaveBar dirty={changed.length > 0} saving={save.isPending} summary={changed.map((k) => t(LABELS[k]))} onSave={() => (needsConfirmation ? setConfirming(true) : save.mutate())} onCancel={() => setDraft({})} />}

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => { setConfirming(false); save.mutate(); }}
        title={identifying ? t('Identifier les personnes ?') : t('Retirer l’identification ?')}
        consequences={identifying
          ? [t('Le niveau de robustesse est rattaché à la personne qui l’a saisi, jamais la valeur.'), t('Il est visible dans le rapport de campagne par les membres autorisés à voir les données individuelles.'), t('À réserver à l’accompagnement, jamais à la sanction. Informez les personnes et leurs représentants selon vos règles internes.')]
          : [t('Les niveaux rattachés à des personnes sont supprimés pour tous.'), t('Il ne reste que la répartition anonyme par campagne.'), t('Cette action est irréversible.')]}
        confirmLabel={identifying ? t('Identifier') : t('Retirer et supprimer')}
        tone="warning"
        pending={save.isPending}
      />
    </div>
  );
}
