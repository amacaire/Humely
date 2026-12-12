"use client";

import { browserTimeZone } from '../../../lib/geo';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Building2, LockKeyhole, Mail, Sparkles, UserRound } from 'lucide-react';
import { AuthField, AuthShell, fieldClass, FormAlert, linkClass, PasswordInput, StepHeader, SubmitButton } from '../../../components/auth/auth-ui';
import { PasswordGuidance } from '../../../components/auth/PasswordGuidance';
import { FormEvent, Suspense, useEffect, useRef, useState } from 'react';
import { apiFetch, AuthUser, HttpError, storeSession } from '../../../lib/api';
import { homePath } from '../../../lib/home-path';
import { useT } from '../../../lib/i18n';
import { trackMarketingEvent } from '../../../lib/marketing-analytics';
import { PRICING_PLANS, type PlanId } from '../../../lib/pricing';
import { MIN_PASSWORD_LENGTH, SIGNUP_FIELD_ORDER, validateSignup, validateSignupOnLeave, type SignupErrors, type SignupFields } from '../../../lib/signup-validation';

type PlanIntent = { plan: PlanId; employees?: number; billing?: 'monthly' | 'annual' };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
    <p className="mt-6 flex items-start gap-2.5 rounded-xl bg-violet-50 px-4 py-3 text-[13.5px] leading-5 text-violet-950 ring-1 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-200 dark:ring-violet-500/30">
      <Sparkles size={15} aria-hidden className="mt-0.5 shrink-0" />
      <span>{t('Vous démarrez avec l’offre')} <strong>{plan.name}</strong>{employees ? <> {t('pour')} <strong>{t('{count, plural, one {# collaborateur} other {# collaborateurs}}', { count: Number(employees) })}</strong></> : null}{annual ? t(', facturation annuelle.') : t(', facturation mensuelle.')}</span>
    </p>
  );
}

/**
 * The organisation name a visitor already typed elsewhere on the site (the studio demonstration of /produits/simulation links here with
 * `?organisation=`): the field starts with it, still editable. Applied once, and only while the field is empty — never over what is typed.
 */
function OrganizationPrefill({ onPrefill }: { onPrefill: (name: string) => void }) {
  const params = useSearchParams();
  const raw = params.get('organisation');
  useEffect(() => {
    const name = (raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 100);
    if (name) onPrefill(name);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per parameter value; onPrefill only fills an empty field.
  }, [raw]);
  return null;
}

