import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check, Scale } from 'lucide-react';
import { MarketingHeader } from '../../../../components/marketing/MarketingHeader';
import { MarketingFooter } from '../../../../components/marketing/MarketingFooter';
import { MarketingMotion } from '../../../../components/marketing/MarketingMotion';
import {
  ComplianceCta, ComplianceFaq, ComplianceHero, ComplianceLimits, ComplianceSeeAlso, ComplianceSources, LevelBadge, LevelLegend,
  SectionTitle, faqJsonLd, fr, type FaqItem, type Level,
} from '../../../../components/marketing/compliance/parts';
import { OG_IMAGES } from '../../../../lib/marketing-og';
import { SITE_URL } from '../../../../lib/site';

const TITLE = 'Sensibilisation RGPD des collaborateurs · Humely';
const DESCRIPTION = 'Aidez vos collaborateurs à protéger les données personnelles : formation, simulations de phishing, suivi et éléments documentés pour votre démarche RGPD.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/conformite/rgpd' },
  openGraph: { images: OG_IMAGES, title: TITLE, description: DESCRIPTION, url: '/conformite/rgpd', type: 'website', locale: 'fr_FR' },
};

const FAQ: FaqItem[] = [
  {
    q: 'Pourquoi former les collaborateurs quand on doit respecter le RGPD ?',
    a: 'Parce que la sécurité des données dépend aussi de ceux qui les manipulent. Un message piégé, une saisie d’identifiants sur une fausse page, et l’accès à des données personnelles peut être ouvert à un tiers. Le RGPD demande des mesures techniques et organisationnelles adaptées au risque : former les équipes en est une, parmi d’autres.',
  },
  {
    q: 'Le RGPD impose-t-il explicitement une formation ?',
    a: 'Pas en ces termes pour tous les organismes. Le texte demande des mesures appropriées, que le responsable du traitement doit pouvoir démontrer (articles 24 et 32), et confie au délégué à la protection des données la mission de contrôler, entre autres, la sensibilisation et la formation du personnel (article 39). Tous les organismes n’ont pas de délégué. Dans la pratique, former les équipes est l’une des mesures organisationnelles les plus courantes.',
  },
  {
    q: 'Comment une simulation de phishing s’articule-t-elle avec la protection des données de mes salariés ?',
    a: 'Une simulation traite des données personnelles : l’adresse, le nom, et les comportements observés. Elle suppose une finalité claire, une information préalable des salariés (et, en France, souvent du comité social et économique) et une durée de conservation limitée. Humely limite la collecte, masque les petits groupes et pseudonymise les résultats individuels après la durée que vous choisissez. L’information des salariés reste à votre charge.',
  },
  {
    q: 'Quelles données personnelles Humely traite-t-il ?',
    a: 'Pour chaque collaborateur : adresse e-mail, prénom, nom et groupe, puis les comportements observés pendant les simulations et les formations. Rien d’autre n’est demandé. Vous pouvez exporter l’ensemble des données d’une personne et les effacer depuis sa fiche, et exporter ou supprimer celles de l’organisation entière.',
  },
  {
    q: 'Que puis-je montrer pour documenter ma démarche ?',
    a: 'Le rapport de formation par personne et par cours (exportable en CSV), les certificats de fin de cours, les rapports de campagne, les archives mensuelles ou trimestrielles de la vue d’ensemble et la tendance du risque humain. Ils montrent ce que vous avez fait et comment cela évolue. Ils complètent votre registre, vos politiques et vos analyses, sans les remplacer.',
  },
  {
    q: 'Humely garantit-il ma conformité au RGPD ?',
    a: 'Non. La conformité au RGPD recouvre un registre des traitements, des bases légales, l’information des personnes, des analyses d’impact, des contrats de sous-traitance, des mesures techniques et la gestion des violations. Humely vous aide sur un point précis : préparer les personnes et le prouver par des éléments concrets.',
  },
];

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebPage', name: TITLE, description: DESCRIPTION, url: `${SITE_URL}/conformite/rgpd`, inLanguage: 'fr-FR', isPartOf: { '@type': 'WebSite', name: 'Humely', url: SITE_URL } },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Accueil', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Conformité', item: `${SITE_URL}/conformite` },
        { '@type': 'ListItem', position: 3, name: 'RGPD', item: `${SITE_URL}/conformite/rgpd` },
      ],
    },
    faqJsonLd(FAQ),
  ],
};

