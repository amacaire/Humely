import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Building2, Lock, Network, ShieldCheck, UserCog } from 'lucide-react';
import { MarketingHeader } from '../../../../components/marketing/MarketingHeader';
import { MarketingFooter } from '../../../../components/marketing/MarketingFooter';
import { MarketingMotion } from '../../../../components/marketing/MarketingMotion';
import {
  ComplianceCta, ComplianceFaq, ComplianceHero, ComplianceLimits, ComplianceSeeAlso, ComplianceSources, LevelBadge,
  SectionTitle, faqJsonLd, fr, type FaqItem, type Level,
} from '../../../../components/marketing/compliance/parts';
import { OG_IMAGES } from '../../../../lib/marketing-og';
import { SITE_URL } from '../../../../lib/site';

const TITLE = 'ISO 27001 : sensibilisation et formation de votre SMSI · Humely';
const DESCRIPTION = 'Contribuez aux exigences de compétence, de sensibilisation et de mesure de votre SMSI ISO 27001 : formation, simulations, indicateurs et traces utiles à l’audit.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/conformite/iso-27001' },
  openGraph: { images: OG_IMAGES, title: TITLE, description: DESCRIPTION, url: '/conformite/iso-27001', type: 'website', locale: 'fr_FR' },
};

const FAQ: FaqItem[] = [
  {
    q: 'Quel rôle joue la sensibilisation dans un système de management de la sécurité de l’information ?',
    a: 'Un SMSI repose sur des politiques et des mesures, mais ce sont des personnes qui les appliquent. La norme demande donc que ces personnes aient les compétences nécessaires, qu’elles connaissent la politique de sécurité et leur rôle, et que l’efficacité de l’ensemble soit mesurée puis améliorée. La sensibilisation est le lien entre le texte du SMSI et les gestes de chacun.',
  },
  {
    q: 'Quelles clauses et quelles mesures de l’Annexe A Humely peut-il alimenter ?',
    a: 'Humely fournit des éléments pour la compétence (7.2), la sensibilisation (7.3), les informations documentées (7.5), la surveillance et la mesure (9.1), la revue de direction (9.3), l’amélioration continue (10) et, dans l’Annexe A de l’édition 2022, la mesure A.6.3 sur la sensibilisation, l’éducation et la formation. Il apporte aussi un indicateur utile pour A.6.8 sur le signalement des événements. Chaque lien est détaillé plus haut, avec ses limites.',
  },
  {
    q: 'Quels enregistrements montrer à un auditeur ?',
    a: 'Le rapport de formation par personne et par cours, les certificats de fin de cours, les rapports de campagne, les archives mensuelles ou trimestrielles de la vue d’ensemble et la tendance du risque humain. Joignez-y votre programme de sensibilisation et vos comptes rendus de revue de direction : l’auditeur jugera l’ensemble de votre système, pas un export isolé.',
  },
  {
    q: 'Humely suffit-il pour satisfaire la mesure A.6.3 ?',
    a: 'Non. La mesure attend une sensibilisation adaptée aux fonctions de chacun et tenue à jour sur la politique et les procédures de votre organisme. Les cours de la bibliothèque couvrent des réflexes généraux ; il vous revient d’y relier votre propre politique, par exemple dans un cours créé dans le studio, et de justifier l’applicabilité de la mesure dans votre déclaration d’applicabilité.',
  },
  {
    q: 'Quelle édition de la norme cette page suit-elle ?',
    a: 'L’édition 2022, avec une Annexe A de 93 mesures regroupées en quatre thèmes. Si votre système s’appuie encore sur l’ancienne numérotation, la correspondance se fait avec votre consultant ou votre organisme de certification. Pour le texte exact des exigences, référez-vous à la norme elle-même.',
  },
  {
    q: 'Humely permet-il d’obtenir la certification ISO 27001 ?',
    a: 'Non. La certification est prononcée par un organisme accrédité, après un audit de l’ensemble de votre système de management. Humely vous aide à tenir et à documenter un volet de ce système, celui des personnes. Il ne délivre aucune certification et ne remplace ni votre analyse de risques, ni votre audit interne.',
  },
];

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebPage', name: TITLE, description: DESCRIPTION, url: `${SITE_URL}/conformite/iso-27001`, inLanguage: 'fr-FR', isPartOf: { '@type': 'WebSite', name: 'Humely', url: SITE_URL } },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Accueil', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Conformité', item: `${SITE_URL}/conformite` },
        { '@type': 'ListItem', position: 3, name: 'ISO 27001', item: `${SITE_URL}/conformite/iso-27001` },
      ],
    },
    faqJsonLd(FAQ),
  ],
};

