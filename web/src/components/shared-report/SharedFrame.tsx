"use client";

import { Printer } from 'lucide-react';
import { useEffect } from 'react';
import { HumelyLogo } from '../brand/HumelyLogo';
import { useT } from '../../lib/i18n';

/**
 * The page around a shared report: who it comes from (Humely, top and bottom), a way to print it, and nothing that only makes sense inside the product — no
 * app navigation, no account menu. The report is always light: it is meant to be read by someone else, on their screen or on paper, whatever their own theme.
 */
export function SharedFrame({ nav, onPrint, children }: { nav?: React.ReactNode; onPrint?: () => void; children: React.ReactNode }) {
  const t = useT();

  useEffect(() => {
    const root = document.documentElement;
    const previous = root.dataset.theme;
    root.dataset.theme = 'light';
    return () => { if (previous) root.dataset.theme = previous; else delete root.dataset.theme; };
  }, []);

  return (
    <div className="min-h-screen bg-[#f7f8fc] text-slate-900 [-webkit-print-color-adjust:exact] [print-color-adjust:exact] print:bg-white">
      {/* Printed copy: real page margins (the browser's default is almost none), so the first line never touches the edge of the sheet. */}
      <style>{'@page { margin: 20mm 18mm 22mm; }'}</style>
      <a href="#rapport" className="sr-only z-30 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-violet-700 shadow-lg focus:not-sr-only focus:fixed focus:left-4 focus:top-4">{t('Aller au rapport')}</a>
      <header className="border-b border-slate-200/70 bg-white print:border-slate-200">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6 print:h-auto print:pb-5 print:pt-2">
          <a href="https://humely.io" target="_blank" rel="noreferrer" className="inline-flex h-11 items-center rounded outline-none focus-visible:ring-2 focus-visible:ring-violet-500" aria-label={t('Humely, ouvre le site dans un nouvel onglet')}><HumelyLogo height={30} priority /></a>
          <div className="flex items-center gap-4">
            <p className="hidden text-sm text-slate-500 sm:block">{t('Rapport partagé en lecture seule')}</p>
            {onPrint && (
              <button type="button" onClick={onPrint} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 motion-reduce:transition-none print:hidden">
                <Printer size={14} aria-hidden />{t('Imprimer ou enregistrer en PDF')}
              </button>
            )}
          </div>
        </div>
      </header>
      {nav}
      <main id="rapport" tabIndex={-1} className="mx-auto w-full max-w-5xl space-y-10 px-4 py-8 outline-none sm:px-6 sm:py-10 print:space-y-8 print:pb-6 print:pt-8">{children}</main>
      <footer className="border-t border-slate-200/70 bg-white print:border-slate-200">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-8 sm:px-6">
          <div className="flex items-center gap-3">
            <HumelyLogo height={24} />
            <p className="max-w-md text-sm leading-6 text-slate-500">{t('Rapport généré par Humely, plateforme de simulation de phishing et de sensibilisation à la cybersécurité.')}</p>
          </div>
          <a href="https://humely.io" target="_blank" rel="noreferrer" className="inline-flex h-10 items-center rounded text-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 print:hidden">{t('Découvrir Humely')}</a>
        </div>
      </footer>
    </div>
  );
}

/** A full-page message in the report's own frame: an invalid link, a failure, a report without figures. */
export function SharedNotice({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return (
    <div role="status" className="mx-auto max-w-xl rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-[0_2px_10px_rgba(15,23,42,0.025)] sm:p-10">
      <h1 className="text-xl font-bold tracking-tight text-slate-950">{title}</h1>
      <p className="mt-3 text-[15px] leading-7 text-slate-600">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
