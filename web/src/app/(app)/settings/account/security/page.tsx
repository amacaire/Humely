"use client";

import { Check, Copy, Eye, EyeOff, KeyRound, Lock, RefreshCw, ShieldAlert, ShieldCheck, ShieldOff } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, AuthUser } from '../../../../../lib/api';
import { useToast } from '../../../../../lib/toast-context';
import { tx, useT } from '../../../../../lib/i18n';
import { SettingsPageHeader } from '../../../../../components/settings/SettingsPageHeader';
import { HelpLink } from '../../../../../components/help/HelpLink';
import { analyzeStrength } from '../../../../../lib/password-health/strength/password-strength.service';
import type { PasswordStrength, PasswordStrengthLevel } from '../../../../../lib/password-health/strength/password-strength.types';

const STRENGTH_STYLE: Record<PasswordStrengthLevel, { label: string; barClass: string; textClass: string; segments: number }> = {
  VERY_WEAK: { label: tx('Très faible'), barClass: 'bg-rose-500', textClass: 'text-rose-600 dark:text-rose-400', segments: 1 },
  WEAK: { label: tx('Faible'), barClass: 'bg-orange-500', textClass: 'text-orange-600 dark:text-orange-400', segments: 2 },
  FAIR: { label: tx('Moyenne'), barClass: 'bg-amber-500', textClass: 'text-amber-600 dark:text-amber-400', segments: 3 },
  STRONG: { label: tx('Forte'), barClass: 'bg-emerald-500', textClass: 'text-emerald-600 dark:text-emerald-400', segments: 4 },
  VERY_STRONG: { label: tx('Très forte'), barClass: 'bg-emerald-600', textClass: 'text-emerald-700 dark:text-emerald-400', segments: 5 },
};

// Same field styling as the rest of /settings (see organization/general/page.tsx) — kept in sync by convention, not import, since each settings page owns its own form.
const inputClass = 'h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 text-sm outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-400/20';
const fieldLabelClass = 'mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400';
const primaryButtonClass = 'inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-offset-2 transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500';
const chipButtonClass = 'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 outline-offset-2 transition hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500';

const PASSWORD_TIPS = [
  tx('Unique : jamais réutilisé sur un autre service.'),
  tx('Au moins 12 caractères, sans information personnelle facile à deviner.'),
  tx('Idéalement généré et mémorisé par un gestionnaire de mots de passe.'),
  tx('Associé à la double authentification, pour une protection supplémentaire.'),
];

