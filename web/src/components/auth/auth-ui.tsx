"use client";

import Link from 'next/link';
import { AlertCircle, ArrowLeft, ArrowRight, Check, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useT } from '../../lib/i18n';
import { HumelyLogo } from '../brand/HumelyLogo';
import { Reveal } from '../ui/Reveal';

/*
 * The account pages (sign-in, sign-up, recovery, invitation) in the identity of the public site (« Encre & signal »): paper, ink, one violet signal,
 * Geist with monospaced eyebrows. One place for the tokens, so every page is one design. The panel on the right (AuthPanel) lives in the layout.
 *
 * Fields: a visible label above (never a placeholder in its place), an icon that takes the signal colour while the field is active, the rose of an
 * error when it is wrong, a quiet check when what was typed is usable. Browser autofill keeps the field's own look (auth.css).
 */
export const fieldClass = 'peer h-12 w-full rounded-xl border border-ink/15 bg-white pl-11 pr-4 text-[15px] text-ink outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-slate-400 hover:border-ink/30 focus:border-violet-600 focus:shadow-[0_0_0_4px_rgb(124_58_237/0.13)] aria-[invalid=true]:border-rose-500 aria-[invalid=true]:focus:shadow-[0_0_0_4px_rgb(244_63_94/0.13)] read-only:bg-paper read-only:text-slate-600 dark:border-white/15 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:hover:border-white/30 dark:focus:border-violet-400 dark:read-only:bg-slate-900/60';
export const codeClass = 'h-14 w-full rounded-xl border border-ink/15 bg-white px-4 text-center font-mono text-xl tracking-[0.35em] text-ink outline-none transition-[border-color,box-shadow] duration-200 placeholder:font-sans placeholder:text-base placeholder:tracking-normal placeholder:text-slate-400 focus:border-violet-600 focus:shadow-[0_0_0_4px_rgb(124_58_237/0.13)] dark:border-white/15 dark:bg-slate-900 dark:text-slate-100';
export const primaryButtonClass = 'group relative flex h-12 w-full items-center justify-center gap-2 rounded-full bg-violet-600 text-[15px] font-semibold tracking-[-0.01em] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_12px_28px_-14px_rgb(124_58_237/0.85)] outline-none transition-[background-color,transform,box-shadow] duration-200 hover:bg-violet-700 focus-visible:shadow-[0_0_0_3px_#fff,0_0_0_5px_#7c3aed] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none dark:focus-visible:shadow-[0_0_0_3px_#020617,0_0_0_5px_#a78bfa]';
export const secondaryButtonClass = 'flex h-11 w-full items-center justify-center gap-2 rounded-full border border-ink/15 bg-white text-sm font-semibold text-ink outline-none transition-colors hover:border-ink/30 focus-visible:ring-2 focus-visible:ring-violet-600 dark:border-white/15 dark:bg-slate-900 dark:text-slate-100';
export const linkClass = 'rounded font-semibold text-violet-700 underline decoration-violet-300 underline-offset-[3px] outline-none transition-colors hover:decoration-violet-700 focus-visible:ring-2 focus-visible:ring-violet-600 dark:text-violet-300 dark:decoration-violet-500/50';
export const labelClass = 'block text-[13.5px] font-medium text-ink dark:text-slate-200';
export const revealButtonClass = 'absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 outline-none transition-colors hover:bg-violet-50 hover:text-ink focus-visible:ring-2 focus-visible:ring-violet-600 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-100';

