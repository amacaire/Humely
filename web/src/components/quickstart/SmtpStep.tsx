"use client";

import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, ExternalLink, Eye, EyeOff, Info, Loader2, Lock, MailCheck, Server } from 'lucide-react';
import { apiFetch, HttpError } from '../../lib/api';
import { useLocale, useT } from '../../lib/i18n';
import { isPresetServer, PROVIDERS, providerOf, smtpPhase, type Encryption, type ProviderId, type SmtpPhase, type TestStatus } from '../../lib/quickstart-smtp';
import { Field, inputClass } from '../ui/FormField';
import { ProviderLogo } from '../integrations/provider-logos';
import { btnPrimary, btnSecondary, described, EMAIL, linkClass, message, NoPermission, Notice, rise, StepHeader, GroupTitle } from './quickstart-ui';

export type SmtpConfig = { host: string; port: number; encryption: Encryption; username: string; fromEmail: string; fromName: string; hasPassword: boolean; lastTestStatus?: TestStatus; lastTestedAt?: string | null; lastTestError?: string | null } | null;
type SmtpField = 'host' | 'port' | 'username' | 'password' | 'fromEmail' | 'fromName';
type Draft = Partial<Record<'host' | 'port' | 'username' | 'fromEmail' | 'fromName', string>> & { encryption?: Encryption };

const GUIDES = {
  microsoft: 'https://learn.microsoft.com/fr-fr/microsoft-365/security/office-365-security/create-safe-sender-lists-in-office-365',
  google: 'https://support.google.com/a/answer/60751',
} as const;

/* ─── Provider choice ───────────────────────────────────────────────────────────────────────────────────────────────── */

