"use client";

import Link from 'next/link';
import { AlertCircle, ArrowRight, Check, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useT } from '../../lib/i18n';
import { HumelyLogo } from '../brand/HumelyLogo';
import { Reveal } from '../ui/Reveal';

// The visual tokens of the account pages — one place, so sign-in and sign-up are one design: a white card on the river of light (AuthBackdrop), white fields,
// a night-blue action (the colour of the logo) with a slow sheen on hover, and nothing else competing.
export const fieldClass = 'peer h-11 w-full rounded-[10px] border border-slate-200 bg-white/90 px-4 text-base text-slate-950 shadow-[0_1px_2px_rgba(30,27,75,0.05)] outline-none transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-slate-400 hover:border-slate-300 focus:border-violet-500 focus:bg-white focus:shadow-[0_0_0_4px_rgba(124,58,237,0.13)] aria-[invalid=true]:border-rose-400 aria-[invalid=true]:focus:shadow-[0_0_0_4px_rgba(244,63,94,0.12)] sm:text-sm dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:hover:border-slate-600 dark:focus:border-violet-400 dark:focus:bg-slate-950 dark:aria-[invalid=true]:border-rose-500';
export const codeClass = 'h-14 w-full rounded-xl border border-slate-200 bg-white/90 px-4 text-center font-mono text-xl tracking-[0.35em] text-slate-950 outline-none transition-[border-color,box-shadow] duration-150 placeholder:font-sans placeholder:text-base placeholder:tracking-normal placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:shadow-[0_0_0_4px_rgba(124,58,237,0.13)] dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100 dark:placeholder:text-slate-500';
export const primaryButtonClass = 'group relative flex h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-[10px] bg-[#1e1b4b] text-sm font-semibold text-white before:pointer-events-none before:absolute before:inset-y-0 before:-left-2/3 before:w-1/2 before:-skew-x-[18deg] before:bg-gradient-to-r before:from-transparent before:via-white/20 before:to-transparent before:opacity-0 before:transition-[transform,opacity] before:duration-700 hover:before:translate-x-[420%] hover:before:opacity-100 motion-reduce:before:hidden shadow-[0_1px_0_rgba(255,255,255,0.14)_inset,0_10px_24px_-10px_rgba(30,27,75,0.7)] outline-none transition duration-150 hover:bg-[#2b2766] focus-visible:ring-4 focus-visible:ring-violet-500/35 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none dark:bg-violet-600 dark:hover:bg-violet-500';
export const linkClass = 'rounded font-semibold text-violet-700 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300';
export const labelClass = 'block text-[13px] font-medium text-slate-700 dark:text-slate-300';
export const revealButtonClass = 'absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 outline-none transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100';

/** Heading block shared by every step, centred in the card: optional icon, title, one sentence. */
export function StepHeader({ icon, title, children }: { icon?: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="text-center">
      {icon}
      <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-slate-950 sm:text-2xl dark:text-white">{title}</h1>
      <p className="mx-auto mt-2 max-w-[24rem] text-sm leading-relaxed text-slate-600 dark:text-slate-400">{children}</p>
    </div>
  );
}

export function StepIcon({ tone, children }: { tone: 'violet' | 'amber' | 'emerald'; children: ReactNode }) {
  const tones = { violet: 'bg-violet-50 text-violet-600 ring-violet-100 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/20', amber: 'bg-amber-50 text-amber-600 ring-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/20', emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/20' };
  return <span className={`mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl ring-1 ${tones[tone]}`}>{children}</span>;
}

export function FormError({ children }: { children: ReactNode }) {
  return <p role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/90 px-3.5 py-3 text-sm leading-relaxed text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"><AlertCircle size={16} aria-hidden className="mt-0.5 shrink-0" /><span>{children}</span></p>;
}

/**
 * The form-level message (what the server answered). The live region is always in the page — a region that appears together with its message is often not
 * read out — and the message eases open instead of pushing the form down in one jump; it keeps its words while it closes.
 */
export function FormAlert({ message }: { message: string }) {
  const [last, setLast] = useState(message);
  if (message && message !== last) setLast(message);
  return (
    <div role="alert">
      <Reveal open={message !== ''}>
        <p className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/90 px-3.5 py-3 text-sm leading-relaxed text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"><AlertCircle size={16} aria-hidden className="mt-0.5 shrink-0" /><span>{message || last}</span></p>
      </Reveal>
    </div>
  );
}

export function Notice({ tone, children }: { tone: 'amber' | 'emerald'; children: ReactNode }) {
  const tones = { amber: 'border-amber-200 bg-amber-50/90 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200', emerald: 'border-emerald-200 bg-emerald-50/90 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200' };
  return <p role="status" className={`mt-6 rounded-xl border px-4 py-3 text-sm leading-6 ${tones[tone]}`}>{children}</p>;
}

/**
 * One field: its label (always visible — a placeholder never carries the meaning), the control, then ONE line under it: the error if there is one, else the hint.
 * That line eases in and out; it is tied to the input with `aria-describedby`. `labelAside` sits at the right of the label (« Mot de passe oublié ? »).
 */
export function AuthField({ id, label, labelAside, hint, error, children }: { id: string; label: string; labelAside?: ReactNode; hint?: ReactNode; error?: string; children: (describedBy: string | undefined) => ReactNode }) {
  const [lastError, setLastError] = useState(error ?? '');
  if (error && error !== lastError) setLastError(error);
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  const text = error ? error : hint;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className={labelClass}>{label}</label>
        {labelAside}
      </div>
      {children(describedBy)}
      <Reveal open={Boolean(text)}>
        {error || !hint
          ? <p id={`${id}-error`} className="flex items-start gap-1.5 pt-2 text-[13px] leading-snug text-rose-700 dark:text-rose-300"><AlertCircle size={14} aria-hidden className="mt-px shrink-0" />{error || lastError}</p>
          : <div id={`${id}-hint`} className="pt-2 text-[13px] leading-snug text-slate-600 dark:text-slate-300">{hint}</div>}
      </Reveal>
    </div>
  );
}