/* La chaîne des responsabilités : quatre articles qui s'emboîtent. */
const CHAIN = [
  { art: 'Article 5, § 2', title: 'Démontrer', text: 'Le responsable du traitement respecte les principes et doit pouvoir le démontrer.' },
  { art: 'Article 24', title: 'Choisir et revoir des mesures', text: 'Des mesures techniques et organisationnelles appropriées, réexaminées et mises à jour si nécessaire.' },
  { art: 'Article 32', title: 'Sécuriser selon le risque', text: 'Un niveau de sécurité adapté au risque, y compris une évaluation régulière de l’efficacité des mesures.' },
  { art: 'Article 39', title: 'Sensibiliser et contrôler', text: 'Parmi les missions du délégué à la protection des données : la sensibilisation et la formation du personnel.' },
];

/* Du clic à la violation : où la sensibilisation agit, et où elle n'agit plus. */
const PATH: { step: string; title: string; text: string; zone: 'before' | 'after' }[] = [
  { step: '1', title: 'Un message piégé arrive', text: 'Faux document partagé, fausse facture, fausse alerte de messagerie.', zone: 'before' },
  { step: '2', title: 'Une personne clique ou saisit ses identifiants', text: 'C’est le moment que la sensibilisation cherche à changer : reconnaître, ne pas cliquer, signaler.', zone: 'before' },
  { step: '3', title: 'Un tiers accède à des données', text: 'Selon les droits du compte et les protections techniques en place.', zone: 'after' },
  { step: '4', title: 'Il y a violation de données', text: 'Une divulgation ou un accès non autorisé à des données personnelles (article 4, point 12).', zone: 'after' },
  { step: '5', title: 'Notification à la CNIL', text: 'Dans les meilleurs délais et, si possible, 72 h au plus tard, sauf absence de risque pour les personnes (article 33).', zone: 'after' },
];

const QUOTES = [
  {
    art: 'Article 5, § 2',
    quote: 'Le responsable du traitement est responsable du respect du paragraphe 1 et est en mesure de démontrer que celui-ci est respecté (responsabilité).',
    meaning: 'Faire ne suffit pas : il faut pouvoir montrer. C’est le rôle des éléments conservés : rapport de formation, certificats, archives.',
  },
  {
    art: 'Article 32, § 1, point d',
    quote: '… une procédure visant à tester, à analyser et à évaluer régulièrement l’efficacité des mesures techniques et organisationnelles pour assurer la sécurité du traitement.',
    meaning: 'Pour la part humaine de la sécurité, les simulations et le suivi du risque humain donnent un test répété, comparable d’une période à l’autre.',
  },
  {
    art: 'Article 39, § 1, point b',
    quote: '… la sensibilisation et la formation du personnel participant aux opérations de traitement, et les audits s’y rapportant.',
    meaning: 'Citée parmi les missions du délégué à la protection des données. Humely lui donne un outil pour les organiser et les suivre.',
  },
];

const ROLES: { ref: string; who: string; says: string; humely: string; level: Level }[] = [
  {
    ref: 'Articles 5 et 24', who: 'Le responsable du traitement',
    says: 'Mettre en œuvre des mesures appropriées, les réexaminer, et être en mesure de le démontrer.',
    humely: 'Des traces datées de la formation dispensée, et une mesure répétée du risque humain.',
    level: 'indirect',
  },
  {
    ref: 'Article 32, § 1 et 2', who: 'Le responsable et le sous-traitant',
    says: 'Un niveau de sécurité adapté au risque, dont une évaluation régulière de l’efficacité des mesures.',
    humely: 'Le test régulier de la part humaine. Chiffrement, disponibilité des données et rétablissement après incident ne relèvent pas de Humely. Sentinel, en lecture seule, montre l’état de la double authentification des comptes Microsoft.',
    level: 'indirect',
  },
  {
    ref: 'Article 32, § 4', who: 'Toute personne agissant sous l’autorité du responsable et ayant accès aux données',
    says: 'Des mesures pour que ces personnes ne traitent les données que sur instruction.',
    humely: 'Former, relancer, suivre. L’instruction elle-même (charte, contrat, habilitation) est un document de votre organisation : Humely ne recueille pas d’engagement signé.',
    level: 'indirect',
  },
  {
    ref: 'Article 39, § 1, point b', who: 'Le délégué à la protection des données, lorsqu’il y en a un',
    says: 'Contrôler le respect du règlement, dont la sensibilisation et la formation du personnel et les audits associés.',
    humely: 'Un outil pour organiser la sensibilisation, suivre qui a été formé et exporter le suivi.',
    level: 'direct',
  },
];

