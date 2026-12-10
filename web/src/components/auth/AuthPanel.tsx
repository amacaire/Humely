"use client";

import { Check } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import gsap from 'gsap';
import { COMMERCIAL_RULES } from '../../lib/commercial/catalog';
import { useT } from '../../lib/i18n';

type View = 'login' | 'signup' | 'recovery' | 'invitation';
const viewOf = (path: string): View => (path.startsWith('/signup') ? 'signup' : path.startsWith('/forgot-password') || path.startsWith('/reset-password') ? 'recovery' : path.startsWith('/invitation') ? 'invitation' : 'login');

/**
 * The ink panel on the right of the account pages (desktop only). It lives in the (auth) layout, so going from /login to /signup keeps it in place: only
 * its words change, with a short cross-fade. What it says is true of the product: the four products by their verb, the trial's real terms (read from the
 * commercial catalogue), what the recovery and invitation flows really do. Under the words, a real capture of the dashboard (`capture`, rendered on the
 * server), cropped by the panel's edge. One entrance with GSAP on first display; nothing loops, nothing waits on it.
 */
export function AuthPanel({ capture, caption }: { capture: ReactNode; caption: string }) {
  const t = useT();
  const view = viewOf(usePathname() ?? '/login');
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference) and (min-width: 1024px)', () => {
      const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
      tl.from(el.querySelectorAll('[data-ap-in]'), { autoAlpha: 0, y: 18, duration: 0.8, stagger: 0.07 }, 0.1)
        .from(el.querySelector('[data-ap-shot]'), { autoAlpha: 0, y: 70, duration: 1.3, ease: 'power3.out' }, 0.25);
    });
    return () => mm.revert();
  }, []);

  const verbs = [
    { verb: t('Repérer'), product: 'Simulation', dot: 'bg-rose-400' },
    { verb: t('Renforcer'), product: 'Sensibilisation', dot: 'bg-sky-400' },
    { verb: t('Piloter'), product: t('Risque humain'), dot: 'bg-amber-400' },
    { verb: t('Vérifier'), product: 'Sentinel', dot: 'bg-cyan-400' },
  ];
  const content: Record<View, { eyebrow: string; title?: string; facts?: string[] }> = {
    login: { eyebrow: t('Humely · Le risque humain, de bout en bout') },
    signup: {
      eyebrow: t('Essai gratuit'),
      title: t('{days} jours pour tout essayer, toutes les fonctions ouvertes.', { days: COMMERCIAL_RULES.trialDays }),
      facts: [t('Aucune carte bancaire à l’inscription'), t('Aucun paiement déclenché automatiquement'), t('À la fin de l’essai, vos données restent consultables {days} jours', { days: COMMERCIAL_RULES.readOnlyDaysAfterTrial })],
    },
    recovery: {
      eyebrow: t('Sécurité du compte'),
      title: t('Un lien à usage unique, envoyé à l’adresse du compte.'),
      facts: [t('Le lien fonctionne une seule fois, pendant 30 minutes'), t('La réponse est la même, que l’adresse ait un compte ou non'), t('Après le changement, toutes vos sessions ouvertes sont fermées')],
    },
    invitation: {
      eyebrow: t('Invitation'),
      title: t('Votre équipe vous attend sur Humely.'),
      facts: [t('Votre rôle est choisi par la personne qui vous invite'), t('Ensuite, vous vous connectez comme d’habitude, double authentification comprise')],
    },
  };
  const c = content[view];

  return (
    <aside ref={root} aria-label={t('Présentation de Humely')} className="relative hidden h-dvh overflow-hidden bg-ink text-white lg:sticky lg:top-0 lg:flex lg:flex-col">
      <div className="relative z-10 px-12 pt-14 xl:px-16 xl:pt-16">
        <div key={view} className="motion-safe:animate-[login-in_480ms_cubic-bezier(0.16,1,0.3,1)_both]">
          <p data-ap-in className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-mist"><span className="text-violet-300">—</span> {c.eyebrow}</p>
          {view === 'login' ? (
            <ul className="mt-7 space-y-1.5">
              {verbs.map((v) => (
                <li key={v.verb} data-ap-in className="flex items-baseline gap-4">
                  <span className="text-[clamp(2.4rem,3.6vw,3.4rem)] font-semibold leading-[1.02] tracking-[-0.045em]">{v.verb}.</span>
                  <span className="inline-flex items-center gap-2 font-mono text-[11.5px] uppercase tracking-[0.12em] text-mist"><span aria-hidden className={`h-2 w-2 rounded-full ${v.dot}`} />{v.product}</span>
                </li>
              ))}
            </ul>
          ) : (
            <>
              <p data-ap-in className="mt-6 max-w-[19ch] text-[clamp(1.9rem,2.8vw,2.6rem)] font-semibold leading-[1.06] tracking-[-0.04em]">{c.title}</p>
              <ul className="mt-7 space-y-3">
                {c.facts!.map((f) => <li key={f} data-ap-in className="flex gap-3 text-[15px] leading-6 text-white/85"><Check size={17} aria-hidden className="mt-1 shrink-0 text-violet-300" />{f}</li>)}
              </ul>
            </>
          )}
        </div>
      </div>

      <div className="relative mt-auto px-12 xl:px-16">
        <p data-ap-in className="mb-4 max-w-[46ch] text-[12px] leading-5 text-mist/90">{caption}</p>
        <div data-ap-shot className="relative -mb-[14%] w-[118%] [perspective:1800px]">
          <div className="origin-bottom-left [transform:rotateX(4deg)_rotateZ(-1deg)]">{capture}</div>
        </div>
      </div>
    </aside>
  );
}
