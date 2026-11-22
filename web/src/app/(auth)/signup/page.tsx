"use client";

import { browserTimeZone } from '../../../lib/geo';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Building2, Eye, EyeOff, LockKeyhole, Mail, Sparkles, UserRound } from 'lucide-react';
import { AuthShell, fieldClass, fieldIconClass, FieldError, FormError, labelClass, linkClass, revealButtonClass, StepHeader, SubmitButton } from '../../../components/auth/auth-ui';
import { FormEvent, Suspense, useEffect, useState, type ReactNode } from 'react';
import { apiFetch, AuthUser, HttpError, storeSession } from '../../../lib/api';
import { homePath } from '../../../lib/home-path';
import { useT } from '../../../lib/i18n';
import { trackMarketingEvent } from '../../../lib/marketing-analytics';
import { PRICING_PLANS, type PlanId } from '../../../lib/pricing';
import { MIN_PASSWORD_LENGTH, SIGNUP_FIELD_ORDER, validateSignup, type SignupErrors, type SignupFields } from '../../../lib/signup-validation';

type PlanIntent = { plan: PlanId; employees?: number; billing?: 'monthly' | 'annual' };

const FIELD_IDS: Record<keyof SignupFields, string> = { name: 'name', email: 'signup-email', password: 'signup-password', organizationName: 'organizationName' };

/** Reads the configuration carried over from the /tarification calculator's "Démarrer avec cette offre"
 * link (?plan=&employees=&billing=), shows the confirmation banner, AND reports it up to SignupPage via
 * `onIntent` so it's actually sent with `POST /auth/signup` (see auth/requested-plan.ts server-side) —
 * this used to be purely cosmetic, echoed in the banner and then silently dropped. It's still not a
 * subscription (Humely has no billing system), but the choice itself is no longer lost: Humely staff can
 * now see it against the new organization (see settings/organization/subscription's own "coming soon"
 * note — this is what will eventually feed real provisioning once that exists). Never silently turns an
 * unrecognized/missing plan id into a wrong label, and never reports an intent for one. */
function ConfiguredPlanBanner({ onIntent }: { onIntent: (intent: PlanIntent | null) => void }) {
  const t = useT();
  const params = useSearchParams();
  const planId = params.get('plan');
  const plan = PRICING_PLANS.find((p) => p.id === (planId as PlanId));

  useEffect(() => {
    if (!plan) {
      onIntent(null);
      return;
    }
    const employeesParam = params.get('employees');
    const employees = employeesParam && Number.isInteger(Number(employeesParam)) && Number(employeesParam) > 0 ? Number(employeesParam) : undefined;
    const billing = params.get('billing') === 'annual' ? 'annual' : params.get('billing') === 'monthly' ? 'monthly' : undefined;
    onIntent({ plan: plan.id, employees, billing });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-fire only when the plan itself changes; onIntent is a stable setState setter from the parent.
  }, [plan]);

  if (!plan) return null;
  const employees = params.get('employees');
  const annual = params.get('billing') === 'annual';
  return (
    <p className="mt-6 flex items-start gap-2.5 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-3 text-[13px] leading-5 text-violet-900 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-200">
      <Sparkles size={15} aria-hidden className="mt-0.5 shrink-0" />
      <span>{t('Vous démarrez avec l’offre')} <strong>{plan.name}</strong>{employees ? <> {t('pour')} <strong>{t('{count, plural, one {# collaborateur} other {# collaborateurs}}', { count: Number(employees) })}</strong></> : null}{annual ? t(', facturation annuelle.') : t(', facturation mensuelle.')}</span>
    </p>
  );
}

/** One labelled field with its icon, its hint (always visible) and its error (announced, and tied to the input). */
function Field({ field, label, icon, hint, error, children }: { field: keyof SignupFields; label: string; icon: ReactNode; hint?: string; error?: string; children: (describedBy: string | undefined) => ReactNode }) {
  const id = FIELD_IDS[field];
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <div className="relative">
        {children(describedBy)}
        {icon}
      </div>
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : hint ? <p id={`${id}-hint`} className="mt-2 text-[13px] leading-snug text-slate-500 dark:text-slate-400">{hint}</p> : null}
    </div>
  );
}

