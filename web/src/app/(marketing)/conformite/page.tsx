import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Activity, GraduationCap, Radar, ShieldCheck, Target } from 'lucide-react';
import { MarketingHeader } from '../../../components/marketing/MarketingHeader';
import { MarketingFooter } from '../../../components/marketing/MarketingFooter';
import { MarketingMotion } from '../../../components/marketing/MarketingMotion';
import { COMPLIANCE_PAGES } from '../../../components/marketing/compliance/pages';
import {
  ComplianceCta, ComplianceFaq, ComplianceHero, ComplianceSources, SectionTitle, faqJsonLd, fr, type FaqItem,
} from '../../../components/marketing/compliance/parts';
import { OG_IMAGES } from '../../../lib/marketing-og';
import { SITE_URL } from '../../../lib/site';

const TITLE = 'Conformité : NIS2, RGPD et ISO 27001 · Humely';
const DESCRIPTION = 'Comment Humely accompagne votre démarche NIS2, RGPD et ISO 27001 : former les équipes, mesurer le risque humain et documenter vos actions, limites comprises.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/conformite' },
  openGraph: { images: OG_IMAGES, title: TITLE, description: DESCRIPTION, url: '/conformite', type: 'website', locale: 'fr_FR' },
};

const FAQ: FaqItem[] = [
  {
    q: 'Quelle différence entre NIS2, le RGPD et ISO 27001 ?',
    a: 'NIS2 est une directive européenne sur la cybersécurité des entités essentielles et importantes ; sa transposition française est en cours. Le RGPD est un règlement européen sur la protection des données personnelles, applicable à tous les organismes qui en traitent. ISO 27001 est une norme volontaire, certifiable, qui décrit un système de management de la sécurité de l’information.',
  },
  {
    q: 'Par où commencer si plusieurs référentiels me concernent ?',
    a: 'Par ce qu’ils ont en commun : des personnes formées, une mesure régulière, des traces. Un seul programme de sensibilisation, bien suivi, alimente les trois démarches. Vous adaptez ensuite le vocabulaire et les pièces à fournir à chaque cas.',
  },
  {
    q: 'Un seul outil suffit-il pour être conforme aux trois ?',
    a: 'Non. Chacun de ces référentiels demande des politiques, des mesures techniques, des procédures et une gouvernance qu’aucun logiciel de sensibilisation ne remplace. Humely couvre le volet facteur humain : former, tester, mesurer et documenter. Les pages de chaque référentiel disent précisément jusqu’où.',
  },
];

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'CollectionPage', name: TITLE, description: DESCRIPTION, url: `${SITE_URL}/conformite`, inLanguage: 'fr-FR', isPartOf: { '@type': 'WebSite', name: 'Humely', url: SITE_URL } },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Accueil', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Conformité', item: `${SITE_URL}/conformite` },
      ],
    },
    faqJsonLd(FAQ),
  ],
};

/** The three entry doors: each starts from the question its reader actually asks. */
const DOORS = [
  {
    page: COMPLIANCE_PAGES[0],
    question: 'Ma direction doit-elle superviser la cybersécurité ?',
    text: 'La directive fait de la formation une mesure minimale et de la direction un acteur responsable. Voyez ce qu’elle attend des personnes, où en est la loi française et ce que Humely couvre.',
    tint: 'border-violet-200 bg-violet-50/60 hover:border-violet-400', chip: 'bg-violet-100 text-violet-800', cta: 'text-violet-700',
  },
  {
    page: COMPLIANCE_PAGES[1],
    question: 'Puis-je démontrer que mes équipes protègent les données ?',
    text: 'Le règlement demande des mesures appropriées, et que vous puissiez démontrer qu’elles existent. Voyez, du clic à la violation de données, ce que la sensibilisation change.',
    tint: 'border-emerald-200 bg-emerald-50/60 hover:border-emerald-400', chip: 'bg-emerald-100 text-emerald-800', cta: 'text-emerald-700',
  },
  {
    page: COMPLIANCE_PAGES[2],
    question: 'Mon système de management mesure-t-il le facteur humain ?',
    text: 'La norme attend des personnes compétentes, sensibilisées et un système mesuré, revu, amélioré. Voyez les clauses concernées et ce qu’un auditeur peut vous demander.',
    tint: 'border-indigo-200 bg-indigo-50/60 hover:border-indigo-400', chip: 'bg-indigo-100 text-indigo-800', cta: 'text-indigo-700',
  },
] as const;

