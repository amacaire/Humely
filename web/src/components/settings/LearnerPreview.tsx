"use client";

import { Check, ShieldAlert } from 'lucide-react';
import { useLocale, useT } from '../../lib/i18n';
import { UI, isLocale } from '../../lib/learning-i18n';
import type { ReportingMethod } from '../../lib/learning-types';

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * What a collaborator reads, in the page shown after a revealed simulation, of what THIS page controls: how to report at their organisation, who to
 * contact, the instructions, the accent colour of the action, and the note about the use of the results. It uses the very words of the collaborator's
 * page (lib/learning-i18n.ts), updating with the form before anything is saved. The rest of the page (the lesson, the quiz) does not depend on these settings.
 */
export function LearnerPreview({ method, contact, instructions, color, note, organizationName, saved }: {
  method?: ReportingMethod;
  contact?: string;
  instructions?: string;
  color?: string;
  note?: string;
  organizationName?: string;
  /** Whether what is shown is what is saved (undefined: not said). The preview follows the form: it must never look saved when it is not. */
  saved?: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const ui = UI[isLocale(locale) ? locale : 'fr'];
  const accent = color && HEX.test(color) ? color : '#4f46e5';
  const hasReporting = Boolean(method || contact || instructions);
  return (
    <figure aria-label={t('Aperçu de la page du collaborateur')} className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950">
      <figcaption className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: accent }} />
        {t('Ce que voit le collaborateur')}
        {saved !== undefined && <span className="ml-auto inline-flex shrink-0 items-center gap-1 font-medium text-slate-700 dark:text-slate-300">{saved ? <><Check size={12} aria-hidden />{t('Enregistré')}</> : t('Aperçu non enregistré')}</span>}
      </figcaption>
      <div className="space-y-4 p-4">
        <section className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-950/5 dark:bg-slate-800 dark:ring-white/10">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-50"><ShieldAlert size={16} aria-hidden style={{ color: accent }} />{ui.reportingTitle}</h3>
          {hasReporting ? (
            <dl className="mt-3 space-y-3 text-sm leading-6">
              {method && <div className="font-semibold text-slate-950 dark:text-slate-50">{ui.reportingMethod[method]}</div>}
              {contact && (
                <div>
                  <dt className="text-xs font-medium text-slate-600 dark:text-slate-400">{ui.contactLabel}</dt>
                  <dd className="mt-0.5 break-all font-semibold text-slate-950 dark:text-slate-50">{contact}</dd>
                </div>
              )}
              {instructions && (
                <div>
                  <dt className="text-xs font-medium text-slate-600 dark:text-slate-400">{ui.instructionsLabel}</dt>
                  <dd className="mt-0.5 break-words text-slate-800 dark:text-slate-200">{instructions}</dd>
                </div>
              )}
            </dl>
          ) : (
            <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Aucun réglage : un message générique est affiché.')}</p>
          )}
        </section>
        <span className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-white" style={{ background: accent }}>{ui.seeSummary}</span>
        {organizationName && <p className="text-xs font-medium text-slate-700 dark:text-slate-300">{organizationName}</p>}
        <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">{note || ui.footer}</p>
      </div>
    </figure>
  );
}
