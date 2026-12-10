import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { getAsset, type AssetKey } from '../../../lib/marketing-assets';
import { FRAGMENTS, QUESTIONS } from './content';

/**
 * Visual pieces of the Risque humain page. Server components: the markup is the resting state and reads on its own;
 * RiskMotion animates it when motion is allowed. Nothing here shows a figure the product did not compute: the
 * diagrams carry no score, and the zoom is the untouched capture, only framed tighter.
 */

/** An editorial zoom: a region of a real capture, enlarged in its own frame (x, y, w, h are fractions of the image). */
export function Zoom({ asset, x, y, w, h, title, sizes, className = '' }: { asset: AssetKey; x: number; y: number; w: number; h: number; title: string; sizes: string; className?: string }) {
  const a = getAsset(asset);
  if (!a) return null;
  const ratio = (w * a.width) / (h * a.height);
  return (
    <div data-media="reveal" className={`hm-frame overflow-hidden rounded-[14px] bg-white ring-1 ring-ink/10 shadow-[0_30px_60px_-30px_rgba(30,27,75,0.35)] ${className}`}>
      <div aria-hidden className="flex h-8 items-center gap-2 border-b border-slate-200/80 bg-[#f6f5fb] px-3.5">
        <span className="h-2 w-2 rounded-full bg-amber-600/70" />
        <span className="truncate font-mono text-[11px] tracking-wide text-slate-500">{title}</span>
      </div>
      <div className="relative overflow-hidden" style={{ aspectRatio: ratio.toFixed(4) }}>
        <Image
          src={a.src} width={a.width} height={a.height} alt={a.alt} sizes={sizes}
          className="hm-media absolute block h-auto max-w-none"
          style={{ width: `${(100 / w).toFixed(3)}%`, left: `${(-x / w * 100).toFixed(3)}%`, top: `${(-y / h * 100).toFixed(3)}%` }}
        />
      </div>
    </div>
  );
}

/* Where the isolated figures sit before they settle (desktop): a deliberate scatter. */
const SCATTER = [
  { x: '2%', y: '4%', r: '-4deg' }, { x: '46%', y: '0%', r: '3deg' }, { x: '14%', y: '30%', r: '2deg' },
  { x: '58%', y: '34%', r: '-3deg' }, { x: '0%', y: '62%', r: '-2deg' }, { x: '40%', y: '70%', r: '4deg' },
];

