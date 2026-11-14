"use client";

import Link from 'next/link';
import { ArrowLeft, Archive, Eye, Loader2, Pencil, Rocket, Trash2, Zap } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import { ACTIVITY_KIND_LABEL, TEMPLATE_STATUS_LABEL, type AdminActivityTemplate } from '../../../../lib/activity-library';
import { bodyFromDraft, draftFromTemplate, draftProblems, type TemplateDraft } from '../../../../lib/activity-template-form';
import { DIFFICULTY_LABEL, formatDuration, friendlyError } from '../../../../lib/training';
import { ActivityTemplateForm } from '../../../../components/course-studio/ActivityTemplateForm';
import { CourseItemView } from '../../../../components/course-studio/CourseItemView';
import { Modal } from '../../../../components/ui/Modal';

const STATUS_STYLE = {
  DRAFT: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
  PUBLISHED: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
  RETIRED: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700',
} as const;
const buttonClass = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50';

/**
 * Humely staff's library of interactive activities. An activity is designed in the platform studio (any content of a platform course → "Enregistrer comme modèle d'activité") and
 * managed here: previewed, published to every organisation, retired (courses already using it are not affected: each holds an independent copy) or deleted while still a draft.
 */
export default function AdminActivitiesPage() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [previewing, setPreviewing] = useState<AdminActivityTemplate | null>(null);
  const [editing, setEditing] = useState<AdminActivityTemplate | null>(null);
  const [draft, setDraft] = useState<TemplateDraft | null>(null);
  const [touched, setTouched] = useState(false);

  const list = useQuery({ queryKey: ['admin-activity-templates'], queryFn: () => apiFetch<AdminActivityTemplate[]>('/admin/activity-templates'), enabled: Boolean(user?.isPlatformAdmin) });
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'publish' | 'retire' | 'delete' }) => (action === 'delete' ? apiFetch(`/admin/activity-templates/${id}`, { method: 'DELETE' }) : apiFetch(`/admin/activity-templates/${id}/${action}`, { method: 'POST' })),
    onSuccess: (_r, { action }) => { void queryClient.invalidateQueries({ queryKey: ['admin-activity-templates'] }); toast.success(action === 'publish' ? 'Modèle publié : tous les clients le voient dans la bibliothèque.' : action === 'retire' ? 'Modèle retiré : les formations qui l’utilisent ne changent pas.' : 'Brouillon supprimé.'); },
    onError: (cause) => toast.error(cause instanceof HttpError ? cause.message : friendlyError(cause, 'update')),
  });
  const saveInfo = useMutation({
    mutationFn: (variables: { id: string; draft: TemplateDraft }) => apiFetch(`/admin/activity-templates/${variables.id}`, { method: 'PATCH', body: JSON.stringify(bodyFromDraft(variables.draft)) }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['admin-activity-templates'] }); toast.success('Modèle enregistré.'); setEditing(null); },
  });

  if (!user?.isPlatformAdmin) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;
  const templates = list.data ?? [];
  const openEdit = (template: AdminActivityTemplate) => { setEditing(template); setDraft(draftFromTemplate(template)); setTouched(false); saveInfo.reset(); };

  return (
    <div className="space-y-6">
      <Link href="/admin" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} aria-hidden />Administration</Link>
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-semibold text-slate-900 dark:text-slate-100"><Zap size={22} className="text-amber-600" aria-hidden />Activités interactives</h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-500 dark:text-slate-400">La bibliothèque que les clients parcourent depuis « Activité interactive » dans leur studio : ils ajoutent une activité et personnalisent quelques valeurs, sans pouvoir la modifier. Pour créer un modèle, concevez l’activité dans une formation Humely, puis « Enregistrer comme modèle d’activité » depuis le menu ⋯ du contenu.</p>
      </div>

      {list.isLoading && <div role="status" aria-label="Chargement" className="h-40 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />}
      {list.isError && <div role="alert" className="rounded-2xl border border-slate-200 dark:border-slate-800 p-6 text-center text-sm">Les modèles n’ont pas pu être chargés. <button type="button" onClick={() => void list.refetch()} className="font-semibold text-violet-700 underline">Réessayer</button></div>}
      {list.isSuccess && templates.length === 0 && <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">Aucun modèle pour le moment.</p>}

      {templates.length > 0 && (
        <ul className="space-y-3">
          {templates.map((template) => (
            <li key={template.id} className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10.5px] font-bold uppercase tracking-wide text-violet-600 dark:text-violet-400">{ACTIVITY_KIND_LABEL[template.kind] ?? template.kind}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${STATUS_STYLE[template.status]}`}>{TEMPLATE_STATUS_LABEL[template.status]}</span>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">version {template.version} · utilisé {template.uses} fois</span>
                  </div>
                  <h3 className="mt-1 text-[15px] font-bold text-slate-950 dark:text-slate-100">{template.title}</h3>
                  <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-400">{template.description || <span className="italic">Pas de description.</span>}</p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{[template.category, template.difficulty ? DIFFICULTY_LABEL[template.difficulty] : null, formatDuration(template.durationMinutes), template.parameters.length > 0 ? `${template.parameters.length} paramètre${template.parameters.length > 1 ? 's' : ''}` : 'sans paramètre'].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => setPreviewing(template)} className={buttonClass}><Eye size={13} aria-hidden />Aperçu</button>
                  <button type="button" onClick={() => openEdit(template)} className={buttonClass}><Pencil size={13} aria-hidden />Modifier</button>
                  {template.status !== 'PUBLISHED' && <button type="button" onClick={() => act.mutate({ id: template.id, action: 'publish' })} disabled={act.isPending} className={`${buttonClass} !border-emerald-200 !text-emerald-700 dark:!border-emerald-500/40 dark:!text-emerald-300`}><Rocket size={13} aria-hidden />Publier</button>}
                  {template.status === 'PUBLISHED' && <button type="button" onClick={() => act.mutate({ id: template.id, action: 'retire' })} disabled={act.isPending} className={buttonClass}><Archive size={13} aria-hidden />Retirer</button>}
                  {template.status === 'DRAFT' && <button type="button" onClick={() => { if (confirm('Supprimer ce brouillon ?')) act.mutate({ id: template.id, action: 'delete' }); }} disabled={act.isPending} className={`${buttonClass} !text-rose-600`}><Trash2 size={13} aria-hidden />Supprimer</button>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={Boolean(previewing)} onClose={() => setPreviewing(null)} title={previewing?.title ?? ''} description="Ce que vivra l’apprenant, avec les valeurs par défaut." width="xl">
        {previewing && <div className="max-h-[65vh] overflow-y-auto rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4">{previewing.preview ? <CourseItemView item={previewing.preview} /> : <CourseItemView item={previewing.content} />}</div>}
      </Modal>

      <Modal
        open={Boolean(editing && draft)}
        onClose={() => setEditing(null)}
        title="Modifier le modèle"
        description="Présentation et paramètres. Pour changer le contenu de l’activité, modifiez-la dans une formation Humely puis enregistrez-la comme nouvelle version."
        width="xl"
        footer={<>
          <button type="button" onClick={() => setEditing(null)} disabled={saveInfo.isPending} className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">Annuler</button>
          <button type="button" onClick={() => { setTouched(true); if (editing && draft && draftProblems(draft).length === 0) saveInfo.mutate({ id: editing.id, draft }); }} disabled={saveInfo.isPending} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-950 dark:bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-slate-800 dark:hover:bg-violet-500 disabled:opacity-50">{saveInfo.isPending && <Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden />}Enregistrer</button>
        </>}
      >
        {draft && (
          <div className="space-y-4">
            <ActivityTemplateForm draft={draft} onChange={setDraft} showProblems={touched} />
            {saveInfo.error && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 dark:bg-rose-500/15 dark:text-rose-300">{saveInfo.error instanceof HttpError ? saveInfo.error.message : 'Le modèle n’a pas pu être enregistré.'}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
