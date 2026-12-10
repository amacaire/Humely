"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, BellRing, CheckCircle2, Info, Send, Target, Timer } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useState, type ReactNode } from 'react';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useLocale, useT } from '../../../../lib/i18n';
import { asCatalog } from '../../../../lib/mandatory-courses';
import { changedRuleParts, clamp, DWELL_MAX, DWELL_MIN, DWELL_PRESETS, dwellConsequence, oneOffReminderState, PASS_MARK_MAX, PASS_MARK_MIN, passMarkConsequence, REMINDER_MIN_AGE_DAYS, rulesSummary } from '../../../../lib/training-rules';
import { REMINDER_FREQUENCY_OPTIONS, trainingSettingsApi, type TrainingSettings } from '../../../../lib/training-settings';
import { unavailableIds } from '../../../../lib/mandatory-courses';
import { useToast } from '../../../../lib/toast-context';
import { SaveBar } from '../../../../components/settings/SaveBar';
import { SectionHead } from '../../../../components/settings/SectionHead';
import { FormPanel } from '../../../../components/simulations/FormBlocks';
import { MandatoryCourses } from '../../../../components/training-settings/MandatoryCourses';
import { NumberStepper, RuleRow } from '../../../../components/settings/rule-controls';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { focusRing, quietButton } from '../../../../components/ui/button-styles';

/** Puts a link where a sentence says {link}: the whole sentence stays one translatable text. */
function rich(text: string, nodes: Record<string, ReactNode>): ReactNode[] {
  return text.split(/(\{\w+\})/).map((part, i) => {
    const marker = /^\{(\w+)\}$/.exec(part);
    return marker && marker[1] in nodes ? <Fragment key={i}>{nodes[marker[1]]}</Fragment> : part;
  });
}

const link = `inline-flex items-center gap-1 rounded text-sm font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300 ${focusRing}`;
const chip = (active: boolean) => `inline-flex min-h-9 items-center justify-center rounded-lg border px-3 text-sm font-medium tabular-nums transition-colors motion-reduce:transition-none ${focusRing} ${active ? 'border-violet-500 bg-violet-50 text-violet-900 dark:bg-violet-500/15 dark:text-violet-100' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'}`;

/**
 * Configuration › Formation › Règles de formation: the rules common to every course. Four things, in the order a collaborator meets them — how a course is validated and how
 * it is read, how people are reminded, and which courses every new employee must follow. Every rule says what it does in the state it is in; the values are the API's, unchanged.
 */