/* Carte des clauses : l'objet central de la page. */
const MAP: { ref: string; title: string; level: Level }[] = [
  { ref: '7.2', title: 'Compétence', level: 'direct' },
  { ref: '7.3', title: 'Sensibilisation', level: 'direct' },
  { ref: 'A.6.3', title: 'Sensibilisation, éducation et formation', level: 'direct' },
  { ref: '9.1', title: 'Surveillance, mesure, analyse et évaluation', level: 'direct' },
  { ref: '7.5', title: 'Informations documentées', level: 'indirect' },
  { ref: '9.3', title: 'Revue de direction', level: 'indirect' },
  { ref: '10', title: 'Amélioration continue', level: 'indirect' },
  { ref: '9.2', title: 'Audit interne', level: 'none' },
];

const TRIO = [
  {
    ref: '7.2', name: 'Compétence',
    asks: 'Les personnes qui agissent sur la sécurité de l’information ont-elles les compétences nécessaires, et le sait-on ?',
    humely: 'Une note de réussite que vous réglez, le nombre de tentatives, les dates, un certificat par personne et par cours.',
    yours: 'La définition des compétences attendues pour chaque fonction.',
  },
  {
    ref: '7.3', name: 'Sensibilisation',
    asks: 'Connaissent-elles la politique de sécurité, leur contribution à l’efficacité du système et ce qu’impliquerait un écart ?',
    humely: 'Des cours interactifs, des simulations de phishing et une page pédagogique affichée juste après un clic.',
    yours: 'Votre politique elle-même. Les cours standards ne la présentent pas : un cours à créer dans le studio l’y relie.',
  },
  {
    ref: 'A.6.3', name: 'Sensibilisation, éducation et formation',
    asks: 'Chacun reçoit-il une sensibilisation et une formation adaptées à sa fonction, mises à jour avec la politique et les procédures ?',
    humely: 'Assignation par groupe, relances à la cadence choisie, programmes automatiques, cours obligatoires pour les nouveaux arrivants.',
    yours: 'Le contenu propre à vos procédures et la justification de la mesure dans votre déclaration d’applicabilité.',
  },
];

const LOOP = [
  { ref: '9.1', title: 'Mesurer', text: 'Score de risque humain avec son niveau de confiance, taux de clic, de saisie et de signalement, par période et par groupe.' },
  { ref: '7.5', title: 'Enregistrer', text: 'Archives figées chaque mois ou trimestre, rapports de campagne, export CSV de la formation.' },
  { ref: '9.3', title: 'Revoir', text: 'Une page chiffrée à joindre à l’entrée de la revue de direction. La revue elle-même se tient chez vous.' },
  { ref: '10', title: 'Améliorer', text: 'Actions prioritaires chiffrées, formation assignée, nouveau test : l’effet est comparé 30 jours plus tard quand les données suffisent.' },
];

const AUDIT: { q: string; humely: string; yours?: string }[] = [
  { q: 'Comment les personnes sont-elles sensibilisées ?', humely: 'Programme de cours, simulations et relances, tels qu’ils sont planifiés dans l’application.', yours: 'Le plan de sensibilisation et sa justification.' },
  { q: 'Qui a été formé, et quand ?', humely: 'Rapport de formation par personne et par cours, certificats, export CSV.' },
  { q: 'Comment savez-vous que c’est efficace ?', humely: 'Tendance du risque humain, comparaison avant et après une formation quand les données suffisent.', yours: 'L’interprétation et les décisions qui en découlent.' },
  { q: 'Comment les enregistrements sont-ils maîtrisés ?', humely: 'Archives figées, accès par permissions, journal des actions d’administration conservé 12 mois par défaut.', yours: 'Votre procédure de maîtrise documentaire.' },
  { q: 'Qu’a décidé la direction à partir de ces résultats ?', humely: 'Rien : Humely ne tient pas la revue de direction.', yours: 'Le compte rendu de revue, les décisions et leur suivi.' },
];

