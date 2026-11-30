"use client";

import Link from 'next/link';
import { AlertTriangle, CheckCircle2, ClipboardCopy, Info, Loader2, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../../lib/api';
import { apiFetchNullable } from '../../../../../lib/api-nullable';
import { EMAIL_DOMAIN_KEY, fetchEmailDomain, type EmailDomain } from '../../../../../lib/email-domain';
import { useAuth } from '../../../../../lib/auth-context';
import { useLocale, useT } from '../../../../../lib/i18n';
import { dnsRequestText, parseDomainInput, senderCheck } from '../../../../../lib/sending-domain';
import { useToast } from '../../../../../lib/toast-context';
import { CopyField } from '../../../../../components/settings/CopyField';
import { ConfirmDialog } from '../../../../../components/ui/ConfirmDialog';
import { Field, inputClass } from '../../../../../components/ui/FormField';
import { focusRing, primaryButton, quietButton } from '../../../../../components/ui/button-styles';
import { FormBlock, FormPanel } from '../../../../../components/simulations/FormBlocks';
import { StatusPanel } from '../../../../../components/simulations/StatusPanel';
import { Steps, type StepItem } from '../../../../../components/simulations/Steps';

type DnsRecord = { name: string; value: string };
type SmtpSummary = { fromEmail: string } | null;

/**
 * Configuration › Simulations › Domaine d'envoi: the organisation proves it owns the domain its simulations are sent from, in three steps that follow the real mechanism
 * (api/src/onboarding/email-domains.service.ts): declare it, add a TXT record to its DNS, let Humely look for that record. The DNS value is stored only as a hash — it is shown
 * once, when it is created — and a domain is « vérifié » only when that record was really found.
 */
export default function OrganizationDomainsPage() {
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLInputElement>(null);

  const { data: emailDomain, isLoading, isError, refetch } = useQuery<EmailDomain>({ queryKey: EMAIL_DOMAIN_KEY, queryFn: fetchEmailDomain });
  const { data: smtp } = useQuery<SmtpSummary>({ queryKey: ['smtp-config'], queryFn: () => apiFetchNullable<NonNullable<SmtpSummary>>('/settings/smtp'), enabled: hasPermission('smtp.view'), retry: false, staleTime: 60_000 });

  const [domain, setDomain] = useState('');
  const [dnsRecord, setDnsRecord] = useState<DnsRecord | null>(null);
  const [recordDomain, setRecordDomain] = useState('');
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [lastCheck, setLastCheck] = useState<'found' | 'missing' | null>(null);
  const [copiedRequest, setCopiedRequest] = useState(false);
  useEffect(() => { if (!copiedRequest) return; const id = window.setTimeout(() => setCopiedRequest(false), 2000); return () => window.clearTimeout(id); }, [copiedRequest]);

  const parsed = parseDomainInput(domain);
  const status = emailDomain?.status ?? 'NOT_CONFIGURED';
  const hasDomain = Boolean(emailDomain?.domain);

  const registerDomain = useMutation({
    mutationFn: (value: string) => apiFetch<{ domain: string; dnsRecord: DnsRecord }>('/onboarding/email-domain', { method: 'POST', body: JSON.stringify({ domain: value }) }),
    onSuccess: (result) => { setDnsRecord(result.dnsRecord); setRecordDomain(result.domain ?? parsed.value); setError(''); setDomain(''); setLastCheck(null); void queryClient.invalidateQueries({ queryKey: ['email-domain'] }); void queryClient.invalidateQueries({ queryKey: ['onboarding'] }); },
    onError: (cause) => setError(cause instanceof Error ? cause.message : t('Enregistrement impossible')),
  });

  const verifyDomain = useMutation({
    mutationFn: () => apiFetch('/onboarding/email-domain/verify', { method: 'POST' }),
    onSuccess: async () => {
      setError('');
      const fresh = await queryClient.fetchQuery<EmailDomain>({ queryKey: EMAIL_DOMAIN_KEY, queryFn: fetchEmailDomain, staleTime: 0 });
      void queryClient.invalidateQueries({ queryKey: ['onboarding'] });
      if (fresh?.status === 'VERIFIED') { setDnsRecord(null); setLastCheck('found'); toast.success(t('Domaine vérifié.')); }
      else setLastCheck('missing');
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : t('Vérification impossible')),
  });

  // Replacing a domain, or asking for a new record, changes what the DNS must hold.
  const submit = () => { if (!parsed.value || parsed.error) return; if (hasDomain) setConfirming(true); else registerDomain.mutate(parsed.value); };
  const verifiedOn = emailDomain?.verifiedAt ? new Date(emailDomain.verifiedAt).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) : null;
  const check = senderCheck(smtp?.fromEmail, emailDomain);

  if (isLoading) return <div role="status" className="h-48 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">{t('Chargement…')}</span></div>;
  if (isError) return <p role="alert" className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800 dark:bg-rose-950/30 dark:text-rose-300">{t('Impossible de charger le domaine d’envoi.')} <button type="button" onClick={() => void refetch()} className="font-semibold underline">{t('Réessayer')}</button></p>;

  const steps: StepItem[] = [
    { label: t('Déclarer le domaine'), sub: hasDomain ? emailDomain!.domain : t('Celui de vos adresses d’envoi'), state: hasDomain ? 'done' : 'current' },
    { label: t('Ajouter l’enregistrement DNS'), sub: t('Chez le gestionnaire du domaine'), state: !hasDomain ? 'upcoming' : status === 'VERIFIED' || status === 'FAILED' ? 'done' : 'current' },
    { label: t('Vérifier'), sub: t('Humely cherche l’enregistrement'), state: !hasDomain ? 'upcoming' : status === 'VERIFIED' ? 'done' : status === 'FAILED' ? 'failed' : 'upcoming' },
  ];
  const tone = verifyDomain.isPending ? 'busy' : status === 'VERIFIED' ? 'ok' : status === 'FAILED' ? 'error' : 'attention';
  const title = verifyDomain.isPending ? t('Vérification en cours…')
    : status === 'VERIFIED' ? t('{domain} est vérifié', { domain: emailDomain!.domain })
    : status === 'PENDING' ? t('{domain} attend sa vérification', { domain: emailDomain!.domain })
    : status === 'FAILED' ? t('La vérification de {domain} a échoué', { domain: emailDomain!.domain })
    : t('Aucun domaine d’envoi');
  const detail = verifyDomain.isPending ? t('Humely cherche l’enregistrement dans la zone DNS de votre domaine.')
    : status === 'VERIFIED' ? (verifiedOn ? t('Vérifié le {date} : le domaine est bien le vôtre.', { date: verifiedOn }) : t('Le domaine est bien le vôtre.'))
    : status === 'FAILED' ? t('L’enregistrement DNS n’a pas été trouvé. Vérifiez-le, puis relancez la vérification.')
    : status === 'PENDING' ? t('Ajoutez l’enregistrement DNS ci-dessous, puis lancez la vérification.')
    : t('Déclarez le domaine depuis lequel vos simulations partent : il prouve que vous en êtes propriétaire.');

  const changeForm = (
    <div className="space-y-3">
      <Field id="domain-input" label={t('Domaine d’envoi')} error={parsed.error} hint={parsed.fixed ? t('Nous utiliserons « {domain} ».', { domain: parsed.fixed }) : t('Un nom de domaine, pas une adresse e-mail. Exemple : exemple.fr')}>
        <div className="flex flex-wrap items-start gap-2">
          <input ref={formRef} id="domain-input" value={domain} onChange={(e) => setDomain(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} placeholder={t('exemple.fr')} autoComplete="off" spellCheck={false} inputMode="url" aria-invalid={Boolean(parsed.error)} aria-describedby={parsed.error ? 'domain-input-error' : 'domain-input-hint'} className={`${inputClass({ invalid: Boolean(parsed.error) })} min-w-[14rem] max-w-xs flex-1`} />
          <button type="button" onClick={submit} disabled={!parsed.value || Boolean(parsed.error) || registerDomain.isPending} className={primaryButton}>
            {registerDomain.isPending && <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />}{hasDomain ? t('Enregistrer ce domaine') : t('Déclarer ce domaine')}
          </button>
        </div>
      </Field>
      {hasDomain && <p className="text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Déclarer le même domaine renouvelle l’enregistrement DNS à ajouter.')}</p>}
    </div>
  );

  return (
    <div className="space-y-6">
      <StatusPanel tone={tone} title={title} detail={detail} />

      <FormPanel>
        <section aria-label={t('Les trois étapes')} className="px-5 py-6 sm:px-6"><Steps label={t('Vérification du domaine d’envoi')} steps={steps} /></section>

        {error && <p role="alert" className="bg-rose-50 px-5 py-3 text-sm text-rose-800 dark:bg-rose-950/30 dark:text-rose-300 sm:px-6">{error}</p>}

        {!hasDomain && (
          <FormBlock id="domain-form" title={t('Déclarer le domaine')} description={t('C’est la première étape : dites à Humely quel domaine vous possédez.')}>
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div>{canManage ? changeForm : <p className="text-sm text-slate-700 dark:text-slate-300">{t('Un administrateur de l’organisation peut déclarer le domaine d’envoi.')}</p>}</div>
              <div className="space-y-3 text-sm leading-6 text-slate-700 dark:text-slate-300">
                <p className="font-semibold text-slate-950 dark:text-slate-100">{t('Pourquoi un domaine ?')}</p>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>{t('Vos simulations partent d’adresses de ce domaine : il doit être le vôtre.')}</li>
                  <li>{t('La vérification prouve que vous en êtes propriétaire, en ajoutant un enregistrement TXT à son DNS.')}</li>
                  <li>{t('Ensuite, il vous suffit de lancer la vérification : cela ne prend que quelques minutes à votre service informatique.')}</li>
                </ul>
              </div>
            </div>
          </FormBlock>
        )}

        {hasDomain && status !== 'VERIFIED' && (
          <FormBlock id="domain-dns" title={t('Ajouter l’enregistrement DNS')} description={t('À ajouter chez le gestionnaire de votre domaine (OVH, Gandi, Cloudflare…), comme enregistrement de type TXT.')}>
            {dnsRecord ? (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-[7rem_minmax(0,1fr)]"><div><p className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Type')}</p><p className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-[13px] text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">TXT</p></div><CopyField label={t('Nom de l’enregistrement')} value={dnsRecord.name} /></div>
                <CopyField label={t('Valeur de l’enregistrement')} value={dnsRecord.value} hint={t('Cette valeur n’est affichée qu’une fois : elle n’est conservée que sous forme chiffrée. Copiez-la maintenant.')} />
                <div className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/50">
                  <p className="min-w-0 flex-1 text-sm text-slate-700 dark:text-slate-300">{t('Ce n’est pas vous qui gérez le DNS ? Envoyez ces trois informations à votre service informatique.')}</p>
                  <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(dnsRequestText(recordDomain || emailDomain!.domain, dnsRecord)); setCopiedRequest(true); } catch { toast.error(t('Copie impossible : sélectionnez les valeurs ci-dessus.')); } }} className={quietButton}>{copiedRequest ? <CheckCircle2 size={16} aria-hidden className="text-emerald-600" /> : <ClipboardCopy size={16} aria-hidden />}{copiedRequest ? t('Message copié') : t('Copier un message pour mon service informatique')}</button>
                </div>
                <p className="flex items-start gap-2 text-[13px] leading-5 text-slate-600 dark:text-slate-400"><Info size={14} aria-hidden className="mt-0.5 shrink-0" />{t('Certains gestionnaires ajoutent déjà le domaine à la fin du nom : saisissez alors seulement la partie avant votre domaine, « {prefix} ».', { prefix: dnsRecord.name.split('.')[0] })}</p>
              </div>
            ) : (
              <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">{t('Par sécurité, la valeur de l’enregistrement n’est affichée qu’une fois, au moment de la déclaration. Si vous ne l’avez plus, déclarez de nouveau {domain} pour en obtenir une nouvelle.', { domain: emailDomain!.domain })}</p>
            )}
          </FormBlock>
        )}

        {hasDomain && status !== 'VERIFIED' && canManage && (
          <FormBlock id="domain-verify" title={t('Vérifier')} description={t('Quand l’enregistrement est en place, Humely le cherche dans la zone DNS de votre domaine.')}>
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => verifyDomain.mutate()} disabled={verifyDomain.isPending} className={primaryButton}>{verifyDomain.isPending && <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />}{verifyDomain.isPending ? t('Vérification…') : t('Vérifier maintenant')}</button>
                <span className="text-sm text-slate-600 dark:text-slate-400">{t('La propagation d’un changement DNS peut prendre de quelques minutes à plusieurs heures.')}</span>
              </div>
              {lastCheck === 'missing' && (
                <div role="status" className="hub-reveal rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                  <p className="flex items-start gap-2 font-semibold"><AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />{t('L’enregistrement n’a pas été trouvé pour le moment.')}</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-9 text-[13px] leading-5">
                    <li>{t('Le changement n’est peut-être pas encore propagé : réessayez dans quelques minutes.')}</li>
                    <li>{t('Vérifiez que le nom et la valeur sont copiés à l’identique, sans espace.')}</li>
                    <li>{t('Si vous avez perdu la valeur, déclarez de nouveau le domaine pour en obtenir une nouvelle.')}</li>
                  </ul>
                </div>
              )}
            </div>
          </FormBlock>
        )}

        {hasDomain && status === 'VERIFIED' && (
          <FormBlock id="domain-verified" title={t('Ce que cela couvre')} description={t('Le domaine vérifié est celui depuis lequel partent vos simulations.')}>
            <div className="space-y-4 text-sm leading-6 text-slate-700 dark:text-slate-300">
              <p className="flex items-start gap-2"><ShieldCheck size={16} aria-hidden className="mt-1 shrink-0 text-emerald-600 dark:text-emerald-300" />{t('La vérification prouve que le domaine est à vous. L’authentification des e-mails (SPF, DKIM) se règle, elle, chez votre fournisseur de messagerie.')}</p>
              {check === 'match' && <p className="flex items-start gap-2 text-emerald-800 dark:text-emerald-300"><CheckCircle2 size={16} aria-hidden className="mt-1 shrink-0" />{t('L’adresse d’expédition du serveur d’envoi ({email}) est sur ce domaine.', { email: smtp?.fromEmail ?? '' })}</p>}
              {check === 'mismatch' && <p className="flex items-start gap-2 text-amber-800 dark:text-amber-300"><AlertTriangle size={16} aria-hidden className="mt-1 shrink-0" /><span>{t('L’adresse d’expédition du serveur d’envoi ({email}) n’est pas sur ce domaine.', { email: smtp?.fromEmail ?? '' })} <Link href="/settings/smtp#smtp-sender" className={`rounded font-semibold underline ${focusRing}`}>{t('Modifier l’adresse d’expédition')}</Link></span></p>}
              {check === 'no-sender' && <p className="flex items-start gap-2"><Info size={16} aria-hidden className="mt-1 shrink-0 text-slate-500 dark:text-slate-400" /><span>{t('Aucune adresse d’expédition n’est encore configurée.')} <Link href="/settings/smtp#smtp-sender" className={`rounded font-semibold text-violet-700 underline dark:text-violet-300 ${focusRing}`}>{t('Configurer le serveur d’envoi')}</Link></span></p>}
            </div>
          </FormBlock>
        )}

        {hasDomain && canManage && (
          <section id="domain-form" className="scroll-mt-28 px-5 py-4 sm:px-6">
            <details className="group" open={Boolean(domain)}>
              <summary className={`inline-flex min-h-10 cursor-pointer list-none items-center rounded-lg text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300 ${focusRing} [&::-webkit-details-marker]:hidden`}>{t('Changer de domaine ou renouveler l’enregistrement')}</summary>
              <div className="mt-3">{changeForm}</div>
            </details>
          </section>
        )}
      </FormPanel>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => { setConfirming(false); registerDomain.mutate(parsed.value); }}
        title={parsed.value === emailDomain?.domain ? t('Renouveler l’enregistrement DNS ?') : t('Remplacer le domaine d’envoi ?')}
        consequences={parsed.value === emailDomain?.domain
          ? [t('Un nouvel enregistrement DNS est généré : l’ancien ne sera plus valable.'), t('Le domaine repasse « en attente » jusqu’à sa nouvelle vérification.')]
          : [t('{domain} ne sera plus le domaine d’envoi de l’organisation.', { domain: emailDomain?.domain ?? '' }), t('Le nouveau domaine sera « en attente » tant que vous n’aurez pas ajouté l’enregistrement DNS et lancé la vérification.')]}
        confirmLabel={t('Continuer')}
        tone="warning"
        pending={registerDomain.isPending}
      />
    </div>
  );
}
