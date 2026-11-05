"use client";

import Link from 'next/link';
import { AlertTriangle, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PostPhishingExperience, type ExperienceServices } from '../../../components/learning/PostPhishingExperience';
import { apiFetch } from '../../../lib/api';
import type { LearningPath, Locale, QuizFeedbackData, TeachableMoment, ValidationReport } from '../../../lib/learning-types';

type ScenarioRow = { id: string; name: string; category: string };
type AnswerKey = Array<{ questionId: string; correct: number[]; explanationCorrect: string; explanationIncorrect: string }>;
type Preview = { moment: TeachableMoment; answerKey: AnswerKey; validation: ValidationReport };

const PATHS: Array<{ value: LearningPath; label: string }> = [
  { value: 'CLICKED', label: 'A ouvert le lien' },
  { value: 'CREDENTIAL', label: 'A rempli le formulaire' },
  { value: 'DETECTED', label: 'A signalé le message' },
  { value: 'VIEWED', label: 'Page consultée' },
];

/** Admin preview: the exact component the recipients see, fed by a read-only endpoint. Nothing is written anywhere. */
export default function LearningPreviewPage() {
  const { data: scenarios } = useQuery<ScenarioRow[]>({ queryKey: ['scenarios'], queryFn: () => apiFetch('/scenarios') });
  const [scenarioId, setScenarioId] = useState('');
  const [lang, setLang] = useState<Locale>('fr');
  const [path, setPath] = useState<LearningPath>('CLICKED');
  const [landing, setLanding] = useState(true);
  const selected = scenarioId || scenarios?.[0]?.id || '';

  const { data, isLoading, error } = useQuery<Preview>({
    queryKey: ['learning-preview', selected, lang, path, landing],
    queryFn: () => apiFetch(`/scenarios/${selected}/learning-preview?lang=${lang}&path=${path}&landingPage=${landing ? 1 : 0}`),
    enabled: Boolean(selected),
    retry: false,
  });

  const services = useMemo<ExperienceServices>(() => ({
    event: () => undefined,
    answer: async (questionId, answers): Promise<QuizFeedbackData> => {
      const key = data?.answerKey.find((k) => k.questionId === questionId);
      if (!key) throw new Error('Question inconnue');
      const correct = answers.length === key.correct.length && key.correct.every((c) => answers.includes(c));
      const last = data?.moment.quiz[data.moment.quiz.length - 1]?.id === questionId;
      return { correct, correctAnswers: key.correct, explanation: correct ? key.explanationCorrect : key.explanationIncorrect, alreadyAnswered: false, quizCompleted: last, completed: false };
    },
    complete: async () => ({ completed: false }),
  }), [data]);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link href="/settings/learning" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Réglages de l’apprentissage</Link>
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Aperçu du parcours d’apprentissage</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Contenu calculé à partir des données réelles du scénario. Lecture seule : aucun événement n’est enregistré.</p>
      </div>

      <div className="grid gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:grid-cols-4">
        <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Scénario
          <select value={selected} onChange={(e) => setScenarioId(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-2 py-2 text-sm font-normal">
            {(scenarios ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Comportement simulé
          <select value={path} onChange={(e) => setPath(e.target.value as LearningPath)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-2 py-2 text-sm font-normal">
            {PATHS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Langue
          <select value={lang} onChange={(e) => setLang(e.target.value as Locale)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-2 py-2 text-sm font-normal">
            <option value="fr">Français</option>
            <option value="en">English</option>
          </select>
        </label>
        <label className="flex items-end gap-2 pb-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
          <input type="checkbox" checked={landing} onChange={(e) => setLanding(e.target.checked)} className="h-4 w-4" /> Avec page de connexion simulée
        </label>
      </div>

      {isLoading && <p className="text-sm text-slate-400 dark:text-slate-500">Chargement…</p>}
      {error && <p role="alert" className="text-sm text-rose-700">Aperçu impossible pour ce scénario.</p>}

      {data && (
        <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
          <aside className="space-y-3">
            <section className={`rounded-2xl border p-4 ${data.validation.ok ? 'border-emerald-200 bg-emerald-50' : 'border-rose-200 bg-rose-50'}`} aria-label="Qualité du contenu">
              <p className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                {data.validation.ok ? <CheckCircle2 size={16} className="text-emerald-700" aria-hidden /> : <AlertTriangle size={16} className="text-rose-700" aria-hidden />}
                {data.validation.ok ? 'Contenu valide' : 'Contenu à corriger'}
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Version : <code>{data.moment.contentVersion}</code> · {data.moment.redFlags.length} indice(s) · {data.moment.quiz.length} question(s)</p>
              {data.validation.issues.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs">
                  {data.validation.issues.map((issue, i) => <li key={i} className={issue.severity === 'error' ? 'text-rose-800' : 'text-amber-800'}><strong>{issue.severity === 'error' ? 'Erreur' : 'Avertissement'}</strong> · {issue.code} — {issue.message}</li>)}
                </ul>
              )}
            </section>
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs text-slate-600 dark:text-slate-400">
              <p className="font-bold text-slate-900 dark:text-slate-100">Indices détectés</p>
              <ul className="mt-2 space-y-1">
                {data.moment.redFlags.map((f) => <li key={f.id}><code>{f.type}</code> · {f.label}{f.evidence ? <span className="text-slate-400 dark:text-slate-500"> — « {f.evidence} »</span> : null}</li>)}
              </ul>
            </section>
          </aside>
          <div className="max-h-[80vh] overflow-auto rounded-2xl border border-slate-200 dark:border-slate-800">
            <PostPhishingExperience key={`${selected}-${lang}-${path}-${landing}`} moment={data.moment} mode="preview" onLocaleChange={setLang} services={services} />
          </div>
        </div>
      )}
    </div>
  );
}
