"use client";

import Link from 'next/link';
import { Building2, RotateCcw } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, getAccessToken, getStoredUser, HttpError, storeSession } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { useToast } from '../../../../../lib/toast-context';
import { useLocale, useT } from '../../../../../lib/i18n';
import { MEMBER_AVATARS_KEY } from '../../../../../lib/member-avatars';
import { ProfilePhoto, type AvatarDraft } from '../../../../../components/settings/ProfilePhoto';
import { SettingsPageHeader } from '../../../../../components/settings/SettingsPageHeader';
import { SaveBar } from '../../../../../components/settings/SaveBar';
import type { MyOrganization } from '../../../../../components/OrgSwitcher';

type Me = { id: string; name: string; firstName: string; lastName: string; email: string; avatarDataUrl: string | null; createdAt: string };

/** Each part's maximum — the API's (api/src/users/person-name.ts NAME_PART_MAX). */
const NAME_MAX = 120;
/** Same normalisation as the API: trimmed, inner spaces collapsed. */
const normalize = (value: string) => value.replace(/\s+/g, ' ').trim();
const inputClass = (invalid: boolean) => `h-11 w-full rounded-lg border bg-white px-3 text-sm text-slate-900 outline-none focus:ring-2 dark:bg-slate-900 dark:text-slate-100 ${invalid ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-400/30' : 'border-slate-200 focus:border-violet-400 focus:ring-violet-400/30 dark:border-slate-800'}`;

/** Purely personal: name, photo, e-mail, account creation date. Independent of the organization currently
 * selected — the OWNER/ADMIN of an organization does not make these organizational data (see
 * docs/architecture/settings.md, "Règle fondamentale"). */
