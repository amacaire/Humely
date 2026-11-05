"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, CircleAlert } from 'lucide-react';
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

type InviteResult = { email: string; status: string };
const OK_STATUSES = new Set(['SENT', 'REFRESHED']);

/**
 * "Inviter des membres": one or several addresses, one level of access, an e-mail with a one-time link. Nobody types a password for somebody
 * else any more — the person chooses their own from the link (and an existing Humely account just confirms with its usual one).
 */
export default function InviteMembersPage() {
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

  const emailError = touched && parsed.valid.length === 0 ? 'Saisissez au moins une adresse e-mail valide.' : touched && parsed.invalid.length > 0 ? `Adresse${parsed.invalid.length > 1 ? 's' : ''} illisible${parsed.invalid.length > 1 ? 's' : ''} : ${parsed.invalid.join(', ')}` : '';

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
        toast.success(done.length > 1 ? `${done.length} invitations envoyées.` : 'Invitation envoyée.');
        router.push('/settings/organization/users');
      } else {
        setResults(done);
      }
    },
    onError: (cause) => { setConfirming(false); toast.error(cause instanceof Error ? cause.message : 'Invitation impossible'); },
  });

  const consequences = access ? sensitiveConsequences(null, { role: fromChoice(access.choice).role, effective: access.effective }) : [];

  function submit() {
    if (!canInvite || !access) return;
    setTouched(true);
    if (parsed.valid.length === 0 || parsed.invalid.length > 0) return;
    if (consequences.length > 0) setConfirming(true);
    else inviteMutation.mutate();
  }

  return (
    <div className="space-y-6 pb-20">
      <Link href="/settings/organization/users" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft size={14} />Retour aux membres</Link>
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Inviter des membres</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Chaque personne reçoit un e-mail avec un lien personnel, valable 7 jours, pour créer son compte et choisir son mot de passe.</p>
      </div>

      {!canInvite && <p className="rounded-xl bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">Vous n&apos;avez pas le droit « Créer des utilisateurs » — lecture seule.</p>}

      {results && (
        <section aria-live="polite" className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Résultat</h3>
          <ul className="mt-3 space-y-2">
            {results.map((r) => (
              <li key={r.email} className="flex items-start gap-2 text-xs">
                {OK_STATUSES.has(r.status) ? <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden /> : <CircleAlert size={14} className="mt-0.5 shrink-0 text-amber-600" aria-hidden />}
                <span><span className="font-semibold text-slate-800 dark:text-slate-200">{r.email}</span> — {INVITE_STATUS_LABEL[r.status] ?? r.status}</span>
              </li>
            ))}
          </ul>
          <Link href="/settings/organization/users" className="mt-4 inline-block text-xs font-semibold text-violet-700 hover:underline">Voir la liste des membres</Link>
        </section>
      )}

      <fieldset disabled={!canInvite} className="m-0 min-w-0 space-y-6 border-0 p-0">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Adresses e-mail</h3>
          <label htmlFor="invite-emails" className="mt-3 block text-xs font-semibold text-slate-600 dark:text-slate-400">Une ou plusieurs adresses (une par ligne, ou séparées par des virgules)</label>
          <textarea id="invite-emails" rows={4} value={raw} onChange={(e) => setRaw(e.target.value)} onBlur={() => setTouched(true)} aria-invalid={Boolean(emailError)} aria-describedby={emailError ? 'invite-emails-error' : undefined} placeholder={'marie.dupont@entreprise.fr\njean.martin@entreprise.fr'} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-900" />
          {emailError && <p id="invite-emails-error" className="mt-1 text-xs text-rose-600">{emailError}</p>}
          {parsed.valid.length > 0 && !emailError && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{parsed.valid.length} personne{parsed.valid.length > 1 ? 's' : ''} recevr{parsed.valid.length > 1 ? 'ont' : 'a'} la même invitation, avec les accès choisis ci-dessous.</p>}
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
        ) : <p className="text-sm text-slate-400">Chargement…</p>}
      </fieldset>

      <div className="sticky bottom-4 z-10 flex items-center justify-end gap-2 rounded-2xl border border-slate-200 bg-white/95 px-5 py-3 shadow-lg backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <Link href="/settings/organization/users" className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800">Annuler</Link>
        <button type="button" onClick={submit} disabled={!canInvite || !access || inviteMutation.isPending} className="rounded-xl bg-slate-950 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40">{inviteMutation.isPending ? 'Envoi…' : parsed.valid.length > 1 ? `Envoyer ${parsed.valid.length} invitations` : 'Envoyer l’invitation'}</button>
      </div>

      {confirming && (
        <ConfirmActionDialog
          tone="danger"
          title="Confirmer ces droits ?"
          description={`${parsed.valid.length > 1 ? `Ces ${parsed.valid.length} personnes auront` : 'Cette personne aura'} les accès suivants dès l’acceptation de l’invitation.`}
          details={consequences}
          confirmLabel="Envoyer l’invitation"
          pending={inviteMutation.isPending}
          onCancel={() => setConfirming(false)}
          onConfirm={() => inviteMutation.mutate()}
        />
      )}
    </div>
  );
}
