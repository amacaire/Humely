"use client";

import { ArrowLeft, FilePlus2, Library, Loader2, Pencil, Sparkles, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { friendlyError, type TrainingDetail } from '../../lib/training';
import type { TrainingScopeConfig } from '../../lib/training-scope';
import type { TrainingModel } from '../../lib/training-models';
import { AiCourseCreator } from './AiCourseCreator';
import { ModelGallery } from './ModelGallery';

type Step = 'path' | 'models' | 'ai';

const COPY: Record<Step, { title: string; subtitle: string }> = {
  path: { title: 'Comment voulez-vous commencer ?', subtitle: 'Quel que soit votre choix, vous pourrez tout modifier ensuite.' },
  models: { title: 'Choisissez un modèle', subtitle: 'Une formation Humely complète, copiée dans votre espace : vous la personnalisez ensuite, l’original ne change jamais.' },
  ai: { title: 'Créer avec l’IA', subtitle: 'L’IA propose une première version. Vous relisez, vous gardez ce qui convient, vous modifiez.' },
};

function PathCard({ icon: Icon, title, description, onClick, busy, disabled }: { icon: LucideIcon; title: string; description: string; onClick: () => void; busy?: boolean; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="group flex h-full flex-col items-start gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-left shadow-[0_2px_10px_rgba(15,23,42,0.025)] outline-none transition-all hover:border-violet-300 dark:hover:border-violet-700 hover:shadow-md focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:opacity-60 motion-reduce:transition-none">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300">{busy ? <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <Icon size={18} aria-hidden />}</span>
      <span>
        <span className="block text-[15px] font-bold text-slate-950 dark:text-slate-100">{title}</span>
        <span className="mt-1 block text-sm leading-5 text-slate-500 dark:text-slate-400">{description}</span>
      </span>
    </button>
  );
}

/**
 * Second step of creating a formation, once its form is confirmed: a Humely model to personalise, the AI, or a blank page with a first text ready. The formation
 * is created only now, by the path chosen, with what the form held (title, description, cover); the form's own recap says what that is and brings the author back.
 * `afterCreate` finishes what needs the formation to exist (uploading the cover file the author picked).
 */
export function CreatePathStep({ title, description, thumbnailUrl, scope, onBack, afterCreate }: {
  title: string; description: string; thumbnailUrl: string; scope: TrainingScopeConfig; onBack: () => void;
  afterCreate: (trainingId: string) => Promise<void>;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<Step>('path');
  const [error, setError] = useState('');
  const [usingModel, setUsingModel] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef<Step>('path');
  // Each step announces itself: focus follows to its heading, so nobody is left on a control that has just disappeared.
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => { if (shown.current !== step) { shown.current = step; heading.current?.focus(); } }, [step]);

  const finish = async (created: TrainingDetail, query = '') => {
    await afterCreate(created.id);
    void queryClient.invalidateQueries({ queryKey: [scope.queryRoot] });
    router.push(`${scope.editHref(created.id)}${query}`);
  };
  const blank = useMutation({
    mutationFn: () => apiFetch<TrainingDetail>(scope.apiBase, { method: 'POST', body: JSON.stringify({ title, ...(description ? { description } : {}), ...(thumbnailUrl ? { thumbnailUrl } : {}) }) }),
    onSuccess: (created) => finish(created),
    onError: (cause) => setError(friendlyError(cause, 'create')),
  });
  const fromModel = useMutation({
    mutationFn: async (model: TrainingModel) => {
      const created = await apiFetch<TrainingDetail>('/trainings/from-model', { method: 'POST', body: JSON.stringify({ modelId: model.id, title }) });
      // What the author wrote about their own formation replaces what the model says about itself.
      if (description || thumbnailUrl) await apiFetch(`${scope.apiBase}/${created.id}`, { method: 'PATCH', body: JSON.stringify({ ...(description ? { description } : {}), ...(thumbnailUrl ? { thumbnailUrl } : {}) }) });
      return created;
    },
    onMutate: (model) => { setError(''); setUsingModel(model.id); },
    onSuccess: (created) => finish(created),
    onError: (cause) => { setUsingModel(null); setError(friendlyError(cause, 'create')); },
  });

  const copy = COPY[step];
  const alert = error && <p role="alert" className="max-w-2xl rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 dark:bg-rose-500/15 dark:text-rose-300">{error}</p>;
  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <header className="min-w-0">
        <button type="button" onClick={() => { setError(''); if (step === 'path') onBack(); else setStep('path'); }} className="mb-2 inline-flex items-center gap-1.5 rounded-md text-xs font-semibold text-slate-500 outline-none hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400"><ArrowLeft size={13} aria-hidden />{step === 'path' ? 'Modifier les informations' : 'Changer de façon de commencer'}</button>
        <h2 ref={heading} tabIndex={-1} className="text-3xl font-bold tracking-tight text-slate-950 outline-none dark:text-slate-100">{copy.title}</h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">{copy.subtitle}</p>
        <p className="mt-3 inline-flex max-w-full items-center gap-2 rounded-xl bg-slate-100 px-3 py-1.5 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          <span className="shrink-0 text-xs font-semibold text-slate-500 dark:text-slate-400">Formation</span><span className="truncate font-semibold">{title}</span>
          <button type="button" onClick={onBack} aria-label="Modifier les informations de la formation" className="shrink-0 rounded-md p-1 text-slate-400 outline-none hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400"><Pencil size={13} aria-hidden /></button>
        </p>
      </header>

      {step === 'path' && (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <PathCard icon={Library} title="Partir d’un modèle" description="Une formation Humely prête à personnaliser : vous gardez ce qui convient." onClick={() => { setError(''); setStep('models'); }} />
            <PathCard icon={Sparkles} title="Créer avec l’IA" description="Décrivez le sujet et votre public : l’IA propose une première version à relire." onClick={() => { setError(''); setStep('ai'); }} />
            <PathCard icon={FilePlus2} title="Partir de zéro" description="Une page blanche, avec un premier texte déjà prêt à écrire." onClick={() => { setError(''); blank.mutate(); }} busy={blank.isPending} disabled={blank.isPending} />
          </div>
          {alert}
        </>
      )}
      {step === 'models' && (<>{alert}<ModelGallery onUse={(model) => fromModel.mutate(model)} busyId={usingModel} disabled={fromModel.isPending} /></>)}
      {step === 'ai' && <AiCourseCreator title={title} scope={scope} onBack={() => setStep('path')} details={{ description, thumbnailUrl }} afterCreate={afterCreate} />}
    </div>
  );
}
