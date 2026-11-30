'use client';

import { useState } from 'react';
import Image from 'next/image';
import { ArrowRight, Check, ChevronDown, ShieldCheck, Users, X } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { DIRECTORY_TRUST } from './directory-trust';
import { ProviderLogo } from './provider-logos';
import type { DirectoryProvider } from './directory-providers';

/** Who gives what to whom, in one line: the directory is read by Humely, in one direction, and the administrator chooses who is imported. */
function DataFlow({ provider }: { provider: DirectoryProvider }) {
  const t = useT();
  const node = 'flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white dark:border-slate-600 dark:bg-slate-900';
  const label = 'text-[11px] font-medium leading-4 text-slate-600 dark:text-slate-400';
  return (
    <figure className="m-0">
      <div className="flex items-start justify-between" aria-hidden>
        <div className="flex w-[76px] flex-col items-center gap-1.5 text-center"><span className={node}><ProviderLogo provider={provider} size={22} /></span><span className={label}>{t('Votre annuaire')}</span></div>
        <ArrowRight size={16} className="mt-3.5 text-violet-500" />
        <div className="flex w-[76px] flex-col items-center gap-1.5 text-center"><Image src="/brand/humely-app-icon.svg" alt="" width={44} height={44} unoptimized className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-600" /><span className={label}>Humely</span></div>
        <ArrowRight size={16} className="mt-3.5 text-violet-500" />
        <div className="flex w-[76px] flex-col items-center gap-1.5 text-center"><span className={node}><Users size={20} className="text-slate-700 dark:text-slate-300" /></span><span className={label}>{t('Vos collaborateurs')}</span></div>
      </div>
      <figcaption className="mt-3 text-center text-xs leading-5 text-slate-600 dark:text-slate-400">{t('Lecture seule, dans un seul sens. Vous choisissez qui importer.')}</figcaption>
    </figure>
  );
}

function Disclosure({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-t border-slate-200 dark:border-slate-700">
      <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg text-left text-[13px] font-semibold text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-200">
        {title}
        <ChevronDown size={15} aria-hidden className={`shrink-0 text-slate-500 transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="pt-fade pb-3">{children}</div>}
    </div>
  );
}

/**
 * What the administrator authorises, answered before they click: what is read, what is not, why the connection is safe, how to take the access back,
 * and (on demand) the exact permissions. From `lg` it is a column beside the form; on a phone it folds under it behind one button, so the form
 * keeps the screen. All the content comes from directory-trust.ts, checked against what the server really asks for.
 */
export function DirectoryTrustPanel({ provider }: { provider: DirectoryProvider }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const trust = DIRECTORY_TRUST[provider];
  const bodyId = `trust-${provider}`;

  return (
    <aside aria-label={t('Ce que vous autorisez')} className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/50 lg:p-5">
      <button type="button" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((value) => !value)} className="flex min-h-10 w-full items-center justify-between gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-500 lg:hidden">
        <span className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-100"><ShieldCheck size={16} aria-hidden className="text-violet-600 dark:text-violet-400" />{t('Ce que vous autorisez')}</span>
        <ChevronDown size={16} aria-hidden className={`text-slate-500 transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      <h3 className="hidden items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-100 lg:flex"><ShieldCheck size={16} aria-hidden className="text-violet-600 dark:text-violet-400" />{t('Ce que vous autorisez')}</h3>

      <div id={bodyId} className={`${open ? 'block' : 'hidden'} space-y-5 pt-4 lg:block lg:pt-4`}>
        <DataFlow provider={provider} />

        <section>
          <h4 className="text-xs font-semibold text-slate-950 dark:text-slate-100">{t('Humely lit')}</h4>
          <ul className="mt-2 space-y-1.5">
            {trust.reads.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-start gap-2.5 text-[13px] leading-5 text-slate-700 dark:text-slate-300">
                <span aria-hidden className="mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"><Check size={11} strokeWidth={3} /></span>
                <span className="flex items-start gap-1.5"><Icon size={14} aria-hidden className="mt-[3px] shrink-0 text-slate-400" />{t(label)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h4 className="text-xs font-semibold text-slate-950 dark:text-slate-100">{t('Humely ne lit jamais')}</h4>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {trust.neverReads.map(({ icon: Icon, label }) => (
              <li key={label} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white py-1 pl-2 pr-2.5 text-xs font-medium text-slate-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300">
                <X size={12} strokeWidth={3} aria-hidden className="text-rose-600 dark:text-rose-400" /><Icon size={12} aria-hidden className="text-slate-400" /><span className="sr-only">{t('Jamais :')} </span>{t(label)}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h4 className="text-xs font-semibold text-slate-950 dark:text-slate-100">{t('Une connexion sûre')}</h4>
          <ul className="mt-2 space-y-2">
            {trust.security.map((line) => (
              <li key={line} className="flex gap-2.5 text-[13px] leading-5 text-slate-700 dark:text-slate-300"><ShieldCheck size={15} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-400" />{t(line)}</li>
            ))}
          </ul>
        </section>

        <div>
          <Disclosure title={t('Retirer l’accès à tout moment')}>
            <ul className="space-y-2 text-[13px] leading-5 text-slate-700 dark:text-slate-300">{trust.revoke.map((line) => <li key={line}>{t(line)}</li>)}</ul>
          </Disclosure>
          <Disclosure title={t('Détail des permissions demandées')}>
            <ul className="space-y-2 text-[13px] leading-5 text-slate-700 dark:text-slate-300">
              {trust.permissions.map((permission) => (
                <li key={permission.technical}>{t(permission.plain)} <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-600">{permission.technical}</code></li>
              ))}
            </ul>
            <p className="mt-2.5 text-xs leading-5 text-slate-600 dark:text-slate-400">{t(trust.permissionsNote)}</p>
          </Disclosure>
        </div>
      </div>
    </aside>
  );
}
