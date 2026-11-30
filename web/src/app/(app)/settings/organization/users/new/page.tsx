"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, CircleAlert } from 'lucide-react';
import { focusRing, primaryButton, quietButton } from '../../../../../../components/ui/button-styles';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../../../lib/api';
import { useAuth } from '../../../../../../lib/auth-context';
import { useToast } from '../../../../../../lib/toast-context';
import { toGrantsRevokes, type Catalog } from '../../../../../../lib/access';
import { INVITE_STATUS_LABEL, parseEmails } from '../../../../../../lib/members';
import { ConfirmActionDialog } from '../../../../../../components/campaigns/ConfirmActionDialog';
import { AccessEditor, type AccessValue } from '../../../../../../components/access/AccessEditor';
import { baselineOf, fromChoice, type CustomRole } from '../../../../../../components/access/roles';
import { sensitiveConsequences } from '../../../../../../components/access/sensitive';
import { useT } from '../../../../../../lib/i18n';

type InviteResult = { email: string; status: string };
const OK_STATUSES = new Set(['SENT', 'REFRESHED']);

/**
 * "Inviter des membres": one or several addresses, one level of access, an e-mail with a one-time link. Nobody types a password for somebody
 * else any more — the person chooses their own from the link (and an existing Humely account just confirms with its usual one).
 */
