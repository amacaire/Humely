"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, CheckCircle2, Info, PenLine, Send, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { apiFetchNullable } from '../../../../../lib/api-nullable';
import { useAuth } from '../../../../../lib/auth-context';
import { changedEmailParts, effectiveSender, emailErrors, isValidEmail, senderKeptUnderDefaultTheme, SENDER_NAME_MAX, testFailureKind, type ServerSender } from '../../../../../lib/course-email';
import { useT } from '../../../../../lib/i18n';
import { courseEmailSettingsApi, trainingSettingsApi, type CourseEmailSettings, type CourseEmailVariant } from '../../../../../lib/training-settings';
import { useToast } from '../../../../../lib/toast-context';
import { SaveBar } from '../../../../../components/settings/SaveBar';
import { SectionHead } from '../../../../../components/settings/SectionHead';
import { EmailPreview } from '../../../../../components/training-settings/EmailPreview';
import { MessageFields } from '../../../../../components/training-settings/MessageFields';
import { focusRing, panel, primaryButton, quietButton } from '../../../../../components/ui/button-styles';
import { Field, inputClass } from '../../../../../components/ui/FormField';
import { Reveal } from '../../../../../components/ui/Reveal';

/** Puts nodes where a sentence says {name}: the whole sentence stays one translatable text. */
function rich(text: string, nodes: Record<string, ReactNode>): ReactNode[] {
  return text.split(/(\{\w+\})/).map((part, i) => {
    const marker = /^\{(\w+)\}$/.exec(part);
    return marker && marker[1] in nodes ? <Fragment key={i}>{nodes[marker[1]]}</Fragment> : part;
  });
}

/** The value after it has stopped changing for `delay` ms: the preview follows typing without a request per keystroke. */
function useSettled<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

const link = `inline-flex items-center gap-1 rounded text-sm font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300 ${focusRing}`;

/**
 * Configuration › Formation › E-mails de formation: what a collaborator receives when a course is assigned to them (the invitation) and when they have not finished it (the
 * reminder). Humely's layout never changes — what this page decides is the sender and the words. The preview is the server's own rendering of what is on screen, and the test
 * e-mail sends exactly that, through the organisation's sending server: nothing is simulated.
 */
