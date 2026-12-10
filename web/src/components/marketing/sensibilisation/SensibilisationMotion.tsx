'use client';

import { useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { revealBasics, watchHeight } from '../home/motion-basics';
import { stickyStage } from '../home/stage-motion';

/**
 * Motion of the Humely Sensibilisation page. Renders nothing; the page is complete without it.
 *
 * - Hero: the title rises line by line, the exercise settles from a slight tilt, the learner's phone slides in front,
 *   then the "bon réflexe" answer is outlined once: what a collaborator lives, in one composition. On scroll (desktop)
 *   the two screens drift apart a little, the phone faster: depth without effect.
 * - Problem: under each "avec Humely" answer, a sky line sweeps in as the row is read.
 * - Formats: the player stage grows to full size as it enters (desktop); switching formats is a CSS cross-fade.
 * - Delivery (desktop): the shared sticky stage, one real screen per step.
 * Reduced motion: nothing moves. Everything is reverted on unmount (gsap.matchMedia).
 */
export function SensibilisationMotion() {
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
          .from('[data-hero-in="main"]', { autoAlpha: 0, y: 60, rotationX: 10, transformPerspective: 1600, transformOrigin: '50% 0%', duration: 1.4, ease: 'power3.out' }, 0.3)
          .from('[data-hero-in="phone"]', { autoAlpha: 0, y: 110, rotation: -5, duration: 1.3, ease: 'power3.out' }, 0.85)
          .fromTo('[data-hero-ring]', { opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1, duration: 0.7, ease: 'power2.out' }, 1.7)
          .to('[data-hero-ring]', { boxShadow: '0 0 0 10px rgba(3,105,161,0)', duration: 1.2, ease: 'power2.out' }, 2.1)
          .from('[data-hero-in="tag"]', { autoAlpha: 0, y: 8, duration: 0.5, stagger: 0.15 }, 1.9);
      }
      if (desktop) {
        const hero = document.querySelector('[data-hero-scene]');
        if (hero) {
          const st = { trigger: hero, start: 'top top+=80', end: 'bottom top', scrub: 0.8 };
          gsap.to('[data-hero-drift="main"]', { y: -40, ease: 'none', scrollTrigger: st });
          gsap.to('[data-hero-drift="phone"]', { y: -110, ease: 'none', scrollTrigger: st });
        }
      }

      revealBasics(desktop);

      /* ---------- Problem: the "avec Humely" line sweeps in, row by row ---------- */
      gsap.utils.toArray<HTMLElement>('[data-sweep]').forEach((el) => {
        gsap.fromTo(el, { scaleX: 0 }, { scaleX: 1, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: el.parentElement ?? el, start: 'top 80%', once: true } });
      });

      /* ---------- Formats: the stage grows into place (desktop) ---------- */
      if (desktop) {
        const stage = document.querySelector('[data-fmt-stage]');
        if (stage) gsap.fromTo(stage, { scale: 0.9, y: 50 }, { scale: 1, y: 0, ease: 'none', scrollTrigger: { trigger: stage, start: 'top bottom', end: 'top 25%', scrub: 0.8 } });
        cleanups.push(stickyStage());
      }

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
