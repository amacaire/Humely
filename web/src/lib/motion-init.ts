/**
 * Pre-hydration marker for the pages that run the marketing motion (GSAP). Rendered once in the root layout, as a
 * plain <script> in <head>: React must not render an executable script inside a page component (it is never run on
 * the client). Marks the page as "motion pending" before the first paint so the hero intro never flashes, but only on
 * the listed pages; the motion component then sets "running" or "off". Static string, never user input.
 */
export const MOTION_PAGES = ['/', '/produits/simulation', '/produits/sensibilisation', '/produits/risques-humains', '/conformite/nis2', '/tarification', '/partenaire', '/ressources/testeur-de-mot-de-passe'] as const;

export const MOTION_INIT_SCRIPT = `try{var p=location.pathname.replace(/\\/$/,'')||'/';if(${JSON.stringify(MOTION_PAGES)}.indexOf(p)>-1&&window.matchMedia('(prefers-reduced-motion: no-preference)').matches)document.documentElement.dataset.hm='pending'}catch(e){}`;
