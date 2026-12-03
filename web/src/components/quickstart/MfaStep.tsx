"use client";

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, Copy, KeyRound, Loader2, ShieldCheck, Smartphone } from 'lucide-react';
import { apiFetch, apiFetchKeepSession } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { Field, inputClass } from '../ui/FormField';
import { btnGhost, btnPrimary, btnSecondary, described, linkClass, message, Notice, rise, StepHeader } from './quickstart-ui';

/** Password + a code from the phone: what the protection is made of, drawn with what it is. Decorative (the sentence beside it says it all). */
function TwoFactorDiagram() {
  const t = useT();
  const chip = 'flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';
  const sign = 'text-lg font-light text-slate-500 dark:text-slate-400';
  return (
    <div aria-hidden className="flex items-center justify-center gap-3 rounded-2xl bg-slate-50 px-5 py-6 sm:gap-5 dark:bg-slate-800/40">
      <div className="flex flex-col items-center gap-2"><span className={chip}><KeyRound size={22} /></span><span className="text-xs font-medium text-slate-700 dark:text-slate-300">{t('Votre mot de passe')}</span></div>
      <span className={sign}>+</span>
      <div className="flex flex-col items-center gap-2"><span className={chip}><Smartphone size={22} /></span><span className="text-xs font-medium text-slate-700 dark:text-slate-300">{t('Un code de votre téléphone')}</span></div>
      <span className={sign}>=</span>
      <div className="flex flex-col items-center gap-2"><span className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white"><ShieldCheck size={22} /></span><span className="text-xs font-medium text-slate-700 dark:text-slate-300">{t('Accès protégé')}</span></div>
    </div>
  );
}

/**
 * Turns on the administrator's own second factor with the API's real enrolment: POST /auth/mfa/setup returns the secret and its QR code,
 * POST /auth/mfa/enable checks a code from the phone before anything is turned on, then returns the backup codes (shown once).
 * Nothing here marks the step done: it reads `mfaEnabled` from the account, refetched after the real activation.
 */
