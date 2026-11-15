"use client";

import { ArrowLeft, ArrowRight, BadgeCheck, ChevronDown, CircleHelp, Check, CircleCheck, ExternalLink, Eye, Forward, Globe, KeyRound, Languages, Link2, Mail, Paperclip, Reply, ShieldAlert, Timer, X, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { UiDict } from '../../lib/learning-i18n';
import type { FlagType, RedFlag, TeachableMoment } from '../../lib/learning-types';
import { BUBBLE_GAP, placeBubble, scrollTarget, type Placement } from '../../lib/bubble-placement';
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

type Frame = { top: number; left: number; width: number; height: number; visible: boolean; animate: boolean; forId: string; bubble: Placement; /** The band across the message behind the framed passage: it leads the eye from the passage to the bubble beside it. */ band: { left: number; width: number }; /** The clue is about the message as a whole: the frame goes around all of it, without a tint. */ whole: boolean };

const READ_DELAY_MS = 1500;
const MAX_TOUR_CLUES = 6;
const PAD_X = 7;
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
/** The three headings of a clue: readable (13 px, sentence case, in the colour of the clue), not tiny capitals. */
const SECTION_TITLE = 'text-[13px] font-semibold text-(--clue-ink)';
function ClueIcon({ type }: { type: FlagType }) {
  const Icon = ICONS[type];
  return <Icon aria-hidden size={16} />;
}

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
  const card = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const mailFrame = useRef<HTMLIFrameElement>(null);
  const scrolledFor = useRef<string | null>(null);
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(startDone || flags.length === 0);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [tick, setTick] = useState(0);
  /** The message's place in the reading pane, for the bubble of the end of the tour (it has no clue to sit beside). */
  const [geo, setGeo] = useState<{ rail: boolean; cardTop: number; cardRight: number } | null>(null);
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

  // Place the frame around what the clue points at, and the number marker on a corner of it where it covers no text. It glides when it was
  // already visible. Measuring the DOM and storing the result is exactly what a layout effect is for.
  useLayoutEffect(() => {
    const container = pane.current;
    if (!container || !active) {
      setFrame((f) => (f && f.visible ? { ...f, visible: false } : f));
      return;
    }
    const pr = container.getBoundingClientRect();
    let rects = clueRects(active);
    // A clue with no precise spot (the context, the whole tone of the message): the frame goes around the whole message.
    const whole = rects.length === 0;
    if (whole && card.current) rects = [asRect(card.current.getBoundingClientRect())];
    if (rects.length === 0) {
      setFrame((f) => (f && f.visible ? { ...f, visible: false } : f));
      return;
    }
    const padX = whole ? 0 : PAD_X;
    const padY = whole ? 0 : PAD_Y;
    const top = Math.min(...rects.map((r) => r.top)) - pr.top - padY;
    const left = Math.min(...rects.map((r) => r.left)) - pr.left - padX;
    const bottom = Math.max(...rects.map((r) => r.bottom)) - pr.top + padY;
    const right = Math.max(...rects.map((r) => r.right)) - pr.left + padX;
    const cr = card.current?.getBoundingClientRect();
    const rail = window.matchMedia('(min-width: 1024px)').matches;
    const cardBox = cr ? { left: cr.left - pr.left, width: cr.width } : { left: 0, width: pr.width };
    // The band leads the eye from the passage to the bubble: it runs across the message, and on to the bubble when that is beside it.
    const first = [...rects].sort((a, b) => a.top - b.top || a.left - b.left)[0];
    const anchorY = whole ? top + 16 : (first.top + first.bottom) / 2 - pr.top;
    const bubble = placeBubble({ frame: { top, left, right, bottom }, anchorY, pane: { width: pr.width }, card: { right: cardBox.left + cardBox.width }, rail });
    const band = { left: cardBox.left, width: cardBox.width + (bubble.side === 'right' ? BUBBLE_GAP : 0) };
    setFrame((previous) => ({ top, left, width: right - left, height: bottom - top, visible: true, animate: Boolean(previous?.visible), forId: active.id, bubble, band, whole }));
  }, [active, tick, clueRects]);

  useLayoutEffect(() => {
    const container = pane.current;
    const cr = card.current?.getBoundingClientRect();
    if (!container || !cr) return;
    const pr = container.getBoundingClientRect();
    const rail = window.matchMedia('(min-width: 1024px)').matches;
    setGeo((g) => (g && g.rail === rail && g.cardTop === cr.top - pr.top && g.cardRight === cr.right - pr.left ? g : { rail, cardTop: cr.top - pr.top, cardRight: cr.right - pr.left }));
  }, [tick, done]);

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

  // A new clue: bring what it points at into view, once — high enough in the reading pane that the bubble beside it is in view too. At the end
  // of the tour, back to the top, where the closing bubble is.
  useEffect(() => {
    scrolledFor.current = null;
  }, [active?.id]);
  useEffect(() => {
    if (!active || !frame?.visible || frame.forId !== active.id || scrolledFor.current === active.id) return;
    const container = pane.current;
    const bubble = bubbleRef.current;
    if (!container || !bubble) return;
    scrolledFor.current = active.id;
    const behavior: ScrollBehavior = reduced() ? 'auto' : 'smooth';
    const big = window.matchMedia('(min-width: 1024px)').matches;
    const bubbleHeight = bubble.offsetHeight;
    if (big && scroller.current) {
      // Inside the reading pane: bring the clue and its whole bubble into view, moving as little as possible.
      const box = scroller.current.getBoundingClientRect();
      const origin = container.getBoundingClientRect().top - box.top + scroller.current.scrollTop; // the pane's top, in the scroller's content
      const target = scrollTarget({
        scroll: scroller.current.scrollTop, view: scroller.current.clientHeight,
        clue: { top: origin + frame.top, bottom: origin + frame.top + frame.height }, bubble: { top: origin + frame.bubble.top, bottom: origin + frame.bubble.top + bubbleHeight },
        // The sticky toolbar of the message covers the top of the pane: the clue and its bubble are scrolled below it.
        marginTop: 64, marginBottom: 16,
      });
      if (Math.abs(target - scroller.current.scrollTop) > 1) scroller.current.scrollTo({ top: target, behavior });
    } else if (!big) {
      // On a phone the page scrolls, under a sticky bar (52 px).
      const origin = container.getBoundingClientRect().top + window.scrollY;
      const target = scrollTarget({
        scroll: window.scrollY, view: window.innerHeight,
        clue: { top: origin + frame.top, bottom: origin + frame.top + frame.height }, bubble: { top: origin + frame.bubble.top, bottom: origin + frame.bubble.top + bubbleHeight },
        marginTop: 64, marginBottom: 16,
      });
      if (Math.abs(target - window.scrollY) > 1) window.scrollTo({ top: target, behavior });
    }
  }, [active, frame]);
  useEffect(() => {
    if (!done) return;
    const behavior: ScrollBehavior = reduced() ? 'auto' : 'smooth';
    scroller.current?.scrollTo({ top: 0, behavior });
    window.scrollTo({ top: 0, behavior });
  }, [done]);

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
      <div ref={scroller} tabIndex={0} role="region" aria-label={ui.simulatedMessage} className={`min-h-0 min-w-0 flex-1 bg-(--hm-pane) lg:overflow-y-auto ${FOCUS} -outline-offset-2`}>
        <div aria-label={ui.mail.toolbar} role="group" className="relative z-40 flex min-h-12 flex-wrap items-center gap-1 border-b border-(--hm-line) bg-(--hm-surface) px-4 py-1 sm:px-8 lg:sticky lg:top-0">
          <button type="button" disabled title={ui.mail.readOnly} className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-sm text-(--hm-muted) opacity-60"><Reply size={16} aria-hidden />{ui.mail.reply}</button>
          <button type="button" disabled title={ui.mail.readOnly} className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-sm text-(--hm-muted) opacity-60"><Forward size={16} aria-hidden />{ui.mail.forward}</button>
          <span className="ml-auto text-xs text-(--hm-muted)">{ui.mail.readOnly}</span>
        </div>

        <div ref={pane} data-tour={framed ? 'on' : 'off'} role="article" aria-label={ui.simulatedMessage} className="relative mx-auto max-w-[1320px] px-3 pb-[34rem] pt-4 sm:px-6 sm:pt-6 lg:pb-6">
          {/* The end of the tour: the same bubble, beside the message on a wide screen, above it otherwise. */}
          {done && (
            <div
              className={`lx-bubble ${geo?.rail ? 'absolute z-30' : 'mx-auto mb-4 max-w-[860px]'}`}
              style={geo?.rail ? { top: Math.max(8, geo.cardTop), left: geo.cardRight + BUBBLE_GAP, width: 384 } : undefined}
            >
              <div className="rounded-2xl border border-(--hm-line) bg-(--hm-surface) shadow-[0_18px_40px_-18px_rgb(15_23_42/0.35)]">
                <div aria-live="polite" className="p-5 sm:p-6">
                  <div className="flex items-start gap-3">
                    <span className="lx-pop flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-(--hm-good) text-white">
                      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path className="lx-draw" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-lg font-semibold leading-7 text-(--hm-ink)">{ui.tourDoneTitle}</h3>
                      <p className="text-[15px] leading-6 text-(--hm-muted)">{ui.tourDoneText(flags.length)}</p>
                      {remaining > 0 && <p className="mt-1 text-[15px] leading-6 text-(--hm-muted)">{ui.mustExplore(remaining)}</p>}
                    </div>
                  </div>
                  <h3 className="mt-5 text-[13px] font-semibold text-(--hm-ink)">{ui.clue.recap}</h3>
                  <ol className="mt-2 divide-y divide-(--hm-line) border-y border-(--hm-line)">
                    {flags.map((flag, i) => (
                      <li key={flag.id} data-clue={CLUE_FAMILY[flag.type]}>
                        <button type="button" onClick={() => open(i)} className={`flex min-h-12 w-full items-center gap-3 py-2 text-left hover:bg-(--hm-hover) ${FOCUS}`}>
                          <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-(--clue-soft) text-xs font-semibold tabular-nums text-(--clue-ink)">{i + 1}</span>
                          <span className="min-w-0 flex-1 text-sm leading-5 text-(--hm-ink)">{flag.label}</span>
                          {explored.includes(flag.id) && <Check size={15} aria-label={ui.seenClue} className="shrink-0 text-(--hm-good)" />}
                        </button>
                      </li>
                    ))}
                  </ol>
                  <div className="mt-4 flex items-center justify-between gap-2">
                    <button type="button" onClick={() => open(0)} disabled={flags.length === 0} className={quiet}>{ui.resumeTour}</button>
                    <button type="button" onClick={onContinue} disabled={remaining > 0} className={primary}>{ui.continue}<ArrowRight size={15} aria-hidden /></button>
                  </div>
                </div>
              </div>
            </div>
          )}
          <div ref={card} className="mx-auto max-w-[860px] lg:mx-0 lg:w-[calc(100%-26rem)] lg:max-w-[820px]">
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

          </div>

          {/* The focus frame, and the band that leads the eye to the bubble beside it */}
          {frame && active && (
            <>
              {!frame.whole && (
                <div
                  aria-hidden
                  data-animate={frame.animate}
                  className="lx-frame pointer-events-none absolute z-[5] bg-(--clue-wash) mix-blend-multiply"
                  style={{ top: frame.top, left: frame.band.left, width: frame.band.width, height: frame.height, opacity: frame.visible && frame.forId === active.id ? 1 : 0 }}
                />
              )}
              <div
                aria-hidden
                data-animate={frame.animate}
                className={`lx-frame pointer-events-none absolute z-10 border-2 border-(--clue) ${frame.whole ? 'rounded-lg' : 'rounded-md'}`}
                style={{ top: frame.top, left: frame.left, width: frame.width, height: frame.height, opacity: frame.visible && frame.forId === active.id ? 1 : 0 }}
              />

              {/* The explanation: a bubble next to the clue. One clue at a time — why it is suspicious, the right reflex; the risk is one tap further. */}
              {frame.forId === active.id && (
                <div
                  ref={bubbleRef}
                  role="group"
                  aria-label={`${ui.clueOf(index + 1, flags.length)} : ${active.label}`}
                  data-animate={frame.animate}
                  data-side={frame.bubble.side}
                  className="lx-bubble absolute z-30"
                  style={{ top: frame.bubble.top, left: frame.bubble.left, width: frame.bubble.width }}
                >
                  <div className="relative rounded-2xl border border-(--hm-line) bg-(--hm-surface) shadow-[0_18px_40px_-18px_rgb(15_23_42/0.35)]">
                    {frame.bubble.side !== 'over' && (
                      <span
                        aria-hidden
                        className={`lx-bubble-arrow absolute size-3.5 rotate-45 bg-(--hm-surface) ${frame.bubble.side === 'right' ? 'border-b border-l border-(--hm-line)' : 'border-l border-t border-(--hm-line)'}`}
                        style={frame.bubble.side === 'right' ? { left: -8, top: frame.bubble.arrow - 7 } : { top: -8, left: frame.bubble.arrow - 7 }}
                      />
                    )}
                    <div key={active.id} aria-live="polite" className="lx-rise px-5 pb-1 pt-5 sm:px-6 sm:pt-6">
                      <p className="flex items-center justify-between gap-3 text-[13px]">
                        <span className="flex items-center gap-2 font-semibold text-(--clue-ink)"><ClueIcon type={active.type} />{ui.flagType[active.type]}</span>
                        <span className="tabular-nums text-(--hm-muted)">{ui.clueOf(index + 1, flags.length)}</span>
                      </p>
                      <h2 className="mt-3 text-balance text-xl font-semibold leading-7 tracking-tight text-(--hm-ink)">{active.label}</h2>

                      {active.target.field === 'none' && <p className="mt-4 text-[15px] leading-6 text-(--hm-muted)">{ui.clue.wholeMessage}</p>}

                      {(active.explanation || active.description) && (
                        <section className="mt-5">
                          <h3 className={SECTION_TITLE}>{ui.clue.why}</h3>
                          <p className="mt-2 text-[15px] leading-6 text-(--hm-ink)">{active.explanation || active.description}</p>
                          {active.comparison && (
                            <dl className="mt-4 grid grid-cols-2 divide-x divide-(--hm-line) overflow-hidden rounded-xl border border-(--hm-line) text-sm">
                              <div className="flex items-start gap-2 px-3 py-2.5">
                                <X aria-hidden size={16} strokeWidth={2.6} className="mt-0.5 shrink-0 text-[#b42318] dark:text-[#f87171]" />
                                <div className="min-w-0"><dt className="text-xs text-(--hm-muted)">{ui.displayedAddress}</dt><dd className="break-all font-mono text-[13px] font-medium text-(--hm-ink)">{active.comparison.actual}</dd></div>
                              </div>
                              <div className="flex items-start gap-2 px-3 py-2.5">
                                <Check aria-hidden size={16} strokeWidth={2.6} className="mt-0.5 shrink-0 text-(--hm-good)" />
                                <div className="min-w-0"><dt className="text-xs text-(--hm-muted)">{ui.expectedAddress}</dt><dd className="break-all font-mono text-[13px] font-medium text-(--hm-ink)">{active.comparison.expected}</dd></div>
                              </div>
                            </dl>
                          )}
                        </section>
                      )}

                      {active.recommendedBehavior && (
                        <section className="mt-5 rounded-xl bg-(--clue-soft) p-4">
                          <h3 className={`${SECTION_TITLE} flex items-center gap-1.5`}><CircleCheck aria-hidden size={16} />{ui.clue.fix}</h3>
                          <p className="mt-1.5 text-[15px] font-medium leading-6 text-(--hm-ink)">{active.recommendedBehavior}</p>
                        </section>
                      )}

                      {active.risk && (
                        <details className="group mt-2">
                          <summary className={`flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-(--hm-muted) hover:text-(--hm-ink) [&::-webkit-details-marker]:hidden ${FOCUS}`}>
                            <ChevronDown aria-hidden size={16} className="transition-transform group-open:rotate-180 motion-reduce:transition-none" />{ui.clue.risk}
                          </summary>
                          <p className="pb-2 pl-[22px] text-[15px] leading-6 text-(--hm-ink)">{active.risk}</p>
                        </details>
                      )}
                    </div>

                    <div className="mx-5 mt-3 border-t border-(--hm-line) pb-4 pt-3 sm:mx-6">
                      <ol className="flex items-center justify-center">
                        {flags.map((flag, i) => {
                          const current = i === index;
                          const seen = explored.includes(flag.id);
                          return (
                            <li key={flag.id} data-clue={CLUE_FAMILY[flag.type]}>
                              <button
                                type="button"
                                onClick={() => open(i)}
                                aria-current={current ? 'step' : undefined}
                                aria-label={`${ui.clueOf(i + 1, flags.length)} : ${flag.label}${seen ? ` (${ui.clue.seenAria})` : ''}`}
                                title={flag.label}
                                className={`group/dot grid h-8 place-items-center rounded-full ${current ? 'w-8' : 'w-6'} ${FOCUS}`}
                              >
                                <span className={`block rounded-full transition-all motion-reduce:transition-none ${current ? 'h-2 w-6 bg-(--clue)' : seen ? 'size-2 bg-(--clue)/55 group-hover/dot:bg-(--clue)' : 'size-2 bg-(--hm-line) group-hover/dot:bg-(--hm-muted)'}`} />
                              </button>
                            </li>
                          );
                        })}
                      </ol>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <button type="button" onClick={back} disabled={index === 0} className={`${quiet} disabled:invisible`}><ArrowLeft size={15} aria-hidden />{ui.back}</button>
                        <button type="button" onClick={next} className={`${primary} whitespace-nowrap`}>{index >= flags.length - 1 ? ui.finishTour : ui.next}<ArrowRight size={15} aria-hidden /></button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

        </div>
      </div>
    </div>
  );
}

export { READ_DELAY_MS };
