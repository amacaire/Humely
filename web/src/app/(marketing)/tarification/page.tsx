import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check, Clock } from 'lucide-react';
import { MarketingFooter } from '../../../components/marketing/MarketingFooter';
import { MarketingHeader } from '../../../components/marketing/MarketingHeader';
import { HomeFaq } from '../../../components/marketing/home/HomeFaq';
import { SectionNav } from '../../../components/marketing/risque/SectionNav';
import { Benchmark } from '../../../components/marketing/tarifs/Benchmark';
import { NeedsPicker } from '../../../components/marketing/tarifs/NeedsPicker';
import { PlanTable } from '../../../components/marketing/tarifs/PlanTable';
import { PriceStudio } from '../../../components/marketing/tarifs/PriceStudio';
import { TarifsMotion } from '../../../components/marketing/tarifs/TarifsMotion';
import { VERIFIED_ON, VERIFIED_ON_ISO } from '../../../components/marketing/tarifs/benchmark';
import { BRICKS, FAQ, PARTNER_POINTS, PROFILES, REASSURANCE, SECTIONS, STEPS, UPGRADES } from '../../../components/marketing/tarifs/content';
import { OG_IMAGES } from '../../../lib/marketing-og';
import { PRICING_PLANS, planById } from '../../../lib/pricing';
import { SITE_URL } from '../../../lib/site';
import '../../../components/marketing/home/home.css';
import '../../../components/marketing/tarifs/tarifs.css';

const TITLE = 'Tarifs Humely : simulation de phishing et sensibilisation, dès 2 € HT';
const DESCRIPTION = 'Trois offres à prix affiché, dès 2 € HT par collaborateur et par mois. Calculez votre tarif exact et comparez Humely aux solutions de sensibilisation du marché.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/tarification' },
  openGraph: {
    images: OG_IMAGES,
    title: 'Tarifs Humely · Essentiel, Pro et Entreprise',
    description: 'Des prix affichés et calculés selon votre effectif, un essai de 14 jours sans carte bancaire, et un comparatif sourcé des solutions du marché.',
    url: '/tarification',
    type: 'website',
    locale: 'fr_FR',
  },
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebPage', name: TITLE, description: DESCRIPTION, url: `${SITE_URL}/tarification`, inLanguage: 'fr-FR', dateModified: VERIFIED_ON_ISO, isPartOf: { '@type': 'WebSite', name: 'Humely', url: SITE_URL } },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Accueil', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Tarifs', item: `${SITE_URL}/tarification` },
      ],
    },
    {
      '@type': 'Product',
      name: 'Humely',
      description: 'Plateforme de simulation de phishing, de sensibilisation à la cybersécurité et de pilotage du risque humain.',
      brand: { '@type': 'Brand', name: 'Humely' },
      offers: PRICING_PLANS.map((p) => ({
        '@type': 'Offer',
        name: `Humely ${p.name}`,
        url: `${SITE_URL}/tarification#offres`,
        priceCurrency: 'EUR',
        price: p.perEmployee,
        priceSpecification: { '@type': 'UnitPriceSpecification', price: p.perEmployee, priceCurrency: 'EUR', unitText: 'collaborateur par mois', valueAddedTaxIncluded: false },
      })),
    },
    { '@type': 'FAQPage', mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
  ],
};


const MAX_RATE = Math.max(...STEPS.map((s) => s.rate));

