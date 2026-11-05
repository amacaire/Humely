"use client";

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle, ArrowLeft, Eye, FilePlus2, Pencil, Send, ShieldOff, Sparkles, Trash2,
} from 'lucide-react';
import { apiFetch } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { useToast } from '../../../../../lib/toast-context';
import { Modal } from '../../../../../components/ui/Modal';
import { TemplatePreview } from '../../../../../components/TemplatePreview';

type EmailTemplateOption = { id: string; name: string; subject: string; body: string };
type PageTemplateOption = { id: string; name: string; category: string };

type ScenarioVersion = {
  id: string;
  versionNumber: number;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  subject: string;
  senderName: string;
  senderEmail: string;
  bodyHtml: string;
  redFlags: string[];
  emailTemplateId: string | null;
  landingPageTemplateId: string | null;
  publishedAt: string | null;
  createdAt: string;
};

type Scenario = {
  id: string;
  name: string;
  category: string;
  difficulty: string;
  objective: string | null;
  status: 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | 'ARCHIVED';
  isRecommended: boolean;
  trainingId: string | null;
  publishedVersionId: string | null;
  draftVersionId: string | null;
  tags: string[];
  usage: number;
  versions: ScenarioVersion[];
};

type Training = { id: string; title: string };

const STATUS_LABELS: Record<string, string> = { DRAFT: 'Brouillon', PUBLISHED: 'Publié', UNPUBLISHED: 'Dépublié', ARCHIVED: 'Archivé' };
const VERSION_STATUS_LABELS: Record<string, string> = { DRAFT: 'Brouillon', PUBLISHED: 'Publiée', ARCHIVED: 'Archivée' };
const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'];

