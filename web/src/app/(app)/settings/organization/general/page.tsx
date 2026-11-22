"use client";

import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HttpError, apiFetch } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { tx, useT, type TFunction } from '../../../../../lib/i18n';
import { LanguageSwitcher } from '../../../../../components/i18n/LanguageSwitcher';
import { useToast } from '../../../../../lib/toast-context';
import { COUNTRY_DEFAULT_TIME_ZONE, browserTimeZone, countryOptions, isTimeZone, timeZoneIds, utcOffsetLabel, zoneCity } from '../../../../../lib/geo';
import { OrganizationLogo } from '../../../../../components/settings/OrganizationLogo';
import { SettingsPageHeader } from '../../../../../components/settings/SettingsPageHeader';
import { SaveBar } from '../../../../../components/settings/SaveBar';

const inputClass = 'h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-400/20 aria-[invalid=true]:border-rose-400';
const errorClass = 'mt-1.5 block text-xs font-medium text-rose-600 dark:text-rose-400';
const NAME_MAX = 120;
const CONTACT_MAX = 200;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Contacts = { securityContact?: string; dpoContact?: string };
type SendingHours = { days: number[]; start: number; end: number };
const DEFAULT_HOURS: SendingHours = { days: [1, 2, 3, 4, 5], start: 9, end: 18 };
const WEEKDAYS = [{ d: 1, short: tx('Lun'), long: tx('lundi') }, { d: 2, short: tx('Mar'), long: tx('mardi') }, { d: 3, short: tx('Mer'), long: tx('mercredi') }, { d: 4, short: tx('Jeu'), long: tx('jeudi') }, { d: 5, short: tx('Ven'), long: tx('vendredi') }, { d: 6, short: tx('Sam'), long: tx('samedi') }, { d: 7, short: tx('Dim'), long: tx('dimanche') }];
/** "9 h" in French, "9:00" in English. */
const hourLabel = (h: number, language: 'fr' | 'en') => (language === 'en' ? `${h}:00` : `${h} h`);
const sameHours = (a: SendingHours, b: SendingHours) => a.start === b.start && a.end === b.end && a.days.length === b.days.length && a.days.every((d, i) => d === b.days[i]);
type Organization = { id: string; name: string; logoUrl?: string | null; country: string; timezone: string; contacts?: Contacts; sendingHours?: SendingHours };
type Draft = { name?: string; country?: string; timezone?: string; securityContact?: string; dpoContact?: string; sendingHours?: SendingHours };
type FieldKey = 'name' | 'country' | 'timezone' | 'securityContact' | 'dpoContact' | 'sendingHours';
const FIELDS: FieldKey[] = ['name', 'country', 'timezone', 'sendingHours', 'securityContact', 'dpoContact'];
const FIELD_LABEL: Record<FieldKey, string> = { name: tx('Nom'), country: tx('Pays'), timezone: tx('Fuseau horaire'), sendingHours: tx('Heures d’envoi'), securityContact: tx('Contact sécurité'), dpoContact: tx('Contact RGPD') };
/** The control to focus when a field must be corrected. */
const FIELD_INPUT: Record<FieldKey, string> = { name: 'org-name', country: 'org-country', timezone: 'org-timezone', sendingHours: 'org-hours-start', securityContact: 'org-security-contact', dpoContact: 'org-dpo-contact' };

/** Same rules as the API (api/src/organizations/dto.ts): checked here first so the error shows under the field. */
const clean = (v: string) => v.replace(/\s+/g, ' ').trim();

function validate(v: { name: string; country: string; timezone: string; securityContact: string; dpoContact: string; sendingHours: SendingHours }, countries: Set<string>, t: TFunction): Record<FieldKey, string | null> {
  const name = clean(v.name);
  const security = clean(v.securityContact);
  const dpo = clean(v.dpoContact);
  return {
    name: name.length < 2 ? t('Le nom doit contenir au moins 2 caractères.') : name.length > NAME_MAX ? t('Le nom ne doit pas dépasser {max} caractères.', { max: NAME_MAX }) : null,
    country: countries.has(v.country) ? null : t('Choisissez un pays de la liste.'),
    timezone: isTimeZone(v.timezone) ? null : t('Choisissez un fuseau de la liste (ex. Europe/Paris).'),
    securityContact: security && security.length < 3 ? t('Au moins 3 caractères.') : security.length > CONTACT_MAX ? t('{max} caractères au plus.', { max: CONTACT_MAX }) : null,
    dpoContact: dpo && (!EMAIL.test(dpo) || dpo.length > CONTACT_MAX) ? t('Saisissez une adresse e-mail valide (ex. dpo@entreprise.fr).') : null,
    sendingHours: v.sendingHours.days.length === 0 ? t('Choisissez au moins un jour.') : v.sendingHours.end - v.sendingHours.start < 2 ? t('La plage doit durer au moins 2 heures.') : null,
  };
}