function ProviderCards({ value, onChange }: { value: ProviderId | null; onChange: (id: ProviderId) => void }) {
  const t = useT();
  // A radio group: arrows move and select, Tab leaves it. With nothing chosen yet, the first one is the way in.
  const ids = PROVIDERS.map((p) => p.id);
  function onKeyDown(event: React.KeyboardEvent, i: number) {
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    const backward = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    if (!forward && !backward) return;
    event.preventDefault();
    const next = ids[(i + (forward ? 1 : ids.length - 1)) % ids.length];
    onChange(next);
    requestAnimationFrame(() => document.getElementById(`qs-provider-${next}`)?.focus());
  }
  return (
    <div role="radiogroup" aria-label={t('Votre messagerie')} className="grid gap-3 @lg:grid-cols-3">
      {PROVIDERS.map((p, i) => {
        const selected = value === p.id;
        return (
          <button
            key={p.id}
            id={`qs-provider-${p.id}`}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected || (value === null && i === 0) ? 0 : -1}
            onClick={() => onChange(p.id)}
            onKeyDown={(event) => onKeyDown(event, i)}
            className={`relative flex min-h-[64px] items-center gap-3 rounded-xl border px-4 text-left outline-none transition-[border-color,background-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 motion-reduce:transition-none @lg:min-h-[96px] @lg:flex-col @lg:items-start @lg:justify-center @lg:gap-2.5 dark:focus-visible:ring-offset-slate-900 ${selected ? 'border-violet-500 bg-violet-50/60 shadow-[0_0_0_1px_rgb(139_92_246)] dark:border-violet-400 dark:bg-violet-500/10 dark:shadow-[0_0_0_1px_rgb(167_139_250)]' : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600'}`}
          >
            {p.id === 'other' ? <Server size={24} aria-hidden className="text-slate-600 dark:text-slate-300" /> : <ProviderLogo provider={p.id} size={24} />}
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t(p.label)}</span>
            <span aria-hidden className={`absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full border transition-colors motion-reduce:transition-none ${selected ? 'border-violet-600 bg-violet-600 text-white dark:border-violet-400 dark:bg-violet-500' : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900'}`}>{selected && <Check size={12} strokeWidth={3} />}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ─── The two stages: save, then verify ─────────────────────────────────────────────────────────────────────────────── */

function Tracker({ phase }: { phase: SmtpPhase }) {
  const t = useT();
  const savedStage = phase === 'untested' || phase === 'testing' || phase === 'verified' || phase === 'failed';
  const stages = [
    { label: t('Enregistrer les paramètres'), state: phase === 'saving' ? 'busy' : savedStage ? 'done' : 'current' },
    { label: t('Vérifier la connexion'), state: phase === 'verified' ? 'done' : phase === 'testing' ? 'busy' : phase === 'failed' ? 'failed' : phase === 'untested' ? 'current' : 'later' },
  ] as const;
  return (
    <ol className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px]" aria-label={t('Les deux étapes de cette configuration')}>
      {stages.map((s, i) => (
        <li key={s.label} className="flex items-center gap-2">
          <span aria-hidden className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${s.state === 'done' ? 'bg-emerald-600 text-white' : s.state === 'failed' ? 'bg-rose-600 text-white' : s.state === 'current' || s.state === 'busy' ? 'bg-violet-600 text-white' : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}`}>
            {s.state === 'done' ? <Check size={12} strokeWidth={3} /> : s.state === 'busy' ? <Loader2 size={11} className="motion-safe:animate-spin" /> : s.state === 'failed' ? '!' : i + 1}
          </span>
          <span className={s.state === 'later' ? 'text-slate-600 dark:text-slate-400' : 'font-medium text-slate-900 dark:text-slate-100'}>
            {s.label}
            <span className="sr-only">{' — '}{s.state === 'done' ? t('fait') : s.state === 'busy' ? t('en cours') : s.state === 'failed' ? t('échec') : s.state === 'current' ? t('à faire maintenant') : t('ensuite')}</span>
          </span>
          {i === 0 && <span aria-hidden className="hidden h-px w-6 bg-slate-300 sm:block dark:bg-slate-600" />}
        </li>
      ))}
    </ol>
  );
}

/* ─── The step ──────────────────────────────────────────────────────────────────────────────────────────────────────── */

export function SmtpStep({ index, config, loading, canView, canEdit, canTest }: { index: number; config: SmtpConfig | undefined; loading: boolean; canView: boolean; canEdit: boolean; canTest: boolean }) {
  const t = useT();
  const locale = useLocale();
  const queryClient = useQueryClient();
  // Edits on top of the saved configuration: absent means "as saved", so a refetch never overwrites what is being typed.
  const [draft, setDraft] = useState<Draft>({});
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [provider, setProvider] = useState<ProviderId | null>(null);
  const [serverOpen, setServerOpen] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<SmtpField, string>>>({});
  const [savedNow, setSavedNow] = useState(false);

  const v = {
    host: draft.host ?? config?.host ?? '',
    port: draft.port ?? String(config?.port ?? 587),
    encryption: draft.encryption ?? config?.encryption ?? 'STARTTLS',
    username: draft.username ?? config?.username ?? '',
    fromEmail: draft.fromEmail ?? config?.fromEmail ?? '',
    fromName: draft.fromName ?? config?.fromName ?? '',
  };
  const dirty = Object.keys(draft).length > 0 || password !== '';
  const currentProvider: ProviderId | null = provider ?? providerOf(v.host);
  const providerNote = PROVIDERS.find((p) => p.id === currentProvider)?.note;
  const folded = isPresetServer(currentProvider, v) && !serverOpen && !errors.host && !errors.port;

  const save = useMutation({
    mutationFn: () => apiFetch('/settings/smtp', { method: 'PUT', body: JSON.stringify({ host: v.host.trim(), port: Number(v.port), encryption: v.encryption, username: v.username.trim(), fromEmail: v.fromEmail.trim(), fromName: v.fromName.trim(), password: password || undefined }) }),
    onSuccess: async () => {
      await queryClient.refetchQueries({ queryKey: ['smtp-config'] });
      setDraft({}); setPassword(''); setShowPassword(false); setSavedNow(true);
      test.reset();
      // The next thing to do is the check: put it under the keys.
      setTimeout(() => document.getElementById('qs-smtp-test')?.focus(), 80);
    },
    onError: (cause) => { if (cause instanceof HttpError && cause.fields) setErrors(cause.fields); },
  });

  const test = useMutation({
    mutationFn: () => apiFetch<{ success: boolean; error?: string }>('/settings/smtp/test-connection', { method: 'POST' }),
    onSettled: () => { void queryClient.invalidateQueries({ queryKey: ['smtp-config'] }); },
  });

  const edit = (field: Exclude<SmtpField, 'password'>) => (value: string) => {
    setDraft((d) => ({ ...d, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
    setSavedNow(false);
  };

  function chooseProvider(id: ProviderId) {
    setProvider(id);
    setSavedNow(false);
    const preset = PROVIDERS.find((p) => p.id === id)!;
    if (preset.host) {
      setDraft((d) => ({ ...d, host: preset.host, port: String(preset.port), encryption: preset.encryption }));
      setErrors((e) => ({ ...e, host: undefined, port: undefined }));
      setServerOpen(false);
    } else {
      setServerOpen(true);
      requestAnimationFrame(() => document.getElementById('qs-smtp-host')?.focus());
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (save.isPending) return;
    // What UpsertSmtpConfigDto refuses, said field by field before sending.
    const found: typeof errors = {};
    if (!v.host.trim()) found.host = t('Indiquez l’adresse du serveur.');
    const port = Number(v.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) found.port = t('Entre 1 et 65535.');
    if (!v.username.trim()) found.username = t('Indiquez l’identifiant de connexion.');
    if (!config?.hasPassword && !password) found.password = t('Indiquez le mot de passe.');
    if (!v.fromName.trim()) found.fromName = t('Indiquez le nom affiché.');
    if (!EMAIL.test(v.fromEmail.trim())) found.fromEmail = t('Indiquez une adresse e-mail valide.');
    setErrors(found);
    const first = (['host', 'port', 'username', 'password', 'fromName', 'fromEmail'] as const).find((f) => found[f]);
    if (first) {
      // A folded server part opens when the problem is in it, so the field the message talks about is there.
      if (first === 'host' || first === 'port') setServerOpen(true);
      requestAnimationFrame(() => document.getElementById(`qs-smtp-${first}`)?.focus());
      return;
    }
    save.mutate();
  }

  const saveError = save.isError && !(save.error instanceof HttpError && save.error.fields) ? message(save.error, t('L’enregistrement n’a pas abouti. Réessayez.')) : null;

  // The latest known test: the one just run, else the one recorded with the saved configuration.
  const testStatus: TestStatus | undefined = test.data ? (test.data.success ? 'SUCCESS' : 'FAILED') : config?.lastTestStatus;
  const testError = test.data ? test.data.error : config?.lastTestError;
  const phase = smtpPhase({ saved: Boolean(config), dirty, saving: save.isPending, testing: test.isPending, lastTestStatus: test.isError ? undefined : testStatus });
  const testedAt = !test.data && config?.lastTestedAt ? new Date(config.lastTestedAt).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' }) : null;

  const header = (
    <StepHeader index={index} weight="essential" title={t('Choisissez le serveur d’envoi')}>
      {t('Vos simulations et vos invitations aux formations partent depuis la messagerie de votre organisation. Sans serveur enregistré, aucune campagne ne peut être lancée.')}
    </StepHeader>
  );

  if (!canView) return <section aria-labelledby={`quickstart-heading-${index}`}>{header}<NoPermission>{t('Votre rôle ne permet pas de voir la configuration d’envoi.')}</NoPermission></section>;

  return (
    <section aria-labelledby={`quickstart-heading-${index}`}>
      {header}
      {loading ? (
        <div className="h-72 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" role="status"><span className="sr-only">{t('Chargement de la configuration…')}</span></div>
      ) : !canEdit ? (
        <div className="space-y-3">
          {config ? <Notice tone="slate" title={t('Serveur enregistré')}>{config.host} · {t('expéditeur')} {config.fromName} &lt;{config.fromEmail}&gt;</Notice> : null}
          <NoPermission>{t('Votre rôle ne permet pas de modifier le serveur d’envoi.')}</NoPermission>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-8">
          <div>
            <GroupTitle>{t('Votre messagerie')}</GroupTitle>
            <ProviderCards value={currentProvider} onChange={chooseProvider} />
            {providerNote && currentProvider && <p className={`mt-3 flex items-start gap-2 text-[13px] leading-5 text-slate-600 dark:text-slate-400 ${rise}`}><Info size={15} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-300" />{t(providerNote)}</p>}
          </div>

          {currentProvider === null ? (
            <p className="rounded-xl border border-dashed border-slate-300 px-4 py-5 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-400">{t('Choisissez votre messagerie : les réglages du serveur se remplissent tout seuls pour Microsoft 365 et Google Workspace.')}</p>
          ) : (
            <div className={`space-y-8 ${rise}`}>
              <fieldset>
                <legend className="sr-only">{t('Serveur')}</legend>
                <GroupTitle number={1} aside={folded ? undefined : t('Fournis par votre messagerie')}>{t('Serveur')}</GroupTitle>
                {folded ? (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/50">
                    <p className="min-w-0 flex-1 text-sm text-slate-800 dark:text-slate-200"><span className="font-mono text-[13px]">{v.host}</span><span className="text-slate-600 dark:text-slate-400"> · {t('port')} {v.port} · {v.encryption === 'NONE' ? t('Aucun') : v.encryption}</span></p>
                    <span className="text-xs text-slate-600 dark:text-slate-400">{t('Rempli automatiquement')}</span>
                    <button type="button" onClick={() => setServerOpen(true)} aria-expanded={false} className={`min-h-11 text-sm ${linkClass}`}>{t('Modifier')}</button>
                  </div>
                ) : (
                  <div className="grid gap-4 @lg:grid-cols-[minmax(0,1fr)_6.5rem_9rem]">
                    <Field id="qs-smtp-host" label={t('Adresse du serveur')} error={errors.host}><input id="qs-smtp-host" maxLength={255} className={inputClass({ invalid: Boolean(errors.host) })} value={v.host} onChange={(e) => { edit('host')(e.target.value); setProvider(providerOf(e.target.value) ?? 'other'); }} placeholder={t('smtp.exemple.fr')} autoComplete="off" autoCapitalize="none" spellCheck={false} {...described('qs-smtp-host', errors.host)} /></Field>
                    <Field id="qs-smtp-port" label={t('Port')} error={errors.port}><input id="qs-smtp-port" inputMode="numeric" className={inputClass({ invalid: Boolean(errors.port) })} value={v.port} onChange={(e) => edit('port')(e.target.value.replace(/\D/g, ''))} {...described('qs-smtp-port', errors.port)} /></Field>
                    <Field id="qs-smtp-encryption" label={t('Chiffrement')}>
                      <select id="qs-smtp-encryption" className={inputClass()} value={v.encryption} onChange={(e) => { setDraft((d) => ({ ...d, encryption: e.target.value as Encryption })); setSavedNow(false); }}>
                        <option value="STARTTLS">STARTTLS</option>
                        <option value="TLS">TLS (SSL)</option>
                        <option value="NONE">{t('Aucun')}</option>
                      </select>
                    </Field>
                  </div>
                )}
              </fieldset>

              <fieldset>
                <legend className="sr-only">{t('Connexion')}</legend>
                <GroupTitle number={2} aside={t('Pour vous connecter au serveur')}>{t('Connexion')}</GroupTitle>
                <div className="grid gap-4 @lg:grid-cols-2">
                  <Field id="qs-smtp-username" label={t('Identifiant')} hint={currentProvider === 'other' ? t('Souvent l’adresse de la boîte d’envoi.') : t('L’adresse e-mail complète de la boîte d’envoi.')} error={errors.username}><input id="qs-smtp-username" maxLength={255} className={inputClass({ invalid: Boolean(errors.username) })} value={v.username} onChange={(e) => edit('username')(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} {...described('qs-smtp-username', errors.username, true)} /></Field>
                  <div>
                    <div className="mb-1.5 flex items-baseline justify-between gap-3">
                      <label htmlFor="qs-smtp-password" className="text-[13px] font-medium text-slate-700 dark:text-slate-200">{t('Mot de passe')}</label>
                      {config?.hasPassword && <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 dark:text-emerald-300"><Lock size={11} aria-hidden />{t('Déjà enregistré')}</span>}
                    </div>
                    <div className="relative">
                      <input id="qs-smtp-password" type={showPassword ? 'text' : 'password'} className={`${inputClass({ invalid: Boolean(errors.password) })} pr-11`} value={password} onChange={(e) => { setPassword(e.target.value); if (errors.password) setErrors((x) => ({ ...x, password: undefined })); setSavedNow(false); }} autoComplete="new-password" autoCapitalize="none" spellCheck={false} placeholder={config?.hasPassword ? t('Laisser vide pour le conserver') : undefined} {...described('qs-smtp-password', errors.password, true)} />
                      <button type="button" onClick={() => setShowPassword((s) => !s)} aria-pressed={showPassword} aria-label={showPassword ? t('Masquer le mot de passe saisi') : t('Afficher le mot de passe saisi')} className="absolute right-0.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-400 dark:hover:text-white">{showPassword ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}</button>
                    </div>
                    {errors.password ? <p id="qs-smtp-password-error" role="alert" className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{errors.password}</p>
                      : <p id="qs-smtp-password-hint" className="mt-1.5 text-xs leading-5 text-slate-600 dark:text-slate-400">{config?.hasPassword ? t('Vous n’avez pas à le ressaisir : laissez ce champ vide pour garder le mot de passe enregistré.') : t('Stocké chiffré, jamais réaffiché.')}</p>}
                  </div>
                </div>
              </fieldset>

              <fieldset>
                <legend className="sr-only">{t('Expéditeur')}</legend>
                <GroupTitle number={3} aside={t('Ce que verront vos collaborateurs')}>{t('Expéditeur')}</GroupTitle>
                <div className="grid gap-4 @lg:grid-cols-2">
                  <Field id="qs-smtp-fromName" label={t('Nom affiché')} error={errors.fromName}><input id="qs-smtp-fromName" maxLength={255} className={inputClass({ invalid: Boolean(errors.fromName) })} value={v.fromName} onChange={(e) => edit('fromName')(e.target.value)} placeholder={t('Service informatique')} autoComplete="off" {...described('qs-smtp-fromName', errors.fromName)} /></Field>
                  <Field id="qs-smtp-fromEmail" label={t('Adresse d’expédition')} error={errors.fromEmail}><input id="qs-smtp-fromEmail" maxLength={255} type="email" inputMode="email" className={inputClass({ invalid: Boolean(errors.fromEmail) })} value={v.fromEmail} onChange={(e) => edit('fromEmail')(e.target.value)} placeholder={t('securite@entreprise.com')} autoComplete="off" autoCapitalize="none" spellCheck={false} {...described('qs-smtp-fromEmail', errors.fromEmail)} /></Field>
                </div>
                <p className="mt-3 flex items-center gap-2 text-[13px] text-slate-600 dark:text-slate-400"><span className="shrink-0">{t('Dans la boîte de réception :')}</span><span className="min-w-0 truncate rounded-md bg-slate-100 px-2 py-1 font-medium text-slate-800 dark:bg-slate-800 dark:text-slate-100">{v.fromName.trim() || t('Nom affiché')} <span className="font-normal text-slate-600 dark:text-slate-400">&lt;{v.fromEmail.trim() || t('adresse')}&gt;</span></span></p>
              </fieldset>

              {saveError && <Notice tone="rose" role="alert" title={t('L’enregistrement n’a pas abouti')}>{saveError}</Notice>}

              {/* Saving and verifying are two different things, said as two stages with the real state of each. */}
              <div className="space-y-4 border-t border-slate-200 pt-6 dark:border-slate-800">
                <Tracker phase={phase} />
                <div className="flex flex-wrap items-center gap-3">
                  <button type="submit" disabled={save.isPending || (Boolean(config) && !dirty)} aria-busy={save.isPending} className={phase === 'unsaved' || phase === 'saving' ? btnPrimary : btnSecondary}>
                    {save.isPending ? <><Loader2 size={15} aria-hidden className="motion-safe:animate-spin" />{t('Enregistrement…')}</> : config && !dirty ? <><Check size={15} aria-hidden />{t('Paramètres enregistrés')}</> : config ? t('Enregistrer les modifications') : t('Enregistrer le serveur')}
                  </button>
                  {canTest && (
                    <button id="qs-smtp-test" type="button" onClick={() => test.mutate()} disabled={phase === 'unsaved' || phase === 'saving' || test.isPending} aria-busy={test.isPending} aria-describedby={phase === 'unsaved' ? 'qs-smtp-test-why' : undefined} className={phase === 'untested' || phase === 'testing' || phase === 'failed' ? btnPrimary : btnSecondary}>
                      {test.isPending ? <><Loader2 size={15} aria-hidden className="motion-safe:animate-spin" />{t('Test en cours…')}</> : phase === 'verified' ? t('Tester à nouveau') : t('Tester la connexion')}
                    </button>
                  )}
                </div>
                {canTest && phase === 'unsaved' && <p id="qs-smtp-test-why" className="text-xs text-slate-600 dark:text-slate-400">{config && dirty ? t('Vous avez des modifications non enregistrées. Le test porte sur la configuration enregistrée : enregistrez d’abord.') : t('Le test se lance une fois le serveur enregistré.')}</p>}

                <div aria-live="polite" className="space-y-3 empty:hidden">
                  {phase === 'testing' && <p role="status" className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300"><Loader2 size={16} aria-hidden className="motion-safe:animate-spin" />{t('Connexion au serveur en cours… (jusqu’à 10 secondes)')}</p>}
                  {phase === 'untested' && !test.isError && <Notice tone="violet" title={savedNow ? t('Paramètres enregistrés, pas encore vérifiés') : t('Paramètres enregistrés, connexion pas encore vérifiée')}>{canTest ? t('Enregistrer ne prouve pas que le serveur accepte vos identifiants. Testez la connexion pour le savoir.') : t('Un membre autorisé doit encore tester la connexion.')}</Notice>}
                  {phase === 'verified' && <Notice tone="emerald" role="status" title={t('Connexion vérifiée')}>{t('Le serveur accepte vos identifiants.')}{testedAt ? ` ${t('Dernier test : {date}.', { date: testedAt })}` : ''}</Notice>}
                  {test.isError && !test.isPending && <Notice tone="rose" role="alert" title={t('Le test n’a pas pu être lancé')}>{message(test.error, t('Réessayez dans un instant.'))}</Notice>}
                  {phase === 'failed' && !test.isError && (
                    <Notice tone="rose" role="alert" title={t('La connexion a échoué')}>
                      {testError ? <p>{testError}</p> : null}
                      <p className={testError ? 'mt-1' : ''}>{t('Points à contrôler : l’adresse du serveur, le port, le chiffrement, l’identifiant et le mot de passe.')}{providerNote && currentProvider !== 'other' ? ` ${t('Souvent : {note}', { note: t(providerNote) })}` : ''}</p>
                    </Notice>
                  )}
                  {phase === 'unsaved' && config && dirty && !save.isPending && <Notice tone="slate" title={t('Modifications non enregistrées')}>{t('Enregistrez-les, puis testez à nouveau la connexion.')}</Notice>}
                </div>
              </div>
            </div>
          )}
        </form>
      )}

      {/* A verified connection is not a guarantee of delivery: that part is done in the mailbox's own settings, said apart. */}
      <aside className="mt-10 rounded-2xl bg-slate-50 p-5 dark:bg-slate-800/40" aria-labelledby="qs-delivery-title">
        <div className="flex items-start gap-3">
          <MailCheck size={20} aria-hidden className="mt-0.5 shrink-0 text-slate-600 dark:text-slate-300" />
          <div className="min-w-0">
            <h4 id="qs-delivery-title" className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Connexion et réception : deux choses différentes')}</h4>
            <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Une connexion vérifiée prouve que Humely peut utiliser votre serveur. Elle ne garantit pas que chaque simulation arrivera en boîte de réception : tant que l’adresse d’envoi n’est pas autorisée dans votre messagerie, certains messages peuvent finir en courrier indésirable.')}</p>
            <p className="mt-3 text-[13px] font-medium text-slate-800 dark:text-slate-200">{t('Autorisez l’adresse d’envoi dans votre messagerie :')}</p>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
              <a href={GUIDES.microsoft} target="_blank" rel="noreferrer" className={`inline-flex min-h-11 items-center gap-1.5 text-sm ${linkClass}`}>{t('guide Microsoft 365')}<ExternalLink size={13} aria-hidden /><span className="sr-only">{t('(s’ouvre dans un nouvel onglet)')}</span></a>
              <a href={GUIDES.google} target="_blank" rel="noreferrer" className={`inline-flex min-h-11 items-center gap-1.5 text-sm ${linkClass}`}>{t('guide Google Workspace')}<ExternalLink size={13} aria-hidden /><span className="sr-only">{t('(s’ouvre dans un nouvel onglet)')}</span></a>
            </div>
          </div>
        </div>
      </aside>
    </section>
  );
}
