"use client";

import Link from 'next/link';
import { ArrowRight, LockKeyhole, Mail, MailCheck, ShieldCheck, UserRound } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AuthField, AuthShell, fieldClass, FormAlert, PasswordInput, primaryButtonClass, StepHeader, StepIcon, SubmitButton } from '../../../components/auth/auth-ui';
import { apiFetch, HttpError } from '../../../lib/api';
import { tr, useLocale, useT } from '../../../lib/i18n';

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
  const matches = !existing && confirm.length > 0 && confirm === password && password.length >= MIN_LENGTH;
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
  const view = done ? 'done' : unusable ? 'invalid' : !preview ? 'loading' : 'form';

  return (
    <AuthShell contentKey={view}>
      {done ? (
        <div role="status">
          <StepHeader eyebrow={t('Invitation')} icon={<StepIcon tone="emerald"><MailCheck size={20} aria-hidden /></StepIcon>} title={done.alreadyMember ? t('Vous êtes déjà membre') : t('Invitation acceptée')}>
            {done.alreadyMember
              ? t('Vous aviez déjà accès à {organization} : rien n’a changé.', { organization: done.organizationName })
              : done.accountCreated
                ? t('Votre compte est créé et vous avez accès à {organization}. Connectez-vous avec votre adresse et le mot de passe que vous venez de choisir.', { organization: done.organizationName })
                : t('Vous avez maintenant accès à {organization}. Connectez-vous comme d’habitude, puis changez d’organisation depuis le menu en haut à gauche.', { organization: done.organizationName })}
          </StepHeader>
          <Link href="/login" className={`${primaryButtonClass} mt-8`}>{t('Se connecter')}<ArrowRight size={17} aria-hidden /></Link>
        </div>
      ) : unusable ? (
        <div role="alert">
          <StepHeader eyebrow={t('Invitation')} title={t('Invitation non valable')}>{invalid ?? t('Ce lien est incomplet. Ouvrez celui de l’e-mail reçu, en entier.')}</StepHeader>
          <Link href="/login" className={`${primaryButtonClass} mt-8`}>{t('Aller à la connexion')}</Link>
        </div>
      ) : !preview ? (
        <p role="status" className="text-[15px] text-slate-500 dark:text-slate-400">{t('Chargement de l’invitation…')}</p>
      ) : (
        <>
          <StepHeader eyebrow={t('Invitation')} title={t('Rejoindre {organization}', { organization: preview.organizationName })}>
            {t('{inviter} vous invite en tant que', { inviter: preview.inviterName || t('Un administrateur') })} <strong className="font-semibold text-ink dark:text-slate-100">{preview.roleLabel}</strong>.
          </StepHeader>
          <form onSubmit={submit} className="mt-9 space-y-5" noValidate>
            <AuthField id="invite-email" label={t('Adresse e-mail')} icon={<Mail size={18} />}>
              {() => <input id="invite-email" type="email" name="email" autoComplete="username" value={preview.email} readOnly className={fieldClass} />}
            </AuthField>
            {!existing && (
              <div className="grid grid-cols-2 gap-3">
                <AuthField id="invite-first" label={t('Prénom')} icon={<UserRound size={18} />}>
                  {() => <input id="invite-first" autoComplete="given-name" required maxLength={120} value={firstName} onChange={(e) => setFirstName(e.target.value)} className={fieldClass} />}
                </AuthField>
                <AuthField id="invite-last" label={t('Nom')}>
                  {() => <input id="invite-last" autoComplete="family-name" required maxLength={120} value={lastName} onChange={(e) => setLastName(e.target.value)} className={`${fieldClass} pl-4`} />}
                </AuthField>
              </div>
            )}
            <AuthField
              id="invite-password"
              label={existing ? t('Votre mot de passe Humely') : t('Choisissez un mot de passe')}
              icon={<LockKeyhole size={18} />}
              error={tooShort ? t('Au moins {min} caractères.', { min: MIN_LENGTH }) : undefined}
              hint={existing ? t('Un compte Humely existe déjà avec cette adresse : tapez son mot de passe habituel pour confirmer que l’invitation est bien pour vous.') : undefined}
            >
              {(describedBy) => <PasswordInput id="invite-password" name={existing ? 'password' : 'new-password'} autoComplete={existing ? 'current-password' : 'new-password'} value={password} onChange={setPassword} invalid={tooShort} describedBy={describedBy} shown={show} onShownChange={setShow} />}
            </AuthField>
            {!existing && (
              <AuthField id="invite-confirm" label={t('Confirmer le mot de passe')} icon={<LockKeyhole size={18} />} error={mismatch ? t('Les deux mots de passe ne sont pas identiques.') : undefined} hint={matches ? <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300"><ShieldCheck size={14} aria-hidden />{t('Les deux mots de passe sont identiques.')}</span> : undefined}>
                {(describedBy) => <PasswordInput id="invite-confirm" autoComplete="new-password" value={confirm} onChange={setConfirm} invalid={mismatch} describedBy={describedBy} shown={show} onShownChange={setShow} />}
              </AuthField>
            )}
            <FormAlert message={error} />
            <div className="pt-2"><SubmitButton loading={loading} disabled={!ready} idle={existing ? t('Rejoindre l’organisation') : t('Créer mon compte et rejoindre')} busy={t('Un instant…')} /></div>
          </form>
          <p className="mt-5 text-[13px] text-slate-500 dark:text-slate-400">{t('Invitation valable jusqu’au {date}.', { date: new Date(preview.expiresAt).toLocaleDateString(locale, { day: 'numeric', month: 'long' }) })}</p>
        </>
      )}
    </AuthShell>
  );
}
