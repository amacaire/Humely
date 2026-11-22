"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Eye, EyeOff, KeyRound } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { HumelyLogo } from '../../../components/brand/HumelyLogo';
import { apiFetch, clearSession, HttpError, setLoginNotice } from '../../../lib/api';
import { useT } from '../../../lib/i18n';

const inputClass = 'h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 pr-11 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10';
const primaryButtonClass = 'flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-violet-600 dark:hover:bg-violet-500';
const MIN_LENGTH = 8;

/**
 * Choosing a new password from the e-mail link (POST /auth/reset-password). The token is read once from the URL and removed from
 * it at once — it stays out of the history and of any later Referer. On success every session of the account is closed by the
 * API; this browser's own, if any, is dropped too, and the sign-in page says the password changed.
 */
export default function ResetPasswordPage() {
  const t = useT();
  const router = useRouter();
  // undefined: not read yet (first render); null: the link carries no token.
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [linkInvalid, setLinkInvalid] = useState(false);

  // Read from the URL ONCE, then the URL is cleaned: kept in a ref, which survives React running this effect twice in development
  // (the second run would otherwise find the token already removed and call a valid link "incomplete").
  const fromUrl = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (fromUrl.current === undefined) {
      fromUrl.current = new URLSearchParams(window.location.search).get('token');
      window.history.replaceState(null, '', '/reset-password');
    }
    const value = fromUrl.current;
    const id = requestAnimationFrame(() => setToken(value && value.length >= 20 ? value : null));
    return () => cancelAnimationFrame(id);
  }, []);

  const tooShort = password.length > 0 && password.length < MIN_LENGTH;
  const mismatch = confirm.length > 0 && confirm !== password;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || loading || password.length < MIN_LENGTH || password !== confirm) return;
    setLoading(true); setError('');
    try {
      await apiFetch('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password }) });
      clearSession();
      setLoginNotice('password-reset');
      router.push('/login');
    } catch (cause) {
      if (cause instanceof HttpError && cause.code === 'RESET_LINK_INVALID') setLinkInvalid(true);
      setError(cause instanceof HttpError ? (cause.fields?.password ?? cause.message) : t('Le mot de passe n’a pas pu être modifié.'));
    } finally {
      setLoading(false);
    }
  }

  const invalid = token === null || linkInvalid;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] dark:bg-slate-950 px-5 py-12 text-slate-900 dark:text-slate-100">
      <div className="w-full max-w-[420px]">
        <Link href="/" aria-label={t('Humely, accueil')} className="mb-8 flex justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-violet-400">
          <HumelyLogo height={42} priority />
        </Link>
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 shadow-[0_2px_24px_rgba(15,23,42,0.05)] sm:p-8">
          {invalid ? (
            <div role="alert">
              <h1 className="text-center text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Lien non valable')}</h1>
              <p className="mt-2 text-center text-sm leading-6 text-slate-500 dark:text-slate-400">{linkInvalid ? error : t('Ce lien est incomplet. Ouvrez celui de l’e-mail reçu, en entier, ou demandez-en un nouveau.')}</p>
              <Link href="/forgot-password" className={`${primaryButtonClass} mt-6`}>{t('Demander un nouveau lien')}</Link>
            </div>
          ) : (
            <>
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"><KeyRound size={20} aria-hidden /></span>
              <h1 className="mt-4 text-center text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Choisir un nouveau mot de passe')}</h1>
              <p className="mt-1.5 text-center text-sm text-slate-500 dark:text-slate-400">{t('Au moins {min} caractères. Toutes vos sessions ouvertes seront fermées.', { min: MIN_LENGTH })}</p>
              <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
                <div>
                  <label htmlFor="new-password" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Nouveau mot de passe')}</label>
                  <div className="relative">
                    <input id="new-password" type={show ? 'text' : 'password'} autoComplete="new-password" required minLength={MIN_LENGTH} maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={tooShort} aria-describedby={tooShort ? 'new-password-error' : undefined} className={inputClass} />
                    <button type="button" onClick={() => setShow(!show)} aria-label={show ? t('Masquer le mot de passe') : t('Afficher le mot de passe')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:text-slate-500">{show ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}</button>
                  </div>
                  {tooShort && <p id="new-password-error" className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{t('Au moins {min} caractères.', { min: MIN_LENGTH })}</p>}
                </div>
                <div>
                  <label htmlFor="confirm-password" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Confirmer le mot de passe')}</label>
                  <input id="confirm-password" type={show ? 'text' : 'password'} autoComplete="new-password" required maxLength={200} value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={mismatch} aria-describedby={mismatch ? 'confirm-password-error' : undefined} className={inputClass} />
                  {mismatch && <p id="confirm-password-error" className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{t('Les deux mots de passe ne sont pas identiques.')}</p>}
                </div>
                {error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}
                <button disabled={loading || token === undefined || password.length < MIN_LENGTH || password !== confirm} className={primaryButtonClass}>{loading ? t('Enregistrement…') : t('Enregistrer le nouveau mot de passe')}</button>
              </form>
            </>
          )}
          <Link href="/login" className="mt-6 flex items-center justify-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft size={14} aria-hidden />{t('Retour à la connexion')}</Link>
        </div>
      </div>
    </main>
  );
}