export default function CourseEmailSettingsPage() {
  const t = useT();
  const { hasPermission, user } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ['course-email-settings'], queryFn: courseEmailSettingsApi.get });
  const training = useQuery({ queryKey: ['training-settings'], queryFn: trainingSettingsApi.get, enabled: canManage, retry: false });
  const smtp = useQuery({ queryKey: ['smtp-config'], queryFn: () => apiFetchNullable<NonNullable<ServerSender> & { host: string; port: number }>('/settings/smtp'), enabled: hasPermission('smtp.view'), retry: false, staleTime: 60_000 });
  const [draft, setDraft] = useState<CourseEmailSettings | null>(null);
  const [variant, setVariant] = useState<CourseEmailVariant>(() => (typeof window !== 'undefined' && (window.location.hash === '#emails-reminder' || new URLSearchParams(window.location.search).get('tab') === 'reminder') ? 'reminder' : 'invitation'));
  const [testEmail, setTestEmail] = useState(user?.email ?? '');
  const [testResult, setTestResult] = useState<{ ok: boolean; to: string; message?: string; kind?: ReturnType<typeof testFailureKind> } | null>(null);
  const [addressTouched, setAddressTouched] = useState(false);
  const form = draft ?? data;

  // A search result that points at the other e-mail switches to it first.
  useEffect(() => {
    const onReveal = (event: Event) => {
      const id = (event as CustomEvent<{ id: string }>).detail?.id;
      if (id === 'emails-reminder') setVariant('reminder');
      else if (id === 'emails-invitation') setVariant('invitation');
    };
    window.addEventListener('settings:reveal', onReveal);
    return () => window.removeEventListener('settings:reveal', onReveal);
  }, []);

  const save = useMutation({
    mutationFn: (settings: CourseEmailSettings) => courseEmailSettingsApi.save(settings),
    onSuccess: (saved) => { queryClient.setQueryData(['course-email-settings'], saved); setDraft(null); toast.success(t('Réglages enregistrés.')); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible')),
  });

  const settled = useSettled(form, 450);
  const preview = useQuery({
    queryKey: ['course-email-preview', variant, settled],
    queryFn: () => courseEmailSettingsApi.preview(settled!, variant),
    enabled: !!settled,
    placeholderData: keepPreviousData,
    retry: false,
  });

  const sendTest = useMutation({
    mutationFn: (to: string) => courseEmailSettingsApi.sendTest(form!, variant, to),
    onSuccess: (_result, to) => setTestResult({ ok: true, to }),
    onError: (cause, to) => { const message = cause instanceof Error ? cause.message : t('Envoi impossible'); setTestResult({ ok: false, to, message, kind: testFailureKind(message) }); },
  });

  if (!form || !data) return <div role="status" className="h-64 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">{t('Chargement…')}</span></div>;
  const set = (patch: Partial<CourseEmailSettings>) => { setDraft({ ...form, ...patch }); setTestResult(null); };
  const custom = !form.useDefaultTheme;
  const disabled = !canManage;
  const errors = emailErrors(form);
  const hasErrors = Object.keys(errors).length > 0;
  const server: ServerSender = smtp.data ? { fromName: smtp.data.fromName, fromEmail: smtp.data.fromEmail } : null;
  const sender = effectiveSender(form, server);
  const changed = draft ? changedEmailParts(data, draft) : [];
  const addressInvalid = testEmail.trim() !== '' && !isValidEmail(testEmail);
  const reminders = training.data;
  const fieldErrors = variant === 'invitation' ? { subject: errors.invitationSubject, body: errors.invitationBody } : { subject: errors.reminderSubject, body: errors.reminderBody };

  const submitTest = () => {
    setAddressTouched(true);
    if (!isValidEmail(testEmail) || hasErrors || sendTest.isPending) return;
    setTestResult(null);
    sendTest.mutate(testEmail.trim());
  };

  const modeCard = (active: boolean) => `relative flex cursor-pointer gap-3.5 rounded-2xl border p-4 transition-colors motion-reduce:transition-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400 has-[:focus-visible]:ring-offset-2 dark:has-[:focus-visible]:ring-offset-slate-900 ${active ? 'border-violet-500 bg-violet-50/50 ring-1 ring-violet-500 dark:bg-violet-500/10' : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600'} ${disabled ? 'cursor-not-allowed opacity-70' : ''}`;
  const tabButton = (value: CourseEmailVariant, label: string) => (
    <button
      type="button"
      role="tab"
      id={`tab-${value}`}
      aria-selected={variant === value}
      aria-controls={`emails-${value}`}
      tabIndex={variant === value ? 0 : -1}
      onClick={() => setVariant(value)}
      onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const next = value === 'invitation' ? 'reminder' : 'invitation'; setVariant(next); document.getElementById(`tab-${next}`)?.focus(); } }}
      className={`-mb-px min-h-11 border-b-2 px-4 text-sm font-semibold ${focusRing} focus-visible:ring-inset ${variant === value ? 'border-violet-600 text-violet-700 dark:border-violet-400 dark:text-violet-300' : 'border-transparent text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-slate-100'}`}
    >{label}</button>
  );

  return (
    <div className="@container space-y-10">
      <section id="emails-theme" aria-labelledby="emails-theme-title" className="scroll-mt-28">
        <SectionHead id="emails-theme-title" title={t('Textes des e-mails')} description={t('La mise en page est toujours celle de Humely : logo, bouton, lien. Vous choisissez qui écrit l’objet et le message.')} />
        <fieldset disabled={disabled}>
          <legend className="sr-only">{t('Textes des e-mails')}</legend>
          <div className="grid gap-3 @[34rem]:grid-cols-2">
            <label className={modeCard(!custom)}>
              <input type="radio" name="emails-mode" checked={!custom} onChange={() => set({ useDefaultTheme: true })} className="sr-only" />
              <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${!custom ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}><Sparkles size={20} /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2"><span className="text-[15px] font-semibold text-slate-950 dark:text-slate-100">{t('Textes Humely')}</span>{!custom && <span className="flex items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-300"><CheckCircle2 size={14} aria-hidden />{t('Utilisé')}</span>}</span>
                <span className="mt-1 block text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Humely rédige l’objet et le message de l’invitation et du rappel. Rien à configurer.')}</span>
              </span>
            </label>
            <label className={modeCard(custom)}>
              <input type="radio" name="emails-mode" checked={custom} onChange={() => set({ useDefaultTheme: false })} className="sr-only" />
              <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${custom ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}><PenLine size={20} /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2"><span className="text-[15px] font-semibold text-slate-950 dark:text-slate-100">{t('Textes personnalisés')}</span>{custom && <span className="flex items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-300"><CheckCircle2 size={14} aria-hidden />{t('Utilisé')}</span>}</span>
                <span className="mt-1 block text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Vous écrivez l’objet et le message, et vous choisissez le nom et l’adresse de l’expéditeur.')}</span>
              </span>
            </label>
          </div>
        </fieldset>
        {!custom && draft && data.useDefaultTheme === false && <p className="mt-3 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Vos textes personnalisés sont conservés : vous les retrouvez en revenant aux textes personnalisés.')}</p>}
      </section>

      <section id="emails-sender" aria-labelledby="emails-sender-title" className="scroll-mt-28">
        <SectionHead id="emails-sender-title" title={t('Expéditeur')} description={t('Le nom et l’adresse que le collaborateur voit en recevant l’e-mail.')} />
        <div className={`${panel} px-5 py-6 sm:px-6`}>
          {custom ? (
            <div className="hub-reveal grid gap-5 @[34rem]:grid-cols-2">
              <Field id="emails-sender-name" label={t('Nom de l’expéditeur')} error={errors.senderName} hint={t('Laissé vide, le nom du serveur d’envoi est utilisé.')}>
                <input id="emails-sender-name" type="text" value={form.senderName ?? ''} disabled={disabled} maxLength={SENDER_NAME_MAX + 20} placeholder={t('Sensibilisation des utilisateurs')} onChange={(e) => set({ senderName: e.target.value || null })} aria-invalid={Boolean(errors.senderName)} aria-describedby={errors.senderName ? 'emails-sender-name-error' : 'emails-sender-name-hint'} className={inputClass({ invalid: Boolean(errors.senderName) })} />
              </Field>
              <Field id="emails-sender-email" label={t('Adresse de l’expéditeur')} error={errors.senderEmail} hint={t('Laissée vide, l’adresse du serveur d’envoi est utilisée.')}>
                <input id="emails-sender-email" type="email" value={form.senderEmail ?? ''} disabled={disabled} placeholder={t('formation@votre-domaine.fr')} onChange={(e) => set({ senderEmail: e.target.value || null })} aria-invalid={Boolean(errors.senderEmail)} aria-describedby={errors.senderEmail ? 'emails-sender-email-error' : 'emails-sender-email-hint'} className={inputClass({ invalid: Boolean(errors.senderEmail) })} />
              </Field>
            </div>
          ) : (
            <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">
              {senderKeptUnderDefaultTheme(form)
                ? t('Un expéditeur personnalisé est enregistré ({sender}) : il reste utilisé avec les textes Humely. Pour le modifier, passez aux textes personnalisés.', { sender: [form.senderName, form.senderEmail && `<${form.senderEmail}>`].filter(Boolean).join(' ') })
                : t('Avec les textes Humely, l’expéditeur est celui de votre serveur d’envoi. Passez aux textes personnalisés pour en choisir un autre.')}
            </p>
          )}
          <dl className="mt-6 grid gap-3 border-t border-slate-100 pt-5 text-[13px] leading-5 @[34rem]:grid-cols-2 dark:border-slate-800">
            <div>
              <dt className="font-semibold text-slate-800 dark:text-slate-200">{t('Envoyé par')}</dt>
              <dd className="mt-0.5 text-slate-700 dark:text-slate-300">
                {!hasPermission('smtp.view') ? t('Le serveur d’envoi de l’organisation.') : smtp.isLoading ? '…' : smtp.data ? <span className="break-all">{smtp.data.host}:{smtp.data.port}</span> : t('Aucun serveur d’envoi configuré.')}{' '}
                {hasPermission('smtp.view') && <Link href="/settings/smtp" className={link}>{t('Serveur d’envoi')}<ArrowRight size={13} aria-hidden /></Link>}
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-800 dark:text-slate-200">{t('Affiché au destinataire')}</dt>
              <dd className="mt-0.5 break-all text-slate-700 dark:text-slate-300">{sender.name || sender.email ? [sender.name, sender.email && `<${sender.email}>`].filter(Boolean).join(' ') : t('Identité du serveur d’envoi')}</dd>
            </div>
          </dl>
          <p className="mt-3 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('L’identité affichée ne remplace pas le serveur d’envoi : les e-mails partent toujours par celui de votre organisation.')}</p>
        </div>
      </section>

      <section id="emails-messages" aria-labelledby="emails-messages-title" className="scroll-mt-28">
        <SectionHead id="emails-messages-title" title={t('Messages')} description={t('Deux e-mails : l’invitation, envoyée quand une formation est assignée, et le rappel, envoyé à qui ne l’a pas terminée.')} />
        <div role="tablist" aria-label={t('E-mail à modifier')} className="flex border-b border-slate-200 dark:border-slate-800">
          {tabButton('invitation', t('Invitation'))}
          {tabButton('reminder', t('Rappel'))}
        </div>

        <div className="mt-6 grid items-start gap-8 @[52rem]:grid-cols-[minmax(0,1fr)_26rem]">
          <div className="min-w-0 space-y-6">
            <p className="flex items-start gap-2 text-sm leading-6 text-slate-700 dark:text-slate-300">
              <Info size={16} aria-hidden className="mt-1 shrink-0 text-slate-500" />
              {variant === 'invitation'
                ? <span>{t('Envoyée à la personne à qui vous assignez une formation.')}</span>
                : <span>{rich(t('Envoyé aux personnes qui n’ont pas terminé une formation assignée manuellement, inscrites depuis 7 jours ou plus. {state} {link}'), {
                  state: reminders ? (reminders.reminderEnabled ? t('{days, plural, one {Rappels automatiques actifs : chaque jour.} other {Rappels automatiques actifs : tous les # jours.}}', { days: reminders.reminderFrequencyDays }) : t('Les rappels automatiques sont désactivés.')) : '',
                  link: <Link href="/settings/training#training-reminders" className={link}>{t('Régler les rappels')}<ArrowRight size={13} aria-hidden /></Link>,
                })}</span>}
            </p>

            <div id="emails-invitation" role="tabpanel" aria-labelledby="tab-invitation" hidden={variant !== 'invitation'} className="scroll-mt-28 space-y-6">
              {variant === 'invitation' && (
                <>
                  <Reveal open={custom}><div className="pb-1 pt-0.5">{custom && <MessageFields variant="invitation" settings={form} onChange={set} disabled={disabled} errors={fieldErrors} />}</div></Reveal>
                  <p className={`flex items-start gap-2 text-[13px] leading-5 text-slate-600 dark:text-slate-400 ${custom ? 'border-t border-slate-100 pt-5 dark:border-slate-800' : ''}`}><Info size={14} aria-hidden className="mt-0.5 shrink-0" /><span><strong className="font-semibold text-slate-800 dark:text-slate-200">{t('Invitation déclenchée par une simulation :')}</strong> {t('Non utilisé pour le moment : Humely n’envoie pas encore d’e-mail dédié aux formations déclenchées par une simulation.')}</span></p>
                </>
              )}
            </div>
            <div id="emails-reminder" role="tabpanel" aria-labelledby="tab-reminder" hidden={variant !== 'reminder'} className="scroll-mt-28 space-y-6">
              {variant === 'reminder' && <Reveal open={custom}><div className="pb-1 pt-0.5">{custom && <MessageFields variant="reminder" settings={form} onChange={set} disabled={disabled} errors={fieldErrors} />}</div></Reveal>}
            </div>
            {!custom && (
              <div className="hub-reveal rounded-xl border border-dashed border-slate-300 px-4 py-5 dark:border-slate-700">
                <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">{variant === 'invitation' ? t('Humely rédige cette invitation : vous la voyez dans l’aperçu.') : t('Humely rédige ce rappel : vous le voyez dans l’aperçu.')} {t('Passez aux textes personnalisés pour écrire le vôtre.')}</p>
                {!disabled && <button type="button" onClick={() => set({ useDefaultTheme: false })} className={`${quietButton} mt-3`}><PenLine size={16} aria-hidden />{t('Personnaliser les textes')}</button>}
              </div>
            )}
          </div>

          <div className="min-w-0 space-y-5 @[52rem]:sticky @[52rem]:top-24">
            <EmailPreview
              senderName={sender.name}
              senderEmail={sender.email}
              senderPlaceholder={t('Expéditeur de votre serveur d’envoi')}
              subject={preview.data?.subject ?? null}
              html={preview.data?.html ?? null}
              loading={preview.isLoading}
              updating={preview.isFetching || settled !== form}
              failed={preview.isError && !preview.data}
              recipient={t('{name} (exemple)', { name: 'Camille' })}
            />

            <div id="emails-test">
              <h3 className="text-[15px] font-semibold text-slate-950 dark:text-slate-100">{t('Envoyer un e-mail de test')}</h3>
              <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{variant === 'invitation' ? t('Envoie l’invitation telle qu’elle est à l’écran, même non enregistrée, par le serveur d’envoi de votre organisation.') : t('Envoie le rappel tel qu’il est à l’écran, même non enregistré, par le serveur d’envoi de votre organisation.')} {t('Il ne peut partir que vers vous-même ou un membre de l’organisation.')}</p>
              <div className="mt-3 flex flex-wrap items-start gap-2">
                <div className="min-w-0 flex-1 basis-72">
                  <label htmlFor="emails-test-to" className="sr-only">{t('Adresse qui recevra l’e-mail de test')}</label>
                  <input id="emails-test-to" type="email" value={testEmail} onChange={(e) => { setTestEmail(e.target.value); setTestResult(null); }} onBlur={() => setAddressTouched(true)} onKeyDown={(e) => { if (e.key === 'Enter') submitTest(); }} placeholder={t('vous@exemple.fr')} disabled={disabled} aria-invalid={addressTouched && addressInvalid} aria-describedby="emails-test-feedback" className={inputClass({ invalid: addressTouched && addressInvalid })} />
                </div>
                <button type="button" disabled={disabled || sendTest.isPending || testEmail.trim() === ''} onClick={submitTest} className={primaryButton}>
                  <Send size={16} aria-hidden />{sendTest.isPending ? t('Envoi en cours…') : t('Envoyer le test')}
                </button>
              </div>
              <div id="emails-test-feedback" className="mt-2.5 text-[13px] leading-5">
                {addressTouched && addressInvalid && <p role="alert" className="font-medium text-rose-600 dark:text-rose-400">{t('Cette adresse e-mail n’est pas valide.')}</p>}
                {hasErrors && <p className="flex items-start gap-1.5 font-medium text-amber-800 dark:text-amber-300"><AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0" />{t('Corrigez d’abord les champs signalés : le test les enverrait tels quels.')}</p>}
                {hasPermission('smtp.view') && smtp.isSuccess && !smtp.data && <p className="flex items-start gap-1.5 text-slate-700 dark:text-slate-300"><Info size={14} aria-hidden className="mt-0.5 shrink-0" /><span>{t('Aucun serveur d’envoi n’est configuré : le test risque d’échouer.')} <Link href="/settings/smtp" className={link}>{t('Configurer le serveur d’envoi')}<ArrowRight size={13} aria-hidden /></Link></span></p>}
                {testResult?.ok && <p role="status" className="hub-reveal flex items-start gap-1.5 font-medium text-emerald-800 dark:text-emerald-300"><CheckCircle2 size={15} aria-hidden className="mt-0.5 shrink-0" />{t('E-mail de test envoyé à {to}. Vérifiez sa réception, y compris dans les indésirables.', { to: testResult.to })}</p>}
                {testResult && !testResult.ok && (
                  <p role="alert" className="hub-reveal flex items-start gap-1.5 font-medium text-rose-700 dark:text-rose-300"><AlertTriangle size={15} aria-hidden className="mt-0.5 shrink-0" /><span>
                    {testResult.kind === 'invalid-address' ? t('L’adresse de test a été refusée : elle n’est pas valide.') : testResult.kind === 'no-server' ? t('Le test n’est pas parti : aucun serveur d’envoi n’est configuré pour cette organisation.') : t('Le test n’est pas parti : {message}', { message: testResult.message ?? '' })}
                    {testResult.kind === 'no-server' && <> <Link href="/settings/smtp" className={link}>{t('Configurer le serveur d’envoi')}<ArrowRight size={13} aria-hidden /></Link></>}
                  </span></p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {canManage
        ? <SaveBar dirty={changed.length > 0} saving={save.isPending} summary={changed} error={hasErrors ? t('Corrigez les champs signalés pour enregistrer.') : null} onSave={() => draft && save.mutate(draft)} onCancel={() => { setDraft(null); setTestResult(null); }} />
        : <p className="text-xs text-slate-600 dark:text-slate-400">{t('Vous n’avez pas la permission de modifier ces réglages.')}</p>}
    </div>
  );
}
