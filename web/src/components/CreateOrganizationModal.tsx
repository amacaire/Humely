"use client";

import { useRouter } from 'next/navigation';
import { useId, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Clock, Loader2, Mail } from 'lucide-react';
import { apiFetch, HttpError } from '../lib/api';
import { useAuth } from '../lib/auth-context';
import { homePath } from '../lib/home-path';
import { initials } from '../lib/avatar-color';
import { browserTimeZone, countryOptions, timeZoneIds, utcOffsetLabel, zoneCity, zoneObservesDst } from '../lib/geo';
import { ORGANIZATION_NAME_MAX, defaultLocation, normalizeOrganizationName, organizationNameError, ownerEmailError, ownerEmailValid, timezoneAfterCountry, timezoneError } from '../lib/organization-form';
import { useToast } from '../lib/toast-context';
import { useLocale, useT } from '../lib/i18n';
import { Modal } from './ui/Modal';
import { Field, inputClass } from './ui/FormField';
import { CountryField } from './organization-create/CountryField';
import { StartingPoint, type StartMode } from './organization-create/StartingPoint';
import type { MyOrganization } from './OrgSwitcher';

/**
 * "Créer une organisation" — one dialog, three short sections: the organisation (its name, where it is), how it starts (empty, or from a client's settings),
 * and — optionally — who is invited as its owner at the client. The time zone (it decides when reports, months and reminders start) is shown as
 * a line, not a field: most people keep the one proposed, and it can be changed here or later in Configuration → Général. Creating is a single,
 * guarded action: nothing can be submitted twice, the dialog cannot be dismissed while the request is in flight, and an organisation that WAS
 * created is never reported as a failure — if opening it fails, the person is told it exists and where to find it, so they do not create it again.
 */