const SAFEGUARDS = [
  { title: 'Peu de données', text: 'Adresse e-mail, prénom, nom, groupe. Les scores individuels sont réservés aux personnes qui en ont la permission.' },
  { title: 'Des petits groupes protégés', text: 'En dessous du seuil de confidentialité que vous réglez, les résultats d’un groupe ne sont pas détaillés.' },
  { title: 'Une conservation que vous choisissez', text: 'Passé la durée définie, les résultats individuels de simulation sont pseudonymisés chaque nuit ; les totaux restent.' },
  { title: 'Les droits des personnes', text: 'Export complet des données d’un collaborateur, effacement depuis sa fiche, chacun inscrit au journal d’audit.' },
  { title: 'Des accès maîtrisés', text: 'Permissions fines vérifiées côté serveur, double authentification possible, obligatoire si vous le décidez.' },
  { title: 'Une sortie prévue', text: 'Export de toutes les données en JSON, suppression de l’organisation après un délai de 30 jours pendant lequel vous pouvez annuler.' },
];

const YOUR_SIDE = [
  'Informer les salariés de la simulation et de sa finalité, et consulter le comité social et économique quand c’est requis.',
  'Inscrire ces traitements à votre registre, avec leur durée de conservation.',
  'Choisir le seuil de confidentialité et la durée de pseudonymisation adaptés à votre taille.',
];

const LIMITS = [
  { title: 'Le registre des traitements et les analyses d’impact', text: 'Humely ne tient pas votre registre et ne réalise pas d’analyse d’impact.' },
  { title: 'Les bases légales et l’information des personnes', text: 'Le choix de la base légale, la rédaction des mentions et l’information de vos salariés relèvent de vous.' },
  { title: 'La désignation d’un délégué et le conseil juridique', text: 'Humely n’en tient pas lieu.' },
  { title: 'La notification des violations', text: 'Les articles 33 et 34 supposent une procédure interne : constat, évaluation du risque, notification à la CNIL, information des personnes. Humely ne gère aucune violation.' },
  { title: 'Les mesures techniques', text: 'Chiffrement, sauvegardes, cloisonnement, journalisation de vos propres systèmes : hors du produit.' },
  { title: 'Les contrats de sous-traitance', text: 'La relation avec vos autres prestataires n’est pas couverte.' },
];