/** The password input with its show / hide control, and a quiet note when Caps Lock is on (the commonest reason a right password is refused). */
export function PasswordInput({ id, value, onChange, autoComplete, invalid, describedBy, onBlur, placeholder }: { id: string; value: string; onChange: (value: string) => void; autoComplete: 'current-password' | 'new-password'; invalid?: boolean; describedBy?: string; onBlur?: () => void; placeholder?: string }) {
  const t = useT();
  const noteId = useId();
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const watch = (e: KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState('CapsLock'));
  return (
    <>
      <div className="relative">
        <input ref={input} id={id} type={shown ? 'text' : 'password'} autoComplete={autoComplete} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} onKeyDown={watch} onKeyUp={watch} onBlur={() => { setCaps(false); onBlur?.(); }} aria-invalid={invalid || undefined} aria-describedby={[describedBy, caps ? noteId : undefined].filter(Boolean).join(' ') || undefined} className={`${fieldClass} pr-12`} />
        <button type="button" onClick={() => { setShown((v) => !v); input.current?.focus(); }} aria-label={shown ? t('Masquer le mot de passe') : t('Afficher le mot de passe')} aria-pressed={shown} className={revealButtonClass}>{shown ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}</button>
      </div>
      <p id={noteId} role="status" className={`pt-2 text-[13px] leading-snug text-amber-700 dark:text-amber-300 ${caps ? '' : 'sr-only'}`}>{caps ? t('La touche Verr. Maj. est activée.') : ''}</p>
    </>
  );
}

/** The primary action; its label says what is happening while the request runs, and `done` (only once the server has answered yes) says it worked while the page changes. */
export function SubmitButton({ loading, done = false, disabled, idle, busy, success, arrow = true }: { loading: boolean; done?: boolean; disabled?: boolean; idle: string; busy: string; success?: string; arrow?: boolean }) {
  return (
    <button type="submit" disabled={loading || done || disabled} aria-busy={loading} className={`${primaryButtonClass} ${loading ? 'disabled:cursor-progress disabled:opacity-100' : done ? 'disabled:opacity-100' : ''}`}>
      {done ? <><Check size={17} aria-hidden className="text-emerald-300" />{success ?? idle}</>
        : loading ? <><Loader2 size={17} aria-hidden className="motion-safe:animate-spin" />{busy}</>
        : <>{idle}{arrow && <ArrowRight size={17} aria-hidden className="transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />}</>}
    </button>
  );
}

/**
 * The frame of the account pages (sign-in, sign-up): one white card, centred, on the river of light. The logo opens it; the content follows (`contentKey`
 * replays the short entrance when it changes, a new step); a quiet strip closes it with the way to the sibling page (`footer`); under it, two small
 * links. The card is solid on purpose: it stays crisp and costs nothing while the light moves behind it.
 */
export function AuthShell({ footer, contentKey, children }: { footer?: ReactNode; contentKey?: string; children: ReactNode }) {
  const t = useT();
  return (
    <div className="relative flex min-h-dvh flex-col items-center px-4 text-slate-900 sm:px-6 dark:text-slate-100">
      <main className="flex w-full flex-1 items-center justify-center py-10 sm:py-14">
        <div className="w-full max-w-[28rem] motion-safe:animate-[card-in_600ms_cubic-bezier(0.16,1,0.3,1)_both]">
          <div className="rounded-[22px] border border-slate-200/90 bg-white shadow-[0_1px_2px_rgb(15_23_42/0.05),0_2px_6px_-2px_rgb(15_23_42/0.06),0_40px_90px_-30px_rgb(49_46_129/0.45)] ring-1 ring-white/70 dark:border-white/10 dark:bg-slate-900 dark:shadow-[0_1px_2px_rgb(0_0_0/0.4),0_34px_80px_-24px_rgb(0_0_0/0.75)]">
            <div className="px-6 pb-8 pt-9 sm:px-10 sm:pb-10 sm:pt-11">
              <Link href="/" aria-label={t('Humely, accueil')} className="mx-auto mb-7 flex w-fit rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
                <HumelyLogo height={34} priority className="dark:hidden" />
                <HumelyLogo height={34} variant="white" className="hidden dark:block" />
              </Link>
              <div key={contentKey} className="motion-safe:animate-[login-in_420ms_cubic-bezier(0.16,1,0.3,1)_both]">
                {children}
              </div>
            </div>
            {footer && <div className="rounded-b-[22px] border-t border-slate-200/90 bg-slate-50/90 px-6 py-4 text-center text-[13px] text-slate-700 sm:px-10 dark:border-white/10 dark:bg-slate-950/50 dark:text-slate-300">{footer}</div>}
          </div>
        </div>
      </main>

      <footer className="flex flex-col items-center gap-1 pb-6 text-xs text-slate-700 sm:flex-row sm:gap-5 dark:text-slate-300">
        <span className="inline-flex items-center gap-1.5"><ShieldCheck size={14} aria-hidden />{t('Votre espace est isolé et protégé.')}</span>
        <span className="flex gap-5">
          <Link href="/rgpd" className="-my-2.5 rounded py-2.5 outline-none hover:text-slate-950 focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:text-white">{t('Confidentialité')}</Link>
          <Link href="/contact" className="-my-2.5 rounded py-2.5 outline-none hover:text-slate-950 focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:text-white">{t('Aide')}</Link>
        </span>
      </footer>
    </div>
  );
}
