'use client';

import { useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { revealBasics, watchHeight } from '../home/motion-basics';

/**
 * Motion of the NIS2 page. Renders nothing; the page is complete without it.
 *
 * - Hero: the title rises line by line, the real dashboard settles, then the three margin notes (an article, its
 *   stake, the Humely product) come in one after the other, each with its rule drawn towards the capture.
 * - Article 21 board: the ten measures appear in reading order, then the « Humely contribue » marks.
 * - Ladder and calendar: rung by rung, the line drawn as the steps arrive.
 * - Products: each capture pair settles with a slight offset (desktop parallax through revealBasics).
 * Reduced motion: nothing moves. Everything is reverted on unmount (gsap.matchMedia).
 */
export function NisMotion() {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger, SplitText);
    const html = document.documentElement;
    const lateStart = performance.now() > 2400;
    const mm = gsap.matchMedia();

    mm.add({ motion: '(prefers-reduced-motion: no-preference)', desktop: '(min-width: 1024px)', always: 'all' }, (context) => {
      const { motion, desktop } = context.conditions as { motion: boolean; desktop: boolean };
      html.dataset.hm = motion ? 'running' : 'off';
      if (!motion) return;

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
          .from('[data-hero-in="verbs"] > *', { autoAlpha: 0, y: 12, duration: 0.6, stagger: 0.06 }, 0.6)
          .from('[data-hero-in="cta"] > *', { autoAlpha: 0, y: 16, duration: 0.8, stagger: 0.07 }, 0.75)
          .from('[data-site-header] [data-header-in]', { autoAlpha: 0, y: -8, duration: 0.8, stagger: 0.05 }, 0.1)
          .from('[data-hero-in="main"]', { autoAlpha: 0, y: 50, rotationX: 8, transformPerspective: 1600, transformOrigin: '50% 0%', duration: 1.4, ease: 'power3.out' }, 0.35)
          .from('[data-hero-note]', { autoAlpha: 0, y: 24, duration: 0.8, stagger: 0.28, ease: 'power3.out' }, 1.25)
          .fromTo('[data-hero-rule]', { scaleY: 0 }, { scaleY: 1, duration: 0.6, stagger: 0.28, ease: 'power2.out' }, 1.45)
          .from('[data-hero-in="status"]', { autoAlpha: 0, y: 8, duration: 0.6 }, 2.1);
      }

      revealBasics(desktop);

      /* ---------- Article 21 board ---------- */
      const board = document.querySelector('[data-measures]');
      if (board) {
        const tl = gsap.timeline({ scrollTrigger: { trigger: board, start: 'top 78%', once: true } });
        tl.from(board.querySelectorAll('[data-measure]'), { opacity: 0, y: 18, duration: 0.6, stagger: 0.05, ease: 'power3.out' })
          .from(board.querySelectorAll('[data-measure-mark]'), { opacity: 0, x: -8, duration: 0.45, stagger: 0.08, ease: 'power2.out' }, '-=0.2');
      }

      /* ---------- Ladder and calendar ---------- */
      gsap.utils.toArray<HTMLElement>('[data-ladder]').forEach((l) => {
        gsap.from(l.querySelectorAll('[data-rung]'), { opacity: 0, y: 16, duration: 0.6, stagger: 0.16, ease: 'power3.out', scrollTrigger: { trigger: l, start: 'top 78%', once: true } });
      });
      const tlEl = document.querySelector('[data-timeline]');
      if (tlEl) {
        const tl = gsap.timeline({ scrollTrigger: { trigger: tlEl, start: 'top 78%', once: true } });
        tl.fromTo(tlEl.querySelector('[data-timeline-line]'), { scaleY: 0 }, { scaleY: 1, duration: 1.4, ease: 'power2.inOut' })
          .from(tlEl.querySelectorAll('[data-tl-item]'), { opacity: 0, x: -10, duration: 0.5, stagger: 0.18, ease: 'power2.out' }, 0.1);
      }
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
