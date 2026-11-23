"use client";

import { ArrowLeft, ArrowRight, Mail, Shield, ShieldAlert, Target } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { EmailHotspotItem, EmailHotspotZone } from '../../lib/course-content';
import { avatarColour, initialsOf } from '../../lib/inbox-mail';
import { Kicker } from './CourseItemView';
import { ClickOutcomeDemo } from './MailBriefing';
import { MailWindow } from './MailWindow';

// The same violet already used everywhere else in the studio's own item views (QuestionView's rings, the SLIDE
// gradient underline) — there is no org color available here the way the real post-simulation pages have one.
const ACCENT_STYLE = { '--lx-accent': '#7c3aed' } as CSSProperties;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

/** Places sender / subject / body zones into the usual mail layout: subject, then sender, then body, on a reading "sheet".
 * `renderZone` decides what each one looks like (a click-to-reveal line in `explore`, a measured target in `tour`) — the layout
 * itself never changes between the two modes, only the interaction on top of it. */
function MailBody({ zones, renderZone }: { zones: EmailHotspotZone[]; renderZone: (zone: EmailHotspotZone) => ReactNode }) {
  const senderZone = zones.find((z) => z.field === 'sender');
  const subjectZone = zones.find((z) => z.field === 'subject');
  const bodyZones = zones.filter((z) => z !== senderZone && z !== subjectZone);
  // The avatar colour comes from the sender's own text, never from what the exercise knows about it.
  const senderName = (senderZone?.text || '').replace(/<.*$/, '').trim();
  return (
    <article className="mx-auto w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05),0_12px_32px_-16px_rgba(15,23,42,0.18)] ring-1 ring-slate-200/80 dark:bg-slate-900 dark:ring-slate-700">
      <header className="border-b border-slate-100 px-5 pb-4 pt-5 dark:border-slate-800 sm:px-7">
        {subjectZone && (
          <div role="heading" aria-level={3} className="text-xl font-bold leading-snug tracking-tight text-slate-950 dark:text-white sm:text-[1.65rem]">
            {renderZone(subjectZone)}
          </div>
        )}
        {senderZone && (
          <div className={`flex items-start gap-3.5 ${subjectZone ? 'mt-4' : ''}`}>
            <span aria-hidden style={{ background: avatarColour(senderName || 'x').bg }} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-base font-semibold text-white shadow-sm">{initialsOf(senderName)}</span>
            <div className="min-w-0 flex-1 text-[15px] font-semibold text-slate-900 dark:text-slate-100">
              {renderZone(senderZone)}
              <p className="mt-0.5 text-[13px] font-normal text-slate-500 dark:text-slate-400">À : vous</p>
            </div>
          </div>
        )}
      </header>
      <div className="space-y-4 px-5 py-6 text-[15.5px] leading-[1.75] text-slate-800 dark:text-slate-200 sm:px-7">
        {bodyZones.map((zone) => <div key={zone.id}>{renderZone(zone)}</div>)}
      </div>
    </article>
  );
}

/** One zone in `explore` mode: before any click every clickable zone looks identical (only hover differs) —
 * styling by `suspicious` ahead of time would just hand the exercise's answer to whoever looks closely. */
