"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, AlertTriangle, ArrowLeft, ArrowRight, Check, CheckCircle2, Cloud, Copy, FileUp, Info, Loader2, ShieldCheck, UserPlus, X, XCircle } from 'lucide-react';
import { apiFetch, HttpError, type AuthUser } from '../lib/api';
import { useAuth } from '../lib/auth-context';
import { gamificationApi } from '../lib/gamification-api';
import { isSettled, setupStatus, type SetupState, type SetupStepKey, type SmtpFacts, type StepStatus } from '../lib/quickstart-status';
import { DirectorySyncDialog } from './integrations/DirectorySyncDialog';
import { DirectorySelectionPanel } from './integrations/DirectorySelectionPanel';
import { tx, useT } from '../lib/i18n';

const STEPS: { key: SetupStepKey; title: string; essential: boolean }[] = [
  { key: 'users', title: tx('Collaborateurs'), essential: true },
  { key: 'smtp', title: tx('Envoi des e-mails'), essential: true },
  { key: 'mfa', title: tx('Sécurité du compte'), essential: false },
];
const SUMMARY = STEPS.length; // index of the summary screen

const inputClass = 'h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition-[border-color,box-shadow] placeholder:text-slate-400 hover:border-slate-300 focus:border-violet-500 focus:shadow-[0_0_0_4px_rgba(139,92,246,0.12)] aria-[invalid=true]:border-rose-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:hover:border-slate-600 dark:focus:border-violet-400 dark:aria-[invalid=true]:border-rose-500';
const primaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-none transition hover:bg-slate-800 focus-visible:ring-4 focus-visible:ring-violet-500/30 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-violet-600 dark:hover:bg-violet-500';
const secondaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const ghostClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-slate-500 outline-none transition hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100';
const linkClass = 'rounded font-semibold text-violet-700 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const message = (cause: unknown, fallback: string) => (cause instanceof Error && cause.message ? cause.message : fallback);

/* ─── Small building blocks ─────────────────────────────────────────────────────────────────────────────────────────── */

/** Step heading: focused when the step opens, so a screen reader announces where the person now is. */
function StepIntro({ index, title, children }: { index: number; title: string; children: ReactNode }) {
  return (
    <div className="mb-6">
      <h3 id={`quickstart-heading-${index}`} tabIndex={-1} className="text-xl font-semibold tracking-tight text-slate-950 outline-none dark:text-white">{title}</h3>
      <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-400">{children}</p>
    </div>
  );
}

function Field({ id, label, hint, error, className = '', children }: { id: string; label: string; hint?: string; error?: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-slate-700 dark:text-slate-300">{label}</label>
      {children}
      {error ? <p id={`${id}-error`} className="mt-1.5 flex items-start gap-1.5 text-xs leading-snug text-rose-700 dark:text-rose-300"><AlertCircle size={13} aria-hidden className="mt-px shrink-0" />{error}</p>
        : hint ? <p id={`${id}-hint`} className="mt-1.5 text-xs leading-snug text-slate-500 dark:text-slate-400">{hint}</p> : null}
    </div>
  );
}
/** aria props tying an input to its message (the error replaces the hint while there is one). */
const described = (id: string, error?: string, hint?: string) => ({ 'aria-invalid': Boolean(error), 'aria-describedby': error ? `${id}-error` : hint ? `${id}-hint` : undefined });

