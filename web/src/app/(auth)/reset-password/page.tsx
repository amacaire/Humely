"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AuthField, AuthShell, FormAlert, linkClass, PasswordInput, primaryButtonClass, StepHeader, StepIcon, SubmitButton } from '../../../components/auth/auth-ui';
import { apiFetch, clearSession, HttpError, setLoginNotice } from '../../../lib/api';
import { useT } from '../../../lib/i18n';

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
  const matches = confirm.length > 0 && confirm === password && password.length >= MIN_LENGTH;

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
  const back = <Link href="/login" className={`inline-flex items-center gap-1.5 ${linkClass}`}><ArrowLeft size={15} aria-hidden />{t('Retour à la connexion')}</Link>;

  return (
    <AuthShell contentKey={invalid ? 'invalid' : 'form'} footer={back}>
      {invalid ? (
        <div role="alert">
          <StepHeader eyebrow={t('Nouveau mot de passe')} title={t('Lien non valable')}>{linkInvalid ? error : t('Ce lien est incomplet. Ouvrez celui de l’e-mail reçu, en entier, ou demandez-en un nouveau.')}</StepHeader>
          <Link href="/forgot-password" className={`${primaryButtonClass} mt-8`}>{t('Demander un nouveau lien')}</Link>
        </div>
      ) : (
        <>
          <StepHeader eyebrow={t('Nouveau mot de passe')} icon={<StepIcon tone="violet"><KeyRound size={20} aria-hidden /></StepIcon>} title={t('Choisir un nouveau mot de passe')}>{t('Au moins {min} caractères. Toutes vos sessions ouvertes seront fermées.', { min: MIN_LENGTH })}</StepHeader>
          <form onSubmit={submit} className="mt-9 space-y-5" noValidate>
            <AuthField id="new-password" label={t('Nouveau mot de passe')} error={tooShort ? t('Au moins {min} caractères.', { min: MIN_LENGTH }) : undefined} icon={<LockKeyhole size={18} />}>
              {(describedBy) => <PasswordInput id="new-password" name="new-password" autoComplete="new-password" value={password} onChange={setPassword} invalid={tooShort} describedBy={describedBy} shown={show} onShownChange={setShow} />}
            </AuthField>
            <AuthField id="confirm-password" label={t('Confirmer le mot de passe')} error={mismatch ? t('Les deux mots de passe ne sont pas identiques.') : undefined} hint={matches ? <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300"><ShieldCheck size={14} aria-hidden />{t('Les deux mots de passe sont identiques.')}</span> : undefined} icon={<LockKeyhole size={18} />}>
              {(describedBy) => <PasswordInput id="confirm-password" autoComplete="new-password" value={confirm} onChange={setConfirm} invalid={mismatch} describedBy={describedBy} shown={show} onShownChange={setShow} />}
            </AuthField>
            <FormAlert message={error} />
            <div className="pt-2"><SubmitButton loading={loading} disabled={token === undefined || password.length < MIN_LENGTH || password !== confirm} idle={t('Enregistrer le nouveau mot de passe')} busy={t('Enregistrement…')} arrow={false} /></div>
          </form>
        </>
      )}
    </AuthShell>
  );
}
