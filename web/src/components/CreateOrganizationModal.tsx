"use client";

import { useRouter } from 'next/navigation';
import { useId, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../lib/api';
import { useAuth } from '../lib/auth-context';
import { homePath } from '../lib/home-path';
import { initials } from '../lib/avatar-color';
import { browserTimeZone, countryOptions, timeZoneIds, utcOffsetLabel, zoneCity } from '../lib/geo';
import { ORGANIZATION_NAME_MAX, defaultLocation, normalizeOrganizationName, organizationNameError, timezoneAfterCountry, timezoneError } from '../lib/organization-form';
import { useToast } from '../lib/toast-context';
import { useLocale, useT } from '../lib/i18n';
import { Modal } from './ui/Modal';
import type { MyOrganization } from './OrgSwitcher';

const field = 'mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 aria-[invalid=true]:border-rose-400 dark:border-slate-800 dark:bg-slate-900';

/**
 * "Créer une organisation" — one step, a name and where it is. The time zone (it decides when reports, months and reminders start) is shown as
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
  const [templateId, setTemplateId] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerTouched, setOwnerTouched] = useState(false);

  // The models offered are the organisations the person owns or administers — the only ones the API will read a model from.
  const { data: mine = [] } = useQuery<MyOrganization[]>({ queryKey: ['organizations', 'mine'], queryFn: () => apiFetch('/organizations/mine'), enabled: open, staleTime: 60_000 });
  const models = useMemo(() => mine.filter((o) => o.role === 'OWNER' || o.role === 'ADMIN').sort((a, b) => a.name.localeCompare(b.name, locale, { sensitivity: 'base' })), [mine]);
  const ownerClean = ownerEmail.trim().toLowerCase();
  const ownerError = ownerTouched && ownerClean && !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]{2,}$/.test(ownerClean) ? t('Adresse e-mail illisible.') : '';

  const nameError = nameTouched ? organizationNameError(name) : null;
  const zoneError = timezoneError(timezone);
  const trimmed = normalizeOrganizationName(name);

  const createMutation = useMutation({
    mutationFn: () => apiFetch<{ id: string; templateApplied: string[]; ownerInvitation: { email: string; status: string } | null }>('/organizations', {
      method: 'POST',
      body: JSON.stringify({ name: trimmed, country, timezone, ...(templateId ? { templateOrganizationId: templateId } : {}), ...(ownerClean ? { ownerEmail: ownerClean } : {}) }),
    }),
    // No onSuccess work here: an error thrown from it would turn a CREATED organisation into a "failed" mutation (and invite a second attempt).
    onError: (cause) => setServerError(cause instanceof HttpError ? (cause.fields?.name ?? cause.fields?.country ?? cause.fields?.timezone ?? cause.message) : cause instanceof Error ? cause.message : t('La création a échoué. Réessayez.')),
  });
  // The whole operation — the request AND entering the new organisation — not just the request: nothing can be submitted again in between.
  const [submitting, setSubmitting] = useState(false);
  const pending = createMutation.isPending || submitting;

  function reset() {
    setName(''); setNameTouched(false); setServerError('');
    setCountry(initial.country); setTimezone(initial.timezone); setZoneByHand(false); setEditingZone(false);
    setTemplateId(''); setOwnerEmail(''); setOwnerTouched(false);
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
    setServerError('');
    setOwnerTouched(true);
    if (organizationNameError(name) || zoneError || (ownerClean && !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]{2,}$/.test(ownerClean))) { if (zoneError) setEditingZone(true); return; }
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

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={t('Créer une organisation')}
      description={t('Un espace indépendant, avec ses propres employés, campagnes et paramètres. Vous en serez propriétaire, et vous y serez redirigé.')}
      footer={
        <>
          <button type="button" onClick={handleClose} disabled={pending} className="min-h-10 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800">{t('Annuler')}</button>
          <button type="submit" form={formId} disabled={pending} className="min-h-10 rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-violet-600 dark:hover:bg-violet-500">
            {pending ? t('Création…') : t('Créer l’organisation')}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-4">
        <div className="flex items-start gap-3">
          {/* Neutral on purpose: the real colour comes from the organisation's identifier, which does not exist yet. */}
          <span aria-hidden className="mt-6 flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-sm font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{preview}</span>
          <div className="min-w-0 flex-1">
            <label htmlFor={`${formId}-name`} className="text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Nom de l’organisation')}</label>
            <input
              id={`${formId}-name`}
              required
              maxLength={ORGANIZATION_NAME_MAX}
              autoComplete="off"
              value={name}
              onChange={(e) => { setName(e.target.value); setServerError(''); }}
              onBlur={() => setNameTouched(true)}
              disabled={pending}
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? `${formId}-name-error` : undefined}
              placeholder={t('Ex. Client Acme SAS')}
              className={field}
            />
            {nameError && <p id={`${formId}-name-error`} className="mt-1.5 text-xs font-medium text-rose-700 dark:text-rose-300">{nameError}</p>}
          </div>
        </div>

        <div>
          <label htmlFor={`${formId}-country`} className="text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Pays')}</label>
          <select id={`${formId}-country`} value={country} disabled={pending} onChange={(e) => { setCountry(e.target.value); setTimezone(timezoneAfterCountry(e.target.value, timezone, zoneByHand)); setServerError(''); }} className={field}>
            {countries.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>

        {editingZone ? (
          <div>
            <label htmlFor={`${formId}-zone`} className="text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Fuseau horaire')}</label>
            <input id={`${formId}-zone`} list={`${formId}-zones`} value={timezone} disabled={pending} spellCheck={false} autoComplete="off" aria-invalid={Boolean(zoneError)} aria-describedby={zoneError ? `${formId}-zone-error` : undefined} onChange={(e) => { setTimezone(e.target.value.trim()); setZoneByHand(true); setServerError(''); }} className={field} />
            <datalist id={`${formId}-zones`}>{zones.map((z) => <option key={z} value={z}>{`${utcOffsetLabel(z)} · ${zoneCity(z)}`}</option>)}</datalist>
            {zoneError && <p id={`${formId}-zone-error`} className="mt-1.5 text-xs font-medium text-rose-700 dark:text-rose-300">{zoneError}</p>}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-1.5 dark:bg-slate-800/60">
            <p className="min-w-0 text-xs text-slate-600 dark:text-slate-300">
              {t('Fuseau horaire :')} <span className="font-semibold text-slate-800 dark:text-slate-100">{zoneCity(timezone)}</span> ({utcOffsetLabel(timezone)})
            </p>
            <button type="button" onClick={() => setEditingZone(true)} disabled={pending} className="inline-flex min-h-9 shrink-0 items-center rounded-lg px-2.5 text-xs font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 dark:hover:bg-violet-500/10">{t('Modifier')}</button>
          </div>
        )}

        {models.length > 0 && (
          <div>
            <label htmlFor={`${formId}-model`} className="text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Reprendre les réglages d’un client')} <span className="font-normal text-slate-500 dark:text-slate-400">{t('(facultatif)')}</span></label>
            <select id={`${formId}-model`} value={templateId} disabled={pending} onChange={(e) => setTemplateId(e.target.value)} aria-describedby={`${formId}-model-help`} className={field}>
              <option value="">{t('Aucun : une organisation vide')}</option>
              {models.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
            <p id={`${formId}-model-help`} className="mt-1 text-[11px] leading-4 text-slate-600 dark:text-slate-400">{t('Horaires d’envoi, formation (sans les cours obligatoires), confidentialité, Cyber League, double authentification. Jamais les accès, les employés, les contacts ni les réglages d’envoi.')}</p>
          </div>
        )}

        <div>
          <label htmlFor={`${formId}-owner`} className="text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Propriétaire chez le client')} <span className="font-normal text-slate-500 dark:text-slate-400">{t('(facultatif)')}</span></label>
          <input id={`${formId}-owner`} type="email" autoComplete="off" value={ownerEmail} disabled={pending} maxLength={255} onChange={(e) => { setOwnerEmail(e.target.value); setServerError(''); }} onBlur={() => setOwnerTouched(true)} aria-invalid={Boolean(ownerError)} aria-describedby={`${formId}-owner-help`} placeholder={t('direction@client.fr')} className={field} />
          <p id={`${formId}-owner-help`} className={`mt-1 text-[11px] leading-4 ${ownerError ? 'font-medium text-rose-700 dark:text-rose-300' : 'text-slate-600 dark:text-slate-400'}`}>{ownerError || t('Cette personne reçoit une invitation (lien valable 7 jours) avec le rôle propriétaire. Vous restez propriétaire jusqu’à ce que vous quittiez l’organisation.')}</p>
        </div>

        <p className="text-[11px] leading-4 text-slate-600 dark:text-slate-400">{t('Pays et fuseau se changent à tout moment dans Configuration → Général.')}</p>

        {serverError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">{serverError}</p>}
      </form>
    </Modal>
  );
}