function ExploreZone({ zone, revealed, missed, onReveal }: { zone: EmailHotspotZone; revealed: boolean; missed: boolean; onReveal: () => void }) {
  if (!zone.clickable) return <span className="whitespace-pre-wrap">{zone.text}</span>;
  // `missed`: an indicator the learner did not find, shown after they asked for the answer — styled apart from a found one.
  if (missed && !revealed) {
    return (
      <div>
        <div className="-mx-1 rounded-lg border border-dashed border-amber-400 bg-amber-50 px-1 py-1 text-amber-950 whitespace-pre-wrap dark:border-amber-500/50 dark:bg-amber-500/10 dark:text-amber-100">{zone.text}</div>
        <p className="lx-rise mt-1.5 flex items-start gap-1.5 px-1 text-xs font-normal leading-5 text-amber-800 dark:text-amber-300">
          <ShieldAlert size={13} className="mt-0.5 shrink-0" aria-hidden />
          <span><span className="font-semibold">Indice manqué{zone.label ? ` : ${zone.label}` : ''} — </span>{zone.explanation || 'Un indice à retenir.'}</span>
        </p>
      </div>
    );
  }
  const stateClass = !revealed
    ? 'hover:bg-violet-50/70 dark:hover:bg-violet-500/10'
    : zone.suspicious
      ? 'bg-emerald-50 text-emerald-900 ring-1 ring-emerald-300'
      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 ring-1 ring-slate-300 dark:ring-slate-700';
  return (
    <div>
      <button type="button" onClick={onReveal} aria-pressed={revealed} className={`-mx-1 w-[calc(100%+0.5rem)] rounded-lg px-1 py-1 text-left font-[inherit] outline-none transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-violet-400 whitespace-pre-wrap ${stateClass}`}>
        {zone.text}
      </button>
      {revealed && (
        <p className={`lx-rise mt-1.5 flex items-start gap-1.5 px-1 text-xs font-normal leading-5 ${zone.suspicious ? 'text-emerald-800' : 'text-slate-500 dark:text-slate-400'}`}>
          {zone.suspicious ? <ShieldAlert size={13} className="mt-0.5 shrink-0" aria-hidden /> : <Shield size={13} className="mt-0.5 shrink-0" aria-hidden />}
          <span><span className="font-semibold">{zone.suspicious ? 'Indice trouvé' : 'Pas un indice'}{zone.label ? ` : ${zone.label}` : ''} — </span>{zone.explanation || (zone.suspicious ? 'Un indice à retenir.' : 'Rien d’anormal ici.')}</span>
        </p>
      )}
    </div>
  );
}

/** `explore`: the fake message in Humely Mail, each zone clickable and revealing on the spot. Purely local state, nothing persisted
 * or scored. `immersive` (the learner player) gives the mailbox the whole window; the title and the instruction then sit above the
 * message, the count of indicators in the top bar and the "end the search" action in the toolbar. */