/** The heading of a step: a monospaced eyebrow, the title, one sentence. Left-aligned, like the site's sections. */
export function StepHeader({ eyebrow, icon, title, children }: { eyebrow?: string; icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div>
      {icon}
      {eyebrow && <p className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400"><span className="text-violet-700 dark:text-violet-300">—</span> {eyebrow}</p>}
      <h1 className="mt-3 text-[clamp(1.85rem,3.2vw,2.35rem)] font-semibold leading-[1.06] tracking-[-0.035em] text-ink [text-wrap:balance] dark:text-white">{title}</h1>
      {children && <p className="mt-3 max-w-[30rem] text-[15px] leading-6 text-slate-600 dark:text-slate-400">{children}</p>}
    </div>
  );
}

export function StepIcon({ tone, children }: { tone: 'violet' | 'amber' | 'emerald'; children: ReactNode }) {
  const tones = { violet: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/25', amber: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/25', emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/25' };
  return <span className={`mb-5 flex h-11 w-11 items-center justify-center rounded-xl ring-1 ${tones[tone]}`}>{children}</span>;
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
        <p className="flex items-start gap-2.5 rounded-xl bg-rose-50 px-4 py-3 text-sm leading-relaxed text-rose-900 ring-1 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:ring-rose-900/60"><AlertCircle size={16} aria-hidden className="mt-0.5 shrink-0" /><span>{message || last}</span></p>
      </Reveal>
    </div>
  );
}

export function Notice({ tone, children }: { tone: 'amber' | 'emerald'; children: ReactNode }) {
  const tones = { amber: 'bg-amber-50 text-amber-950 ring-amber-200 dark:bg-amber-950/30 dark:text-amber-200 dark:ring-amber-900', emerald: 'bg-emerald-50 text-emerald-950 ring-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-200 dark:ring-emerald-900' };
  return <p role="status" className={`mt-6 rounded-xl px-4 py-3 text-sm leading-6 ring-1 ${tones[tone]}`}>{children}</p>;
}

/**
 * One field: its label (always visible), the control with its icon, then ONE line under it: the error if there is one, else the hint. That line eases in
 * and out and is tied to the input with `aria-describedby`. `labelAside` sits at the right of the label (« Mot de passe oublié ? »). `valid` shows a quiet
 * check at the end of the field once what was typed is usable (never on a password field, whose end holds the show / hide control).
 */
export function AuthField({ id, label, labelAside, hint, error, icon, valid = false, children }: { id: string; label: string; labelAside?: ReactNode; hint?: ReactNode; error?: string; icon?: ReactNode; valid?: boolean; children: (describedBy: string | undefined) => ReactNode }) {
  const [lastError, setLastError] = useState(error ?? '');
  if (error && error !== lastError) setLastError(error);
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  const text = error ? error : hint;
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className={labelClass}>{label}</label>
        {labelAside}
      </div>
      <div className="group relative">
        {icon && <span aria-hidden className={`pointer-events-none absolute left-4 top-1/2 z-10 -translate-y-1/2 transition-colors duration-200 ${error ? 'text-rose-600' : 'text-slate-400 group-focus-within:text-violet-700 dark:group-focus-within:text-violet-300'}`}>{icon}</span>}
        {children(describedBy)}
        <span aria-hidden className={`pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-emerald-600 transition-[opacity,transform] duration-200 motion-reduce:transition-none ${valid && !error ? 'scale-100 opacity-100' : 'scale-75 opacity-0'}`}><Check size={17} strokeWidth={2.5} /></span>
      </div>
      <Reveal open={Boolean(text)}>
        {error || !hint
          ? <p id={`${id}-error`} className="flex items-start gap-1.5 pt-2 text-[13px] leading-snug text-rose-700 dark:text-rose-300"><AlertCircle size={14} aria-hidden className="mt-px shrink-0" />{error || lastError}</p>
          : <div id={`${id}-hint`} className="pt-2 text-[13px] leading-snug text-slate-600 dark:text-slate-400">{hint}</div>}
      </Reveal>
    </div>
  );
}

/** The password input with its show / hide control, and a quiet note when Caps Lock is on (the commonest reason a right password is refused). Pasting and password managers work as usual. */
export function PasswordInput({ id, name, value, onChange, autoComplete, invalid, describedBy, onBlur, onFocus, placeholder, shown: controlledShown, onShownChange }: { id: string; name?: string; value: string; onChange: (value: string) => void; autoComplete: 'current-password' | 'new-password'; invalid?: boolean; describedBy?: string; onBlur?: () => void; onFocus?: () => void; placeholder?: string; shown?: boolean; onShownChange?: (shown: boolean) => void }) {
  const t = useT();
  const noteId = useId();
  const [ownShown, setOwnShown] = useState(false);
  const shown = controlledShown ?? ownShown;
  const [caps, setCaps] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const watch = (e: KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState('CapsLock'));
  const toggle = () => { const next = !shown; if (onShownChange) onShownChange(next); else setOwnShown(next); input.current?.focus(); };
  return (
    <>
      <input ref={input} id={id} name={name} type={shown ? 'text' : 'password'} autoComplete={autoComplete} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} onKeyDown={watch} onKeyUp={watch} onFocus={onFocus} onBlur={() => { setCaps(false); onBlur?.(); }} aria-invalid={invalid || undefined} aria-describedby={[describedBy, caps ? noteId : undefined].filter(Boolean).join(' ') || undefined} className={`${fieldClass} ${caps ? 'pr-32' : 'pr-14'}`} />
      <button type="button" onClick={toggle} aria-label={shown ? t('Masquer le mot de passe') : t('Afficher le mot de passe')} aria-pressed={shown} className={revealButtonClass}>{shown ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}</button>
      <span aria-hidden className={`pointer-events-none absolute right-12 top-1/2 -translate-y-1/2 rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-amber-900 transition-opacity duration-150 dark:bg-amber-500/20 dark:text-amber-200 ${caps ? 'opacity-100' : 'opacity-0'}`}>{t('Verr. Maj.')}</span>
      <p id={noteId} role="status" className="sr-only">{caps ? t('La touche Verr. Maj. est activée.') : ''}</p>
    </>
  );
}