export function MfaStep({ index, mfaEnabled, onDone, onCodesShown }: { index: number; mfaEnabled: boolean | undefined; onDone: () => void; /** True while the one-time backup codes are on screen and not yet acknowledged. */ onCodesShown?: (shown: boolean) => void }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [enrollment, setEnrollment] = useState<{ secret: string; qrCodeDataUrl: string } | null>(null);
  const [code, setCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);

  const start = useMutation({
    mutationFn: () => apiFetch<{ secret: string; qrCodeDataUrl: string }>('/auth/mfa/setup', { method: 'POST' }),
    onSuccess: (result) => { setEnrollment(result); setCode(''); requestAnimationFrame(() => document.getElementById('qs-mfa-code')?.focus()); },
  });
  const confirm = useMutation({
    // A wrong code answers 401: that is the person's own mistake, not an expired session — apiFetch would clear the session and eject them.
    mutationFn: () => apiFetchKeepSession<{ backupCodes: string[] }>('/auth/mfa/enable', { method: 'POST', body: JSON.stringify({ code }) }),
    onSuccess: (result) => {
      setBackupCodes(result.backupCodes);
      onCodesShown?.(true);
      setEnrollment(null);
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });

  async function copyCodes() {
    if (!backupCodes) return;
    try { await navigator.clipboard.writeText(backupCodes.join('\n')); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the codes stay on screen */ }
  }

  return (
    <section aria-labelledby={`quickstart-heading-${index}`}>
      <StepHeader index={index} weight="recommended" title={t('Protégez votre compte administrateur')}>
        {t('Votre compte peut lancer des campagnes et voir les résultats de toute l’organisation. Avec la double authentification, un mot de passe volé ne suffit plus pour s’y connecter.')}
      </StepHeader>

      {backupCodes ? (
        <div className={`space-y-5 ${rise}`}>
          <Notice tone="emerald" role="status" title={t('Double authentification activée')}>{t('Un code de votre application sera demandé à chaque connexion.')}</Notice>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-500/30 dark:bg-amber-500/10">
            <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">{t('Conservez ces codes de secours en lieu sûr.')}</p>
            <p className="mt-1 text-[13px] leading-5 text-amber-950/80 dark:text-amber-100/80">{t('Ils vous permettent de vous connecter si vous perdez votre téléphone. Chacun ne fonctionne qu’une fois et ils ne seront plus réaffichés.')}</p>
            <div className="mt-4 grid grid-cols-2 gap-2 font-mono text-sm text-slate-900 sm:grid-cols-4 dark:text-slate-100">{backupCodes.map((c) => <span key={c} className="rounded-lg bg-white px-3 py-2 text-center shadow-sm dark:bg-slate-900">{c}</span>)}</div>
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" onClick={() => void copyCodes()} className={btnSecondary}>{copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}{copied ? t('Copié') : t('Copier les codes')}</button>
              <button type="button" onClick={() => { onCodesShown?.(false); onDone(); }} className={btnPrimary}>{t('J’ai noté mes codes')}<ArrowRight size={15} aria-hidden /></button>
            </div>
            <span role="status" className="sr-only">{copied ? t('Codes copiés dans le presse-papiers') : ''}</span>
          </div>
        </div>
      ) : mfaEnabled ? (
        <div className={`space-y-3 ${rise}`}>
          <Notice tone="emerald" title={t('Votre compte est protégé par la double authentification')}>{t('Un code de votre application d’authentification est demandé à chaque connexion.')}</Notice>
          <p className="text-[13px] text-slate-600 dark:text-slate-400">{t('Gérer vos codes de secours ou la désactiver :')} <Link href="/settings/account/security" className={linkClass}>{t('Sécurité du compte')}</Link>.</p>
        </div>
      ) : enrollment ? (
        <form onSubmit={(e) => { e.preventDefault(); if (code.length === 6 && !confirm.isPending) confirm.mutate(); }} className={`${rise}`}>
          <ol className="space-y-7">
            <li className="flex gap-4">
              <span aria-hidden className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">1</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Scannez ce QR code avec votre application d’authentification')}</p>
                <p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Google Authenticator, Microsoft Authenticator ou une application équivalente.')}</p>
                <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-4">
                  {/* eslint-disable-next-line @next/next/no-img-element -- data URL generated by the API */}
                  <img src={enrollment.qrCodeDataUrl} alt={t('QR code à scanner avec votre application d’authentification')} width={168} height={168} className="h-[168px] w-[168px] rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-700" />
                  <p className="min-w-0 max-w-xs text-xs leading-5 text-slate-600 dark:text-slate-400">{t('Impossible de scanner ? Saisissez cette clé dans l’application :')} <code className="mt-1 block break-all rounded-md bg-slate-100 px-2 py-1.5 font-mono text-[13px] text-slate-900 dark:bg-slate-800 dark:text-slate-100">{enrollment.secret}</code></p>
                </div>
              </div>
            </li>
            <li className="flex gap-4">
              <span aria-hidden className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">2</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Saisissez le code à 6 chiffres qu’elle affiche')}</p>
                <div className="mt-3 max-w-[16rem]">
                  <Field id="qs-mfa-code" label={t('Code à 6 chiffres')} error={confirm.isError ? message(confirm.error, t('Code invalide.')) : undefined} hint={t('Il change toutes les 30 secondes.')}>
                    <input id="qs-mfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={`${inputClass({ invalid: confirm.isError })} !h-12 text-center font-mono !text-xl tracking-[0.35em]`} value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); confirm.reset(); }} {...described('qs-mfa-code', confirm.isError ? 'x' : undefined, true)} />
                  </Field>
                </div>
                {confirm.isError && <p className="mt-2 max-w-md text-xs leading-5 text-slate-600 dark:text-slate-400">{t('Le code ne correspond pas : saisissez celui qui s’affiche en ce moment. Si l’erreur persiste, vérifiez que l’heure de votre téléphone est réglée automatiquement.')}</p>}
                <div className="mt-5 flex flex-wrap gap-3">
                  <button type="submit" disabled={code.length !== 6 || confirm.isPending} aria-busy={confirm.isPending} className={btnPrimary}>{confirm.isPending ? <><Loader2 size={15} aria-hidden className="motion-safe:animate-spin" />{t('Vérification…')}</> : t('Activer la protection')}</button>
                  <button type="button" onClick={() => { setEnrollment(null); setCode(''); confirm.reset(); requestAnimationFrame(() => document.getElementById('qs-mfa-start')?.focus()); }} className={btnGhost}>{t('Annuler')}</button>
                </div>
              </div>
            </li>
          </ol>
        </form>
      ) : mfaEnabled === undefined ? (
        <div className="h-40 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />
      ) : (
        <div className="space-y-6">
          <TwoFactorDiagram />
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <button id="qs-mfa-start" type="button" onClick={() => start.mutate()} disabled={start.isPending} aria-busy={start.isPending} className={btnPrimary}>
                {start.isPending ? <><Loader2 size={15} aria-hidden className="motion-safe:animate-spin" />{t('Préparation…')}</> : <><ShieldCheck size={16} aria-hidden />{t('Configurer la double authentification')}</>}
              </button>
              <p className="text-[13px] text-slate-600 dark:text-slate-400">{t('Environ deux minutes, avec votre téléphone.')}</p>
            </div>
            <p className="text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Rien d’obligatoire : vous pouvez aussi le faire plus tard dans')} <Link href="/settings/account/security" className={linkClass}>{t('Sécurité du compte')}</Link>.</p>
            {start.isError && <Notice tone="rose" role="alert" title={t('La configuration n’a pas pu démarrer')}>{message(start.error, t('Réessayez dans un instant.'))}</Notice>}
          </div>
        </div>
      )}
    </section>
  );
}
