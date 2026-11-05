"use client";

import { Laptop, Smartphone, Tablet, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import type { LearningPath, LibraryCard, LibraryPreview, Locale, QuizFeedbackData, TeachableMoment } from '../../lib/learning-types';
import { PostPhishingExperience, type ExperienceServices } from '../learning/PostPhishingExperience';
import { DIFFICULTY, SEVERITY_LABEL, SIGNAL_LABEL, templateHref } from './library-meta';

type Tab = 'email' | 'landing' | 'after';
const DEVICES = { desktop: { label: 'Ordinateur', width: '100%', icon: Laptop }, tablet: { label: 'Tablette', width: '768px', icon: Tablet }, mobile: { label: 'Mobile', width: '390px', icon: Smartphone } } as const;
type Device = keyof typeof DEVICES;

/** Look at a template end to end — e-mail, landing page, what happens after the click — without launching anything. */
export function LibraryPreviewModal({ card, onClose, canUse }: { card: LibraryCard; onClose: () => void; canUse: boolean }) {
  const [tab, setTab] = useState<Tab>('email');
  const [device, setDevice] = useState<Device>('desktop');
  const [lang, setLang] = useState<Locale>('fr');
  const [path, setPath] = useState<LearningPath>('CREDENTIAL');

  const { data, isLoading, error } = useQuery<LibraryPreview>({ queryKey: ['library-preview', card.id], queryFn: () => apiFetch(`/library/templates/${card.id}/preview`), retry: false });
  const after = useQuery<{ moment: TeachableMoment; answerKey: Array<{ questionId: string; correct: number[]; explanationCorrect: string; explanationIncorrect: string }> }>({
    queryKey: ['library-after', card.id, lang, path],
    queryFn: () => apiFetch(`/scenarios/${card.id}/learning-preview?lang=${lang}&path=${path}&landingPage=1`),
    enabled: tab === 'after',
    retry: false,
  });

  const panel = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  // Focus moves into the preview and comes back to the card that opened it; Tab stays inside while it is open.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeButton.current?.focus();
    return () => opener?.focus?.();
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { onClose(); return; }
      if (event.key !== 'Tab' || !panel.current) return;
      const focusable = Array.from(panel.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), select, input, textarea, iframe, [tabindex]:not([tabindex="-1"])'));
      if (focusable.length === 0) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const services = useMemo<ExperienceServices>(() => ({
    event: () => undefined,
    answer: async (questionId, answers): Promise<QuizFeedbackData> => {
      const key = after.data?.answerKey.find((k) => k.questionId === questionId);
      if (!key) throw new Error('Question inconnue');
      const correct = answers.length === key.correct.length && key.correct.every((c) => answers.includes(c));
      return { correct, correctAnswers: key.correct, explanation: correct ? key.explanationCorrect : key.explanationIncorrect, alreadyAnswered: false, quizCompleted: false, completed: false };
    },
    complete: async () => ({ completed: false }),
  }), [after.data]);

  const difficulty = DIFFICULTY[card.difficulty];
  const TABS: Array<[Tab, string]> = [['email', 'E-mail'], ['landing', 'Page de destination'], ['after', 'Après le clic']];

  return (
    <div className="fixed inset-0 z-[95] flex items-stretch justify-center bg-slate-950/50 p-0 sm:p-6" role="dialog" aria-modal="true" aria-label={`Aperçu — ${card.name}`}>
      <button type="button" tabIndex={-1} aria-label="Fermer l’aperçu" onClick={onClose} className="absolute inset-0 cursor-default" />
      <div ref={panel} className="relative flex w-full max-w-6xl flex-col overflow-hidden bg-white dark:bg-slate-900 shadow-2xl sm:rounded-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{card.name}</h2><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${difficulty.chip}`}>{difficulty.label}</span></div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{card.description}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {canUse && <Link href={templateHref(card)} className="hidden min-h-10 items-center rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white hover:bg-slate-800 sm:flex dark:bg-violet-600 dark:hover:bg-violet-500">Utiliser ce modèle</Link>}
            <button ref={closeButton} type="button" onClick={onClose} aria-label="Fermer" className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={18} /></button>
          </div>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-2.5 sm:px-6">
          <div role="tablist" aria-label="Aperçu" className="flex gap-1">
            {TABS.map(([key, label]) => (
              <button key={key} role="tab" type="button" aria-selected={tab === key} onClick={() => setTab(key)} className={`min-h-10 rounded-lg px-3.5 text-sm font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 ${tab === key ? 'bg-slate-900 text-white dark:bg-violet-600' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>{label}</button>
            ))}
          </div>
          {tab !== 'after' ? (
            <div role="group" aria-label="Appareil" className="flex gap-1">
              {(Object.keys(DEVICES) as Device[]).map((key) => {
                const Icon = DEVICES[key].icon;
                return <button key={key} type="button" aria-pressed={device === key} aria-label={DEVICES[key].label} title={DEVICES[key].label} onClick={() => setDevice(key)} className={`flex h-10 w-10 items-center justify-center rounded-lg ${device === key ? 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' : 'text-slate-400 dark:text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'}`}><Icon size={16} aria-hidden /></button>;
              })}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs">
              <label className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">Comportement
                <select value={path} onChange={(e) => setPath(e.target.value as LearningPath)} className="h-9 rounded-lg border border-slate-200 dark:border-slate-800 px-2 text-xs text-slate-700 dark:text-slate-300">
                  <option value="CREDENTIAL">A saisi ses identifiants</option><option value="CLICKED">A ouvert le lien</option><option value="DETECTED">A signalé le message</option>
                </select>
              </label>
            </div>
          )}
        </div>

        <div className="grid min-h-0 flex-1 overflow-hidden lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-h-0 overflow-auto bg-slate-100/70 dark:bg-slate-800 p-3 sm:p-5">
            {isLoading && <p className="p-6 text-sm text-slate-400 dark:text-slate-500">Chargement de l’aperçu…</p>}
            {error && <p role="alert" className="p-6 text-sm text-rose-700">Aperçu indisponible.</p>}
            {data && tab === 'email' && (
              <div className="mx-auto transition-[max-width] duration-300 motion-reduce:transition-none" style={{ maxWidth: DEVICES[device].width }}>
                <div className="rounded-t-xl border border-b-0 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                  <p><span className="text-slate-400 dark:text-slate-500">De : </span><b className="text-slate-800 dark:text-slate-200">{data.email.senderName}</b> &lt;{data.email.senderAddress}&gt;</p>
                  {data.email.replyTo && <p><span className="text-slate-400 dark:text-slate-500">Répondre à : </span>{data.email.replyTo}</p>}
                  <p className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">{data.email.subject}</p>
                  {data.email.preheader && <p className="text-slate-400 dark:text-slate-500">{data.email.preheader}</p>}
                </div>
                <iframe title="Aperçu de l’e-mail" sandbox="" srcDoc={data.email.html} className="h-[560px] w-full rounded-b-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
              </div>
            )}
            {data && tab === 'landing' && (
              data.landing ? (
                <div className="mx-auto transition-[max-width] duration-300 motion-reduce:transition-none" style={{ maxWidth: DEVICES[device].width }}>
                  <iframe title="Aperçu de la page de destination" sandbox="" srcDoc={data.landing.html} className="h-[620px] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
                  <p className="mt-2 text-center text-[11px] text-slate-400 dark:text-slate-500">Page inerte : rien ne peut être saisi ni envoyé depuis cet aperçu.</p>
                </div>
              ) : <p className="p-6 text-sm text-slate-500 dark:text-slate-400">Ce modèle n’a pas de page de destination.</p>
            )}
            {tab === 'after' && (
              <div className="mx-auto max-w-5xl overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                {after.isLoading && <p className="p-6 text-sm text-slate-400 dark:text-slate-500">Chargement…</p>}
                {after.data && <PostPhishingExperience key={`${card.id}-${lang}-${path}`} moment={after.data.moment} mode="preview" onLocaleChange={setLang} services={services} />}
              </div>
            )}
          </div>

          <aside className="hidden min-h-0 overflow-auto border-l border-slate-100 dark:border-slate-800 p-5 text-sm lg:block" aria-label="Détails du modèle">
            {data && (
              <div className="space-y-5">
                <section><h3 className="text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">Objectifs</h3><ul className="mt-2 space-y-1.5 text-[13px] leading-5 text-slate-700 dark:text-slate-300">{data.learningObjectives.map((o) => <li key={o}>• {o}</li>)}</ul></section>
                <section><h3 className="text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">Indices ({data.redFlags.length})</h3>
                  <ul className="mt-2 space-y-2">{data.redFlags.map((f) => (
                    <li key={f.code + f.label} className="rounded-lg bg-slate-50 dark:bg-slate-800 p-2.5 text-[12px] leading-5 text-slate-600 dark:text-slate-400">
                      <p className="font-semibold text-slate-800 dark:text-slate-200">{f.label}</p>
                      <p className="mt-0.5 text-slate-400 dark:text-slate-500">{SEVERITY_LABEL[f.severity]} · {f.where === 'email' ? 'E-mail' : 'Page'}{f.subtle ? ' · subtil' : ''}</p>
                    </li>
                  ))}</ul>
                </section>
                {data.recommendation && <section><h3 className="text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">Comportement recommandé</h3><p className="mt-2 text-[13px] leading-5 text-slate-700 dark:text-slate-300">{data.recommendation}</p></section>}
                <section><h3 className="text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">Signaux mesurés</h3><div className="mt-2 flex flex-wrap gap-1.5">{data.riskSignals.map((s) => <span key={s} className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700">{SIGNAL_LABEL[s] ?? s}</span>)}</div></section>
                {data.retest && <section><h3 className="text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">Retest conseillé</h3><p className="mt-2 text-[13px] text-slate-700 dark:text-slate-300">Après {data.retest.afterDays} jours, niveau {DIFFICULTY[data.retest.recommendedDifficulty as keyof typeof DIFFICULTY]?.label ?? data.retest.recommendedDifficulty}.</p></section>}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
