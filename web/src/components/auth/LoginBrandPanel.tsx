"use client";

import { Check, ShieldCheck } from 'lucide-react';
import { tx, useT } from '../../lib/i18n';

/** A numbered marker pinned on the example message, matched by the legend below it. */
function Marker({ n, className = '' }: { n: number; className?: string }) {
  return <span className={`inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-violet-500 text-[10px] font-semibold text-white ring-4 ring-violet-500/20 ${className}`}>{n}</span>;
}

const CLUES = [tx('Domaine imité'), tx('Urgence artificielle'), tx('Lien trompeur')];

/**
 * The sign-in page's brand side: what Humely trains people to do, shown rather than claimed — an example phishing e-mail with
 * its tell-tale signs numbered, ending reported. Purely illustrative (no statistic, no customer, no promise): decorative for
 * assistive technology, hidden below the `lg` breakpoint where the form alone is the page.
 */
export function LoginBrandPanel() {
  const t = useT();
  return (
    // Pinned to the viewport height: on a short screen it never pushes the page longer than the form needs.
    <aside aria-hidden className="relative hidden overflow-hidden border-l border-white/[0.06] bg-[#0b0a12] text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
      {/* One light source and a quiet grid, faded towards the edges: depth without decoration for its own sake. */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.045)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.045)_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_75%_65%_at_60%_45%,black,transparent)]" />
      <div className="pointer-events-none absolute -right-40 -top-40 h-[560px] w-[560px] rounded-full bg-violet-600/25 blur-[140px]" />

      {/* The logo lives once, on the form side: this side only names the discipline. */}
      <div className="relative px-12 pt-11 xl:px-16 [@media(max-height:760px)]:pt-7">
        <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/40">Human Risk Management</span>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-12 py-8 xl:px-16 [@media(max-height:760px)]:py-4">
        <figure className="w-full max-w-[440px] motion-safe:animate-[login-rise_700ms_cubic-bezier(0.16,1,0.3,1)_120ms_both]">
          <div className="overflow-hidden rounded-2xl bg-white text-slate-900 shadow-[0_1px_0_rgba(255,255,255,0.08)_inset,0_30px_80px_-20px_rgba(0,0,0,0.6),0_0_0_1px_rgba(255,255,255,0.06)]">
            <div className="flex items-center gap-1.5 border-b border-slate-100 px-5 py-3">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
              <span className="ml-3 text-[11px] font-medium text-slate-400">{t('Boîte de réception')}</span>
            </div>
            <div className="space-y-4 px-5 py-5">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-500">{t('SP')}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-[13px] font-semibold text-slate-900">{t('Service Paie')}</p>
                  <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                    <span className="truncate rounded bg-violet-50 px-1 font-mono text-[11px] text-violet-700">paie@humeIy-rh.com</span>
                    <Marker n={1} />
                  </p>
                </div>
              </div>
              <p className="flex items-start gap-2 text-[15px] font-semibold leading-snug tracking-tight text-slate-950">
                <span>{t('Action requise sous 24 h : mise à jour de vos coordonnées bancaires')}</span>
                <Marker n={2} className="mt-0.5" />
              </p>
              <div className="space-y-2 [@media(max-height:760px)]:hidden">
                <span className="block h-2 w-full rounded-full bg-slate-100" />
                <span className="block h-2 w-11/12 rounded-full bg-slate-100" />
                <span className="block h-2 w-3/5 rounded-full bg-slate-100" />
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white">{t('Mettre à jour')}</span>
                <span className="truncate font-mono text-[11px] text-slate-400">humely-rh.co/login</span>
                <Marker n={3} />
              </div>
            </div>
            <div className="flex items-center gap-2 border-t border-emerald-100 bg-emerald-50 px-5 py-3 text-xs font-semibold text-emerald-800">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white"><Check size={12} strokeWidth={3} /></span>
              {t('Signalé à l’équipe sécurité')}
            </div>
          </div>
          <figcaption className="mt-6 flex flex-wrap [@media(max-height:760px)]:mt-4 gap-x-5 gap-y-2 text-[13px] text-white/60">
            {CLUES.map((clue, i) => (
              <span key={clue} className="inline-flex items-center gap-2"><Marker n={i + 1} className="ring-0" />{t(clue)}</span>
            ))}
          </figcaption>
        </figure>
      </div>

      <div className="relative px-12 pb-12 xl:px-16 [@media(max-height:760px)]:pb-8">
        <div className="mb-8 h-px w-12 bg-violet-400/60 [@media(max-height:760px)]:mb-5" />
        <p className="max-w-md text-balance text-[28px] font-semibold leading-[1.15] tracking-[-0.02em] text-white xl:text-[32px]">{t('Repérer le piège avant de cliquer.')}</p>
        {/* Secondary copy steps aside on short screens, so the example and the line above always fit. */}
        <p className="mt-3 max-w-md text-pretty text-[15px] leading-relaxed text-white/55 [@media(max-height:760px)]:hidden">{t('Simulations réalistes, formations ciblées et suivi des réflexes de vos équipes, au même endroit.')}</p>
        <p className="mt-8 flex items-center gap-2 text-xs text-white/40 [@media(max-height:760px)]:mt-4"><ShieldCheck size={14} />{t('Exemple fictif, à des fins de sensibilisation.')}</p>
      </div>
    </aside>
  );
}
