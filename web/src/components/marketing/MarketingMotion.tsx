'use client';

import { useEffect } from 'react';
import './marketing-motion.css';

/**
 * Reveals every `[data-reveal]` block once it enters the viewport. Renders nothing: the markup stays server-rendered
 * and the animation is purely a class toggle, so the content is never blocked by a script.
 */
export function MarketingMotion() {
  useEffect(() => {
    const targets = document.querySelectorAll<HTMLElement>('[data-reveal]');
    if (!('IntersectionObserver' in window)) {
      targets.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.01 },
    );
    targets.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return null;
}