function EmailExploreView({ item, immersive }: { item: EmailHotspotItem; immersive: boolean }) {
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  // The learner can end the search at any time: the indicators not found yet are then shown, apart from the found ones.
  const [showMissed, setShowMissed] = useState(false);
  const reveal = (id: string) => setRevealed((s) => (s.has(id) ? s : new Set(s).add(id)));
  const totalSuspicious = item.zones.filter((z) => z.suspicious).length;
  const foundSuspicious = item.zones.filter((z) => z.suspicious && revealed.has(z.id)).length;
  const allFound = totalSuspicious > 0 && foundSuspicious === totalSuspicious;
  const title = item.title || 'Analysez ce message';
  const missedCount = totalSuspicious - foundSuspicious;

  const message = <MailBody zones={item.zones} renderZone={(zone) => <ExploreZone key={zone.id} zone={zone} revealed={revealed.has(zone.id)} missed={showMissed && zone.suspicious} onReveal={() => reveal(zone.id)} />} />;
  const status = totalSuspicious > 0 && (
    <p className="text-sm font-semibold text-slate-600 dark:text-slate-400" aria-live="polite">{foundSuspicious}/{totalSuspicious} indice{totalSuspicious > 1 ? 's' : ''} trouvé{foundSuspicious > 1 ? 's' : ''}{allFound ? ' : vous les avez tous repérés.' : showMissed ? ` · ${missedCount} manqué${missedCount > 1 ? 's' : ''}, signalé${missedCount > 1 ? 's' : ''} en orange.` : ''}</p>
  );
  const endSearch = totalSuspicious > 0 && !allFound && !showMissed && (
    <button type="button" onClick={() => setShowMissed(true)} className={immersive
      ? 'inline-flex min-h-9 items-center rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 text-[13px] font-semibold text-white shadow-sm shadow-violet-700/25 outline-none transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-1 motion-reduce:transition-none'
      : 'inline-flex min-h-9 items-center rounded-full border border-slate-200 px-4 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'}>J’ai terminé : voir les indices manqués</button>
  );
  const mission = { title: 'Votre mission', text: item.instruction || 'Cliquez sur les éléments de ce message qui vous semblent suspects.' };
  const briefing = {
    id: item.id,
    title,
    mission: mission.text,
    eyebrow: 'Mission : analyser un e-mail',
    steps: [
      { title: 'Lisez le message en entier', text: 'L’expéditeur, l’objet et chaque phrase comptent : un indice peut se cacher n’importe où.' },
      { title: 'Cliquez sur ce qui vous fait réagir', text: 'Chaque clic vous dit aussitôt si c’est un vrai indice, et pourquoi.' },
      { title: 'Tous les passages ne sont pas suspects', text: 'Un passage anodin vous explique pourquoi il est normal, et ne compte pas dans le compteur d’indices.' },
      { title: 'Révélez ce que vous avez manqué', text: 'Quand vous pensez avoir terminé, cliquez sur « J’ai terminé : voir les indices manqués » : ceux que vous n’avez pas trouvés s’affichent avec leur explication.' },
    ],
    aside: 'Rien n’est réellement envoyé. Vous pouvez passer à la suite à tout moment.',
    demo: <ClickOutcomeDemo />,
  };
  const listRow = { name: item.zones.find((z) => z.field === 'sender')?.text ?? '', subject: item.zones.find((z) => z.field === 'subject')?.text ?? '', preview: '' };

  if (immersive) {
    return (
      <div style={ACCENT_STYLE} className="h-full">
        <MailWindow immersive mission={mission} found={foundSuspicious} total={totalSuspicious} extra={endSearch} listRow={listRow.name || listRow.subject ? listRow : undefined} briefing={briefing}>
          <div className="mx-auto w-full max-w-3xl space-y-4 px-3 py-4 sm:px-6 sm:py-6">
            <div className="flex items-start gap-3 rounded-2xl bg-white px-4 py-3.5 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
              <span aria-hidden className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300"><Target size={16} /></span>
              <div className="min-w-0">
                <h2 className="text-[15px] font-bold text-slate-950 dark:text-white">{title}</h2>
                {item.instruction && <p className="mt-0.5 text-[13.5px] leading-6 text-slate-600 dark:text-slate-400">{item.instruction}</p>}
              </div>
            </div>
            {message}
            {status && <div className="pb-2">{status}</div>}
          </div>
        </MailWindow>
      </div>
    );
  }

  return (
    <div>
      <Kicker icon={Mail} label="Email à analyser" className="bg-sky-50 text-sky-700" />
      <h2 className="text-xl font-bold text-slate-950 dark:text-slate-100">{title}</h2>
      {item.instruction && <p className="mt-1.5 text-sm leading-6 text-slate-600 dark:text-slate-400">{item.instruction}</p>}
      <div className="mt-4" style={ACCENT_STYLE}>
        <MailWindow immersive={false} mission={mission}>
          <div className="px-3 py-5 sm:px-6 sm:py-7">{message}</div>
        </MailWindow>
      </div>
      {status && <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">{status}{endSearch}</div>}
    </div>
  );
}

type Box = { top: number; left: number; width: number; height: number };
type Frame = Box & { visible: boolean; animate: boolean };
type Bubble = { top: number; left: number; width: number; arrow: number | null; animate: boolean };

/** `tour`: the SAME message, now walked through one suspicious zone at a time — a focus frame glides to the zone,
 * an explanation bubble sits right under it with Back/Next, exactly the mechanics of the post-simulation guided
 * tour (GuidedTour.tsx), adapted to the simpler zone model (no sender/subject/body text segments, just whole
 * zones) and reusing the same global `lx-*` animation classes (globals.css) rather than duplicating them. */
function EmailTourView({ item }: { item: EmailHotspotItem }) {
  const clues = item.zones.filter((z) => z.suspicious);
  const pane = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(clues.length === 0);
  const [dx, setDx] = useState(20);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [reserve, setReserve] = useState(0);
  const [tick, setTick] = useState(0);
  const active = !done ? clues[index] ?? null : null;

  useLayoutEffect(() => {
    const container = pane.current;
    const card = bubbleRef.current;
    if (!container || !active || !card) {
      setFrame((f) => (f && f.visible ? { ...f, visible: false } : f));
      setBubble(null);
      return;
    }
    const el = container.querySelector<HTMLElement>(`[data-zone-id="${active.id}"]`);
    if (!el) {
      setFrame((f) => (f && f.visible ? { ...f, visible: false } : f));
      setBubble(null);
      return;
    }
    const pr = container.getBoundingClientRect();
    const width = Math.min(380, pr.width - 24);
    const r = el.getBoundingClientRect();
    const box: Box = { top: r.top - pr.top - 6, left: r.left - pr.left - 8, width: r.width + 16, height: r.height + 12 };
    setFrame((previous) => ({ ...box, visible: true, animate: Boolean(previous?.visible) }));
    const bubbleTop = box.top + box.height + 16;
    const bubbleLeft = clamp(box.left, 12, pr.width - width - 12);
    const arrow = clamp(box.left + Math.min(box.width / 2, 40) - bubbleLeft, 22, width - 34);
    setBubble((previous) => ({ top: bubbleTop, left: bubbleLeft, width, arrow, animate: Boolean(previous) }));
    const contentHeight = pr.height - Math.max(36, reserve);
    const needed = bubbleTop + card.offsetHeight + 28 - contentHeight;
    if (needed > reserve) setReserve(needed);
  }, [active, tick, reserve]);

  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    window.addEventListener('resize', bump);
    const observer = typeof ResizeObserver !== 'undefined' && pane.current ? new ResizeObserver(bump) : null;
    if (observer && pane.current) observer.observe(pane.current);
    void document.fonts?.ready.then(bump);
    return () => {
      window.removeEventListener('resize', bump);
      observer?.disconnect();
    };
  }, []);

  const next = () => {
    setDx(20);
    if (index >= clues.length - 1) setDone(true);
    else setIndex(index + 1);
  };
  const back = () => {
    setDx(-20);
    if (done) {
      setDone(false);
      setIndex(clues.length - 1);
    } else if (index > 0) setIndex(index - 1);
  };
  const replay = () => {
    setDx(-20);
    setIndex(0);
    setDone(false);
  };
  const progress = done ? 100 : ((index + 1) / clues.length) * 100;
  const buttonBase = 'inline-flex min-h-9 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--lx-accent)';

  const renderZone = (zone: EmailHotspotZone) => (
    <span data-zone-id={zone.id} data-active={zone.suspicious && active?.id === zone.id} className="lx-seg whitespace-pre-wrap">{zone.text}</span>
  );

  return (
    <div style={ACCENT_STYLE}>
      <Kicker icon={Mail} label="Analyse" className="bg-sky-50 text-sky-700" />
      <h2 className="text-xl font-bold text-slate-950 dark:text-slate-100">{item.title || 'Ce qui aurait dû vous alerter'}</h2>
      {item.instruction && <p className="mt-1.5 text-sm leading-6 text-slate-600 dark:text-slate-400">{item.instruction}</p>}

      {clues.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Aucun indice suspect défini pour ce message.</p>
      ) : (
        <div className="mt-4">
          <MailWindow immersive={false} mission={{ title: 'Analyse', text: item.instruction || 'Ce qui aurait dû vous alerter dans ce message.' }}>
            <div ref={pane} data-tour={done ? 'off' : 'on'} className="relative px-5 pt-7 sm:px-10 sm:pt-9" style={{ paddingBottom: Math.max(36, done ? 36 : reserve) }} role="article" aria-label="Message analysé">
              <MailBody zones={item.zones} renderZone={renderZone} />

              {done && (
                <div className="lx-shift mx-auto mt-10 max-w-2xl flex flex-col items-start gap-3 rounded-2xl bg-slate-50 dark:bg-slate-800 p-6 ring-1 ring-slate-200/70 dark:ring-slate-700 sm:p-7" style={{ ['--lx-dx' as string]: `${dx}px` }}>
                  <span className="lx-pop flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path className="lx-draw" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                  </span>
                  <div aria-live="polite">
                    <h3 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">Analyse terminée</h3>
                    <p className="mt-1 text-[15px] leading-7 text-slate-500 dark:text-slate-400">Vous avez parcouru {clues.length} indice{clues.length > 1 ? 's' : ''} qui aurai{clues.length > 1 ? 'en' : ''}t dû vous alerter.</p>
                  </div>
                  <button type="button" onClick={replay} className={`${buttonBase} bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 ring-1 ring-slate-200 dark:ring-slate-700 hover:text-slate-900 dark:hover:text-slate-100`}>Revoir l’analyse</button>
                </div>
              )}

              {frame && active && (
                <div
                  aria-hidden
                  data-animate={frame.animate}
                  className="lx-frame pointer-events-none absolute z-10 rounded-xl border-2 border-(--lx-accent) bg-(--lx-accent)/[0.05] shadow-[0_0_0_6px_color-mix(in_srgb,var(--lx-accent)_14%,transparent)]"
                  style={{ top: frame.top, left: frame.left, width: frame.width, height: frame.height, opacity: frame.visible ? 1 : 0 }}
                >
                  <span className="absolute -top-3.5 left-3 flex items-center gap-1.5 rounded-full bg-(--lx-accent) px-2.5 py-1 text-[11px] font-semibold leading-none text-white shadow-sm">
                    <span className="tabular-nums">{index + 1}</span><span className="h-2.5 w-px bg-white/40 dark:bg-slate-900" />{active.label || 'Indice'}
                  </span>
                </div>
              )}

              {!done && active && (
                <div
                  ref={bubbleRef}
                  role="group"
                  aria-label={`Indice ${index + 1} sur ${clues.length}`}
                  data-animate={bubble?.animate ?? false}
                  className="lx-bubble absolute z-20 rounded-2xl bg-white dark:bg-slate-900 shadow-[0_2px_6px_rgba(15,23,42,0.06),0_24px_60px_-12px_rgba(15,23,42,0.32)] ring-1 ring-slate-200 dark:ring-slate-700"
                  style={{ top: bubble?.top ?? 0, left: bubble?.left ?? 0, width: bubble?.width ?? 340, opacity: bubble ? 1 : 0 }}
                >
                  {bubble?.arrow != null && <span aria-hidden className="lx-bubble-arrow absolute -top-1.5 h-3 w-3 rotate-45 rounded-tl-[3px] border-l border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" style={{ left: bubble.arrow }} />}
                  <div key={active.id} style={{ ['--lx-dx' as string]: `${dx}px` }} className="lx-shift space-y-2.5 px-5 pb-1 pt-5" aria-live="polite">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2.5">
                        <span className="lx-pop flex h-9 w-9 items-center justify-center rounded-xl bg-(--lx-accent)/10 text-(--lx-accent)"><ShieldAlert size={18} aria-hidden /></span>
                        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">{active.label || 'Indice'}</span>
                      </span>
                      <span className="text-xs font-semibold tabular-nums text-slate-400 dark:text-slate-500">{index + 1} / {clues.length}</span>
                    </div>
                    <p className="text-[14px] leading-6 text-slate-600 dark:text-slate-400">{active.explanation || 'Un indice à retenir.'}</p>
                  </div>
                  <div className="mx-5 mt-3 h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuemin={0} aria-valuemax={clues.length} aria-valuenow={index + 1} aria-label={`Indice ${index + 1} sur ${clues.length}`}>
                    <div className="h-full rounded-full bg-(--lx-accent) transition-[width] duration-700 ease-(--lx-ease) motion-reduce:transition-none" style={{ width: `${progress}%` }} />
                  </div>
                  <div className="flex items-center justify-between gap-3 px-3 py-3">
                    <button type="button" onClick={back} disabled={index === 0} className={`${buttonBase} px-3 text-slate-500 dark:text-slate-400 transition-colors hover:text-slate-800 dark:hover:text-slate-200 disabled:pointer-events-none disabled:opacity-0`}><ArrowLeft size={15} aria-hidden />Précédent</button>
                    <button type="button" onClick={next} className={`${buttonBase} bg-(--lx-accent) text-white shadow-sm transition-[filter,transform] hover:brightness-95 active:scale-[0.98] motion-reduce:transition-none`}>{index >= clues.length - 1 ? 'Terminer' : 'Suivant'}<ArrowRight size={15} aria-hidden /></button>
                  </div>
                </div>
              )}
            </div>
          </MailWindow>
        </div>
      )}
    </div>
  );
}

export function EmailHotspotView({ item, immersive = false }: { item: EmailHotspotItem; immersive?: boolean }) {
  // Only the explore mode owns the whole window; the guided tour keeps its place in the course card.
  return item.mode === 'tour' ? <EmailTourView item={item} /> : <EmailExploreView item={item} immersive={immersive} />;
}
