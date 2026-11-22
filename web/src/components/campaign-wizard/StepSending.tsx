"use client";

import Link from 'next/link';
import { CalendarClock, ChevronDown, FileEdit, Rocket } from 'lucide-react';
import { useId, useState } from 'react';
import { useT } from '../../lib/i18n';
import { EmailRecipientsInput } from '../EmailRecipientsInput';
import { Field, inputClass, Problem, RadioList, Switch } from './ui';
import { MAX_REPORT_RECIPIENTS, type IssueCode, type ScheduleMode } from './wizard-model';

type Training = { id: string; title: string };

/**
 * Step 3 — when the message goes out, and what follows. The three ways to send are a plain choice, each saying what it triggers; a chosen date is confirmed in a sentence
 * (time zone included). What follows the simulation — a training offered to those who click, the report by e-mail — is optional and folded, with its state still readable once closed.
 */
export function StepSending({
  editing, canLaunch, scheduleMode, onScheduleMode, scheduledAt, onScheduledAt, minDate, zoneLabel, scheduledHuman, issues, smtpMissing,
  trainings, trainingId, onTraining, canMailReport, sendReportEmail, onSendReportEmail, reportRecipients, onReportRecipients,
}: {
  editing: boolean;
  canLaunch: boolean;
  scheduleMode: ScheduleMode;
  onScheduleMode: (mode: ScheduleMode) => void;
  scheduledAt: string;
  onScheduledAt: (value: string) => void;
  minDate: string;
  zoneLabel: string;
  /** The chosen moment in words, null until a valid one is chosen. */
  scheduledHuman: string | null;
  issues: IssueCode[];
  smtpMissing: boolean;
  trainings: Training[];
  trainingId: string;
  onTraining: (id: string) => void;
  canMailReport: boolean;
  sendReportEmail: boolean;
  onSendReportEmail: (value: boolean) => void;
  reportRecipients: string[];
  onReportRecipients: (next: string[]) => void;
}) {
  const t = useT();
  const followId = useId();
  const [followOpen, setFollowOpen] = useState(() => Boolean(trainingId) || sendReportEmail);
  const has = (code: IssueCode) => issues.includes(code);
  const trainingTitle = trainings.find((tn) => tn.id === trainingId)?.title;
  const followSummary = [
    trainingTitle ? t('Formation : {title}', { title: trainingTitle }) : t('Aucune formation proposée'),
    sendReportEmail ? t('rapport par e-mail activé') : t('pas de rapport par e-mail'),
  ].join(' · ');
  const smtpLink = <Link href="/settings/smtp" target="_blank" className="font-semibold underline underline-offset-2">{t('Configurer le serveur d’envoi')}</Link>;

  return (
    <div className="space-y-6">
      <RadioList
        label={t('Moment de l’envoi')}
        value={scheduleMode}
        onChange={onScheduleMode}
        options={[
          { value: 'DRAFT', title: editing ? t('Garder en brouillon') : t('Enregistrer en brouillon'), text: t('Rien n’est envoyé. Vous la lancerez vous-même, quand vous serez prêt.'), icon: <FileEdit size={16} aria-hidden className="text-slate-400" /> },
          { value: 'SCHEDULED', title: t('Programmer l’envoi'), text: t('Les e-mails partent automatiquement à la date et à l’heure choisies.'), icon: <CalendarClock size={16} aria-hidden className="text-slate-400" /> },
          ...(canLaunch ? [{ value: 'NOW' as const, title: t('Lancer immédiatement'), text: t('Les e-mails partent dès la validation. Un envoi lancé ne peut pas être rappelé.'), icon: <Rocket size={16} aria-hidden className="text-slate-400" /> }] : []),
        ]}
      />

      {scheduleMode === 'SCHEDULED' && (
        <Field
          label={t('Date et heure d’envoi')}
          hint={scheduledHuman ? t('Les e-mails partiront le {date}.', { date: scheduledHuman }) : t('Heure de {zone}, le fuseau de votre organisation.', { zone: zoneLabel })}
          error={has('date-past') ? t('Cette date est déjà passée : choisissez un moment dans le futur.') : has('date-missing') ? t('Choisissez la date et l’heure d’envoi pour continuer.') : undefined}
        >
          {({ id, describedBy, invalid }) => (
            <input id={id} aria-describedby={describedBy} aria-invalid={invalid} type="datetime-local" min={minDate} value={scheduledAt} onChange={(e) => onScheduledAt(e.target.value)} className={`${inputClass} max-w-xs`} />
          )}
        </Field>
      )}

      {scheduleMode !== 'DRAFT' && smtpMissing && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-5 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200">
          {t('Le serveur d’envoi (SMTP) n’est pas configuré : la campagne ne pourrait envoyer aucun e-mail.')} {smtpLink}, {t('ou enregistrez-la en brouillon.')}
        </div>
      )}
      {scheduleMode !== 'DRAFT' && has('smtp-missing') && <Problem>{t('Pour continuer, configurez le serveur d’envoi ou choisissez « Enregistrer en brouillon ».')}</Problem>}
      {scheduleMode === 'DRAFT' && smtpMissing && (
        <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm leading-5 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
          {t('Le serveur d’envoi (SMTP) n’est pas encore configuré : vous pouvez enregistrer ce brouillon, mais pas le lancer avant.')} {smtpLink}.
        </p>
      )}

      <section className="rounded-xl border border-slate-200 dark:border-slate-800">
        <button type="button" aria-expanded={followOpen} aria-controls={followId} onClick={() => setFollowOpen((v) => !v)} className="flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-400">
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">{t('Suivi après la simulation')}<span className="text-xs font-normal text-slate-500 dark:text-slate-400">{t('facultatif')}</span></span>
            <span className="mt-0.5 block truncate text-sm text-slate-500 dark:text-slate-400">{followSummary}</span>
          </span>
          <ChevronDown size={17} aria-hidden className={`shrink-0 text-slate-400 transition-transform duration-200 motion-reduce:transition-none ${followOpen ? 'rotate-180' : ''}`} />
        </button>
        {followOpen && (
          <div id={followId} className="space-y-6 border-t border-slate-100 px-4 py-5 dark:border-slate-800">
            <Field label={t('Formation proposée aux personnes qui cliquent')} optional hint={t('Elle leur est proposée automatiquement après le clic sur le lien du faux message.')}>
              {({ id, describedBy }) => (
                <select id={id} aria-describedby={describedBy} value={trainingId} onChange={(e) => onTraining(e.target.value)} className={inputClass}>
                  <option value="">{t('Aucune formation')}</option>
                  {trainings.map((tn) => <option key={tn.id} value={tn.id}>{tn.title}</option>)}
                </select>
              )}
            </Field>

            {canMailReport ? (
              <div className="space-y-4">
                <Switch checked={sendReportEmail} onChange={onSendReportEmail} label={t('Recevoir le rapport PDF par e-mail')} hint={t('Envoyé automatiquement à la fin de la période d’observation (7 jours après l’envoi par défaut), une fois les réactions arrivées.')} />
                {sendReportEmail && (
                  <Field
                    label={t('Adresses qui recevront le rapport')}
                    hint={t('{count} sur {max} adresses. Validez chaque adresse avec Entrée ou une virgule.', { count: reportRecipients.length, max: MAX_REPORT_RECIPIENTS })}
                    error={has('report-recipients-missing') ? t('Ajoutez au moins une adresse, ou désactivez le rapport par e-mail.') : undefined}
                  >
                    {({ id, describedBy, invalid }) => <EmailRecipientsInput value={reportRecipients} onChange={onReportRecipients} max={MAX_REPORT_RECIPIENTS} inputId={id} describedBy={describedBy} invalid={invalid} />}
                  </Field>
                )}
              </div>
            ) : (
              <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm leading-5 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">{t('L’envoi du rapport par e-mail demande le droit d’exporter les rapports.')}</p>
            )}
          </div>
        )}
      </section>

    </div>
  );
}
