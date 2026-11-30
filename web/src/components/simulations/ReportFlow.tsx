'use client';

import Link from 'next/link';
import { ArrowRight, CheckCircle2, Flag, Inbox, ScanSearch, ShieldAlert } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { useT } from '../../lib/i18n';
import { MailSketch } from '../integrations/hub/MailSection';
import { focusRing } from '../ui/button-styles';

/** Puts a link where the sentence says {link}, so the whole sentence stays one translatable text. */
function withLink(sentence: string, link: ReactNode) {
  return sentence.split(/(\{link\})/).map((part, index) => (part === '{link}' ? <Fragment key={index}>{link}</Fragment> : part));
}

/**
 * What the button does, in a few seconds: a message arrives, the collaborator clicks « Signaler » in their mailbox, Humely checks whether it is one of its own simulations, and
 * the report goes one of two ways. It states the rule of the product (docs/integrations/report-button.md) and draws nothing that is not true.
 */
export function ReportFlow() {
  const t = useT();
  const step = 'flex items-start gap-3';
  const icon = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200';
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,21rem)] lg:items-start">
        <ol className="space-y-5">
          <li className={step}><span aria-hidden className={icon}><Inbox size={18} /></span><div><p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Un collaborateur reçoit un message suspect')}</p><p className="text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Il n’a pas besoin de cliquer dessus.')}</p></div></li>
          <li className={step}><span aria-hidden className={icon}><Flag size={18} /></span><div><p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Il clique sur « Signaler » dans sa messagerie')}</p><p className="text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Le bouton est installé dans Outlook ou dans Gmail.')}</p></div></li>
          <li className={step}><span aria-hidden className={icon}><ScanSearch size={18} /></span><div><p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Humely regarde si le message vient d’une de ses simulations')}</p><p className="text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Deux issues possibles :')}</p></div></li>
        </ol>
        <MailSketch />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 px-4 py-3 dark:border-emerald-500/30 dark:bg-emerald-500/10"><p className="flex items-center gap-2 text-sm font-semibold text-emerald-900 dark:text-emerald-200"><CheckCircle2 size={15} aria-hidden />{t('C’est une simulation')}</p><p className="mt-1 text-[13px] leading-5 text-emerald-900/90 dark:text-emerald-200/90">{t('Le collaborateur reçoit une confirmation immédiate : le réflexe est mesuré et encouragé.')}</p></div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900"><p className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-100"><ShieldAlert size={15} aria-hidden />{t('C’est un vrai message suspect')}</p><p className="mt-1 text-[13px] leading-5 text-slate-700 dark:text-slate-300">{withLink(t('Le signalement arrive dans {link}, où votre équipe sécurité le qualifie.'), <Link href="/phishing-reports" className={`inline-flex items-center gap-1 rounded font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300 ${focusRing}`}>{t('Signalements')}<ArrowRight size={12} aria-hidden /></Link>)}</p></div>
      </div>
    </div>
  );
}
