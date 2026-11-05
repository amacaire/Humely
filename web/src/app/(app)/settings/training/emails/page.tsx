"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail, Send } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../../../../lib/auth-context';
import { PropertyField, inputCls } from '../../../../../components/template-builder/PropertiesPanel';
import { courseEmailSettingsApi, type CourseEmailSettings, type CourseEmailVariant } from '../../../../../lib/training-settings';
import { useToast } from '../../../../../lib/toast-context';

const TOKEN_HINT = 'Jetons disponibles : {{first_name}}, {{company_name}}, {{course_name}}.';

export default function CourseEmailSettingsPage() {
  const { hasPermission, user } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ['course-email-settings'], queryFn: courseEmailSettingsApi.get });
  const [draft, setDraft] = useState<CourseEmailSettings | null>(null);
  const [variant, setVariant] = useState<CourseEmailVariant>('invitation');
  const [testEmail, setTestEmail] = useState(user?.email ?? '');
  const form = draft ?? data;

  const save = useMutation({
    mutationFn: (settings: CourseEmailSettings) => courseEmailSettingsApi.save(settings),
    onSuccess: (saved) => { queryClient.setQueryData(['course-email-settings'], saved); setDraft(null); toast.success('Réglages enregistrés.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Enregistrement impossible'),
  });

  const preview = useQuery({
    queryKey: ['course-email-preview', variant, form],
    queryFn: () => courseEmailSettingsApi.preview(form!, variant),
    enabled: !!form,
  });

  const sendTest = useMutation({
    mutationFn: () => courseEmailSettingsApi.sendTest(form!, variant, testEmail),
    onSuccess: () => toast.success(`E-mail de test envoyé à ${testEmail}.`),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Envoi impossible'),
  });

  if (!form) return <div role="status" className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none"><span className="sr-only">Chargement…</span></div>;
  const set = (patch: Partial<CourseEmailSettings>) => setDraft({ ...form, ...patch });
  const disabled = !canManage || form.useDefaultTheme;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">E-mails de cours</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">Personnalisez l’expéditeur, les objets et le texte des e-mails d’invitation et de rappel de cours.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-5">
          <section className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <label className="flex items-center justify-between gap-4">
              <span><span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">Utiliser le thème de l’e-mail par défaut</span><span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">Désactivez pour personnaliser l’expéditeur, les objets et le texte ci-dessous. La mise en page (Humely) reste identique dans les deux cas.</span></span>
              <input type="checkbox" role="switch" checked={form.useDefaultTheme} disabled={!canManage} onChange={(e) => set({ useDefaultTheme: e.target.checked })} className="mt-1 h-5 w-9 shrink-0 accent-violet-600" />
            </label>
          </section>

          <section className={`space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 ${disabled ? 'opacity-60' : ''}`}>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Expéditeur</p>
            <PropertyField label="Nom de l’expéditeur">
              <input type="text" placeholder="Sensibilisation des utilisateurs" value={form.senderName ?? ''} disabled={disabled} onChange={(e) => set({ senderName: e.target.value || null })} className={inputCls} />
            </PropertyField>
            <PropertyField label="Adresse e-mail de l’expéditeur">
              <input type="email" placeholder="formation@votre-domaine.fr" value={form.senderEmail ?? ''} disabled={disabled} onChange={(e) => set({ senderEmail: e.target.value || null })} className={inputCls} />
              <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">Affiché comme expéditeur, en plus de la configuration e-mail (SMTP) de l’organisation — ne remplace pas le serveur d’envoi.</p>
            </PropertyField>
          </section>

          <section className={`space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 ${disabled ? 'opacity-60' : ''}`}>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Invitation</p>
            <PropertyField label="Objet de l’invitation">
              <input type="text" placeholder="Inscription au cours : « {{course_name}} »" value={form.invitationSubject ?? ''} disabled={disabled} onChange={(e) => set({ invitationSubject: e.target.value || null })} className={inputCls} />
            </PropertyField>
            <PropertyField label="Objet de l’invitation (via simulation)">
              <input type="text" value={form.invitationViaSimulationSubject ?? ''} disabled className={inputCls} />
              <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">Non utilisé pour le moment : Humely n’envoie pas encore d’e-mail dédié aux formations déclenchées par une simulation.</p>
            </PropertyField>
            <PropertyField label="Texte d’invitation">
              <textarea rows={5} placeholder={`Bonjour {{first_name}},\n\n{{company_name}} vous invite à suivre la formation « {{course_name}} ».`} value={form.invitationBody ?? ''} disabled={disabled} onChange={(e) => set({ invitationBody: e.target.value || null })} className={`${inputCls} min-h-28 resize-y py-2`} />
              <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">{TOKEN_HINT}</p>
            </PropertyField>
          </section>

          <section className={`space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 ${disabled ? 'opacity-60' : ''}`}>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Rappel</p>
            <PropertyField label="Objet du rappel">
              <input type="text" placeholder="Rappel : formation « {{course_name}} » à terminer" value={form.reminderSubject ?? ''} disabled={disabled} onChange={(e) => set({ reminderSubject: e.target.value || null })} className={inputCls} />
            </PropertyField>
            <PropertyField label="Texte de rappel">
              <textarea rows={5} placeholder={`Bonjour {{first_name}},\n\nVotre formation « {{course_name}} » est toujours à terminer.`} value={form.reminderBody ?? ''} disabled={disabled} onChange={(e) => set({ reminderBody: e.target.value || null })} className={`${inputCls} min-h-28 resize-y py-2`} />
              <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">{TOKEN_HINT}</p>
            </PropertyField>
          </section>

          {canManage ? (
            <div className="flex items-center gap-3">
              <button type="button" disabled={!draft || save.isPending} onClick={() => draft && save.mutate(draft)} className="min-h-11 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-offset-2 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-40">{save.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
              {draft && <button type="button" onClick={() => setDraft(null)} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">Annuler</button>}
            </div>
          ) : <p className="text-xs text-slate-500 dark:text-slate-400">Vous n’avez pas la permission de modifier ces réglages.</p>}
        </div>

        <div className="space-y-3 lg:sticky lg:top-6 lg:self-start">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">Prévisualisation</p>
          <div className="flex gap-1 rounded-lg border border-slate-200 dark:border-slate-800 p-1">
            {([['invitation', 'Invitation'], ['reminder', 'Rappel']] as const).map(([value, label]) => (
              <button key={value} type="button" onClick={() => setVariant(value)} aria-pressed={variant === value} className={`flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md text-xs font-semibold ${variant === value ? 'bg-slate-900 text-white' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                <Mail size={13} aria-hidden />{label}
              </button>
            ))}
          </div>
          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="border-b border-slate-100 dark:border-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-400">{preview.data ? preview.data.subject : '…'}</div>
            {preview.isLoading ? (
              <div role="status" className="h-96 animate-pulse bg-slate-50 dark:bg-slate-800 motion-reduce:animate-none" />
            ) : (
              <iframe title="Aperçu de l’e-mail" srcDoc={preview.data?.html ?? ''} className="h-[560px] w-full" sandbox="" />
            )}
          </div>
          <div className="flex items-center gap-2">
            <input type="email" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} placeholder="vous@exemple.fr" className={`${inputCls} flex-1`} />
            <button type="button" disabled={!testEmail || sendTest.isPending} onClick={() => sendTest.mutate()} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"><Send size={14} aria-hidden />{sendTest.isPending ? 'Envoi…' : 'Envoyer un e-mail de test'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
