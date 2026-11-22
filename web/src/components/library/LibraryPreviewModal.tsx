"use client";

import { ChevronLeft, ChevronRight, Laptop, RefreshCw, Smartphone, Tablet, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { tx, useT } from '../../lib/i18n';
import type { LearningPath, LibraryCard, LibraryPreview, Locale, QuizFeedbackData, TeachableMoment } from '../../lib/learning-types';
import { PostPhishingExperience, type ExperienceServices } from '../learning/PostPhishingExperience';
import { DifficultyMeter } from './DifficultyMeter';
import { FavoriteButton } from './FavoriteButton';
import { CATEGORY_LABEL, DIFFICULTY, SEVERITY_LABEL, SIGNAL_LABEL, templateHref } from './library-meta';

type Tab = 'email' | 'landing' | 'after' | 'details';
const DEVICES = { desktop: { label: tx('Ordinateur'), width: '100%', icon: Laptop }, tablet: { label: tx('Tablette'), width: '768px', icon: Tablet }, mobile: { label: tx('Mobile'), width: '390px', icon: Smartphone } } as const;
type Device = keyof typeof DEVICES;

/** What the scenario teaches and how it is measured — beside the preview on a wide screen, a tab of its own on a narrow one (where a side column would not fit). */
function Details({ data }: { data: LibraryPreview }) {
  const t = useT();
  const heading = 'text-sm font-semibold text-slate-900 dark:text-slate-100';
  return (
    <div className="space-y-6 text-sm">
      {data.learningObjectives.length > 0 && <section><h3 className={heading}>{t('Objectifs')}</h3><ul className="mt-2 space-y-1.5 leading-5 text-slate-700 dark:text-slate-300">{data.learningObjectives.map((o) => <li key={o} className="flex gap-2"><span aria-hidden className="text-slate-400">•</span>{o}</li>)}</ul></section>}
      {data.redFlags.length > 0 && (
        <section><h3 className={heading}>{t('Indices à repérer ({count})', { count: data.redFlags.length })}</h3>
          <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">{data.redFlags.map((f) => (
            <li key={f.code + f.label} className="py-2.5 leading-5">
              <p className="font-medium text-slate-800 dark:text-slate-200">{f.label}</p>
              <p className="mt-0.5 text-slate-500 dark:text-slate-400">{t(SEVERITY_LABEL[f.severity])} · {f.where === 'email' ? t('E-mail') : t('Page')}{f.subtle ? ` · ${t('subtil')}` : ''}</p>
            </li>
          ))}</ul>
        </section>
      )}
      {data.recommendation && <section><h3 className={heading}>{t('Comportement recommandé')}</h3><p className="mt-2 leading-5 text-slate-700 dark:text-slate-300">{data.recommendation}</p></section>}
      {data.riskSignals.length > 0 && <section><h3 className={heading}>{t('Signaux mesurés')}</h3><ul className="mt-2 flex flex-wrap gap-1.5">{data.riskSignals.map((s) => <li key={s} className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-800 dark:bg-violet-500/15 dark:text-violet-200">{s in SIGNAL_LABEL ? t(SIGNAL_LABEL[s]) : s}</li>)}</ul></section>}
      {data.retest && <section><h3 className={heading}>{t('Retest conseillé')}</h3><p className="mt-2 leading-5 text-slate-700 dark:text-slate-300">{t('Après {days} jours, niveau {level}.', { days: data.retest.afterDays, level: DIFFICULTY[data.retest.recommendedDifficulty as keyof typeof DIFFICULTY] ? t(DIFFICULTY[data.retest.recommendedDifficulty as keyof typeof DIFFICULTY].label) : data.retest.recommendedDifficulty })}</p></section>}
      {data.learningObjectives.length === 0 && data.redFlags.length === 0 && !data.recommendation && data.riskSignals.length === 0 && !data.retest && <p className="leading-5 text-slate-500 dark:text-slate-400">{t('Ce modèle n’a pas encore de fiche pédagogique détaillée.')}</p>}
    </div>
  );
}

/**
 * Look at a template end to end — e-mail, landing page, what happens after the click — without launching anything, and without leaving the library: the same list can be walked with
 * Précédent / Suivant (or the arrow keys), the favourite and the "use" action are here too, and on a phone the action stays at the bottom.
 */
export function LibraryPreviewModal({
  card, onClose, canUse, favorite, onToggleFavorite, neighbours, onNavigate,
}: {
  card: LibraryCard;
  onClose: () => void;
  canUse: boolean;
  favorite: boolean;
  onToggleFavorite: () => void;
  /** Where this card stands in the list being browsed (index −1 when it is no longer part of it, e.g. un-favourited while only favourites are shown). */
  neighbours: { index: number; total: number; previous: LibraryCard | null; next: LibraryCard | null };
  onNavigate: (card: LibraryCard) => void;
}) {
  const t = useT();
  const [tab, setTab] = useState<Tab>('email');
  const [device, setDevice] = useState<Device>('desktop');
  const [lang, setLang] = useState<Locale>('fr');
  const [path, setPath] = useState<LearningPath>('CREDENTIAL');

  const { data, isLoading, error, refetch } = useQuery<LibraryPreview>({ queryKey: ['library-preview', card.id], queryFn: () => apiFetch(`/library/templates/${card.id}/preview`), retry: false });
  const after = useQuery<{ moment: TeachableMoment; answerKey: Array<{ questionId: string; correct: number[]; explanationCorrect: string; explanationIncorrect: string }> }>({
    queryKey: ['library-after', card.id, lang, path],
    queryFn: () => apiFetch(`/scenarios/${card.id}/learning-preview?lang=${lang}&path=${path}&landingPage=1`),
    enabled: tab === 'after',
    retry: false,
  });

  const panel = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const navigation = useRef({ neighbours, onNavigate, onClose });
  useEffect(() => { navigation.current = { neighbours, onNavigate, onClose }; });
  // Focus moves into the preview and comes back to the card that opened it; Tab stays inside while it is open.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeButton.current?.focus();
    return () => opener?.focus?.();
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const { neighbours: around, onNavigate: go, onClose: close } = navigation.current;
      if (event.key === 'Escape') { close(); return; }
      // The arrow keys walk the list — unless the person is typing or choosing in a field.
      const target = event.target as HTMLElement | null;
      const inField = target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName);
      if ((event.key === 'ArrowRight' || event.key === 'ArrowLeft') && !inField && !event.altKey && !event.metaKey && !event.ctrlKey) {
        const to = event.key === 'ArrowRight' ? around.next : around.previous;
        if (to) { event.preventDefault(); go(to); }
        return;
      }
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
  }, []);

  const services = useMemo<ExperienceServices>(() => ({
    event: () => undefined,
    answer: async (questionId, answers): Promise<QuizFeedbackData> => {
      const key = after.data?.answerKey.find((k) => k.questionId === questionId);
      if (!key) throw new Error(t('Question inconnue'));
      const correct = answers.length === key.correct.length && key.correct.every((c) => answers.includes(c));
      return { correct, correctAnswers: key.correct, explanation: correct ? key.explanationCorrect : key.explanationIncorrect, alreadyAnswered: false, quizCompleted: false, completed: false };
    },
    complete: async () => ({ completed: false }),
  }), [after.data, t]);

  const TABS: Array<[Tab, string, string, string]> = [['email', t('E-mail'), t('E-mail'), ''], ['landing', t('Page de destination'), t('Page'), ''], ['after', t('Après le clic'), t('Après le clic'), ''], ['details', t('Détails'), t('Détails'), 'lg:hidden']];
  const navButton = 'flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800';
  const useLink = canUse ? <Link href={templateHref(card)} className="inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500">{t('Utiliser ce modèle')}</Link> : null;
  const heightClass = 'h-[clamp(420px,66vh,760px)]';

  return (
    <div className="fixed inset-0 z-[95] flex items-stretch justify-center bg-slate-950/50 p-0 sm:p-6" role="dialog" aria-modal="true" aria-label={t('Aperçu — {name}', { name: card.name })}>
      <button type="button" tabIndex={-1} aria-label={t('Fermer l’aperçu')} onClick={onClose} className="absolute inset-0 cursor-default" />
      <div ref={panel} className="relative flex w-full max-w-6xl flex-col overflow-hidden bg-white shadow-2xl sm:rounded-2xl dark:bg-slate-900">
        <header className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6 dark:border-slate-800">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500 dark:text-slate-400"><span>{t(CATEGORY_LABEL[card.libraryCategory])}</span><DifficultyMeter level={card.difficulty} />{card.estimatedMinutes ? <span>{t('{minutes} min', { minutes: card.estimatedMinutes })}</span> : null}</p>
            <h2 className="mt-1.5 text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{card.name}</h2>
            {card.description && <p className="mt-1 line-clamp-2 max-w-3xl text-sm leading-5 text-slate-500 dark:text-slate-400">{card.description}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {neighbours.index >= 0 && neighbours.total > 1 && (
              <div className="mr-1 hidden items-center sm:flex" role="group" aria-label={t('Parcourir les modèles')}>
                <button type="button" onClick={() => neighbours.previous && onNavigate(neighbours.previous)} disabled={!neighbours.previous} aria-label={t('Modèle précédent')} title={t('Modèle précédent (←)')} className={navButton}><ChevronLeft size={18} aria-hidden /></button>
                <span className="min-w-12 text-center text-sm tabular-nums text-slate-500 dark:text-slate-400" aria-live="polite">{neighbours.index + 1} / {neighbours.total}</span>
                <button type="button" onClick={() => neighbours.next && onNavigate(neighbours.next)} disabled={!neighbours.next} aria-label={t('Modèle suivant')} title={t('Modèle suivant (→)')} className={navButton}><ChevronRight size={18} aria-hidden /></button>
              </div>
            )}
            <FavoriteButton name={card.name} favorite={favorite} onToggle={onToggleFavorite} />
            <div className="ml-1 hidden sm:block">{useLink}</div>
            <button ref={closeButton} type="button" onClick={onClose} aria-label={t('Fermer')} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:bg-slate-800"><X size={18} aria-hidden /></button>
          </div>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-2.5 sm:px-6 dark:border-slate-800">
          <div role="tablist" aria-label={t('Aperçu')} className="flex gap-1">
            {TABS.map(([key, label, short, extra]) => (
              <button key={key} role="tab" type="button" aria-selected={tab === key} aria-label={label} onClick={() => setTab(key)} className={`min-h-10 whitespace-nowrap rounded-lg px-3 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:px-3.5 ${extra} ${tab === key ? 'bg-slate-900 text-white dark:bg-violet-600' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'}`}>
                <span className="sm:hidden" aria-hidden>{short}</span><span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>
          {tab === 'email' || tab === 'landing' ? (
            <div role="group" aria-label={t('Appareil')} className="hidden gap-1 sm:flex">
              {(Object.keys(DEVICES) as Device[]).map((key) => {
                const Icon = DEVICES[key].icon;
                return <button key={key} type="button" aria-pressed={device === key} aria-label={t(DEVICES[key].label)} title={t(DEVICES[key].label)} onClick={() => setDevice(key)} className={`flex h-10 w-10 items-center justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${device === key ? 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' : 'text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'}`}><Icon size={16} aria-hidden /></button>;
              })}
            </div>
          ) : tab === 'after' ? (
            <div className="flex items-center gap-2 text-sm">
              <label className="flex items-center gap-2 text-slate-500 dark:text-slate-400">{t('Comportement')}
                <select value={path} onChange={(e) => setPath(e.target.value as LearningPath)} className="h-10 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                  <option value="CREDENTIAL">{t('A saisi ses identifiants')}</option><option value="CLICKED">{t('A ouvert le lien')}</option><option value="DETECTED">{t('A signalé le message')}</option>
                </select>
              </label>
            </div>
          ) : <span />}
        </div>

        <div className="grid min-h-0 flex-1 overflow-hidden lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-h-0 overflow-auto bg-slate-100/70 p-3 sm:p-5 dark:bg-slate-800">
            {isLoading && <div role="status" className={`mx-auto max-w-3xl animate-pulse rounded-xl bg-white motion-reduce:animate-none dark:bg-slate-900 ${heightClass}`}><span className="sr-only">{t('Chargement de l’aperçu…')}</span></div>}
            {error && (
              <div role="alert" className="mx-auto max-w-md rounded-xl bg-white p-6 text-center text-sm dark:bg-slate-900">
                <p className="font-semibold text-slate-900 dark:text-slate-100">{t('Aperçu indisponible.')}</p>
                <p className="mt-1 text-slate-500 dark:text-slate-400">{t('Ce modèle n’a pas pu être chargé.')}</p>
                <button type="button" onClick={() => { void refetch(); }} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-4 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><RefreshCw size={15} aria-hidden />{t('Réessayer')}</button>
              </div>
            )}
            {data && tab === 'email' && (
              <div className="mx-auto transition-[max-width] duration-300 motion-reduce:transition-none" style={{ maxWidth: DEVICES[device].width }}>
                <div className="rounded-t-xl border border-b-0 border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                  <p><span className="text-slate-500 dark:text-slate-400">{t('De :')} </span><b className="text-slate-800 dark:text-slate-200">{data.email.senderName}</b> &lt;{data.email.senderAddress}&gt;</p>
                  {data.email.replyTo && <p><span className="text-slate-500 dark:text-slate-400">{t('Répondre à :')} </span>{data.email.replyTo}</p>}
                  <p className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">{data.email.subject}</p>
                  {data.email.preheader && <p className="text-slate-500 dark:text-slate-400">{data.email.preheader}</p>}
                </div>
                <iframe title={t('Aperçu de l’e-mail')} sandbox="" srcDoc={data.email.html} className={`${heightClass} w-full rounded-b-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900`} />
              </div>
            )}
            {data && tab === 'landing' && (
              data.landing ? (
                <div className="mx-auto transition-[max-width] duration-300 motion-reduce:transition-none" style={{ maxWidth: DEVICES[device].width }}>
                  <iframe title={t('Aperçu de la page de destination')} sandbox="" srcDoc={data.landing.html} className={`${heightClass} w-full rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900`} />
                  <p className="mt-2 text-center text-xs text-slate-500 dark:text-slate-400">{t('Page inerte : rien ne peut être saisi ni envoyé depuis cet aperçu.')}</p>
                </div>
              ) : <p className="mx-auto max-w-md p-6 text-center text-sm text-slate-600 dark:text-slate-400">{t('Ce modèle n’a pas de page de destination : le clic mène directement à la page pédagogique.')}</p>
            )}
            {tab === 'after' && (
              <div className="mx-auto max-w-5xl overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                {after.isLoading && <p className="p-6 text-sm text-slate-500 dark:text-slate-400">{t('Chargement…')}</p>}
                {after.isError && <p role="alert" className="p-6 text-sm text-rose-700 dark:text-rose-300">{t('Ce qui suit le clic n’est pas disponible pour ce modèle.')}</p>}
                {after.data && <PostPhishingExperience key={`${card.id}-${lang}-${path}`} moment={after.data.moment} mode="preview" onLocaleChange={setLang} services={services} />}
              </div>
            )}
            {data && tab === 'details' && <div className="mx-auto max-w-2xl rounded-xl bg-white p-5 dark:bg-slate-900"><Details data={data} /></div>}
          </div>

          <aside className="hidden min-h-0 overflow-auto border-l border-slate-100 p-6 lg:block dark:border-slate-800" aria-label={t('Détails du modèle')}>
            {data && <Details data={data} />}
          </aside>
        </div>

        {/* A phone: the action stays under the thumb. */}
        {(canUse || (neighbours.index >= 0 && neighbours.total > 1)) && <div className="flex items-center gap-2 border-t border-slate-100 p-3 sm:hidden dark:border-slate-800">
          {neighbours.index >= 0 && neighbours.total > 1 && (
            <>
              <button type="button" onClick={() => neighbours.previous && onNavigate(neighbours.previous)} disabled={!neighbours.previous} aria-label={t('Modèle précédent')} className={`${navButton} border border-slate-200 dark:border-slate-700`}><ChevronLeft size={18} aria-hidden /></button>
              <button type="button" onClick={() => neighbours.next && onNavigate(neighbours.next)} disabled={!neighbours.next} aria-label={t('Modèle suivant')} className={`${navButton} border border-slate-200 dark:border-slate-700`}><ChevronRight size={18} aria-hidden /></button>
            </>
          )}
          {canUse && <Link href={templateHref(card)} className="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-slate-950 text-sm font-semibold text-white dark:bg-violet-600">{t('Utiliser ce modèle')}</Link>}
        </div>}
      </div>
    </div>
  );
}
