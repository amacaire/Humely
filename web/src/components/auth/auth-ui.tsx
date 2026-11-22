"use client";

import Link from 'next/link';
import { AlertCircle, ArrowRight, Loader2, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { useT } from '../../lib/i18n';
import { HumelyLogo } from '../brand/HumelyLogo';
import { LoginBrandPanel } from './LoginBrandPanel';

// Visual tokens of the sign-in and sign-up forms — one place, so both pages stay one design.
export const fieldClass = 'peer h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 text-[15px] text-slate-950 shadow-[0_1px_2px_rgba(15,23,42,0.04)] outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-slate-400 hover:border-slate-300 focus:border-violet-500 focus:shadow-[0_0_0_4px_rgba(139,92,246,0.14)] aria-[invalid=true]:border-rose-400 aria-[invalid=true]:focus:shadow-[0_0_0_4px_rgba(244,63,94,0.12)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:hover:border-slate-600 dark:focus:border-violet-400 dark:aria-[invalid=true]:border-rose-500';
export const codeClass = 'h-14 w-full rounded-xl border border-slate-200 bg-white px-4 text-center font-mono text-xl tracking-[0.35em] text-slate-950 outline-none transition-[border-color,box-shadow] duration-150 placeholder:font-sans placeholder:text-base placeholder:tracking-normal placeholder:text-slate-400 focus:border-violet-500 focus:shadow-[0_0_0_4px_rgba(139,92,246,0.14)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500';
export const primaryButtonClass = 'group relative flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 text-[15px] font-semibold text-white shadow-[0_1px_0_rgba(255,255,255,0.12)_inset,0_8px_20px_-8px_rgba(15,23,42,0.5)] outline-none transition duration-150 hover:bg-slate-800 focus-visible:ring-4 focus-visible:ring-violet-500/30 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none dark:bg-violet-600 dark:hover:bg-violet-500';
export const linkClass = 'rounded font-semibold text-violet-700 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300';
export const labelClass = 'mb-2 block text-[13px] font-medium text-slate-700 dark:text-slate-300';
/** The icon inside a field, tinted while the field has focus (the input carries `peer`). */
export const fieldIconClass = 'pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 transition-colors peer-focus:text-violet-600 dark:text-slate-500 dark:peer-focus:text-violet-300';
export const revealButtonClass = 'absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 outline-none transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200';

/** Heading block shared by every step: optional icon, title, one sentence. */
export function StepHeader({ icon, title, children }: { icon?: ReactNode; title: string; children: ReactNode }) {
  return (
    <div>
      {icon}
      <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.025em] text-slate-950 sm:text-[32px] dark:text-white">{title}</h1>
      <p className="mt-2.5 text-[15px] leading-relaxed text-slate-500 dark:text-slate-400">{children}</p>
    </div>
  );
}

export function StepIcon({ tone, children }: { tone: 'violet' | 'amber' | 'emerald'; children: ReactNode }) {
  const tones = { violet: 'bg-violet-50 text-violet-600 ring-violet-100 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/20', amber: 'bg-amber-50 text-amber-600 ring-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/20', emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/20' };
  return <span className={`mb-6 flex h-11 w-11 items-center justify-center rounded-xl ring-1 ${tones[tone]}`}>{children}</span>;
}

export function FormError({ children }: { children: ReactNode }) {
  return <p role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm leading-relaxed text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"><AlertCircle size={16} aria-hidden className="mt-0.5 shrink-0" /><span>{children}</span></p>;
}

/** The message under one field, tied to it by `id` (the input points at it with aria-describedby). */
export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return <p id={id} className="mt-2 flex items-start gap-1.5 text-[13px] leading-snug text-rose-700 dark:text-rose-300"><AlertCircle size={14} aria-hidden className="mt-px shrink-0" />{children}</p>;
}

export function Notice({ tone, children }: { tone: 'amber' | 'emerald'; children: ReactNode }) {
  const tones = { amber: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200', emerald: 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200' };
  return <p role="status" className={`mt-6 rounded-xl border px-4 py-3 text-sm leading-6 ${tones[tone]}`}>{children}</p>;
}

/** The primary action; its label says what is happening while the request runs. */
export function SubmitButton({ loading, disabled, idle, busy, arrow = true }: { loading: boolean; disabled?: boolean; idle: string; busy: string; arrow?: boolean }) {
  return (
    <button type="submit" disabled={loading || disabled} aria-busy={loading} className={primaryButtonClass}>
      {loading ? <><Loader2 size={17} aria-hidden className="motion-safe:animate-spin" />{busy}</> : <>{idle}{arrow && <ArrowRight size={17} aria-hidden className="transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />}</>}
    </button>
  );
}

/**
 * The frame of the account pages (sign-in, sign-up): logo and an optional aside on top, the form centred, a quiet footer, and the
 * brand panel on the right from `lg`. `contentKey` replays the entrance when the content changes (a new step).
 */
export function AuthShell({ headerAside, contentKey, children }: { headerAside?: ReactNode; contentKey?: string; children: ReactNode }) {
  const t = useT();
  return (
    <div className="grid min-h-dvh bg-white text-slate-900 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] dark:bg-[#0f1320] dark:text-slate-100">
      <div className="relative flex min-h-dvh flex-col px-6 sm:px-10 lg:px-14 xl:px-20">
        {/* Below lg the brand panel is gone: the same quiet grid, fading out under the header, keeps a trace of it. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[460px] bg-[linear-gradient(rgba(15,23,42,0.055)_1px,transparent_1px),linear-gradient(90deg,rgba(15,23,42,0.055)_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_70%_75%_at_50%_0%,black,transparent)] lg:hidden dark:bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)]" />
        <header className="relative flex items-center justify-between gap-4 py-7 sm:py-9">
          <Link href="/" aria-label={t('Humely, accueil')} className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
            <HumelyLogo height={34} priority className="dark:hidden" />
            <HumelyLogo height={34} variant="white" className="hidden dark:block" />
          </Link>
          {headerAside}
        </header>

        <main className="relative flex flex-1 items-center py-8 sm:py-12">
          <div key={contentKey} className="mx-auto w-full max-w-[400px] motion-safe:animate-[login-in_420ms_cubic-bezier(0.16,1,0.3,1)_both]">
            {children}
          </div>
        </main>

        <footer className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-slate-100 py-6 text-xs text-slate-400 dark:border-slate-800/80 dark:text-slate-500">
          <span className="inline-flex items-center gap-1.5"><ShieldCheck size={14} aria-hidden className="text-slate-400 dark:text-slate-500" />{t('Votre espace est isolé et protégé.')}</span>
          <span className="flex gap-4">
            <Link href="/rgpd" className="rounded outline-none hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:text-slate-300">{t('Confidentialité')}</Link>
            <Link href="/contact" className="rounded outline-none hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:text-slate-300">{t('Aide')}</Link>
          </span>
        </footer>
      </div>

      <LoginBrandPanel />
    </div>
  );
}
