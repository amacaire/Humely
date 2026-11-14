"use client";

import { ArrowLeft, Clock, Loader2, Target } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../../lib/api';
import { ACTIVITY_KIND_LABEL, formProblems, initialValues, kindsOf, type ActivityTemplate } from '../../lib/activity-library';
import type { CourseItem } from '../../lib/course-content';
import { DIFFICULTY_LABEL, formatDuration } from '../../lib/training';
import { ChipGroup, type ChipOption } from '../training/ChipGroup';
import { Modal } from '../ui/Modal';
import { CourseItemView } from './CourseItemView';
import { fieldClass, hintClass, labelClass } from './field-styles';

const ALL = 'all';
const primaryClass = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white shadow-sm shadow-violet-600/20 outline-none hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50';
const secondaryClass = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 outline-none hover:border-violet-200 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50';

type Step = { name: 'list' } | { name: 'preview'; template: ActivityTemplate } | { name: 'customize'; template: ActivityTemplate };

function ActivityCard({ template, onPreview, onAdd }: { template: ActivityTemplate; onPreview: () => void; onAdd: () => void }) {
  const meta = [formatDuration(template.durationMinutes), template.difficulty ? DIFFICULTY_LABEL[template.difficulty] : null].filter(Boolean).join(' · ');
  return (
    <article className="flex flex-col rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
      <span className="text-[10.5px] font-bold uppercase tracking-wide text-violet-600 dark:text-violet-400">{ACTIVITY_KIND_LABEL[template.kind] ?? template.kind}</span>
      <h3 className="mt-1 text-[15px] font-bold leading-snug text-slate-950 dark:text-slate-100">{template.title}</h3>
      <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{template.description}</p>
      <p className="mt-2 flex items-start gap-1.5 text-xs leading-5 text-slate-600 dark:text-slate-400"><Target size={12} className="mt-1 shrink-0 text-violet-500" aria-hidden /><span><span className="font-semibold">Objectif :</span> {template.objective}</span></p>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
        {meta && <span className="inline-flex items-center gap-1.5"><Clock size={12} aria-hidden />{meta}</span>}
        <span>{template.parameters.length > 0 ? `À personnaliser : ${template.parameters.map((p) => p.label.toLowerCase()).join(', ')}` : 'Prête à l’emploi'}</span>
      </p>
      <div className="mt-auto flex items-center gap-2 pt-4">
        <button type="button" onClick={onPreview} className={`${secondaryClass} min-h-9 px-3 text-xs`}>Aperçu</button>
        <button type="button" onClick={onAdd} className={`${primaryClass} min-h-9 flex-1 px-3 text-xs`}>Ajouter à ma formation</button>
      </div>
    </article>
  );
}

/**
 * "Activité interactive": the library of activities Humely designed. An author never builds one — they pick it, see what the learner will live (the preview), personalise
 * its few values (pre-filled, three to five at most) and add it: the course gets an independent copy. What can be customised, and nothing else, is what is asked here.
 */
