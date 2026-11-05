"use client";

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';

type Step = { title: string; body: string };
type Question = { question: string; options: string[]; correctIndex: number };

type Training = {
  id: string;
  title: string;
  category: string;
  durationMinutes: number;
  organizationId: string | null;
  content: { steps: Step[] };
  quiz: { questions: Question[] };
};

export default function TrainingDetailPage() {
  const params = useParams<{ trainingId: string }>();

  const { data: training, isLoading } = useQuery<Training>({
    queryKey: ['training-detail', params.trainingId],
    queryFn: () => apiFetch(`/training/${params.trainingId}`),
  });

  if (isLoading) return <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-sm text-slate-500 dark:text-slate-400">Chargement…</div>;
  if (!training) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Formation introuvable.</div>;

  return <TrainingForm key={training.id} trainingId={params.trainingId} training={training} />;
}

function TrainingForm({ trainingId, training }: { trainingId: string; training: Training }) {
  const router = useRouter();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState(training.title);
  const [category, setCategory] = useState(training.category);
  const [durationMinutes, setDurationMinutes] = useState(training.durationMinutes);
  const [steps, setSteps] = useState<Step[]>(training.content?.steps ?? []);
  const [questions, setQuestions] = useState<Question[]>(training.quiz?.questions ?? []);
  const [error, setError] = useState('');

  const isSystem = training.organizationId === null;
  const canEdit = !isSystem && (user?.role === 'OWNER' || user?.role === 'ADMIN');

  const saveMutation = useMutation({
    mutationFn: () => apiFetch(`/training/${trainingId}`, { method: 'PATCH', body: JSON.stringify({ title, category, durationMinutes, steps, questions }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['training-detail', trainingId] }),
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Enregistrement impossible'),
  });

  const deleteMutation = useMutation({
    mutationFn: () => apiFetch(`/training/${trainingId}`, { method: 'DELETE' }),
    onSuccess: () => router.push('/formations'),
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Suppression impossible'),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/formations" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Retour aux formations</Link>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex-1 space-y-3">
            <input value={title} onChange={(e) => setTitle(e.target.value)} disabled={!canEdit} className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-lg font-semibold disabled:border-transparent disabled:bg-transparent disabled:px-0" />
            <div className="flex gap-3">
              <input value={category} onChange={(e) => setCategory(e.target.value)} disabled={!canEdit} placeholder="Catégorie" className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-sm disabled:border-transparent disabled:bg-slate-50 dark:disabled:bg-slate-800" />
              <input type="number" min={1} value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} disabled={!canEdit} className="w-24 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-sm disabled:border-transparent disabled:bg-slate-50 dark:disabled:bg-slate-800" />
            </div>
          </div>
          {isSystem && <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">Formation système</span>}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Étapes pédagogiques</h3>
          {canEdit && <button onClick={() => setSteps([...steps, { title: '', body: '' }])} className="flex items-center gap-1 text-xs font-semibold text-violet-600"><Plus size={14} />Ajouter</button>}
        </div>
        <div className="mt-4 space-y-3">
          {steps.map((step, index) => (
            <div key={index} className="rounded-lg border border-slate-100 dark:border-slate-800 p-3">
              <div className="flex items-center gap-2">
                <input value={step.title} onChange={(e) => setSteps(steps.map((s, i) => (i === index ? { ...s, title: e.target.value } : s)))} disabled={!canEdit} placeholder="Titre de l'étape" className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-sm font-medium disabled:border-transparent disabled:bg-transparent disabled:px-0" />
                {canEdit && <button onClick={() => setSteps(steps.filter((_, i) => i !== index))} className="text-slate-400 dark:text-slate-500 hover:text-rose-600"><Trash2 size={14} /></button>}
              </div>
              <textarea value={step.body} onChange={(e) => setSteps(steps.map((s, i) => (i === index ? { ...s, body: e.target.value } : s)))} disabled={!canEdit} placeholder="Description" rows={2} className="mt-2 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-sm disabled:border-transparent disabled:bg-transparent disabled:px-0" />
            </div>
          ))}
          {steps.length === 0 && <p className="text-sm text-slate-400 dark:text-slate-500">Aucune étape définie.</p>}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Quiz</h3>
          {canEdit && <button onClick={() => setQuestions([...questions, { question: '', options: ['', ''], correctIndex: 0 }])} className="flex items-center gap-1 text-xs font-semibold text-violet-600"><Plus size={14} />Ajouter une question</button>}
        </div>
        <div className="mt-4 space-y-4">
          {questions.map((q, qIndex) => (
            <div key={qIndex} className="rounded-lg border border-slate-100 dark:border-slate-800 p-3">
              <div className="flex items-center gap-2">
                <input value={q.question} onChange={(e) => setQuestions(questions.map((item, i) => (i === qIndex ? { ...item, question: e.target.value } : item)))} disabled={!canEdit} placeholder="Question" className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-sm font-medium disabled:border-transparent disabled:bg-transparent disabled:px-0" />
                {canEdit && <button onClick={() => setQuestions(questions.filter((_, i) => i !== qIndex))} className="text-slate-400 dark:text-slate-500 hover:text-rose-600"><Trash2 size={14} /></button>}
              </div>
              <div className="mt-2 space-y-1.5">
                {q.options.map((option, oIndex) => (
                  <div key={oIndex} className="flex items-center gap-2">
                    <input type="radio" checked={q.correctIndex === oIndex} onChange={() => setQuestions(questions.map((item, i) => (i === qIndex ? { ...item, correctIndex: oIndex } : item)))} disabled={!canEdit} />
                    <input value={option} onChange={(e) => setQuestions(questions.map((item, i) => (i === qIndex ? { ...item, options: item.options.map((o, oi) => (oi === oIndex ? e.target.value : o)) } : item)))} disabled={!canEdit} placeholder={`Option ${oIndex + 1}`} className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1 text-xs disabled:border-transparent disabled:bg-transparent disabled:px-0" />
                  </div>
                ))}
                {canEdit && <button onClick={() => setQuestions(questions.map((item, i) => (i === qIndex ? { ...item, options: [...item.options, ''] } : item)))} className="text-xs font-medium text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-400">+ option</button>}
              </div>
            </div>
          ))}
          {questions.length === 0 && <p className="text-sm text-slate-400 dark:text-slate-500">Aucune question définie.</p>}
        </div>
      </div>

      {error && <p className="text-sm text-rose-600">{error}</p>}

      {canEdit && (
        <div className="flex justify-between">
          <button onClick={() => deleteMutation.mutate()} className="rounded-xl border border-rose-200 px-4 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50">Supprimer la formation</button>
          <button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} className="rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white">{saveMutation.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
        </div>
      )}
    </div>
  );
}
