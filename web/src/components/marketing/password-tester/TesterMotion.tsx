'use client';

import { useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { revealBasics, watchHeight } from '../home/motion-basics';

/**
 * Motion of the password tester page. Renders nothing; the page and the tester work without it, and nothing here waits on the input:
 * - Hero: the title by lines, the copy, then the instrument settles and its five zones light up once, in order. Under a second in all,
 *   and the field is usable from the first frame (opacity and transform only, never pointer-events).
 * - Results are animated by CSS transitions inside the tester (needle, bars), so typing never restarts a timeline.
 * - Sections: the shared reveal vocabulary (motion-basics), and the lessons' lists in order.
 * Reduced motion: nothing moves. Reverted on unmount.
 */
export function TesterMotion() {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger, SplitText);
    const html = document.documentElement;
    const lateStart = performance.now() > 2400;
    const mm = gsap.matchMedia();

    mm.add({ motion: '(prefers-reduced-motion: no-preference)', desktop: '(min-width: 1024px)', always: 'all' }, (context) => {
      const { motion, desktop } = context.conditions as { motion: boolean; desktop: boolean };
      html.dataset.hm = motion ? 'running' : 'off';
      if (!motion) return;

      if (!lateStart) {
        const intro = gsap.timeline({ defaults: { ease: 'expo.out' } });
        intro.from('[data-hero-in="eyebrow"]', { autoAlpha: 0, y: 12, duration: 0.7 }, 0.05);
        const title = document.querySelector<HTMLElement>('[data-hero-title]');
        if (title) {
          const split = SplitText.create(title, { type: 'lines', mask: 'lines', linesClass: 'hm-line' });
          gsap.set(title, { autoAlpha: 1 });
          intro.from(split.lines, { yPercent: 105, duration: 0.95, stagger: 0.08, onComplete: () => split.revert() }, 0.1);
        }
        intro.from('[data-hero-in="copy"] > *', { autoAlpha: 0, y: 14, duration: 0.7, stagger: 0.07 }, 0.4)
          .from('[data-site-header] [data-header-in]', { autoAlpha: 0, y: -8, duration: 0.7, stagger: 0.04 }, 0.05)
          .from('[data-hero-in="lab"]', { autoAlpha: 0, y: 36, duration: 1, ease: 'power3.out' }, 0.2)
          .from('[data-hero-in="lab"] [data-zone]', { scaleX: 0, transformOrigin: '0% 50%', duration: 0.45, stagger: 0.06, ease: 'power2.out' }, 0.6);
      }

      revealBasics(desktop);

      gsap.utils.toArray<HTMLElement>('[data-steps-list]').forEach((list) => {
        gsap.from(list.children, { opacity: 0, y: 14, duration: 0.55, stagger: 0.1, ease: 'power3.out', scrollTrigger: { trigger: list, start: 'top 82%', once: true } });
      });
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
