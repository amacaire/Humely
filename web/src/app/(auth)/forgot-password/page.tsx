"use client";

import Link from 'next/link';
import { ArrowLeft, Mail, MailCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AuthField, AuthShell, fieldClass, FormAlert, linkClass, secondaryButtonClass, StepHeader, StepIcon, SubmitButton } from '../../../components/auth/auth-ui';
import { apiFetch, HttpError } from '../../../lib/api';
import { useT } from '../../../lib/i18n';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * "Mot de passe oublié" (POST /auth/forgot-password). The answer is the same whether the address has an account or not — this
 * page says so honestly ("si un compte existe…") instead of confirming or denying it.
 */
export default function ForgotPasswordPage() {
  const t = useT();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError('');
    if (!email.trim()) { setFieldError(t('Indiquez l’adresse e-mail de votre compte.')); document.getElementById('forgot-email')?.focus(); return; }
    if (!EMAIL.test(email.trim())) { setFieldError(t('Cette adresse e-mail n’est pas valide.')); document.getElementById('forgot-email')?.focus(); return; }
    setLoading(true);
    try {
      const result = await apiFetch<{ message: string }>('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email: email.trim() }) });
      setMessage(result.message);
      setSentTo(email.trim());
    } catch (cause) {
      setError(cause instanceof HttpError && cause.status === 429 ? t('Trop de demandes en peu de temps : patientez une minute avant de réessayer.') : cause instanceof HttpError ? (cause.fields?.email ?? cause.message) : t('La demande n’a pas pu être envoyée.'));
    } finally {
      setLoading(false);
    }
  }

  const back = <Link href="/login" className={`inline-flex items-center gap-1.5 ${linkClass}`}><ArrowLeft size={15} aria-hidden />{t('Retour à la connexion')}</Link>;

  return (
    <AuthShell contentKey={sentTo ? 'sent' : 'ask'} footer={back}>
      {sentTo ? (
        <div role="status">
          <StepHeader eyebrow={t('Mot de passe oublié')} icon={<StepIcon tone="emerald"><MailCheck size={20} aria-hidden /></StepIcon>} title={t('Vérifiez votre boîte e-mail')}>{message}</StepHeader>
          <div className="mt-7 rounded-xl bg-white px-4 py-3.5 text-[14px] leading-6 text-slate-600 ring-1 ring-ink/10 dark:bg-slate-900 dark:text-slate-400 dark:ring-white/10">
            <p>{t('Adresse saisie :')} <span className="font-semibold text-ink dark:text-slate-100">{sentTo}</span></p>
            <p className="mt-1.5">{t('Le lien fonctionne une seule fois, pendant 30 minutes. Rien reçu ? Vérifiez les courriers indésirables, ou refaites une demande.')}</p>
          </div>
          <button type="button" onClick={() => { setSentTo(null); setMessage(''); }} className={`${secondaryButtonClass} mt-5`}>{t('Refaire une demande')}</button>
        </div>
      ) : (
        <>
          <StepHeader eyebrow={t('Mot de passe oublié')} title={t('Réinitialisons votre accès.')}>{t('Indiquez l’adresse e-mail associée à votre compte pour recevoir les instructions de réinitialisation.')}</StepHeader>
          <form onSubmit={submit} className="mt-9 space-y-5" noValidate>
            <AuthField id="forgot-email" label={t('Adresse e-mail')} error={fieldError} icon={<Mail size={18} />} valid={EMAIL.test(email.trim())}>
              {(describedBy) => <input id="forgot-email" type="email" name="email" autoComplete="username" inputMode="email" autoCapitalize="off" spellCheck={false} value={email} onChange={(e) => { setEmail(e.target.value); if (fieldError) setFieldError(''); }} placeholder={t('vous@entreprise.com')} aria-invalid={Boolean(fieldError) || undefined} aria-describedby={describedBy} className={`${fieldClass} pr-11`} />}
            </AuthField>
            <FormAlert message={error} />
            <div className="pt-2"><SubmitButton loading={loading} idle={t('Recevoir le lien')} busy={t('Envoi…')} /></div>
          </form>
        </>
      )}
    </AuthShell>
  );
}