export default function ProfilePage() {
  const t = useT();
  const locale = useLocale();
  const { user, hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: me, isLoading, isError, refetch } = useQuery<Me>({ queryKey: ['me'], queryFn: () => apiFetch('/me') });
  const { data: myOrganizations } = useQuery<MyOrganization[]>({ queryKey: ['organizations', 'mine'], queryFn: () => apiFetch('/organizations/mine') });

  const [firstNameOverride, setFirstNameOverride] = useState<string | null>(null);
  const [lastNameOverride, setLastNameOverride] = useState<string | null>(null);
  const [avatarDraft, setAvatarDraft] = useState<AvatarDraft>(undefined);
  /** What the API refused, by field (its `fields`), until the person edits that field again. */
  const [serverErrors, setServerErrors] = useState<Partial<Record<'firstName' | 'lastName', string>>>({});
  const firstNameRef = useRef<HTMLInputElement>(null);

  const firstName = firstNameOverride ?? me?.firstName ?? '';
  const lastName = lastNameOverride ?? me?.lastName ?? '';
  const firstNameDirty = me !== undefined && firstNameOverride !== null && normalize(firstNameOverride) !== me.firstName;
  const lastNameDirty = me !== undefined && lastNameOverride !== null && normalize(lastNameOverride) !== me.lastName;
  const avatarDirty = me !== undefined && avatarDraft !== undefined && avatarDraft !== (me.avatarDataUrl ?? null);
  const dirty = firstNameDirty || lastNameDirty || avatarDirty;
  // A first name is required (an emptied field used to be silently ignored); a last name may stay empty.
  const firstNameError = serverErrors.firstName ?? (firstNameOverride !== null && normalize(firstNameOverride) === '' ? t('Le prénom est obligatoire.') : null);
  const lastNameError = serverErrors.lastName ?? null;
  const formError = firstNameError ?? lastNameError;

  /** After a save (or the part of it that went through): the session the top bar reads its name from, and the photo map the
   * top bar and the members pages read photos from. */
  function refreshEverywhere(next: { firstName?: string; lastName?: string; avatar?: string | null }) {
    void queryClient.invalidateQueries({ queryKey: ['me'] });
    void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    if (next.avatar !== undefined) void queryClient.invalidateQueries({ queryKey: MEMBER_AVATARS_KEY });
    const token = getAccessToken();
    const stored = getStoredUser();
    if (!token || !stored) return;
    const first = next.firstName ?? stored.firstName ?? me?.firstName ?? '';
    const last = next.lastName ?? stored.lastName ?? me?.lastName ?? '';
    const named = next.firstName !== undefined || next.lastName !== undefined;
    if (named) storeSession({ accessToken: token, user: { ...stored, firstName: first, lastName: last, name: `${first} ${last}`.trim() } });
  }

  const save = useMutation({
    // Name first, then photo: if the photo is refused, the name that went through is kept as saved (not shown as still pending).
    mutationFn: async () => {
      if (firstNameDirty || lastNameDirty) {
        const patch: { firstName?: string; lastName?: string } = {};
        if (firstNameDirty) patch.firstName = normalize(firstName);
        if (lastNameDirty) patch.lastName = normalize(lastName);
        const saved = await apiFetch<{ firstName: string; lastName: string }>('/me', { method: 'PUT', body: JSON.stringify(patch) });
        setFirstNameOverride(null);
        setLastNameOverride(null);
        refreshEverywhere({ firstName: saved.firstName, lastName: saved.lastName });
      }
      if (avatarDirty) {
        if (avatarDraft === null) await apiFetch('/me/avatar', { method: 'DELETE' });
        else await apiFetch('/me/avatar', { method: 'PUT', body: JSON.stringify({ dataUrl: avatarDraft }) });
        refreshEverywhere({ avatar: avatarDraft ?? null });
        setAvatarDraft(undefined);
      }
    },
    onSuccess: () => toast.success(t('Profil mis à jour.')),
    onError: (cause) => {
      const fields = cause instanceof HttpError ? cause.fields : undefined;
      if (fields && (fields.firstName || fields.lastName)) setServerErrors({ firstName: fields.firstName, lastName: fields.lastName });
      toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible'));
    },
  });
  const cancel = () => { setFirstNameOverride(null); setLastNameOverride(null); setAvatarDraft(undefined); setServerErrors({}); };
  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!dirty || save.isPending) return;
    if (formError) { firstNameRef.current?.focus(); return; }
    save.mutate();
  }

  if (isLoading) {
    return (
      <div className="space-y-6" role="status" aria-label={t('Chargement du profil')}>
        <SettingsPageHeader title={t('Profil')} description={t('Vos informations personnelles.')} />
        <div className="h-52 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />
      </div>
    );
  }
  if (isError || !me) {
    return (
      <div className="space-y-6">
        <SettingsPageHeader title={t('Profil')} description={t('Vos informations personnelles.')} />
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          <p>{t('Votre profil n’a pas pu être chargé.')}</p>
          <button type="button" onClick={() => void refetch()} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 font-semibold hover:bg-rose-100 dark:border-rose-500/30 dark:bg-slate-900"><RotateCcw size={14} aria-hidden />{t('Réessayer')}</button>
        </div>
      </div>
    );
  }

  const showOrganizationsLink = (myOrganizations?.length ?? 0) > 1 || Boolean(user?.canCreateOrganizations);
  const canCorrectEmail = hasPermission('users.edit');
  const summary = [firstNameDirty && t('Prénom'), lastNameDirty && t('Nom'), avatarDirty && t('Photo')].filter((s): s is string => Boolean(s));

  return (
    <form className="space-y-6" onSubmit={submit} noValidate>
      <SettingsPageHeader title={t('Profil')} description={t('Vos informations personnelles.')} />

      <section aria-labelledby="identity-title" className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h3 id="identity-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Identité')}</h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('Votre nom tel que vos collègues le voient dans l’application.')}</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="profile-first-name" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Prénom')}</label>
            <input
              ref={firstNameRef} id="profile-first-name" value={firstName} maxLength={NAME_MAX} autoComplete="given-name" required
              aria-invalid={Boolean(firstNameError)} aria-describedby={firstNameError ? 'profile-first-name-error' : undefined}
              onChange={(e) => { setFirstNameOverride(e.target.value); setServerErrors((s) => ({ ...s, firstName: undefined })); }}
              className={inputClass(Boolean(firstNameError))}
            />
            {firstNameError && <p id="profile-first-name-error" className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{firstNameError}</p>}
          </div>
          <div>
            <label htmlFor="profile-last-name" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Nom')}</label>
            <input
              id="profile-last-name" value={lastName} maxLength={NAME_MAX} autoComplete="family-name"
              aria-invalid={Boolean(lastNameError)} aria-describedby={lastNameError ? 'profile-last-name-error' : undefined}
              onChange={(e) => { setLastNameOverride(e.target.value); setServerErrors((s) => ({ ...s, lastName: undefined })); }}
              className={inputClass(Boolean(lastNameError))}
            />
            {lastNameError && <p id="profile-last-name-error" className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{lastNameError}</p>}
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="profile-email" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Adresse e-mail')}</label>
            <input id="profile-email" value={me.email} readOnly aria-describedby="profile-email-help" className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300" />
            {/* Said in clear, not in a tooltip nobody can reach by keyboard or on a phone. */}
            <p id="profile-email-help" className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {t('C’est votre adresse de connexion. Pour la corriger, demandez à un administrateur de votre organisation : il la modifie depuis la liste des membres ; vous êtes prévenu sur l’ancienne comme sur la nouvelle adresse, et vous vous reconnectez avec la nouvelle.')}
              {canCorrectEmail && <> <Link href={`/settings/organization/users/${me.id}`} className="font-semibold text-violet-700 hover:underline dark:text-violet-400">{t('Corriger mon adresse')}</Link></>}
            </p>
          </div>
        </div>
        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">{t('Compte créé le {date}.', { date: new Date(me.createdAt).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) })}</p>
      </section>

      <ProfilePhoto name={me.name} current={me.avatarDataUrl} draft={avatarDraft} onDraft={setAvatarDraft} />

      {showOrganizationsLink && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Vos organisations')}</h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('{count, plural, one {# organisation liée à votre compte.} other {# organisations liées à votre compte.}}', { count: myOrganizations?.length ?? 0 })}</p>
            </div>
            <Link href="/organizations" className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"><Building2 size={13} />{t('Gérer')}</Link>
          </div>
        </section>
      )}

      {/* A hidden submit makes Enter in a field save, like any form. */}
      <button type="submit" hidden aria-hidden tabIndex={-1} />
      <SaveBar dirty={dirty || Boolean(firstNameError)} saving={save.isPending} summary={summary} error={formError} onSave={() => submit()} onCancel={cancel} />
    </form>
  );
}
