'use client';

import { useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { revealBasics, watchHeight } from '../home/motion-basics';
import { stickyStage } from '../home/stage-motion';

/**
 * Motion of the Humely Risque humain page. Renders nothing; the page is complete without it.
 *
 * - Hero: the title rises line by line, the real overview settles from a slight tilt, the maturity block is outlined
 *   once, then the priority actions slide in front: "where we are", then "what to do". On scroll (desktop) the two
 *   screens drift apart slightly. Nothing counts up or recomputes: the figures are the capture's, untouched.
 * - Problem: the isolated figures settle from a scatter, then each pilot's question is underlined in turn.
 * - Method (desktop): the shared sticky stage, one real screen per step.
 * - Confidentiality: the threshold diagram's people appear, then what is shown or withheld.
 * Reduced motion: nothing moves. Everything is reverted on unmount (gsap.matchMedia).
 */
export function RiskMotion() {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger, SplitText);
    const html = document.documentElement;
    const lateStart = performance.now() > 2400;
    const mm = gsap.matchMedia();

    mm.add({ motion: '(prefers-reduced-motion: no-preference)', desktop: '(min-width: 1024px)', always: 'all' }, (context) => {
      const { motion, desktop } = context.conditions as { motion: boolean; desktop: boolean };
      html.dataset.hm = motion ? 'running' : 'off';
      if (!motion) return;
      const cleanups: Array<() => void> = [];

      /* ---------- Hero ---------- */
      if (!lateStart) {
        const intro = gsap.timeline({ defaults: { ease: 'expo.out' } });
        intro.from('[data-hero-in="eyebrow"]', { autoAlpha: 0, y: 14, duration: 0.8 }, 0.05);
        const title = document.querySelector<HTMLElement>('[data-hero-title]');
        if (title) {
          const split = SplitText.create(title, { type: 'lines', mask: 'lines', linesClass: 'hm-line' });
          gsap.set(title, { autoAlpha: 1 });
          intro.from(split.lines, { yPercent: 105, duration: 1.1, stagger: 0.09, onComplete: () => split.revert() }, 0.12);
        }
        intro.from('[data-hero-in="copy"]', { autoAlpha: 0, y: 18, duration: 0.9 }, 0.5)
          .from('[data-hero-in="cta"] > *', { autoAlpha: 0, y: 16, duration: 0.8, stagger: 0.07 }, 0.62)
          .from('[data-hero-in="meta"]', { autoAlpha: 0, duration: 0.8 }, 0.8)
          .from('[data-site-header] [data-header-in]', { autoAlpha: 0, y: -8, duration: 0.8, stagger: 0.05 }, 0.1)
          .from('[data-hero-in="main"]', { autoAlpha: 0, y: 60, rotationX: 9, transformPerspective: 1600, transformOrigin: '50% 0%', duration: 1.4, ease: 'power3.out' }, 0.3)
          .fromTo('[data-hero-ring]', { opacity: 0, scale: 1.08 }, { opacity: 1, scale: 1, duration: 0.7, ease: 'power2.out' }, 1.35)
          .from('[data-hero-in="side"]', { autoAlpha: 0, x: 60, duration: 1.1, ease: 'power3.out' }, 1.7)
          .from('[data-hero-in="tag"]', { autoAlpha: 0, y: 8, duration: 0.5, stagger: 0.15 }, 2.0);
      }
      if (desktop) {
        const hero = document.querySelector('[data-hero-scene]');
        if (hero) {
          const st = { trigger: hero, start: 'top top+=80', end: 'bottom top', scrub: 0.8 };
          gsap.to('[data-hero-drift="main"]', { y: -30, ease: 'none', scrollTrigger: st });
          gsap.to('[data-hero-drift="side"]', { y: -100, ease: 'none', scrollTrigger: st });
        }
      }

      revealBasics(desktop);

      /* ---------- Problem: from scattered figures to a pilot's questions ---------- */
      const scene = document.querySelector('[data-frag-scene]');
      if (scene) {
        const tl = gsap.timeline({ scrollTrigger: { trigger: scene, start: 'top 72%', once: true } });
        tl.from('[data-frag]', { opacity: 0, x: () => gsap.utils.random(-50, 50), y: () => gsap.utils.random(-30, 30), duration: 0.9, stagger: 0.07, ease: 'power3.out' })
          .fromTo('[data-answer-bar]', { scaleY: 0 }, { scaleY: 1, duration: 0.5, stagger: 0.22, ease: 'power2.out' }, 0.7)
          .from('[data-answer]', { opacity: 0.25, duration: 0.5, stagger: 0.22 }, 0.7);
      }

      /* ---------- Method: sticky stage (desktop) ---------- */
      if (desktop) cleanups.push(stickyStage());

      /* ---------- Confidentiality: who is measured, then what is shown ---------- */
      const th = document.querySelector('[data-th]');
      if (th) {
        const tl = gsap.timeline({ scrollTrigger: { trigger: th, start: 'top 75%', once: true } });
        tl.from(th.querySelectorAll('[data-th-dot]'), { scale: 0, opacity: 0, duration: 0.45, stagger: 0.08, ease: 'back.out(2)' })
          .from(th.querySelectorAll('[data-th-result]'), { opacity: 0, y: 12, duration: 0.6, stagger: 0.25, ease: 'power2.out' }, '+=0.1');
      }

      /* ---------- Loop: the three products come in order ---------- */
      const hub = document.querySelector('[data-loop-hub]');
      if (hub) gsap.from(hub.querySelectorAll('[data-loop-node]'), { opacity: 0, y: 24, duration: 0.8, stagger: 0.18, ease: 'power3.out', scrollTrigger: { trigger: hub, start: 'top 80%', once: true } });

      return () => cleanups.forEach((f) => f());
    });

    const stopWatching = watchHeight();
    return () => {
      stopWatching();
      mm.revert();
      delete html.dataset.hm;
    };
  }, []);

  return null;
}
