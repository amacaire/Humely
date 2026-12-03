"use client";

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, CheckCircle2, ChevronDown, FileSpreadsheet, Loader2, UserPlus } from 'lucide-react';
import { apiFetch, HttpError } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { MAX_ROWS } from '../../lib/employee-import-flow';
import { useT, tx } from '../../lib/i18n';
import type { StepStatus } from '../../lib/quickstart-status';
import { Field, inputClass } from '../ui/FormField';
import { DirectorySelectionPanel } from '../integrations/DirectorySelectionPanel';
import { ProviderLogo } from '../integrations/provider-logos';
import { btnPrimary, described, EMAIL, linkClass, message, NoPermission, Notice, rise, StepHeader } from './quickstart-ui';

export type Connection = { id: string; tenantId: string; tenantName: string | null; provider?: 'microsoft' | 'google'; authStatus?: string };
export type PeopleStats = { total: number; active: number; inactive: number };

const CONNECT_ERRORS: Record<string, string> = {
  TENANT_ALREADY_LINKED: tx('Cet annuaire Microsoft 365 est déjà relié à une autre organisation Humely. Il doit d’abord être déconnecté là-bas.'),
  ALREADY_CONNECTED: tx('Cet annuaire est déjà relié à votre organisation.'),
  CONSENT_DENIED: tx('L’autorisation a été refusée. Un administrateur Microsoft doit accepter l’accès.'),
  CONSENT_REQUIRED: tx('Un administrateur Microsoft doit autoriser Humely à lire l’annuaire, puis réessayer.'),
  PERMISSION_DENIED: tx('Vous n’avez pas l’autorisation de connecter un annuaire pour cette organisation.'),
  INVALID_STATE: tx('Cette connexion a expiré ou a déjà été utilisée. Relancez la connexion.'),
  INVALID_TENANT: tx('L’identifiant de l’annuaire ne correspond pas à celui saisi. Recommencez la connexion.'),
};

/** Google Workspace's own codes (integrations/google/google-errors.ts), in the quick start's words. */
const GOOGLE_CONNECT_ERRORS: Record<string, string> = {
  CUSTOMER_ALREADY_LINKED: tx('Ce Google Workspace est déjà relié à une autre organisation Humely. Il doit d’abord être déconnecté là-bas.'),
  CONSENT_DENIED: tx('L’autorisation a été refusée. Un administrateur Google Workspace doit accepter l’accès.'),
  SCOPE_MISSING: tx('L’accès à l’annuaire n’a pas été coché sur la page Google. Relancez la connexion et laissez cette case cochée.'),
  WORKSPACE_REQUIRED: tx('Ce compte Google n’appartient pas à un Google Workspace. Connectez-vous avec un compte administrateur de votre organisation.'),
  DOMAIN_MISMATCH: tx('Le compte utilisé n’appartient pas au domaine saisi. Connectez-vous avec un administrateur de ce domaine.'),
  PERMISSION_DENIED: tx('Ce compte ne peut pas lire les utilisateurs de l’annuaire. Reconnectez-vous avec un super administrateur.'),
  NOT_ALLOWED: tx('Vous n’avez pas l’autorisation de connecter un annuaire pour cette organisation.'),
  INVALID_STATE: tx('Cette connexion a expiré ou a déjà été utilisée. Relancez la connexion.'),
  STATE_EXPIRED: tx('La connexion a pris trop de temps. Relancez la connexion.'),
};

/* ─── The count ─────────────────────────────────────────────────────────────────────────────────────────────────────── */

/**
 * How many people are in the space, as the employees page counts them: everyone not archived (`total`), of whom the active ones are those a
 * campaign reaches. Both figures come from GET /employees/stats; nothing is added up here.
 */
