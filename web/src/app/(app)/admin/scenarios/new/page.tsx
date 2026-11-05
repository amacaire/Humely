"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Eye } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { useToast } from '../../../../../lib/toast-context';
import { Modal } from '../../../../../components/ui/Modal';
import { TemplatePreview } from '../../../../../components/TemplatePreview';

type EmailTemplateOption = { id: string; name: string; subject: string; body: string };
type PageTemplateOption = { id: string; name: string; category: string };

const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'];
const CATEGORIES = ['GENERAL', 'IT', 'MICROSOFT_365', 'FINANCE', 'RH', 'DIRECTION', 'LIVRAISON', 'FACTURATION', 'COLLABORATION', 'URGENCY', 'SOCIAL_ENGINEERING'];
const OBJECTIVES: Array<{ value: string; label: string }> = [
  { value: '', label: 'Aucun objectif précis' },
  { value: 'IDENTIFY_SUSPICIOUS_LINK', label: 'Identifier un lien suspect' },
  { value: 'VERIFY_SENDER', label: "Vérifier l'expéditeur" },
  { value: 'REPORT_SUSPICIOUS_EMAIL', label: 'Signaler un e-mail suspect' },
  { value: 'RESIST_URGENCY', label: "Résister à l'urgence" },
  { value: 'VERIFY_ATTACHMENT', label: 'Vérifier une pièce jointe' },
  { value: 'VERIFY_PAYMENT_REQUEST', label: 'Vérifier une demande de paiement' },
];