export function ActivityGallery({ open, onClose, trainingId, onAdd }: { open: boolean; onClose: () => void; trainingId: string; onAdd: (item: CourseItem) => void }) {
  const [step, setStep] = useState<Step>({ name: 'list' });
  const [kind, setKind] = useState(ALL);
  const [values, setValues] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState(false);
  const query = useQuery({ queryKey: ['trainings', 'activity-templates'], queryFn: () => apiFetch<ActivityTemplate[]>('/trainings/activity-templates'), enabled: open });

  const add = useMutation({
    mutationFn: ({ template, typed }: { template: ActivityTemplate; typed: Record<string, string> }) => apiFetch<{ item: CourseItem }>(`/trainings/${trainingId}/activities`, { method: 'POST', body: JSON.stringify({ templateId: template.id, values: typed }) }),
    onSuccess: ({ item }) => { onAdd(item); close(); },
  });

  const close = () => { onClose(); setStep({ name: 'list' }); setKind(ALL); setTouched(false); add.reset(); };
  const choose = (template: ActivityTemplate) => {
    add.reset();
    if (template.parameters.length === 0) { add.mutate({ template, typed: {} }); return; }
    setValues(initialValues(template.parameters));
    setTouched(false);
    setStep({ name: 'customize', template });
  };

  const templates = query.data ?? [];
  const kinds = kindsOf(templates);
  const kindOptions: ChipOption<string>[] = [{ value: ALL, label: 'Toutes' }, ...kinds.map((k) => ({ value: k, label: ACTIVITY_KIND_LABEL[k] ?? k }))];
  const shown = kind === ALL ? templates : templates.filter((t) => t.kind === kind);
  const error = add.error ? (add.error instanceof HttpError ? add.error.message : 'L’activité n’a pas pu être ajoutée. Réessayez.') : null;
  const problems = step.name === 'customize' ? formProblems(step.template.parameters, values) : {};

  const title = step.name === 'list' ? 'Ajouter une activité interactive' : step.template.title;
  return (
    <Modal
      open={open}
      onClose={close}
      title={title}
      description={step.name === 'list' ? 'Des expériences préparées par Humely : vous choisissez, vous adaptez quelques détails, l’activité est ajoutée à votre formation.' : undefined}
      width="xl"
      footer={step.name === 'preview' ? (
        <>
          <button type="button" onClick={() => setStep({ name: 'list' })} className={secondaryClass}><ArrowLeft size={14} aria-hidden />Retour</button>
          <button type="button" onClick={() => choose(step.template)} disabled={add.isPending} className={primaryClass}>{add.isPending ? <Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden /> : null}Ajouter à ma formation</button>
        </>
      ) : step.name === 'customize' ? (
        <>
          <button type="button" onClick={() => setStep({ name: 'list' })} disabled={add.isPending} className={secondaryClass}><ArrowLeft size={14} aria-hidden />Retour</button>
          <button type="button" onClick={() => { setTouched(true); if (Object.keys(problems).length === 0) add.mutate({ template: step.template, typed: values }); }} disabled={add.isPending} className={primaryClass}>{add.isPending ? <><Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden />Ajout…</> : 'Ajouter à ma formation'}</button>
        </>
      ) : undefined}
    >
      {step.name === 'list' && (
        <div className="space-y-4">
          {error && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 dark:bg-rose-500/15 dark:text-rose-300">{error}</p>}
          {query.isLoading && <div role="status" aria-label="Chargement des activités" className="grid gap-3 sm:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-44 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />)}</div>}
          {query.isError && (
            <div role="alert" className="rounded-2xl border border-slate-200 dark:border-slate-800 p-6 text-center">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">La bibliothèque n’a pas pu être chargée.</p>
              <button type="button" onClick={() => void query.refetch()} className={`${secondaryClass} mt-3`}>Réessayer</button>
            </div>
          )}
          {query.isSuccess && templates.length === 0 && <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">Aucune activité n’est disponible pour le moment.</p>}
          {query.isSuccess && templates.length > 0 && (
            <>
              {kinds.length > 1 && <ChipGroup label="Type d’activité" options={kindOptions} value={kind} onChange={setKind} />}
              <ul className="grid gap-3 sm:grid-cols-2">
                {shown.map((template) => <li key={template.id} className="flex"><div className="flex w-full"><ActivityCard template={template} onPreview={() => setStep({ name: 'preview', template })} onAdd={() => choose(template)} /></div></li>)}
              </ul>
              {add.isPending && <p role="status" className="flex items-center gap-2 text-xs text-slate-500"><Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden />Ajout en cours…</p>}
            </>
          )}
        </div>
      )}

      {step.name === 'preview' && (
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400"><span className="font-semibold">Ce que vivra l’apprenant.</span> {step.template.parameters.length > 0 ? 'Les valeurs affichées sont des exemples : vous les remplacerez par les vôtres à l’étape suivante.' : 'Cette activité est prête à l’emploi.'}</p>
          {error && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 dark:bg-rose-500/15 dark:text-rose-300">{error}</p>}
          <div className="max-h-[60vh] overflow-y-auto rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4">
            {step.template.preview ? <CourseItemView item={step.template.preview} /> : <p className="text-sm text-slate-500">Aperçu indisponible.</p>}
          </div>
        </div>
      )}

      {step.name === 'customize' && (
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); setTouched(true); if (Object.keys(problems).length === 0) add.mutate({ template: step.template, typed: values }); }} noValidate>
          <p className="text-sm text-slate-600 dark:text-slate-400">Adaptez l’activité à votre entreprise. Les valeurs proposées conviennent si vous ne souhaitez rien changer.</p>
          {step.template.parameters.map((parameter, index) => {
            const problem = touched ? problems[parameter.key] : undefined;
            return (
              <div key={parameter.key}>
                <label htmlFor={`activity-${parameter.key}`} className={labelClass}>{parameter.label}</label>
                <input id={`activity-${parameter.key}`} value={values[parameter.key] ?? ''} onChange={(e) => setValues({ ...values, [parameter.key]: e.target.value })} maxLength={parameter.maxLength + 20} aria-invalid={Boolean(problem)} aria-describedby={problem ? `activity-${parameter.key}-err` : undefined} data-autofocus={index === 0 ? true : undefined} className={`mt-1.5 ${fieldClass} ${problem ? 'border-rose-400' : ''}`} />
                {problem ? <p id={`activity-${parameter.key}-err`} className="mt-1 text-xs text-rose-600 dark:text-rose-400">{problem}</p> : parameter.hint ? <p className={hintClass}>{parameter.hint}</p> : null}
              </div>
            );
          })}
          {error && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 dark:bg-rose-500/15 dark:text-rose-300">{error}</p>}
          <button type="button" onClick={() => setStep({ name: 'preview', template: step.template })} className="text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">Voir l’aperçu de l’activité</button>
        </form>
      )}
    </Modal>
  );
}
