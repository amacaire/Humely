"use client";

import { ArrowRight, Check, ChevronDown, Copy, ShieldCheck, ShieldOff } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { askAgain, classifyProblem, groupKey, type Problem } from '../../lib/account-security';
import { Field, inputClass } from '../ui/FormField';
import { btnGhost, btnPrimary, btnSecondary, described, Notice, rise } from '../quickstart/quickstart-ui';
import { btnDanger, btnQuiet, focusRing, PasswordInput, ProblemNotice, SecuritySection, Spinner } from './security-ui';

type Enrolment = { step: 'scan' | 'verify'; secret: string; qr: string };
type Codes = { codes: string[]; origin: 'enable' | 'regenerate' };
type Flash = { tone: 'emerald' | 'slate'; text: string };

/** The state of the protection: what it is, in words, then what it means. Never colour alone. */
function StateLine({ on, title, text }: { on: boolean; title: string; text: string }) {
  const Icon = on ? ShieldCheck : ShieldOff;
  return (
    <div className="flex items-start gap-3.5">
      <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${on ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}><Icon size={19} strokeWidth={1.75} /></span>
      <div className="min-w-0 pt-0.5">
        <p className="text-[15px] font-semibold text-slate-950 dark:text-slate-100">{title}</p>
        <p className="mt-0.5 text-[13.5px] leading-[22px] text-slate-600 dark:text-slate-400">{text}</p>
      </div>
    </div>
  );
}

/** Where the person is in the set-up, and the heading the focus lands on at each step (so a screen reader says where they now are). */
function StepHead({ step, title, children }: { step: 1 | 2 | 3; title: string; children?: ReactNode }) {
  const t = useT();
  return (
    <header>
      <div className="flex items-center gap-3">
        <ol aria-hidden className="flex w-24 gap-1">
          {[1, 2, 3].map((n) => <li key={n} className={`h-1 flex-1 rounded-full transition-colors duration-300 motion-reduce:transition-none ${n <= step ? 'bg-violet-600 dark:bg-violet-400' : 'bg-slate-200 dark:bg-slate-700'}`} />)}
        </ol>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('Étape {n} sur {total}', { n: step, total: 3 })}</p>
      </div>
      <h5 id="tfa-step-title" tabIndex={-1} className="mt-4 text-lg font-semibold tracking-tight text-slate-950 outline-none dark:text-white">{title}</h5>
      {children && <p className="mt-1.5 text-[13.5px] leading-[22px] text-slate-600 dark:text-slate-400">{children}</p>}
    </header>
  );
}

/** The one-time recovery codes. Held in this component's state only (never in the query cache, storage or the address), gone as soon as they are acknowledged. */
function CodesPanel({ codes, origin, onDone }: { codes: string[]; origin: 'enable' | 'regenerate'; onDone: () => void }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(codes.join('\n')); setCopied(true); window.setTimeout(() => setCopied(false), 2500); } catch { /* the codes stay on screen */ }
  }
  return (
    <div className={`space-y-5 ${rise}`}>
      <Notice tone="emerald" role="status" title={origin === 'enable' ? t('Double authentification activée') : t('Nouveaux codes de secours générés')}>
        {origin === 'enable' ? t('Un code de votre application sera demandé à chaque connexion.') : t('Les anciens codes ne fonctionnent plus.')}
      </Notice>
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-500/30 dark:bg-amber-500/10">
        <h5 id="tfa-step-title" tabIndex={-1} className="text-[15px] font-semibold text-amber-950 outline-none dark:text-amber-100">{t('Conservez ces codes de secours')}</h5>
        <p className="mt-1 text-[13px] leading-5 text-amber-950/85 dark:text-amber-100/85">{t('Ils vous permettent de vous connecter si vous perdez votre téléphone. Chacun ne fonctionne qu’une fois, et ils ne seront plus affichés après cette page.')}</p>
        <ul aria-label={t('Codes de secours')} className="mt-4 grid grid-cols-2 gap-2 font-mono text-sm text-slate-900 sm:grid-cols-4 dark:text-slate-100">
          {codes.map((code) => <li key={code} className="rounded-lg bg-white px-3 py-2 text-center shadow-sm dark:bg-slate-900">{code}</li>)}
        </ul>
        <p className="mt-4 text-xs leading-5 text-amber-950/80 dark:text-amber-100/80">{t('Le plus sûr : les enregistrer dans votre gestionnaire de mots de passe. Ne les laissez ni dans un e-mail, ni dans un document partagé.')}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={() => void copy()} className={btnSecondary}>{copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}{copied ? t('Copié') : t('Copier les codes')}</button>
          <button type="button" onClick={onDone} className={btnPrimary}>{t('J’ai conservé mes codes')}<ArrowRight size={15} aria-hidden /></button>
        </div>
        <span role="status" className="sr-only">{copied ? t('Codes copiés dans le presse-papiers') : ''}</span>
      </div>
    </div>
  );
}