export default function NewAdminScenarioPage() {
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();

  const [name, setName] = useState('');
  const [category, setCategory] = useState('GENERAL');
  const [difficulty, setDifficulty] = useState('EASY');
  const [objective, setObjective] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [subject, setSubject] = useState('');
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [bodyHtml, setBodyHtml] = useState('');
  const [redFlagsInput, setRedFlagsInput] = useState('');
  const [emailTemplateId, setEmailTemplateId] = useState('');
  const [landingPageTemplateId, setLandingPageTemplateId] = useState('');
  const [preview, setPreview] = useState<{ html: string; subject?: string } | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  const { data: emailTemplates = [] } = useQuery<EmailTemplateOption[]>({ queryKey: ['admin-email-templates'], queryFn: () => apiFetch('/admin/email-templates'), enabled: Boolean(user?.isPlatformAdmin) });
  const { data: pageTemplates = [] } = useQuery<PageTemplateOption[]>({ queryKey: ['admin-page-templates'], queryFn: () => apiFetch('/admin/page-templates'), enabled: Boolean(user?.isPlatformAdmin) });
  const selectedEmailTemplate = emailTemplates.find((t) => t.id === emailTemplateId) ?? null;

  const previewMutation = useMutation({
    mutationFn: () => apiFetch<{ html: string; subject?: string }>('/templates/preview', {
      method: 'POST',
      body: JSON.stringify(selectedEmailTemplate
        ? { contentType: 'HTML', body: selectedEmailTemplate.body, subject: selectedEmailTemplate.subject, templateKind: 'EMAIL' }
        : { contentType: 'HTML', body: bodyHtml, subject, templateKind: 'EMAIL' }),
    }),
    onSuccess: (result) => { setPreview(result); setShowPreview(true); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Aperçu impossible'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ id: string }>('/admin/scenarios', {
        method: 'POST',
        body: JSON.stringify({
          name, category, difficulty, objective: objective || undefined,
          tags: tagsInput.split(',').map((t) => t.trim()).filter(Boolean),
          senderName, senderEmail,
          ...(emailTemplateId ? { emailTemplateId } : { subject, bodyHtml }),
          redFlags: redFlagsInput.split('\n').map((t) => t.trim()).filter(Boolean),
          landingPageTemplateId: landingPageTemplateId || undefined,
        }),
      }),
    onSuccess: (created) => { toast.success('Template créé en brouillon.'); router.push(`/admin/scenarios/${created.id}`); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Création impossible'),
  });

  if (!user?.isPlatformAdmin) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;
  }

  const hasEmailContent = emailTemplateId ? true : Boolean(subject.trim() && bodyHtml.trim());
  const canSubmit = name.trim() && senderName.trim() && senderEmail.trim() && hasEmailContent;

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-16">
      <Link href="/admin/scenarios" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Retour aux scénarios</Link>
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Créer un template</h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Créé en brouillon — invisible des clients tant qu&apos;il n&apos;est pas publié.</p>
      </div>

      <section className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Informations</h3>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom du scénario" className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />
        <div className="grid gap-3 sm:grid-cols-2">
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <div className="flex gap-2">
            {DIFFICULTIES.map((d) => (
              <button key={d} onClick={() => setDifficulty(d)} className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold ${difficulty === d ? 'border-violet-300 bg-violet-50 text-violet-700' : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'}`}>{d}</button>
            ))}
          </div>
        </div>
        <select value={objective} onChange={(e) => setObjective(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm">
          {OBJECTIVES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <input value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} placeholder="Tags séparés par des virgules (ex. microsoft, urgent)" className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Contenu de l&apos;e-mail</h3>
        <select value={emailTemplateId} onChange={(e) => setEmailTemplateId(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm">
          <option value="">— Contenu personnalisé —</option>
          {emailTemplates.map((t) => <option key={t.id} value={t.id}>{t.name} — {t.subject}</option>)}
        </select>
        <div className="grid gap-3 sm:grid-cols-2">
          <input value={senderName} onChange={(e) => setSenderName(e.target.value)} placeholder="Nom de l'expéditeur" className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />
          <input value={senderEmail} onChange={(e) => setSenderEmail(e.target.value)} placeholder="Adresse d'expéditeur" className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />
        </div>
        {selectedEmailTemplate ? (
          <div className="rounded-xl border border-violet-100 bg-violet-50/60 p-4 text-sm">
            <p className="font-semibold text-violet-900">{selectedEmailTemplate.subject}</p>
            <p className="mt-1 text-xs text-violet-600">Contenu couplé au modèle « {selectedEmailTemplate.name} » — modifiable depuis <Link href="/admin/email-templates" className="underline">/admin/email-templates</Link>.</p>
          </div>
        ) : (
          <>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Sujet — variables : {{first_name}} {{last_name}} {{company_name}}" className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />
            <textarea value={bodyHtml} onChange={(e) => setBodyHtml(e.target.value)} rows={12} placeholder="Contenu HTML" className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 font-mono text-xs" />
          </>
        )}
        <button onClick={() => previewMutation.mutate()} disabled={(!selectedEmailTemplate && !bodyHtml.trim()) || previewMutation.isPending} className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"><Eye size={13} />Prévisualiser</button>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Page d&apos;atterrissage</h3>
        <p className="text-xs text-slate-400 dark:text-slate-500">La page affichée à l&apos;employé s&apos;il clique sur le lien — optionnelle, mais recommandée pour un scénario réaliste.</p>
        <select value={landingPageTemplateId} onChange={(e) => setLandingPageTemplateId(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm">
          <option value="">— Aucune —</option>
          {pageTemplates.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.category})</option>)}
        </select>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Points d&apos;attention pédagogiques</h3>
        <p className="text-xs text-slate-400 dark:text-slate-500">Un indice par ligne — affichés à l&apos;employé après un clic, pour expliquer ce qu&apos;il aurait dû remarquer.</p>
        <textarea value={redFlagsInput} onChange={(e) => setRedFlagsInput(e.target.value)} rows={4} placeholder={'Adresse d’expéditeur suspecte\nUrgence artificielle'} className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />
        <p className="mt-1 text-[11px] leading-4 text-slate-400 dark:text-slate-500">Laissés vides, les indices montrés après un clic sont détectés automatiquement dans le message : ils peuvent manquer le vrai piège.</p>
      </section>

      <button onClick={() => createMutation.mutate()} disabled={!canSubmit || createMutation.isPending} className="w-full rounded-xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40">
        {createMutation.isPending ? 'Création…' : 'Créer le brouillon'}
      </button>

      <Modal open={showPreview} onClose={() => setShowPreview(false)} title="Aperçu" description="Données fictives de démonstration — jamais un employé réel." width="lg">
        {preview && <TemplatePreview html={preview.html} subject={preview.subject} />}
      </Modal>
    </div>
  );
}
