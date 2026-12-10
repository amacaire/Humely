"use client";

import { Check, Fingerprint, Ruler, ShieldCheck, UserRoundX, Vault, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { tx, useT } from '../../lib/i18n';
import { askAgain, classifyProblem, confirmState, firstInvalid, lengthHint, lengthState, strengthWarning, validatePasswordForm, type PasswordErrors, type PasswordField, type Problem } from '../../lib/account-security';
import { analyzeStrength } from '../../lib/password-health/strength/password-strength.service';
import type { PasswordStrength, PasswordStrengthLevel } from '../../lib/password-health/strength/password-strength.types';
import { Field } from '../ui/FormField';
import { btnPrimary, linkClass, Notice, rise } from '../quickstart/quickstart-ui';
import { PasswordInput, ProblemNotice, SecuritySection, Spinner } from './security-ui';

const LEVELS: Record<PasswordStrengthLevel, { label: string; segments: number; bar: string; text: string }> = {
  VERY_WEAK: { label: tx('Très faible'), segments: 1, bar: 'bg-rose-500', text: 'text-rose-700 dark:text-rose-300' },
  WEAK: { label: tx('Faible'), segments: 2, bar: 'bg-orange-500', text: 'text-orange-700 dark:text-orange-300' },
  FAIR: { label: tx('Moyenne'), segments: 3, bar: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-300' },
  STRONG: { label: tx('Forte'), segments: 4, bar: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-300' },
  VERY_STRONG: { label: tx('Très forte'), segments: 5, bar: 'bg-emerald-600', text: 'text-emerald-700 dark:text-emerald-300' },
};

/**
 * What the password looks like to an attacker, estimated ON THIS DEVICE (zxcvbn, loaded on first use): the password is sent nowhere to compute it.
 * It is advice, not a rule — the server accepts any password of 8 characters or more — and it says so, so that a green bar is never read as a guarantee.
 */
function StrengthMeter({ password }: { password: string }) {
  const t = useT();
  const [estimate, setEstimate] = useState<{ for: string; strength: PasswordStrength } | null>(null);
  useEffect(() => {
    if (!password) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void analyzeStrength(password).then((strength) => { if (!cancelled) setEstimate({ for: password, strength }); }).catch(() => { if (!cancelled) setEstimate(null); });
    }, 150);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [password]);
  // An estimate of a previous version of the password is not shown for the current one.
  const strength = password && estimate?.for === password ? estimate.strength : null;
  if (!password) return null;
  const level = strength ? LEVELS[strength.level] : null;
  // A warning about a pattern under a green bar would contradict it: it is only worth saying when the estimate itself is not good.
  const warning = strength && strength.score <= 2 ? strengthWarning(strength.characteristics) : null;
  return (
    <div className={`mt-2.5 ${rise}`}>
      <div aria-hidden className="flex gap-1">
        {[0, 1, 2, 3, 4].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-200 motion-reduce:transition-none ${level && i < level.segments ? level.bar : 'bg-slate-200 dark:bg-slate-700'}`} />)}
      </div>
      <p role="status" aria-live="polite" className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
        {t('Robustesse estimée')}{' '}{level ? <strong className={`font-semibold ${level.text}`}>{t(level.label)}</strong> : <span aria-hidden>…</span>}
      </p>
      {warning && <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{t(warning)}</p>}
    </div>
  );
}

const TIPS: Array<{ icon: LucideIcon; title: string; text: string }> = [
  { icon: Fingerprint, title: tx('Unique'), text: tx('Jamais réutilisé sur un autre service.') },
  { icon: Ruler, title: tx('Long'), text: tx('Au moins 12 caractères.') },
  { icon: UserRoundX, title: tx('Impersonnel'), text: tx('Ni nom, ni date, rien de facile à deviner.') },
  { icon: Vault, title: tx('Retenu pour vous'), text: tx('Un gestionnaire de mots de passe le génère et le garde.') },
];

/** Advice, one line each: a bold word, then why. The last one points to the second factor, which has its own section below. */
function Tips({ twoFactorOn }: { twoFactorOn: boolean | undefined }) {
  const t = useT();
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">{t('Pour un mot de passe solide')}</p>
      <ul className="mt-3 space-y-3">
        {TIPS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex items-start gap-3">
            <Icon size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0 text-slate-400 dark:text-slate-500" />
            <p className="text-[13px] leading-5 text-slate-600 dark:text-slate-400"><span className="font-semibold text-slate-900 dark:text-slate-100">{t(title)}.</span> {t(text)}</p>
          </li>
        ))}
        <li className="flex items-start gap-3">
          <ShieldCheck size={16} strokeWidth={1.75} aria-hidden className={`mt-0.5 shrink-0 ${twoFactorOn ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`} />
          <p className="text-[13px] leading-5 text-slate-600 dark:text-slate-400">
            <span className="font-semibold text-slate-900 dark:text-slate-100">{t('Doublé d’un second facteur.')}</span>{' '}
            {twoFactorOn ? t('C’est le cas sur votre compte.') : <>{t('Activez la double authentification,')} <a href="#double-authentification" className={linkClass}>{t('plus bas')}</a>.</>}
          </p>
        </li>
      </ul>
    </div>
  );
}

/**
 * Changing the password. POST /auth/change-password (5 tries a minute) takes the current password and the new one; the confirmation is checked here
 * only, the server never sees it. The only rule on the new password is the server's (8 characters): the 12 are advice. Everything is cleared after a success.
 */
export function PasswordSection({ email, twoFactorOn, onChanged }: { email: string | undefined; twoFactorOn: boolean | undefined; onChanged: () => void }) {
  const t = useT();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [confirmLeft, setConfirmLeft] = useState(false);
  const [errors, setErrors] = useState<PasswordErrors>({});
  const [problem, setProblem] = useState<Problem | null>(null);
  const [done, setDone] = useState(false);
  // The confirmation is a passing remark, not a permanent banner: it goes by itself (the summary above keeps the fact).
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setDone(false), 9000);
    return () => window.clearTimeout(timer);
  }, [done]);
  const currentRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const focusField = (field: PasswordField) => ({ current: currentRef, next: nextRef, confirm: confirmRef })[field].current?.focus();

  const change = useMutation({
    mutationFn: () => askAgain('/auth/change-password', { currentPassword: current, newPassword: next }),
    onSuccess: () => {
      setCurrent(''); setNext(''); setConfirm(''); setConfirmLeft(false); setErrors({}); setProblem(null);
      setDone(true);
      onChanged();
    },
    onError: (cause) => {
      const found = classifyProblem(cause, 'password');
      if (found.kind === 'wrong-password') {
        setErrors({ current: found.text });
        requestAnimationFrame(() => focusField('current'));
      } else setProblem(found);
    },
  });

  const edit = <T,>(setter: (value: T) => void, field: PasswordField) => (value: T) => {
    setter(value);
    setDone(false);
    setProblem(null);
    if (errors[field]) setErrors((previous) => ({ ...previous, [field]: undefined }));
  };

  function submit(event: FormEvent) {
    event.preventDefault();
    if (change.isPending) return;
    const found = validatePasswordForm({ current, next, confirm });
    setErrors(found);
    setConfirmLeft(true);
    const first = firstInvalid(found);
    if (first) { focusField(first); return; }
    setProblem(null);
    change.mutate();
  }

  const length = lengthState(next.length);
  const matching = confirmState(next, confirm, confirmLeft);
  const nextHint = lengthHint(next.length);
  const confirmError = errors.confirm ?? (matching === 'mismatch' ? t('Les deux mots de passe doivent être identiques.') : undefined);

  return (
    <SecuritySection
      id="mot-de-passe"
      title={t('Mot de passe')}
      description={t('Il vous sert à vous connecter à Humely. Choisissez-en un que vous n’utilisez nulle part ailleurs.')}
      aside={<Tips twoFactorOn={twoFactorOn} />}
    >
      <form onSubmit={submit} noValidate className="max-w-md space-y-5">
        {/* Lets a password manager tie the new password to the right account; never shown, never focusable. */}
        <input type="text" name="username" autoComplete="username" defaultValue={email ?? ''} readOnly tabIndex={-1} aria-hidden className="sr-only" />

        <Field id="pw-current" label={t('Mot de passe actuel')} error={errors.current}>
          <PasswordInput ref={currentRef} id="pw-current" value={current} onChange={edit(setCurrent, 'current')} autoComplete="current-password" invalid={Boolean(errors.current)} describedBy={errors.current ? 'pw-current-error' : undefined} />
        </Field>

        <Field id="pw-next" label={t('Nouveau mot de passe')} error={errors.next} hint={errors.next ? undefined : t(nextHint, { n: Math.max(0, 8 - next.length) })}>
          <PasswordInput ref={nextRef} id="pw-next" value={next} onChange={edit(setNext, 'next')} autoComplete="new-password" invalid={Boolean(errors.next)} describedBy={errors.next ? 'pw-next-error' : 'pw-next-hint'} />
          <StrengthMeter password={next} />
          {length === 'recommended' && !errors.next && <span className="sr-only">{t('Longueur recommandée atteinte.')}</span>}
        </Field>

        <Field id="pw-confirm" label={t('Confirmer le nouveau mot de passe')} error={confirmError}>
          <PasswordInput ref={confirmRef} id="pw-confirm" value={confirm} onChange={edit(setConfirm, 'confirm')} onBlur={() => setConfirmLeft(true)} autoComplete="new-password" invalid={Boolean(confirmError)} describedBy={confirmError ? 'pw-confirm-error' : matching === 'match' ? 'pw-confirm-match' : undefined} />
          {matching === 'match' && !confirmError && (
            <p id="pw-confirm-match" className={`mt-1.5 flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 ${rise}`}><Check size={14} aria-hidden />{t('Les deux mots de passe sont identiques.')}</p>
          )}
        </Field>

        {problem && <ProblemNotice problem={problem} />}
        {done && <div><Notice tone="emerald" role="status" title={t('Mot de passe modifié')}>{t('Utilisez-le à votre prochaine connexion. Les champs ont été vidés.')}</Notice></div>}

        <div>
          <button type="submit" aria-busy={change.isPending} disabled={change.isPending} className={`${btnPrimary} w-full sm:w-auto`}>
            {change.isPending ? <><Spinner />{t('Changement…')}</> : t('Changer le mot de passe')}
          </button>
        </div>
      </form>
    </SecuritySection>
  );
}