/** One section of the page: a title, an optional line of context, then its rows. */
function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-2xl border border-slate-200/80 bg-white px-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
      <div className="border-b border-slate-100 py-4 dark:border-slate-800">
        <h3 id={id} className="text-base font-semibold text-slate-950 dark:text-slate-100">{title}</h3>
        {description && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{description}</p>}
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">{children}</div>
    </section>
  );
}

/** A setting: what it is and what it changes on the left, the control on the right (stacked on a narrow screen). */
function Row({ label, htmlFor, labelId, help, children }: { label: string; htmlFor?: string; labelId?: string; help?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-x-10 gap-y-3 py-5 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
      <div>
        {htmlFor
          ? <label htmlFor={htmlFor} className="text-sm font-medium text-slate-900 dark:text-slate-100">{label}</label>
          : <p id={labelId} className="text-sm font-medium text-slate-900 dark:text-slate-100">{label}</p>}
        {help && <div id={htmlFor ? `${htmlFor}-help` : undefined} className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{help}</div>}
      </div>
      <div className="min-w-0 max-w-xl">{children}</div>
    </div>
  );
}

/**
 * The organisation's identity, local time and contacts — settings shared by every member and shown to every collaborator
 * (see docs/architecture/settings.md). Text fields are staged and saved together with "Enregistrer" (only what changed is
 * sent, so another administrator's change to another field is never overwritten); the logo is saved as soon as it is chosen.
 * The backend re-validates everything and records what changed in the audit log.
 */
/** Whose identity this organisation's employees are shown. Always visible to its managers, and always removable by them: a cabinet's white label is never imposed. */
function ClientBrandCard() {
  const t = useT();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data } = useQuery<{ brandedBy: { id: string; name: string; senderName: string } | null }>({ queryKey: ['client-brand'], queryFn: () => apiFetch('/organizations/me/brand'), retry: false });
  const remove = useMutation({
    mutationFn: () => apiFetch('/organizations/me/brand', { method: 'DELETE' }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['client-brand'] }); toast.success(t('L’identité du cabinet est retirée : vos collaborateurs voient de nouveau la vôtre.')); },
    onError: (e) => toast.error(e instanceof Error ? e.message : t('Action impossible')),
  });
  if (!data?.brandedBy) return null;
  return (
    <Section id="org-brand" title={t('Identité affichée à vos collaborateurs')} description={t('Définie par votre prestataire.')}>
      <div className="py-4 text-sm text-slate-700 dark:text-slate-300">
        <p>{t('Vos collaborateurs voient le nom et le logo de')} <strong>{data.brandedBy.name}</strong> {t('sur leurs pages (Mon espace, formations, Cyber League), et les e-mails envoyés au nom de votre organisation partent sous le nom « {sender} ». Les simulations de phishing ne sont jamais concernées.', { sender: data.brandedBy.senderName })}</p>
        <button type="button" onClick={() => remove.mutate()} disabled={remove.isPending} className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800">{t('Afficher ma propre identité')}</button>
      </div>
    </Section>
  );
}