export default function SignupPage() {
  const t = useT();
  const router = useRouter();
  const [values, setValues] = useState<SignupFields>({ name: '', email: '', password: '', organizationName: '' });
  const [showPassword, setShowPassword] = useState(false);
  // Errors appear on submit, then each one clears as soon as its field is edited: nobody is told off while still typing.
  const [errors, setErrors] = useState<SignupErrors>({});
  const [emailTaken, setEmailTaken] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [planIntent, setPlanIntent] = useState<PlanIntent | null>(null);

  const set = (field: keyof SignupFields) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
    if (field === 'email') setEmailTaken(false);
  };

  function focusFirst(found: SignupErrors) {
    const first = SIGNUP_FIELD_ORDER.find((f) => found[f]);
    if (first) document.getElementById(FIELD_IDS[first])?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError('');
    setEmailTaken(false);
    const found = validateSignup(values);
    setErrors(found);
    if (Object.keys(found).length > 0) { focusFirst(found); return; }

    setLoading(true);
    trackMarketingEvent('signup_submitted');
    try {
      const { name, organizationName, email, password } = values;
      const result = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/signup', {
        method: 'POST',
        // The browser's time zone: the new organisation starts on the right local time (changeable in Paramètres → Général).
        body: JSON.stringify({ name, organizationName, email, password, timezone: browserTimeZone() ?? undefined, ...planIntent }),
      });
      trackMarketingEvent('signup_succeeded');
      storeSession(result);
      router.push(homePath(result.user.permissions));
    } catch (cause) {
      trackMarketingEvent('signup_failed');
      if (cause instanceof HttpError && cause.status === 409) {
        // The address already has an account: said under the field, with the way to that account.
        setEmailTaken(true);
        document.getElementById(FIELD_IDS.email)?.focus();
      } else if (cause instanceof HttpError && cause.fields && Object.keys(cause.fields).some((f) => f in FIELD_IDS)) {
        const server: SignupErrors = {};
        for (const [f, message] of Object.entries(cause.fields)) if (f in FIELD_IDS) server[f as keyof SignupFields] = message;
        setErrors(server);
        focusFirst(server);
      } else {
        setError(cause instanceof Error ? cause.message : t('La création de votre espace n’a pas abouti. Réessayez.'));
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell headerAside={<p className="hidden text-sm text-slate-500 sm:block dark:text-slate-400">{t('Déjà un compte ?')} <Link href="/login" className={linkClass}>{t('Se connecter')}</Link></p>}>
      <StepHeader title={t('Créez votre espace')}>{t('Votre compte administrateur et l’espace de votre organisation. Vous ajouterez vos collaborateurs juste après.')}</StepHeader>

      <Suspense fallback={null}>
        <ConfiguredPlanBanner onIntent={setPlanIntent} />
      </Suspense>

      <form onSubmit={submit} noValidate className="mt-9 space-y-5">
        <Field field="name" label={t('Votre nom')} error={errors.name} icon={<UserRound size={17} aria-hidden className={fieldIconClass} />}>
          {(describedBy) => <input id={FIELD_IDS.name} autoComplete="name" value={values.name} onChange={(e) => set('name')(e.target.value)} placeholder={t('Jeanne Martin')} aria-invalid={Boolean(errors.name)} aria-describedby={describedBy} className={fieldClass} />}
        </Field>
        <Field
          field="email"
          label={t('Adresse e-mail professionnelle')}
          error={errors.email ?? (emailTaken ? t('Un compte existe déjà avec cette adresse.') : undefined)}
          icon={<Mail size={17} aria-hidden className={fieldIconClass} />}
        >
          {(describedBy) => <input id={FIELD_IDS.email} type="email" autoComplete="email" inputMode="email" value={values.email} onChange={(e) => set('email')(e.target.value)} placeholder={t('vous@entreprise.com')} aria-invalid={Boolean(errors.email) || emailTaken} aria-describedby={describedBy} className={fieldClass} />}
        </Field>
        {emailTaken && <p className="-mt-3 pl-5 text-[13px] text-slate-600 dark:text-slate-400"><Link href="/login" className={linkClass}>{t('Se connecter')}</Link> {t('ou')} <Link href="/forgot-password" className={linkClass}>{t('réinitialiser le mot de passe')}</Link>.</p>}
        <Field field="password" label={t('Mot de passe')} hint={t('{min} caractères minimum.', { min: MIN_PASSWORD_LENGTH })} error={errors.password} icon={<LockKeyhole size={17} aria-hidden className={fieldIconClass} />}>
          {(describedBy) => (
            <>
              <input id={FIELD_IDS.password} type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={values.password} onChange={(e) => set('password')(e.target.value)} aria-invalid={Boolean(errors.password)} aria-describedby={describedBy} className={`${fieldClass} pr-12`} />
              <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? t('Masquer le mot de passe') : t('Afficher le mot de passe')} aria-pressed={showPassword} className={revealButtonClass}>{showPassword ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}</button>
            </>
          )}
        </Field>
        <Field field="organizationName" label={t('Nom de votre entreprise')} hint={t('Il apparaît dans votre espace et les e-mails envoyés à vos collaborateurs. Modifiable ensuite.')} error={errors.organizationName} icon={<Building2 size={17} aria-hidden className={fieldIconClass} />}>
          {(describedBy) => <input id={FIELD_IDS.organizationName} autoComplete="organization" value={values.organizationName} onChange={(e) => set('organizationName')(e.target.value)} placeholder={t('Acme SAS')} aria-invalid={Boolean(errors.organizationName)} aria-describedby={describedBy} className={fieldClass} />}
        </Field>
        {error && <FormError>{error}</FormError>}
        <div className="pt-1"><SubmitButton loading={loading} idle={t('Créer mon espace')} busy={t('Création de votre espace…')} /></div>
        <p className="text-center text-xs leading-5 text-slate-500 dark:text-slate-400">
          {t('En créant votre espace, vous acceptez les')} <Link href="/cgu" className="underline underline-offset-2 hover:text-slate-700 dark:hover:text-slate-200">{t('CGU/CGV')}</Link> {t('et la')} <Link href="/rgpd" className="underline underline-offset-2 hover:text-slate-700 dark:hover:text-slate-200">{t('politique RGPD')}</Link> {t('de Humely.')}
        </p>
      </form>

      <p className="mt-8 text-center text-sm text-slate-500 sm:hidden dark:text-slate-400">{t('Déjà un compte ?')} <Link href="/login" className={linkClass}>{t('Se connecter')}</Link></p>
    </AuthShell>
  );
}
