"use client";

import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, Copy, KeyRound, Loader2, LockKeyhole, Mail } from 'lucide-react';
import { AuthField, AuthShell, codeClass, fieldClass, FormAlert, labelClass, linkClass, Notice, PasswordInput, primaryButtonClass, secondaryButtonClass, StepHeader, StepIcon, SubmitButton } from '../../../components/auth/auth-ui';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, apiFetchWithToken, AuthUser, LoginResult, storeSession, takeLoginNotice } from '../../../lib/api';
import { homePath } from '../../../lib/home-path';
import { useT } from '../../../lib/i18n';
import { validateLogin, validateLoginOnLeave, type LoginErrors } from '../../../lib/login-validation';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Step = 'credentials' | 'mfaCode' | 'mfaEnroll' | 'mfaBackupCodes';

export default function LoginPage() {
  const t = useT();
  const router = useRouter();
  // The local demo account is prefilled in development only — never in a production build, where it would advertise
  // the platform-admin address on a public page.
  const demo = process.env.NODE_ENV !== 'production';
  const [email, setEmail] = useState(demo ? 'clara@humely.io' : '');
  const [password, setPassword] = useState(demo ? 'password' : '');
  // Problems found before asking the server appear next to their field (on submit, or on leaving a field with something that cannot work) and clear when it is edited.
  const [fieldErrors, setFieldErrors] = useState<LoginErrors>({});
  const [error, setError] = useState('');
  // Set only once the server has said yes: the button then says so while the page changes (never before).
  const [done, setDone] = useState(false);
  const submitting = useRef(false);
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

  const editField = (field: keyof LoginErrors, value: string) => {
    if (field === 'email') setEmail(value); else setPassword(value);
    if (fieldErrors[field]) setFieldErrors((e) => ({ ...e, [field]: undefined }));
  };
  const leaveField = (field: 'email' | 'password') => { const message = validateLoginOnLeave(field, { email, password }); if (message) setFieldErrors((e) => ({ ...e, [field]: message })); };

  async function submitCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || done || submitting.current) return;
    setError('');
    const found = validateLogin({ email, password });
    setFieldErrors(found);
    if (found.email || found.password) { document.getElementById(found.email ? 'email' : 'password')?.focus(); return; }
    submitting.current = true; setLoading(true);
    try {
      const result = await apiFetch<LoginResult>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      await handleLoginResult(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('Connexion impossible'));
    } finally {
      submitting.current = false; setLoading(false);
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
    setDone(true);
    router.push(homePath(result.user.permissions));
  }

  async function submitMfaCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError('');
    try {
      const result = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/mfa/verify', { method: 'POST', body: JSON.stringify({ mfaToken, code }) });
      storeSession(result);
      setDone(true);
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
      footer={step === 'credentials' ? <>{t('Vous découvrez Humely ?')} <Link href="/signup" className={linkClass}>{t('Créez votre espace')}</Link></> : undefined}
    >
      {step === 'credentials' && (
        <>
          <StepHeader eyebrow={t('Connexion')} title={t('Ravi de vous retrouver.')}>{t('Connectez-vous à votre espace Humely pour retrouver vos campagnes, vos formations et le suivi de votre organisation.')}</StepHeader>
          {notice === 'session-revoked' && <Notice tone="amber">{t('Votre session a pris fin : l’adresse de connexion ou le mot de passe de votre compte vient d’être modifié. Connectez-vous à nouveau.')}</Notice>}
          {notice === 'email-changed' && <Notice tone="emerald">{t('Votre adresse de connexion a été corrigée. Connectez-vous avec la nouvelle adresse ; votre mot de passe ne change pas.')}</Notice>}
          {notice === 'password-reset' && <Notice tone="emerald">{t('Votre mot de passe a été modifié. Connectez-vous avec le nouveau.')}</Notice>}
          {notice === 'mfa-required' && <Notice tone="amber">{t('Votre organisation exige désormais la double authentification (MFA). Connectez-vous : vous serez guidé pour la configurer avec une application d’authentification.')}</Notice>}

          <form onSubmit={submitCredentials} noValidate className="mt-9 space-y-5">
            <AuthField id="email" label={t('Adresse e-mail')} error={fieldErrors.email} icon={<Mail size={18} />} valid={EMAIL.test(email.trim())}>
              {(describedBy) => <input id="email" type="email" name="email" autoComplete="username" inputMode="email" autoCapitalize="off" spellCheck={false} placeholder={t('vous@entreprise.com')} value={email} onChange={(event) => editField('email', event.target.value)} onBlur={() => leaveField('email')} aria-invalid={Boolean(fieldErrors.email) || undefined} aria-describedby={describedBy} className={`${fieldClass} pr-11`} />}
            </AuthField>
            <AuthField id="password" label={t('Mot de passe')} error={fieldErrors.password} icon={<LockKeyhole size={18} />} labelAside={<Link href="/forgot-password" className={`-my-2 py-2 text-[13px] ${linkClass}`}>{t('Mot de passe oublié ?')}</Link>}>
              {(describedBy) => <PasswordInput id="password" autoComplete="current-password" value={password} onChange={(value) => editField('password', value)} invalid={Boolean(fieldErrors.password)} describedBy={describedBy} />}
            </AuthField>
            <FormAlert message={error} />
            <div className="pt-2"><SubmitButton loading={loading} done={done} idle={t('Se connecter')} busy={t('Connexion…')} success={t('Connecté')} /></div>
          </form>

        </>
      )}

      {step === 'mfaCode' && (
        <>
          <StepHeader eyebrow={t('Connexion')} icon={<StepIcon tone="violet"><KeyRound size={20} aria-hidden /></StepIcon>} title={t('Vérification en deux étapes')}>{t('Entrez le code à 6 chiffres de votre application d’authentification, ou l’un de vos codes de secours.')}</StepHeader>
          <form onSubmit={submitMfaCode} className="mt-8 space-y-5">
            <div>
              <label htmlFor="mfa-code" className={labelClass}>{t('Code de vérification')}</label>
              <input id="mfa-code" autoFocus autoComplete="one-time-code" inputMode="text" value={code} onChange={(event) => setCode(event.target.value)} placeholder="123456" className={codeClass} />
            </div>
            <FormAlert message={error} />
            <SubmitButton loading={loading} done={done} disabled={!code} idle={t('Vérifier')} busy={t('Vérification…')} success={t('Connecté')} />
          </form>
          <button type="button" onClick={() => { setStep('credentials'); setError(''); }} className="mt-6 inline-flex items-center gap-1.5 rounded text-sm font-medium text-slate-500 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-400 dark:hover:text-slate-100"><ArrowLeft size={15} aria-hidden />{t('Utiliser un autre compte')}</button>
        </>
      )}

      {step === 'mfaEnroll' && enrollment && (
        <>
          <StepHeader icon={<StepIcon tone="amber"><KeyRound size={20} aria-hidden /></StepIcon>} title={t('Configuration requise')}>{t('Votre organisation exige la double authentification. Scannez ce code avec Google Authenticator, Microsoft Authenticator ou une application équivalente.')}</StepHeader>
          <div className="mt-7 flex items-center gap-5 rounded-2xl bg-white p-4 ring-1 ring-ink/10 dark:bg-slate-900 dark:ring-white/10">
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
            <FormAlert message={error} />
            <SubmitButton loading={loading} disabled={!code} idle={t('Activer et continuer')} busy={t('Activation…')} />
          </form>
        </>
      )}

      {step === 'mfaBackupCodes' && (
        <>
          <StepHeader icon={<StepIcon tone="emerald"><Check size={20} aria-hidden /></StepIcon>} title={t('Codes de secours')}>{t('Conservez ces codes en lieu sûr : chacun ne peut être utilisé qu’une seule fois, si vous perdez l’accès à votre application d’authentification. Ils ne seront plus jamais affichés.')}</StepHeader>
          <div className="mt-7 grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-2xl bg-white p-5 font-mono text-sm text-ink ring-1 ring-ink/10 dark:bg-slate-900 dark:text-slate-200 dark:ring-white/10">
            {backupCodes.map((c) => <span key={c}>{c}</span>)}
          </div>
          <button type="button" onClick={copyBackupCodes} className={`${secondaryButtonClass} mt-3`}>
            {copied ? <Check size={15} aria-hidden className="text-emerald-600 dark:text-emerald-400" /> : <Copy size={15} aria-hidden />}{copied ? t('Copié') : t('Copier les codes')}
          </button>
          <span role="status" className="sr-only">{copied ? t('Codes copiés dans le presse-papiers') : ''}</span>
          <div className="mt-4"><FormAlert message={error} /></div>
          <button type="button" onClick={continueAfterEnrollment} disabled={loading} aria-busy={loading} className={`${primaryButtonClass} mt-6`}>
            {loading ? <><Loader2 size={17} aria-hidden className="motion-safe:animate-spin" />{t('Connexion…')}</> : <>{t('J’ai sauvegardé mes codes, continuer')}<ArrowRight size={17} aria-hidden /></>}
          </button>
        </>
      )}
    </AuthShell>
  );
}
