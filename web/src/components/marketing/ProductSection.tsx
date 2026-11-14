import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight, Check } from 'lucide-react';
import { getAsset, type AssetKey } from '../../lib/marketing-assets';
import { ProductShot } from './ProductShot';

/**
 * One commercial presentation of a Humely product: what problem it answers, how it works, four features, what the
 * customer gets, and how it connects to the other products. The four sections share this structure but not their
 * composition (the image side alternates, and each product keeps the colour it already has across the site).
 *
 * Visuals come from the asset registry (lib/marketing-assets.ts). When the main capture is absent, an "in the
 * application" panel lists the product's real menu entries with their real descriptions: no drawn interface.
 */
export type ProductTone = 'rose' | 'sky' | 'amber' | 'cyan';

const TONES: Record<ProductTone, { bg: string; text: string; pill: string; bar: string; ring: string; soft: string; check: string; chip: string }> = {
  rose: { bg: 'bg-gradient-to-b from-rose-50/80 via-white to-white', text: 'text-rose-600', pill: 'bg-rose-600', bar: 'bg-rose-500', ring: 'border-rose-100', soft: 'bg-rose-50', check: 'text-rose-600', chip: 'border-rose-200 text-rose-700 hover:bg-rose-50' },
  sky: { bg: 'bg-gradient-to-b from-sky-50/80 via-white to-white', text: 'text-sky-600', pill: 'bg-sky-600', bar: 'bg-sky-500', ring: 'border-sky-100', soft: 'bg-sky-50', check: 'text-sky-600', chip: 'border-sky-200 text-sky-700 hover:bg-sky-50' },
  amber: { bg: 'bg-gradient-to-b from-amber-50/80 via-white to-white', text: 'text-amber-700', pill: 'bg-amber-600', bar: 'bg-amber-500', ring: 'border-amber-100', soft: 'bg-amber-50', check: 'text-amber-600', chip: 'border-amber-200 text-amber-800 hover:bg-amber-50' },
  cyan: { bg: 'bg-gradient-to-b from-cyan-50/80 via-white to-white', text: 'text-cyan-700', pill: 'bg-cyan-700', bar: 'bg-cyan-600', ring: 'border-cyan-100', soft: 'bg-cyan-50', check: 'text-cyan-600', chip: 'border-cyan-200 text-cyan-800 hover:bg-cyan-50' },
};

export type ProductDef = {
  id: string;
  tone: ProductTone;
  icon: LucideIcon;
  name: string;
  role: string;
  title: string;
  lead: string;
  features: { title: string; text: string }[];
  benefits: string[];
  connects: { text: string; links: { href: string; label: string }[] };
  cta: { href: string; label: string };
  /** Registry key of the main capture; falls back to the "in the application" panel. */
  main: AssetKey;
  /** Registry keys of secondary captures; shown only when the files exist. */
  gallery?: AssetKey[];
  panel: { title: string; text: string }[];
  panelCaption: string;
  /** Put the visual on the left on large screens. */
  imageLeft?: boolean;
  isNew?: boolean;
};

function InAppPanel({ def }: { def: ProductDef }) {
  const t = TONES[def.tone];
  return (
    <div className={`marketing-card rounded-3xl border ${t.ring} bg-white p-7 shadow-2xl shadow-slate-900/5`}>
      <p className={`text-xs font-bold uppercase tracking-[0.18em] ${t.text}`}>Dans l’application</p>
      <ul className="mt-4 divide-y divide-slate-100">
        {def.panel.map((p) => (
          <li key={p.title} className="flex gap-4 py-4 first:pt-2 last:pb-1">
            <span aria-hidden className={`mt-2 h-2 w-2 shrink-0 rounded-full ${t.bar}`} />
            <div className="min-w-0">
              <p className="font-semibold text-slate-900">{p.title}</p>
              <p className="mt-1 text-sm leading-6 text-slate-600">{p.text}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs leading-5 text-slate-600">{def.panelCaption}</p>
    </div>
  );
}

export function ProductSection({ def }: { def: ProductDef }) {
  const t = TONES[def.tone];
  const Icon = def.icon;
  const hasMain = getAsset(def.main) !== null;
  const gallery = (def.gallery ?? []).filter((k) => getAsset(k) !== null);

  return (
    <section data-reveal id={def.id} aria-labelledby={`${def.id}-titre`} className={`scroll-mt-24 ${t.bg}`}>
      <div className="mx-auto max-w-[76rem] px-6 py-24">
        {/* Rangée 1 : le problème, la promesse, et le produit à l'écran */}
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div className={`min-w-0 ${def.imageLeft ? 'lg:order-2' : ''}`}>
            <p className={`inline-flex items-center gap-2 rounded-full ${t.pill} px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-white`}>
              <Icon size={14} aria-hidden />Humely {def.name} · {def.role}
            </p>
            {def.isNew && <span className={`ml-3 text-xs font-bold uppercase tracking-[0.18em] ${t.text}`}>Nouveau</span>}
            <h2 id={`${def.id}-titre`} className="mt-5 text-balance text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{def.title}</h2>
            <p className="mt-5 text-lg leading-8 text-slate-600">{def.lead}</p>
            <Link href={def.cta.href} className={`mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-semibold ${t.text} hover:opacity-80`}>{def.cta.label} <ArrowRight size={14} aria-hidden /></Link>
          </div>
          <div className={`min-w-0 ${def.imageLeft ? 'lg:order-1' : ''}`}>
            {hasMain ? <ProductShot asset={def.main} sizes="(min-width: 1024px) 560px, 100vw" /> : <InAppPanel def={def} />}
          </div>
        </div>

        {/* Rangée 2 : quatre fonctionnalités */}
        <ul className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {def.features.map((f) => (
            <li key={f.title} className={`rounded-2xl border ${t.ring} bg-white p-6 shadow-sm`}>
              <span aria-hidden className={`mb-4 block h-1.5 w-10 rounded-full ${t.bar}`} />
              <h3 className="text-base font-semibold leading-snug text-slate-900">{f.title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{f.text}</p>
            </li>
          ))}
        </ul>

        {/* Captures complémentaires : affichées seulement quand les fichiers existent */}
        {gallery.length > 0 && (
          <div className={`mt-10 grid gap-6 ${gallery.length > 1 ? 'md:grid-cols-2' : ''}`}>
            {gallery.map((k) => <ProductShot key={k} asset={k} plain sizes="(min-width: 768px) 560px, 100vw" />)}
          </div>
        )}

        {/* Rangée 3 : ce que vous en retirez, et la place du produit dans la plateforme */}
        <div className="mt-12 grid gap-8 lg:grid-cols-[1.25fr_1fr]">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-[0.18em] text-slate-500">Ce que vous en retirez</h3>
            <ul className="mt-4 space-y-3">
              {def.benefits.map((b) => (
                <li key={b} className="flex gap-3 leading-7 text-slate-700"><Check size={18} aria-hidden className={`mt-1.5 shrink-0 ${t.check}`} />{b}</li>
              ))}
            </ul>
          </div>
          <div className={`self-start rounded-2xl ${t.soft} p-6`}>
            <h3 className="text-sm font-bold uppercase tracking-[0.18em] text-slate-500">Avec les autres produits</h3>
            <p className="mt-3 text-sm leading-6 text-slate-700">{def.connects.text}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {def.connects.links.map((l) => (
                <Link key={l.href} href={l.href} className={`inline-flex min-h-9 items-center rounded-full border bg-white px-3.5 text-xs font-semibold transition-colors ${t.chip}`}>{l.label}</Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