function Callout({ tone, icon, children, role }: { tone: 'emerald' | 'rose' | 'amber' | 'slate'; icon?: ReactNode; children: ReactNode; role?: 'status' | 'alert' }) {
  const tones = {
    emerald: 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200',
    rose: 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200',
    amber: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200',
    slate: 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300',
  };
  return <div role={role} className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm leading-6 ${tones[tone]}`}>{icon && <span className="mt-1 shrink-0">{icon}</span>}<div className="min-w-0">{children}</div></div>;
}

function StateDot({ state, number }: { state: SetupState; number?: number }) {
  if (state === 'done') return <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"><Check size={14} strokeWidth={3} aria-hidden /></span>;
  if (state === 'warning') return <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700 ring-1 ring-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/40"><AlertTriangle size={13} aria-hidden /></span>;
  return <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-slate-500 ring-1 ring-slate-300 dark:bg-slate-900 dark:text-slate-400 dark:ring-slate-600">{number}</span>;
}

const stateText: Record<SetupState, string> = { done: 'text-emerald-700 dark:text-emerald-400', warning: 'text-amber-700 dark:text-amber-400', todo: 'text-slate-500 dark:text-slate-400', unknown: 'text-slate-400 dark:text-slate-500' };

function NoPermission({ children }: { children: ReactNode }) {
  const t = useT();
  return <Callout tone="slate" icon={<Info size={15} aria-hidden />}>{children} {t('Un propriétaire de l’organisation peut s’en charger ou vous accorder ce droit.')}</Callout>;
}

/* ─── 1 · People ────────────────────────────────────────────────────────────────────────────────────────────────────── */

type Connection = { id: string; tenantId: string; tenantName: string | null; provider?: 'microsoft' | 'google'; authStatus?: string };

function MethodRow({ icon, title, text, action, children }: { icon: ReactNode; title: string; text: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <li className="px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{icon}</span>
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</p>
          <p className="mt-0.5 text-[13px] leading-5 text-slate-500 dark:text-slate-400">{text}</p>
        </div>
        {action}
      </div>
      {children}
    </li>
  );
}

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
      // The count shown here and in the steps, the employees list, and the dashboard's welcome state.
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
    <form onSubmit={submit} noValidate className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/50">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="qs-first-name" label={t('Prénom')} error={errors.firstName}><input id="qs-first-name" autoComplete="off" className={inputClass} value={values.firstName} onChange={(e) => set('firstName')(e.target.value)} {...described('qs-first-name', errors.firstName)} /></Field>
        <Field id="qs-last-name" label={t('Nom')} error={errors.lastName}><input id="qs-last-name" autoComplete="off" className={inputClass} value={values.lastName} onChange={(e) => set('lastName')(e.target.value)} {...described('qs-last-name', errors.lastName)} /></Field>
        <Field id="qs-email" label={t('Adresse e-mail professionnelle')} error={errors.email} className="sm:col-span-2"><input id="qs-email" type="email" inputMode="email" autoComplete="off" className={inputClass} value={values.email} onChange={(e) => set('email')(e.target.value)} placeholder={t('prenom.nom@entreprise.com')} {...described('qs-email', errors.email)} /></Field>
      </div>
      {otherError && <Callout tone="rose" role="alert" icon={<AlertCircle size={15} aria-hidden />}>{otherError}</Callout>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="submit" disabled={create.isPending} aria-busy={create.isPending} className={primaryClass}>{create.isPending ? <><Loader2 size={15} aria-hidden className="motion-safe:animate-spin" />{t('Ajout…')}</> : t('Ajouter cette personne')}</button>
        {user && <button type="button" onClick={fillWithMine} className={`text-sm ${linkClass}`}>{t('Utiliser mes coordonnées')}</button>}
      </div>
      <p role="status" className="text-sm font-medium text-emerald-700 empty:hidden dark:text-emerald-400">{added ? t('{name} a été ajouté à votre espace.', { name: added }) : ''}</p>
    </form>
  );
}

function UsersStep({ index, status, canView, canCreate, connections, onConnect, onNavigate, notice, connectError, connectErrorProvider = 'microsoft' }: { index: number; status: StepStatus; canView: boolean; canCreate: boolean; connections: Connection[]; onConnect: () => void; onNavigate: () => void; notice?: string; connectError?: string; connectErrorProvider?: 'microsoft' | 'google' }) {
  const t = useT();
  const [manualOpen, setManualOpen] = useState(false);
  const connected = connections.length > 0;
  const tenantName = connections[0]?.tenantName ?? (connections[0]?.provider === 'google' ? t('Votre annuaire Google Workspace') : t('Votre annuaire Microsoft 365'));
  const errors = connectErrorProvider === 'google' ? GOOGLE_CONNECT_ERRORS : CONNECT_ERRORS;

  return (
    <section aria-labelledby={`quickstart-heading-${index}`}>
      <StepIntro index={index} title={t('Ajoutez les personnes à sensibiliser')}>{t('Elles recevront les simulations et les formations. Choisissez la méthode qui vous convient, vous pourrez en combiner plusieurs.')}</StepIntro>
      <div className="space-y-4">
        {connectError && <Callout tone="rose" role="alert" icon={<AlertTriangle size={15} aria-hidden />}>{errors[connectError] ? t(errors[connectError]) : t('La connexion à l’annuaire a échoué. Réessayez.')}</Callout>}
        {notice && <Callout tone="emerald" role="status" icon={<CheckCircle2 size={15} aria-hidden />}>{notice}</Callout>}
        {canView && (
          <p className={`flex items-center gap-2 text-sm font-medium ${status.state === 'done' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-400'}`} aria-live="polite">
            {status.state === 'done' ? <><CheckCircle2 size={16} aria-hidden />{t('{label} dans votre espace.', { label: status.label })}</> : status.state === 'todo' ? t('Votre espace ne compte encore aucun collaborateur.') : <span className="h-4 w-48 animate-pulse rounded bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />}
          </p>
        )}
        {!canCreate ? <NoPermission>{t('Votre rôle ne permet pas d’ajouter des collaborateurs.')}</NoPermission> : (
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            <MethodRow
              icon={<Cloud size={17} aria-hidden />}
              title={t('Microsoft 365 ou Google Workspace')}
              text={connected ? t('{name} est relié : cochez les personnes à faire entrer dans Humely.', { name: tenantName }) : t('Importez votre annuaire sans rien saisir. Un administrateur Microsoft ou Google autorise la lecture une seule fois.')}
              action={connected ? undefined : <button type="button" onClick={onConnect} className={secondaryClass}>{t('Connecter')}</button>}
            >
              {connected && <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800"><DirectorySelectionPanel connections={connections} initialConnectionId={connections[0]?.id ?? null} /></div>}
            </MethodRow>
            <MethodRow
              icon={<FileUp size={17} aria-hidden />}
              title={t('Fichier CSV')}
              text={t('Toute votre liste depuis un tableur. L’import s’ouvre sur sa propre page.')}
              action={<Link href="/employees/import" onClick={onNavigate} className={secondaryClass}>{t('Importer')}</Link>}
            />
            <MethodRow
              icon={<UserPlus size={17} aria-hidden />}
              title={t('Ajout manuel')}
              text={t('Pour quelques personnes, ou pour vous-même afin de tester une simulation.')}
              action={<button type="button" onClick={() => setManualOpen((o) => !o)} aria-expanded={manualOpen} aria-controls="qs-manual" className={secondaryClass}>{manualOpen ? t('Fermer') : t('Ajouter')}</button>}
            >
              <div id="qs-manual" hidden={!manualOpen}>{manualOpen && <ManualAddForm />}</div>
            </MethodRow>
          </ul>
        )}
      </div>
    </section>
  );
}

/* ─── 2 · Sending server ────────────────────────────────────────────────────────────────────────────────────────────── */

type Encryption = 'NONE' | 'STARTTLS' | 'TLS';
type SmtpConfig = { host: string; port: number; encryption: Encryption; username: string; fromEmail: string; fromName: string; hasPassword: boolean; lastTestStatus?: 'UNTESTED' | 'SUCCESS' | 'FAILED'; lastTestError?: string | null } | null;
type SmtpField = 'host' | 'port' | 'username' | 'password' | 'fromEmail' | 'fromName';

