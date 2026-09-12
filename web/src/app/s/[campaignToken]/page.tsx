"use client";

import { useParams } from 'next/navigation';
import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { publicApiFetch } from '../../../lib/api';

type SimulationView = {
  organizationName: string;
  scenario: { name: string; category: string; redFlags: string[] } | null;
  training: { id: string; title: string; durationMinutes: number; questions: Array<{ question: string; options: string[] }> } | null;
};

export default function SimulationPage() {
  const params = useParams<{ campaignToken: string }>();
  const [reported, setReported] = useState(false);
  const [answers, setAnswers] = useState<number[]>([]);
  const [quizResult, setQuizResult] = useState<{ score: number | null; passed: boolean } | null>(null);

  const { data, isLoading, isError } = useQuery<SimulationView>({
    queryKey: ['simulation', params.campaignToken],
    queryFn: () => publicApiFetch(`/public/simulation/${params.campaignToken}`),
    retry: false,
  });

  const reportMutation = useMutation({
    mutationFn: () => publicApiFetch(`/public/simulation/${params.campaignToken}/report`, { method: 'POST' }),
    onSuccess: () => setReported(true),
  });

  const quizMutation = useMutation({
    mutationFn: () => publicApiFetch<{ score: number | null; passed: boolean }>(`/public/simulation/${params.campaignToken}/quiz`, { method: 'POST', body: JSON.stringify({ answers }) }),
    onSuccess: setQuizResult,
  });

  if (isLoading) return <main className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-400">Chargement…</main>;
  if (isError || !data) return <InvalidLink />;

  const questions = data.training?.questions ?? [];

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-2 text-slate-500"><ShieldCheck size={18} className="text-violet-600" /><span className="text-xs font-semibold uppercase tracking-wide">PhishAware · {data.organizationName}</span></div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 shrink-0 text-amber-600" size={22} />
            <div>
              <h1 className="text-xl font-bold text-amber-900">C’était une simulation.</h1>
              <p className="mt-2 text-sm leading-6 text-amber-800">
                Vous venez d’interagir avec un email qui présentait plusieurs signaux suspects, dans le cadre du programme de sensibilisation au phishing de votre organisation. Aucune donnée n’a été collectée.
              </p>
            </div>
          </div>
        </div>

        {data.scenario && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-sm font-bold text-slate-900">Ce qu’il fallait observer</h2>
            <p className="mt-1 text-xs text-slate-400">Scénario : {data.scenario.name} ({data.scenario.category})</p>
            <ul className="mt-4 space-y-3">
              {data.scenario.redFlags.map((flag, index) => (
                <li key={index} className="flex items-start gap-3 text-sm text-slate-700">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-100 text-[11px] font-bold text-violet-700">{index + 1}</span>
                  {flag}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-sm font-bold text-slate-900">Signaler ce type d’email</h2>
          <p className="mt-1 text-sm text-slate-500">Dans la vraie vie, signalez toujours un email suspect à votre équipe sécurité au lieu de cliquer.</p>
          {reported ? (
            <p className="mt-3 flex items-center gap-2 text-sm font-medium text-emerald-700"><CheckCircle2 size={16} />Signalement enregistré, merci !</p>
          ) : (
            <button onClick={() => reportMutation.mutate()} disabled={reportMutation.isPending} className="mt-3 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">J’ai compris, signaler ce type d’email</button>
          )}
        </div>

        {data.training && questions.length > 0 && !quizResult && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-sm font-bold text-slate-900">{data.training.title}</h2>
            <p className="mt-1 text-xs text-slate-400">Mini quiz · {data.training.durationMinutes} min</p>
            <div className="mt-4 space-y-5">
              {questions.map((question, qIndex) => (
                <div key={qIndex}>
                  <p className="text-sm font-medium text-slate-800">{qIndex + 1}. {question.question}</p>
                  <div className="mt-2 space-y-1.5">
                    {question.options.map((option, oIndex) => (
                      <label key={oIndex} className="flex items-center gap-2 text-sm text-slate-600">
                        <input type="radio" name={`q-${qIndex}`} checked={answers[qIndex] === oIndex} onChange={() => setAnswers((current) => { const next = [...current]; next[qIndex] = oIndex; return next; })} />
                        {option}
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <button onClick={() => quizMutation.mutate()} disabled={answers.length < questions.length || quizMutation.isPending} className="mt-5 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40">Valider mes réponses</button>
          </div>
        )}

        {quizResult && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
            <p className="text-lg font-bold text-emerald-800">Score : {quizResult.score}%</p>
            <p className="mt-1 text-sm text-emerald-700">{quizResult.passed ? 'Bravo, vous avez les bons réflexes !' : 'Continuez à vous former, chaque simulation compte.'}</p>
          </div>
        )}
      </div>
    </main>
  );
}

function InvalidLink() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <ShieldCheck className="mx-auto text-slate-300" size={32} />
        <h1 className="mt-4 text-lg font-bold text-slate-900">Ce lien n’est plus valide</h1>
        <p className="mt-2 text-sm text-slate-500">Ce lien de simulation a expiré ou n’existe plus.</p>
      </div>
    </main>
  );
}