function Eyebrow({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return <p className={`hm-eyebrow ${light ? 'text-mist' : 'text-slate-500'}`}><span className={light ? 'text-violet-300' : 'text-violet-700'}>—</span> {children}</p>;
}

function Lede({ id, eyebrow, title, text, light = false }: { id: string; eyebrow: string; title: string; text?: React.ReactNode; light?: boolean }) {
  return (
    <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:items-end lg:gap-16">
      <div>
        <Eyebrow light={light}>{eyebrow}</Eyebrow>
        <h2 id={id} data-split className={`hm-h2 hm-h2--md mt-5 max-w-[18ch] ${light ? 'text-white' : ''}`}>{title}</h2>
      </div>
      {text && <p data-up className={`hm-lead ${light ? 'text-mist' : 'text-slate-600'}`}>{text}</p>}
    </div>
  );
}

/** Hero figure: the three rates as steps at their true proportions, with what each level is for. */
function Staircase() {
  return (
    <figure data-hero-in="stairs" className="m-0">
      <div className="grid h-[21rem] grid-cols-3 items-end gap-2.5 sm:h-[27rem] sm:gap-4">
        {STEPS.map((s) => {
          const pro = s.id === 'pro';
          return (
            <div key={s.id} className="flex h-full flex-col justify-end">
              <div data-step-text className="mb-3">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">{s.verb}</p>
                <p className="mt-0.5 text-[1.05rem] font-semibold tracking-[-0.02em] sm:text-[1.2rem]">{s.name}</p>
                <p className="mt-0.5 text-[12px] leading-4 text-slate-500">minimum {s.minimum} € HT / mois</p>
              </div>
              <div data-step-bar className={`tf-step relative flex flex-col justify-between rounded-t-[18px] p-3.5 sm:p-5 ${pro ? 'bg-violet-700 text-white' : s.id === 'entreprise' ? 'bg-ink text-white' : 'bg-white text-ink ring-1 ring-hairline'}`} style={{ height: `${Math.round((s.rate / MAX_RATE) * 78)}%` }}>
                <p className="leading-none">
                  <span className="text-[2.4rem] font-semibold tracking-[-0.05em] sm:text-[3.6rem]"><span data-step-rate={s.rate}>{s.rate}</span> €</span>
                </p>
                <p className={`hidden text-[12.5px] leading-4 sm:block ${pro || s.id === 'entreprise' ? 'text-white/75' : 'text-slate-500'}`}>HT par collaborateur et par mois</p>
              </div>
            </div>
          );
        })}
      </div>
      <figcaption className="border-t border-ink/80 pt-3 text-[12.5px] leading-5 text-slate-500">Prix HT par collaborateur et par mois, hauteurs proportionnelles. Chaque offre contient la précédente.</figcaption>
    </figure>
  );
}

export default function TarificationPage() {
  return (
    <main className="hm min-h-screen bg-paper text-ink">
      {/* Static, server-authored JSON, never user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-violet-700 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
      <MarketingHeader current="tarifs" />
      <TarifsMotion />

      <div id="contenu">
        {/* ============ 1 · Héros ============ */}
        <section aria-labelledby="hero-titre" className="relative overflow-hidden">
          <div className="mx-auto grid max-w-[78rem] items-end gap-14 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-16 lg:pb-24 lg:pt-20">
            <div className="min-w-0">
              <p data-hero-in="eyebrow" className="hm-eyebrow text-slate-500"><span className="text-violet-700">Tarifs</span> · Essentiel, Pro, Entreprise</p>
              <h1 id="hero-titre" data-hero-title className="hm-h1 mt-6 max-w-[16ch] text-[clamp(2.4rem,4.6vw,4rem)]">
                Toute la maîtrise du risque humain. <span className="text-violet-700">Un tarif qui évolue avec votre organisation.</span>
              </h1>
              <p data-hero-in="copy" className="hm-lead mt-7 max-w-[48ch] text-slate-600">Une même plateforme, trois niveaux : lancer la sensibilisation, l’automatiser et piloter le risque, puis encadrer les accès et rendre des comptes. Le prix suit votre nombre de collaborateurs, et le montant affiché est celui qui sera facturé.</p>
              <div data-hero-in="cta" className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link href="/signup" className="hm-btn hm-btn-primary">Essayer 14 jours <ArrowRight size={16} aria-hidden /></Link>
                <a href="#offres" className="hm-btn hm-btn-outline">Calculer mon tarif</a>
              </div>
            </div>
            <Staircase />
          </div>
          <div className="mx-auto max-w-[78rem] px-5 pb-10 sm:px-8">
            <ul data-hero-in="reassure" aria-label="Conditions" className="flex flex-wrap gap-x-7 gap-y-2 border-t border-hairline pt-5">
              {REASSURANCE.map((r) => <li key={r} className="flex items-center gap-2 text-[14px] text-slate-700"><Check size={15} aria-hidden className="text-violet-700" />{r}</li>)}
            </ul>
          </div>
        </section>

        <SectionNav sections={SECTIONS} bg="bg-paper" border="border-hairline" focus="focus-visible:ring-violet-600" ring="rgb(124 58 237 / 0.3)" />

        {/* ============ 2 · Offres et calcul ============ */}
        <section id="offres" aria-labelledby="offres-titre" className="scroll-mt-28">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-24">
            <Lede id="offres-titre" eyebrow="Offres et calcul" title="Trois offres. Un calcul que vous pouvez refaire." text="Indiquez votre effectif : les trois offres se recalculent avec la règle appliquée au paiement. Prix mensuel, montant annuel, prix par collaborateur et minimum sont toujours nommés comme tels." />
            <div className="mt-12 lg:mt-14"><PriceStudio /></div>
            <p className="mt-8 text-[14px] leading-6 text-slate-600">Plus de 2 000 collaborateurs, plusieurs organisations à gérer, des conditions de contrat particulières ? <Link href="/contact?sujet=devis" className="hm-link font-medium">Demander un devis</Link></p>
          </div>
        </section>

        {/* ============ 3 · Ce qui change d'une offre à l'autre ============ */}
        <section id="evolution" aria-labelledby="evolution-titre" className="scroll-mt-28 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-24">
            <Lede id="evolution-titre" eyebrow="Ce qui change" title="Ce que vous gagnez en montant d’un cran." text="Pas la liste complète : seulement ce qui change réellement d’une offre à la suivante, et ce que cela coûte en plus." />
            <div className="mt-14 space-y-16">
              {UPGRADES.map((u) => {
                const from = planById(u.from);
                const to = planById(u.to);
                const delta = to.perEmployee - from.perEmployee;
                return (
                  <article key={u.to} data-upgrade aria-labelledby={`up-${u.to}`} className="grid gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
                    <div className="lg:sticky lg:top-40 lg:self-start">
                      <div className="flex items-center gap-4">
                        <span className="text-[1.35rem] font-semibold tracking-[-0.03em] text-slate-400">{from.name}</span>
                        <span className="relative h-px flex-1 bg-hairline">
                          <span data-upgrade-line className="absolute inset-0 origin-left bg-violet-600" />
                          <span className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-violet-50 px-2.5 py-0.5 font-mono text-[11.5px] text-violet-800">+{delta} € HT / collab. / mois</span>
                          <ArrowRight size={16} aria-hidden className="absolute -right-1 -top-2 text-violet-600" />
                        </span>
                        <h3 id={`up-${u.to}`} className="text-[1.35rem] font-semibold tracking-[-0.03em]">{to.name}</h3>
                      </div>
                      <p className="mt-6 text-[1.35rem] font-semibold leading-snug tracking-[-0.02em]">{u.headline}</p>
                      <p className="mt-3 text-[14px] leading-6 text-slate-600">Minimum mensuel : {to.minimum} € HT au lieu de {from.minimum} €.</p>
                    </div>
                    <ul className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
                      {u.gains.map((g) => (
                        <li key={g.title} data-gain className="border-t border-hairline pt-4">
                          <p className="flex items-center gap-2 font-semibold tracking-[-0.01em]">
                            {'soon' in g && g.soon ? <Clock size={16} aria-hidden className="text-amber-700" /> : <Check size={16} aria-hidden className="text-violet-700" />}
                            {g.title}
                          </p>
                          <p className="mt-1.5 text-[14.5px] leading-6 text-slate-600">{g.text}</p>
                        </li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>

            <div id="comparatif" className="mt-24 scroll-mt-28">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <h3 className="text-[clamp(1.4rem,2.3vw,1.9rem)] font-semibold leading-tight tracking-[-0.03em]">Tout ce qui est inclus, offre par offre</h3>
                <p className="text-[13.5px] text-slate-500">Chaque offre contient la précédente.</p>
              </div>
              <div data-up className="mt-8"><PlanTable /></div>
            </div>
          </div>
        </section>

        {/* ============ 4 · La plateforme ============ */}
        <section id="plateforme" aria-labelledby="plateforme-titre" className="scroll-mt-28 bg-ink text-white">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-28">
            <Lede id="plateforme-titre" light eyebrow="La plateforme" title="Quatre briques. Une seule plateforme pour maîtriser le risque humain." text="Ce qu’une simulation révèle, la formation le corrige, le pilotage le mesure, et Sentinel vérifie les comptes. Toutes les briques ne sont pas dans toutes les offres : chacune indique où elle est incluse." />
            <ol className="mt-16 grid gap-px overflow-hidden rounded-[20px] bg-white/10 ring-1 ring-white/10 md:grid-cols-2 lg:grid-cols-4">
              {BRICKS.map((b, i) => (
                <li key={b.name} data-brick className="flex flex-col bg-ink p-6 sm:p-7">
                  <p className="font-mono text-[12px] text-mist">0{i + 1}</p>
                  <p className="mt-6 text-[2rem] font-semibold leading-none tracking-[-0.04em]">{b.verb}</p>
                  <p className="mt-3 flex items-center gap-2 text-[15px] font-semibold"><span aria-hidden className={`h-2 w-2 rounded-full ${b.dot}`} />Humely {b.name}</p>
                  <p className="mt-3 flex-1 text-[14.5px] leading-6 text-white/75">{b.text}</p>
                  <p className="mt-6 border-t border-white/10 pt-4 text-[13px] leading-5 text-violet-200">{b.where}</p>
                  <Link href={b.href} className="hm-link hm-link--light mt-3 text-[14px]">Découvrir {b.name}</Link>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ============ 5 · Le marché ============ */}
        <section id="marche" aria-labelledby="marche-titre" className="scroll-mt-28">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-24">
            <Lede
              id="marche-titre"
              eyebrow="Comparatif du marché"
              title="Humely face aux autres solutions, sources à l’appui."
              text={<>Sept solutions, six familles de fonctions, d’après les pages officielles de chaque éditeur lues le {VERIFIED_ON}. Ce qui n’y figure pas est marqué « non documenté », jamais « absent ».</>}
            />
            <div className="mt-12"><Benchmark /></div>
          </div>
        </section>

        {/* ============ 6 · Pour qui ============ */}
        <section id="profils" aria-labelledby="profils-titre" className="scroll-mt-28 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-24">
            <Lede id="profils-titre" eyebrow="Pour qui" title="Choisissez selon vos besoins, pas selon votre taille." text="Une petite structure régulée peut avoir besoin d’Entreprise ; une grande organisation peut démarrer avec Essentiel. Reconnaissez-vous dans un profil, ou répondez à quatre questions." />
            <div className="mt-14 grid gap-px overflow-hidden rounded-[20px] bg-hairline ring-1 ring-hairline lg:grid-cols-3">
              {PROFILES.map((p) => {
                const plan = planById(p.plan);
                return (
                  <article key={p.title} data-up className="flex flex-col bg-white p-6 sm:p-8">
                    <h3 className="text-[1.3rem] font-semibold tracking-[-0.02em]">{p.title}</h3>
                    <p className="mt-2 text-[14.5px] leading-6 text-slate-600">{p.who}</p>
                    <ul className="mt-5 flex-1 space-y-2">
                      {p.needs.map((n) => <li key={n} className="flex gap-2 text-[14.5px] leading-6 text-slate-700"><Check size={15} aria-hidden className="mt-1 shrink-0 text-violet-700" />{n}</li>)}
                    </ul>
                    <p className="mt-6 border-t border-hairline pt-4 text-[14px]">Offre adaptée : <span className="font-semibold text-ink">{plan.name}</span> <span className="text-slate-500">· {plan.perEmployee} € HT par collaborateur et par mois</span></p>
                  </article>
                );
              })}
            </div>
            <div className="mt-12 lg:mx-auto lg:max-w-[52rem]"><NeedsPicker /></div>
          </div>
        </section>

        {/* ============ 7 · Partenaires ============ */}
        <section id="partenaires" aria-labelledby="partenaires-titre" className="scroll-mt-28">
          <div className="mx-auto grid max-w-[78rem] gap-10 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16 lg:py-24">
            <div>
              <Eyebrow>Cabinets, revendeurs, prestataires</Eyebrow>
              <h2 id="partenaires-titre" data-split className="hm-h2 hm-h2--sm mt-5 max-w-[16ch]">Vous accompagnez plusieurs clients ?</h2>
              <p data-up className="mt-6 max-w-[46ch] leading-7 text-slate-600">Une offre partenaires existe. Elle est activée cabinet par cabinet avec l’équipe Humely, et ses conditions de revente sont précisées avec chaque partenaire.</p>
              <div data-up className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="/partenaire" className="hm-btn hm-btn-primary">Découvrir l’offre partenaires <ArrowRight size={16} aria-hidden /></Link>
                <Link href="/contact?sujet=partenaire" className="hm-btn hm-btn-outline">Parler à l’équipe</Link>
              </div>
            </div>
            <ul className="grid gap-px self-start overflow-hidden rounded-[20px] bg-hairline ring-1 ring-hairline sm:grid-cols-2">
              {PARTNER_POINTS.map((p, i) => (
                <li key={p.title} data-up className={`bg-white p-5 sm:p-6 ${i === PARTNER_POINTS.length - 1 ? 'sm:col-span-2' : ''}`}>
                  <p className="font-semibold tracking-[-0.01em]">{p.title}</p>
                  <p className="mt-1.5 text-[14.5px] leading-6 text-slate-600">{p.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ============ 8 · Questions ============ */}
        <section id="faq" aria-labelledby="faq-titre" className="scroll-mt-28 bg-white">
          <div className="mx-auto grid max-w-[78rem] gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16 lg:py-24">
            <div className="lg:sticky lg:top-40 lg:self-start">
              <Eyebrow>Questions</Eyebrow>
              <h2 id="faq-titre" data-split className="hm-h2 hm-h2--sm mt-5 max-w-[14ch]">Les questions sur les prix.</h2>
              <p data-up className="mt-6 max-w-[40ch] leading-7 text-slate-600">Une situation particulière ? <Link href="/contact?sujet=tarification" className="hm-link">Écrivez à l’équipe</Link>.</p>
            </div>
            <HomeFaq items={FAQ} />
          </div>
        </section>

        {/* ============ 9 · Conclusion ============ */}
        <section aria-labelledby="fin-titre" className="bg-ink text-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <h2 id="fin-titre" data-split className="hm-h2 max-w-[16ch]">Le bon niveau de maîtrise du risque humain commence ici.</h2>
            <p data-up className="hm-lead mt-6 max-w-[50ch] text-mist">Quatorze jours avec toutes les fonctions ouvertes, sans carte bancaire. Vous choisissez votre offre ensuite, au prix affiché.</p>
            <div data-up className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link href="/signup" className="hm-btn hm-btn-primary">Essayer Humely 14 jours <ArrowRight size={16} aria-hidden /></Link>
              <Link href="/contact?sujet=devis" className="hm-btn hm-btn-ghost">Demander un devis</Link>
            </div>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