// Public submission settings of the two providers most organisations use: a click fills the server part, nothing else.
const PROVIDERS = [
  { id: 'microsoft', label: tx('Microsoft 365'), host: 'smtp.office365.com', port: 587, encryption: 'STARTTLS' as Encryption, note: tx('Utilisez une boîte dont l’envoi SMTP authentifié est activé dans Microsoft 365 (il est désactivé par défaut).') },
  { id: 'google', label: tx('Google Workspace'), host: 'smtp.gmail.com', port: 587, encryption: 'STARTTLS' as Encryption, note: tx('Si la validation en deux étapes est activée sur ce compte, utilisez un mot de passe d’application.') },
  { id: 'other', label: tx('Autre serveur'), host: null, port: null, encryption: null, note: tx('Les paramètres sont fournis par votre hébergeur de messagerie ou votre service informatique.') },
] as const;
type ProviderId = (typeof PROVIDERS)[number]['id'];
const providerOf = (host: string): ProviderId | null => (host ? PROVIDERS.find((p) => p.host === host.trim().toLowerCase())?.id ?? 'other' : null);

function SmtpStep({ index, config, loading, canView, canEdit, canTest }: { index: number; config: SmtpConfig | undefined; loading: boolean; canView: boolean; canEdit: boolean; canTest: boolean }) {
  const t = useT();
  const queryClient = useQueryClient();
  // Edits on top of the saved configuration: null means "as saved", so a refetch never overwrites what is being typed.
  const [draft, setDraft] = useState<Partial<Record<'host' | 'port' | 'username' | 'fromEmail' | 'fromName', string>> & { encryption?: Encryption }>({});
  const [password, setPassword] = useState('');
  const [provider, setProvider] = useState<ProviderId | null>(null);
  const [errors, setErrors] = useState<Partial<Record<SmtpField, string>>>({});
  const [savedNow, setSavedNow] = useState(false);

  const v = {
    host: draft.host ?? config?.host ?? '',
    port: draft.port ?? String(config?.port ?? 587),
    encryption: draft.encryption ?? config?.encryption ?? 'STARTTLS',
    username: draft.username ?? config?.username ?? '',
    fromEmail: draft.fromEmail ?? config?.fromEmail ?? '',
    fromName: draft.fromName ?? config?.fromName ?? '',
  };
  const dirty = Object.keys(draft).length > 0 || password !== '';
  const currentProvider = provider ?? providerOf(v.host);
  const providerNote = PROVIDERS.find((p) => p.id === currentProvider)?.note;

  const save = useMutation({
    mutationFn: () => apiFetch('/settings/smtp', { method: 'PUT', body: JSON.stringify({ host: v.host.trim(), port: Number(v.port), encryption: v.encryption, username: v.username.trim(), fromEmail: v.fromEmail.trim(), fromName: v.fromName.trim(), password: password || undefined }) }),
    onSuccess: async () => {
      await queryClient.refetchQueries({ queryKey: ['smtp-config'] });
      setDraft({}); setPassword(''); setSavedNow(true);
      test.reset();
    },
    onError: (cause) => { if (cause instanceof HttpError && cause.fields) setErrors(cause.fields); },
  });

  const test = useMutation({
    mutationFn: () => apiFetch<{ success: boolean; error?: string }>('/settings/smtp/test-connection', { method: 'POST' }),
    onSettled: () => { void queryClient.invalidateQueries({ queryKey: ['smtp-config'] }); },
  });

  const edit = (field: Exclude<SmtpField, 'password'>) => (value: string) => {
    setDraft((d) => ({ ...d, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
    setSavedNow(false);
  };

  function chooseProvider(id: ProviderId) {
    setProvider(id);
    const preset = PROVIDERS.find((p) => p.id === id)!;
    if (preset.host) {
      setDraft((d) => ({ ...d, host: preset.host, port: String(preset.port), encryption: preset.encryption }));
      setErrors((e) => ({ ...e, host: undefined, port: undefined }));
      setSavedNow(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (save.isPending) return;
    // What UpsertSmtpConfigDto refuses, said field by field before sending.
    const found: typeof errors = {};
    if (!v.host.trim()) found.host = t('Indiquez l’adresse du serveur.');
    const port = Number(v.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) found.port = t('Entre 1 et 65535.');
    if (!v.username.trim()) found.username = t('Indiquez l’identifiant de connexion.');
    if (!config?.hasPassword && !password) found.password = t('Indiquez le mot de passe.');
    if (!v.fromName.trim()) found.fromName = t('Indiquez le nom affiché.');
    if (!EMAIL.test(v.fromEmail.trim())) found.fromEmail = t('Indiquez une adresse e-mail valide.');
    setErrors(found);
    const first = (['host', 'port', 'username', 'password', 'fromName', 'fromEmail'] as const).find((f) => found[f]);
    if (first) { document.getElementById(`qs-smtp-${first}`)?.focus(); return; }
    save.mutate();
  }

  const saveError = save.isError && !(save.error instanceof HttpError && save.error.fields) ? message(save.error, t('L’enregistrement n’a pas abouti. Réessayez.')) : null;
  // The latest known test: the one just run, else the one recorded with the saved configuration.
  const testResult: { ok: boolean; error?: string | null } | null = test.data ? { ok: test.data.success, error: test.data.error } : test.isError ? { ok: false, error: message(test.error, t('Le test n’a pas pu être lancé.')) }
    : config?.lastTestStatus === 'SUCCESS' ? { ok: true } : config?.lastTestStatus === 'FAILED' ? { ok: false, error: config.lastTestError } : null;

  if (!canView) return <section aria-labelledby={`quickstart-heading-${index}`}><StepIntro index={index} title={t('Choisissez le serveur d’envoi')}>{t('Les simulations et les invitations aux formations partent depuis votre propre messagerie.')}</StepIntro><NoPermission>{t('Votre rôle ne permet pas de voir la configuration d’envoi.')}</NoPermission></section>;

  return (
    <section aria-labelledby={`quickstart-heading-${index}`}>
      <StepIntro index={index} title={t('Choisissez le serveur d’envoi')}>{t('Les simulations et les invitations aux formations partent depuis votre propre messagerie. Sans serveur enregistré, aucune campagne ne peut être lancée.')}</StepIntro>
      {loading ? (
        <div className="h-72 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" role="status"><span className="sr-only">{t('Chargement de la configuration…')}</span></div>
      ) : !canEdit ? (
        <div className="space-y-3">
          {config ? <Callout tone="slate">{t('Serveur enregistré :')} <strong>{config.host}</strong>, {t('expéditeur')} {config.fromName} &lt;{config.fromEmail}&gt;.</Callout> : null}
          <NoPermission>{t('Votre rôle ne permet pas de modifier le serveur d’envoi.')}</NoPermission>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-6">
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-slate-700 dark:text-slate-300">{t('Votre messagerie')}</legend>
            <div role="radiogroup" aria-label={t('Votre messagerie')} className="grid gap-2 sm:grid-cols-3">
              {PROVIDERS.map((p) => (
                <button key={p.id} type="button" role="radio" aria-checked={currentProvider === p.id} onClick={() => chooseProvider(p.id)} className={`min-h-11 rounded-xl border px-3 text-sm font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-violet-500 ${currentProvider === p.id ? 'border-violet-500 bg-violet-50 text-violet-800 dark:border-violet-400 dark:bg-violet-500/15 dark:text-violet-200' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600'}`}>{t(p.label)}</button>
              ))}
            </div>
            {providerNote && <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{t(providerNote)}</p>}
          </fieldset>

          <fieldset className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_9rem]">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{t('Serveur')}</legend>
            <Field id="qs-smtp-host" label={t('Adresse du serveur')} error={errors.host}><input id="qs-smtp-host" className={inputClass} value={v.host} onChange={(e) => { edit('host')(e.target.value); setProvider(null); }} placeholder={t('smtp.exemple.fr')} autoComplete="off" spellCheck={false} {...described('qs-smtp-host', errors.host)} /></Field>
            <Field id="qs-smtp-port" label={t('Port')} error={errors.port}><input id="qs-smtp-port" inputMode="numeric" className={inputClass} value={v.port} onChange={(e) => edit('port')(e.target.value.replace(/\D/g, ''))} {...described('qs-smtp-port', errors.port)} /></Field>
            <Field id="qs-smtp-encryption" label={t('Chiffrement')}>
              <select id="qs-smtp-encryption" className={inputClass} value={v.encryption} onChange={(e) => { setDraft((d) => ({ ...d, encryption: e.target.value as Encryption })); setSavedNow(false); }}>
                <option value="STARTTLS">STARTTLS</option>
                <option value="TLS">TLS (SSL)</option>
                <option value="NONE">{t('Aucun')}</option>
              </select>
            </Field>
          </fieldset>

          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{t('Connexion')}</legend>
            <Field id="qs-smtp-username" label={t('Identifiant')} hint={t('Souvent l’adresse de la boîte d’envoi.')} error={errors.username}><input id="qs-smtp-username" className={inputClass} value={v.username} onChange={(e) => edit('username')(e.target.value)} autoComplete="off" spellCheck={false} {...described('qs-smtp-username', errors.username, 'x')} /></Field>
            <Field id="qs-smtp-password" label={t('Mot de passe')} hint={config?.hasPassword ? t('Laissez vide pour garder celui enregistré.') : t('Stocké chiffré, jamais réaffiché.')} error={errors.password}><input id="qs-smtp-password" type="password" className={inputClass} value={password} onChange={(e) => { setPassword(e.target.value); if (errors.password) setErrors((x) => ({ ...x, password: undefined })); setSavedNow(false); }} autoComplete="new-password" placeholder={config?.hasPassword ? '••••••••' : undefined} {...described('qs-smtp-password', errors.password, 'x')} /></Field>
          </fieldset>

          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{t('Expéditeur')}</legend>
            <Field id="qs-smtp-fromName" label={t('Nom affiché')} error={errors.fromName}><input id="qs-smtp-fromName" className={inputClass} value={v.fromName} onChange={(e) => edit('fromName')(e.target.value)} placeholder={t('Service informatique')} autoComplete="off" {...described('qs-smtp-fromName', errors.fromName)} /></Field>
            <Field id="qs-smtp-fromEmail" label={t('Adresse d’expédition')} error={errors.fromEmail}><input id="qs-smtp-fromEmail" type="email" inputMode="email" className={inputClass} value={v.fromEmail} onChange={(e) => edit('fromEmail')(e.target.value)} placeholder={t('securite@entreprise.com')} autoComplete="off" spellCheck={false} {...described('qs-smtp-fromEmail', errors.fromEmail)} /></Field>
          </fieldset>

          {saveError && <Callout tone="rose" role="alert" icon={<AlertCircle size={15} aria-hidden />}>{saveError}</Callout>}

          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
            <button type="submit" disabled={save.isPending || (Boolean(config) && !dirty)} aria-busy={save.isPending} className={primaryClass}>
              {save.isPending ? <><Loader2 size={15} aria-hidden className="motion-safe:animate-spin" />{t('Enregistrement…')}</> : config ? t('Enregistrer les modifications') : t('Enregistrer le serveur')}
            </button>
            {canTest && config && (
              <button type="button" onClick={() => test.mutate()} disabled={dirty || test.isPending} aria-busy={test.isPending} title={dirty ? t('Enregistrez d’abord : le test porte sur la configuration enregistrée.') : undefined} className={secondaryClass}>
                {test.isPending ? <><Loader2 size={15} aria-hidden className="motion-safe:animate-spin" />{t('Test en cours…')}</> : t('Tester la connexion')}
              </button>
            )}
            {config && dirty && <span className="text-xs text-slate-500 dark:text-slate-400">{t('Modifications non enregistrées.')}</span>}
          </div>

          <div aria-live="polite" className="space-y-3 empty:hidden">
            {savedNow && !test.data && !test.isPending && <Callout tone="emerald" icon={<CheckCircle2 size={15} aria-hidden />}>{canTest ? t('Serveur enregistré. Testez la connexion pour vérifier qu’il accepte vos identifiants.') : t('Serveur enregistré.')}</Callout>}
            {!dirty && testResult && (testResult.ok
              ? <Callout tone="emerald" icon={<CheckCircle2 size={15} aria-hidden />}>{t('Connexion vérifiée : le serveur accepte vos identifiants.')}</Callout>
              : <Callout tone="rose" icon={<XCircle size={15} aria-hidden />}>{testResult.error ? t('Le test a échoué : {error} Vérifiez l’adresse, le port, le chiffrement et les identifiants.', { error: testResult.error }) : t('Le test a échoué. Vérifiez l’adresse, le port, le chiffrement et les identifiants.')}</Callout>)}
          </div>
        </form>
      )}
      <p className="mt-6 flex items-start gap-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
        <Info size={14} aria-hidden className="mt-0.5 shrink-0" />
        <span>{t('Pour que les simulations arrivent en boîte de réception, autorisez l’adresse d’envoi dans votre messagerie :')}{' '}
          <a href="https://learn.microsoft.com/fr-fr/microsoft-365/security/office-365-security/create-safe-sender-lists-in-office-365" target="_blank" rel="noreferrer" className={linkClass}>{t('guide Microsoft 365')}</a>{' · '}
          <a href="https://support.google.com/a/answer/60751" target="_blank" rel="noreferrer" className={linkClass}>{t('guide Google Workspace')}</a>.</span>
      </p>
    </section>
  );
}

/* ─── 3 · Account security ──────────────────────────────────────────────────────────────────────────────────────────── */

function MfaStep({ index, mfaEnabled, onDone }: { index: number; mfaEnabled: boolean | undefined; onDone: () => void }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [enrollment, setEnrollment] = useState<{ secret: string; qrCodeDataUrl: string } | null>(null);
  const [code, setCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);

  const start = useMutation({
    mutationFn: () => apiFetch<{ secret: string; qrCodeDataUrl: string }>('/auth/mfa/setup', { method: 'POST' }),
    onSuccess: (result) => { setEnrollment(result); setCode(''); requestAnimationFrame(() => document.getElementById('qs-mfa-code')?.focus()); },
  });
  const confirm = useMutation({
    mutationFn: () => apiFetch<{ backupCodes: string[] }>('/auth/mfa/enable', { method: 'POST', body: JSON.stringify({ code }) }),
    onSuccess: (result) => {
      setBackupCodes(result.backupCodes);
      setEnrollment(null);
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });

  async function copyCodes() {
    if (!backupCodes) return;
    try { await navigator.clipboard.writeText(backupCodes.join('\n')); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the codes stay on screen */ }
  }

  return (
    <section aria-labelledby={`quickstart-heading-${index}`}>
      <StepIntro index={index} title={t('Protégez votre compte administrateur')}>{t('Recommandé : un code de votre application d’authentification sera demandé à chaque connexion. Votre compte peut lancer des campagnes et voir les résultats de toute l’organisation.')}</StepIntro>
      {backupCodes ? (
        <div className="space-y-4">
          <Callout tone="emerald" role="status" icon={<CheckCircle2 size={15} aria-hidden />}>{t('Double authentification activée.')}</Callout>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-500/30 dark:bg-amber-500/10">
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">{t('Conservez ces codes de secours en lieu sûr.')}</p>
            <p className="mt-1 text-[13px] leading-5 text-amber-900/80 dark:text-amber-200/80">{t('Ils vous permettent de vous connecter si vous perdez votre téléphone. Chacun ne fonctionne qu’une fois et ils ne seront plus réaffichés.')}</p>
            <div className="mt-4 grid grid-cols-2 gap-2 font-mono text-sm text-slate-900 sm:grid-cols-4 dark:text-slate-100">{backupCodes.map((c) => <span key={c} className="rounded-lg bg-white px-3 py-1.5 text-center shadow-sm dark:bg-slate-900">{c}</span>)}</div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => void copyCodes()} className={secondaryClass}>{copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}{copied ? t('Copié') : t('Copier les codes')}</button>
              <button type="button" onClick={onDone} className={primaryClass}>{t('J’ai noté mes codes')}<ArrowRight size={15} aria-hidden /></button>
            </div>
            <span role="status" className="sr-only">{copied ? t('Codes copiés dans le presse-papiers') : ''}</span>
          </div>
        </div>
      ) : mfaEnabled ? (
        <Callout tone="emerald" icon={<CheckCircle2 size={15} aria-hidden />}>{t('Votre compte est déjà protégé par la double authentification.')}</Callout>
      ) : enrollment ? (
        <form onSubmit={(e) => { e.preventDefault(); if (code.length === 6 && !confirm.isPending) confirm.mutate(); }} className="grid gap-5 rounded-xl border border-slate-200 p-5 sm:grid-cols-[auto_minmax(0,1fr)] dark:border-slate-800">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL generated by the API */}
          <img src={enrollment.qrCodeDataUrl} alt={t('QR code à scanner avec votre application d’authentification')} width={160} height={160} className="h-40 w-40 rounded-lg border border-slate-200 bg-white p-1.5 dark:border-slate-700" />
          <div className="min-w-0 space-y-4">
            <ol className="list-decimal space-y-1 pl-4 text-sm leading-6 text-slate-700 dark:text-slate-300">
              <li>{t('Scannez ce QR code avec Google Authenticator, Microsoft Authenticator ou une application équivalente.')}</li>
              <li>{t('Saisissez le code à 6 chiffres qu’elle affiche.')}</li>
            </ol>
            <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Impossible de scanner ? Clé à saisir :')} <code className="break-all rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800 dark:bg-slate-800 dark:text-slate-200">{enrollment.secret}</code></p>
            <Field id="qs-mfa-code" label={t('Code à 6 chiffres')} error={confirm.isError ? message(confirm.error, t('Code invalide.')) : undefined}>
              <input id="qs-mfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={`${inputClass} max-w-[12rem] font-mono tracking-[0.3em]`} value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); confirm.reset(); }} {...described('qs-mfa-code', confirm.isError ? 'x' : undefined)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={code.length !== 6 || confirm.isPending} aria-busy={confirm.isPending} className={primaryClass}>{confirm.isPending ? <><Loader2 size={15} aria-hidden className="motion-safe:animate-spin" />{t('Vérification…')}</> : t('Activer')}</button>
              <button type="button" onClick={() => { setEnrollment(null); setCode(''); confirm.reset(); requestAnimationFrame(() => document.getElementById('qs-mfa-start')?.focus()); }} className={ghostClass}>{t('Annuler')}</button>
            </div>
          </div>
        </form>
      ) : mfaEnabled === undefined ? (
        <div className="h-24 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />
      ) : (
        <div className="space-y-3">
          <button id="qs-mfa-start" type="button" onClick={() => start.mutate()} disabled={start.isPending} aria-busy={start.isPending} className={primaryClass}>
            {start.isPending ? <><Loader2 size={15} aria-hidden className="motion-safe:animate-spin" />{t('Préparation…')}</> : <><ShieldCheck size={16} aria-hidden />{t('Configurer la double authentification')}</>}
          </button>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('Environ deux minutes, avec votre téléphone. Également possible plus tard dans')} <Link href="/settings/account/security" className={linkClass}>{t('Sécurité du compte')}</Link>.</p>
          {start.isError && <Callout tone="rose" role="alert" icon={<AlertCircle size={15} aria-hidden />}>{message(start.error, t('La configuration n’a pas pu démarrer. Réessayez.'))}</Callout>}
        </div>
      )}
    </section>
  );
}

/* ─── Summary ───────────────────────────────────────────────────────────────────────────────────────────────────────── */

function Summary({ index, steps, ready, missing, exposureEnabled, leagueEnabled, onGoTo, onNavigate }: { index: number; steps: Record<SetupStepKey, StepStatus>; ready: boolean; missing: SetupStepKey[]; exposureEnabled?: boolean; leagueEnabled?: boolean; onGoTo: (i: number) => void; onNavigate: () => void }) {
  const t = useT();
  const smtpCaveat = steps.smtp.state === 'warning';
  const title = ready ? t('Votre espace est prêt pour une première simulation') : t('{count, plural, one {Encore une étape indispensable} other {Encore # étapes indispensables}}', { count: missing.length });
  const optional = [
    exposureEnabled !== undefined && { label: t('Détection des fuites de données'), state: exposureEnabled ? t('Activée') : t('Désactivée'), text: t('Demande votre accord explicite : les adresses sont transmises à un prestataire.'), href: '/risk/exposure' },
    leagueEnabled !== undefined && { label: 'Cyber League', state: leagueEnabled ? t('Activée') : t('Désactivée'), text: t('Points, badges et défis pour vos collaborateurs. Participation volontaire.'), href: '/settings/gamification' },
  ].filter(Boolean) as { label: string; state: string; text: string; href: string }[];

  return (
    <section aria-labelledby={`quickstart-heading-${index}`}>
      <StepIntro index={index} title={title}>
        {ready
          ? t('Vous avez des collaborateurs et un serveur d’envoi : vous pouvez planifier une campagne dès maintenant.')
          : t('Sans ces réglages, aucune simulation ne peut partir. Vous pourrez y revenir à tout moment depuis le bouton Démarrage rapide, en haut de l’écran.')}
      </StepIntro>
      <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {STEPS.map((s, i) => {
          const status = steps[s.key];
          return (
            <li key={s.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5">
              <StateDot state={status.state} number={i + 1} />
              <div className="min-w-0 flex-1 basis-40">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t(s.title)}{!s.essential && <span className="ml-2 text-xs font-normal text-slate-400 dark:text-slate-500">{t('recommandé')}</span>}</p>
                <p className={`text-[13px] ${stateText[status.state]}`}>{status.state === 'unknown' ? t('Non visible avec votre rôle') : status.label}</p>
              </div>
              <button type="button" onClick={() => onGoTo(i)} className={isSettled(status) ? ghostClass : secondaryClass}>{isSettled(status) ? t('Modifier') : t('Configurer')}</button>
            </li>
          );
        })}
      </ul>
      {smtpCaveat && <div className="mt-3"><Callout tone="amber" icon={<AlertTriangle size={15} aria-hidden />}>{steps.smtp.state === 'warning' && steps.smtp.label === t('Dernier test en échec') ? t('Le dernier test du serveur d’envoi a échoué : les e-mails risquent de ne pas partir.') : t('Le serveur d’envoi n’a pas encore été testé.')} <button type="button" onClick={() => onGoTo(1)} className={linkClass}>{t('Tester la connexion')}</button></Callout></div>}

      {optional.length > 0 && (
        <div className="mt-8">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{t('Facultatif, quand vous le souhaitez')}</h4>
          <ul className="mt-3 space-y-2">
            {optional.map((o) => (
              <li key={o.href} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/50">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{o.label} <span className="ml-1 text-xs font-normal text-slate-500 dark:text-slate-400">· {o.state}</span></p>
                  <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{o.text}</p>
                </div>
                <Link href={o.href} onClick={onNavigate} className={`text-sm ${linkClass}`}>{t('Régler')}</Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/* ─── Dialog ────────────────────────────────────────────────────────────────────────────────────────────────────────── */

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

/** GET /settings/smtp answers an empty body when nothing is saved yet (the API returns null): that is "not configured", not an error. */
async function fetchSmtpConfig(): Promise<SmtpConfig> {
  try {
    return (await apiFetch<SmtpConfig>('/settings/smtp')) ?? null;
  } catch (cause) {
    if (cause instanceof SyntaxError) return null;
    throw cause;
  }
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Quick start: the two settings without which no simulation can leave (people, sending server), then the account's own security,
 * then a summary built from the server's real state. Every step saves through its own button and says so; moving between steps
 * never saves, never loses what was typed (every step stays mounted), and never changes anything. Closing (cross, Escape,
 * "Terminer plus tard") only hides the dialog. `onStart` — recording the walkthrough as finished — is only offered once the
 * essentials are in place.
 */
export function QuickStartDialog({ open, onStart, starting, onClose, notice, connectError, connectErrorProvider }: { open: boolean; onStart: () => void; starting: boolean; onClose: () => void; notice?: string; connectError?: string; connectErrorProvider?: 'microsoft' | 'google' }) {
  const t = useT();
  const router = useRouter();
  const { hasPermission } = useAuth();
  const [index, setIndex] = useState(0);
  const [connectOpen, setConnectOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  // Where the Microsoft consent brings the admin back: the screen this quick start was opened from.
  const [returnTo] = useState(() => {
    if (typeof window === 'undefined') return '/dashboard?quickstart=1';
    return window.location.pathname.startsWith('/employees') ? '/employees?quickstart=1' : '/dashboard?quickstart=1';
  });

  const can = { viewPeople: hasPermission('employees.view'), addPeople: hasPermission('employees.create'), viewSmtp: hasPermission('smtp.view'), editSmtp: hasPermission('smtp.edit'), testSmtp: hasPermission('smtp.test'), createCampaign: hasPermission('campaigns.create') };
  // The real state of each setting, read from the server: the steps, the progress and the summary all derive from it.
  const { data: integration } = useQuery<{ connections: Connection[] }>({ queryKey: ['microsoft-integration'], queryFn: () => apiFetch('/integrations/microsoft'), enabled: open });
  const { data: googleIntegration } = useQuery<{ connections: Connection[] }>({ queryKey: ['google-workspace-integration'], queryFn: () => apiFetch('/integrations/google-workspace'), enabled: open });
  const directories: Connection[] = [
    ...(integration?.connections ?? []).map((c) => ({ ...c, provider: 'microsoft' as const })),
    ...(googleIntegration?.connections ?? []).filter((c) => c.authStatus !== 'REAUTH_REQUIRED').map((c) => ({ ...c, provider: 'google' as const })),
  ];
  const { data: employeeStats } = useQuery<{ total: number }>({ queryKey: ['employees', 'stats'], queryFn: () => apiFetch('/employees/stats'), enabled: open && can.viewPeople });
  const { data: smtpConfig, isLoading: smtpLoading } = useQuery<SmtpConfig>({ queryKey: ['smtp-config'], queryFn: fetchSmtpConfig, enabled: open && can.viewSmtp });
  const { data: me } = useQuery<AuthUser>({ queryKey: ['auth', 'me'], queryFn: () => apiFetch('/auth/me'), enabled: open });
  const { data: exposure } = useQuery<{ enabled: boolean }>({ queryKey: ['exposure', 'overview'], queryFn: () => apiFetch('/exposure/overview'), enabled: open, retry: false });
  const { data: league } = useQuery<{ enabled: boolean }>({ queryKey: ['gamification-settings'], queryFn: gamificationApi.settings, enabled: open, retry: false });
  const status = setupStatus({ employees: employeeStats?.total, smtp: smtpConfig === undefined ? undefined : (smtpConfig as SmtpFacts), mfaEnabled: me?.mfaEnabled });

  // Open: remember what had focus, keep the page behind still, give it back on close.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; previous?.focus?.(); };
  }, [open]);

  // Each step's heading takes focus when it opens (and the first one when the dialog opens).
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => document.getElementById(`quickstart-heading-${index}`)?.focus({ preventScroll: false }));
    return () => cancelAnimationFrame(id);
  }, [open, index]);

  // Escape closes; Tab stays inside the dialog — listened on the document, so it holds even when the focused control has just
  // disappeared (a form replaced by its result). Both belong to the directory dialog while it is on top.
  useEffect(() => {
    if (!open || connectOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { onClose(); return; }
      const panel = panelRef.current;
      if (event.key !== 'Tab' || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0], last = items[items.length - 1];
      const inside = panel.contains(document.activeElement);
      if (!inside) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, connectOpen, onClose]);

  if (!open) return null;

  const current = index < SUMMARY ? STEPS[index] : null;
  const currentStatus = current ? status.steps[current.key] : null;
  const next = () => setIndex((i) => Math.min(SUMMARY, i + 1));
  const finishAndPlan = () => { onStart(); router.push('/campaigns?create=1'); };
  const firstMissing = status.missing.length > 0 ? STEPS.findIndex((s) => s.key === status.missing[0]) : -1;

  return (
    <div className="fixed inset-0 z-[100] flex items-stretch justify-center bg-slate-950/50 sm:items-center sm:p-4 motion-safe:animate-[login-in_200ms_ease-out_both]">
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="quickstart-title" className="flex h-dvh w-full flex-col overflow-hidden bg-white text-slate-900 shadow-2xl shadow-slate-950/30 sm:h-[min(760px,calc(100dvh-2rem))] sm:max-w-[980px] sm:rounded-2xl md:flex-row dark:bg-slate-900 dark:text-slate-100">
        {/* Rail: where the person is, and the real state of every step — the same on the first visit and the tenth. */}
        <aside className="shrink-0 border-b border-slate-200 bg-slate-50 px-5 py-4 md:flex md:w-[264px] md:flex-col md:border-b-0 md:border-r md:px-6 md:py-7 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-violet-700 dark:text-violet-300">{t('Démarrage rapide')}</p>
              <h2 id="quickstart-title" className="mt-1 text-lg font-semibold tracking-tight text-slate-950 dark:text-white">{t('Configurer votre espace')}</h2>
            </div>
            <button type="button" onClick={onClose} aria-label={t('Fermer le démarrage rapide')} className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 outline-none hover:bg-slate-200/70 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 md:hidden dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"><X size={18} aria-hidden /></button>
          </div>
          <p className="mt-2 hidden text-[13px] leading-5 text-slate-500 md:block dark:text-slate-400">{t('Deux réglages indispensables avant votre première simulation, un recommandé. Le reste peut attendre.')}</p>

          {/* Small screens: one line and a bar, the list would push the step below the fold. */}
          <div className="mt-3 md:hidden">
            <p className="text-[13px] font-medium text-slate-600 dark:text-slate-300">{current ? t('Étape {step} sur {total} · {title}', { step: index + 1, total: STEPS.length, title: t(current.title) }) : t('Récapitulatif')}</p>
            <div className="mt-2 flex gap-1.5" aria-hidden>
              {STEPS.map((s, i) => <span key={s.key} className={`h-1 flex-1 rounded-full ${status.steps[s.key].state === 'done' ? 'bg-emerald-500' : i === index ? 'bg-violet-600' : 'bg-slate-200 dark:bg-slate-700'}`} />)}
            </div>
          </div>

          <nav aria-label={t('Étapes de configuration')} className="mt-7 hidden md:block">
            <ol className="space-y-1">
              {[...STEPS.map((s, i) => ({ label: t(s.title), i, status: status.steps[s.key] as StepStatus | null, essential: s.essential })), { label: t('Récapitulatif'), i: SUMMARY, status: null, essential: false }].map((item) => {
                const active = item.i === index;
                return (
                  <li key={item.label}>
                    <button type="button" onClick={() => setIndex(item.i)} aria-current={active ? 'step' : undefined} className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left outline-none transition focus-visible:ring-2 focus-visible:ring-violet-500 ${active ? 'bg-white shadow-[0_1px_3px_rgba(15,23,42,0.08)] ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700' : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'}`}>
                      {item.status ? <StateDot state={item.status.state} number={item.i + 1} /> : <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${status.ready ? 'bg-violet-600 text-white' : 'bg-white text-slate-400 ring-1 ring-slate-300 dark:bg-slate-900 dark:ring-slate-600'}`}><Check size={14} aria-hidden /></span>}
                      <span className="min-w-0">
                        <span className={`block text-sm ${active ? 'font-semibold text-slate-950 dark:text-white' : 'font-medium text-slate-700 dark:text-slate-300'}`}>{item.label}</span>
                        {item.status && <span className={`block truncate text-xs ${stateText[item.status.state]}`}>{item.status.state === 'unknown' ? (item.essential ? t('Indispensable') : t('Recommandé')) : item.status.state === 'todo' && !item.essential ? t('Recommandée') : item.status.label}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        </aside>

        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <button type="button" onClick={onClose} aria-label={t('Fermer le démarrage rapide')} className="absolute right-4 top-4 z-10 hidden h-10 w-10 items-center justify-center rounded-lg text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 md:flex dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"><X size={18} aria-hidden /></button>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-6 sm:px-8 md:py-9 md:pr-16">
            {/* Every step stays mounted: going back and forth keeps what was typed and never re-runs anything. */}
            <div hidden={index !== 0}><UsersStep index={0} status={status.steps.users} canView={can.viewPeople} canCreate={can.addPeople} connections={directories} onConnect={() => setConnectOpen(true)} onNavigate={onClose} notice={notice} connectError={connectError} connectErrorProvider={connectErrorProvider} /></div>
            <div hidden={index !== 1}><SmtpStep index={1} config={smtpConfig} loading={smtpLoading} canView={can.viewSmtp} canEdit={can.editSmtp} canTest={can.testSmtp} /></div>
            <div hidden={index !== 2}><MfaStep index={2} mfaEnabled={me?.mfaEnabled} onDone={next} /></div>
            {index === SUMMARY && <Summary index={SUMMARY} steps={status.steps} ready={status.ready} missing={status.missing} exposureEnabled={exposure?.enabled} leagueEnabled={league?.enabled} onGoTo={setIndex} onNavigate={onClose} />}
          </div>

          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3.5 sm:px-8 dark:border-slate-800">
            {index > 0 ? <button type="button" onClick={() => setIndex((i) => Math.max(0, i - 1))} className={ghostClass}><ArrowLeft size={15} aria-hidden />{t('Précédent')}</button> : <span />}
            {current && currentStatus ? (
              isSettled(currentStatus)
                ? <button type="button" onClick={next} className={primaryClass}>{t('Continuer')}<ArrowRight size={15} aria-hidden /></button>
                : <button type="button" onClick={next} className={secondaryClass}>{current.essential ? t('Passer pour l’instant') : t('Plus tard')}<ArrowRight size={15} aria-hidden /></button>
            ) : status.ready ? (
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={onStart} disabled={starting} className={can.createCampaign ? secondaryClass : primaryClass}>{starting ? t('Enregistrement…') : t('Terminer')}</button>
                {can.createCampaign && <button type="button" onClick={finishAndPlan} disabled={starting} className={primaryClass}>{t('Planifier une campagne')}<ArrowRight size={15} aria-hidden /></button>}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={onClose} className={ghostClass}>{t('Terminer plus tard')}</button>
                {firstMissing >= 0 && <button type="button" onClick={() => setIndex(firstMissing)} className={primaryClass}>{t('Reprendre : {step}', { step: t(STEPS[firstMissing].title).toLowerCase() })}<ArrowRight size={15} aria-hidden /></button>}
              </div>
            )}
          </footer>
        </div>
      </div>
      <DirectorySyncDialog open={connectOpen} onClose={() => setConnectOpen(false)} returnTo={returnTo} />
    </div>
  );
}