const COMPARE = [
  { label: 'Nature', nis2: 'Directive européenne, à transposer en droit national', rgpd: 'Règlement européen, directement applicable', iso: 'Norme volontaire, certifiable par un organisme accrédité' },
  { label: 'Qui est visé', nis2: 'Entités essentielles et importantes de nombreux secteurs, à partir d’une certaine taille', rgpd: 'Tout organisme qui traite des données personnelles', iso: 'Tout organisme qui choisit de mettre en place un SMSI' },
  { label: 'Ce qui touche aux personnes', nis2: 'Formation de la direction ; cyberhygiène et formation parmi les mesures minimales', rgpd: 'Mesures organisationnelles appropriées ; sensibilisation et formation du personnel parmi les missions du délégué', iso: 'Compétence, sensibilisation, mesure A.6.3 sur la formation' },
  { label: 'Où en est-on', nis2: 'Transposition française en cours', rgpd: 'Applicable', iso: 'Édition 2022' },
];

const WHAT = [
  { icon: GraduationCap, tone: 'text-sky-600 bg-sky-50', name: 'Former', text: 'Cours interactifs, assignés, relancés, suivis.', href: '/produits/sensibilisation', link: 'Humely Sensibilisation' },
  { icon: Target, tone: 'text-rose-600 bg-rose-50', name: 'Éprouver', text: 'Simulations de phishing, page pédagogique après un clic.', href: '/produits/simulation', link: 'Humely Simulation' },
  { icon: Activity, tone: 'text-amber-600 bg-amber-50', name: 'Mesurer', text: 'Risque humain, tendance, comparaison avant et après formation.', href: '/produits/risques-humains', link: 'Humely Risques Humains' },
  { icon: ShieldCheck, tone: 'text-violet-600 bg-violet-50', name: 'Documenter', text: 'Rapports, certificats, archives figées, exports CSV et PDF, journal d’audit.', href: '/fonctionnalites', link: 'Toutes les fonctionnalités' },
];

