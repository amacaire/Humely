"use client";

import Link from 'next/link';
import { ArrowLeft, ArrowRight, MailCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { HumelyLogo } from '../../../components/brand/HumelyLogo';
import { apiFetch, HttpError } from '../../../lib/api';
import { useT } from '../../../lib/i18n';

const inputClass = 'h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10';
const primaryButtonClass = 'group flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-violet-600 dark:hover:bg-violet-500';

/**
 * "Mot de passe oublié" (POST /auth/forgot-password). The answer is the same whether the address has an account or not — this
 * page says so honestly ("si un compte existe…") instead of confirming or denying it.
 */
export default function ForgotPasswordPage() {
  const t = useT();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || loading) return;
    setLoading(true); setError('');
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

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] dark:bg-slate-950 px-5 py-12 text-slate-900 dark:text-slate-100">
      <div className="w-full max-w-[420px]">
        <Link href="/" aria-label={t('Humely, accueil')} className="mb-8 flex justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-violet-400">
          <HumelyLogo height={42} priority />
        </Link>
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 shadow-[0_2px_24px_rgba(15,23,42,0.05)] sm:p-8">
          {sentTo ? (
            <div role="status">
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300"><MailCheck size={20} aria-hidden /></span>
              <h1 className="mt-4 text-center text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Vérifiez votre boîte e-mail')}</h1>
              <p className="mt-2 text-center text-sm leading-6 text-slate-500 dark:text-slate-400">{message}</p>
              <p className="mt-3 text-center text-xs leading-5 text-slate-400 dark:text-slate-500">{t('Adresse saisie :')} <span className="font-semibold text-slate-600 dark:text-slate-300">{sentTo}</span>. {t('Le lien fonctionne une seule fois, pendant 30 minutes. Rien reçu ? Vérifiez les courriers indésirables, ou refaites une demande.')}</p>
              <button type="button" onClick={() => setSentTo(null)} className="mx-auto mt-5 block text-xs font-semibold text-violet-600 hover:text-violet-700 dark:text-violet-400">{t('Refaire une demande')}</button>
            </div>
          ) : (
            <>
              <h1 className="text-center text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Mot de passe oublié')}</h1>
              <p className="mt-1.5 text-center text-sm text-slate-500 dark:text-slate-400">{t('Saisissez l’adresse de votre compte : nous vous envoyons un lien pour choisir un nouveau mot de passe.')}</p>
              <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
                <div>
                  <label htmlFor="forgot-email" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Adresse e-mail')}</label>
                  <input id="forgot-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('vous@entreprise.com')} aria-invalid={Boolean(error)} aria-describedby={error ? 'forgot-error' : undefined} className={inputClass} />
                </div>
                {error && <p id="forgot-error" role="alert" className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}
                <button disabled={loading || !email.trim()} className={primaryButtonClass}>{loading ? t('Envoi…') : t('Recevoir le lien')}<ArrowRight className="h-4 w-4" aria-hidden /></button>
              </form>
            </>
          )}
          <Link href="/login" className="mt-6 flex items-center justify-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft size={14} aria-hidden />{t('Retour à la connexion')}</Link>
        </div>
      </div>
    </main>
  );
}
