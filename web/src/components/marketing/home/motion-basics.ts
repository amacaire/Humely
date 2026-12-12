import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

/**
 * The reveal vocabulary shared by the marketing pages (homepage, product pages). Call it inside a gsap.matchMedia()
 * callback that only runs when motion is allowed, so every tween, ScrollTrigger and SplitText it makes is reverted
 * with that context. Opacity only (never visibility): content waiting for its reveal stays in the accessibility tree.
 *
 * Hooks: [data-split] titles (line mask), [data-up] blocks (fade-up in batches), [data-media="reveal"|"rise"] captures,
 * [data-pins] annotation pins, [data-count] counters, [data-parallax] accents (desktop), [data-draw] SVG strokes.
 */

/**
 * Never `once: true` on a ScrollTrigger here. A `once` trigger whose start is already behind the viewport (the page reloaded while scrolled down, a
 * restored scroll position, an anchor) kills itself at creation, in the middle of ScrollTrigger's refresh of the triggers made before it; the list
 * it walks shrinks under it and GSAP 3.13 throws « Cannot read properties of undefined (reading 'pin') », which stops every reveal of the page.
 * A tween or timeline with a default trigger plays once and stays at its end state anyway: same result, nothing killed during a refresh.
 */
const EASE = 'expo.out';

export function revealBasics(desktop: boolean) {
  gsap.registerPlugin(ScrollTrigger, SplitText);
  const q = <T extends Element = HTMLElement>(sel: string) => gsap.utils.toArray<T>(sel);

  /* ---------- Section titles: line-by-line mask reveal ---------- */
  q<HTMLElement>('[data-split]').forEach((el) => {
    const split = SplitText.create(el, { type: 'lines', mask: 'lines', linesClass: 'hm-line' });
    gsap.from(split.lines, {
      yPercent: 105, duration: 1.05, stagger: 0.08, ease: EASE,
      scrollTrigger: { trigger: el, start: 'top 86%' },
      onComplete: () => split.revert(),
    });
  });

  /* ---------- Paragraphs, lists, small blocks: fade-up in batches ---------- */
  // Opacity only (never visibility): content waiting for its reveal stays in the accessibility tree.
  gsap.set('[data-up]', { opacity: 0, y: 22 });
  ScrollTrigger.batch('[data-up]', {
    start: 'top 90%',
    onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 0.9, stagger: 0.07, ease: EASE, overwrite: true }),
  });

  /* ---------- Captures: clip reveal, the image settles from a slight zoom ---------- */
  q<HTMLElement>('[data-media="reveal"]').forEach((el) => {
    const img = el.querySelector('.hm-media');
    const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 85%' } });
    tl.fromTo(el, { clipPath: 'inset(10% 8% 14% 8% round 14px)', autoAlpha: 0.001 }, { clipPath: 'inset(0% 0% 0% 0% round 14px)', autoAlpha: 1, duration: 1.3, ease: 'power3.out' });
    if (img) tl.fromTo(img, { scale: 1.08 }, { scale: 1, duration: 1.5, ease: 'power3.out' }, 0);
  });
  q<HTMLElement>('[data-media="rise"]').forEach((el) => {
    gsap.from(el, { autoAlpha: 0, y: 60, duration: 1.2, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } });
  });

  /* Annotation pins on the post-click capture pop once the capture is in place. */
  q<HTMLElement>('[data-pins]').forEach((wrap) => {
    gsap.from(wrap.querySelectorAll('[data-pin]'), { scale: 0, autoAlpha: 0, duration: 0.6, stagger: 0.18, ease: 'back.out(2.2)', scrollTrigger: { trigger: wrap, start: 'top 60%' } });
  });

  /* ---------- Counters ---------- */
  q<HTMLElement>('[data-count]').forEach((el) => {
    const end = Number(el.dataset.count);
    const obj = { v: 0 };
    gsap.to(obj, {
      v: end, duration: 1.4, ease: 'power2.out',
      scrollTrigger: { trigger: el, start: 'top 88%' },
      onUpdate: () => { el.textContent = String(Math.round(obj.v)); },
    });
  });

  /* ---------- Parallax accents (desktop) ---------- */
  if (desktop) {
    q<HTMLElement>('[data-parallax]').forEach((el) => {
      const k = Number(el.dataset.parallax) || 0.1;
      gsap.fromTo(el, { yPercent: k * 100 }, { yPercent: -k * 100, ease: 'none', scrollTrigger: { trigger: el.parentElement ?? el, start: 'top bottom', end: 'bottom top', scrub: 0.8 } });
    });
  }

  /* ---------- Sentinel: cloud and on-premises directories linked by the correlation line ---------- */
  q<SVGPathElement>('[data-draw]').forEach((p) => {
    gsap.fromTo(p, { autoRound: false, strokeDashoffset: 1 }, { autoRound: false, strokeDashoffset: 0, duration: 1.4, ease: 'power2.inOut', scrollTrigger: { trigger: p.closest('svg') ?? p, start: 'top 80%' } });
  });

}

/**
 * Fonts, late images and scaled screens change the page height after the triggers were measured: recompute their
 * positions once everything has loaded and whenever the height really changes (debounced). Returns the cleanup.
 */
export function watchHeight() {
  const refresh = () => ScrollTrigger.refresh();
  window.addEventListener('load', refresh);
  document.fonts?.ready.then(refresh).catch(() => undefined);
  let lastHeight = document.documentElement.scrollHeight;
  let timer = 0;
  const watcher = new ResizeObserver(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      const h = document.documentElement.scrollHeight;
      if (Math.abs(h - lastHeight) > 2) { lastHeight = h; ScrollTrigger.refresh(); lastHeight = document.documentElement.scrollHeight; }
    }, 200);
  });
  const main = document.querySelector('main');
  if (main) watcher.observe(main);
  return () => { window.removeEventListener('load', refresh); watcher.disconnect(); window.clearTimeout(timer); };
}