function PeopleCount({ stats, status }: { stats: PeopleStats | undefined; status: StepStatus }) {
  const t = useT();
  if (!stats) {
    return <div aria-hidden className="h-[76px] animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />;
  }
  const empty = stats.total === 0;
  const nobodyActive = !empty && stats.active === 0;
  return (
    <div aria-live="polite" className={`flex items-center gap-5 rounded-2xl border px-5 py-4 ${empty || nobodyActive ? 'border-dashed border-slate-300 dark:border-slate-700' : 'border-slate-200 dark:border-slate-800'}`}>
      <span className={`min-w-[2.5ch] text-4xl font-semibold tabular-nums tracking-tight ${status.state === 'done' ? 'text-slate-950 dark:text-white' : 'text-slate-400 dark:text-slate-500'}`} aria-hidden>{stats.total}</span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {!empty && <span className="sr-only">{stats.total} </span>}
          {empty ? t('Votre espace ne compte encore aucun collaborateur.') : t('{count, plural, one {collaborateur dans votre espace} other {collaborateurs dans votre espace}}', { count: stats.total })}
        </p>
        <p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">
          {empty ? t('Ajoutez-en avec l’une des méthodes ci-dessous.')
            : nobodyActive ? t('Aucun n’est actif : une campagne n’atteint que les collaborateurs actifs.')
              : stats.inactive === 0 ? t('{active, plural, one {Il est actif} other {Tous sont actifs}} : {active, plural, one {il peut} other {ils peuvent}} recevoir vos simulations.', { active: stats.active })
                : t('{active} actifs et {inactive} inactifs. Seuls les collaborateurs actifs reçoivent les simulations.', { active: stats.active, inactive: stats.inactive })}
        </p>
      </div>
      {status.state === 'done' && <CheckCircle2 size={22} aria-hidden className="ml-auto shrink-0 text-emerald-600 dark:text-emerald-400" />}
    </div>
  );
}

/* ─── Manual add ────────────────────────────────────────────────────────────────────────────────────────────────────── */

function ManualAddForm() {
  const t = useT();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [values, setValues] = useState({ firstName: '', lastName: '', email: '' });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof values, string>>>({});
  const [added, setAdded] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: (body: typeof values) => apiFetch('/employees', { method: 'POST', body: JSON.stringify({ ...body, groupIds: [] }) }),
    onSuccess: (_result, body) => {
      setAdded(`${body.firstName.trim()} ${body.lastName.trim()}`);
      setValues({ firstName: '', lastName: '', email: '' });
      // The count shown here and in the rail, the employees list, and the dashboard's welcome state.
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
      void queryClient.invalidateQueries({ queryKey: ['onboarding'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      document.getElementById('qs-first-name')?.focus();
    },
    onError: (cause) => {
      // Entered values stay as typed; the problem is shown where it is.
      if (cause instanceof HttpError && cause.status === 409) setErrors({ email: cause.message });
      else if (cause instanceof HttpError && cause.fields) setErrors(cause.fields);
    },
  });

  const set = (field: keyof typeof values) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
    setAdded(null);
  };

  function submit(event: FormEvent) {
    event.preventDefault();
    if (create.isPending) return;
    const found: typeof errors = {};
    if (!values.firstName.trim()) found.firstName = t('Indiquez le prénom.');
    if (!values.lastName.trim()) found.lastName = t('Indiquez le nom.');
    if (!values.email.trim()) found.email = t('Indiquez l’adresse e-mail.');
    else if (!EMAIL.test(values.email.trim())) found.email = t('Cette adresse e-mail n’est pas valide.');
    setErrors(found);
    const first = (['firstName', 'lastName', 'email'] as const).find((f) => found[f]);
    if (first) { document.getElementById({ firstName: 'qs-first-name', lastName: 'qs-last-name', email: 'qs-email' }[first])?.focus(); return; }
    create.mutate({ firstName: values.firstName.trim(), lastName: values.lastName.trim(), email: values.email.trim() });
  }

  // Testing a simulation on oneself first is the quickest way to see what people will receive: one click fills the form.
  function fillWithMine() {
    if (!user) return;
    const [first, ...rest] = (user.name ?? '').trim().split(/\s+/);
    setValues({ firstName: user.firstName ?? first ?? '', lastName: user.lastName ?? rest.join(' '), email: user.email });
    setErrors({});
    setAdded(null);
  }

  const otherError = create.isError && !(create.error instanceof HttpError && (create.error.status === 409 || create.error.fields)) ? message(create.error, t('L’ajout n’a pas abouti. Réessayez.')) : null;

  return (
    <form onSubmit={submit} noValidate className="space-y-4 p-5">
      <div className="grid gap-4 @lg:grid-cols-2">
        <Field id="qs-first-name" label={t('Prénom')} error={errors.firstName}><input id="qs-first-name" autoComplete="off" className={inputClass({ invalid: Boolean(errors.firstName) })} value={values.firstName} onChange={(e) => set('firstName')(e.target.value)} {...described('qs-first-name', errors.firstName)} /></Field>
        <Field id="qs-last-name" label={t('Nom')} error={errors.lastName}><input id="qs-last-name" autoComplete="off" className={inputClass({ invalid: Boolean(errors.lastName) })} value={values.lastName} onChange={(e) => set('lastName')(e.target.value)} {...described('qs-last-name', errors.lastName)} /></Field>
        <div className="@lg:col-span-2"><Field id="qs-email" label={t('Adresse e-mail professionnelle')} error={errors.email}><input id="qs-email" type="email" inputMode="email" autoComplete="off" spellCheck={false} className={inputClass({ invalid: Boolean(errors.email) })} value={values.email} onChange={(e) => set('email')(e.target.value)} placeholder={t('prenom.nom@entreprise.com')} {...described('qs-email', errors.email)} /></Field></div>
      </div>
      {otherError && <Notice tone="rose" role="alert" title={t('L’ajout n’a pas abouti')}>{otherError}</Notice>}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <button type="submit" disabled={create.isPending} aria-busy={create.isPending} className={btnPrimary}>{create.isPending ? <><Loader2 size={15} aria-hidden className="motion-safe:animate-spin" />{t('Ajout…')}</> : t('Ajouter cette personne')}</button>
        {user && <button type="button" onClick={fillWithMine} className={`min-h-11 text-sm ${linkClass}`}>{t('Utiliser mes coordonnées')}</button>}
      </div>
      <p role="status" className="flex items-center gap-1.5 text-sm font-medium text-emerald-800 empty:hidden dark:text-emerald-300">{added ? <><CheckCircle2 size={16} aria-hidden />{t('{name} a été ajouté à votre espace.', { name: added })}</> : ''}</p>
    </form>
  );
}

