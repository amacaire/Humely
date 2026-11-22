"use client";

import Link from 'next/link';
import { ArrowRight, Eye, EyeOff, MailCheck } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { HumelyLogo } from '../../../components/brand/HumelyLogo';
import { apiFetch, HttpError } from '../../../lib/api';
import { tr, useLocale, useT } from '../../../lib/i18n';

const inputClass = 'h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 read-only:bg-slate-50 dark:read-only:bg-slate-800';
const primaryButtonClass = 'flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-violet-600 dark:hover:bg-violet-500';
const MIN_LENGTH = 8;

type Preview = { organizationName: string; email: string; inviterName: string; roleLabel: string; expiresAt: string; accountExists: boolean };

/**
 * The page behind the e-mail link (GET /public/invitations/:token, POST …/accept). The token is read once from the URL and removed from it
 * at once — out of the history and of any later Referer. A new person gives a name and chooses a password; someone who already has a Humely
 * account types their usual password to confirm it is theirs. Nothing here opens a session: after accepting, the person signs in as usual
 * (so any two-factor step or organisation policy applies normally).
 */
export default function InvitationPage() {
  const t = useT();
  const locale = useLocale();
  // undefined: not read yet; null: the link carries no token.
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ organizationName: string; accountCreated: boolean; alreadyMember: boolean } | null>(null);

  // Read from the URL ONCE (a ref survives React running this effect twice in development), then the URL is cleaned.
  const fromUrl = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (fromUrl.current === undefined) {
      fromUrl.current = new URLSearchParams(window.location.search).get('token');
      window.history.replaceState(null, '', '/invitation');
    }
    const value = fromUrl.current;
    const id = requestAnimationFrame(() => setToken(value && value.length >= 20 ? value : null));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    apiFetch<Preview>(`/public/invitations/${encodeURIComponent(token)}`)
      .then((result) => { if (!cancelled) setPreview(result); })
      .catch((cause) => { if (!cancelled) setInvalid(cause instanceof HttpError && cause.code === 'INVITATION_INVALID' ? cause.message : tr('Cette invitation n’a pas pu être ouverte. Réessayez, ou demandez-en une nouvelle.')); });
    return () => { cancelled = true; };
  }, [token]);

  const existing = preview?.accountExists === true;
  const tooShort = !existing && password.length > 0 && password.length < MIN_LENGTH;
  const mismatch = !existing && confirm.length > 0 && confirm !== password;
  const ready = Boolean(preview) && password.length >= (existing ? 1 : MIN_LENGTH) && (existing || (password === confirm && firstName.trim() && lastName.trim()));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !preview || loading || !ready) return;
    setLoading(true); setError('');
    try {
      const result = await apiFetch<{ organizationName: string; accountCreated: boolean; alreadyMember: boolean }>(`/public/invitations/${encodeURIComponent(token)}/accept`, {
        method: 'POST',
        body: JSON.stringify(existing ? { password } : { firstName, lastName, password }),
      });
      setDone(result);
    } catch (cause) {
      if (cause instanceof HttpError && cause.code === 'INVITATION_INVALID') { setInvalid(cause.message); setPreview(null); }
      else setError(cause instanceof HttpError ? (cause.fields?.password ?? cause.fields?.firstName ?? cause.message) : t('L’invitation n’a pas pu être acceptée.'));
    } finally {
      setLoading(false);
    }
  }

  const unusable = token === null || invalid !== null;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] dark:bg-slate-950 px-5 py-12 text-slate-900 dark:text-slate-100">
      <div className="w-full max-w-[440px]">
        <Link href="/" aria-label={t('Humely, accueil')} className="mb-8 flex justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-violet-400">
          <HumelyLogo height={42} priority />
        </Link>
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 shadow-[0_2px_24px_rgba(15,23,42,0.05)] sm:p-8">
          {done ? (
            <div role="status" className="text-center">
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"><MailCheck size={20} aria-hidden /></span>
              <h1 className="mt-4 text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{done.alreadyMember ? t('Vous êtes déjà membre') : t('Invitation acceptée')}</h1>
              <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                {done.alreadyMember
                  ? t('Vous aviez déjà accès à {organization} : rien n’a changé.', { organization: done.organizationName })
                  : done.accountCreated
                    ? t('Votre compte est créé et vous avez accès à {organization}. Connectez-vous avec votre adresse et le mot de passe que vous venez de choisir.', { organization: done.organizationName })
                    : t('Vous avez maintenant accès à {organization}. Connectez-vous comme d’habitude, puis changez d’organisation depuis le menu en haut à gauche.', { organization: done.organizationName })}
              </p>
              <Link href="/login" className={`${primaryButtonClass} mt-6`}>{t('Se connecter')}<ArrowRight size={15} aria-hidden /></Link>
            </div>
          ) : unusable ? (
            <div role="alert">
              <h1 className="text-center text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Invitation non valable')}</h1>
              <p className="mt-2 text-center text-sm leading-6 text-slate-500 dark:text-slate-400">{invalid ?? t('Ce lien est incomplet. Ouvrez celui de l’e-mail reçu, en entier.')}</p>
              <Link href="/login" className={`${primaryButtonClass} mt-6`}>{t('Aller à la connexion')}</Link>
            </div>
          ) : !preview ? (
            <p className="text-center text-sm text-slate-400 dark:text-slate-500">{t('Chargement de l’invitation…')}</p>
          ) : (
            <>
              <h1 className="text-center text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Rejoindre {organization}', { organization: preview.organizationName })}</h1>
              <p className="mt-1.5 text-center text-sm text-slate-500 dark:text-slate-400">{t('{inviter} vous invite en tant que', { inviter: preview.inviterName || t('Un administrateur') })} <strong className="font-semibold text-slate-700 dark:text-slate-200">{preview.roleLabel}</strong>.</p>
              <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
                <div>
                  <label htmlFor="invite-email" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Adresse e-mail')}</label>
                  <input id="invite-email" type="email" value={preview.email} readOnly className={inputClass} />
                </div>
                {!existing && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="invite-first" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Prénom')}</label>
                      <input id="invite-first" autoComplete="given-name" required maxLength={120} value={firstName} onChange={(e) => setFirstName(e.target.value)} className={inputClass} />
                    </div>
                    <div>
                      <label htmlFor="invite-last" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Nom')}</label>
                      <input id="invite-last" autoComplete="family-name" required maxLength={120} value={lastName} onChange={(e) => setLastName(e.target.value)} className={inputClass} />
                    </div>
                  </div>
                )}
                <div>
                  <label htmlFor="invite-password" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">{existing ? t('Votre mot de passe Humely') : t('Choisissez un mot de passe')}</label>
                  <div className="relative">
                    <input id="invite-password" type={show ? 'text' : 'password'} autoComplete={existing ? 'current-password' : 'new-password'} required maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={tooShort} aria-describedby={existing ? 'invite-existing-note' : tooShort ? 'invite-password-error' : undefined} className={`${inputClass} pr-11`} />
                    <button type="button" onClick={() => setShow(!show)} aria-label={show ? t('Masquer le mot de passe') : t('Afficher le mot de passe')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:text-slate-500">{show ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}</button>
                  </div>
                  {existing && <p id="invite-existing-note" className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{t('Un compte Humely existe déjà avec cette adresse : tapez son mot de passe habituel pour confirmer que l’invitation est bien pour vous.')}</p>}
                  {tooShort && <p id="invite-password-error" className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{t('Au moins {min} caractères.', { min: MIN_LENGTH })}</p>}
                </div>
                {!existing && (
                  <div>
                    <label htmlFor="invite-confirm" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Confirmer le mot de passe')}</label>
                    <input id="invite-confirm" type={show ? 'text' : 'password'} autoComplete="new-password" required maxLength={200} value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={mismatch} aria-describedby={mismatch ? 'invite-confirm-error' : undefined} className={inputClass} />
                    {mismatch && <p id="invite-confirm-error" className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{t('Les deux mots de passe ne sont pas identiques.')}</p>}
                  </div>
                )}
                {error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}
                <button disabled={loading || !ready} className={primaryButtonClass}>{loading ? t('Un instant…') : existing ? t('Rejoindre l’organisation') : t('Créer mon compte et rejoindre')}</button>
              </form>
              <p className="mt-5 text-center text-[11px] text-slate-400 dark:text-slate-500">{t('Invitation valable jusqu’au {date}.', { date: new Date(preview.expiresAt).toLocaleDateString(locale, { day: 'numeric', month: 'long' }) })}</p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
