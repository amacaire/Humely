import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight, Check, ChevronDown, ExternalLink, MinusCircle } from 'lucide-react';
import { ButtonLink } from '../ui';

/**
 * Building blocks shared by the compliance space (hub, NIS2, RGPD, ISO 27001). They carry the identity of the site
 * (pills, soft gradients, blobs, shimmer headline, rounded panels, dark brand-ink closing band) and nothing editorial:
 * every page composes its own sections around them, with its own arguments and its own layout.
 */

/** French typography: a no-break space before : ; ? ! » % € and after «, so punctuation never starts a line. */
export const fr = (text: string) => text.replace(/ ([:;?!»%€])/g, ' $1').replace(/« /g, '« ').replace(/(\d) (h|jours?|mois|ans)\b/g, '$1 $2');

export type Tone = 'violet' | 'emerald' | 'indigo';

/** Literal class names (Tailwind cannot see dynamically built ones). */
export const TONES: Record<Tone, { eyebrow: string; hero: string; blobA: string; blobB: string; pill: string; shimmer: string; soft: string; border: string; chip: string; link: string; bar: string; ring: string }> = {
  violet: {
    eyebrow: 'text-violet-700', hero: 'from-violet-50', blobA: 'bg-violet-200/50', blobB: 'bg-indigo-200/50', pill: 'bg-violet-700',
    shimmer: 'from-violet-700 via-indigo-600 to-fuchsia-600', soft: 'bg-violet-50/60', border: 'border-violet-100', chip: 'bg-violet-100 text-violet-800',
    link: 'text-violet-700 hover:text-violet-600', bar: 'bg-violet-500', ring: 'ring-violet-200',
  },
  emerald: {
    eyebrow: 'text-emerald-700', hero: 'from-emerald-50', blobA: 'bg-emerald-200/50', blobB: 'bg-indigo-200/40', pill: 'bg-emerald-700',
    shimmer: 'from-emerald-700 via-teal-600 to-indigo-600', soft: 'bg-emerald-50/60', border: 'border-emerald-100', chip: 'bg-emerald-100 text-emerald-800',
    link: 'text-emerald-700 hover:text-emerald-600', bar: 'bg-emerald-500', ring: 'ring-emerald-200',
  },
  indigo: {
    eyebrow: 'text-indigo-700', hero: 'from-indigo-50', blobA: 'bg-indigo-200/50', blobB: 'bg-sky-200/50', pill: 'bg-indigo-700',
    shimmer: 'from-indigo-700 via-violet-600 to-sky-600', soft: 'bg-indigo-50/60', border: 'border-indigo-100', chip: 'bg-indigo-100 text-indigo-800',
    link: 'text-indigo-700 hover:text-indigo-600', bar: 'bg-indigo-500', ring: 'ring-indigo-200',
  },
};

/* ───────────────────────── Hero ───────────────────────── */

export function ComplianceHero({ tone, pill, icon: Icon, title, accent, lead, primary, secondary, checks, aside }: {
  tone: Tone;
  pill: string;
  icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
  /** The beginning of the H1, then `accent` in the shimmer gradient. */
  title: string;
  accent: string;
  lead: string;
  primary: { href: string; label: string };
  secondary: { href: string; label: string };
  checks: string[];
  aside: ReactNode;
}) {
  const t = TONES[tone];
  return (
    <section data-reveal aria-labelledby="hero-titre" className={`relative overflow-hidden bg-gradient-to-b ${t.hero} via-white to-white`}>
      <div aria-hidden className={`marketing-blob pointer-events-none absolute -left-24 top-10 h-96 w-96 rounded-full ${t.blobA} blur-3xl`} />
      <div aria-hidden className={`marketing-blob pointer-events-none absolute -right-20 top-40 h-96 w-96 rounded-full ${t.blobB} blur-3xl`} />
      <div className="relative mx-auto grid max-w-[76rem] grid-cols-1 gap-14 px-6 pb-20 pt-16 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-24">
        <div className="min-w-0">
          <p className={`inline-flex items-center gap-2 rounded-full ${t.pill} px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-white`}><Icon size={13} aria-hidden />{fr(pill)}</p>
          <h1 id="hero-titre" className="mt-6 text-balance text-4xl font-bold leading-[1.15] tracking-tight text-slate-900 sm:text-5xl">
            {fr(title)}{' '}
            <span className={`marketing-shimmer bg-gradient-to-r ${t.shimmer} bg-clip-text text-transparent`}>{fr(accent)}</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">{fr(lead)}</p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <ButtonLink href={primary.href} size="lg">{primary.label} <ArrowRight size={16} aria-hidden /></ButtonLink>
            <ButtonLink href={secondary.href} variant="secondary" size="lg">{secondary.label}</ButtonLink>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
            {checks.map((c) => <li key={c} className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />{fr(c)}</li>)}
          </ul>
        </div>
        <div className="min-w-0">{aside}</div>
      </div>
    </section>
  );
}

