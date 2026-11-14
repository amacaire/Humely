"use client";

import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../../lib/api';
import { bodyFromDraft, draftFromTemplate, draftProblems, type TemplateDraft } from '../../lib/activity-template-form';
import type { AdminActivityTemplate } from '../../lib/activity-library';
import type { CourseItem } from '../../lib/course-content';
import { useToast } from '../../lib/toast-context';
import { ChipGroup, type ChipOption } from '../training/ChipGroup';
import { Modal } from '../ui/Modal';
import { ActivityTemplateForm } from './ActivityTemplateForm';
import { labelClass } from './field-styles';

const NEW = 'new';
const primaryClass = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-slate-950 dark:bg-violet-600 px-5 text-sm font-semibold text-white outline-none hover:bg-slate-800 dark:hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50';
const secondaryClass = 'inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50';

/**
 * Humely staff only: turns a content of a platform course into a template of the activity library — a new one, or a new version of an existing one of the same kind
 * (its content is replaced, its presentation and parameters kept unless changed). The template starts as a draft: it reaches organisations only when published from the library page.
 */
export function SaveAsTemplateDialog({ open, onClose, item }: { open: boolean; onClose: () => void; item: CourseItem }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [target, setTarget] = useState(NEW);
  const [draft, setDraft] = useState<TemplateDraft>(() => ({ title: 'title' in item ? item.title : '', description: '', objective: '', category: 'Sécurité générale', difficulty: null, durationMinutes: '', parameters: [] }));
  const [touched, setTouched] = useState(false);
  const templates = useQuery({ queryKey: ['admin-activity-templates'], queryFn: () => apiFetch<AdminActivityTemplate[]>('/admin/activity-templates'), enabled: open });
  const sameKind = (templates.data ?? []).filter((t) => t.kind === item.type);

  const save = useMutation({
    mutationFn: () => {
      const body = bodyFromDraft(draft);
      return target === NEW
        ? apiFetch<AdminActivityTemplate>('/admin/activity-templates', { method: 'POST', body: JSON.stringify({ item, ...body, difficulty: body.difficulty ?? undefined, durationMinutes: body.durationMinutes ?? undefined }) })
        : apiFetch<AdminActivityTemplate>(`/admin/activity-templates/${target}`, { method: 'PATCH', body: JSON.stringify({ item, ...body }) });
    },
    onSuccess: (template) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-activity-templates'] });
      toast.success(target === NEW ? 'Modèle créé en brouillon : publiez-le depuis « Activités interactives ».' : `Nouvelle version enregistrée (version ${template.version}).`);
      onClose();
    },
  });
  const error = save.error ? (save.error instanceof HttpError ? save.error.message : 'Le modèle n’a pas pu être enregistré.') : null;

  const chooseTarget = (next: string) => {
    setTarget(next);
    save.reset();
    const existing = sameKind.find((t) => t.id === next);
    if (existing) setDraft(draftFromTemplate(existing));
  };
  const options: ChipOption<string>[] = [{ value: NEW, label: 'Nouveau modèle' }, ...sameKind.map((t) => ({ value: t.id, label: `Nouvelle version de « ${t.title} »` }))];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Enregistrer comme modèle d’activité"
      description="L’activité deviendra un modèle de la bibliothèque : les clients l’ajoutent sans pouvoir la modifier, en personnalisant seulement les paramètres que vous définissez."
      width="xl"
      footer={<>
        <button type="button" onClick={onClose} disabled={save.isPending} className={secondaryClass}>Annuler</button>
        <button type="button" onClick={() => { setTouched(true); if (draftProblems(draft).length === 0) save.mutate(); }} disabled={save.isPending} className={primaryClass}>{save.isPending ? <><Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden />Enregistrement…</> : 'Enregistrer le modèle'}</button>
      </>}
    >
      <div className="space-y-5">
        {sameKind.length > 0 && <div><span className={labelClass}>Enregistrer comme</span><div className="mt-1.5"><ChipGroup label="Enregistrer comme" options={options} value={target} onChange={chooseTarget} /></div></div>}
        <ActivityTemplateForm draft={draft} onChange={setDraft} showProblems={touched} />
        {error && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 dark:bg-rose-500/15 dark:text-rose-300">{error}</p>}
      </div>
    </Modal>
  );
}

