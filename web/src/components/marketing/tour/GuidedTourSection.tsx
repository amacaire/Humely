'use client';

import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, Play, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { trackMarketingEvent } from '../../../lib/marketing-analytics';
import { CHAPTERS, CHAPTER_IDS, chapterIndex, readEvent, TOUR_SOURCE, type ChapterId, type TourCommand } from './tour-model';

/**
 * « Visite guidée » of /produits/simulation: the application itself, to explore. The page holds the story (six chapters, one sentence each,
 * the calls to action); the application runs in a frame of its own (/demo/simulation, TourApp.tsx), where its real components show fictional
 * data and can reach nothing. The frame is laid out at a real screen width — a computer's, a tablet's or a phone's — and only reduced when the
 * room is a little narrower than a computer screen, so the visitor always sees the layout the product really has at that size.
 */

const DESKTOP_MIN = 1200;
const ADDRESS: Record<ChapterId, string> = {
  scenario: 'app.humely.fr/campaigns',
  destinataires: 'app.humely.fr/campaigns',
  envoi: 'app.humely.fr/campaigns',
  reception: 'Messagerie de Camille · illustration',
  lecon: 'app.humely.fr/s/… · la page vue par Camille',
  resultats: 'app.humely.fr/campaigns/…/report',
};

type Layout = { width: number; logical: number; scale: number; height: number };

function layoutFor(width: number, viewportHeight: number): Layout | null {
  // Not laid out yet (a hidden or collapsing box): keep the previous layout rather than divide by zero.
  if (!(width > 0) || !(viewportHeight > 0)) return null;
  const visible = width >= 1024 ? Math.min(780, Math.max(560, viewportHeight * 0.8)) : width >= 640 ? Math.min(820, Math.max(560, viewportHeight * 0.78)) : Math.max(520, viewportHeight * 0.74);
  const logical = width >= 1024 ? Math.max(width, DESKTOP_MIN) : width;
  const scale = width / logical;
  return { width, logical, scale, height: Math.round(visible) };
}