/* ───────────────────────── Titles ───────────────────────── */

export function SectionTitle({ tone, eyebrow, id, children, lead, className = '' }: { tone: Tone; eyebrow: string; id: string; children: string; lead?: string; className?: string }) {
  return (
    <div className={className}>
      <p className={`text-xs font-bold uppercase tracking-[0.18em] ${TONES[tone].eyebrow}`}>{fr(eyebrow)}</p>
      <h2 id={id} className="mt-4 max-w-3xl text-balance text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{fr(children)}</h2>
      {lead && <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">{fr(lead)}</p>}
    </div>
  );
}

/* ───────────────────────── Levels of contribution ───────────────────────── */

export type Level = 'direct' | 'indirect' | 'none';
const LEVELS: Record<Level, { label: string; cls: string }> = {
  direct: { label: 'Contribue directement', cls: 'bg-indigo-100 text-indigo-800' },
  indirect: { label: 'Contribue indirectement', cls: 'bg-sky-100 text-sky-800' },
  none: { label: 'Non couvert', cls: 'bg-slate-100 text-slate-700' },
};

export function LevelBadge({ level, label }: { level: Level; label?: string }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${LEVELS[level].cls}`}>{fr(label ?? LEVELS[level].label)}</span>;
}

/** One line that explains the three labels, shown wherever they are used. */
export function LevelLegend() {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600">
      <span className="font-semibold text-slate-700">Lecture des repères :</span>
      <span className="inline-flex items-center gap-2"><LevelBadge level="direct" /> Humely met en œuvre ou documente l’élément visé</span>
      <span className="inline-flex items-center gap-2"><LevelBadge level="indirect" /> Humely fournit une donnée utile, à intégrer à votre dispositif</span>
      <span className="inline-flex items-center gap-2"><LevelBadge level="none" /> hors du produit</span>
    </p>
  );
}

/* ───────────────────────── Limits ───────────────────────── */

/** "What Humely does not cover": one panel, a title on the left and a plain list on the right, never cards. */
export function ComplianceLimits({ tone, id = 'perimetre', eyebrow = 'Les limites', title, intro, items }: { tone: Tone; id?: string; eyebrow?: string; title: string; intro: string; items: { title: string; text: string }[] }) {
  const t = TONES[tone];
  return (
    <section data-reveal aria-labelledby={`${id}-titre`} id={id} className="scroll-mt-24">
      <div className="mx-auto max-w-[76rem] px-6 py-24">
        <div className="grid gap-12 rounded-3xl border border-slate-200 bg-slate-50/70 p-8 sm:p-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <div>
            <p className={`text-xs font-bold uppercase tracking-[0.18em] ${t.eyebrow}`}>{fr(eyebrow)}</p>
            <h2 id={`${id}-titre`} className="mt-4 text-balance text-3xl font-bold tracking-tight text-slate-900">{fr(title)}</h2>
            <p className="mt-5 text-base leading-7 text-slate-600">{fr(intro)}</p>
          </div>
          <ul className="divide-y divide-slate-200">
            {items.map((i) => (
              <li key={i.title} className="flex gap-4 py-5 first:pt-0 last:pb-0">
                <MinusCircle size={18} aria-hidden className="mt-1 shrink-0 text-slate-500" />
                <div>
                  <h3 className="font-semibold text-slate-900">{fr(i.title)}</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-600">{fr(i.text)}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── FAQ ───────────────────────── */

export type FaqItem = { q: string; a: string };

export function faqJsonLd(items: FaqItem[]) {
  return { '@type': 'FAQPage', mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) };
}

export function ComplianceFaq({ tone, title, items }: { tone: Tone; title: string; items: FaqItem[] }) {
  return (
    <section data-reveal aria-labelledby="faq-titre" className="mx-auto max-w-3xl px-6 pb-24">
      <p className={`text-xs font-bold uppercase tracking-[0.18em] ${TONES[tone].eyebrow}`}>Questions fréquentes</p>
      <h2 id="faq-titre" className="mt-4 text-balance text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{fr(title)}</h2>
      <div className="mt-10 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
        {items.map((f) => (
          <details key={f.q} className="group">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-left font-semibold text-slate-900 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400">
              {fr(f.q)}
              <ChevronDown size={18} aria-hidden className="shrink-0 text-slate-600 transition-transform group-open:rotate-180" />
            </summary>
            <p className="px-6 pb-6 text-sm leading-6 text-slate-600">{fr(f.a)}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

/* ───────────────────────── Closing ───────────────────────── */

/** Official sources and the legal note: small, honest, last before the closing band. */
export function ComplianceSources({ note, sources }: { note: string; sources: { label: string; href: string }[] }) {
  return (
    <section aria-label="Sources et avertissement" className="mx-auto max-w-4xl px-6 pb-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm leading-6 text-slate-600">
        <p>{fr(note)}</p>
        <p className="mt-4 text-xs font-semibold uppercase tracking-[0.14em] text-slate-600">Sources officielles</p>
        <ul className="mt-2 space-y-1">
          {sources.map((s) => (
            <li key={s.href}>
              <a href={s.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-medium text-indigo-700 underline-offset-2 hover:underline">
                {fr(s.label)} <ExternalLink size={12} aria-hidden /><span className="sr-only">(nouvel onglet)</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Links to the other pages of the space, each with its own sentence (never the same line twice). */
export function ComplianceSeeAlso({ items }: { items: { href: string; label: string; text: string }[] }) {
  return (
    <nav aria-label="Autres référentiels" className="mx-auto max-w-4xl px-6 pb-20">
      <ul className="grid gap-4 sm:grid-cols-2">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-6 transition-colors hover:border-indigo-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">
              <span className="flex items-center justify-between gap-3 font-semibold text-slate-900">{fr(i.label)}<ArrowRight size={16} aria-hidden className="shrink-0 text-indigo-600 transition-transform group-hover:translate-x-0.5" /></span>
              <span className="mt-2 text-sm leading-6 text-slate-600">{fr(i.text)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The single dark band of the page: a precise promise and the two real channels (trial, quote). */
export function ComplianceCta({ title, text, extra }: { title: string; text: string; extra?: { href: string; label: string } }) {
  return (
    <section data-reveal aria-labelledby="cta-titre" className="px-4 pb-16 sm:px-6">
      <div className="relative mx-auto max-w-[76rem] overflow-hidden rounded-3xl bg-[#1E1B4B] px-6 py-20 text-center sm:px-12">
        <div aria-hidden className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />
        <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-indigo-500/25 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 right-0 h-80 w-80 rounded-full bg-violet-500/30 blur-3xl" />
        <div className="relative">
          <h2 id="cta-titre" className="mx-auto max-w-2xl text-balance text-3xl font-bold tracking-tight text-white sm:text-4xl">{fr(title)}</h2>
          <p className="mx-auto mt-5 max-w-xl text-lg leading-8 text-indigo-100">{fr(text)}</p>
          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <ButtonLink href="/signup" variant="inverse" size="lg">Essayer 14 jours <ArrowRight size={16} aria-hidden /></ButtonLink>
            <ButtonLink href="/contact?sujet=devis" variant="inverse-outline" size="lg">Demander un devis</ButtonLink>
          </div>
          {extra && <p className="mt-6 text-sm"><Link href={extra.href} className="font-semibold text-indigo-100 underline underline-offset-4 hover:text-white">{fr(extra.label)}</Link></p>}
        </div>
      </div>
    </section>
  );
}