export default function SignupPage() {
  const t = useT();
  const router = useRouter();
  const [values, setValues] = useState<SignupFields>({ name: '', email: '', password: '', organizationName: '' });
  // Errors appear on submit, then each one clears as soon as its field is edited: nobody is told off while still typing.
  const [errors, setErrors] = useState<SignupErrors>({});
  const [emailTaken, setEmailTaken] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  // Set only once the server has created the space: the button then says so while the page changes (never before).
  const [done, setDone] = useState(false);
  const submitting = useRef(false);
  const [planIntent, setPlanIntent] = useState<PlanIntent | null>(null);
  // The password advice loads its engine only once the field has been used.
  const [passwordUsed, setPasswordUsed] = useState(false);

  const set = (field: keyof SignupFields) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
    if (field === 'email') setEmailTaken(false);
  };
  const leave = (field: keyof SignupFields) => () => { const message = validateSignupOnLeave(field, values); if (message) setErrors((e) => ({ ...e, [field]: message })); };

  function focusFirst(found: SignupErrors) {
    const first = SIGNUP_FIELD_ORDER.find((f) => found[f]);
    if (first) document.getElementById(FIELD_IDS[first])?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || done || submitting.current) return;
    setError('');
    setEmailTaken(false);
    const found = validateSignup(values);
    setErrors(found);
    if (Object.keys(found).length > 0) { focusFirst(found); return; }

    submitting.current = true;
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
      setDone(true);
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
      submitting.current = false;
      setLoading(false);
    }
  }

  return (
    <AuthShell footer={<>{t('Déjà un compte ?')} <Link href="/login" className={linkClass}>{t('Se connecter')}</Link></>}>
      <StepHeader eyebrow={t('Créer un espace')} title={t('Votre espace Humely commence ici.')}>{t('Créez votre compte administrateur et l’espace de votre organisation. Vous ajouterez vos collaborateurs juste après.')}</StepHeader>

      <Suspense fallback={null}>
        <ConfiguredPlanBanner onIntent={setPlanIntent} />
        <OrganizationPrefill onPrefill={(name) => setValues((v) => (v.organizationName ? v : { ...v, organizationName: name }))} />
      </Suspense>

      <form onSubmit={submit} noValidate className="mt-9">
        {/* Two groups, so it is clear what is being created: first the person, then the organisation. */}
        <fieldset className="space-y-4">
          <legend className="mb-4 font-mono text-[11.5px] uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">01 · {t('Votre compte administrateur')}</legend>
          <AuthField id={FIELD_IDS.name} label={t('Votre nom')} error={errors.name} icon={<UserRound size={18} />}>
            {(describedBy) => <input id={FIELD_IDS.name} autoComplete="name" value={values.name} onChange={(e) => set('name')(e.target.value)} onBlur={leave('name')} placeholder={t('Jeanne Martin')} aria-invalid={Boolean(errors.name) || undefined} aria-describedby={describedBy} className={fieldClass} />}
          </AuthField>
          <div>
            <AuthField id={FIELD_IDS.email} label={t('Adresse e-mail professionnelle')} error={errors.email ?? (emailTaken ? t('Un compte existe déjà avec cette adresse.') : undefined)} icon={<Mail size={18} />} valid={EMAIL.test(values.email.trim())}>
              {(describedBy) => <input id={FIELD_IDS.email} type="email" autoComplete="email" inputMode="email" autoCapitalize="off" spellCheck={false} value={values.email} onChange={(e) => set('email')(e.target.value)} onBlur={leave('email')} placeholder={t('vous@entreprise.com')} aria-invalid={Boolean(errors.email) || emailTaken || undefined} aria-describedby={describedBy} className={`${fieldClass} pr-11`} />}
            </AuthField>
            {emailTaken && <p className="pt-1.5 text-[13px] text-slate-700 dark:text-slate-300"><Link href="/login" className={linkClass}>{t('Se connecter')}</Link> {t('ou')} <Link href="/forgot-password" className={linkClass}>{t('réinitialiser le mot de passe')}</Link>.</p>}
          </div>
          <AuthField
            id={FIELD_IDS.password}
            label={t('Mot de passe')}
            error={errors.password}
            icon={<LockKeyhole size={18} />}
            hint={<PasswordGuidance password={values.password} min={MIN_PASSWORD_LENGTH} active={passwordUsed} />}
          >
            {(describedBy) => <PasswordInput id={FIELD_IDS.password} name="new-password" autoComplete="new-password" value={values.password} onChange={set('password')} onFocus={() => setPasswordUsed(true)} onBlur={leave('password')} invalid={Boolean(errors.password)} describedBy={describedBy} />}
          </AuthField>
        </fieldset>

        <fieldset className="mt-7 space-y-4">
          <legend className="mb-4 font-mono text-[11.5px] uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">02 · {t('Votre organisation')}</legend>
          <AuthField id={FIELD_IDS.organizationName} label={t('Nom de votre entreprise')} error={errors.organizationName} icon={<Building2 size={18} />} hint={t('Il apparaît dans votre espace et les e-mails envoyés à vos collaborateurs. Modifiable ensuite.')}>
            {(describedBy) => <input id={FIELD_IDS.organizationName} autoComplete="organization" value={values.organizationName} onChange={(e) => set('organizationName')(e.target.value)} onBlur={leave('organizationName')} placeholder={t('Acme SAS')} aria-invalid={Boolean(errors.organizationName) || undefined} aria-describedby={describedBy} className={fieldClass} />}
          </AuthField>
        </fieldset>

        <div className="mt-7 space-y-4">
          <FormAlert message={error} />
          <SubmitButton loading={loading} done={done} idle={t('Créer mon espace')} busy={t('Création de votre espace…')} success={t('Espace créé')} />
          <p className="text-center text-[12.5px] leading-5 text-slate-600 dark:text-slate-400">
            {t('En créant votre espace, vous acceptez les')} <Link href="/cgu" className="rounded underline underline-offset-2 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:text-slate-100">{t('CGU/CGV')}</Link> {t('et la')} <Link href="/rgpd" className="rounded underline underline-offset-2 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:text-slate-100">{t('politique RGPD')}</Link> {t('de Humely.')}
          </p>
        </div>
      </form>

    </AuthShell>
  );
}