/** One thing that can be done with the protection once it is on, opening its own form under it (one at a time). */
function ManageRow({ title, text, action, open, onToggle, danger = false, children }: { title: string; text: string; action: string; open: boolean; onToggle: () => void; danger?: boolean; children: ReactNode }) {
  return (
    <div className="py-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-60">
          <p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{title}</p>
          <p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{text}</p>
        </div>
        <button type="button" onClick={onToggle} aria-expanded={open} className={`${btnQuiet} w-full shrink-0 sm:w-auto ${danger ? 'text-rose-700 dark:text-rose-300' : ''}`}>
          {action}<ChevronDown size={15} aria-hidden className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {open && <div className={`mt-5 ${rise}`}>{children}</div>}
    </div>
  );
}

/**
 * The second factor of YOUR account (an authenticator app, TOTP) — never the organization's policy, which lives in Organisation → Sécurité.
 * Real calls only: POST /auth/mfa/setup gives a secret and a QR code and turns nothing on; POST /auth/mfa/enable checks a code from the phone, and only
 * its answer turns the protection on and returns the recovery codes (once). The state shown (« Activée ») is the account's own `mfaEnabled`, read back
 * from the server after each change — never assumed from a click.
 */
export function TwoFactorSection({ mfaEnabled, onRetry, failed }: { mfaEnabled: boolean | undefined; failed: boolean; onRetry: () => void }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [code, setCode] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [codes, setCodes] = useState<Codes | null>(null);
  const [panel, setPanel] = useState<'regen' | 'disable' | null>(null);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [password, setPassword] = useState('');
  const [secondCode, setSecondCode] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; code?: string }>({});
  const startRef = useRef<HTMLButtonElement>(null);

  // The title of the step the person is on takes the focus when the step changes.
  const stepKey = codes ? `codes-${codes.origin}` : enrolment ? `enrol-${enrolment.step}` : null;
  useEffect(() => {
    if (stepKey) requestAnimationFrame(() => document.getElementById('tfa-step-title')?.focus({ preventScroll: true }));
  }, [stepKey]);
  // The recovery codes cannot be shown again: leaving the page before noting them down is warned about.
  useEffect(() => {
    if (!codes) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [codes]);

  const refreshAccount = () => void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
  const reset = () => { setProblem(null); setFieldErrors({}); };
  const closePanel = () => { setPanel(null); setPassword(''); setSecondCode(''); reset(); };

  const start = useMutation({
    mutationFn: () => apiFetch<{ secret: string; qrCodeDataUrl: string }>('/auth/mfa/setup', { method: 'POST' }),
    onSuccess: (result) => { setFlash(null); reset(); setCode(''); setShowKey(false); setEnrolment({ step: 'scan', secret: result.secret, qr: result.qrCodeDataUrl }); },
    onError: (cause) => setProblem(classifyProblem(cause, 'mfa-confirm')),
  });
  const confirm = useMutation({
    mutationFn: () => askAgain<{ backupCodes: string[] }>('/auth/mfa/enable', { code }),
    onSuccess: (result) => { setCodes({ codes: result.backupCodes, origin: 'enable' }); setEnrolment(null); setCode(''); reset(); refreshAccount(); },
    onError: (cause) => setProblem(classifyProblem(cause, 'mfa-confirm')),
  });
  const regenerate = useMutation({
    mutationFn: () => askAgain<{ backupCodes: string[] }>('/auth/mfa/backup-codes/regenerate', { password }),
    onSuccess: (result) => { setCodes({ codes: result.backupCodes, origin: 'regenerate' }); closePanel(); },
    onError: (cause) => fail(classifyProblem(cause, 'mfa-regenerate')),
  });
  const disable = useMutation({
    mutationFn: () => askAgain('/auth/mfa/disable', { password, code: secondCode.trim() }),
    onSuccess: () => { closePanel(); setFlash({ tone: 'slate', text: t('La double authentification est désactivée. Votre compte n’est plus protégé que par son mot de passe.') }); refreshAccount(); },
    onError: (cause) => fail(classifyProblem(cause, 'mfa-disable')),
  });

  /** A wrong password or code belongs to its field; anything else is said once, above the buttons. */
  function fail(found: Problem) {
    if (found.kind === 'wrong-password') setFieldErrors({ password: found.text });
    else if (found.kind === 'wrong-code') setFieldErrors({ code: found.text });
    else setProblem(found);
  }

  function submitCode(event: FormEvent) {
    event.preventDefault();
    if (code.length === 6 && !confirm.isPending) { setProblem(null); confirm.mutate(); }
  }
  function submitRegenerate(event: FormEvent) {
    event.preventDefault();
    reset();
    if (!password) { setFieldErrors({ password: t('Saisissez votre mot de passe.') }); return; }
    if (!regenerate.isPending) regenerate.mutate();
  }
  function submitDisable(event: FormEvent) {
    event.preventDefault();
    reset();
    const errors: { password?: string; code?: string } = {};
    if (!password) errors.password = t('Saisissez votre mot de passe.');
    if (!secondCode.trim()) errors.code = t('Saisissez un code de votre application, ou un code de secours.');
    if (errors.password || errors.code) { setFieldErrors(errors); return; }
    if (!disable.isPending) disable.mutate();
  }

  const cancelEnrolment = () => { setEnrolment(null); setCode(''); reset(); confirm.reset(); requestAnimationFrame(() => startRef.current?.focus()); };

  let body: ReactNode;
  if (codes) {
    body = <CodesPanel codes={codes.codes} origin={codes.origin} onDone={() => setCodes(null)} />;
  } else if (enrolment) {
    body = enrolment.step === 'scan' ? (
      <div key="scan" className={`max-w-xl space-y-6 ${rise}`}>
        <StepHead step={1} title={t('Scannez le code avec votre téléphone')}>{t('Ouvrez une application d’authentification, par exemple Google Authenticator ou Microsoft Authenticator, puis scannez ce code.')}</StepHead>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- a data URL generated by the API */}
          <img src={enrolment.qr} alt={t('QR code à scanner avec votre application d’authentification')} width={176} height={176} className="h-44 w-44 rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-700" />
          <div className="min-w-0 max-w-xs">
            <button type="button" onClick={() => setShowKey((v) => !v)} aria-expanded={showKey} aria-controls="tfa-key" className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg text-[13px] font-semibold text-violet-700 hover:underline dark:text-violet-300 ${focusRing}`}>
              {t('Impossible de scanner le code ?')}<ChevronDown size={14} aria-hidden className={`transition-transform motion-reduce:transition-none ${showKey ? 'rotate-180' : ''}`} />
            </button>
            <div id="tfa-key" hidden={!showKey}>
              <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{t('Dans l’application, choisissez la saisie manuelle et entrez cette clé.')}</p>
              <code className="mt-2 block break-all rounded-lg bg-slate-100 px-3 py-2 font-mono text-[13px] tracking-wide text-slate-900 dark:bg-slate-800 dark:text-slate-100">{groupKey(enrolment.secret)}</code>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => setEnrolment({ ...enrolment, step: 'verify' })} className={`${btnPrimary} w-full sm:w-auto`}>{t('Continuer')}<ArrowRight size={15} aria-hidden /></button>
          <button type="button" onClick={cancelEnrolment} className={`${btnGhost} w-full sm:w-auto`}>{t('Annuler')}</button>
        </div>
      </div>
    ) : (
      <form key="verify" onSubmit={submitCode} noValidate className={`max-w-xl space-y-5 ${rise}`}>
        <StepHead step={2} title={t('Saisissez le code à 6 chiffres')}>{t('L’application affiche un code qui change toutes les 30 secondes. Saisissez celui du moment pour confirmer que tout fonctionne.')}</StepHead>
        <div className="max-w-[16rem]">
          <Field id="tfa-code" label={t('Code à 6 chiffres')} error={problem?.kind === 'wrong-code' ? problem.text : undefined} hint={t('Rien n’est activé tant que ce code n’est pas confirmé.')}>
            <input
              id="tfa-code" name="one-time-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code}
              onChange={(event) => { setCode(event.target.value.replace(/\D/g, '').slice(0, 6)); if (problem) setProblem(null); }}
              {...described('tfa-code', problem?.kind === 'wrong-code' ? problem.text : null, true)}
              className={`${inputClass({ invalid: problem?.kind === 'wrong-code' })} !h-12 text-center font-mono !text-xl tracking-[0.35em]`}
            />
          </Field>
        </div>
        {problem?.kind === 'wrong-code' && <p className="max-w-md text-xs leading-5 text-slate-600 dark:text-slate-400">{t('Si l’erreur persiste, vérifiez que l’heure de votre téléphone est réglée automatiquement.')}</p>}
        {problem && problem.kind !== 'wrong-code' && (
          problem.kind === 'expired-setup'
            ? <Notice tone="rose" role="alert" title={problem.text} action={<button type="button" onClick={cancelEnrolment} className={btnSecondary}>{t('Recommencer')}</button>} />
            : <ProblemNotice problem={problem} />
        )}
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={code.length !== 6 || confirm.isPending} aria-busy={confirm.isPending} className={`${btnPrimary} w-full sm:w-auto`}>
            {confirm.isPending ? <><Spinner />{t('Vérification…')}</> : <><ShieldCheck size={16} aria-hidden />{t('Activer la double authentification')}</>}
          </button>
          <button type="button" onClick={() => { setEnrolment({ ...enrolment, step: 'scan' }); reset(); }} className={`${btnGhost} w-full sm:w-auto`}>{t('Retour')}</button>
        </div>
      </form>
    );
  } else if (mfaEnabled) {
    body = (
      <div className={`max-w-xl ${rise}`}>
        <StateLine on title={t('Activée')} text={t('Un code de votre application d’authentification est demandé à chaque connexion.')} />
        {flash && <div className="mt-5"><Notice tone={flash.tone} role="status">{flash.text}</Notice></div>}
        <div className="mt-6 divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
          <ManageRow
            title={t('Codes de secours')} text={t('Pour vous connecter si vous perdez votre téléphone. Générer de nouveaux codes remplace les anciens.')} action={t('Générer de nouveaux codes')}
            open={panel === 'regen'} onToggle={() => { const open = panel === 'regen'; closePanel(); if (!open) setPanel('regen'); }}
          >
            <form onSubmit={submitRegenerate} noValidate className="max-w-sm space-y-4">
              <Field id="tfa-regen-password" label={t('Votre mot de passe')} error={fieldErrors.password} hint={t('Pour confirmer que c’est bien vous.')}>
                <PasswordInput id="tfa-regen-password" value={password} onChange={(v) => { setPassword(v); setFieldErrors({}); }} autoComplete="current-password" invalid={Boolean(fieldErrors.password)} describedBy={fieldErrors.password ? 'tfa-regen-password-error' : 'tfa-regen-password-hint'} />
              </Field>
              {problem && <ProblemNotice problem={problem} />}
              <button type="submit" disabled={regenerate.isPending} aria-busy={regenerate.isPending} className={`${btnPrimary} w-full sm:w-auto`}>{regenerate.isPending ? <><Spinner />{t('Génération…')}</> : t('Générer de nouveaux codes')}</button>
            </form>
          </ManageRow>
          <ManageRow
            danger title={t('Désactivation')} text={t('Votre compte ne serait plus protégé que par son mot de passe.')} action={t('Désactiver')}
            open={panel === 'disable'} onToggle={() => { const open = panel === 'disable'; closePanel(); if (!open) setPanel('disable'); }}
          >
            <form onSubmit={submitDisable} noValidate className="max-w-sm space-y-4">
              <Field id="tfa-off-password" label={t('Votre mot de passe')} error={fieldErrors.password}>
                <PasswordInput id="tfa-off-password" value={password} onChange={(v) => { setPassword(v); setFieldErrors((e) => ({ ...e, password: undefined })); }} autoComplete="current-password" invalid={Boolean(fieldErrors.password)} describedBy={fieldErrors.password ? 'tfa-off-password-error' : undefined} />
              </Field>
              <Field id="tfa-off-code" label={t('Code de l’application, ou code de secours')} error={fieldErrors.code}>
                <input
                  id="tfa-off-code" name="one-time-code" autoComplete="one-time-code" autoCapitalize="none" spellCheck={false} value={secondCode}
                  onChange={(event) => { setSecondCode(event.target.value); setFieldErrors((e) => ({ ...e, code: undefined })); }}
                  {...described('tfa-off-code', fieldErrors.code)} className={`${inputClass({ invalid: Boolean(fieldErrors.code) })} !h-11 font-mono`}
                />
              </Field>
              {problem && <ProblemNotice problem={problem} />}
              <button type="submit" disabled={disable.isPending} aria-busy={disable.isPending} className={`${btnDanger} w-full sm:w-auto`}>{disable.isPending ? <><Spinner />{t('Désactivation…')}</> : t('Désactiver la double authentification')}</button>
            </form>
          </ManageRow>
        </div>
      </div>
    );
  } else if (mfaEnabled === undefined) {
    body = failed
      ? <Notice tone="rose" role="alert" title={t('Impossible de lire l’état de votre compte')} action={<button type="button" onClick={onRetry} className={btnSecondary}>{t('Réessayer')}</button>} />
      : <div role="status" aria-label={t('Chargement')} className="h-40 max-w-xl animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />;
  } else {
    body = (
      <div className={`max-w-xl space-y-6 ${rise}`}>
        <StateLine on={false} title={t('Non activée')} text={t('Votre compte n’est protégé que par son mot de passe. La double authentification est recommandée.')} />
        {flash && <Notice tone={flash.tone} role="status">{flash.text}</Notice>}
        <div>
          <p className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">{t('Ce qui va se passer')}</p>
          <ol className="mt-3 space-y-2.5">
            {[t('Vous scannez un code avec une application d’authentification sur votre téléphone.'), t('Vous saisissez le code à 6 chiffres qu’elle affiche.'), t('Humely vous remet des codes de secours, à conserver.')].map((line, index) => (
              <li key={line} className="flex items-start gap-3 text-[13.5px] leading-[22px] text-slate-600 dark:text-slate-400">
                <span aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">{index + 1}</span>{line}
              </li>
            ))}
          </ol>
        </div>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <button ref={startRef} id="tfa-start" type="button" onClick={() => { setProblem(null); start.mutate(); }} disabled={start.isPending} aria-busy={start.isPending} className={`${btnPrimary} w-full sm:w-auto`}>
              {start.isPending ? <><Spinner />{t('Préparation…')}</> : <><ShieldCheck size={16} aria-hidden />{t('Activer la double authentification')}</>}
            </button>
            <p className="text-[13px] text-slate-600 dark:text-slate-400">{t('Environ deux minutes. Rien n’est activé tant que le code n’est pas confirmé.')}</p>
          </div>
          {problem && <ProblemNotice problem={problem} title={t('La configuration n’a pas pu démarrer')} />}
        </div>
      </div>
    );
  }

  return (
    <SecuritySection
      id="double-authentification"
      title={t('Double authentification')}
      description={t('Elle ajoute une vérification à la connexion. Même si quelqu’un connaît votre mot de passe, il ne peut pas se connecter sans le code affiché par votre téléphone.')}
    >
      {body}
    </SecuritySection>
  );
}