export default function TrainingSettingsPage() {
  const t = useT();
  const locale = useLocale();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ['training-settings'], queryFn: trainingSettingsApi.get });
  const catalogue = useQuery<unknown>({ queryKey: ['training', 'mandatory-picker'], queryFn: () => apiFetch('/training?limit=200'), retry: false });
  const catalog = asCatalog(catalogue.data);
  const [draft, setDraft] = useState<TrainingSettings | null>(null);
  const [confirmRemind, setConfirmRemind] = useState(false);
  const [lastSend, setLastSend] = useState<{ sent: number; optedOut: number; at: Date } | null>(null);
  const form = draft ?? data;

  const save = useMutation({
    mutationFn: (settings: TrainingSettings) => trainingSettingsApi.save(settings),
    onSuccess: (saved) => {
      queryClient.setQueryData(['training-settings'], saved);
      void queryClient.invalidateQueries({ queryKey: ['training', 'reminder-reach'] });
      setDraft(null);
      toast.success(t('Réglages enregistrés.'));
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible')),
  });

  const reach = useQuery<{ optedOut: number }>({ queryKey: ['training', 'reminder-reach'], queryFn: () => trainingSettingsApi.reminderReach(), enabled: canManage });
  const remindNow = useMutation({
    mutationFn: () => trainingSettingsApi.remindNow(),
    onSuccess: ({ sent, optedOut }) => setLastSend({ sent, optedOut, at: new Date() }),
    onError: (cause) => { setLastSend(null); toast.error(cause instanceof Error ? cause.message : t('Envoi impossible')); },
  });

  if (!form || !data) return <div role="status" className="h-64 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">{t('Chargement…')}</span></div>;
  const set = (patch: Partial<TrainingSettings>) => setDraft({ ...form, ...patch });
  const changed = draft ? changedRuleParts(data, draft) : [];
  const gone = catalogue.isSuccess ? unavailableIds(form.mandatoryCourseIds, catalog) : [];
  const oneOff = oneOffReminderState(data, form);
  const optedOut = reach.data?.optedOut ?? 0;
  const timeOf = (d: Date) => d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const slider = 'h-2 w-full max-w-xs cursor-pointer accent-violet-600 disabled:cursor-not-allowed';

  return (
    <div className="space-y-10">
      <nav aria-label={t('Règles en vigueur')} className="border-b border-slate-200 pb-6 dark:border-slate-800">
        <p className="mb-3 text-xs font-semibold text-slate-600 dark:text-slate-400">{t('En vigueur aujourd’hui')}</p>
        <ul className="grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4">
          {rulesSummary(data, data.mandatoryCourseIds.length).map((item) => (
            <li key={item.key}>
              <a href={`#${item.anchor}`} className={`group block rounded-lg ${focusRing}`}>
                <span className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400"><span aria-hidden className={`h-1.5 w-1.5 rounded-full ${item.on ? 'bg-emerald-500' : 'bg-slate-400'}`} />{item.label}</span>
                <span className={`mt-0.5 block text-sm font-semibold group-hover:underline ${item.on ? 'text-slate-950 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}`}>{item.value}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <section id="training-validation" aria-labelledby="training-validation-title" className="scroll-mt-28">
        <SectionHead id="training-validation-title" title={t('Validation et lecture')} description={t('Deux règles indépendantes : ce qu’il faut savoir pour valider un cours, et le temps minimum passé sur chaque diapositive.')} />
        <FormPanel>
          <RuleRow
            id="training-pass-mark"
            icon={Target}
            title={t('Note minimale de réussite')}
            description={t('Un cours n’est validé qu’à partir du pourcentage choisi au quiz.')}
            checked={form.minPassingScoreEnabled}
            onChange={(next) => set({ minPassingScoreEnabled: next })}
            disabled={!canManage}
            consequence={passMarkConsequence(form.minPassingScore, form.minPassingScoreEnabled)}
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
                <NumberStepper id="training-pass-mark-value" label={t('Pourcentage minimum de réussite')} value={form.minPassingScore} min={PASS_MARK_MIN} max={PASS_MARK_MAX} unit="%" disabled={!canManage} onChange={(minPassingScore) => set({ minPassingScore })} />
                <input type="range" min={PASS_MARK_MIN} max={PASS_MARK_MAX} value={form.minPassingScore} disabled={!canManage} onChange={(e) => set({ minPassingScore: clamp(Number(e.target.value), PASS_MARK_MIN, PASS_MARK_MAX) })} aria-label={t('Pourcentage minimum de réussite')} className={`${slider} mb-3`} />
              </div>
              <div className="flex flex-wrap gap-2" role="group" aria-label={t('Valeurs courantes')}>
                {[60, 70, 80, 90].map((mark) => <button key={mark} type="button" disabled={!canManage} onClick={() => set({ minPassingScore: mark })} aria-pressed={form.minPassingScore === mark} className={chip(form.minPassingScore === mark)}>{mark} %</button>)}
              </div>
            </div>
          </RuleRow>

          <RuleRow
            id="training-slide-delay"
            icon={Timer}
            title={t('Temps minimum de lecture')}
            description={t('Le bouton « Suivant » reste inactif pendant ce délai, sur chaque diapositive.')}
            checked={form.minSlideDwellEnabled}
            onChange={(next) => set({ minSlideDwellEnabled: next })}
            disabled={!canManage}
            consequence={dwellConsequence(form.minSlideDwellSeconds, form.minSlideDwellEnabled)}
          >
            <div className="space-y-4">
              <NumberStepper id="training-slide-delay-value" label={t('Délai minimum')} value={form.minSlideDwellSeconds} min={DWELL_MIN} max={DWELL_MAX} unit={t('secondes')} disabled={!canManage} onChange={(minSlideDwellSeconds) => set({ minSlideDwellSeconds })} />
              <div className="flex flex-wrap gap-2" role="group" aria-label={t('Valeurs courantes')}>
                {DWELL_PRESETS.map((seconds) => <button key={seconds} type="button" disabled={!canManage} onClick={() => set({ minSlideDwellSeconds: seconds })} aria-pressed={form.minSlideDwellSeconds === seconds} className={chip(form.minSlideDwellSeconds === seconds)}>{seconds} s</button>)}
              </div>
            </div>
          </RuleRow>
        </FormPanel>
      </section>

      <section id="training-reminders-section" aria-labelledby="training-reminders-title" className="scroll-mt-28">
        <SectionHead id="training-reminders-title" title={t('Rappels')} description={t('Relancer les personnes qui n’ont pas terminé une formation. L’envoi automatique et l’envoi ponctuel sont deux choses distinctes.')} />
        <FormPanel>
          <RuleRow
            id="training-reminders"
            icon={BellRing}
            title={t('Rappels automatiques')}
            description={(
              <dl className="mt-1 space-y-1.5">
                <div className="flex gap-2"><dt className="w-24 shrink-0 font-semibold text-slate-800 dark:text-slate-200">{t('Formations')}</dt><dd>{rich(t('Celles assignées manuellement. Celles d’un programme de sensibilisation ont déjà leur propre rappel : {link}'), { link: <Link href="/programs" className={link}>{t('voir les programmes')}<ArrowRight size={13} aria-hidden /></Link> })}</dd></div>
                <div className="flex gap-2"><dt className="w-24 shrink-0 font-semibold text-slate-800 dark:text-slate-200">{t('Condition')}</dt><dd>{t('Inscrit depuis {days} jours ou plus, formation non terminée.', { days: REMINDER_MIN_AGE_DAYS })}</dd></div>
                <div className="flex gap-2"><dt className="w-24 shrink-0 font-semibold text-slate-800 dark:text-slate-200">{t('Exclus')}</dt><dd>{optedOut > 0 ? t('{count, plural, one {# personne a désactivé ses rappels depuis Mon espace et n’en reçoit pas.} other {# personnes ont désactivé leurs rappels depuis Mon espace et n’en reçoivent pas.}}', { count: optedOut }) : t('Les personnes qui désactivent leurs rappels depuis Mon espace.')}</dd></div>
              </dl>
            )}
            checked={form.reminderEnabled}
            onChange={(next) => set({ reminderEnabled: next })}
            disabled={!canManage}
            consequence={form.reminderEnabled ? t('{days, plural, one {Une relance est envoyée chaque jour aux personnes concernées.} other {Une relance est envoyée tous les # jours aux personnes concernées.}}', { days: form.reminderFrequencyDays }) : t('Aucune relance automatique : une formation oubliée reste en attente.')}
          >
            <fieldset disabled={!canManage}>
              <legend className="mb-1.5 text-[13px] font-medium text-slate-700 dark:text-slate-200">{t('Fréquence')}</legend>
              <div className="flex flex-wrap gap-2">
                {REMINDER_FREQUENCY_OPTIONS.map((days) => (
                  <label key={days} className={`${chip(form.reminderFrequencyDays === days)} cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400`}>
                    <input type="radio" name="training-reminder-frequency" value={days} checked={form.reminderFrequencyDays === days} onChange={() => set({ reminderFrequencyDays: days })} className="sr-only" />
                    {days === 1 ? t('Chaque jour') : t('{days} jours', { days })}
                  </label>
                ))}
              </div>
            </fieldset>
          </RuleRow>

          <div id="training-remind-now" className="scroll-mt-28 px-5 py-6 sm:px-6">
            <div className="flex items-start gap-4">
              <span aria-hidden className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"><Send size={20} /></span>
              <div className="min-w-0 flex-1">
                <h3 className="text-[15px] font-semibold text-slate-950 dark:text-slate-100">{t('Rappel ponctuel')}</h3>
                <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Envoie le rappel tout de suite, une seule fois, aux mêmes personnes que l’envoi automatique — sans attendre sa prochaine échéance. Rien n’est planifié. Une personne déjà relancée dans les dernières 24 heures est laissée de côté.')}</p>
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <button type="button" disabled={!canManage || !oneOff.allowed || remindNow.isPending} onClick={() => setConfirmRemind(true)} aria-describedby={oneOff.reason ? 'training-remind-now-reason' : undefined} className={quietButton}>
                    <Send size={16} aria-hidden />{remindNow.isPending ? t('Envoi en cours…') : t('Envoyer le rappel maintenant')}
                  </button>
                  <Link href="/settings/training/emails?tab=reminder" className={link}>{t('Personnaliser l’e-mail de rappel')}<ArrowRight size={13} aria-hidden /></Link>
                </div>
                {oneOff.reason && <p id="training-remind-now-reason" className="mt-3 flex max-w-2xl items-start gap-2 text-[13px] leading-5 text-slate-700 dark:text-slate-300"><Info size={14} aria-hidden className="mt-0.5 shrink-0 text-slate-500" />{oneOff.reason}</p>}
                {lastSend && (
                  <p role="status" className="hub-reveal mt-4 flex max-w-2xl items-start gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm leading-6 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">
                    <CheckCircle2 size={16} aria-hidden className="mt-1 shrink-0" />
                    <span>
                      {lastSend.sent > 0 ? t('{count, plural, one {Rappel envoyé à # personne} other {Rappel envoyé à # personnes}} à {time}.', { count: lastSend.sent, time: timeOf(lastSend.at) }) : t('Personne n’a de formation à relancer pour le moment : il faut au moins {days} jours d’ancienneté et une assignation manuelle.', { days: REMINDER_MIN_AGE_DAYS })}
                      {lastSend.optedOut > 0 && <> {t('{count, plural, one {# personne a désactivé ses rappels et n’en reçoit pas.} other {# personnes ont désactivé leurs rappels et n’en reçoivent pas.}}', { count: lastSend.optedOut })}</>}
                    </span>
                  </p>
                )}
              </div>
            </div>
          </div>
        </FormPanel>
      </section>

      <section id="training-mandatory" aria-labelledby="training-mandatory-title" className="scroll-mt-28">
        <SectionHead id="training-mandatory-title" title={t('Cours obligatoires')} description={t('Assignés instantanément à tout nouvel employé de l’organisation, qu’il soit ajouté à la main ou par import CSV.')} />
        <FormPanel className="px-5 py-6 sm:px-6">
          <MandatoryCourses
            ids={form.mandatoryCourseIds}
            catalog={catalog}
            onChange={(mandatoryCourseIds) => set({ mandatoryCourseIds })}
            disabled={!canManage}
            loading={catalogue.isLoading}
            loadError={catalogue.isError ? t('La liste des cours n’a pas pu être chargée : vous devez disposer de l’accès aux formations pour choisir les cours obligatoires.') : null}
          />
        </FormPanel>
      </section>

      {canManage
        ? <SaveBar dirty={changed.length > 0} saving={save.isPending} summary={changed} error={gone.length > 0 ? t('Un cours obligatoire n’est plus publié : retirez-le pour enregistrer.') : null} onSave={() => draft && save.mutate(draft)} onCancel={() => setDraft(null)} />
        : <p className="text-xs text-slate-600 dark:text-slate-400">{t('Vous n’avez pas la permission de modifier ces réglages.')}</p>}

      <ConfirmDialog
        open={confirmRemind}
        onClose={() => setConfirmRemind(false)}
        onConfirm={() => { setConfirmRemind(false); remindNow.mutate(); }}
        title={t('Envoyer le rappel maintenant ?')}
        consequences={[t('Les personnes inscrites depuis {days} jours ou plus, avec une formation assignée manuellement non terminée, reçoivent un e-mail tout de suite.', { days: REMINDER_MIN_AGE_DAYS }), t('Celles qui ont désactivé leurs rappels n’en reçoivent pas.'), t('Cet envoi ne peut pas être annulé.')]}
        confirmLabel={t('Envoyer le rappel')}
        tone="warning"
        pending={remindNow.isPending}
      />
    </div>
  );
}
