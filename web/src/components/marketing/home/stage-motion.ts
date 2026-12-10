import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

/**
 * The sticky "stage" of the product pages (desktop only): a list of steps on one side, a fixed frame on the other where
 * each step's real capture rises over the previous one as the steps are read. The step being read is lit (`is-active`
 * on `.hm-jstep`), the others dim; `[data-ps-count]` shows its number.
 *
 * Markup: `[data-ps]` section › `[data-ps-steps]` list of `[data-ps-step]`, and `[data-ps-stage]` holding one
 * `[data-ps-layer]` per step. Call inside a gsap.matchMedia() callback (motion allowed); returns a cleanup for the classes.
 */
export function stickyStage(root: ParentNode = document): () => void {
  const proc = root.querySelector<HTMLElement>('[data-ps]');
  const stage = proc?.querySelector<HTMLElement>('[data-ps-stage]');
  if (!proc || !stage) return () => {};
  const counter = proc.querySelector<HTMLElement>('[data-ps-count]');
  const layers = gsap.utils.toArray<HTMLElement>(proc.querySelectorAll('[data-ps-layer]'));
  const steps = gsap.utils.toArray<HTMLElement>(proc.querySelectorAll('[data-ps-step]'));

  gsap.set(layers.slice(1), { clipPath: 'inset(100% 0% 0% 0% round 16px)', yPercent: 5 });
  const tl = gsap.timeline({
    defaults: { ease: 'power2.inOut' },
    scrollTrigger: { trigger: proc.querySelector('[data-ps-steps]'), start: 'top 45%', end: 'bottom 70%', scrub: 0.8 },
  });
  layers.forEach((layer, i) => {
    if (i === 0) return;
    const t = i - 1;
    // The new screen rises over the previous one, which then steps back and disappears: one screen at a time.
    tl.to(layer, { clipPath: 'inset(0% 0% 0% 0% round 16px)', yPercent: 0, duration: 0.6 }, t + 0.25)
      .to(layers[i - 1], { scale: 0.94, opacity: 0, duration: 0.35, ease: 'power1.in' }, t + 0.55);
  });
  tl.to({}, { duration: 0.5 });

  steps.forEach((li, i) => {
    ScrollTrigger.create({
      trigger: li, start: 'top 55%', end: 'bottom 55%',
      onToggle: (self) => {
        li.classList.toggle('is-active', self.isActive);
        if (self.isActive && counter) counter.textContent = String(i + 1).padStart(2, '0');
      },
    });
  });
  return () => steps.forEach((li) => li.classList.remove('is-active'));
}