/** The problem, drawn: scattered campaign figures on one side, the questions a pilot needs answered on the other. */
export function FragmentScene() {
  return (
    <div data-frag-scene className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.1fr)] lg:items-center lg:gap-10">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Des chiffres isolés</p>
        <ul aria-label="Chiffres de campagne isolés" className="mt-5 flex flex-wrap gap-2 lg:relative lg:block lg:h-[260px]">
          {FRAGMENTS.map((f, i) => (
            <li
              key={f}
              data-frag
              style={{ '--x': SCATTER[i].x, '--y': SCATTER[i].y, '--r': SCATTER[i].r } as React.CSSProperties}
              className="rounded-lg border border-dashed border-slate-300 bg-white px-3.5 py-2 text-[14px] text-slate-500 lg:absolute lg:left-[var(--x)] lg:top-[var(--y)] lg:[rotate:var(--r)]"
            >
              {f}
            </li>
          ))}
        </ul>
        <p className="mt-5 max-w-[36ch] text-[15px] leading-6 text-slate-500">Utiles pour décrire une campagne. Insuffisants pour décider de la suite.</p>
      </div>

      <svg aria-hidden viewBox="0 0 80 24" className="mx-auto my-5 h-6 w-16 rotate-90 text-amber-700 lg:my-0 lg:rotate-0">
        <path data-draw d="M 2 12 H 74" fill="none" stroke="currentColor" strokeWidth="2" pathLength={1} className="hm-draw" />
        <path d="M 66 5 L 76 12 L 66 19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-amber-800">Une vision de pilotage</p>
        <ol className="mt-5 divide-y divide-amber-900/10 border-y border-amber-900/10">
          {QUESTIONS.map((q) => (
            <li key={q.q} data-answer className="relative py-4 pl-5">
              <span aria-hidden data-answer-bar className="absolute left-0 top-4 h-[calc(100%-2rem)] w-0.5 origin-top bg-amber-600" />
              <p className="font-semibold tracking-tight text-ink">{q.q}</p>
              <p className="mt-1 text-[15px] leading-6 text-slate-600">{q.a}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** The collective threshold, as a principle: under it a group shows nothing, from it the group's results appear. */
export function ThresholdViz() {
  return (
    <figure data-th className="m-0 rounded-[18px] bg-white/[0.04] p-6 ring-1 ring-white/10 sm:p-8">
      <div className="grid gap-8 sm:grid-cols-2">
        <div>
          <p className="text-sm font-semibold text-white">Un groupe de 2 personnes mesurées</p>
          <div aria-hidden className="mt-4 flex gap-2">
            {[0, 1].map((i) => <span key={i} data-th-dot className="hm-dot border-2 border-dashed border-white/40" />)}
          </div>
          <div data-th-result className="mt-5 rounded-xl border border-dashed border-white/25 px-4 py-3.5">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-mist">Non affiché</p>
            <p className="mt-1.5 text-[14px] leading-5 text-white/85">« Données insuffisantes pour établir une mesure fiable »</p>
          </div>
        </div>
        <div>
          <p className="text-sm font-semibold text-white">Un groupe de 6 personnes mesurées</p>
          <div aria-hidden className="mt-4 flex gap-2">
            {[0, 1, 2, 3, 4, 5].map((i) => <span key={i} data-th-dot className="hm-dot bg-amber-400" />)}
          </div>
          <div data-th-result className="mt-5 rounded-xl bg-white/[0.07] px-4 py-3.5 ring-1 ring-amber-300/30">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-amber-200">Affiché</p>
            <p className="mt-1.5 text-[14px] leading-5 text-white/85">Maturité, comportements, courbe et exports du groupe.</p>
          </div>
        </div>
      </div>
      <figcaption className="mt-6 border-t border-white/10 pt-4 text-[13px] leading-5 text-mist">Schéma de principe, avec le seuil par défaut de 5 personnes mesurées (réglable de 3 à 50). Le masquage est appliqué par le serveur, exports compris.</figcaption>
    </figure>
  );
}

function Flow({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 py-1 lg:px-1">
      <span className="flex h-20 items-center justify-center lg:h-auto">
        <svg aria-hidden viewBox="0 0 90 20" className="h-5 w-20 rotate-90 text-amber-700 lg:rotate-0">
          <path data-draw d="M 2 10 H 84" fill="none" stroke="currentColor" strokeWidth="2" pathLength={1} className="hm-draw" />
          <path d="M 77 4 L 86 10 L 77 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="text-center font-mono text-[10.5px] uppercase leading-4 tracking-[0.12em] text-amber-800 lg:max-w-[9rem]">{label}</span>
    </div>
  );
}

/** The loop: Simulation observes, Risque humain gives the data its meaning and its priorities, Sensibilisation trains. */
export function LoopHub() {
  return (
    <div data-loop-hub>
      <div className="grid items-stretch gap-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.15fr)_auto_minmax(0,1fr)] lg:gap-2">
        <Link href="/produits/simulation" data-loop-node className="group flex flex-col rounded-[18px] border border-hairline bg-white p-6 outline-none transition-colors hover:border-rose-300 focus-visible:ring-2 focus-visible:ring-amber-600">
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-rose-700">Repérer</span>
          <span className="mt-2 text-lg font-semibold tracking-tight">Humely Simulation</span>
          <span className="mt-2 flex-1 text-[15px] leading-6 text-slate-600">Des simulations de phishing montrent ce que chacun fait face à un message piégé.</span>
          <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold">Découvrir <ArrowRight size={14} aria-hidden className="transition-transform group-hover:translate-x-0.5" /></span>
        </Link>
        <Flow label="Comportements observés" />
        <div data-loop-node className="relative flex flex-col rounded-[18px] bg-ink p-6 text-white shadow-[0_30px_60px_-30px_rgba(16,14,43,0.6)]">
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-amber-300">Piloter · vous êtes ici</span>
          <span className="mt-2 text-lg font-semibold tracking-tight">Humely Risque humain</span>
          <span className="mt-2 text-[15px] leading-6 text-mist">La couche de pilotage : maturité, groupes, priorités, et les effets observés après chaque action.</span>
        </div>
        <Flow label="Actions prioritaires" />
        <Link href="/produits/sensibilisation" data-loop-node className="group flex flex-col rounded-[18px] border border-hairline bg-white p-6 outline-none transition-colors hover:border-sky-300 focus-visible:ring-2 focus-visible:ring-amber-600">
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-sky-800">Renforcer</span>
          <span className="mt-2 text-lg font-semibold tracking-tight">Humely Sensibilisation</span>
          <span className="mt-2 flex-1 text-[15px] leading-6 text-slate-600">Des formations courtes, orientées vers le comportement à renforcer.</span>
          <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold">Découvrir <ArrowRight size={14} aria-hidden className="transition-transform group-hover:translate-x-0.5" /></span>
        </Link>
      </div>
      {/* The way back: the next simulation measures what changed. */}
      <div className="relative mt-2 hidden h-16 lg:block" aria-hidden>
        <svg viewBox="0 0 1000 64" preserveAspectRatio="none" className="absolute inset-0 h-full w-full text-amber-700">
          <path data-draw d="M 880 0 V 36 Q 880 52 864 52 H 136 Q 120 52 120 36 V 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="0" pathLength={1} className="hm-draw" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <p className="mt-4 flex items-center justify-center gap-2 text-center text-[14px] text-slate-600 lg:-mt-3">
        <span aria-hidden className="text-base text-amber-700">↺</span> La simulation suivante mesure ce qui a changé, et la boucle reprend.
      </p>
    </div>
  );
}
