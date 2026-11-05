"use client";

import { ArrowLeft, ArrowRight, BadgeCheck, CircleHelp, Check, ExternalLink, Eye, Forward, Globe, KeyRound, Languages, Link2, Mail, Paperclip, Reply, ShieldAlert, Timer, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { UiDict } from '../../lib/learning-i18n';
import type { FlagType, RedFlag, TeachableMoment } from '../../lib/learning-types';
import { MailDocument, messageRects, type ClientRect } from './MailDocument';

type Props = {
  moment: TeachableMoment;
  ui: UiDict;
  explored: string[];
  onOpenFlag: (flagId: string) => void;
  onExploreFlag: (flagId: string) => void;
  /** Number of clues that must have been read before the person can move on. */
  required: number;
  onContinue: () => void;
  /** Start straight in the "done" state (e.g. coming back from the next step). */
  startDone?: boolean;
};

type Frame = { top: number; left: number; width: number; height: number; visible: boolean; animate: boolean; forId: string };

const READ_DELAY_MS = 1500;
const MAX_TOUR_CLUES = 6;
const PAD_X = 6;
const PAD_Y = 4;
const ICONS: Record<FlagType, LucideIcon> = {
  SENDER: Mail, DOMAIN: Globe, LINK: Link2, URGENCY: Timer, AUTHORITY: BadgeCheck, LANGUAGE: Languages,
  REQUEST: KeyRound, CONTEXT: CircleHelp, VISUAL: Eye, ATTACHMENT: Paperclip, DESTINATION: ExternalLink, SECURITY: ShieldAlert,
};
/** One colour per family of clue (globals.css, `.hm [data-clue]`), shared by the list and the frame on the message. The type is always written too. */
const CLUE_FAMILY: Record<FlagType, 'identity' | 'where' | 'pressure' | 'request'> = {
  SENDER: 'identity', DOMAIN: 'identity', AUTHORITY: 'identity',
  LINK: 'where', DESTINATION: 'where', ATTACHMENT: 'where', SECURITY: 'where',
  URGENCY: 'pressure',
  REQUEST: 'request', LANGUAGE: 'request', CONTEXT: 'request', VISUAL: 'request',
};
const AVATAR_TONES = ['bg-[#0f6cbd]', 'bg-[#5b3fd6]', 'bg-[#0b7285]', 'bg-[#b4235a]', 'bg-[#a4510b]', 'bg-[#2f6f3e]'];
const SENDER_ORDER: Partial<Record<FlagType, number>> = { SENDER: 0, DOMAIN: 1, AUTHORITY: 2 };
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const FOCUS = 'outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--hm-brand)';

/**
 * The tour stays short (the most important clues, never the author's raw notes) and follows the reading order of the
 * message, from the sender at the top down to the link: sender → subject → body → link → clues with no precise spot.
 */
export function tourFlagsOf(moment: TeachableMoment): RedFlag[] {
  const analysed = moment.redFlags.filter((f) => f.source === 'ANALYSIS');
  const chosen = (analysed.length > 0 ? analysed : moment.redFlags).slice(0, MAX_TOUR_CLUES);

  const bodyPosition = new Map<string, number>();
  let position = 0;
  let linkPosition = 1000;
  for (const paragraph of moment.scenario.body) {
    for (const segment of paragraph) {
      position += 1;
      if (segment.kind === 'mark') bodyPosition.set(segment.flagId, position);
      if (segment.kind === 'link' && linkPosition === 1000) linkPosition = position;
    }
  }
  const rank = (flag: RedFlag): number => {
    switch (flag.target.field) {
      case 'sender': return SENDER_ORDER[flag.type] ?? 3;
      case 'subject': return 10;
      case 'body': return 20 + (bodyPosition.get(flag.id) ?? 0);
      case 'link': return 20 + linkPosition + (flag.type === 'LINK' ? 0 : 0.5);
      default: return 5000;
    }
  };
  return chosen.map((flag, index) => ({ flag, index })).sort((a, b) => rank(a.flag) - rank(b.flag) || a.index - b.index).map((x) => x.flag);
}

const onlyLink = (paragraph: TeachableMoment['scenario']['body'][number]) => paragraph.length === 1 && paragraph[0].kind === 'link';
const asRect = (r: DOMRect): ClientRect => ({ top: r.top, bottom: r.bottom, left: r.left, right: r.right });

/**
 * "Humely Mail": a mail application whose list is the list of clues. Nothing in it pretends to be something else: there is no inbox, no
 * folder and no working mail action, because there are none. The left column holds the lesson (one clue open at a time, the others
 * one click away); the right column holds the message exactly as it was received (its own layout, colours and images, in an isolated
 * frame) with a frame around the part being explained, in the colour of the clue. When a message has no replayable HTML, its text is
 * shown instead. On a phone, the same panel becomes a sheet under the message, showing the current clue only.
 */
export function GuidedTour({ moment, ui, explored, onOpenFlag, onExploreFlag, required, onContinue, startDone = false }: Props) {
  const flags = tourFlagsOf(moment);
  const scenario = moment.scenario;
  const html = scenario.present ? scenario.html ?? null : null;
  const scroller = useRef<HTMLDivElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const mailFrame = useRef<HTMLIFrameElement>(null);
  const scrolledFor = useRef<string | null>(null);
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(startDone || flags.length === 0);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [tick, setTick] = useState(0);
  const active: RedFlag | null = !done ? (flags[index] ?? null) : null;

  // Which element carries which clue (several clues can share one).
  const domainFlag = flags.find((f) => f.type === 'DOMAIN' && f.target.field === 'sender');
  const email = scenario.senderEmail ?? '';
  const domain = scenario.senderDomain && email.toLowerCase().endsWith(scenario.senderDomain.toLowerCase()) ? scenario.senderDomain : null;
  const domainSpan = Boolean(domainFlag && domain);
  const senderIds = flags.filter((f) => f.target.field === 'sender' && !(domainSpan && f.id === domainFlag?.id)).map((f) => f.id);
  const subjectIds = flags.filter((f) => f.target.field === 'subject').map((f) => f.id);
  const linkIds = flags.filter((f) => f.target.field === 'link').map((f) => f.id);
  const is = (ids: string[]) => Boolean(active && ids.includes(active.id));
  /** The phrase of the message a clue is about: the server anchored it in the text, the page finds it again in the real layout. */
  const phraseOf = (flag: RedFlag): string | undefined => {
    if (flag.target.field !== 'body') return undefined;
    for (const paragraph of scenario.body) for (const segment of paragraph) if (segment.kind === 'mark' && segment.flagId === flag.id) return segment.text;
    return flag.target.text;
  };

  // Reading a clue (or moving on) counts as exploring it — nothing else is asked of the person.
  useEffect(() => {
    if (!active) return;
    onOpenFlag(active.id);
    const id = active.id;
    const timer = window.setTimeout(() => onExploreFlag(id), READ_DELAY_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id]);

  /** Everything on screen that a clue points at: the header's own elements, and the passage or the button inside the replayed message. */
  const clueRects = useCallback((flag: RedFlag): ClientRect[] => {
    const rects: ClientRect[] = [];
    for (const el of pane.current?.querySelectorAll<HTMLElement>(`[data-lx-targets~="${flag.id}"]`) ?? []) for (const r of Array.from(el.getClientRects())) rects.push(asRect(r));
    if (html) rects.push(...messageRects(mailFrame.current, { text: phraseOf(flag), link: flag.target.field === 'link' }));
    return rects;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html, scenario]);

  // Place the frame around what the clue points at. It glides when it was already visible. Measuring the DOM and storing
  // the result is exactly what a layout effect is for.
  useLayoutEffect(() => {
    const container = pane.current;
    if (!container || !active) {
      setFrame((f) => (f && f.visible ? { ...f, visible: false } : f));
      return;
    }
    const pr = container.getBoundingClientRect();
    const rects = clueRects(active);
    if (rects.length > 0) {
      const top = Math.min(...rects.map((r) => r.top));
      const left = Math.min(...rects.map((r) => r.left));
      const bottom = Math.max(...rects.map((r) => r.bottom));
      const right = Math.max(...rects.map((r) => r.right));
      setFrame((previous) => ({ top: top - pr.top - PAD_Y, left: left - pr.left - PAD_X, width: right - left + PAD_X * 2, height: bottom - top + PAD_Y * 2, visible: true, animate: Boolean(previous?.visible), forId: active.id }));
    } else {
      // A clue with no precise spot (e.g. the context): nothing to frame, the whole message stays readable.
      setFrame((f) => (f && f.visible ? { ...f, visible: false } : f));
    }
  }, [active, tick, clueRects]);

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

  // A new clue: bring what it points at into view, once — inside the reading pane on a large screen, above the sheet on a phone.
  useEffect(() => {
    scrolledFor.current = null;
  }, [active?.id]);
  useEffect(() => {
    if (!active || !frame?.visible || frame.forId !== active.id || scrolledFor.current === active.id) return;
    const container = pane.current;
    if (!container) return;
    scrolledFor.current = active.id;
    const y = container.getBoundingClientRect().top + frame.top;
    const behavior: ScrollBehavior = reduced() ? 'auto' : 'smooth';
    const big = window.matchMedia('(min-width: 1024px)').matches;
    if (big && scroller.current) {
      const box = scroller.current.getBoundingClientRect();
      scroller.current.scrollTo({ top: scroller.current.scrollTop + y - box.top - box.height * 0.3, behavior });
    } else if (!big) {
      window.scrollTo({ top: Math.max(0, window.scrollY + y - 110), behavior });
    }
  }, [active, frame]);

  const next = () => {
    if (!active) return;
    onExploreFlag(active.id);
    if (index >= flags.length - 1) setDone(true);
    else setIndex(index + 1);
  };
  const back = () => {
    if (done) {
      setDone(false);
      setIndex(flags.length - 1);
    } else if (index > 0) setIndex(index - 1);
  };
  const open = (position: number) => {
    setDone(false);
    setIndex(position);
  };

  const remaining = Math.max(0, required - flags.filter((f) => explored.includes(f.id)).length);
  const initial = (scenario.senderName || email || '?').trim().charAt(0).toUpperCase();
  const local = domainSpan && domain ? email.slice(0, email.length - domain.length) : email;
  const avatarTone = AVATAR_TONES[[...(scenario.senderName || email)].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % AVATAR_TONES.length];
  const framed = Boolean(frame?.visible && active);
  const sentOn = scenario.sentAt
    ? ui.clue.sentOn(new Intl.DateTimeFormat(moment.locale, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(scenario.sentAt)))
    : null;

  /** A piece of text of the header (or of the text replay): it fades while another clue is framed. A plain render function (not a component),
   * so the elements keep their identity and the CSS transitions can play. */
  const seg = (key: string | number, children: React.ReactNode, ids?: string[], extra = '') => (
    <span key={key} data-lx-targets={ids?.join(' ')} data-active={ids ? is(ids) : false} className={`lx-seg ${extra}`}>{children}</span>
  );

  const primary = `inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-(--lx-accent) px-4 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-40 ${FOCUS}`;
  const quiet = `inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-(--hm-muted) hover:bg-(--hm-hover) hover:text-(--hm-ink) ${FOCUS}`;

  return (
    <div
      data-clue={active ? CLUE_FAMILY[active.type] : undefined}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight' && !done) next();
        if (event.key === 'ArrowLeft') back();
      }}
      className="contents"
    >
      {/* The message: what the person really received. */}
      <div ref={scroller} tabIndex={0} role="region" aria-label={ui.simulatedMessage} className={`min-w-0 bg-(--hm-pane) lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:overflow-y-auto ${FOCUS} -outline-offset-2`}>
        <div aria-label={ui.mail.toolbar} role="group" className="z-20 flex min-h-12 flex-wrap items-center gap-1 border-b border-(--hm-line) bg-(--hm-surface) px-4 py-1 sm:px-8 lg:sticky lg:top-0">
          <button type="button" disabled title={ui.mail.readOnly} className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-sm text-(--hm-muted) opacity-60"><Reply size={16} aria-hidden />{ui.mail.reply}</button>
          <button type="button" disabled title={ui.mail.readOnly} className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-sm text-(--hm-muted) opacity-60"><Forward size={16} aria-hidden />{ui.mail.forward}</button>
          <span className="ml-auto text-xs text-(--hm-muted)">{ui.mail.readOnly}</span>
        </div>

        <div ref={pane} data-tour={framed ? 'on' : 'off'} role="article" aria-label={ui.simulatedMessage} className="relative mx-auto max-w-[860px] px-3 pb-[52dvh] pt-4 sm:px-6 sm:pt-6 lg:pb-16">
          <div className="rounded-t-lg border border-b-0 border-(--hm-line) bg-(--hm-surface) px-4 pb-4 pt-4 sm:px-6">
            {scenario.subject && (
              <h2 className="text-xl font-semibold leading-snug tracking-tight text-(--hm-ink) sm:text-[22px] sm:leading-8">
                {seg('subject', scenario.subject, subjectIds.length ? subjectIds : undefined)}
              </h2>
            )}

            {(scenario.senderName || email) && (
              <div className="mt-3 flex items-start gap-3">
                <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-base font-semibold text-white ${avatarTone}`}>{initial}</span>
                <div className="min-w-0 flex-1 text-sm leading-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <p className="font-semibold text-(--hm-ink)">{seg('name', scenario.senderName, senderIds.length ? senderIds : undefined)}</p>
                    {sentOn && <p className="text-xs text-(--hm-muted)">{sentOn}</p>}
                  </div>
                  {email && (
                    <p className="break-all text-[13px] text-(--hm-muted)">
                      {seg('local', local, senderIds.length ? senderIds : undefined)}
                      {domainSpan && domainFlag ? seg('domain', domain, [domainFlag.id, ...senderIds]) : null}
                    </p>
                  )}
                  <p className="text-[13px] text-(--hm-muted)">{ui.toYou}</p>
                </div>
              </div>
            )}
          </div>

          {html ? (
            <MailDocument html={html} title={ui.simulatedMessage} frameRef={mailFrame} onLayout={() => setTick((n) => n + 1)} />
          ) : (
            <div className="rounded-b-lg border border-(--hm-line) bg-(--hm-surface) px-4 py-5 text-[15px] leading-7 text-(--hm-ink) sm:px-6">
              {scenario.present ? (
                <div className="space-y-4">
                  {scenario.body.map((paragraph, i) => (
                    <p key={i}>
                      {paragraph.map((segment, j) => {
                        if (segment.kind === 'text') return seg(j, segment.text);
                        if (segment.kind === 'mark') return seg(j, segment.text, [segment.flagId], 'font-medium');
                        // Never navigable: the link of a simulation is shown, not followed.
                        if (onlyLink(paragraph)) return seg(j, segment.text, linkIds.length ? linkIds : undefined, 'inline-block rounded bg-(--hm-link) px-4 py-2 text-sm font-semibold leading-5 text-white');
                        return seg(j, segment.text, linkIds.length ? linkIds : undefined, 'font-medium text-(--hm-link) underline underline-offset-2');
                      })}
                    </p>
                  ))}
                </div>
              ) : (
                <p className="text-(--hm-muted)">{ui.noMessage}</p>
              )}
            </div>
          )}

          {/* The focus frame */}
          {frame && active && (
            <div
              aria-hidden
              data-animate={frame.animate}
              className="lx-frame pointer-events-none absolute z-10 rounded-md border-2 border-(--clue) bg-(--clue-soft)/30"
              style={{ top: frame.top, left: frame.left, width: frame.width, height: frame.height, opacity: frame.visible && frame.forId === active.id ? 1 : 0 }}
            >
              <span className="absolute -top-3 right-2 hidden items-center gap-1 rounded bg-(--clue) px-1.5 py-0.5 text-[11px] font-semibold leading-none text-(--clue-on) sm:flex">{index + 1} · {ui.flagType[active.type]}</span>
            </div>
          )}
        </div>
      </div>

      {/* The lesson: a large-screen column, a sheet under the message on a phone. */}
      <aside aria-label={ui.tourTitle} className="lx-bubble fixed inset-x-0 bottom-0 z-40 flex max-h-[55dvh] min-h-0 flex-col border-t border-(--hm-line) bg-(--hm-tint) pb-[env(safe-area-inset-bottom,0px)] lg:static lg:col-start-1 lg:row-start-2 lg:max-h-none lg:border-r lg:border-t-0">
        <div className="mx-4 mt-3 flex gap-1 lg:hidden" aria-hidden>
          {flags.map((flag, i) => <span key={flag.id} className={`h-1 flex-1 rounded-full ${done || i <= index ? 'bg-(--hm-brand)' : 'bg-(--hm-line)'}`} />)}
        </div>

        <ol className="min-h-0 flex-1 overflow-y-auto">
          {flags.map((flag, i) => {
            const Icon = ICONS[flag.type];
            const current = active?.id === flag.id;
            const seen = explored.includes(flag.id);
            const quote = flag.evidence ?? flag.target.text;
            return (
              <li key={flag.id} data-clue={CLUE_FAMILY[flag.type]} className={`border-b border-(--hm-line) ${current ? 'bg-(--hm-surface)' : 'hidden lg:block'}`}>
                <button type="button" aria-current={current ? 'step' : undefined} aria-expanded={current} onClick={() => open(i)} className={`flex min-h-14 w-full items-center gap-3 border-l-[3px] px-4 py-2.5 text-left ${current ? 'border-(--clue)' : 'border-transparent hover:bg-(--hm-hover)'} -outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--hm-brand)`}>
                  <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-(--clue-soft) text-(--clue-ink)"><Icon size={15} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-medium text-(--clue-ink)">{ui.flagType[flag.type]} · {ui.clueOf(i + 1, flags.length)}</span>
                    <span className={`block text-sm leading-5 text-(--hm-ink) ${current ? 'font-semibold' : ''}`}>{flag.label}</span>
                  </span>
                  {seen && <Check size={15} aria-label={ui.seenClue} className="shrink-0 text-(--hm-good)" />}
                </button>
                {current && (
                  <div aria-live="polite" className="space-y-3 border-l-[3px] border-(--clue) px-4 pb-4 pt-1 text-sm leading-6 text-(--hm-ink) max-lg:space-y-2 max-lg:text-[13.5px] max-lg:leading-5">
                    <section>
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-(--clue-ink)">{ui.clue.where}</h3>
                      <p><span className="font-medium">{ui.clue.fields[flag.target.field]}</span>{quote && flag.target.field !== 'none' ? <>{'\u00a0:\u00a0'}<span className="break-words">«{'\u00a0'}{quote}{'\u00a0'}»</span></> : null}</p>
                      {flag.target.field === 'none' && <p className="text-(--hm-muted)">{ui.clue.wholeMessage}</p>}
                    </section>
                    {(flag.explanation || flag.description) && (
                      <section>
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-(--clue-ink)">{ui.clue.why}</h3>
                        <p>{flag.explanation || flag.description}</p>
                        {flag.comparison && (
                          <dl className="mt-1.5 space-y-1 border-y border-(--hm-line) py-2 text-[13px]">
                            <div><dt className="text-(--hm-muted)">{ui.displayedAddress}</dt><dd className="break-all font-mono text-(--hm-ink)">{flag.comparison.actual}</dd></div>
                            <div><dt className="text-(--hm-muted)">{ui.expectedAddress}</dt><dd className="break-all font-mono text-(--hm-ink)">{flag.comparison.expected}</dd></div>
                          </dl>
                        )}
                      </section>
                    )}
                    {flag.risk && (
                      <section>
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-(--clue-ink)">{ui.clue.risk}</h3>
                        <p>{flag.risk}</p>
                      </section>
                    )}
                    {flag.recommendedBehavior && (
                      <section>
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-(--clue-ink)">{ui.clue.fix}</h3>
                        <p>{flag.recommendedBehavior}</p>
                      </section>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        {done ? (
          <div className="border-t border-(--hm-line) bg-(--hm-surface) p-4" aria-live="polite">
            <div className="flex items-start gap-3">
              <span className="lx-pop flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-(--hm-good) text-white">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path className="lx-draw" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-(--hm-ink)">{ui.tourDoneTitle}</h3>
                <p className="text-sm leading-5 text-(--hm-muted)">{ui.tourDoneText(flags.length)}</p>
                {remaining > 0 && <p className="mt-1 text-sm leading-5 text-(--hm-muted)">{ui.mustExplore(remaining)}</p>}
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between gap-2">
              <button type="button" onClick={() => open(0)} disabled={flags.length === 0} className={quiet}>{ui.resumeTour}</button>
              <button type="button" onClick={onContinue} disabled={remaining > 0} className={primary}>{ui.continue}<ArrowRight size={15} aria-hidden /></button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 border-t border-(--hm-line) bg-(--hm-surface) px-3 py-2">
            <button type="button" onClick={back} disabled={index === 0} className={`${quiet} disabled:invisible`}><ArrowLeft size={15} aria-hidden />{ui.back}</button>
            <button type="button" onClick={next} className={primary}>{index >= flags.length - 1 ? ui.finishTour : ui.next}<ArrowRight size={15} aria-hidden /></button>
          </div>
        )}
      </aside>
    </div>
  );
}

export { READ_DELAY_MS };