export default function ConformitePage() {
  return (
    <main className="min-h-screen bg-white text-slate-900">
      <MarketingMotion />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
      <MarketingHeader current="conformite" />

      <div id="contenu">
        <ComplianceHero
          tone="violet"
          pill="Conformité · NIS2 · RGPD · ISO 27001"
          icon={ShieldCheck}
          title="Trois référentiels, un même point de départ :"
          accent="vos équipes."
          lead="NIS2, le RGPD et ISO 27001 ne demandent pas la même chose. Tous trois accordent pourtant une place aux personnes : les former, mesurer ce qui est fait, pouvoir le démontrer. Humely vous aide sur ces trois points, et dit clairement où il s’arrête."
          primary={{ href: '/signup', label: 'Essayer 14 jours' }}
          secondary={{ href: '#referentiels', label: 'Choisir mon référentiel' }}
          checks={['Former', 'Mesurer', 'Documenter']}
          aside={
            <div className="rounded-3xl border border-violet-100 bg-white p-7 shadow-2xl shadow-violet-900/10">
              <p className="text-xs font-semibold text-slate-600">Ce que Humely ne dit jamais</p>
              <ul className="mt-5 space-y-4">
                {['« Vous serez conforme. »', '« Cette preuve suffit. »', '« Humely certifie. »'].map((s) => (
                  <li key={s} className="rounded-2xl border border-slate-100 bg-slate-50 px-5 py-4 text-lg font-medium text-slate-500 line-through decoration-rose-400 decoration-2">{fr(s)}</li>
                ))}
              </ul>
              <p className="mt-6 border-t border-slate-100 pt-4 text-sm leading-6 text-slate-700">{fr('Ce que Humely dit : contribue, documente, prépare. Chaque page indique ce qui est couvert, ce qui ne l’est qu’en partie et ce qui ne l’est pas.')}</p>
            </div>
          }
        />

        {/* Trois portes d'entrée. */}
        <section data-reveal id="referentiels" aria-labelledby="portes-titre" className="mx-auto max-w-[76rem] scroll-mt-24 px-6 py-24">
          <SectionTitle tone="violet" eyebrow="Votre référentiel" id="portes-titre" lead="Chaque page part de la question que se pose son lecteur et reste dans les limites de ce que le produit fait.">Par où voulez-vous commencer ?</SectionTitle>
          <ul className="mt-14 grid gap-6 lg:grid-cols-3">
            {DOORS.map((d) => (
              <li key={d.page.href}>
                <Link href={d.page.href} className={`group flex h-full flex-col rounded-3xl border p-8 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${d.tint}`}>
                  <span className={`inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] ${d.chip}`}><d.page.icon size={13} aria-hidden />{d.page.name}</span>
                  <h3 className="mt-6 text-balance text-2xl font-bold leading-snug tracking-tight text-slate-900">{fr(d.question)}</h3>
                  <p className="mt-4 flex-1 text-sm leading-6 text-slate-600">{fr(d.text)}</p>
                  <span className={`mt-8 inline-flex items-center gap-2 font-semibold ${d.cta}`}>Lire la page {d.page.name} <ArrowRight size={16} aria-hidden className="transition-transform group-hover:translate-x-0.5" /></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* Comparaison : trois textes, trois natures. */}
        <section data-reveal aria-labelledby="compare-titre" className="bg-slate-50">
          <div className="mx-auto max-w-[76rem] px-6 py-24">
            <SectionTitle tone="violet" eyebrow="Les repères" id="compare-titre" lead="Trois textes de nature différente, un même sujet : ce que l’on demande aux personnes.">Ce que chaque référentiel dit des personnes.</SectionTitle>
            <dl className="mt-12 space-y-4 md:hidden">
              {COMPARE.map((r) => (
                <div key={r.label} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <dt className="font-semibold text-slate-900">{fr(r.label)}</dt>
                  <dd className="mt-3 space-y-3 text-sm leading-6 text-slate-600">
                    <p><span className="font-bold text-violet-700">NIS2 · </span>{fr(r.nis2)}</p>
                    <p><span className="font-bold text-emerald-700">RGPD · </span>{fr(r.rgpd)}</p>
                    <p><span className="font-bold text-indigo-700">ISO 27001 · </span>{fr(r.iso)}</p>
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-12 hidden overflow-hidden rounded-3xl border border-slate-200 bg-white md:block">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Comparaison de NIS2, du RGPD et d’ISO 27001</caption>
                <thead className="text-xs font-bold uppercase tracking-[0.14em]">
                  <tr className="border-b border-slate-200">
                    <th scope="col" className="w-40 px-6 py-4 text-slate-500"><span className="sr-only">Critère</span></th>
                    <th scope="col" className="px-6 py-4 text-violet-700">NIS2</th>
                    <th scope="col" className="px-6 py-4 text-emerald-700">RGPD</th>
                    <th scope="col" className="px-6 py-4 text-indigo-700">ISO 27001</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {COMPARE.map((r) => (
                    <tr key={r.label} className="align-top">
                      <th scope="row" className="px-6 py-5 font-semibold text-slate-900">{fr(r.label)}</th>
                      <td className="px-6 py-5 leading-6 text-slate-600">{fr(r.nis2)}</td>
                      <td className="px-6 py-5 leading-6 text-slate-600">{fr(r.rgpd)}</td>
                      <td className="px-6 py-5 leading-6 text-slate-600">{fr(r.iso)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Ce que Humely apporte aux trois : renvoie vers les produits. */}
        <section data-reveal aria-labelledby="apport-titre" className="mx-auto max-w-[76rem] px-6 py-24">
          <SectionTitle tone="violet" eyebrow="Ce qu’ils ont en commun" id="apport-titre" lead="Un même programme de sensibilisation, bien suivi, nourrit les trois démarches. Seuls changent le vocabulaire et les pièces à fournir.">Quatre gestes, trois référentiels.</SectionTitle>
          <ol className="mt-14 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {WHAT.map((w, i) => (
              <li key={w.name} className="relative">
                <span className={`flex h-12 w-12 items-center justify-center rounded-full ${w.tone}`}><w.icon size={21} aria-hidden /></span>
                <p className="mt-5 text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Étape {i + 1}</p>
                <h3 className="mt-1 text-xl font-semibold text-slate-900">{fr(w.name)}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{fr(w.text)}</p>
                <Link href={w.href} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:text-indigo-600">{fr(w.link)} <ArrowRight size={14} aria-hidden /></Link>
              </li>
            ))}
          </ol>
          <p className="mt-12 flex items-start gap-3 rounded-2xl border border-cyan-100 bg-cyan-50/60 p-5 text-sm leading-6 text-slate-700">
            <Radar size={18} aria-hidden className="mt-0.5 shrink-0 text-cyan-700" />
            <span>{fr('Pour les comptes Microsoft 365 et Active Directory, Humely Sentinel ajoute une lecture seule de la double authentification et des droits d’administration.')} <Link href="/produits/sentinel" className="font-semibold text-cyan-700 underline underline-offset-2">Découvrir Sentinel</Link>.</span>
          </p>
        </section>

        <ComplianceFaq tone="violet" title="Avant de choisir votre référentiel." items={FAQ} />

        <ComplianceSources
          note="Ces pages présentent des repères pour préparer une démarche de conformité. Elles ne constituent pas un conseil juridique et n’engagent pas Humely sur la conformité de votre organisation, qui dépend de l’ensemble de vos mesures."
          sources={[
            { label: 'NIS 2 : site de l’ANSSI', href: 'https://www.cyber.gouv.fr/la-directive-nis-2' },
            { label: 'RGPD : texte intégral par chapitres (CNIL)', href: 'https://www.cnil.fr/fr/reglement-europeen-protection-donnees' },
            { label: 'ISO/IEC 27001 : page officielle de la norme (ISO)', href: 'https://www.iso.org/standard/27001' },
          ]}
        />

        <ComplianceCta
          title="Un seul programme, trois démarches."
          text="Essayez Humely 14 jours pour lancer vos premiers cours et vos premières simulations, ou décrivez-nous les référentiels qui vous concernent."
        />
      </div>

      <MarketingFooter />
    </main>
  );
}
