'use client';

import { useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { revealBasics, watchHeight } from '../home/motion-basics';

/**
 * Motion of the pricing page. Renders nothing; the page is complete without it.
 * - Hero: title by lines, then the staircase rises step by step (heights are the true ratio of the three rates) and
 *   each rate counts up; the reassurance line comes last.
 * - Offers: the instrument settles, then the three columns, the recommended one a beat later; their features follow.
 * - Upgrades: the price step is drawn between the two offers; gains come in order.
 * - Benchmark: the table rises once; filter and selection changes use the CSS entry (hm-matrix-in) on the rows.
 * Price changes are animated inside the calculator itself. Reduced motion: nothing moves. Reverted on unmount.
 */
export function TarifsMotion() {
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
          .from('[data-hero-in="cta"] > *', { autoAlpha: 0, y: 16, duration: 0.8, stagger: 0.07 }, 0.7)
          .from('[data-site-header] [data-header-in]', { autoAlpha: 0, y: -8, duration: 0.8, stagger: 0.05 }, 0.1)
          .from('[data-hero-in="stairs"]', { autoAlpha: 0, duration: 0.4 }, 0.35)
          .from('[data-step-bar]', { scaleY: 0, duration: 1.1, stagger: 0.16, ease: 'power3.out' }, 0.45)
          .from('[data-step-text]', { autoAlpha: 0, y: 10, duration: 0.6, stagger: 0.16 }, 0.85)
          .from('[data-hero-in="reassure"] > *', { autoAlpha: 0, y: 8, duration: 0.5, stagger: 0.06 }, 1.2);
        document.querySelectorAll<HTMLElement>('[data-step-rate]').forEach((el, i) => {
          const end = Number(el.dataset.stepRate);
          const o = { v: 0 };
          el.textContent = '0';
          intro.to(o, { v: end, duration: 0.9, ease: 'power2.out', onUpdate: () => { el.textContent = String(Math.round(o.v)); } }, 0.6 + i * 0.16);
        });
      }

      revealBasics(desktop);

      /* ---------- Offers ---------- */
      const calc = document.querySelector('[data-calc]');
      if (calc) gsap.from(calc, { opacity: 0, y: 30, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: calc, start: 'top 85%', once: true } });
      const offers = gsap.utils.toArray<HTMLElement>('[data-offer]');
      if (offers.length) {
        const tl = gsap.timeline({ scrollTrigger: { trigger: offers[0], start: 'top 82%', once: true } });
        tl.from(offers, { opacity: 0, y: 40, duration: 0.9, stagger: 0.12, ease: 'power3.out' })
          .from(offers.flatMap((o) => Array.from(o.querySelectorAll('[data-feature]'))), { opacity: 0, x: -6, duration: 0.4, stagger: 0.025, ease: 'power2.out' }, 0.45);
      }

      /* ---------- Upgrades ---------- */
      gsap.utils.toArray<HTMLElement>('[data-upgrade]').forEach((u) => {
        const tl = gsap.timeline({ scrollTrigger: { trigger: u, start: 'top 80%', once: true } });
        tl.fromTo(u.querySelector('[data-upgrade-line]'), { scaleX: 0 }, { scaleX: 1, duration: 0.9, ease: 'power2.inOut' })
          .from(u.querySelectorAll('[data-gain]'), { opacity: 0, y: 14, duration: 0.55, stagger: 0.06, ease: 'power3.out' }, 0.3);
      });

      /* ---------- Platform bricks ---------- */
      const bricks = gsap.utils.toArray<HTMLElement>('[data-brick]');
      if (bricks.length) gsap.from(bricks, { opacity: 0, y: 30, duration: 0.8, stagger: 0.1, ease: 'power3.out', scrollTrigger: { trigger: bricks[0], start: 'top 85%', once: true } });

      /* ---------- Benchmark ---------- */
      const bench = document.querySelector('[data-bench]');
      if (bench) gsap.from(bench, { opacity: 0, y: 40, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: bench, start: 'top 85%', once: true } });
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
