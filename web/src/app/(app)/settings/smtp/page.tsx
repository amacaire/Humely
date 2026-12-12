"use client";

import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Info, KeyRound, Loader2, Lock, Send, ShieldCheck, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { apiFetchNullable } from '../../../../lib/api-nullable';
import { useAuth } from '../../../../lib/auth-context';
import { EMAIL_DOMAIN_KEY, fetchEmailDomain } from '../../../../lib/email-domain';
import { useLocale, useT } from '../../../../lib/i18n';
import { senderCheck } from '../../../../lib/sending-domain';
import { PROVIDER_PRESETS, changedFields, failureAdvice, portAfterEncryption, portGuidance, providerHint, smtpState, type Encryption, type TestStatus } from '../../../../lib/smtp-guidance';
import { useToast } from '../../../../lib/toast-context';
import { SaveBar } from '../../../../components/settings/SaveBar';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { Field, inputClass } from '../../../../components/ui/FormField';
import { focusRing, primaryButton, quietButton, textButton } from '../../../../components/ui/button-styles';
import { FormBlock, FormPanel } from '../../../../components/simulations/FormBlocks';
import { InboxPreview } from '../../../../components/simulations/InboxPreview';
import { StatusPanel } from '../../../../components/simulations/StatusPanel';

type SmtpConfig = {
  host: string; port: number; encryption: Encryption; username: string; fromEmail: string; fromName: string; hasPassword: boolean;
  lastTestStatus: TestStatus; lastTestedAt: string | null; lastTestError: string | null;
} | null;
type TestResult = { success: boolean; error?: string; kind: 'connection' | 'email'; to?: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ENCRYPTIONS: Array<{ value: Encryption; label: string; sub: string }> = [
  { value: 'STARTTLS', label: 'STARTTLS', sub: 'Port 587 · recommandé' },
  { value: 'TLS', label: 'TLS', sub: 'Port 465' },
  { value: 'NONE', label: 'Aucun', sub: 'Déconseillé' },
];

/** Configuration › Simulations › Serveur d'envoi: the mail server the simulations leave from, as one configuration — server, connection, sender — then its test. */
export default function SmtpSettingsPage() {
  const t = useT();
  const { isLoading, isError, data: config, refetch } = useQuery<SmtpConfig>({ queryKey: ['smtp-config'], queryFn: () => apiFetchNullable<NonNullable<SmtpConfig>>('/settings/smtp') });
  if (isLoading) return <div role="status" className="h-72 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">{t('Chargement…')}</span></div>;
  if (isError) return <p role="alert" className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800 dark:bg-rose-950/30 dark:text-rose-300">{t('Impossible de charger la configuration d’envoi.')} <button type="button" onClick={() => void refetch()} className="font-semibold underline">{t('Réessayer')}</button></p>;
  // Keyed on nothing: a save-triggered refetch must not wipe what is being typed.
  return <SmtpForm config={config ?? null} />;
}

function SmtpForm({ config }: { config: SmtpConfig }) {
  const t = useT();
  const locale = useLocale();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const canManage = hasPermission('smtp.edit');
  const canTest = hasPermission('smtp.test');
  const canSendTest = hasPermission('smtp.send_test');
  const queryClient = useQueryClient();
  const { data: emailDomain } = useQuery({ queryKey: EMAIL_DOMAIN_KEY, queryFn: fetchEmailDomain, enabled: hasPermission('organization.settings.manage'), retry: false, staleTime: 60_000 });

  // The form is STAGED: nothing is sent until "Enregistrer".
  const [host, setHost] = useState(config?.host ?? '');
  const [port, setPort] = useState(String(config?.port ?? 587));
  const [encryption, setEncryption] = useState<Encryption>(config?.encryption ?? 'STARTTLS');
  const [username, setUsername] = useState(config?.username ?? '');
  const [password, setPassword] = useState('');
  const [replacing, setReplacing] = useState(false);
  const [fromEmail, setFromEmail] = useState(config?.fromEmail ?? '');
  const [fromName, setFromName] = useState(config?.fromName ?? '');
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [confirming, setConfirming] = useState(false);
  const touch = (key: string) => setTouched((s) => (s[key] ? s : { ...s, [key]: true }));

  const portNumber = Number(port);
  const passwordShown = !config || replacing;
  const draft = { host, port: portNumber, encryption, username, fromEmail, fromName, passwordTyped: password !== '' };
  const changed = config ? changedFields(config, draft) : [];
  const dirty = config ? changed.length > 0 : Boolean(host.trim() || username.trim() || fromEmail.trim() || fromName.trim() || password);

  const errors = {
    host: !host.trim() ? t('L’hôte est obligatoire.') : null,
    port: !Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535 ? t('Saisissez un port entre 1 et 65535.') : null,
    username: !username.trim() ? t('Le nom d’utilisateur est obligatoire.') : null,
    password: !config && !password ? t('Le mot de passe est obligatoire à la première configuration.') : null,
    fromEmail: !fromEmail.trim() ? t('L’adresse d’expédition est obligatoire.') : !EMAIL.test(fromEmail.trim()) ? t('Adresse e-mail invalide.') : null,
    fromName: !fromName.trim() ? t('Le nom de l’expéditeur est obligatoire.') : null,
  };
  const firstError = Object.values(errors).find(Boolean) ?? null;
  const shown = (key: keyof typeof errors) => (touched[key] ? errors[key] : null);
  const describe = (id: string, key: keyof typeof errors, hint?: boolean) => (shown(key) ? `${id}-error` : hint ? `${id}-hint` : undefined);

  const saveMutation = useMutation({
    mutationFn: () => apiFetch('/settings/smtp', { method: 'PUT', body: JSON.stringify({ host, port: portNumber, encryption, username, password: password || undefined, fromEmail, fromName }) }),
    onSuccess: async () => {
      setPassword(''); setReplacing(false); setTestResult(null); setTouched({});
      // Explicit refetch (not just invalidate) so the confirmation the user sees is genuinely a fresh read-back from the database, not an optimistic assumption.
      await queryClient.refetchQueries({ queryKey: ['smtp-config'] });
      void queryClient.invalidateQueries({ queryKey: ['onboarding'] });
      toast.success(t('Configuration enregistrée. Testez la connexion avant le prochain envoi.'));
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible')),
  });

  const testConnection = useMutation({
    mutationFn: () => apiFetch<{ success: boolean; error?: string }>('/settings/smtp/test-connection', { method: 'POST' }),
    onMutate: () => setTestResult(null),
    onSuccess: async (result) => { setTestResult({ ...result, kind: 'connection' }); await queryClient.refetchQueries({ queryKey: ['smtp-config'] }); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Test de connexion impossible')),
  });
  const testEmail = useMutation({
    mutationFn: () => apiFetch<{ success: boolean; error?: string }>('/settings/smtp/test-email', { method: 'POST', body: JSON.stringify({ to: testEmailTo }) }),
    onMutate: () => setTestResult(null),
    onSuccess: async (result) => { setTestResult({ ...result, kind: 'email', to: testEmailTo }); await queryClient.refetchQueries({ queryKey: ['smtp-config'] }); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Échec de l’envoi de l’e-mail de test')),
  });
  const testing = testConnection.isPending || testEmail.isPending;

  const submit = () => {
    setTouched({ host: true, port: true, username: true, password: true, fromEmail: true, fromName: true });
    if (firstError) return;
    // A server that already works is being replaced: say what that means before it happens.
    if (config) setConfirming(true); else saveMutation.mutate();
  };
  const reset = () => {
    setHost(config?.host ?? ''); setPort(String(config?.port ?? 587)); setEncryption(config?.encryption ?? 'STARTTLS'); setUsername(config?.username ?? '');
    setPassword(''); setReplacing(false); setFromEmail(config?.fromEmail ?? ''); setFromName(config?.fromName ?? ''); setTouched({});
  };
  const chooseEncryption = (next: Encryption) => { setPort(String(portAfterEncryption(portNumber, encryption, next))); setEncryption(next); };
  const preset = (p: (typeof PROVIDER_PRESETS)[number]) => { setHost(p.host); setPort(String(p.port)); setEncryption(p.encryption); };

  const state = smtpState(config, testing);
  const testedAt = config?.lastTestedAt ? new Date(config.lastTestedAt).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' }) : null;
  const testsBlocked = !config || dirty;
  const guidance = Number.isInteger(portNumber) && portNumber > 0 ? portGuidance(portNumber, encryption) : null;
  const hint = providerHint(host);
  const domainCheck = senderCheck(fromEmail, emailDomain);
  const failureText = testResult && !testResult.success ? (testResult.error ?? '') : config?.lastTestStatus === 'FAILED' ? config.lastTestError ?? '' : '';

  const title = { none: t('Aucun serveur d’envoi configuré'), untested: t('Configuration enregistrée, pas encore testée'), testing: t('Test en cours…'), ok: t('Serveur d’envoi prêt'), failed: t('Le dernier test a échoué') }[state.key];
  const detail = {
    none: t('Sans serveur d’envoi, aucune simulation ne peut partir : renseignez-le ci-dessous, puis testez-le.'),
    untested: t('Testez la connexion avant de lancer une simulation : un enregistrement remet toujours le test à zéro.'),
    testing: t('Humely contacte votre serveur avec la configuration enregistrée.'),
    ok: testedAt ? t('Dernier test réussi le {date}.', { date: testedAt }) : t('Dernier test : réussi.'),
    failed: failureText || t('Erreur inconnue.'),
  }[state.key];

  return (
    <div className="space-y-6">
      <StatusPanel
        tone={state.tone}
        title={title}
        detail={<>{detail}{dirty && config && <span className="mt-1 block font-medium text-amber-800 dark:text-amber-300">{t('Vous avez des modifications non enregistrées : cet état concerne la configuration enregistrée.')}</span>}</>}
        action={config && canTest && state.key !== 'testing' && state.key !== 'ok' && !dirty ? <button type="button" onClick={() => testConnection.mutate()} className={primaryButton}>{state.key === 'failed' ? t('Relancer le test') : t('Tester la connexion')}</button> : undefined}
      />

      <FormPanel>
        <FormBlock id="smtp-server" title={t('Serveur')} description={t('Le serveur d’e-mail depuis lequel partent vos simulations : elles arrivent comme un vrai message.')}
          aside={canManage ? (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('Remplir avec un fournisseur courant')}>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{t('Remplir avec')}</span>
              {PROVIDER_PRESETS.map((p) => <button key={p.id} type="button" onClick={() => preset(p)} className={`min-h-9 rounded-full border border-slate-200 px-3.5 text-[13px] font-semibold text-slate-800 hover:border-violet-300 hover:text-violet-700 dark:border-slate-700 dark:text-slate-200 ${focusRing}`}>{t(p.label)}</button>)}
            </div>
          ) : undefined}>
          <div className="space-y-5">
            <div id="smtp-host">
              <Field id="smtp-host-input" label={t('Hôte SMTP')} error={shown('host')} hint={t('L’adresse du serveur, fournie par votre service informatique ou votre fournisseur de messagerie.')}>
                <input id="smtp-host-input" maxLength={255} value={host} onChange={(e) => setHost(e.target.value)} onBlur={() => touch('host')} disabled={!canManage} autoComplete="off" spellCheck={false} placeholder={t('smtp.exemple.fr')} aria-invalid={Boolean(shown('host'))} aria-describedby={describe('smtp-host-input', 'host', true)} className={`${inputClass({ invalid: Boolean(shown('host')) })} max-w-md`} />
              </Field>
            </div>
            <div id="smtp-port" className="grid gap-5 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
              <Field id="smtp-port-input" label={t('Port')} error={shown('port')}>
                <input id="smtp-port-input" type="number" inputMode="numeric" min={1} max={65535} value={port} onChange={(e) => setPort(e.target.value)} onBlur={() => touch('port')} disabled={!canManage} aria-invalid={Boolean(shown('port'))} aria-describedby={describe('smtp-port-input', 'port')} className={inputClass({ invalid: Boolean(shown('port')) })} />
              </Field>
              <fieldset disabled={!canManage} className="min-w-0">
                <legend className="mb-1.5 text-[13px] font-medium text-slate-700 dark:text-slate-200">{t('Chiffrement')}</legend>
                <div role="radiogroup" aria-label={t('Chiffrement')} className="grid grid-cols-3 gap-2">
                  {ENCRYPTIONS.map((option) => (
                    <label key={option.value} className={`relative flex min-h-[3.25rem] cursor-pointer flex-col justify-center rounded-xl border px-3 text-left has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400 ${encryption === option.value ? 'border-violet-500 bg-violet-50/60 ring-1 ring-violet-500 dark:bg-violet-500/10' : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900'}`}>
                      <input type="radio" name="smtp-encryption" value={option.value} checked={encryption === option.value} onChange={() => chooseEncryption(option.value)} className="sr-only" />
                      <span className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t(option.label)}</span>
                      <span className="text-xs text-slate-600 dark:text-slate-400">{t(option.sub)}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
            {guidance && (
              <p role="status" className={`flex items-start gap-2 text-sm leading-6 ${guidance.level === 'warn' ? 'text-amber-800 dark:text-amber-300' : guidance.level === 'ok' ? 'text-emerald-800 dark:text-emerald-300' : 'text-slate-700 dark:text-slate-300'}`}>
                {guidance.level === 'warn' ? <AlertTriangle size={16} aria-hidden className="mt-1 shrink-0" /> : guidance.level === 'ok' ? <CheckCircle2 size={16} aria-hidden className="mt-1 shrink-0" /> : <Info size={16} aria-hidden className="mt-1 shrink-0" />}{guidance.message}
              </p>
            )}
          </div>
        </FormBlock>

        <FormBlock id="smtp-credentials" title={t('Connexion')} description={t('Le compte avec lequel Humely s’authentifie auprès du serveur.')}>
          <div className="space-y-5">
            <Field id="smtp-username" label={t('Nom d’utilisateur')} error={shown('username')} hint={t('Souvent l’adresse e-mail complète du compte.')}>
              <input id="smtp-username" maxLength={255} value={username} onChange={(e) => setUsername(e.target.value)} onBlur={() => touch('username')} disabled={!canManage} autoComplete="off" spellCheck={false} aria-invalid={Boolean(shown('username'))} aria-describedby={describe('smtp-username', 'username', true)} className={`${inputClass({ invalid: Boolean(shown('username')) })} max-w-md`} />
            </Field>
            {passwordShown ? (
              <Field id="smtp-password" label={t('Mot de passe')} error={shown('password')} hint={config ? t('Laissez vide pour conserver le mot de passe enregistré.') : t('Saisi une fois, puis chiffré : il ne sera plus jamais affiché.')}>
                <div className="flex max-w-md items-center gap-2">
                  <input id="smtp-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} onBlur={() => touch('password')} disabled={!canManage} autoComplete="new-password" aria-invalid={Boolean(shown('password'))} aria-describedby={describe('smtp-password', 'password', true)} className={inputClass({ invalid: Boolean(shown('password')) })} />
                  {config && <button type="button" onClick={() => { setReplacing(false); setPassword(''); }} className={`${textButton} shrink-0`}>{t('Conserver l’actuel')}</button>}
                </div>
              </Field>
            ) : (
              <div>
                <p className="mb-1.5 text-[13px] font-medium text-slate-700 dark:text-slate-200">{t('Mot de passe')}</p>
                <div className="flex max-w-md items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 dark:border-slate-700 dark:bg-slate-800/50">
                  <span className="flex min-w-0 items-center gap-2 text-sm text-slate-800 dark:text-slate-200"><KeyRound size={16} aria-hidden className="shrink-0 text-slate-600 dark:text-slate-300" />{t('Un mot de passe est enregistré')}</span>
                  {canManage && <button type="button" onClick={() => setReplacing(true)} className={`${textButton} -mr-2 shrink-0`}>{t('Remplacer')}</button>}
                </div>
                <p className="mt-1.5 text-xs leading-5 text-slate-600 dark:text-slate-400">{t('Il n’est jamais réaffiché : pour le changer, saisissez-en un nouveau.')}</p>
              </div>
            )}
            {hint && <p className="flex items-start gap-2 text-sm leading-6 text-slate-700 dark:text-slate-300"><Info size={16} aria-hidden className="mt-1 shrink-0 text-slate-500 dark:text-slate-400" />{hint}</p>}
            <p className="flex items-start gap-2 text-[13px] leading-5 text-slate-600 dark:text-slate-400"><Lock size={14} aria-hidden className="mt-0.5 shrink-0" />{t('Réservé aux campagnes de simulation autorisées. Le mot de passe est chiffré au repos et n’est jamais réaffiché en clair après enregistrement.')}</p>
          </div>
        </FormBlock>

        <FormBlock id="smtp-sender" title={t('Expéditeur')} description={t('Ce que lit la personne qui reçoit la simulation.')}>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-2">
            <div className="space-y-5">
              <Field id="smtp-from-email" label={t('Adresse d’expédition')} error={shown('fromEmail')} hint={t('Elle doit appartenir au domaine d’envoi vérifié, pour que vos simulations arrivent.')}>
                <input id="smtp-from-email" maxLength={255} type="email" value={fromEmail} onChange={(e) => setFromEmail(e.target.value)} onBlur={() => touch('fromEmail')} disabled={!canManage} placeholder={t('simulation@votre-domaine.fr')} aria-invalid={Boolean(shown('fromEmail'))} aria-describedby={describe('smtp-from-email', 'fromEmail', true)} className={inputClass({ invalid: Boolean(shown('fromEmail')) })} />
              </Field>
              <Field id="smtp-from-name" label={t('Nom de l’expéditeur')} error={shown('fromName')}>
                <input id="smtp-from-name" maxLength={255} value={fromName} onChange={(e) => setFromName(e.target.value)} onBlur={() => touch('fromName')} disabled={!canManage} placeholder={t('Équipe Sécurité')} aria-invalid={Boolean(shown('fromName'))} aria-describedby={describe('smtp-from-name', 'fromName')} className={inputClass({ invalid: Boolean(shown('fromName')) })} />
              </Field>
            </div>
            <div className="space-y-3">
              <InboxPreview name={fromName} email={fromEmail} saved={Boolean(config) && fromEmail.trim().toLowerCase() === config?.fromEmail && fromName.trim() === config?.fromName} />
              {domainCheck === 'match' && <p className="flex items-start gap-2 text-sm leading-6 text-emerald-800 dark:text-emerald-300"><CheckCircle2 size={16} aria-hidden className="mt-1 shrink-0" />{t('Cette adresse est sur votre domaine vérifié, {domain}.', { domain: emailDomain?.domain ?? '' })}</p>}
              {domainCheck === 'mismatch' && <p className="flex items-start gap-2 text-sm leading-6 text-amber-800 dark:text-amber-300"><AlertTriangle size={16} aria-hidden className="mt-1 shrink-0" /><span>{t('Cette adresse n’est pas sur votre domaine vérifié ({domain}). Utilisez une adresse de ce domaine, ou')} <Link href="/settings/organization/domains" className={`rounded font-semibold underline ${focusRing}`}>{t('changez de domaine')}</Link>.</span></p>}
              {domainCheck === 'unverified' && <p className="flex items-start gap-2 text-sm leading-6 text-amber-800 dark:text-amber-300"><AlertTriangle size={16} aria-hidden className="mt-1 shrink-0" /><span>{t('Votre domaine d’envoi n’est pas encore vérifié.')} <Link href="/settings/organization/domains" className={`rounded font-semibold underline ${focusRing}`}>{t('Terminer la vérification')}</Link></span></p>}
              {domainCheck === 'no-domain' && <p className="flex items-start gap-2 text-sm leading-6 text-slate-700 dark:text-slate-300"><Info size={16} aria-hidden className="mt-1 shrink-0 text-slate-500 dark:text-slate-400" /><span>{t('Aucun domaine d’envoi n’est déclaré.')} <Link href="/settings/organization/domains" className={`rounded font-semibold text-violet-700 underline dark:text-violet-300 ${focusRing}`}>{t('Déclarer un domaine')}</Link></span></p>}
            </div>
          </div>
        </FormBlock>

        {(canTest || canSendTest) && (
          <FormBlock id="smtp-test" title={t('Tester la configuration enregistrée')} description={t('Un test utilise la configuration enregistrée, pas celle du formulaire.')}>
            <div className="space-y-5">
              <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm dark:bg-slate-800/50">
                <p className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100"><ShieldCheck size={16} aria-hidden className="text-slate-600 dark:text-slate-300" />{t('Ce que le test va utiliser')}</p>
                {config ? <p className="mt-1 break-all text-slate-700 dark:text-slate-300">{config.host} · {t('port')} {config.port} · {config.encryption === 'NONE' ? t('sans chiffrement') : config.encryption} · {config.username} · {t('expéditeur')} {config.fromName} &lt;{config.fromEmail}&gt;</p> : <p className="mt-1 text-slate-700 dark:text-slate-300">{t('Rien n’est encore enregistré : enregistrez la configuration pour pouvoir la tester.')}</p>}
                {config && dirty && <p className="mt-2 font-medium text-amber-800 dark:text-amber-300">{t('Vos modifications ne sont pas enregistrées ({fields}) : le test les ignorerait. Enregistrez-les, puis testez.', { fields: changed.join(', ') })}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {canTest && <button type="button" onClick={() => testConnection.mutate()} disabled={testsBlocked || testing} className={quietButton}>{testConnection.isPending && <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />}{testConnection.isPending ? t('Connexion en cours…') : t('Tester la connexion')}</button>}
                <span className="text-xs text-slate-600 dark:text-slate-400">{t('Aucun e-mail n’est envoyé : Humely vérifie seulement qu’il peut se connecter et s’authentifier.')}</span>
              </div>
              {canSendTest && (
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-[14rem] max-w-xs flex-1">
                    <Field id="smtp-test-to" label={t('Adresse qui recevra l’e-mail de test')}>
                      <input id="smtp-test-to" type="email" value={testEmailTo} onChange={(e) => setTestEmailTo(e.target.value)} placeholder={t('destinataire@exemple.fr')} className={inputClass()} />
                    </Field>
                  </div>
                  <button type="button" onClick={() => testEmail.mutate()} disabled={testsBlocked || !testEmailTo || testing} className={quietButton}>{testEmail.isPending ? <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Send size={16} aria-hidden />}{testEmail.isPending ? t('Envoi en cours…') : t('Envoyer un e-mail de test')}</button>
                </div>
              )}
              {testResult && (
                <div role="status" className={`hub-reveal rounded-xl border px-4 py-3 text-sm ${testResult.success ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200' : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200'}`}>
                  <p className="flex items-start gap-2 font-semibold">{testResult.success ? <CheckCircle2 size={16} aria-hidden className="mt-0.5 shrink-0" /> : <XCircle size={16} aria-hidden className="mt-0.5 shrink-0" />}
                    {testResult.kind === 'connection' ? (testResult.success ? t('Connexion réussie : Humely peut se connecter et s’authentifier.') : t('La connexion a échoué.')) : (testResult.success ? t('E-mail de test envoyé à {to} : vérifiez sa réception, y compris dans les indésirables.', { to: testResult.to ?? '' }) : t('L’envoi de test a échoué.'))}</p>
                  {!testResult.success && (
                    <div className="mt-2 pl-6">
                      {testResult.error && <p className="leading-6">{testResult.error}</p>}
                      <p className="mt-2 text-xs font-semibold">{t('À vérifier en premier')}</p>
                      <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px] leading-5">{failureAdvice(testResult.error).map((line) => <li key={line}>{line}</li>)}</ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </FormBlock>
        )}
      </FormPanel>

      {canManage && <SaveBar dirty={dirty} saving={saveMutation.isPending} error={touched.host || touched.fromEmail || touched.username ? firstError : null} summary={changed.length > 0 ? changed : [t('Serveur d’envoi')]} onSave={submit} onCancel={reset} />}

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => { setConfirming(false); saveMutation.mutate(); }}
        title={t('Enregistrer la configuration d’envoi ?')}
        consequences={[t('Vos prochaines simulations partiront depuis ce serveur.'), t('Le serveur repasse à « jamais testé » : testez la connexion avant le prochain envoi.')]}
        confirmLabel={t('Enregistrer')}
        tone="warning"
        pending={saveMutation.isPending}
      />
    </div>
  );
}