const SOURCES = [
  { label: 'RGPD, texte intégral par chapitres (CNIL)', href: 'https://www.cnil.fr/fr/reglement-europeen-protection-donnees' },
  { label: 'Règlement (UE) 2016/679 sur EUR-Lex', href: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj/fra' },
];

export default function RgpdPage() {
  return (
    <main className="min-h-screen bg-white text-slate-900">
      <MarketingMotion />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
      <MarketingHeader current="conformite" />

      <div id="contenu">
        <ComplianceHero
          tone="emerald"
          pill="Conformité · RGPD · Règlement (UE) 2016/679"
          icon={Scale}
          title="Protégez les données personnelles"
          accent="en préparant celles et ceux qui les manipulent."
          lead="Le RGPD demande des mesures techniques et organisationnelles adaptées au risque, et que vous puissiez le démontrer. Former les équipes en est une, parmi d’autres : un message piégé suffit parfois à ouvrir l’accès à des données qui ne devaient pas sortir. Humely vous aide à former, à mesurer et à garder une trace de ce travail."
          primary={{ href: '/signup', label: 'Essayer 14 jours' }}
          secondary={{ href: '#clic', label: 'Du clic à la violation' }}
          checks={['Données minimales', 'Conservation que vous réglez', 'Limites annoncées']}
          aside={
            <div className="rounded-3xl border border-emerald-100 bg-white p-7 shadow-2xl shadow-emerald-900/10">
              <p className="text-xs font-semibold text-slate-600">Quatre articles, une même chaîne</p>
              <ol className="mt-6">
                {CHAIN.map((c, i) => (
                  <li key={c.art} className="relative flex gap-4 pb-6 last:pb-0">
                    {i < CHAIN.length - 1 && <span aria-hidden className="absolute left-[15px] top-9 h-[calc(100%-1.5rem)] w-px bg-emerald-200" />}
                    <span aria-hidden className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-800">{i + 1}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-700">{fr(c.art)}</p>
                      <p className="mt-0.5 font-semibold text-slate-900">{fr(c.title)}</p>
                      <p className="mt-1 text-sm leading-6 text-slate-600">{fr(c.text)}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="mt-6 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-600">{fr('Humely fournit des éléments à chaque niveau de cette chaîne. Il n’en remplit aucun à lui seul.')}</p>
            </div>
          }
        />

        {/* Du clic à la violation : le parcours complet, avec la frontière de ce que la sensibilisation change. */}
        <section data-reveal id="clic" aria-labelledby="clic-titre" className="mx-auto max-w-[76rem] scroll-mt-24 px-6 py-24">
          <SectionTitle tone="emerald" eyebrow="Du clic à la violation" id="clic-titre" lead="Une violation de données ne commence pas toujours par une faille technique. Voici où la sensibilisation intervient, et où elle ne peut plus rien.">Ce que la formation change, et ce qu’elle ne change pas.</SectionTitle>
          <ol className="mt-14 grid gap-4 lg:grid-cols-5">
            {PATH.map((p) => (
              <li key={p.step} className={`relative rounded-2xl border p-5 ${p.zone === 'before' ? 'border-emerald-200 bg-emerald-50/70' : 'border-slate-200 bg-slate-50'}`}>
                <span aria-hidden className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${p.zone === 'before' ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'}`}>{p.step}</span>
                <h3 className="mt-4 font-semibold leading-snug text-slate-900">{fr(p.title)}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{fr(p.text)}</p>
              </li>
            ))}
          </ol>
          <div className="mt-6 grid gap-4 lg:grid-cols-5">
            <p className="rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white lg:col-span-2">{fr('Là où Humely agit : étapes 1 et 2, avant l’accès aux données.')}</p>
            <p className="rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm text-slate-700 lg:col-span-3">{fr('Au-delà : mesures techniques, droits d’accès, procédure de violation. Cela se prépare ailleurs.')}</p>
          </div>
        </section>

        {/* Le texte lui-même : trois extraits vérifiés sur le texte officiel (CNIL), chacun traduit en pratique. */}
        <section data-reveal aria-labelledby="texte-titre" className="bg-emerald-50/50">
          <div className="mx-auto max-w-[76rem] px-6 py-24">
            <SectionTitle tone="emerald" eyebrow="Ce que dit le texte" id="texte-titre" lead="Trois passages du règlement, cités tels qu’ils sont publiés par la CNIL, et ce qu’ils changent pour vous.">Le RGPD parle de preuve, d’efficacité et de personnel.</SectionTitle>
            <div className="mt-14 space-y-8">
              {QUOTES.map((q) => (
                <figure key={q.art} className="grid gap-6 lg:grid-cols-[1.25fr_1fr] lg:gap-14">
                  <blockquote className="border-l-4 border-emerald-500 pl-6">
                    <p className="text-xl font-medium leading-9 text-slate-900">{fr(`« ${q.quote} »`)}</p>
                    <figcaption className="mt-3 text-xs font-bold uppercase tracking-[0.14em] text-emerald-700">RGPD · {fr(q.art)}</figcaption>
                  </blockquote>
                  <p className="self-center text-base leading-7 text-slate-700">{fr(q.meaning)}</p>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* Qui doit quoi : quatre destinataires, quatre portées. */}
        <section data-reveal aria-labelledby="roles-titre" className="mx-auto max-w-[76rem] px-6 py-24">
          <SectionTitle tone="emerald" eyebrow="Qui est visé" id="roles-titre" lead="Chaque article s’adresse à quelqu’un de précis. Confondre les destinataires, c’est promettre ce qu’un outil ne peut pas tenir.">Quatre destinataires, quatre portées.</SectionTitle>
          <div className="mt-8"><LevelLegend /></div>
          <div aria-hidden className="mt-10 hidden gap-10 px-8 pb-3 text-xs font-bold uppercase tracking-[0.14em] text-slate-500 lg:grid lg:grid-cols-[14rem_1fr_1.2fr]">
            <span>Article et destinataire</span><span>Ce que le texte demande</span><span>Ce que Humely apporte</span>
          </div>
          <ul className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-3xl border border-slate-200 lg:mt-0">
            {ROLES.map((r) => (
              <li key={r.ref} className="grid gap-5 bg-white p-6 sm:p-8 lg:grid-cols-[14rem_1fr_1.2fr] lg:gap-10">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-700">{fr(r.ref)}</p>
                  <p className="mt-2 font-semibold leading-snug text-slate-900">{fr(r.who)}</p>
                  <div className="mt-3"><LevelBadge level={r.level} /></div>
                </div>
                <p className="text-sm leading-7 text-slate-600"><span className="mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-slate-500 lg:hidden">Ce que le texte demande</span>{fr(r.says)}</p>
                <p className="text-sm leading-7 text-slate-800"><span className="mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-emerald-700 lg:hidden">Ce que Humely apporte</span>{fr(r.humely)}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Humely traite aussi des données : ce que le produit fait, ce que vous faites. */}
        <section data-reveal aria-labelledby="humely-titre" className="bg-slate-50">
          <div className="mx-auto max-w-[76rem] px-6 py-24">
            <SectionTitle tone="emerald" eyebrow="Utiliser Humely, en règle" id="humely-titre" lead="Une simulation de phishing traite elle-même des données de vos salariés. Voici comment Humely limite ce traitement, et ce qui vous revient.">Un outil de sensibilisation doit lui aussi respecter le RGPD.</SectionTitle>
            <div className="mt-14 grid gap-12 lg:grid-cols-[1.4fr_1fr]">
              <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
                {SAFEGUARDS.map((s) => (
                  <li key={s.title} className="flex gap-3">
                    <Check size={18} aria-hidden className="mt-1 shrink-0 text-emerald-600" />
                    <div>
                      <h3 className="font-semibold text-slate-900">{fr(s.title)}</h3>
                      <p className="mt-1 text-sm leading-6 text-slate-600">{fr(s.text)}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="rounded-3xl border border-emerald-200 bg-white p-7">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-700">De votre côté</p>
                <ul className="mt-4 space-y-4 text-sm leading-6 text-slate-700">
                  {YOUR_SIDE.map((y) => <li key={y} className="flex gap-3"><ArrowRight size={14} aria-hidden className="mt-1.5 shrink-0 text-emerald-600" />{fr(y)}</li>)}
                </ul>
                <p className="mt-6 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-600">{fr('Le détail de notre traitement des données figure dans la')} <Link href="/rgpd" className="font-semibold text-emerald-700 underline underline-offset-2">politique RGPD de Humely</Link>.</p>
              </div>
            </div>
          </div>
        </section>

        <ComplianceLimits
          tone="emerald"
          title="Le RGPD est un édifice. Humely en est une pièce."
          intro="La sensibilisation ne remplace aucune obligation juridique, organisationnelle ou technique. Voici ce qui n’est pas dans le produit."
          items={LIMITS}
        />

        <ComplianceFaq tone="emerald" title="RGPD et sensibilisation : vos questions." items={FAQ} />

        <ComplianceSources
          note="Cette page présente des repères pour une démarche de sécurité des données. Elle ne constitue pas un conseil juridique et n’engage pas Humely sur la conformité de votre organisation. Pour votre situation, rapprochez-vous de votre délégué à la protection des données ou d’un juriste."
          sources={SOURCES}
        />

        <ComplianceSeeAlso items={[
          { href: '/conformite/nis2', label: 'NIS2', text: 'Si votre secteur est concerné, la directive ajoute la gouvernance et des mesures de gestion des risques.' },
          { href: '/conformite/iso-27001', label: 'ISO 27001', text: 'Pour organiser ces mesures dans un système de management et les faire auditer.' },
        ]} />

        <ComplianceCta
          title="Un premier cours, une première simulation, une première trace."
          text="Essayez Humely 14 jours sur une petite équipe, règlez le seuil de confidentialité et la conservation, puis exportez le suivi. Ou parlez-nous de votre contexte."
          extra={{ href: '/produits/simulation', label: 'Découvrir Humely Simulation' }}
        />
      </div>

      <MarketingFooter />
    </main>
  );
}
