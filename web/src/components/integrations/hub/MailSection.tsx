'use client';

import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { ArrowRight, Flag, Forward, Reply } from 'lucide-react';
import { currentLocale, useT } from '../../../lib/i18n';
import { reportDigest, type ReportSource } from '../../../lib/integrations-status';
import { SectionHeader } from './SectionHeader';
import { panel, quietButton } from './ui';

/** Puts a link where the sentence says {link}, so the whole sentence stays one translatable text. */
function withLink(sentence: string, link: ReactNode) {
  return sentence.split(/(\{link\})/).map((part, index) => (part === '{link}' ? <Fragment key={index}>{link}</Fragment> : part));
}

type Props = {
  /** Null when the person may not read the reports; `loading` while they load; `error` when they could not be read. */
  reports: { loading: boolean; error: boolean; items: Array<{ source: ReportSource; createdAt: string }> | null };
  canManage: boolean;
};

/**
 * A purely illustrative sketch of the « Signaler » button in a mailbox. It is NOT a screenshot and NOT a working add-in: the caption says so,
 * and it is hidden from assistive technology (the text beside it says the same in words).
 */
export function MailSketch() {
  const t = useT();
  return (
    <figure className="min-w-0">
      <div aria-hidden className="select-none overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950/40">
        <div className="flex items-center gap-1 overflow-hidden border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
          <span className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400"><Reply size={13} />{t('Répondre')}</span>
          <span className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400"><Forward size={13} />{t('Transférer')}</span>
          <span className="ml-auto flex shrink-0 items-center gap-1.5 rounded-md bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white ring-4 ring-violet-100 dark:ring-violet-500/20"><Flag size={13} />{t('Signaler')}</span>
        </div>
        <div className="space-y-3 p-4">
          <div className="flex items-center gap-3">
            <span className="h-8 w-8 shrink-0 rounded-full bg-slate-200 dark:bg-slate-700" />
            <div className="min-w-0 flex-1 space-y-1.5"><span className="block h-2.5 w-2/5 rounded bg-slate-300 dark:bg-slate-600" /><span className="block h-2 w-3/5 rounded bg-slate-200 dark:bg-slate-700" /></div>
          </div>
          <span className="block h-3 w-4/5 rounded bg-slate-300 dark:bg-slate-600" />
          <div className="space-y-1.5"><span className="block h-2 w-full rounded bg-slate-200 dark:bg-slate-700" /><span className="block h-2 w-11/12 rounded bg-slate-200 dark:bg-slate-700" /><span className="block h-2 w-2/3 rounded bg-slate-200 dark:bg-slate-700" /></div>
        </div>
      </div>
      <figcaption className="mt-2 text-xs text-slate-600 dark:text-slate-400">{t('Illustration simplifiée : l’aspect exact dépend d’Outlook ou de Gmail.')}</figcaption>
    </figure>
  );
}

/** The mailbox add-ins: what the button does for collaborators, how it relates to the simulations, and what Humely can really tell about it. */
export function MailSection({ reports, canManage }: Props) {
  const t = useT();
  const digest = reports.items ? reportDigest(reports.items) : null;
  const formatDate = (iso: string) => new Date(iso).toLocaleDateString(currentLocale(), { dateStyle: 'long' });

  return (
    <section id="integ-mail" aria-labelledby="integ-mail-title" className="space-y-5">
      <SectionHeader
        id="integ-mail-title"
        title={t('Messagerie')}
        description={t('Facilitez le signalement des emails suspects directement depuis la boîte de réception de vos collaborateurs.')}
        action={canManage ? <Link href="/settings/report-button" className={quietButton}>{t('Installer le bouton « Signaler »')}<ArrowRight size={16} aria-hidden /></Link> : undefined}
      />

      <div className={`${panel} grid gap-8 p-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:items-start`}>
        <div className="min-w-0 space-y-5">
          <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">{t('Un bouton « Signaler » apparaît dans Outlook et dans Gmail. Vos collaborateurs signalent un message suspect en un clic, sans avoir à cliquer dessus au préalable.')}</p>
          <ul className="space-y-3 text-sm leading-6">
            <li className="flex gap-3">
              <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-600 dark:bg-violet-400" />
              <span><strong className="block font-semibold text-slate-950 dark:text-slate-100">{t('Sur une simulation Humely')}</strong><span className="text-slate-700 dark:text-slate-300">{t('Le collaborateur reçoit une confirmation immédiate, et son réflexe est mesuré et encouragé.')}</span></span>
            </li>
            <li className="flex gap-3">
              <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-600 dark:bg-violet-400" />
              <span><strong className="block font-semibold text-slate-950 dark:text-slate-100">{t('Sur un vrai message suspect')}</strong><span className="text-slate-700 dark:text-slate-300">{withLink(t('Le signalement arrive dans {link}, où votre équipe sécurité le qualifie.'), <Link href="/phishing-reports" className="font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">{t('Signalements')}</Link>)}</span></span>
            </li>
          </ul>
          <p className="text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Le bouton fait partie du dispositif de simulation : il s’installe et se règle avec les simulations, dans Configuration › Simulations.')}</p>

        </div>
        <div className="min-w-0 space-y-5">
          <MailSketch />
          {(reports.loading || reports.error || digest) && <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
            {reports.loading ? (
              <div role="status" className="h-5 w-2/3 animate-pulse rounded bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">{t('Recherche des signalements…')}</span></div>
            ) : reports.error ? (
              <p className="text-[13px] text-slate-600 dark:text-slate-400">{t('Les signalements n’ont pas pu être chargés.')}</p>
            ) : digest === null ? null : digest.total === 0 ? (
              <p className="text-[13px] leading-5 text-slate-700 dark:text-slate-300"><strong className="font-semibold text-slate-950 dark:text-slate-100">{t('Aucun signalement reçu par le bouton pour l’instant.')}</strong> {t('Humely ne peut pas savoir si le bouton est installé chez vos collaborateurs : le premier signalement le confirmera.')}</p>
            ) : (
              <p className="text-[13px] leading-5 text-slate-700 dark:text-slate-300">
                <strong className="font-semibold text-slate-950 dark:text-slate-100">{t('{count, plural, one {# vrai signalement reçu} other {# vrais signalements reçus}} par le bouton', { count: digest.total })}</strong>
                {(digest.outlook > 0 || digest.gmail > 0) && <> · Outlook {digest.outlook} · Gmail {digest.gmail}</>}
                {digest.lastAt && <> · {t('dernier le {date}', { date: formatDate(digest.lastAt) })}</>}
              </p>
            )}
          </div>}
        </div>
      </div>
    </section>
  );
}