const ROLES = [
  { icon: ShieldCheck, who: 'Responsable de la sécurité des systèmes d’information', text: 'Vous tenez le SMSI et devez montrer que la part humaine est suivie : un programme, des chiffres, des enregistrements, prêts avant l’audit.' },
  { icon: UserCog, who: 'Responsable qualité ou conformité', text: 'Vous reliez les exigences aux preuves. Vous retrouvez dans les exports les rubriques que vous connaissez déjà : qui, quoi, quand, avec quel résultat.' },
  { icon: Building2, who: 'Consultant ou cabinet', text: 'Vous accompagnez plusieurs organismes vers la certification. Un portefeuille de clients, une marque de cabinet et un rapport consolidé vous évitent de reconstruire ce volet à chaque mission.' },
];

const LIMITS = [
  { title: 'La certification', text: 'Elle est prononcée par un organisme de certification accrédité, après audit de votre organisation. Humely ne délivre ni certificat ISO 27001, ni garantie de résultat.' },
  { title: 'L’analyse de risques et la déclaration d’applicabilité', text: 'Le cœur du SMSI. Humely n’identifie pas vos risques et ne choisit pas vos mesures.' },
  { title: 'L’audit interne et la revue de direction', text: 'Humely fournit des chiffres à ces deux exercices, il ne les remplace pas.' },
  { title: 'La gestion des incidents', text: 'Les mesures sur le traitement des incidents de sécurité demandent une procédure et des moyens que Humely ne couvre pas. Il mesure seulement le réflexe de signalement en simulation.' },
  { title: 'Les mesures physiques et techniques', text: 'Contrôle d’accès physique, sauvegardes, cryptographie, développement sécurisé, gestion des vulnérabilités : hors du produit.' },
  { title: 'La documentation du système', text: 'Politique, procédures, engagement des personnes : Humely n’est pas une base documentaire du SMSI et ne recueille pas d’attestation de lecture.' },
];

const SOURCES = [
  { label: 'ISO/IEC 27001, page officielle de la norme (ISO)', href: 'https://www.iso.org/standard/27001' },
];

