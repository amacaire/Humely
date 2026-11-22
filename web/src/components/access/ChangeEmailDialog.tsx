"use client";

import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { Modal } from '../ui/Modal';

const inputClass = 'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

/**
 * Corrects a member's sign-in address (PATCH /users/:id/email — a typo at creation, a change of domain). The person doing it
 * re-types their OWN password; the API tells both the old and the new address, and refuses an account shared with another
 * organisation, an owner's address for a non-owner, or an address already in use — its message is shown here as is.
 */
export function ChangeEmailDialog({ target, open, onClose, onDone }: { target: { id: string; name: string; email: string }; open: boolean; onClose: () => void; onDone: (email: string) => void }) {
  const t = useT();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const reset = () => { setEmail(''); setPassword(''); setError(null); };
  const close = () => { reset(); onClose(); };

  const change = useMutation({
    mutationFn: () => apiFetch<{ email: string }>(`/users/${target.id}/email`, { method: 'PATCH', body: JSON.stringify({ email: email.trim(), password }) }),
    onSuccess: (updated) => { reset(); onDone(updated.email); },
    onError: (cause) => setError(cause instanceof HttpError ? (cause.fields?.email ?? cause.message) : t('La modification n’a pas pu être enregistrée.')),
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!email.trim() || !password || change.isPending) return;
    setError(null);
    change.mutate();
  }

  return (
    <Modal open={open} onClose={close} title={t('Corriger l’adresse de connexion')} description={t('{name} se connectera désormais avec la nouvelle adresse ; son mot de passe ne change pas. Ses sessions ouvertes sont fermées, et l’ancienne comme la nouvelle adresse sont prévenues par e-mail.', { name: target.name })}
      footer={<>
        <button type="button" onClick={close} className="min-h-10 rounded-lg border border-slate-200 px-3.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{t('Annuler')}</button>
        <button type="submit" form="change-email-form" disabled={!email.trim() || !password || change.isPending} className="min-h-10 rounded-lg bg-slate-950 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500">{change.isPending ? t('Enregistrement…') : t('Corriger l’adresse')}</button>
      </>}>
      <form id="change-email-form" onSubmit={submit} className="space-y-3" noValidate>
        <p className="text-xs text-slate-500 dark:text-slate-400">{t('Adresse actuelle :')} <span className="font-semibold text-slate-700 dark:text-slate-200">{target.email}</span></p>
        <div>
          <label htmlFor="change-email-new" className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Nouvelle adresse')}</label>
          <input id="change-email-new" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={255} className={inputClass} />
        </div>
        <div>
          <label htmlFor="change-email-password" className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Votre mot de passe')}</label>
          <input id="change-email-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} aria-describedby="change-email-password-help" />
          <p id="change-email-password-help" className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">{t('Le vôtre, pour confirmer que c’est bien vous qui faites cette modification.')}</p>
        </div>
        {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}
      </form>
    </Modal>
  );
}
