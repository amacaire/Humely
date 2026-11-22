"use client";

import { ChevronDown } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { EmailRecipientsInput } from '../EmailRecipientsInput';
import { Field, Problem, RadioList, Switch } from '../campaign-wizard/ui';
import { MAX_REPORT_RECIPIENTS, type IssueCode } from './automation-model';
import { LockedNotice } from './StepRhythm';

function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h4 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">{title}</h4>
        {hint && <p className="mt-0.5 text-sm leading-5 text-slate-500 dark:text-slate-400">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * Step 3 — how each campaign unfolds: who approves the sending, whether a training follows a click, and (optional, folded) the report by e-mail. Every group says what it does in
 * a sentence; the rights that limit a choice (automatic sending, the report export) are said where the choice is, not discovered by a refusal.
 */
export function StepBehaviour({
  mode, onMode, canAutomate, approvalLocked, acknowledged, onAcknowledged, trainingStrategy, onTraining, locked,
  canMailReport, sendReportEmail, onSendReportEmail, reportRecipients, onReportRecipients, issues, attempted,
}: {
  mode: 'MANUAL_APPROVAL' | 'AUTOMATIC';
  onMode: (value: 'MANUAL_APPROVAL' | 'AUTOMATIC') => void;
  canAutomate: boolean;
  approvalLocked: boolean;
  acknowledged: boolean;
  onAcknowledged: (value: boolean) => void;
  trainingStrategy: string;
  onTraining: (value: string) => void;
  locked: boolean;
  canMailReport: boolean;
  sendReportEmail: boolean;
  onSendReportEmail: (value: boolean) => void;
  reportRecipients: string[];
  onReportRecipients: (next: string[]) => void;
  issues: IssueCode[];
  /** "Suivant" was pressed on this step: what is merely not filled yet may now say so. */
  attempted: boolean;
}) {
  const reportId = useId();
  const ackId = useId();
  const [reportOpen, setReportOpen] = useState(() => sendReportEmail);
  const reportSummary = !sendReportEmail ? 'Pas de rapport par e-mail' : reportRecipients.length === 0 ? 'Aucune adresse pour l’instant' : `Envoyé à ${reportRecipients.length} ${reportRecipients.length > 1 ? 'adresses' : 'adresse'}`;
  const ackMissing = attempted && issues.includes('acknowledge-missing');
  const recipientsMissing = attempted && issues.includes('report-recipients-missing');

  return (
    <div className="space-y-8">
      {locked && <LockedNotice />}

      <Group title="Qui valide chaque envoi ?">
        {approvalLocked ? (
          <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm leading-5 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">Seul le propriétaire de l’organisation peut changer ce réglage. Validation actuelle : <span className="font-semibold">{mode === 'AUTOMATIC' ? 'automatique' : 'manuelle'}</span>.</p>
        ) : (
          <>
            <RadioList
              label="Validation des campagnes"
              value={mode}
              onChange={onMode}
              options={[
                { value: 'MANUAL_APPROVAL', title: 'Je valide chaque campagne avant l’envoi', text: 'À chaque cycle, une proposition vous est soumise : rien ne part sans votre accord.' },
                { value: 'AUTOMATIC', title: 'Envoi automatique', text: canAutomate ? 'Chaque campagne part toute seule, à la date prévue.' : 'Réservé au propriétaire de l’organisation.', disabled: !canAutomate },
              ]}
            />
            {mode === 'AUTOMATIC' && (
              <div>
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-5 text-amber-900 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-amber-400 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200">
                  <input type="checkbox" checked={acknowledged} onChange={(e) => onAcknowledged(e.target.checked)} aria-describedby={ackMissing ? ackId : undefined} aria-invalid={ackMissing} className="mt-0.5 h-5 w-5 shrink-0 accent-violet-600" />
                  <span>Je comprends que cette automatisation enverra des campagnes sans validation de ma part. Je peux la mettre en pause à tout moment.</span>
                </label>
                {ackMissing && <div className="mt-2"><Problem id={ackId}>Cochez la case pour confirmer l’envoi automatique.</Problem></div>}
              </div>
            )}
          </>
        )}
      </Group>

      <Group title="Formation après une simulation">
        <RadioList
          label="Formation après simulation"
          value={trainingStrategy}
          onChange={onTraining}
          disabled={locked}
          options={[
            { value: 'AFTER_INTERACTION', title: 'Proposer une formation', text: 'Aux personnes qui cliquent ou saisissent des informations pendant la simulation.' },
            { value: 'NONE', title: 'Ne proposer aucune formation', text: 'Les simulations sont envoyées sans formation à la suite.' },
          ]}
        />
      </Group>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800">
        <button type="button" aria-expanded={reportOpen} aria-controls={reportId} onClick={() => setReportOpen((v) => !v)} className="flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-400">
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">Rapport par e-mail<span className="text-xs font-normal text-slate-500 dark:text-slate-400">facultatif</span></span>
            <span className="mt-0.5 block truncate text-sm text-slate-500 dark:text-slate-400">{canMailReport ? reportSummary : 'Droit d’export des rapports requis'}</span>
          </span>
          <ChevronDown size={17} aria-hidden className={`shrink-0 text-slate-400 transition-transform duration-200 motion-reduce:transition-none ${reportOpen ? 'rotate-180' : ''}`} />
        </button>
        {reportOpen && (
          <div id={reportId} className="space-y-5 border-t border-slate-100 px-4 py-5 dark:border-slate-800">
            {canMailReport ? (
              <>
                <Switch checked={sendReportEmail} onChange={onSendReportEmail} label="Envoyer le rapport PDF de chaque campagne" hint="Il part automatiquement à la fin de la période d’observation (7 jours après l’envoi par défaut), une fois les réactions arrivées." />
                {sendReportEmail && (
                  <Field
                    label="Adresses qui recevront le rapport"
                    hint={`${reportRecipients.length} sur ${MAX_REPORT_RECIPIENTS} adresses. Validez chaque adresse avec Entrée ou une virgule.`}
                    error={recipientsMissing ? 'Ajoutez au moins une adresse, ou désactivez le rapport par e-mail.' : undefined}
                  >
                    {({ id, describedBy, invalid }) => <EmailRecipientsInput value={reportRecipients} onChange={onReportRecipients} max={MAX_REPORT_RECIPIENTS} inputId={id} describedBy={describedBy} invalid={invalid} />}
                  </Field>
                )}
              </>
            ) : (
              <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm leading-5 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">L’envoi du rapport par e-mail demande le droit d’exporter les rapports.</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
