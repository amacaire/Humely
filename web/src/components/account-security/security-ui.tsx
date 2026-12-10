"use client";

import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { forwardRef, useState, type ReactNode } from 'react';
import { useT } from '../../lib/i18n';
import type { Problem } from '../../lib/account-security';
import { btnSecondary, Notice } from '../quickstart/quickstart-ui';
import { inputClass } from '../ui/FormField';

// The pieces of the personal « Sécurité » page. No cards: a section is a title and its explanation on the left, the thing to do on the right,
// separated from the next by a hairline. The kit of the page's buttons and fields comes from the quick start (quickstart-ui, ui/FormField) so that
// the two places where the second factor is set up look and behave alike.

/**
 * One protection of the account, on a white panel like the other pages of the personal area (Profil). On a wide column the explanation (and the advice, `aside`) sit on the left and the action on the right; on a narrow one
 * everything stacks in reading order: explanation, action, advice. The width that counts is the content's own (a container query), not the window's:
 * the settings menu takes room beside it.
 */
export function SecuritySection({ id, title, description, aside, children }: { id: string; title: string; description: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="@container scroll-mt-24 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] sm:p-8 dark:border-slate-800 dark:bg-slate-900">
      <div className="grid gap-x-12 gap-y-7 @2xl:grid-cols-[15.5rem_minmax(0,1fr)]">
        <div className="@2xl:col-start-1 @2xl:row-start-1">
          <h4 id={`${id}-title`} className="text-[15px] font-semibold text-slate-950 dark:text-slate-100">{title}</h4>
          <div className="mt-1.5 text-[13.5px] leading-[22px] text-slate-600 dark:text-slate-400">{description}</div>
        </div>
        <div className="min-w-0 @2xl:col-start-2 @2xl:row-span-2 @2xl:row-start-1">{children}</div>
        {aside && <div className="@2xl:col-start-1 @2xl:row-start-2">{aside}</div>}
      </div>
    </section>
  );
}

export const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900';
const buttonBase = `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;
/** The destructive action of the page: turning a protection off. */
export const btnDanger = `${buttonBase} bg-rose-600 text-white hover:bg-rose-500 dark:bg-rose-600 dark:hover:bg-rose-500`;
/** A button that opens a form under it. */
export const btnQuiet = `${buttonBase} border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800`;

export function Spinner() {
  return <Loader2 size={15} aria-hidden className="motion-safe:animate-spin" />;
}

/**
 * A password field with its show/hide button. The button is a real toggle (`aria-pressed`) with a 40 px target, and shows an icon AND changes its
 * name, so the state is never carried by the icon alone. The value is never kept anywhere but in the parent's state: no storage, no log.
 */
export const PasswordInput = forwardRef<HTMLInputElement, {
  id: string; value: string; onChange: (value: string) => void; autoComplete: 'current-password' | 'new-password';
  invalid?: boolean; describedBy?: string; onBlur?: () => void;
}>(function PasswordInput({ id, value, onChange, autoComplete, invalid = false, describedBy, onBlur }, ref) {
  const t = useT();
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <div className="relative">
      <input
        ref={ref} id={id} name={id} type={shown ? 'text' : 'password'} value={value} onChange={(event) => onChange(event.target.value)} onBlur={onBlur}
        autoComplete={autoComplete} autoCapitalize="none" autoCorrect="off" spellCheck={false}
        aria-invalid={invalid || undefined} aria-describedby={describedBy}
        className={`${inputClass({ invalid })} !h-11 pr-12`}
      />
      <button
        type="button" onClick={() => setShown((current) => !current)} aria-pressed={shown} aria-controls={id}
        aria-label={shown ? t('Masquer le mot de passe') : t('Afficher le mot de passe')} title={shown ? t('Masquer le mot de passe') : t('Afficher le mot de passe')}
        className={`absolute right-1 top-1 flex h-9 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 motion-reduce:transition-none dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 ${focusRing}`}
      >
        <Icon size={17} strokeWidth={1.75} aria-hidden />
      </button>
    </div>
  );
});

/**
 * What went wrong with a call, said once. A refusal that names who requires the second factor is amber (it is a rule, not a failure); an ended session
 * comes with the way out, because the form above it can no longer do anything.
 */
export function ProblemNotice({ problem, title }: { problem: Problem; title?: string }) {
  const t = useT();
  const router = useRouter();
  const expired = problem.kind === 'expired';
  return (
    <Notice
      tone={problem.kind === 'blocked' ? 'amber' : 'rose'} role="alert" title={title ?? problem.text}
      action={expired ? <button type="button" onClick={() => router.push('/login')} className={btnSecondary}>{t('Se reconnecter')}</button> : undefined}
    >
      {title ? problem.text : undefined}
    </Notice>
  );
}
