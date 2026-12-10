'use client';

import { useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { revealBasics, watchHeight } from '../home/motion-basics';

/**
 * Motion of the partner page. Renders nothing; the page is complete without it.
 * - Hero: the title by lines, then the cabinet's client list rises and the organisation switcher slides in front of
 *   it (one account, every client); the facts come last.
 * - Catalogue and cycle: the four additions arrive in order, the cycle step by step.
 * - Isolation: the cabinet, the link, then each client's bounded space.
 * - Activation: the timeline is drawn as the three steps arrive.
 * Reduced motion: nothing moves. Everything is reverted on unmount (gsap.matchMedia).
 */
export function PartnerMotion() {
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
          intro.from(split.lines, { yPercent: 105, duration: 1.1, stagger: 0.1, onComplete: () => split.revert() }, 0.12);
        }
        intro.from('[data-hero-in="copy"]', { autoAlpha: 0, y: 18, duration: 0.9 }, 0.55)
          .from('[data-hero-in="cta"] > *', { autoAlpha: 0, y: 16, duration: 0.8, stagger: 0.08 }, 0.75)
          .from('[data-site-header] [data-header-in]', { autoAlpha: 0, y: -8, duration: 0.8, stagger: 0.05 }, 0.1)
          .from('[data-hero-in="main"]', { autoAlpha: 0, y: 60, rotationX: 7, transformPerspective: 1600, transformOrigin: '50% 0%', duration: 1.4, ease: 'power3.out' }, 0.35)
          .from('[data-hero-in="switcher"]', { autoAlpha: 0, x: desktop ? -40 : 0, y: desktop ? 20 : 30, rotation: desktop ? -3 : 0, duration: 1.1, ease: 'power3.out' }, 1.05)
          .from('[data-hero-in="facts"] > *', { autoAlpha: 0, y: 8, duration: 0.5, stagger: 0.08 }, 1.35);
      }

      revealBasics(desktop);

      /* ---------- Catalogue and cycle ---------- */
      const adds = gsap.utils.toArray<HTMLElement>('[data-add]');
      if (adds.length) gsap.from(adds, { opacity: 0, x: 16, duration: 0.6, stagger: 0.1, ease: 'power3.out', scrollTrigger: { trigger: adds[0], start: 'top 82%', once: true } });
      const cycle = document.querySelector('[data-cycle]');
      if (cycle) {
        const tl = gsap.timeline({ scrollTrigger: { trigger: cycle, start: 'top 80%', once: true } });
        tl.fromTo(cycle.querySelector('[data-cycle-line]'), { scaleX: 0 }, { scaleX: 1, duration: 1.2, ease: 'power2.inOut' })
          .from(cycle.querySelectorAll('[data-cycle-step]'), { opacity: 0, y: 14, duration: 0.55, stagger: 0.14, ease: 'power3.out' }, 0.15);
      }

      /* ---------- Isolation ---------- */
      const iso = document.querySelector('[data-iso]');
      if (iso) {
        const tl = gsap.timeline({ scrollTrigger: { trigger: iso, start: 'top 78%', once: true } });
        tl.from(iso.querySelector('[data-iso-cabinet]'), { opacity: 0, y: -10, duration: 0.6, ease: 'power3.out' })
          .fromTo(iso.querySelector('[data-iso-bus]'), { scaleX: 0 }, { scaleX: 1, duration: 0.7, ease: 'power2.inOut' }, 0.3)
          .from(iso.querySelectorAll('[data-iso-room]'), { opacity: 0, y: 16, scale: 0.97, duration: 0.55, stagger: 0.07, ease: 'power3.out', clearProps: 'opacity,transform' }, 0.6);
      }

      /* ---------- Activation timeline ---------- */
      const steps = document.querySelector('[data-steps]');
      if (steps) {
        const tl = gsap.timeline({ scrollTrigger: { trigger: steps, start: 'top 78%', once: true } });
        tl.fromTo(steps.querySelector('[data-steps-line]'), { scaleX: 0 }, { scaleX: 1, duration: 1.3, ease: 'power2.inOut' })
          .from(steps.querySelectorAll('[data-step]'), { opacity: 0, y: 18, duration: 0.6, stagger: 0.22, ease: 'power3.out' }, 0.1);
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