export default function Iso27001Page() {
  return (
    <main className="min-h-screen bg-white text-slate-900">
      <MarketingMotion />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
      <MarketingHeader current="conformite" />

      <div id="contenu">
        <ComplianceHero
          tone="indigo"
          pill="Conformité · ISO/IEC 27001 · SMSI"
          icon={Lock}
          title="Donnez au facteur humain"
          accent="une place mesurable dans votre SMSI."
          lead="ISO 27001 demande que les personnes soient compétentes et sensibilisées, et que l’efficacité du système soit mesurée puis améliorée. Humely forme, simule, mesure et produit les enregistrements correspondants. Votre système de management reste le vôtre."
          primary={{ href: '/signup', label: 'Essayer 14 jours' }}
          secondary={{ href: '#perimetre', label: 'Voir ce que Humely couvre' }}
          checks={['Édition 2022', 'Enregistrements exportables', 'Aucune certification promise']}
          aside={
            <div className="rounded-3xl border border-indigo-100 bg-white p-7 shadow-2xl shadow-indigo-900/10">
              <div className="flex items-center justify-between gap-3 text-xs text-slate-600">
                <span className="inline-flex items-center gap-2 font-semibold text-slate-800"><Network size={14} aria-hidden className="text-indigo-600" />Clauses et mesure A.6.3</span>
                <span>Édition 2022</span>
              </div>
              <ul className="mt-5 divide-y divide-slate-100">
                {MAP.map((m) => (
                  <li key={m.ref} className="flex items-center gap-3 py-2.5">
                    <span className="w-14 shrink-0 rounded-md bg-indigo-50 px-2 py-1 text-center font-mono text-xs font-bold text-indigo-800">{m.ref}</span>
                    <span className="min-w-0 flex-1 text-sm font-medium leading-5 text-slate-800">{fr(m.title)}</span>
                    <span className="hidden shrink-0 sm:block"><LevelBadge level={m.level} /></span>
                    <span className="shrink-0 sm:hidden"><LevelBadge level={m.level} label={m.level === 'direct' ? 'Direct' : m.level === 'indirect' ? 'Indirect' : 'Hors produit'} /></span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-600">{fr('Classement établi par Humely à partir de ce que le produit fait réellement. Ce n’est pas une évaluation de conformité.')}</p>
            </div>
          }
        />

        {/* Trio 7.2 / 7.3 / A.6.3 : un seul panneau à trois colonnes, pas trois cartes. */}
        <section data-reveal aria-labelledby="trio-titre" className="mx-auto max-w-[76rem] px-6 py-24">
          <SectionTitle tone="indigo" eyebrow="Trois exigences voisines" id="trio-titre" lead="La norme distingue ce que les personnes savent faire, ce qu’elles savent de la politique et la formation qui les y prépare. Humely sert les trois, chacune à sa manière.">Compétence, sensibilisation, formation : ne les confondez pas.</SectionTitle>
          <div className="mt-14 overflow-hidden rounded-3xl border border-indigo-100 bg-white shadow-sm">
            <div className="grid divide-y divide-indigo-100 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
              {TRIO.map((t) => (
                <article key={t.ref} className="flex flex-col p-7 sm:p-9">
                  <p className="font-mono text-sm font-bold text-indigo-700">{t.ref}</p>
                  <h3 className="mt-1 text-xl font-semibold leading-snug text-slate-900">{fr(t.name)}</h3>
                  <p className="mt-4 text-sm italic leading-6 text-slate-600">{fr(t.asks)}</p>
                  <p className="mt-6 text-xs font-bold uppercase tracking-[0.14em] text-indigo-700">Humely apporte</p>
                  <p className="mt-2 text-sm leading-6 text-slate-800">{fr(t.humely)}</p>
                  <p className="mt-6 text-xs font-bold uppercase tracking-[0.14em] text-slate-600">Vous apportez</p>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{fr(t.yours)}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Boucle d'amélioration : mesurer, enregistrer, revoir, améliorer. */}
        <section data-reveal aria-labelledby="boucle-titre" className="bg-indigo-50/60">
          <div className="mx-auto max-w-[76rem] px-6 py-24">
            <SectionTitle tone="indigo" eyebrow="Du chiffre à l’amélioration" id="boucle-titre" lead="Un SMSI vit par ses cycles. Voici ce que Humely met dans chacune des quatre étapes qui touchent aux personnes.">De la mesure à la revue de direction.</SectionTitle>
            <ol className="mt-14 grid gap-5 lg:grid-cols-4">
              {LOOP.map((l, i) => (
                <li key={l.ref} className="relative rounded-2xl border border-indigo-100 bg-white p-6">
                  <div className="flex items-center justify-between">
                    <span className="rounded-md bg-indigo-100 px-2 py-1 font-mono text-xs font-bold text-indigo-800">{l.ref}</span>
                    <span aria-hidden className="text-2xl font-bold text-indigo-200">{i + 1}</span>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-slate-900">{fr(l.title)}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{fr(l.text)}</p>
                  {i < LOOP.length - 1 && <ArrowRight aria-hidden size={18} className="absolute -right-3.5 top-1/2 z-10 hidden -translate-y-1/2 rounded-full bg-white p-0.5 text-indigo-400 lg:block" />}
                </li>
              ))}
            </ol>
            <p className="mt-8 text-center text-sm text-slate-600">{fr('Et la boucle se referme : ce que l’on améliore se forme de nouveau, puis se mesure.')}</p>
          </div>
        </section>

        {/* La visite de l'auditeur : questions, ce que Humely fournit, ce que vous fournissez. */}
        <section data-reveal aria-labelledby="audit-titre" className="mx-auto max-w-[76rem] px-6 py-24">
          <SectionTitle tone="indigo" eyebrow="Préparer l’audit" id="audit-titre" lead="Cinq questions qu’un auditeur peut poser sur la part humaine du système, et qui répond à quoi.">Ce qu’un auditeur peut demander.</SectionTitle>
          <div className="mt-12 overflow-hidden rounded-3xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Questions d’audit, éléments fournis par Humely et éléments à fournir par l’organisme</caption>
              <thead className="bg-slate-50 text-xs font-bold uppercase tracking-[0.14em] text-slate-600">
                <tr><th scope="col" className="px-6 py-4">Question</th><th scope="col" className="hidden px-6 py-4 md:table-cell">Humely fournit</th><th scope="col" className="hidden px-6 py-4 md:table-cell">Vous fournissez</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {AUDIT.map((a) => (
                  <tr key={a.q} className="align-top">
                    <th scope="row" className="px-6 py-5 font-semibold leading-6 text-slate-900">
                      {fr(a.q)}
                      <span className="mt-3 block text-sm font-normal leading-6 text-slate-700 md:hidden"><strong className="font-semibold text-indigo-700">Humely : </strong>{fr(a.humely)}</span>
                      {a.yours && <span className="mt-2 block text-sm font-normal leading-6 text-slate-600 md:hidden"><strong className="font-semibold text-slate-800">Vous : </strong>{fr(a.yours)}</span>}
                    </th>
                    <td className="hidden px-6 py-5 leading-6 text-slate-700 md:table-cell">{fr(a.humely)}</td>
                    <td className="hidden px-6 py-5 leading-6 text-slate-600 md:table-cell">{a.yours ? fr(a.yours) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Selon votre rôle. */}
        <section data-reveal aria-labelledby="roles-titre" className="bg-slate-50">
          <div className="mx-auto max-w-[76rem] px-6 py-24">
            <SectionTitle tone="indigo" eyebrow="Selon votre rôle" id="roles-titre">Qui s’en sert, et pour quoi faire.</SectionTitle>
            <div className="mt-12 divide-y divide-slate-200 rounded-3xl border border-slate-200 bg-white">
              {ROLES.map((r) => (
                <div key={r.who} className="grid gap-4 p-7 sm:grid-cols-[3.5rem_16rem_1fr] sm:items-start sm:gap-8 sm:p-8">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 text-indigo-700"><r.icon size={21} aria-hidden /></span>
                  <h3 className="text-lg font-semibold leading-snug text-slate-900">{fr(r.who)}</h3>
                  <p className="leading-7 text-slate-600">{fr(r.text)}</p>
                </div>
              ))}
            </div>
            <p className="mt-6 text-sm text-slate-600">{fr('Vous êtes cabinet ou revendeur ?')} <Link href="/partenaire" className="font-semibold text-indigo-700 underline underline-offset-2 hover:text-indigo-600">Découvrir l’offre pour les cabinets</Link>.</p>
          </div>
        </section>

        <ComplianceLimits
          tone="indigo"
          title="Un SMSI se construit ailleurs. Humely l’alimente."
          intro="La norme certifie un système de management, pas un logiciel. Voici ce qui reste à votre organisme, à votre consultant ou à votre organisme de certification."
          items={LIMITS}
        />

        <ComplianceFaq tone="indigo" title="ISO 27001 et sensibilisation : vos questions." items={FAQ} />

        <ComplianceSources
          note="Cette page présente des repères pour préparer un audit. Elle reprend les numéros et les intitulés de l’édition 2022 sans reproduire la norme, dont le texte est protégé : référez-vous à la norme pour les exigences exactes. Elle ne constitue pas un avis de conformité et n’engage pas Humely sur l’issue d’un audit."
          sources={SOURCES}
        />

        <ComplianceSeeAlso items={[
          { href: '/conformite/nis2', label: 'NIS2', text: 'Si votre organisation est aussi visée par la directive, le SMSI en devient un support naturel. Voyez ce qu’elle attend de la direction.' },
          { href: '/conformite/rgpd', label: 'RGPD', text: 'Les données personnelles que votre SMSI protège relèvent aussi du règlement. Voyez le lien entre sécurité et responsabilité.' },
        ]} />

        <ComplianceCta
          title="Alimentez votre prochaine revue avec des chiffres."
          text="Lancez le suivi du risque humain pendant l’essai de 14 jours, puis exportez un premier rapport pour votre revue de direction. Ou décrivez-nous votre système : nous vous dirons ce qu’il couvre."
          extra={{ href: '/produits/risques-humains', label: 'Découvrir Humely Risques Humains' }}
        />
      </div>

      <MarketingFooter />
    </main>
  );
}