export function CreateOrganizationModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { switchOrganization } = useAuth();
  const formId = useId();
  const initial = useMemo(() => defaultLocation(browserTimeZone()), []);
  const countries = useMemo(() => countryOptions(t.language), [t.language]);
  const zones = useMemo(() => timeZoneIds(), []);
  const [name, setName] = useState('');
  const [country, setCountry] = useState(initial.country);
  const [timezone, setTimezone] = useState(initial.timezone);
  const [zoneByHand, setZoneByHand] = useState(false);
  const [editingZone, setEditingZone] = useState(false);
  const [nameTouched, setNameTouched] = useState(false);
  const [serverError, setServerError] = useState('');
  const [startMode, setStartMode] = useState<StartMode>('empty');
  const [templateId, setTemplateId] = useState('');
  const [sourceTouched, setSourceTouched] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; country?: string; timezone?: string }>({});
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerTouched, setOwnerTouched] = useState(false);

  // The models offered are the organisations the person owns or administers — the only ones the API will read a model from.
  const { data: mine = [] } = useQuery<MyOrganization[]>({ queryKey: ['organizations', 'mine'], queryFn: () => apiFetch('/organizations/mine'), enabled: open, staleTime: 60_000 });
  const models = useMemo(() => mine.filter((o) => o.role === 'OWNER' || o.role === 'ADMIN').sort((a, b) => a.name.localeCompare(b.name, locale, { sensitivity: 'base' })), [mine, locale]);
  const ownerClean = ownerEmail.trim().toLowerCase();
  const ownerError = ownerTouched ? ownerEmailError(ownerClean) ?? '' : '';
  const sourceError = sourceTouched && startMode === 'copy' && !templateId ? t('Choisissez le client dont reprendre les réglages.') : '';

  const nameError = nameTouched ? organizationNameError(name) : null;
  const zoneError = timezoneError(timezone);
  const trimmed = normalizeOrganizationName(name);

  const createMutation = useMutation({
    mutationFn: () => apiFetch<{ id: string; templateApplied: string[]; ownerInvitation: { email: string; status: string } | null }>('/organizations', {
      method: 'POST',
      body: JSON.stringify({ name: trimmed, country, timezone, ...(startMode === 'copy' && templateId ? { templateOrganizationId: templateId } : {}), ...(ownerClean ? { ownerEmail: ownerClean } : {}) }),
    }),
    // No onSuccess work here: an error thrown from it would turn a CREATED organisation into a "failed" mutation (and invite a second attempt).
    // A refusal about a field is said at that field; anything else (the account's limit, the network) above the buttons.
    onError: (cause) => {
      if (cause instanceof HttpError && cause.fields && (cause.fields.name || cause.fields.country || cause.fields.timezone)) { setFieldErrors({ name: cause.fields.name, country: cause.fields.country, timezone: cause.fields.timezone }); return; }
      setServerError(cause instanceof Error ? cause.message : t('La création a échoué. Réessayez.'));
    },
  });
  // The whole operation — the request AND entering the new organisation — not just the request: nothing can be submitted again in between.
  const [submitting, setSubmitting] = useState(false);
  const pending = createMutation.isPending || submitting;

  function reset() {
    setName(''); setNameTouched(false); setServerError(''); setFieldErrors({});
    setCountry(initial.country); setTimezone(initial.timezone); setZoneByHand(false); setEditingZone(false);
    setStartMode('empty'); setTemplateId(''); setSourceTouched(false); setOwnerEmail(''); setOwnerTouched(false);
  }
  function handleClose() {
    if (pending) return; // the request is in flight: closing now would hide where the new organisation went
    reset();
    onClose();
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (pending) return;
    setNameTouched(true);
    setServerError(''); setFieldErrors({});
    setOwnerTouched(true); setSourceTouched(true);
    const missingSource = startMode === 'copy' && !templateId;
    if (organizationNameError(name) || zoneError || (ownerClean && !ownerEmailValid(ownerClean)) || missingSource) {
      if (zoneError) setEditingZone(true);
      // Straight to the first thing to fix.
      requestAnimationFrame(() => (document.querySelector(`#${CSS.escape(formId)} [aria-invalid="true"]`) as HTMLElement | null)?.focus());
      return;
    }
    setSubmitting(true);
    try {
      await run();
    } finally {
      setSubmitting(false);
    }
  }

  async function run() {
    let created: { id: string; templateApplied: string[]; ownerInvitation: { email: string; status: string } | null };
    try {
      created = await createMutation.mutateAsync();
    } catch {
      return; // onError said why, the form keeps everything typed
    }
    void queryClient.invalidateQueries({ queryKey: ['organizations', 'mine'] });
    try {
      const next = await switchOrganization(created.id);
      toast.success(created.templateApplied.length ? t('Organisation « {name} » créée. Réglages repris du modèle : {settings}.', { name: trimmed, settings: created.templateApplied.join(', ').toLowerCase() }) : t('Organisation « {name} » créée.', { name: trimmed }));
      // The client's owner is invited the usual way; if the e-mail could not leave, say so — the invitation exists and can be re-sent from the members list.
      if (created.ownerInvitation) {
        if (created.ownerInvitation.status === 'SENT' || created.ownerInvitation.status === 'REFRESHED') toast.success(t('Invitation envoyée à {email} (propriétaire).', { email: created.ownerInvitation.email }));
        else toast.error(t('L’invitation à {email} n’a pas pu partir : renvoyez-la depuis Configuration → Membres.', { email: created.ownerInvitation.email }));
      }
      reset();
      onClose();
      // The quick start (layout) opens on the new, still empty organisation: the first steps are one click away.
      if (next) router.push(`${homePath(next.permissions)}?quickstart=1`);
    } catch {
      // It exists; only entering it failed. Said as what it is, with where to find it — never as "creation impossible".
      toast.error(t('« {name} » est créée, mais son ouverture a échoué. Ouvrez-la depuis « Mes organisations ».', { name: trimmed }));
      reset();
      onClose();
      router.push('/organizations');
    }
  }

  const preview = initials(trimmed) || '?';
  const dst = zoneObservesDst(timezone);
  const ownerReady = Boolean(ownerClean) && !ownerError && ownerEmailValid(ownerClean);
  const clear = () => setServerError('');

  return (
    <Modal
      open={open}
      onClose={handleClose}
      variant="form"
      width="xl"
      icon={<Building2 size={20} strokeWidth={1.75} />}
      title={t('Créer une organisation')}
      description={t('Un nouvel espace de travail indépendant, avec ses propres employés, campagnes et paramètres.')}
      footer={
        <>
          <p className="max-w-[18rem] text-xs leading-5 text-slate-600 dark:text-slate-400">{t('Vous en serez propriétaire et vous y serez redirigé.')}</p>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={handleClose} disabled={pending} className="inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold text-slate-600 outline-none transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 motion-reduce:transition-none dark:text-slate-300 dark:hover:bg-slate-800">{t('Annuler')}</button>
            <button type="submit" form={formId} disabled={pending} aria-busy={pending} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white outline-none transition-colors hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70 motion-reduce:transition-none dark:focus-visible:ring-offset-slate-900">
              {pending ? <><Loader2 size={16} aria-hidden className="motion-safe:animate-spin" />{t('Création…')}</> : t('Créer l’organisation')}
            </button>
          </div>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-7">
        {/* 1 · The organisation: its name first and largest, then where it is. */}
        <div className="space-y-5">
          <div className="flex items-start gap-3.5">
            {/* Neutral on purpose: the real colour comes from the organisation's identifier, which does not exist yet. */}
            <span aria-hidden className="mt-[26px] flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-sm font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{trimmed ? preview : <Building2 size={20} strokeWidth={1.75} className="text-slate-400 dark:text-slate-500" />}</span>
            <div className="min-w-0 flex-1">
              <Field id={`${formId}-name`} label={t('Nom de l’organisation')} hint={t('Le nom de votre client, ou de l’équipe concernée.')} error={nameError ?? fieldErrors.name ?? null}>
                <input
                  id={`${formId}-name`} required maxLength={ORGANIZATION_NAME_MAX} autoComplete="off" value={name} disabled={pending}
                  onChange={(e) => { setName(e.target.value); clear(); setFieldErrors((f) => ({ ...f, name: undefined })); }}
                  onBlur={() => setNameTouched(true)}
                  aria-invalid={Boolean(nameError || fieldErrors.name)}
                  aria-describedby={nameError || fieldErrors.name ? `${formId}-name-error` : `${formId}-name-hint`}
                  placeholder={t('Ex. Client Acme SAS')}
                  className={`${inputClass({ invalid: Boolean(nameError || fieldErrors.name) })} !h-12 !text-base font-medium`}
                />
              </Field>
            </div>
          </div>

          <div className="space-y-2.5">
            <CountryField id={`${formId}-country`} label={t('Pays')} value={country} options={countries} disabled={pending} onChange={(code) => { setCountry(code); setTimezone(timezoneAfterCountry(code, timezone, zoneByHand)); clear(); setFieldErrors((f) => ({ ...f, country: undefined })); }} />
            {fieldErrors.country && <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">{fieldErrors.country}</p>}
            {editingZone ? (
              <div>
                <label htmlFor={`${formId}-zone`} className="mb-1.5 block text-[13px] font-medium text-slate-700 dark:text-slate-200">{t('Fuseau horaire')}</label>
                <input id={`${formId}-zone`} list={`${formId}-zones`} value={timezone} disabled={pending} spellCheck={false} autoComplete="off" autoCapitalize="none" aria-invalid={Boolean(zoneError || fieldErrors.timezone)} aria-describedby={zoneError || fieldErrors.timezone ? `${formId}-zone-error` : undefined} onChange={(e) => { setTimezone(e.target.value.trim()); setZoneByHand(true); clear(); setFieldErrors((f) => ({ ...f, timezone: undefined })); }} className={`${inputClass({ invalid: Boolean(zoneError || fieldErrors.timezone) })} !h-11`} />
                <datalist id={`${formId}-zones`}>{zones.map((z) => <option key={z} value={z}>{`${utcOffsetLabel(z)} · ${zoneCity(z)}`}</option>)}</datalist>
                {(zoneError || fieldErrors.timezone) && <p id={`${formId}-zone-error`} role="alert" className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{zoneError ?? fieldErrors.timezone}</p>}
              </div>
            ) : (
              <div className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-3 dark:bg-slate-800/50">
                <div className="flex min-w-0 items-start gap-2.5">
                  <Clock size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0 text-slate-500 dark:text-slate-400" />
                  <div className="min-w-0">
                    <p className="text-sm text-slate-800 dark:text-slate-100"><span className="text-slate-600 dark:text-slate-400">{t('Fuseau horaire :')}</span> <span className="font-semibold">{zoneCity(timezone)}</span> <span className="whitespace-nowrap text-slate-600 dark:text-slate-400">· {utcOffsetLabel(timezone)}{dst ? ` ${t('(change avec l’heure d’été)')}` : ''}</span></p>
                    <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-400">{t('Il règle l’heure des envois, des rappels et des rapports. Pays et fuseau se changent à tout moment dans Configuration → Général.')}</p>
                  </div>
                </div>
                <button type="button" onClick={() => setEditingZone(true)} disabled={pending} className="inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm font-semibold text-violet-700 outline-none hover:bg-violet-100/60 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 dark:hover:bg-violet-500/10">{t('Modifier')}</button>
              </div>
            )}
          </div>
        </div>

        {/* 2 · How it starts. Only offered when there is a client to take the settings from. */}
        {models.length > 0 && (
          <section aria-labelledby={`${formId}-start`} className="border-t border-slate-100 pt-6 dark:border-slate-800">
            <h4 id={`${formId}-start`} className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Point de départ')}</h4>
            <StartingPoint
              mode={startMode} disabled={pending} models={models} templateId={templateId} error={sourceError}
              onMode={(m) => { setStartMode(m); if (m === 'empty') { setSourceTouched(false); } else if (!templateId && models.length === 1) setTemplateId(models[0].id); }}
              onTemplate={(id) => { setTemplateId(id); setSourceTouched(true); }}
            />
          </section>
        )}

        {/* 3 · The client's own owner: optional, and says what it triggers. */}
        <section aria-labelledby={`${formId}-owner-title`} className="border-t border-slate-100 pt-6 dark:border-slate-800">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h4 id={`${formId}-owner-title`} className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Propriétaire chez le client')}</h4>
            <span className="text-xs text-slate-600 dark:text-slate-400">{t('Facultatif')}</span>
          </div>
          <label htmlFor={`${formId}-owner`} className="mb-1.5 block text-[13px] font-medium text-slate-700 dark:text-slate-200">{t('Adresse e-mail du propriétaire')}</label>
          <input id={`${formId}-owner`} type="email" inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} value={ownerEmail} disabled={pending} maxLength={255} onChange={(e) => { setOwnerEmail(e.target.value); clear(); }} onBlur={() => setOwnerTouched(true)} aria-invalid={Boolean(ownerError)} aria-describedby={`${formId}-owner-help`} placeholder={t('direction@client.fr')} className={`${inputClass({ invalid: Boolean(ownerError) })} !h-11`} />
          <div id={`${formId}-owner-help`} className="mt-2 text-xs leading-5">
            {ownerError ? <p role="alert" className="font-medium text-rose-600 dark:text-rose-400">{ownerError}</p>
              : ownerReady ? (
                <p className="flex items-start gap-2 rounded-lg bg-violet-50/70 px-3 py-2.5 text-[13px] leading-5 text-slate-800 motion-safe:animate-[lx-rise_200ms_ease-out_both] dark:bg-violet-500/10 dark:text-slate-100"><Mail size={15} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-300" /><span>{t('{email} recevra une invitation au moment de la création : lien valable 7 jours, rôle propriétaire. Vous restez propriétaire jusqu’à ce que vous quittiez l’organisation.', { email: ownerClean })}</span></p>
              ) : <p className="text-slate-600 dark:text-slate-400">{t('Laissez vide pour n’inviter personne. Sinon, cette personne recevra une invitation (lien valable 7 jours) avec le rôle propriétaire ; vous le restez jusqu’à ce que vous quittiez l’organisation.')}</p>}
          </div>
        </section>

        {serverError && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">{serverError}</p>}
      </form>
    </Modal>
  );
}
