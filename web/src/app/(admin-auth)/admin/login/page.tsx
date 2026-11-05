"use client";

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Eye, EyeOff, KeyRound, ShieldHalf } from 'lucide-react';
import { HumelyLogo } from '../../../../components/brand/HumelyLogo';
import { apiFetchWithToken, AuthUser, LoginResult, storeSession, takeLoginNotice } from '../../../../lib/api';

const inputClass = 'h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm outline-none transition focus:border-amber-400 focus:ring-4 focus:ring-amber-500/10 dark:border-slate-700 dark:bg-slate-950';
const buttonClass = 'group flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-amber-600 dark:hover:bg-amber-500';

type Session = { accessToken: string; user: AuthUser };

/**
 * Sign-in of the platform-administration console (admin build only — lib/app-surface.ts). It calls the dedicated
 * POST /auth/admin/login: the session it returns is the only one /api/v1/admin/* accepts (short-lived, `adm` claim). With MFA on
 * the account, the existing second step (/auth/mfa/verify) completes it. Calls go through apiFetchWithToken — no session to
 * clear on a 401 here, and no "session ended" notice left behind by a mistyped password.
 */
export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState<'credentials' | 'mfaCode'>('credentials');
  const [mfaToken, setMfaToken] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setNotice(takeLoginNotice())); return () => cancelAnimationFrame(id); }, []);

  function open(session: Session) {
    storeSession(session);
    router.replace('/admin');
  }

  async function submitCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError('');
    try {
      const result = await apiFetchWithToken<LoginResult>('/auth/admin/login', '', { method: 'POST', body: JSON.stringify({ email, password }) });
      if ('mfaRequired' in result) { setMfaToken(result.mfaToken); setCode(''); setStep('mfaCode'); return; }
      if ('accessToken' in result) open(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Connexion impossible.');
    } finally {
      setLoading(false);
    }
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError('');
    try {
      open(await apiFetchWithToken<Session>('/auth/mfa/verify', '', { method: 'POST', body: JSON.stringify({ mfaToken, code }) }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Code invalide.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] px-5 py-12 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="w-full max-w-[420px]">
        <div className="mb-8 flex justify-center"><HumelyLogo height={42} priority /></div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-7 shadow-[0_2px_24px_rgba(15,23,42,0.05)] sm:p-8 dark:border-slate-800 dark:bg-slate-900">
          <p className="flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400"><ShieldHalf size={15} aria-hidden />Console d’administration</p>
          {step === 'credentials' ? (
            <>
              <h1 className="mt-2 text-center text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Connexion administrateur</h1>
              <p className="mt-1.5 text-center text-sm text-slate-500 dark:text-slate-400">Réservée à l’équipe Humely.</p>
              {notice === 'session-expired' && <p role="status" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">Votre session d’administration a expiré. Connectez-vous à nouveau.</p>}
              <form onSubmit={submitCredentials} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="admin-email" className="text-sm font-medium text-slate-700 dark:text-slate-300">Adresse e-mail</label>
                  <input id="admin-email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={`mt-1.5 ${inputClass}`} />
                </div>
                <div>
                  <label htmlFor="admin-password" className="text-sm font-medium text-slate-700 dark:text-slate-300">Mot de passe</label>
                  <div className="relative mt-1.5">
                    <input id="admin-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={`${inputClass} pr-11`} />
                    <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">{showPassword ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}</button>
                  </div>
                </div>
                {error && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{error}</p>}
                <button type="submit" disabled={loading} className={buttonClass}>{loading ? 'Connexion…' : 'Se connecter'}<ArrowRight size={16} aria-hidden className="transition group-hover:translate-x-0.5" /></button>
              </form>
            </>
          ) : (
            <>
              <h1 className="mt-2 text-center text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Double authentification</h1>
              <p className="mt-1.5 text-center text-sm text-slate-500 dark:text-slate-400">Saisissez le code de votre application d’authentification, ou un code de secours.</p>
              <form onSubmit={submitCode} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="admin-code" className="flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300"><KeyRound size={14} aria-hidden />Code</label>
                  <input id="admin-code" inputMode="text" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} className={`mt-1.5 ${inputClass} tracking-widest`} />
                </div>
                {error && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{error}</p>}
                <button type="submit" disabled={loading} className={buttonClass}>{loading ? 'Vérification…' : 'Valider'}</button>
                <button type="button" onClick={() => { setStep('credentials'); setError(''); }} className="w-full text-center text-sm font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200">Recommencer</button>
              </form>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