export default function OrganizationGeneralPage() {
  const t = useT();
  const { hasPermission } = useAuth();
  const canSeeEmployees = hasPermission('employees.view');
  const queryClient = useQueryClient();
  const toast = useToast();
  const [draft, setDraft] = useState<Draft>({});
  const [serverError, setServerError] = useState<string | null>(null);
  // The API's validation errors per field (common/validation-errors.ts): shown under the field they concern.
  const [serverFields, setServerFields] = useState<Partial<Record<FieldKey, string>>>({});
  // An error shows once the field has been left, or when "Enregistrer" is pressed — never while the person is still typing.
  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({});
  const [attempted, setAttempted] = useState(false);

  const { data: organization, isError, refetch } = useQuery<Organization>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me') });
  const { data: stats } = useQuery<{ active: number }>({ queryKey: ['employees', 'stats'], queryFn: () => apiFetch('/employees/stats'), enabled: canSeeEmployees });

  const countries = useMemo(() => countryOptions(t.language), [t.language]);
  const countrySet = useMemo(() => new Set(countries.map((c) => c.value)), [countries]);
  const zones = useMemo(() => timeZoneIds(), []);
  const browserZone = useMemo(() => browserTimeZone(), []);

  const name = draft.name ?? organization?.name ?? '';
  const country = draft.country ?? organization?.country ?? 'FR';
  const timezone = draft.timezone ?? organization?.timezone ?? 'Europe/Paris';
  const securityContact = draft.securityContact ?? organization?.contacts?.securityContact ?? '';
  const dpoContact = draft.dpoContact ?? organization?.contacts?.dpoContact ?? '';
  const sendingHours = draft.sendingHours ?? organization?.sendingHours ?? DEFAULT_HOURS;
  const local = validate({ name, country, timezone, securityContact, dpoContact, sendingHours }, countrySet, t);
  const invalidFields = FIELDS.filter((k) => local[k]);
  const shown = (k: FieldKey) => serverFields[k] ?? (local[k] && (touched[k] || attempted) ? local[k] : null);

  const changes = useMemo(() => {
    if (!organization) return {} as Draft;
    const out: Draft = {};
    const trimmed = name.replace(/\s+/g, ' ').trim();
    if (draft.name !== undefined && trimmed !== organization.name) out.name = trimmed;
    if (draft.country !== undefined && country !== organization.country) out.country = country;
    if (draft.timezone !== undefined && timezone !== organization.timezone) out.timezone = timezone;
    if (draft.securityContact !== undefined && clean(securityContact) !== (organization.contacts?.securityContact ?? '')) out.securityContact = clean(securityContact);
    if (draft.dpoContact !== undefined && clean(dpoContact) !== (organization.contacts?.dpoContact ?? '')) out.dpoContact = clean(dpoContact);
    if (draft.sendingHours !== undefined && !sameHours(sendingHours, organization.sendingHours ?? DEFAULT_HOURS)) out.sendingHours = sendingHours;
    return out;
  }, [organization, draft, name, country, timezone, securityContact, dpoContact, sendingHours]);
  const dirty = Object.keys(changes).length > 0;
  const summary = [changes.name && t(FIELD_LABEL.name), changes.country && t(FIELD_LABEL.country), changes.timezone && t(FIELD_LABEL.timezone), changes.sendingHours && t(FIELD_LABEL.sendingHours), changes.securityContact !== undefined && t(FIELD_LABEL.securityContact), changes.dpoContact !== undefined && t(FIELD_LABEL.dpoContact)].filter((x): x is string => Boolean(x));

  const save = useMutation({
    // Only what changed: another administrator's change to another field is never overwritten.
    // An emptied contact is sent as null: it is removed, never silently kept.
    mutationFn: () => apiFetch<Organization>('/organizations/me', { method: 'PATCH', body: JSON.stringify({ ...changes, ...(changes.securityContact === '' ? { securityContact: null } : {}), ...(changes.dpoContact === '' ? { dpoContact: null } : {}) }) }),
    onSuccess: (saved) => {
      queryClient.setQueryData(['organization', 'me'], saved);
      void queryClient.invalidateQueries({ queryKey: ['organizations', 'mine'] });
      setDraft({});
      setServerError(null);
      setServerFields({});
      setTouched({});
      setAttempted(false);
      toast.success(t('Organisation mise à jour.'));
    },
    onError: (cause) => {
      const fields = cause instanceof HttpError ? cause.fields ?? {} : {};
      const known = Object.fromEntries(Object.entries(fields).filter(([k]) => (FIELDS as string[]).includes(k))) as Partial<Record<FieldKey, string>>;
      setServerFields(known);
      // A message under a field is enough; the banner only says what no field explains (network, permission, server).
      setServerError(Object.keys(known).length > 0 ? null : cause instanceof Error ? cause.message : t('Enregistrement impossible. Réessayez.'));
    },
  });

  function onSave() {
    if (invalidFields.length > 0) {
      setAttempted(true);
      document.getElementById(FIELD_INPUT[invalidFields[0]])?.focus();
      return;
    }
    save.mutate();
  }

  const suggestedZone = COUNTRY_DEFAULT_TIME_ZONE[country];
  const countryLabel = countries.find((c) => c.value === country)?.label ?? country;
  const set = (patch: Draft) => {
    setDraft((d) => ({ ...d, ...patch }));
    setServerError(null);
    setServerFields((f) => { const next = { ...f }; for (const k of Object.keys(patch)) delete next[k as FieldKey]; return next; });
  };
  const touch = (k: FieldKey) => setTouched((t) => (t[k] ? t : { ...t, [k]: true }));
  const describedBy = (id: string, k: FieldKey) => `${id}-help${shown(k) ? ` ${id}-error` : ''}`;
  const fieldError = (id: string, k: FieldKey) => shown(k) && <span id={`${id}-error`} className={errorClass}>{shown(k)}</span>;
  const setHours = (next: SendingHours) => { set({ sendingHours: next }); touch('sendingHours'); };

  if (isError) return <p role="alert" className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">{t('Impossible de charger les informations de l’organisation.')} <button type="button" onClick={() => void refetch()} className="font-semibold underline">{t('Réessayer')}</button></p>;

  return (
    <div className="space-y-6">
      <SettingsPageHeader title={t('Général')} description={t('Langue, identité, heure locale et contacts de l’organisation, visibles par vos collaborateurs.')} />

      <Section id="ui-language-section" title={t('Langue')} description={t('Personnelle : elle suit votre compte, dans toutes vos organisations. Elle ne change pas la langue de vos collaborateurs.')}>
        <Row label={t('Langue de l’application')} labelId="ui-language-label" help={t('S’applique tout de suite, sans passer par « Enregistrer ». Les écrans pas encore traduits restent en français.')}>
          <LanguageSwitcher />
        </Row>
      </Section>

      {!organization ? (
        <div role="status" className="h-96 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none"><span className="sr-only">{t('Chargement…')}</span></div>
      ) : (
        <>
          <Section id="org-identity" title={t('Identité')}>
            <Row label={t('Nom de l’organisation')} htmlFor="org-name" help={t('Affiché dans les e-mails à vos collaborateurs, sur leurs pages, dans les rapports et sur les certificats.')}>
              <input id="org-name" value={name} maxLength={NAME_MAX + 20} required autoComplete="organization" aria-invalid={Boolean(shown('name'))} aria-describedby={describedBy('org-name', 'name')} onChange={(e) => set({ name: e.target.value })} onBlur={() => touch('name')} className={inputClass} />
              {fieldError('org-name', 'name')}
            </Row>
            <Row label={t('Logo')} labelId="org-logo-label" help={t('Aux mêmes endroits que le nom ; à défaut, ses initiales. Enregistré dès qu’il est choisi, sans passer par « Enregistrer ».')}>
              <div role="group" aria-labelledby="org-logo-label"><OrganizationLogo id={organization.id} name={organization.name} current={organization.logoUrl} /></div>
            </Row>
            {canSeeEmployees && (
              <Row label={t('Effectif')} labelId="org-headcount-label" help={t('Calculé à partir de la liste des employés : rien à saisir.')}>
                <p className="flex min-h-11 flex-wrap items-center gap-x-3 text-sm text-slate-700 dark:text-slate-300">
                  <span><strong className="font-semibold text-slate-900 dark:text-slate-100">{stats ? stats.active : '…'}</strong> {t('{count, plural, one {collaborateur actif} other {collaborateurs actifs}}', { count: stats?.active ?? 0 })}</span>
                  <Link href="/employees" className="font-medium text-violet-700 hover:underline dark:text-violet-300">{t('Gérer les employés')}</Link>
                </p>
              </Row>
            )}
          </Section>

          <Section id="org-time" title={t('Heure locale')} description={t('Le fuseau dans lequel l’organisation compte ses jours, ses mois et ses envois.')}>
            <Row label={t('Pays')} htmlFor="org-country" help={t('Propose le fuseau horaire et, pour la France, le kit « Conformité France » de la Cyber League (information des salariés et du CSE).')}>
              <select id="org-country" value={country} aria-invalid={Boolean(shown('country'))} aria-describedby={describedBy('org-country', 'country')} onChange={(e) => { set({ country: e.target.value }); touch('country'); }} className={inputClass}>
                {!countrySet.has(country) && <option value={country}>{t('Pays à choisir')}</option>}
                {countries.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
              {fieldError('org-country', 'country')}
            </Row>

            <Row label={t('Fuseau horaire')} htmlFor="org-timezone" help={isTimeZone(timezone) ? t('Actuellement {offset}. Tapez une ville ou une région pour chercher (ex. Paris, Montreal, Reunion).', { offset: utcOffsetLabel(timezone) }) : t('Tapez une ville ou une région pour chercher (ex. Paris, Montreal, Reunion).')}>
              <input id="org-timezone" list="org-timezones" value={timezone} spellCheck={false} autoComplete="off" aria-invalid={Boolean(shown('timezone'))} aria-describedby={describedBy('org-timezone', 'timezone')} onChange={(e) => set({ timezone: e.target.value.trim() })} onBlur={() => touch('timezone')} className={inputClass} />
              <datalist id="org-timezones">
                {zones.map((z) => <option key={z} value={z}>{`${utcOffsetLabel(z)} · ${zoneCity(z)}`}</option>)}
              </datalist>
              {fieldError('org-timezone', 'timezone')}
              {((suggestedZone && suggestedZone !== timezone) || (browserZone && browserZone !== timezone && browserZone !== suggestedZone)) && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {suggestedZone && suggestedZone !== timezone && (
                    <button type="button" onClick={() => { set({ timezone: suggestedZone }); touch('timezone'); }} className="min-h-9 rounded-lg border border-violet-200 px-2.5 text-xs font-semibold text-violet-700 hover:bg-violet-50 dark:border-violet-900 dark:text-violet-300 dark:hover:bg-violet-950/40">{t('Utiliser {city} (proposé pour {country})', { city: zoneCity(suggestedZone), country: countryLabel })}</button>
                  )}
                  {browserZone && browserZone !== timezone && browserZone !== suggestedZone && (
                    <button type="button" onClick={() => { set({ timezone: browserZone }); touch('timezone'); }} className="min-h-9 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{t('Utiliser celui de votre navigateur ({city})', { city: zoneCity(browserZone) })}</button>
                  )}
                </div>
              )}
              {changes.timezone && (
                <p role="status" className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                  <AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0" />
                  <span>{t('Nouveau fuseau : {zone} ({offset}). Les prochains rapports et saisons seront découpés selon ce fuseau ; les mois déjà clos ne changent pas, et les automatisations existantes gardent le fuseau avec lequel elles ont été créées.', { zone: changes.timezone, offset: utcOffsetLabel(changes.timezone) })}</span>
                </p>
              )}
              <details className="group mt-3 text-xs text-slate-600 dark:text-slate-400">
                <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded font-medium text-slate-700 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:text-slate-100 [&::-webkit-details-marker]:hidden">
                  <span aria-hidden className="transition-transform group-open:rotate-90 motion-reduce:transition-none">›</span>{t('Ce que le fuseau horaire change')}
                </summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 leading-5">
                  <li><strong className="font-semibold">{t('Rapports :')}</strong> {t('les jours et les mois sont découpés dans ce fuseau ; le rapport mensuel automatique part le 1er du mois, heure locale.')}</li>
                  <li><strong className="font-semibold">{t('Cyber League :')}</strong> {t('les saisons mensuelles et les semaines commencent à minuit dans ce fuseau.')}</li>
                  <li><strong className="font-semibold">{t('Campagnes programmées :')}</strong> {t('la date et l’heure d’envoi que vous saisissez sont celles de ce fuseau.')}</li>
                  <li><strong className="font-semibold">{t('Automatisations :')}</strong> {t('fuseau proposé pour chaque nouveau programme, dont les envois suivent l’heure locale.')}</li>
                </ul>
              </details>
            </Row>

            <Row label={t('Heures d’envoi des rappels')} labelId="org-hours-label" help={t('Les rappels de formation automatiques ne partent que sur ces créneaux, en heure locale ; un rappel dû la nuit ou le week-end attend le suivant. Un envoi que vous déclenchez vous-même part immédiatement.')}>
              <fieldset aria-labelledby="org-hours-label" aria-describedby={shown('sendingHours') ? 'org-hours-error' : undefined}>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('Jours d’envoi')}>
                  {WEEKDAYS.map((w) => {
                    const on = sendingHours.days.includes(w.d);
                    return <button key={w.d} type="button" aria-pressed={on} aria-label={t(w.long)} onClick={() => setHours({ ...sendingHours, days: on ? sendingHours.days.filter((d) => d !== w.d) : [...sendingHours.days, w.d].sort((a, b) => a - b) })} className={`min-h-10 min-w-11 rounded-lg px-2.5 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-1 ${on ? 'bg-slate-950 text-white dark:bg-violet-600' : 'border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{t(w.short)}</button>;
                  })}
                </div>
                <div className="mt-3 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                  <label htmlFor="org-hours-start">{t('de')}</label>
                  <select id="org-hours-start" value={sendingHours.start} onChange={(e) => setHours({ ...sendingHours, start: Number(e.target.value) })} className="h-10 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
                    {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h, t.language)}</option>)}
                  </select>
                  <label htmlFor="org-hours-end">{t('à')}</label>
                  <select id="org-hours-end" value={sendingHours.end} onChange={(e) => setHours({ ...sendingHours, end: Number(e.target.value) })} className="h-10 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
                    {Array.from({ length: 24 }, (_, i) => i + 1).map((h) => <option key={h} value={h}>{hourLabel(h, t.language)}</option>)}
                  </select>
                </div>
                {shown('sendingHours') && <span id="org-hours-error" className={errorClass}>{shown('sendingHours')}</span>}
              </fieldset>
            </Row>
          </Section>

          <Section id="org-contacts" title={t('Contacts')} description={t('Facultatifs : un champ vide n’est affiché nulle part.')}>
            <Row label={t('Contact sécurité')} htmlFor="org-security-contact" help={t('Indiqué à vos collaborateurs sur la page qui suit une simulation : « en cas de doute, contactez… ».')}>
              <input id="org-security-contact" value={securityContact} maxLength={CONTACT_MAX + 20} placeholder={t('securite@entreprise.fr ou Équipe SSI, poste 4242')} aria-invalid={Boolean(shown('securityContact'))} aria-describedby={describedBy('org-security-contact', 'securityContact')} onChange={(e) => set({ securityContact: e.target.value })} onBlur={() => touch('securityContact')} className={inputClass} />
              {fieldError('org-security-contact', 'securityContact')}
            </Row>
            <Row label={t('Contact RGPD (DPO)')} htmlFor="org-dpo-contact" help={t('Repris dans les notes d’information de la Cyber League (salariés et CSE) pour l’exercice des droits.')}>
              <input id="org-dpo-contact" type="email" value={dpoContact} maxLength={CONTACT_MAX + 20} placeholder={t('dpo@entreprise.fr')} autoComplete="off" aria-invalid={Boolean(shown('dpoContact'))} aria-describedby={describedBy('org-dpo-contact', 'dpoContact')} onChange={(e) => set({ dpoContact: e.target.value })} onBlur={() => touch('dpoContact')} className={inputClass} />
              {fieldError('org-dpo-contact', 'dpoContact')}
            </Row>
          </Section>

          <ClientBrandCard />

          {serverError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">{serverError}</p>}
          <SaveBar
            dirty={dirty}
            saving={save.isPending}
            summary={summary}
            error={(attempted && invalidFields.length > 0) || Object.keys(serverFields).length > 0 ? t('À corriger : {fields}', { fields: [...new Set([...invalidFields, ...(Object.keys(serverFields) as FieldKey[])])].map((k) => t(FIELD_LABEL[k])).join(', ') }) : null}
            onSave={onSave}
            onCancel={() => { setDraft({}); setServerError(null); setServerFields({}); setTouched({}); setAttempted(false); }}
          />
        </>
      )}
    </div>
  );
}
