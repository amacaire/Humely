'use client';

import { useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { revealBasics, watchHeight } from '../home/motion-basics';
import { stickyStage } from '../home/stage-motion';

/**
 * Motion of the Humely Simulation page. Renders nothing; the page is complete without it.
 *
 * - Hero: the title rises line by line, the simulated e-mail appears, the cursor reaches its button, the click
 *   ripples, and the real post-click page takes over in front of it: the product's promise, played once.
 * - Process (desktop): a sticky stage where each step's real screen rises over the previous one as the steps are
 *   read; the step being read is lit, the others dim. Phones get each screen under its step, without sticky.
 * - Everything else: the shared reveal vocabulary (motion-basics).
 * Reduced motion: nothing moves. Everything is reverted on unmount (gsap.matchMedia).
 */
export function SimulationMotion() {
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

      /* ---------- Hero: from the message to the lesson ---------- */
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
          .from('[data-hero-in="mail"]', { autoAlpha: 0, y: 50, rotate: -1.5, duration: 1.2, ease: 'power3.out' }, 0.35)
          .fromTo('[data-sh-cursor] [data-j-cursor]', { x: -180, y: -150, opacity: 0 }, { x: 0, y: 0, opacity: 1, duration: 0.9, ease: 'power3.inOut' }, 1.0)
          .to('[data-sh-cursor] [data-j-button]', { scale: 0.94, duration: 0.12, yoyo: true, repeat: 1, ease: 'power1.inOut' }, 1.85)
          .fromTo('[data-sh-ripple]', { scale: 0.2, opacity: 0.9 }, { scale: 2.6, opacity: 0, duration: 0.8, ease: 'power2.out' }, 1.9)
          .from('[data-hero-in="lesson"]', { autoAlpha: 0, y: 70, scale: 0.96, duration: 1.1, ease: 'power3.out' }, 2.05)
          .from('[data-hero-in="tag"]', { autoAlpha: 0, y: 8, duration: 0.5, stagger: 0.15 }, 2.6);
      }

      revealBasics(desktop);

      /* ---------- The campaign, step by step (desktop: sticky stage) ---------- */
      if (desktop) cleanups.push(stickyStage());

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