/** The primary action; its label says what is happening while the request runs, and `done` (only once the server has answered yes) says it worked while the page changes. */
export function SubmitButton({ loading, done = false, disabled, idle, busy, success, arrow = true }: { loading: boolean; done?: boolean; disabled?: boolean; idle: string; busy: string; success?: string; arrow?: boolean }) {
  return (
    <button type="submit" disabled={loading || done || disabled} aria-busy={loading} className={`${primaryButtonClass} ${loading ? 'disabled:cursor-progress disabled:opacity-100' : done ? 'bg-emerald-600 hover:bg-emerald-600 disabled:opacity-100' : ''}`}>
      <span key={done ? 'done' : loading ? 'busy' : 'idle'} className="inline-flex items-center gap-2 motion-safe:animate-[login-in_220ms_ease-out_both]">
        {done ? <><Check size={18} aria-hidden />{success ?? idle}</>
          : loading ? <><Loader2 size={18} aria-hidden className="motion-safe:animate-spin" />{busy}</>
          : <>{idle}{arrow && <ArrowRight size={18} aria-hidden className="transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />}</>}
      </span>
    </button>
  );
}

/**
 * The left column of the account pages: a slim bar (the logo, back to the site), the step centred in the remaining height (`contentKey` replays the short
 * entrance when it changes), the way to the sibling page under the form (`footer`), then two small links. The panel on the right is in the layout.
 */
export function AuthShell({ footer, contentKey, children }: { footer?: ReactNode; contentKey?: string; children: ReactNode }) {
  const t = useT();
  return (
    <div className="flex min-h-dvh flex-col px-5 sm:px-10 lg:px-14 xl:px-20">
      <header className="flex h-[72px] shrink-0 items-center justify-between gap-4">
        <Link href="/" aria-label={t('Humely, accueil')} className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-violet-600">
          <HumelyLogo height={30} priority className="dark:hidden" />
          <HumelyLogo height={30} variant="white" className="hidden dark:block" />
        </Link>
        <Link href="/" className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[13.5px] font-medium text-slate-600 outline-none transition-colors hover:bg-ink/5 hover:text-ink focus-visible:ring-2 focus-visible:ring-violet-600 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"><ArrowLeft size={15} aria-hidden />{t('Retour au site')}</Link>
      </header>

      <main className="flex flex-1 items-start justify-center py-6 sm:items-center sm:py-10">
        <div className="w-full max-w-[27rem]">
          <div key={contentKey} className="motion-safe:animate-[login-in_380ms_cubic-bezier(0.16,1,0.3,1)_both]">{children}</div>
          {footer && <div className="mt-8 border-t border-ink/10 pt-6 text-[14.5px] text-slate-600 dark:border-white/10 dark:text-slate-400">{footer}</div>}
        </div>
      </main>

      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-2 py-6 text-[12.5px] text-slate-500 dark:text-slate-400">
        <span>© Humely</span>
        <span className="flex gap-5">
          <Link href="/rgpd" className="-my-2.5 rounded py-2.5 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-violet-600 dark:hover:text-white">{t('Confidentialité')}</Link>
          <Link href="/cgu" className="-my-2.5 rounded py-2.5 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-violet-600 dark:hover:text-white">{t('CGU/CGV')}</Link>
          <Link href="/contact" className="-my-2.5 rounded py-2.5 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-violet-600 dark:hover:text-white">{t('Aide')}</Link>
        </span>
      </footer>
    </div>
  );
}
