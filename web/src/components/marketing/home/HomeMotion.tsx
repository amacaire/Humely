'use client';

import { useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { revealBasics, watchHeight } from './motion-basics';

/**
 * The homepage's motion system. Renders nothing: the page is fully server-rendered and readable without it.
 *
 * Rules it follows:
 * - transform, opacity and clip-path only (no layout-affecting property is ever tweened);
 * - everything is created inside one gsap.matchMedia(), so leaving the page, resizing across the breakpoint or
 *   switching prefers-reduced-motion reverts every tween, ScrollTrigger and SplitText it made;
 * - reduced motion: nothing moves, the page is shown in its final state;
 * - below 1024 px: reveals only (no pin, no parallax, no scrubbed scene);
 * - reveals play once, so scrolling back up never re-hides content already read.
 *
 * The hero's first frame is hidden by CSS while `<html data-hm="pending">` (set by an inline script before paint) so
 * the intro never flashes; a CSS failsafe reveals it after 2.5 s if this script never runs.
 */

const EASE = 'expo.out';

export function HomeMotion() {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger, SplitText);
    const html = document.documentElement;
    const lateStart = performance.now() > 2400; // the CSS failsafe has already shown the hero: do not hide it again
    const mm = gsap.matchMedia();

    mm.add(
      { motion: '(prefers-reduced-motion: no-preference)', desktop: '(min-width: 1024px)', always: 'all' },
      (context) => {
        const { motion, desktop } = context.conditions as { motion: boolean; desktop: boolean };
        // The loop diagram is framed tighter on narrow screens (its side labels turn vertical there, see home.css).
        document.querySelector('[data-lp-svg]')?.setAttribute('viewBox', desktop ? '-150 0 940 660' : '-10 -14 660 676');
        html.dataset.hm = motion ? 'running' : 'off';
        if (!motion) return;

        const q = <T extends Element = HTMLElement>(sel: string) => gsap.utils.toArray<T>(sel);
        const cleanups: Array<() => void> = [];

        /* ---------- Hero intro ---------- */
        const intro = gsap.timeline({ defaults: { ease: EASE } });
        const title = document.querySelector<HTMLElement>('[data-hero-title]');
        if (!lateStart) {
          intro.from('[data-hero-in="eyebrow"]', { autoAlpha: 0, y: 14, duration: 0.8 }, 0.05);
          if (title) {
            const split = SplitText.create(title, { type: 'lines', mask: 'lines', linesClass: 'hm-line' });
            gsap.set(title, { autoAlpha: 1 });
            // Back to plain text once revealed: the title then wraps naturally on resize and reads as one sentence.
            intro.from(split.lines, { yPercent: 105, duration: 1.15, stagger: 0.09, onComplete: () => split.revert() }, 0.12);
          }
          intro
            .from('[data-hero-in="copy"]', { autoAlpha: 0, y: 18, duration: 0.9 }, 0.55)
            .from('[data-hero-in="cta"] > *', { autoAlpha: 0, y: 16, duration: 0.8, stagger: 0.07 }, 0.68)
            .from('[data-hero-in="meta"]', { autoAlpha: 0, duration: 0.8 }, 0.85)
            .from('[data-hero-in="stage-main"]', { autoAlpha: 0, y: 110, rotateX: desktop ? 26 : 0, duration: 1.5, ease: 'power4.out' }, 0.45)
            .from('[data-hero-in="stage-left"]', { autoAlpha: 0, x: desktop ? 80 : 0, y: 60, duration: 1.4, ease: 'power3.out' }, 0.8)
            .from('[data-hero-in="stage-right"]', { autoAlpha: 0, x: desktop ? -80 : 0, y: 60, duration: 1.4, ease: 'power3.out' }, 0.9)
            .from('[data-hero-in="orbit"]', { autoAlpha: 0, scale: 0.92, duration: 2, ease: 'power2.out' }, 0.2)
            .from('[data-hero-in="index"] > *', { autoAlpha: 0, y: 20, duration: 0.9, stagger: 0.08 }, 1.05);
        }
        if (!lateStart) intro.from('[data-site-header] [data-header-in]', { autoAlpha: 0, y: -8, duration: 0.8, stagger: 0.05 }, 0.1);

        /* Hero on scroll: the tilted dashboard settles flat, the two side windows drift apart (desktop only). */
        if (desktop) {
          gsap.fromTo('[data-stage-tilt]', { rotateX: 16, y: -12, scale: 0.93, transformOrigin: '50% 0%' }, {
            rotateX: 0, y: 0, scale: 1, ease: 'none', immediateRender: true,
            scrollTrigger: { trigger: '[data-hero]', start: 'top top', end: 'bottom 35%', scrub: 0.6 },
          });
          gsap.to('[data-stage-side="left"]', { xPercent: -10, yPercent: -6, ease: 'none', scrollTrigger: { trigger: '[data-hero]', start: 'top top', end: 'bottom top', scrub: 0.6 } });
          gsap.to('[data-stage-side="right"]', { xPercent: 10, yPercent: -14, ease: 'none', scrollTrigger: { trigger: '[data-hero]', start: 'top top', end: 'bottom top', scrub: 0.6 } });
          gsap.to('[data-hero-in="orbit"]', { yPercent: 18, rotate: 8, ease: 'none', scrollTrigger: { trigger: '[data-hero]', start: 'top top', end: 'bottom top', scrub: 1 } });
        }

        revealBasics(desktop);

        /* ---------- The journey: a camera travels across one desk of four screens ---------- */
        const journey = document.querySelector<HTMLElement>('[data-journey]');
        const desk = document.querySelector<HTMLElement>('[data-j-desk]');
        const stage = document.querySelector<HTMLElement>('[data-j-stage]');
        if (journey && desk && stage && desktop) {
          const scenes = q<HTMLElement>('[data-scene]');
          type Box = { x: number; y: number; w: number; h: number };
          const box = (el: HTMLElement): Box => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
          const union = (a: Box, b: Box): Box => { const x = Math.min(a.x, b.x); const y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; };
          const fit = (b: Box, pad: number) => {
            const W = stage.clientWidth; const H = stage.clientHeight;
            const s = Math.min((W * pad) / b.w, (H * pad) / b.h, 1.05);
            return { x: W / 2 - (b.x + b.w / 2) * s, y: H / 2 - (b.y + b.h / 2) * s + 16, scale: s };
          };
          // Function-based values: recomputed on every ScrollTrigger refresh (resize), so the camera always frames the screen.
          const cam = (i: number, k: 'x' | 'y' | 'scale') => () => fit(box(scenes[i]), 0.86)[k];
          const wide = (i: number, k: 'x' | 'y' | 'scale') => () => fit(union(box(scenes[i]), box(scenes[i + 1])), 0.96)[k];
          const at = (i: number) => ({ x: cam(i, 'x'), y: cam(i, 'y'), scale: cam(i, 'scale') });
          const pull = (i: number) => ({ x: wide(i, 'x'), y: wide(i, 'y'), scale: wide(i, 'scale') });
          const chips = q<HTMLElement>('[data-j-chip]');
          const threads = q<SVGPathElement>('[data-j-thread]');
          const pt = (el: HTMLElement, key: 'from' | 'to') => (el.dataset[key] ?? '0,0').split(',').map(Number);

          const tl = gsap.timeline({
            defaults: { ease: 'power2.inOut' },
            scrollTrigger: { trigger: journey, start: 'top 11%', end: 'bottom 89%', scrub: 0.9, invalidateOnRefresh: true },
          });
          tl.set(desk, { ...at(0), transformOrigin: '0 0' }, 0)
            .set(scenes.slice(1), { opacity: 0.3 }, 0)
            .set(threads, { autoRound: false, strokeDashoffset: 1 }, 0);

          // 01 · The e-mail: the cursor drifts to the button, the real link shows in the status bar, the click.
          tl.fromTo('[data-j-cursor]', { x: -170, y: -150, opacity: 0 }, { x: 0, y: 0, opacity: 1, duration: 0.8, ease: 'power3.out' }, 0.1)
            .fromTo('[data-j-status]', { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.25 }, 0.75)
            .to('[data-j-button]', { scale: 0.94, duration: 0.12, yoyo: true, repeat: 1, ease: 'power1.inOut' }, 1.05);

          // Transitions: pull back to show the thread, carry the chip along it, close in on the next screen.
          const move = (i: number, t: number) => {
            const chip = chips[i];
            const [fx, fy] = pt(chip, 'from');
            const [tx, ty] = pt(chip, 'to');
            tl.to(desk, { ...pull(i), duration: 0.7 }, t)
              .to(desk, { ...at(i + 1), duration: 0.75 }, t + 0.7)
              .to(scenes[i + 1], { opacity: 1, duration: 0.4 }, t + 0.25)
              .to(scenes[i], { opacity: 0.3, duration: 0.5 }, t + 0.85)
              .to(threads[i], { autoRound: false, strokeDashoffset: 0, duration: 1, ease: 'none' }, t + 0.1)
              .fromTo(chip, { x: fx, y: fy, opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.15, ease: 'power2.out' }, t + 0.05)
              .to(chip, { x: tx, y: ty, duration: 1, ease: 'power1.inOut' }, t + 0.1)
              .to(chip, { opacity: 0, scale: 0.9, duration: 0.2 }, t + 1.2);
          };

          move(0, 1.6);
          // 02 · What was observed, line by line, then the tile it feeds.
          tl.fromTo('[data-j-log]', { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: 'power3.out' }, 2.6)
            .fromTo('[data-j-event]', { x: -10, opacity: 0 }, { x: 0, opacity: 1, duration: 0.25, stagger: 0.16, ease: 'power2.out' }, 2.8)
            .fromTo('[data-j-zone2]', { opacity: 0, scale: 1.04 }, { opacity: 1, scale: 1, duration: 0.35 }, 3.7);

          move(1, 4.6);
          // 03 · The guided investigation: the clue, then the very domain in the message.
          tl.fromTo('[data-j-zone3b]', { opacity: 0 }, { opacity: 1, duration: 0.3 }, 5.75)
            .fromTo('[data-j-zone3]', { opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1, duration: 0.35 }, 6.05)
            .fromTo('[data-j-note3]', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }, 6.35);

          move(2, 7.6);
          // 04 · The company view: the trend, then the behaviour to strengthen first.
          tl.fromTo('[data-j-zone4b]', { opacity: 0 }, { opacity: 1, duration: 0.3 }, 8.75)
            .fromTo('[data-j-note4b]', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }, 8.95)
            .fromTo('[data-j-zone4]', { opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1, duration: 0.35 }, 9.35)
            .fromTo('[data-j-note4]', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }, 9.55)
            .to({}, { duration: 0.8 });

          // The text on the left: the step being told is fully lit, and the stage's indicator follows.
          q<HTMLElement>('[data-j-step]').forEach((li, i) => {
            ScrollTrigger.create({
              trigger: li, start: 'top 55%', end: 'bottom 55%',
              onToggle: (self) => {
                li.classList.toggle('is-active', self.isActive);
                if (self.isActive) stage.dataset.active = String(i);
              },
            });
          });
        }

        /* ---------- La boucle: a pulse runs the circuit while the team at its centre changes ---------- */
        const loop = document.querySelector<HTMLElement>('[data-loop]');
        const track = loop?.querySelector<SVGPathElement>('[data-lp-track]');
        const pulse = loop?.querySelector<SVGGElement>('[data-lp-pulse]');
        if (loop && track && pulse) {
          const stations = gsap.utils.toArray<SVGElement>(loop.querySelectorAll('[data-lp-station]'));
          const cards = q<HTMLElement>('[data-lp-card]');
          const steps = q<HTMLElement>('[data-lp-step]');
          const len = track.getTotalLength();
          const head = { p: 0 };
          const placePulse = () => {
            const at = track.getPointAtLength((((head.p % 1) + 1) % 1) * len);
            pulse.setAttribute('transform', `translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`);
          };
          // The pulse runs one quarter; the step it leaves dims, the step it reaches lights up.
          const run = (tl: gsap.core.Timeline, to: number, t: number, next: number) => {
            tl.to(head, { p: to, duration: 0.9, ease: 'power1.inOut', onUpdate: placePulse }, t)
              .to(track, { autoRound: false, strokeDashoffset: 1 - Math.min(to, 1), duration: 0.9, ease: 'power1.inOut' }, t)
              .to(stations[(next + 3) % 4], { opacity: 0.5, duration: 0.3 }, t + 0.5)
              .to(stations[next], { opacity: 1, duration: 0.25 }, t + 0.75);
          };
          // The preview at the centre changes when the pulse arrives: the old one leaves upwards, the new one rises.
          const swap = (tl: gsap.core.Timeline, from: number, t: number) => {
            tl.to(cards[from], { opacity: 0, y: -14, scale: 0.97, duration: 0.3, ease: 'power2.in' }, t)
              .fromTo(cards[from + 1], { opacity: 0, y: 18, scale: 0.97 }, { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: 'power3.out', immediateRender: false }, t + 0.25);
          };

          const build = (tl: gsap.core.Timeline) => {
            tl.set(track, { autoRound: false, strokeDashoffset: 1 }, 0)
              .set('[data-lp-return]', { autoRound: false, strokeDashoffset: 1 }, 0)
              .set('[data-lp-return-label]', { opacity: 0.3 }, 0)
              .set(stations, { opacity: 0.5 }, 0).set(stations[0], { opacity: 1 }, 0)
              .set(pulse, { opacity: 1 }, 0)
              .set(cards, { opacity: 0 }, 0).set(cards[0], { opacity: 1, y: 0, scale: 1 }, 0)
              .call(() => { head.p = 0; placePulse(); }, undefined, 0);

            run(tl, 0.25, 1.1, 1);   // → Simuler
            swap(tl, 0, 1.75);
            run(tl, 0.5, 3.1, 2);    // → Renforcer
            swap(tl, 1, 3.75);
            tl.fromTo('[data-lp-progress]', { scaleX: 0, transformOrigin: 'left center' }, { scaleX: 1, duration: 0.6, ease: 'power2.out', immediateRender: false }, 4.2);
            run(tl, 0.75, 4.7, 3);   // → Ancrer
            swap(tl, 2, 5.35);
            run(tl, 1, 6.9, 0);      // ↺ back to Repérer, along the amber return arc
            tl.to('[data-lp-return]', { autoRound: false, strokeDashoffset: 0, duration: 0.9, ease: 'power1.inOut' }, 6.9)
              .to('[data-lp-return-label]', { opacity: 1, duration: 0.4 }, 7.0);
            swap(tl, 3, 7.55);
            tl.to(head, { p: 1.08, duration: 0.7, ease: 'none', onUpdate: placePulse }, 8.0);
          };

          if (desktop) {
            // Desktop: a sticky stage scrubbed by the scroll; the step being told replaces the previous one.
            loop.classList.add('is-scroll');
            const tl = gsap.timeline({ defaults: { ease: 'power2.inOut' }, scrollTrigger: { trigger: loop, start: 'top top', end: 'bottom bottom', scrub: 0.8 } });
            build(tl);
            tl.set(steps, { autoAlpha: 0, y: 20 }, 0).set(steps[0], { autoAlpha: 1, y: 0 }, 0);
            [1.85, 3.85, 5.45, 7.45].forEach((t, i) => {
              tl.to(steps[i], { autoAlpha: 0, y: -20, duration: 0.3 }, t - 0.3)
                .to(steps[i + 1], { autoAlpha: 1, y: 0, duration: 0.35 }, t);
            });
            tl.to({}, { duration: 0.6 });
          } else {
            // Phone: no sticky stage; the same sequence plays once, briskly, when the circuit comes into view.
            const tl = gsap.timeline({ defaults: { ease: 'power2.inOut' }, scrollTrigger: { trigger: loop.querySelector('svg'), start: 'top 70%', once: true } });
            build(tl);
            tl.timeScale(1.35);
          }
          cleanups.push(() => loop.classList.remove('is-scroll'));
        }

        /* ---------- Sensibilisation: the formats light up one by one, the flow line draws ---------- */
        const formats = q<HTMLElement>('[data-format]');
        if (formats.length) {
          gsap.fromTo(formats, { color: '#cdc9e4' }, {
            color: '#100e2b', stagger: 0.25, ease: 'none',
            scrollTrigger: { trigger: '[data-formats]', start: 'top 80%', end: desktop ? 'bottom 55%' : 'bottom 75%', scrub: desktop ? 0.6 : false, once: !desktop },
          });
        }
        q<HTMLElement>('[data-flow]').forEach((flow) => {
          const tl = gsap.timeline({ scrollTrigger: { trigger: flow, start: 'top 80%', once: true } });
          tl.from(flow.querySelector('[data-flow-line]'), { scaleX: 0, transformOrigin: 'left center', duration: 1.4, ease: 'power2.inOut' })
            .from(flow.querySelectorAll('[data-flow-dot]'), { scale: 0, duration: 0.4, stagger: 0.22, ease: 'back.out(2)' }, 0.1);
        });

        /* ---------- Partners: from the firm to each isolated client ---------- */
        const partner = document.querySelector('[data-partner]');
        if (partner) {
          const tl = gsap.timeline({ scrollTrigger: { trigger: partner, start: 'top 75%', once: true } });
          tl.from('[data-partner-root]', { autoAlpha: 0, y: 16, duration: 0.6, ease: EASE })
            .from('[data-partner-node]', { autoAlpha: 0, y: 24, duration: 0.7, stagger: 0.1, ease: EASE }, 0.5)
            .from('[data-partner-report]', { autoAlpha: 0, y: 16, duration: 0.6, ease: EASE }, 1);
        }

        return () => { cleanups.forEach((f) => f()); };
      },
    );

    const stopWatching = watchHeight();

    return () => {
      stopWatching();
      mm.revert();
      delete html.dataset.hm;
    };
  }, []);

  return null;
}