/* ─── The step ──────────────────────────────────────────────────────────────────────────────────────────────────────── */

const PROVIDER_NAMES = { microsoft: 'Microsoft 365', google: 'Google Workspace' } as const;

export function PeopleStep({ index, status, stats, canView, canCreate, connections, onConnect, onNavigate, notice, connectError, connectErrorProvider = 'microsoft' }: {
  index: number; status: StepStatus; stats: PeopleStats | undefined; canView: boolean; canCreate: boolean; connections: Connection[];
  onConnect: (provider: 'microsoft' | 'google') => void; onNavigate: () => void; notice?: string; connectError?: string; connectErrorProvider?: 'microsoft' | 'google';
}) {
  const t = useT();
  const [manualOpen, setManualOpen] = useState(false);
  const connection = connections[0];
  const tenantName = connection?.tenantName ?? (connection?.provider === 'google' ? t('Votre annuaire Google Workspace') : t('Votre annuaire Microsoft 365'));
  const errors = connectErrorProvider === 'google' ? GOOGLE_CONNECT_ERRORS : CONNECT_ERRORS;

  return (
    <section aria-labelledby={`quickstart-heading-${index}`}>
      <StepHeader index={index} weight="essential" title={t('Ajoutez les personnes à sensibiliser')}>
        {t('Ce sont elles qui recevront vos simulations et vos formations. Choisissez la méthode qui vous convient : vous pouvez en combiner plusieurs.')}
      </StepHeader>

      <div className="space-y-6">
        {connectError && <Notice tone="rose" role="alert" icon={<AlertTriangle size={18} aria-hidden />} title={t('La connexion à l’annuaire n’a pas abouti')}>{errors[connectError] ? t(errors[connectError]) : t('La connexion à l’annuaire a échoué. Réessayez.')}</Notice>}
        {notice && <Notice tone="emerald" role="status" title={notice} />}
        {/* Stays in view while the person adds people below: the number is the answer to what they just did. */}
        {canView && <div className="sticky top-0 z-10 -mt-3 bg-white pb-2 pt-3 dark:bg-slate-900"><PeopleCount stats={stats} status={status} /></div>}

        {!canCreate ? <NoPermission>{t('Votre rôle ne permet pas d’ajouter des collaborateurs.')}</NoPermission> : (
          <>
            {/* The directory: the quickest way for a large team, so it leads — without hiding the other two. */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h4 className="text-base font-semibold text-slate-950 dark:text-white">{t('Importer votre annuaire')}</h4>
                  <p className="text-xs font-medium text-violet-700 dark:text-violet-300">{t('Le plus rapide pour une équipe nombreuse')}</p>
                </div>
                {connection ? (
                  <p className="mt-1.5 text-sm leading-6 text-slate-600 dark:text-slate-400">{t('{name} est relié : cochez les personnes à faire entrer dans Humely.', { name: tenantName })}</p>
                ) : (
                  <>
                    <p className="mt-1.5 text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Rien à saisir : Humely lit les noms, adresses et fonctions. Un administrateur Microsoft ou Google autorise la lecture une seule fois.')}</p>
                    <div className="mt-4 grid gap-3 @lg:grid-cols-2">
                      {(['microsoft', 'google'] as const).map((provider) => (
                        <button key={provider} type="button" onClick={() => onConnect(provider)} className="group flex min-h-14 items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 text-left outline-none transition-[border-color,background-color] hover:border-violet-300 hover:bg-violet-50/40 focus-visible:ring-2 focus-visible:ring-violet-500 motion-reduce:transition-none dark:border-slate-700 dark:bg-slate-900 dark:hover:border-violet-500/50 dark:hover:bg-violet-500/10">
                          <ProviderLogo provider={provider} size={24} />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{PROVIDER_NAMES[provider]}</span>
                            <span className="block text-xs text-slate-600 dark:text-slate-400">{t('Connecter')}</span>
                          </span>
                          <ArrowRight size={16} aria-hidden className="shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none dark:text-slate-500" />
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
              {connection && <div className="overflow-hidden rounded-b-2xl border-t border-slate-200 dark:border-slate-800"><DirectorySelectionPanel connections={connections} initialConnectionId={connection.id} /></div>}
            </div>

            <div>
              <h4 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Ou, sans annuaire')}</h4>
              <div className="grid gap-3 @lg:grid-cols-2">
                <Link href="/employees/import" onClick={onNavigate} className="group flex min-h-[88px] items-start gap-3 rounded-2xl border border-slate-200 p-4 outline-none transition-[border-color,background-color] hover:border-slate-300 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 motion-reduce:transition-none dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800/50">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"><FileSpreadsheet size={18} aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Fichier CSV')}<ArrowRight size={15} aria-hidden className="text-slate-400 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none dark:text-slate-500" /></span>
                    <span className="mt-0.5 block text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Toute votre liste depuis un tableur : fichier .csv, {max} lignes au maximum. S’ouvre sur sa propre page.', { max: MAX_ROWS.toLocaleString('fr-FR') })}</span>
                  </span>
                </Link>
                <button type="button" onClick={() => setManualOpen((o) => !o)} aria-expanded={manualOpen} aria-controls="qs-manual" className="group flex min-h-[88px] items-start gap-3 rounded-2xl border border-slate-200 p-4 text-left outline-none transition-[border-color,background-color] hover:border-slate-300 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 motion-reduce:transition-none dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800/50">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"><UserPlus size={18} aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Ajout manuel')}<ChevronDown size={16} aria-hidden className={`text-slate-400 transition-transform motion-reduce:transition-none dark:text-slate-500 ${manualOpen ? 'rotate-180' : ''}`} /></span>
                    <span className="mt-0.5 block text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Pour quelques personnes, ou pour vous-même afin de tester une simulation.')}</span>
                  </span>
                </button>
              </div>
              <div id="qs-manual" hidden={!manualOpen} className={`mt-3 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 ${rise}`}>{manualOpen && <ManualAddForm />}</div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
