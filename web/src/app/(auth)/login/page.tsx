"use client";

import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, Copy, Eye, EyeOff, KeyRound, Loader2, LockKeyhole, Mail } from 'lucide-react';
import { AuthShell, codeClass, fieldClass, fieldIconClass, FormError, labelClass, linkClass, Notice, primaryButtonClass, revealButtonClass, StepHeader, StepIcon, SubmitButton } from '../../../components/auth/auth-ui';
import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, apiFetchWithToken, AuthUser, LoginResult, storeSession, takeLoginNotice } from '../../../lib/api';
import { homePath } from '../../../lib/home-path';
import { useT } from '../../../lib/i18n';

type Step = 'credentials' | 'mfaCode' | 'mfaEnroll' | 'mfaBackupCodes';

export default function LoginPage() {
  const t = useT();
  const router = useRouter();
  // The local demo account is prefilled in development only — never in a production build, where it would advertise
  // the platform-admin address on a public page.
  const demo = process.env.NODE_ENV !== 'production';
  const [email, setEmail] = useState(demo ? 'clara@humely.io' : '');
  const [password, setPassword] = useState(demo ? 'password' : '');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  // Why the person is here, when a session was ended on purpose (organisation now requires MFA) — read after mount only.
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => { const id = requestAnimationFrame(() => setNotice(takeLoginNotice())); return () => cancelAnimationFrame(id); }, []);
  const [loading, setLoading] = useState(false);

  const [step, setStep] = useState<Step>('credentials');
  const [mfaToken, setMfaToken] = useState('');
  const [code, setCode] = useState('');
  const [enrollment, setEnrollment] = useState<{ secret: string; qrCodeDataUrl: string } | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  async function submitCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError('');
    try {
      const result = await apiFetch<LoginResult>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      await handleLoginResult(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('Connexion impossible'));
    } finally {
      setLoading(false);
    }
  }

  async function handleLoginResult(result: LoginResult) {
    if ('mfaRequired' in result) {
      setMfaToken(result.mfaToken);
      setCode('');
      setStep('mfaCode');
      return;
    }
    if ('mfaSetupRequired' in result) {
      setMfaToken(result.mfaToken);
      const setup = await apiFetchWithToken<{ secret: string; qrCodeDataUrl: string }>('/auth/mfa/setup', result.mfaToken, { method: 'POST' });
      setEnrollment(setup);
      setCode('');
      setStep('mfaEnroll');
      return;
    }
    storeSession(result);
    router.push(homePath(result.user.permissions));
  }

  async function submitMfaCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError('');
    try {
      const result = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/mfa/verify', { method: 'POST', body: JSON.stringify({ mfaToken, code }) });
      storeSession(result);
      router.push(homePath(result.user.permissions));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('Code invalide'));
    } finally {
      setLoading(false);
    }
  }

  async function submitEnrollment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError('');
    try {
      const result = await apiFetchWithToken<{ backupCodes: string[] }>('/auth/mfa/enable', mfaToken, { method: 'POST', body: JSON.stringify({ code }) });
      setBackupCodes(result.backupCodes);
      setStep('mfaBackupCodes');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('Code invalide'));
    } finally {
      setLoading(false);
    }
  }

  // MFA is now enabled — this re-submits the same credentials, which now returns mfaRequired
  // instead of mfaSetupRequired, and re-enters the same code-entry step to actually complete login.
  async function continueAfterEnrollment() {
    setLoading(true); setError('');
    try {
      const result = await apiFetch<LoginResult>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      await handleLoginResult(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('Connexion impossible'));
    } finally {
      setLoading(false);
    }
  }

  async function copyBackupCodes() {
    try {
      await navigator.clipboard.writeText(backupCodes.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can fail silently (permissions, insecure context) — the codes stay
      // visible on screen either way, so there's nothing more useful to do here.
    }
  }

  return (
    <AuthShell
      contentKey={step}
      headerAside={step === 'credentials' && <p className="hidden text-sm text-slate-500 sm:block dark:text-slate-400">{t('Pas encore de compte ?')} <Link href="/signup" className={linkClass}>{t('Créer un espace')}</Link></p>}
    >
      {step === 'credentials' && (
        <>
          <StepHeader title={t('Content de vous revoir')}>{t('Connectez-vous à votre espace Humely.')}</StepHeader>
          {notice === 'session-revoked' && <Notice tone="amber">{t('Votre session a pris fin : l’adresse de connexion ou le mot de passe de votre compte vient d’être modifié. Connectez-vous à nouveau.')}</Notice>}
          {notice === 'email-changed' && <Notice tone="emerald">{t('Votre adresse de connexion a été corrigée. Connectez-vous avec la nouvelle adresse ; votre mot de passe ne change pas.')}</Notice>}
          {notice === 'password-reset' && <Notice tone="emerald">{t('Votre mot de passe a été modifié. Connectez-vous avec le nouveau.')}</Notice>}
          {notice === 'mfa-required' && <Notice tone="amber">{t('Votre organisation exige désormais la double authentification (MFA). Connectez-vous : vous serez guidé pour la configurer avec une application d’authentification.')}</Notice>}

          <form onSubmit={submitCredentials} className="mt-9 space-y-5">
            <div>
              <label htmlFor="email" className={labelClass}>{t('Adresse e-mail')}</label>
              <div className="relative">
                <input id="email" type="email" autoComplete="email" required placeholder={t('vous@entreprise.com')} value={email} onChange={(event) => setEmail(event.target.value)} className={fieldClass} />
                <Mail size={17} aria-hidden className={fieldIconClass} />
              </div>
            </div>
            <div>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <label htmlFor="password" className="block text-[13px] font-medium text-slate-700 dark:text-slate-300">{t('Mot de passe')}</label>
                <Link href="/forgot-password" className={`text-[13px] ${linkClass}`}>{t('Mot de passe oublié ?')}</Link>
              </div>
              <div className="relative">
                <input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className={`${fieldClass} pr-12`} />
                <LockKeyhole size={17} aria-hidden className={fieldIconClass} />
                <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? t('Masquer le mot de passe') : t('Afficher le mot de passe')} aria-pressed={showPassword} className={revealButtonClass}>{showPassword ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}</button>
              </div>
            </div>
            {error && <FormError>{error}</FormError>}
            <div className="pt-1"><SubmitButton loading={loading} idle={t('Se connecter')} busy={t('Connexion…')} /></div>
          </form>

          <p className="mt-8 text-center text-sm text-slate-500 sm:hidden dark:text-slate-400">{t('Pas encore de compte ?')} <Link href="/signup" className={linkClass}>{t('Créer un espace')}</Link></p>
        </>
      )}

      {step === 'mfaCode' && (
        <>
          <StepHeader icon={<StepIcon tone="violet"><KeyRound size={20} aria-hidden /></StepIcon>} title={t('Vérification en deux étapes')}>{t('Entrez le code à 6 chiffres de votre application d’authentification, ou l’un de vos codes de secours.')}</StepHeader>
          <form onSubmit={submitMfaCode} className="mt-8 space-y-5">
            <div>
              <label htmlFor="mfa-code" className={labelClass}>{t('Code de vérification')}</label>
              <input id="mfa-code" autoFocus autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} placeholder="123456" className={codeClass} />
            </div>
            {error && <FormError>{error}</FormError>}
            <SubmitButton loading={loading} disabled={!code} idle={t('Vérifier')} busy={t('Vérification…')} />
          </form>
          <button type="button" onClick={() => { setStep('credentials'); setError(''); }} className="mt-6 inline-flex items-center gap-1.5 rounded text-sm font-medium text-slate-500 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-400 dark:hover:text-slate-100"><ArrowLeft size={15} aria-hidden />{t('Utiliser un autre compte')}</button>
        </>
      )}

      {step === 'mfaEnroll' && enrollment && (
        <>
          <StepHeader icon={<StepIcon tone="amber"><KeyRound size={20} aria-hidden /></StepIcon>} title={t('Configuration requise')}>{t('Votre organisation exige la double authentification. Scannez ce code avec Google Authenticator, Microsoft Authenticator ou une application équivalente.')}</StepHeader>
          <div className="mt-7 flex items-center gap-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={enrollment.qrCodeDataUrl} alt={t('QR code MFA')} width={132} height={132} className="shrink-0 rounded-lg bg-white p-1.5" />
            <div className="min-w-0 text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
              {t('Impossible de scanner ? Saisissez cette clé manuellement :')}
              <code className="mt-2 block break-all rounded-lg bg-white px-2.5 py-2 font-mono text-xs text-slate-800 ring-1 ring-slate-200 dark:bg-slate-950 dark:text-slate-200 dark:ring-slate-700">{enrollment.secret}</code>
            </div>
          </div>
          <form onSubmit={submitEnrollment} className="mt-6 space-y-5">
            <div>
              <label htmlFor="mfa-enroll-code" className={labelClass}>{t('Code affiché par l’application')}</label>
              <input id="mfa-enroll-code" autoFocus autoComplete="one-time-code" inputMode="numeric" value={code} onChange={(event) => setCode(event.target.value)} placeholder={t('Code à 6 chiffres')} className={codeClass} />
            </div>
            {error && <FormError>{error}</FormError>}
            <SubmitButton loading={loading} disabled={!code} idle={t('Activer et continuer')} busy={t('Activation…')} />
          </form>
        </>
      )}

      {step === 'mfaBackupCodes' && (
        <>
          <StepHeader icon={<StepIcon tone="emerald"><Check size={20} aria-hidden /></StepIcon>} title={t('Codes de secours')}>{t('Conservez ces codes en lieu sûr : chacun ne peut être utilisé qu’une seule fois, si vous perdez l’accès à votre application d’authentification. Ils ne seront plus jamais affichés.')}</StepHeader>
          <div className="mt-7 grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-5 font-mono text-sm text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
            {backupCodes.map((c) => <span key={c}>{c}</span>)}
          </div>
          <button type="button" onClick={copyBackupCodes} className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 outline-none transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
            {copied ? <Check size={15} aria-hidden className="text-emerald-600 dark:text-emerald-400" /> : <Copy size={15} aria-hidden />}{copied ? t('Copié') : t('Copier les codes')}
          </button>
          <span role="status" className="sr-only">{copied ? t('Codes copiés dans le presse-papiers') : ''}</span>
          {error && <div className="mt-4"><FormError>{error}</FormError></div>}
          <button type="button" onClick={continueAfterEnrollment} disabled={loading} aria-busy={loading} className={`${primaryButtonClass} mt-6`}>
            {loading ? <><Loader2 size={17} aria-hidden className="motion-safe:animate-spin" />{t('Connexion…')}</> : <>{t('J’ai sauvegardé mes codes, continuer')}<ArrowRight size={17} aria-hidden /></>}
          </button>
        </>
      )}
    </AuthShell>
  );
}
