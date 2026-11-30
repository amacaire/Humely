"use client";

import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, History, ShieldAlert, ShieldCheck, ShieldOff, UserRound } from 'lucide-react';
import { useState } from 'react';
import { apiFetch } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { useLocale, useT } from '../../../../../lib/i18n';
import { useToast } from '../../../../../lib/toast-context';
import { ConfirmDialog } from '../../../../../components/ui/ConfirmDialog';
import { Dotted } from '../../../../../components/access/kit/marks';
import { focusRing, panel } from '../../../../../components/ui/button-styles';

type Organization = { name: string; requireMfa: boolean };
type Users = Array<{ id: string }>;
type LastChange = { items: Array<{ actorEmail: string; createdAt: string }> };

/** One of the two choices of the rule, as a card of a radio group: what it means for members, the current one marked in words. */
function Choice({ selected, disabled, icon: Icon, title, text, current, onSelect }: { selected: boolean; disabled: boolean; icon: typeof ShieldCheck; title: string; text: string; current: string; onSelect: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={`relative flex h-full flex-col rounded-2xl border p-5 text-left transition-colors motion-reduce:transition-none ${focusRing} focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 ${selected ? 'border-violet-500 bg-violet-50/50 ring-1 ring-violet-500 dark:bg-violet-500/10' : 'border-slate-200 bg-white hover:border-slate-300 disabled:hover:border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600'} disabled:cursor-not-allowed`}
    >
      <span className="flex items-start justify-between gap-3">
        <span aria-hidden className={`flex h-10 w-10 items-center justify-center rounded-xl ${selected ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/25 dark:text-violet-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}><Icon size={19} /></span>
        {selected ? <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-800 dark:text-violet-200"><Check size={14} aria-hidden />{current}</span> : <span aria-hidden className="h-4 w-4 rounded-full border border-slate-300 dark:border-slate-600" />}
      </span>
      <span className="mt-4 text-base font-semibold text-slate-950 dark:text-slate-100">{title}</span>
      <span className="mt-1 text-sm leading-6 text-slate-700 dark:text-slate-300">{text}</span>
    </button>
  );
}

/**
 * Configuration › Membres & accès › Authentification: the organisation's rule on multi-factor authentication — never a member's own MFA (that is Mon compte › Sécurité).
 * The rule is a choice between two states, each said by what it means for members; changing it asks first, in both directions, because turning it on logs people out of
 * open sessions and turning it off lowers the protection of every account. See docs/architecture/settings.md §"Distinction MFA".
 */
export default function OrganizationSecurityPage() {
  const t = useT();
  const locale = useLocale();
  const { hasPermission, user } = useAuth();
  // The MFA policy is an owner's decision (PUT /organizations/me/security-policy re-checks the role server-side).
  const canManage = hasPermission('organization.settings.manage') && user?.role === 'OWNER';
  const canSeeAudit = hasPermission('administration.audit.view');
  const toast = useToast();
  const [confirm, setConfirm] = useState<'on' | 'off' | null>(null);
  const queryClient = useQueryClient();

  const { data: organization } = useQuery<Organization>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me') });
  const { data: members } = useQuery<Users>({ queryKey: ['users'], queryFn: () => apiFetch('/users'), enabled: hasPermission('users.view'), retry: false });
  // When the rule last changed and by whom — read from the journal itself, only for someone who may read it.
  const last = useQuery<LastChange>({ queryKey: ['audit-log', 'mfa-policy'], queryFn: () => apiFetch('/audit-log?actions=MFA_POLICY_CHANGED&limit=1&page=1'), enabled: canSeeAudit, retry: false, staleTime: 30_000 });

  const updateRequireMfa = useMutation({
    mutationFn: (requireMfa: boolean) => apiFetch('/organizations/me/security-policy', { method: 'PUT', body: JSON.stringify({ requireMfa }) }),
    onSuccess: () => {
      toast.success(t('Politique mise à jour.'));
      queryClient.invalidateQueries({ queryKey: ['organization', 'me'] });
      queryClient.invalidateQueries({ queryKey: ['audit-log'] });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Mise à jour impossible')),
  });

  const required = organization?.requireMfa ?? false;
  const lastChange = last.data?.items?.[0];
  const when = (iso: string) => new Date(iso).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' });
  const busy = !organization || updateRequireMfa.isPending;

  return (
    <div className="space-y-8">
      <p className="text-sm text-slate-600 dark:text-slate-400">
        {organization ? <Dotted parts={[
          <strong key="r" className="font-semibold text-slate-950 dark:text-slate-100">{required ? t('MFA obligatoire') : t('MFA facultative')}</strong>,
          members ? t('S’applique à {count, plural, one {# membre} other {# membres}}', { count: members.length }) : t('S’applique à tous les membres'),
        ]} /> : t('Chargement…')}
      </p>

      <section id="mfa-section" aria-labelledby="mfa-title" className="space-y-4">
        <div>
          <h2 id="mfa-title" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('Authentification multifacteur (MFA)')}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">{t('La MFA demande un second code, généré par une application, en plus du mot de passe : un mot de passe volé ne suffit plus pour entrer.')}</p>
        </div>

        <div id="mfa-policy" role="radiogroup" aria-label={t('Règle de MFA de l’organisation')} className="grid gap-3 sm:grid-cols-2">
          <Choice selected={required} disabled={!canManage || busy} icon={ShieldCheck} title={t('MFA obligatoire')} text={t('Chaque membre doit configurer l’authentification multifacteur pour continuer à utiliser Humely.')} current={t('Règle actuelle')} onSelect={() => { if (!required) setConfirm('on'); }} />
          <Choice selected={!required && Boolean(organization)} disabled={!canManage || busy} icon={ShieldOff} title={t('MFA facultative')} text={t('Chaque membre décide lui-même d’activer ou non cette protection sur son compte.')} current={t('Règle actuelle')} onSelect={() => { if (required) setConfirm('off'); }} />
        </div>

        {!canManage && organization && (
          <p className="flex items-start gap-2 text-sm leading-6 text-slate-700 dark:text-slate-300"><ShieldAlert size={16} aria-hidden className="mt-1 shrink-0 text-slate-500 dark:text-slate-400" />{t('Seul un propriétaire de l’organisation peut modifier cette règle.')}</p>
        )}
      </section>

      <section aria-labelledby="mfa-effects" className={`${panel} divide-y divide-slate-100 dark:divide-slate-800`}>
        <div className="px-5 py-5 sm:px-6">
          <h2 id="mfa-effects" className="text-base font-semibold text-slate-950 dark:text-slate-100">{required ? t('Ce que cela change pour les membres') : t('Ce que cela implique aujourd’hui')}</h2>
          <ul className="mt-3 space-y-2.5 text-sm leading-6 text-slate-700 dark:text-slate-300">
            {required ? (
              <>
                <li className="flex gap-3"><Check size={16} aria-hidden className="mt-1 shrink-0 text-emerald-600 dark:text-emerald-300" />{t('Un membre sans MFA est déconnecté à sa prochaine action et doit la configurer en se reconnectant, sessions déjà ouvertes comprises.')}</li>
                <li className="flex gap-3"><Check size={16} aria-hidden className="mt-1 shrink-0 text-emerald-600 dark:text-emerald-300" />{t('Une application d’authentification (Microsoft Authenticator, Google Authenticator…) est nécessaire ; des codes de secours sont fournis.')}</li>
                <li className="flex gap-3"><Check size={16} aria-hidden className="mt-1 shrink-0 text-emerald-600 dark:text-emerald-300" />{t('Aucun membre ne peut désactiver sa MFA tant que cette règle est active.')}</li>
              </>
            ) : (
              <>
                <li className="flex gap-3"><ShieldOff size={16} aria-hidden className="mt-1 shrink-0 text-slate-500 dark:text-slate-400" />{t('Chaque membre choisit s’il active la MFA sur son compte, et peut la désactiver.')}</li>
                <li className="flex gap-3"><ShieldOff size={16} aria-hidden className="mt-1 shrink-0 text-slate-500 dark:text-slate-400" />{t('Un compte qui n’a pas activé la MFA n’est protégé que par son mot de passe, y compris s’il voit les résultats individuels.')}</li>
              </>
            )}
          </ul>
        </div>
        <div className="px-5 py-5 sm:px-6">
          <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">{t('À savoir')}</h2>
          <ul className="mt-3 space-y-2.5 text-sm leading-6 text-slate-700 dark:text-slate-300">
            <li className="flex gap-3"><UserRound size={16} aria-hidden className="mt-1 shrink-0 text-slate-500 dark:text-slate-400" /><span>{t('Cette règle ne change pas votre propre compte : la MFA personnelle se configure dans')} <Link href="/settings/account/security" className={`rounded font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300 ${focusRing}`}>{t('Mon compte › Sécurité')}</Link>.{user?.mfaEnabled !== undefined && <> {user.mfaEnabled ? t('Elle est activée sur votre compte.') : t('Elle n’est pas encore activée sur votre compte.')}</>}</span></li>
            <li className="flex gap-3"><ShieldCheck size={16} aria-hidden className="mt-1 shrink-0 text-slate-500 dark:text-slate-400" />{t('Les autres propriétaires sont prévenus de tout changement, par notification et par e-mail.')}</li>
            {canSeeAudit && lastChange && <li className="flex gap-3"><History size={16} aria-hidden className="mt-1 shrink-0 text-slate-500 dark:text-slate-400" /><span>{t('Dernière modification de la règle : {when}, par {who}.', { when: when(lastChange.createdAt), who: lastChange.actorEmail })} <Link href="/settings/organization/audit-log" className={`rounded font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300 ${focusRing}`}>{t('Voir le journal')}</Link></span></li>}
          </ul>
        </div>
      </section>

      <ConfirmDialog
        open={confirm === 'on'}
        onClose={() => setConfirm(null)}
        onConfirm={() => { setConfirm(null); updateRequireMfa.mutate(true); }}
        title={t('Rendre la double authentification obligatoire ?')}
        consequences={[
          t('Chaque membre sans MFA — vous compris si vous ne l’avez pas activée — sera déconnecté à sa prochaine action et devra la configurer en se reconnectant.'),
          t('Une application d’authentification (Microsoft Authenticator, Google Authenticator…) est nécessaire ; des codes de secours sont fournis.'),
          t('Les membres ne pourront plus désactiver leur MFA tant que la politique est active.'),
          t('Les autres propriétaires sont prévenus par notification et par e-mail.'),
        ]}
        confirmLabel={t('Rendre obligatoire')}
        tone="warning"
        pending={updateRequireMfa.isPending}
      />
      <ConfirmDialog
        open={confirm === 'off'}
        onClose={() => setConfirm(null)}
        onConfirm={() => { setConfirm(null); updateRequireMfa.mutate(false); }}
        title={t('Rendre la double authentification facultative ?')}
        consequences={[
          t('Les membres qui ont activé la MFA pourront la désactiver.'),
          t('Les comptes qui voient les résultats individuels redeviennent protégés par le seul mot de passe.'),
          t('Les autres propriétaires sont prévenus par notification et par e-mail.'),
        ]}
        confirmLabel={t('Rendre facultative')}
        tone="warning"
        pending={updateRequireMfa.isPending}
      />
    </div>
  );
}