function formatDate(value: string | null) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function AdminScenarioDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [showMetadataEdit, setShowMetadataEdit] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [previewContent, setPreviewContent] = useState<{ html: string; subject?: string } | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const { data: scenario, isLoading } = useQuery<Scenario>({
    queryKey: ['admin-scenario', params.id],
    queryFn: () => apiFetch(`/admin/scenarios/${params.id}`),
    enabled: Boolean(user?.isPlatformAdmin),
  });
  const { data: trainings = [] } = useQuery<Training[]>({ queryKey: ['training'], queryFn: () => apiFetch('/training'), enabled: Boolean(user?.isPlatformAdmin) });
  const { data: emailTemplates = [] } = useQuery<EmailTemplateOption[]>({ queryKey: ['admin-email-templates'], queryFn: () => apiFetch('/admin/email-templates'), enabled: Boolean(user?.isPlatformAdmin) });
  const { data: pageTemplates = [] } = useQuery<PageTemplateOption[]>({ queryKey: ['admin-page-templates'], queryFn: () => apiFetch('/admin/page-templates'), enabled: Boolean(user?.isPlatformAdmin) });

  const draftVersion = scenario?.versions.find((v) => v.id === scenario.draftVersionId);
  const publishedVersion = scenario?.versions.find((v) => v.id === scenario.publishedVersionId);
  const editableVersion = draftVersion ?? null;

  const [subject, setSubject] = useState('');
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [bodyHtml, setBodyHtml] = useState('');
  const [redFlagsInput, setRedFlagsInput] = useState('');
  const [emailTemplateId, setEmailTemplateId] = useState('');
  const [landingPageTemplateId, setLandingPageTemplateId] = useState('');
  const [contentLoaded, setContentLoaded] = useState<string | null>(null);
  const selectedEmailTemplate = emailTemplates.find((t) => t.id === emailTemplateId) ?? null;

  if (editableVersion && contentLoaded !== editableVersion.id) {
    setSubject(editableVersion.subject);
    setSenderName(editableVersion.senderName);
    setSenderEmail(editableVersion.senderEmail);
    setBodyHtml(editableVersion.bodyHtml);
    setRedFlagsInput(editableVersion.redFlags.join('\n'));
    setEmailTemplateId(editableVersion.emailTemplateId ?? '');
    setLandingPageTemplateId(editableVersion.landingPageTemplateId ?? '');
    setContentLoaded(editableVersion.id);
  }

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-scenario', params.id] });
    queryClient.invalidateQueries({ queryKey: ['admin-scenarios'] });
  };

  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [objective, setObjective] = useState('');
  const [trainingId, setTrainingId] = useState('');
  const [isRecommended, setIsRecommended] = useState(false);
  const [tagsInput, setTagsInput] = useState('');

  function openMetadataEdit() {
    if (!scenario) return;
    setName(scenario.name);
    setCategory(scenario.category);
    setDifficulty(scenario.difficulty);
    setObjective(scenario.objective ?? '');
    setTrainingId(scenario.trainingId ?? '');
    setIsRecommended(scenario.isRecommended);
    setTagsInput(scenario.tags.join(', '));
    setShowMetadataEdit(true);
  }

  const saveMetadataMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/admin/scenarios/${params.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name, category, difficulty, objective: objective || undefined, trainingId: trainingId || undefined, isRecommended, tags: tagsInput.split(',').map((t) => t.trim()).filter(Boolean) }),
      }),
    onSuccess: () => { invalidate(); toast.success('Métadonnées mises à jour.'); setShowMetadataEdit(false); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Mise à jour impossible'),
  });

  // Shared by "Enregistrer le brouillon" and "Publier": the draft row in the database only ever reflects
  // the last explicit save, so publishing must write these fields first — otherwise clicking Publier right
  // after editing a field (without an intervening "Enregistrer le brouillon") validates and ships whatever
  // was saved last, not what's currently on screen, which is confusing ("adresse d'expéditeur invalide" for
  // a field that visibly has a valid value typed into it).
  const draftPayload = () => ({
    senderName, senderEmail,
    ...(emailTemplateId ? { emailTemplateId } : { subject, bodyHtml, emailTemplateId: null }),
    redFlags: redFlagsInput.split('\n').map((t) => t.trim()).filter(Boolean),
    landingPageTemplateId: landingPageTemplateId || null,
  });

  const saveDraftMutation = useMutation({
    mutationFn: () => apiFetch(`/admin/scenarios/${params.id}/versions/${editableVersion!.id}`, { method: 'PATCH', body: JSON.stringify(draftPayload()) }),
    onSuccess: () => { invalidate(); toast.success('Brouillon enregistré.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Enregistrement impossible'),
  });

  const createVersionMutation = useMutation({
    mutationFn: () => apiFetch(`/admin/scenarios/${params.id}/versions`, { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success('Nouvelle version créée à partir de la version publiée.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Création impossible'),
  });

  const publishMutation = useMutation({
    mutationFn: async () => {
      if (editableVersion) await apiFetch(`/admin/scenarios/${params.id}/versions/${editableVersion.id}`, { method: 'PATCH', body: JSON.stringify(draftPayload()) });
      return apiFetch(`/admin/scenarios/${params.id}/publish`, { method: 'POST' });
    },
    onSuccess: () => { invalidate(); toast.success('Version publiée — visible par tous les clients.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Publication impossible'),
  });

  const unpublishMutation = useMutation({
    mutationFn: () => apiFetch(`/admin/scenarios/${params.id}/unpublish`, { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success('Template dépublié — plus proposé aux clients, campagnes existantes inchangées.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });

  const archiveMutation = useMutation({
    mutationFn: () => apiFetch(`/admin/scenarios/${params.id}/archive`, { method: 'POST' }),
    onSuccess: () => { invalidate(); toast.success('Template archivé.'); setConfirmArchive(false); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });

  const deleteMutation = useMutation({
    mutationFn: () => apiFetch(`/admin/scenarios/${params.id}`, { method: 'DELETE' }),
    onSuccess: () => { toast.success('Template supprimé.'); router.push('/admin/scenarios'); },
    onError: (cause) => { toast.error(cause instanceof Error ? cause.message : 'Suppression impossible'); setConfirmDelete(false); },
  });

  const previewMutation = useMutation({
    mutationFn: (content: { subject: string; bodyHtml: string }) => apiFetch<{ html: string; subject?: string }>('/templates/preview', { method: 'POST', body: JSON.stringify({ contentType: 'HTML', body: content.bodyHtml, subject: content.subject, templateKind: 'EMAIL' }) }),
    onSuccess: (result) => { setPreviewContent(result); setShowPreview(true); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Aperçu impossible'),
  });

  if (!user?.isPlatformAdmin) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;
  }
  if (isLoading || !scenario) {
    return <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-sm text-slate-500 dark:text-slate-400">Chargement…</div>;
  }

  return (
    <div className="space-y-6">
      <Link href="/admin/scenarios" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Retour aux scénarios</Link>

      <header className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 lg:flex-row lg:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            {scenario.isRecommended && <Sparkles size={16} className="text-amber-500" />}
            <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{scenario.name}</h2>
            <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${scenario.status === 'PUBLISHED' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : scenario.status === 'ARCHIVED' ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-400 dark:text-slate-500' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>{STATUS_LABELS[scenario.status]}</span>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{scenario.category} · {scenario.difficulty} · {scenario.usage} campagne{scenario.usage > 1 ? 's' : ''} · {scenario.tags.map((t) => `#${t}`).join(' ')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={openMetadataEdit} className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"><Pencil size={13} />Métadonnées</button>
          {scenario.status === 'PUBLISHED' && (
            <button onClick={() => unpublishMutation.mutate()} disabled={unpublishMutation.isPending} className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-100"><ShieldOff size={13} />Dépublier</button>
          )}
          {scenario.status !== 'ARCHIVED' && (
            <button onClick={() => setConfirmArchive(true)} className="flex items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"><Trash2 size={13} />Archiver</button>
          )}
        </div>
      </header>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Contenu de l&apos;e-mail</h3>
          {editableVersion ? (
            <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700">Version {editableVersion.versionNumber} — brouillon en cours</span>
          ) : (
            publishedVersion && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">Version {publishedVersion.versionNumber} — publiée, immuable</span>
          )}
        </div>

        {editableVersion ? (
          <div className="mt-4 space-y-3">
            <select value={emailTemplateId} onChange={(e) => setEmailTemplateId(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm">
              <option value="">— Contenu personnalisé —</option>
              {emailTemplates.map((t) => <option key={t.id} value={t.id}>{t.name} — {t.subject}</option>)}
            </select>
            <div className="grid gap-3 sm:grid-cols-2">
              <input value={senderName} onChange={(e) => setSenderName(e.target.value)} placeholder="Nom de l'expéditeur" className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />
              <input value={senderEmail} onChange={(e) => setSenderEmail(e.target.value)} placeholder="Adresse d'expéditeur" className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />
            </div>
            {selectedEmailTemplate ? (
              <div className="rounded-xl border border-violet-100 bg-violet-50/60 dark:border-violet-900/40 dark:bg-violet-500/10 p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-violet-900 dark:text-violet-200">{selectedEmailTemplate.subject}</p>
                  <Link href={`/admin/email-templates?edit=${selectedEmailTemplate.id}`} target="_blank" className="flex shrink-0 items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:underline"><Pencil size={12} />Modifier le code HTML</Link>
                </div>
                <p className="mt-1 text-xs text-violet-600 dark:text-violet-400">Contenu couplé au modèle « {selectedEmailTemplate.name} » — partagé avec les autres scénarios qui l&apos;utilisent.</p>
              </div>
            ) : (
              <>
                <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Sujet" className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />
                <textarea value={bodyHtml} onChange={(e) => setBodyHtml(e.target.value)} rows={12} className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 font-mono text-xs" />
              </>
            )}
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Page d&apos;atterrissage</p>
                {landingPageTemplateId && <Link href={`/admin/page-templates?edit=${landingPageTemplateId}`} target="_blank" className="flex items-center gap-1 text-[11px] font-semibold text-violet-600 dark:text-violet-300 hover:underline"><Pencil size={11} />Modifier le code HTML</Link>}
              </div>
              <select value={landingPageTemplateId} onChange={(e) => setLandingPageTemplateId(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm">
                <option value="">— Aucune —</option>
                {pageTemplates.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.category})</option>)}
              </select>
            </div>
            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">Points d&apos;attention pédagogiques (un par ligne)</p>
              <textarea value={redFlagsInput} onChange={(e) => setRedFlagsInput(e.target.value)} rows={3} className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />
              <p className="mt-1 text-[11px] leading-4 text-slate-400 dark:text-slate-500">Laissés vides, les indices montrés après un clic sont détectés automatiquement dans le message : ils peuvent manquer le vrai piège.</p>
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <button onClick={() => previewMutation.mutate(selectedEmailTemplate ? { subject: selectedEmailTemplate.subject, bodyHtml: selectedEmailTemplate.body } : { subject, bodyHtml })} disabled={(!selectedEmailTemplate && !bodyHtml.trim()) || previewMutation.isPending} className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"><Eye size={13} />Prévisualiser</button>
              <button onClick={() => saveDraftMutation.mutate()} disabled={saveDraftMutation.isPending} className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40">{saveDraftMutation.isPending ? 'Enregistrement…' : 'Enregistrer le brouillon'}</button>
              <button onClick={() => publishMutation.mutate()} disabled={publishMutation.isPending} className="ml-auto flex items-center gap-1.5 rounded-lg bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"><Send size={13} />{publishMutation.isPending ? 'Publication…' : 'Publier'}</button>
            </div>
          </div>
        ) : publishedVersion ? (
          <div className="mt-4 space-y-3">
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 p-4 text-sm">
              <p className="font-semibold text-slate-800 dark:text-slate-200">{publishedVersion.subject}</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{publishedVersion.senderName} &lt;{publishedVersion.senderEmail}&gt;</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => previewMutation.mutate({ subject: publishedVersion.subject, bodyHtml: publishedVersion.bodyHtml })} disabled={previewMutation.isPending} className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"><Eye size={13} />Prévisualiser</button>
              <button onClick={() => createVersionMutation.mutate()} disabled={createVersionMutation.isPending} className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"><FilePlus2 size={13} />{createVersionMutation.isPending ? 'Création…' : 'Créer une nouvelle version pour modifier'}</button>
            </div>
            <p className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500"><AlertTriangle size={12} />Cette version est publiée et immuable — les campagnes qui l&apos;utilisent continueront de l&apos;afficher telle quelle.</p>
          </div>
        ) : (
          <p className="mt-4 text-sm text-slate-400 dark:text-slate-500">Aucun contenu.</p>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Historique des versions</h3>
        <div className="mt-4 space-y-2">
          {[...scenario.versions].sort((a, b) => b.versionNumber - a.versionNumber).map((version) => (
            <div key={version.id} className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 px-4 py-3 text-sm">
              <div>
                <span className="font-semibold text-slate-800 dark:text-slate-200">Version {version.versionNumber}</span>
                <span className="ml-2 text-xs text-slate-400 dark:text-slate-500">{version.publishedAt ? `publiée le ${formatDate(version.publishedAt)}` : `créée le ${formatDate(version.createdAt)}`}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${version.status === 'PUBLISHED' ? 'bg-emerald-50 text-emerald-700' : version.status === 'DRAFT' ? 'bg-violet-50 text-violet-700' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>{VERSION_STATUS_LABELS[version.status]}</span>
                <button onClick={() => previewMutation.mutate({ subject: version.subject, bodyHtml: version.bodyHtml })} className="text-[11px] font-semibold text-violet-600 hover:text-violet-700">Aperçu</button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-rose-100 bg-rose-50/30 p-6">
        <h3 className="text-sm font-bold text-rose-900">Zone de suppression</h3>
        <p className="mt-1 text-xs text-rose-700">Un template utilisé par au moins une campagne ne peut pas être supprimé — archivez-le pour préserver l&apos;historique.</p>
        <button
          onClick={() => setConfirmDelete(true)}
          disabled={scenario.usage > 0}
          title={scenario.usage > 0 ? 'Utilisé par des campagnes — archivez-le à la place' : undefined}
          className="mt-3 flex items-center gap-1.5 rounded-xl border border-rose-300 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 size={13} />Supprimer définitivement
        </button>
      </section>

      <Modal
        open={showMetadataEdit}
        onClose={() => setShowMetadataEdit(false)}
        title="Métadonnées du template"
        description="Ces champs n'affectent pas ce qui a déjà été envoyé — modifiables à tout moment."
        footer={
          <>
            <button onClick={() => setShowMetadataEdit(false)} className="rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">Annuler</button>
            <button onClick={() => saveMetadataMutation.mutate()} disabled={saveMetadataMutation.isPending || !name.trim()} className="rounded-lg bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-40">{saveMetadataMutation.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
          </>
        }
      >
        <div className="space-y-3">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom" className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Catégorie" className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />
            <div className="flex gap-1.5">
              {DIFFICULTIES.map((d) => (
                <button key={d} onClick={() => setDifficulty(d)} className={`flex-1 rounded-lg border px-2 py-2 text-[11px] font-semibold ${difficulty === d ? 'border-violet-300 bg-violet-50 text-violet-700' : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'}`}>{d}</button>
              ))}
            </div>
          </div>
          <select value={trainingId} onChange={(e) => setTrainingId(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm">
            <option value="">Aucune formation associée</option>
            {trainings.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
          <input value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} placeholder="Tags séparés par des virgules" className="w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />
          <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
            <input type="checkbox" checked={isRecommended} onChange={(e) => setIsRecommended(e.target.checked)} />
            Marquer comme recommandé
          </label>
        </div>
      </Modal>

      <Modal open={showPreview} onClose={() => setShowPreview(false)} title="Aperçu" description="Données fictives de démonstration." width="lg">
        {previewContent && <TemplatePreview html={previewContent.html} subject={previewContent.subject} />}
      </Modal>

      <Modal
        open={confirmArchive}
        onClose={() => setConfirmArchive(false)}
        title="Archiver ce template ?"
        description="Il ne sera plus proposé aux clients ; les campagnes qui l'ont déjà utilisé continuent de fonctionner normalement."
        footer={
          <>
            <button onClick={() => setConfirmArchive(false)} className="rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">Annuler</button>
            <button onClick={() => archiveMutation.mutate()} disabled={archiveMutation.isPending} className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50">{archiveMutation.isPending ? 'Archivage…' : 'Archiver'}</button>
          </>
        }
      >
        <p className="text-xs text-slate-500 dark:text-slate-400">Cette action peut être annulée manuellement en republiant une version plus tard.</p>
      </Modal>

      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Supprimer définitivement ce template ?"
        description="Action irréversible — impossible s'il est utilisé par une campagne."
        footer={
          <>
            <button onClick={() => setConfirmDelete(false)} className="rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">Annuler</button>
            <button onClick={() => deleteMutation.mutate()} disabled={deleteMutation.isPending} className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50">{deleteMutation.isPending ? 'Suppression…' : 'Supprimer'}</button>
          </>
        }
      >
        <p className="text-xs text-slate-500 dark:text-slate-400">Toutes ses versions seront définitivement supprimées.</p>
      </Modal>
    </div>
  );
}