export default function InviteMembersPage() {
  const t = useT();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user: me, hasPermission } = useAuth();
  const canInvite = hasPermission('users.create');

  const { data: catalog } = useQuery<Catalog>({ queryKey: ['permission-catalog'], queryFn: () => apiFetch('/users/permission-catalog') });
  const { data: customRoles = [] } = useQuery<CustomRole[]>({ queryKey: ['custom-roles'], queryFn: () => apiFetch('/custom-roles') });

  const [raw, setRaw] = useState('');
  const [edited, setEdited] = useState<AccessValue | null>(null);
  // Untouched scope is omitted from the request: the server then applies its own default
  // (everyone — or, for an inviter who is themselves scoped, the inviter's own scope).
  const [scopeTouched, setScopeTouched] = useState(false);
  const [touched, setTouched] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [results, setResults] = useState<InviteResult[] | null>(null);

  const parsed = useMemo(() => parseEmails(raw), [raw]);
  const access: AccessValue | null = edited ?? (catalog ? { choice: 'ANALYST', effective: new Set(catalog.roleDefaults.ANALYST ?? []), scopedGroupIds: null } : null);

  const emailError = touched && parsed.valid.length === 0 ? t('Saisissez au moins une adresse e-mail valide.') : touched && parsed.invalid.length > 0 ? t('{count, plural, one {Adresse illisible : {list}} other {Adresses illisibles : {list}}}', { count: parsed.invalid.length, list: parsed.invalid.join(', ') }) : '';

  const inviteMutation = useMutation({
    mutationFn: () => {
      const { role, customRoleId } = fromChoice(access!.choice);
      const { grants, revokes } = toGrantsRevokes(baselineOf(access!.choice, catalog!, customRoles), access!.effective);
      return apiFetch<{ results: InviteResult[] }>('/users/invitations', {
        method: 'POST',
        body: JSON.stringify({
          emails: parsed.valid, role,
          ...(customRoleId ? { customRoleId } : {}),
          ...(grants.length || revokes.length ? { permissionGrants: grants, permissionRevokes: revokes } : {}),
          ...(scopeTouched ? { scopedGroupIds: access!.scopedGroupIds } : {}),
        }),
      });
    },
    onSuccess: ({ results: done }) => {
      queryClient.invalidateQueries({ queryKey: ['invitations'] });
      setConfirming(false);
      if (done.every((r) => OK_STATUSES.has(r.status))) {
        toast.success(t('{count, plural, one {Invitation envoyée.} other {# invitations envoyées.}}', { count: done.length }));
        router.push('/settings/organization/users');
      } else {
        setResults(done);
      }
    },
    onError: (cause) => { setConfirming(false); toast.error(cause instanceof Error ? cause.message : t('Invitation impossible')); },
  });

  const consequences = access ? sensitiveConsequences(null, { role: fromChoice(access.choice).role, effective: access.effective }).map((c) => t(c)) : [];

  function submit() {
    if (!canInvite || !access) return;
    setTouched(true);
    if (parsed.valid.length === 0 || parsed.invalid.length > 0) return;
    if (consequences.length > 0) setConfirming(true);
    else inviteMutation.mutate();
  }

  return (
    <div className="space-y-6 pb-20">
      <Link href="/settings/organization/users" className={`inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-semibold text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-slate-100 ${focusRing}`}><ArrowLeft size={15} aria-hidden />{t('Retour aux membres')}</Link>
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('Inviter des membres')}</h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Chaque personne reçoit un e-mail avec un lien personnel, valable 7 jours, pour créer son compte et choisir son mot de passe.')}</p>
      </div>

      {!canInvite && <p role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">{t("Vous n'avez pas le droit « Créer des utilisateurs » — lecture seule.")}</p>}

      {results && (
        <section aria-live="polite" className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">{t('Résultat')}</h2>
          <ul className="mt-3 space-y-2">
            {results.map((r) => (
              <li key={r.email} className="flex items-start gap-2 text-sm">
                {OK_STATUSES.has(r.status) ? <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden /> : <CircleAlert size={14} className="mt-0.5 shrink-0 text-amber-600" aria-hidden />}
                <span><span className="font-semibold text-slate-800 dark:text-slate-200">{r.email}</span> — {INVITE_STATUS_LABEL[r.status] ? t(INVITE_STATUS_LABEL[r.status]) : r.status}</span>
              </li>
            ))}
          </ul>
          <Link href="/settings/organization/users" className={`mt-4 inline-block rounded text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300 ${focusRing}`}>{t('Voir la liste des membres')}</Link>
        </section>
      )}

      <fieldset disabled={!canInvite} className="m-0 min-w-0 space-y-6 border-0 p-0">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">{t('Adresses e-mail')}</h2>
          <label htmlFor="invite-emails" className="mt-3 block text-sm text-slate-700 dark:text-slate-300">{t('Une ou plusieurs adresses (une par ligne, ou séparées par des virgules)')}</label>
          <textarea id="invite-emails" rows={4} value={raw} onChange={(e) => setRaw(e.target.value)} onBlur={() => setTouched(true)} aria-invalid={Boolean(emailError)} aria-describedby={emailError ? 'invite-emails-error' : undefined} placeholder={t('marie.dupont@entreprise.fr\njean.martin@entreprise.fr')} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-900" />
          {emailError && <p id="invite-emails-error" role="alert" className="mt-1.5 text-sm text-rose-700 dark:text-rose-300">{emailError}</p>}
          {parsed.valid.length > 0 && !emailError && <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">{t('{count, plural, one {# personne recevra la même invitation, avec les accès choisis ci-dessous.} other {# personnes recevront la même invitation, avec les accès choisis ci-dessous.}}', { count: parsed.valid.length })}</p>}
        </section>

        {access && catalog ? (
          <AccessEditor
            catalog={catalog}
            customRoles={customRoles}
            value={access}
            onChange={(next) => { if (next.scopedGroupIds !== access.scopedGroupIds) setScopeTouched(true); setEdited(next); }}
            canManageRoles={hasPermission('administration.roles.manage')}
            canManagePermissions={hasPermission('administration.permissions.manage')}
            myPermissions={new Set(me?.permissions ?? [])}
            readOnly={!canInvite}
          />
        ) : <p className="text-sm text-slate-400">{t('Chargement…')}</p>}
      </fieldset>

      <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 px-5 py-3 shadow-xl shadow-slate-900/10 backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
        <p className="hidden text-sm text-slate-600 sm:block dark:text-slate-400">{parsed.valid.length > 0 ? t('{count, plural, one {# invitation à envoyer} other {# invitations à envoyer}}', { count: parsed.valid.length }) : t('Aucune adresse saisie.')}</p>
        <div className="ml-auto flex items-center gap-2">
        <Link href="/settings/organization/users" className={quietButton}>{t('Annuler')}</Link>
        <button type="button" onClick={submit} disabled={!canInvite || !access || inviteMutation.isPending} className={primaryButton}>{inviteMutation.isPending ? t('Envoi…') : parsed.valid.length > 1 ? t('Envoyer {count} invitations', { count: parsed.valid.length }) : t('Envoyer l’invitation')}</button>
        </div>
      </div>

      {confirming && (
        <ConfirmActionDialog
          tone="danger"
          title={t('Confirmer ces droits ?')}
          description={t('{count, plural, one {Cette personne aura} other {Ces # personnes auront}} les accès suivants dès l’acceptation de l’invitation.', { count: parsed.valid.length })}
          details={consequences}
          confirmLabel={t('Envoyer l’invitation')}
          pending={inviteMutation.isPending}
          onCancel={() => setConfirming(false)}
          onConfirm={() => inviteMutation.mutate()}
        />
      )}
    </div>
  );
}