/** Local-only strength estimate (zxcvbn-ts, lazy-loaded) — the password is never sent anywhere to compute it. */
function PasswordStrengthMeter({ password }: { password: string }) {
  const t = useT();
  const [strength, setStrength] = useState<PasswordStrength | null>(null);
  useEffect(() => {
    if (!password) return;
    let cancelled = false;
    const id = setTimeout(() => { void analyzeStrength(password).then((s) => { if (!cancelled) setStrength(s); }).catch(() => { if (!cancelled) setStrength(null); }); }, 150);
    return () => { cancelled = true; clearTimeout(id); };
  }, [password]);
  if (!password || !strength) return null;
  const style = STRENGTH_STYLE[strength.level];
  return (
    <div className="mt-2">
      <div className="flex gap-1">
        {[0, 1, 2, 3, 4].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < style.segments ? style.barClass : 'bg-slate-200 dark:bg-slate-700'}`} />)}
      </div>
      <p className={`mt-1 text-xs font-semibold ${style.textClass}`}>{t(style.label)}</p>
    </div>
  );
}

/** A labeled password input with a show/hide eye button, styled like the rest of /settings. */
function PasswordField({ label, value, onChange, placeholder, autoComplete }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; autoComplete?: string }) {
  const t = useT();
  const [show, setShow] = useState(false);
  return (
    <label className="block">
      <span className={fieldLabelClass}>{label}</span>
      <div className="relative">
        <input type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete={autoComplete} className={`${inputClass} pr-11`} />
        <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? t('Masquer le mot de passe') : t('Afficher le mot de passe')} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300">
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    </label>
  );
}

type EnrollStep = 'idle' | 'scan' | 'backupCodes';

/**
 * Personal account security: your own password and your own MFA. Never the organization's MFA
 * POLICY ("exiger la MFA pour tous les membres") — that is Organisation → Sécurité, a different
 * resource entirely (organizations.requireMfa vs. users.mfaEnabled). See
 * docs/architecture/settings.md §"Distinction MFA".
 */
export default function AccountSecurityPage() {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();

  const { data: me } = useQuery<AuthUser>({ queryKey: ['auth', 'me'], queryFn: () => apiFetch('/auth/me') });

  const [enrollStep, setEnrollStep] = useState<EnrollStep>('idle');
  const [enrollment, setEnrollment] = useState<{ secret: string; qrCodeDataUrl: string } | null>(null);
  const [code, setCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  const [showDisableForm, setShowDisableForm] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');

  const [showRegenForm, setShowRegenForm] = useState(false);
  const [regenPassword, setRegenPassword] = useState('');

  const startEnroll = useMutation({
    mutationFn: () => apiFetch<{ secret: string; qrCodeDataUrl: string }>('/auth/mfa/setup', { method: 'POST' }),
    onSuccess: (result) => { setEnrollment(result); setCode(''); setEnrollStep('scan'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Impossible de démarrer la configuration')),
  });

  const confirmEnroll = useMutation({
    mutationFn: () => apiFetch<{ backupCodes: string[] }>('/auth/mfa/enable', { method: 'POST', body: JSON.stringify({ code }) }),
    onSuccess: (result) => {
      setBackupCodes(result.backupCodes);
      setEnrollStep('backupCodes');
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Code invalide')),
  });

  const disable = useMutation({
    mutationFn: () => apiFetch('/auth/mfa/disable', { method: 'POST', body: JSON.stringify({ password: disablePassword, code: disableCode }) }),
    onSuccess: () => {
      toast.success(t('MFA désactivée.'));
      setShowDisableForm(false);
      setDisablePassword('');
      setDisableCode('');
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Mot de passe ou code invalide')),
  });

  const regenerate = useMutation({
    mutationFn: () => apiFetch<{ backupCodes: string[] }>('/auth/mfa/backup-codes/regenerate', { method: 'POST', body: JSON.stringify({ password: regenPassword }) }),
    onSuccess: (result) => {
      setBackupCodes(result.backupCodes);
      setEnrollStep('backupCodes');
      setShowRegenForm(false);
      setRegenPassword('');
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Mot de passe invalide')),
  });

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const confirmMismatch = confirmPassword.length > 0 && confirmPassword !== newPassword;
  const canChangePassword = Boolean(currentPassword) && newPassword.length >= 8 && confirmPassword === newPassword;

  const changePassword = useMutation({
    mutationFn: () => apiFetch('/auth/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }),
    onSuccess: () => {
      toast.success(t('Mot de passe mis à jour.'));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordError('');
    },
    onError: (cause) => setPasswordError(cause instanceof Error ? cause.message : t('Changement de mot de passe impossible')),
  });

  async function copyBackupCodes() {
    try {
      await navigator.clipboard.writeText(backupCodes.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Codes stay visible on screen regardless — nothing more useful to do if clipboard access fails.
    }
  }

  function submitEnroll(event: FormEvent) {
    event.preventDefault();
    confirmEnroll.mutate();
  }

  function submitDisable(event: FormEvent) {
    event.preventDefault();
    disable.mutate();
  }

  function submitRegen(event: FormEvent) {
    event.preventDefault();
    regenerate.mutate();
  }

  return (
    <div className="space-y-6">
      <SettingsPageHeader title={t('Sécurité')} description={t('Mot de passe et double authentification de votre propre compte.')} actions={<HelpLink slug="securiser-compte" label={t('Guide : sécuriser votre compte')} />} />

      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300"><Lock size={15} aria-hidden /></span>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Mot de passe')}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('Utilisé pour vous connecter à Humely.')}</p>
            </div>
          </div>

          <div className="mt-5 max-w-sm space-y-4">
            <PasswordField label={t('Mot de passe actuel')} value={currentPassword} onChange={setCurrentPassword} autoComplete="current-password" />
            <div>
              <PasswordField label={t('Nouveau mot de passe')} value={newPassword} onChange={setNewPassword} placeholder={t('8 caractères minimum')} autoComplete="new-password" />
              <PasswordStrengthMeter password={newPassword} />
            </div>
            <div>
              <PasswordField label={t('Confirmer le nouveau mot de passe')} value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" />
              {confirmMismatch && <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{t('Les mots de passe ne correspondent pas.')}</p>}
            </div>
          </div>

          {passwordError && <p className="mt-4 text-sm font-medium text-rose-600 dark:text-rose-400">{passwordError}</p>}

          <button onClick={() => changePassword.mutate()} disabled={!canChangePassword || changePassword.isPending} className={`mt-5 ${primaryButtonClass}`}>
            {changePassword.isPending ? t('Changement…') : t('Changer le mot de passe')}
          </button>
        </section>

        <aside className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"><KeyRound size={15} aria-hidden /></span>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Bonnes pratiques')}</h3>
          </div>
          <ul className="mt-4 space-y-3">
            {PASSWORD_TIPS.map((tip) => (
              <li key={tip} className="flex items-start gap-2.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
                <Check size={13} className="mt-0.5 shrink-0 text-emerald-500 dark:text-emerald-400" aria-hidden />
                {t(tip)}
              </li>
            ))}
          </ul>
        </aside>
      </div>

      <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${me?.mfaEnabled ? 'bg-emerald-50 dark:bg-emerald-500/15' : 'bg-slate-100 dark:bg-slate-800'}`}>
              {me?.mfaEnabled ? <ShieldCheck size={17} className="text-emerald-600 dark:text-emerald-300" /> : <ShieldOff size={17} className="text-slate-400 dark:text-slate-500" />}
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Authentification à deux facteurs')}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{me?.mfaEnabled ? t('Activée sur votre compte') : t('Non activée')}</p>
            </div>
          </div>
          {!me?.mfaEnabled && enrollStep === 'idle' && (
            <button onClick={() => startEnroll.mutate()} disabled={startEnroll.isPending} className={`shrink-0 ${primaryButtonClass}`}>
              {startEnroll.isPending ? t('Chargement…') : t('Activer')}
            </button>
          )}
        </div>

        {enrollStep === 'scan' && enrollment && (
          <div className="mt-5 border-t border-slate-100 dark:border-slate-800 pt-5">
            <p className="text-sm text-slate-600 dark:text-slate-400">{t('Scannez ce code avec Google Authenticator, Microsoft Authenticator ou une application équivalente.')}</p>
            <div className="mt-4 flex justify-center rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={enrollment.qrCodeDataUrl} alt={t('QR code MFA')} width={180} height={180} />
            </div>
            <p className="mt-3 text-center text-[11px] text-slate-400 dark:text-slate-500">{t('Impossible de scanner ? Saisissez cette clé manuellement :')}<br /><code className="text-slate-600 dark:text-slate-400">{enrollment.secret}</code></p>
            <form onSubmit={submitEnroll} className="mt-5 flex items-center gap-2">
              <input autoFocus value={code} onChange={(e) => setCode(e.target.value)} placeholder={t('Code à 6 chiffres')} className={`${inputClass} flex-1 text-center tracking-[0.2em]`} />
              <button disabled={confirmEnroll.isPending || !code} className={primaryButtonClass}>{confirmEnroll.isPending ? '…' : t('Confirmer')}</button>
            </form>
          </div>
        )}

        {enrollStep === 'backupCodes' && (
          <div className="mt-5 border-t border-slate-100 dark:border-slate-800 pt-5">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400"><ShieldCheck size={15} aria-hidden />{t('MFA activée avec succès.')}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t("Conservez ces codes de secours en lieu sûr — chacun n'est utilisable qu'une fois, et ils ne seront plus jamais affichés.")}</p>
            <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 p-4 font-mono text-sm text-slate-700 dark:text-slate-300">
              {backupCodes.map((c) => <span key={c}>{c}</span>)}
            </div>
            <button onClick={copyBackupCodes} className={`mt-3 w-full justify-center ${chipButtonClass}`}>
              {copied ? <Check size={13} className="text-emerald-600 dark:text-emerald-400" /> : <Copy size={13} />}{copied ? t('Copié') : t('Copier les codes')}
            </button>
            <button onClick={() => setEnrollStep('idle')} className="mt-2 w-full text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300">{t("J'ai sauvegardé mes codes")}</button>
          </div>
        )}

        {me?.mfaEnabled && enrollStep === 'idle' && (
          <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 dark:border-slate-800 pt-5">
            <button onClick={() => setShowRegenForm((v) => !v)} className={chipButtonClass}><RefreshCw size={13} />{t('Régénérer les codes de secours')}</button>
            <button onClick={() => setShowDisableForm((v) => !v)} className={`${chipButtonClass} border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-500/10`}><ShieldOff size={13} />{t('Désactiver la MFA')}</button>
          </div>
        )}

        {showRegenForm && (
          <form onSubmit={submitRegen} className="mt-4 space-y-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 p-4">
            <label className={fieldLabelClass}>{t('Confirmez votre mot de passe')}</label>
            <input type="password" value={regenPassword} onChange={(e) => setRegenPassword(e.target.value)} className={inputClass} />
            <button disabled={regenerate.isPending || !regenPassword} className={primaryButtonClass}>{regenerate.isPending ? '…' : t('Régénérer')}</button>
          </form>
        )}

        {showDisableForm && (
          <div className="mt-5 overflow-hidden rounded-xl border border-rose-200/70 dark:border-rose-900/60">
            <div className="flex items-center gap-2.5 border-b border-rose-200/60 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-500/10 px-4 py-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300"><ShieldAlert size={14} aria-hidden /></span>
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{t('Désactiver la double authentification')}</p>
            </div>
            <form onSubmit={submitDisable} className="space-y-2.5 bg-white dark:bg-slate-900 p-4">
              <label className={fieldLabelClass}>{t('Mot de passe')}</label>
              <input type="password" value={disablePassword} onChange={(e) => setDisablePassword(e.target.value)} className={inputClass} />
              <label className={fieldLabelClass}>{t('Code MFA actuel (ou un code de secours)')}</label>
              <input value={disableCode} onChange={(e) => setDisableCode(e.target.value)} className={inputClass} />
              <button
                disabled={disable.isPending || !disablePassword || !disableCode}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white outline-offset-2 transition hover:bg-rose-500 focus-visible:outline-2 focus-visible:outline-rose-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {disable.isPending ? '…' : t('Confirmer la désactivation')}
              </button>
            </form>
          </div>
        )}
      </section>
    </div>
  );
}