export function GuidedTourSection() {
  const section = useRef<HTMLElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [chapter, setChapter] = useState<ChapterId>('scenario');
  const [seen, setSeen] = useState<Set<ChapterId>>(() => new Set());
  const pending = useRef<TourCommand | null>(null);

  // The frame is loaded when the section comes near (a screen and a half away): the page itself never waits for it.
  useEffect(() => {
    const el = section.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setNear(true); return; }
    const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: '150% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => { const next = layoutFor(el.clientWidth, window.innerHeight); if (next) setLayout(next); };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
  }, []);

  const send = useCallback((command: { type: 'goto'; chapter: ChapterId } | { type: 'restart' }) => {
    const full = { source: TOUR_SOURCE, ...command } as TourCommand;
    const target = frame.current?.contentWindow;
    if (!ready || !target) { pending.current = full; return; }
    target.postMessage(full, window.location.origin);
  }, [ready]);

  // Messages from the frame: our origin, our frame, our namespace — anything else is ignored.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      const message = readEvent(event.data);
      if (!message) return;
      if (message.type === 'ready') setReady(true);
      else if (message.type === 'chapter') { setChapter(message.chapter); setSeen((s) => (s.has(message.chapter) ? s : new Set(s).add(message.chapter))); }
      else if (message.type === 'finished') { setFinished(true); trackMarketingEvent('simulation_tour_finished'); }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);
  useEffect(() => {
    if (!ready || !pending.current) return;
    frame.current?.contentWindow?.postMessage(pending.current, window.location.origin);
    pending.current = null;
  }, [ready]);

  // The whole window in view (it fits a screen): the visitor never has to hunt for the bottom of the application.
  const reveal = () => {
    const el = box.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ block: r.height < window.innerHeight - 24 ? 'center' : 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const go = (target: ChapterId) => {
    reveal();
    if (!started) { setStarted(true); trackMarketingEvent('simulation_tour_started', { chapter: target }); }
    setFinished(false);
    setNear(true);
    send({ type: 'goto', chapter: target });
  };
  const start = () => { go('scenario'); requestAnimationFrame(() => frame.current?.focus()); };
  const restart = () => { setFinished(false); setSeen(new Set()); send({ type: 'restart' }); };
  const index = chapterIndex(chapter);
  const current = CHAPTERS[index];
  const cta = (which: 'signup' | 'quote') => trackMarketingEvent('simulation_tour_cta_clicked', { cta: which, completed: finished });

  return (
    <section ref={section} id="visite-guidee" aria-labelledby="visite-titre" className="relative scroll-mt-16 overflow-hidden bg-ink text-white">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(60%_60%_at_20%_0%,rgba(225,29,72,0.22),transparent_70%),radial-gradient(50%_50%_at_85%_10%,rgba(124,58,237,0.22),transparent_70%)]" />
      <div className="relative mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
        <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:items-end lg:gap-16">
          <div>
            <p className="hm-eyebrow text-rose-200"><span className="text-rose-400">—</span> Découvrir l’application</p>
            <h2 id="visite-titre" className="hm-h2 mt-5 text-white">Visite guidée</h2>
          </div>
          <div>
            <p className="hm-lead text-mist">Préparez une campagne, recevez le message, cliquez, découvrez la leçon et lisez le rapport : dans l’application elle-même, avec des données fictives.</p>
            <p className="mt-4 font-mono text-xs uppercase tracking-[0.14em] text-white/55">6 étapes · sans inscription · rien n’est envoyé ni enregistré</p>
          </div>
        </div>

        {/* The chapters: where you are, what you have seen, and a way to any of them. */}
        <nav aria-label="Étapes de la visite guidée" className="mt-14">
          <ol className="-mx-5 flex snap-x gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-6 sm:overflow-visible sm:px-0">
            {CHAPTERS.map((c, i) => {
              const active = started && c.id === chapter;
              const done = seen.has(c.id) && !active;
              return (
                <li key={c.id} className="snap-start">
                  <button
                    type="button"
                    onClick={() => go(c.id)}
                    aria-current={active ? 'step' : undefined}
                    className={`group relative flex w-full min-w-[9.5rem] items-center gap-3 rounded-xl px-3.5 py-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 motion-reduce:transition-none sm:min-w-0 ${active ? 'bg-white text-ink' : 'bg-white/[0.06] text-white/80 hover:bg-white/[0.1] hover:text-white'}`}
                  >
                    <span aria-hidden className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold ${active ? 'bg-rose-600 text-white' : done ? 'bg-rose-500/20 text-rose-200' : 'bg-white/10 text-white/70'}`}>{done ? <Check size={14} /> : i + 1}</span>
                    <span className="truncate text-sm font-semibold">{c.short}<span className="sr-only">{active ? ' (étape affichée)' : done ? ' (vue)' : ''}</span></span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* What this chapter shows, in one sentence. */}
        <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div aria-live="polite" className="max-w-[46rem]">
            <p className="font-mono text-xs text-rose-300">{String(index + 1).padStart(2, '0')} / 06</p>
            <h3 className="mt-2 text-[clamp(1.35rem,2.2vw,1.75rem)] font-semibold leading-tight tracking-[-0.02em]">{current.title}</h3>
            <p className="mt-2 text-[1.02rem] leading-7 text-mist">{current.text}</p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={() => go(CHAPTER_IDS[Math.max(0, index - 1)])} disabled={!started || index === 0} className="hm-btn hm-btn-ghost disabled:opacity-35"><ArrowLeft size={16} aria-hidden /><span className="sr-only sm:not-sr-only">Précédent</span></button>
            <button type="button" onClick={() => (started ? go(CHAPTER_IDS[Math.min(CHAPTER_IDS.length - 1, index + 1)]) : start())} disabled={started && index === CHAPTER_IDS.length - 1} className="hm-btn hm-btn-light disabled:opacity-35">{started ? 'Suivant' : 'Commencer'}<ArrowRight size={16} aria-hidden /></button>
          </div>
        </div>

        {/* The window onto the application. */}
        <div className="mt-6 overflow-hidden rounded-[20px] bg-white shadow-[0_50px_120px_-40px_rgba(0,0,0,0.8)] ring-1 ring-white/15">
          <div aria-hidden className="flex h-10 items-center gap-3 border-b border-slate-200 bg-[#f6f5fb] px-4">
            <span className="flex gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" /><span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" /><span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" /></span>
            <span className="mx-auto min-w-0 max-w-md flex-1 truncate rounded-md bg-white px-3 py-1 text-center font-mono text-[11px] text-slate-500 ring-1 ring-slate-200">{ADDRESS[chapter]}</span>
            <span className="w-[42px]" />
          </div>
          <div ref={box} className="relative w-full bg-[#f7f8fc]" style={{ height: layout?.height ?? 640 }}>
            {near && layout && (
              <iframe
                ref={frame}
                src="/demo/simulation"
                title="Visite guidée de l’application Humely (démonstration, données fictives)"
                loading="lazy"
                className="absolute left-0 top-0 block border-0 bg-[#f7f8fc]"
                style={{ width: layout.logical, height: layout.height / layout.scale, transform: layout.scale === 1 ? undefined : `scale(${layout.scale})`, transformOrigin: 'top left' }}
              />
            )}
            {!started && (
              <div className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(70%_70%_at_50%_45%,rgba(16,14,43,0.55),rgba(16,14,43,0.82))] p-6 backdrop-blur-[3px]">
                <div className="max-w-md text-center">
                  <button type="button" onClick={start} className="group mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-rose-600 text-white shadow-[0_0_0_10px_rgba(225,29,72,0.25),0_20px_50px_-10px_rgba(225,29,72,0.7)] outline-none transition-transform hover:scale-105 focus-visible:ring-4 focus-visible:ring-white/70 motion-reduce:transition-none" aria-label="Commencer la visite guidée">
                    <Play size={30} aria-hidden className="translate-x-0.5 fill-white" />
                  </button>
                  <p className="mt-6 text-2xl font-semibold tracking-tight text-white">Commencer la visite</p>
                  <p className="mt-2 text-[15px] leading-6 text-white/75">Une campagne de bout en bout, à votre rythme. Vous cliquez, l’application répond.</p>
                  {!ready && near && <p role="status" className="mt-4 font-mono text-[11px] uppercase tracking-[0.14em] text-white/50">Chargement de l’application…</p>}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* The way on: always here, stronger once the tour is over. */}
        <div className={`mt-6 flex flex-col gap-5 rounded-[20px] px-6 py-6 transition-colors sm:flex-row sm:items-center sm:justify-between sm:px-8 motion-reduce:transition-none ${finished ? 'bg-rose-600' : 'bg-white/[0.06] ring-1 ring-white/10'}`}>
          <div>
            <p className="text-lg font-semibold leading-snug tracking-tight">{finished ? 'À vous de lancer la vôtre.' : 'Votre première campagne peut partir aujourd’hui.'}</p>
            <p className={`mt-1 text-[15px] leading-6 ${finished ? 'text-white/90' : 'text-mist'}`}>Comptez une trentaine de minutes, réglage de l’envoi compris. Quatorze jours d’essai, sans carte bancaire.</p>
          </div>
          <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row sm:items-center">
            {finished && <button type="button" onClick={restart} className="hm-btn hm-btn-ghost"><RotateCcw size={15} aria-hidden />Recommencer</button>}
            <Link href="/contact?sujet=devis" onClick={() => cta('quote')} className="hm-btn hm-btn-ghost">Demander un devis</Link>
            <Link href="/signup" onClick={() => cta('signup')} className={`hm-btn ${finished ? 'hm-btn-light' : 'hm-btn-rose'}`}>Essayer 14 jours <ArrowRight size={16} aria-hidden /></Link>
          </div>
        </div>
      </div>
    </section>
  );
}
