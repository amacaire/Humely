import type { Metadata } from 'next';
import { CalendarClock, ClipboardCheck, FileText, Landmark, Users } from 'lucide-react';
import { MarketingHeader } from '../../../../components/marketing/MarketingHeader';
import { MarketingFooter } from '../../../../components/marketing/MarketingFooter';
import { MarketingMotion } from '../../../../components/marketing/MarketingMotion';
import { ProductShot } from '../../../../components/marketing/ProductShot';
import {
  ComplianceCta, ComplianceFaq, ComplianceHero, ComplianceLimits, ComplianceSeeAlso, ComplianceSources, LevelBadge, LevelLegend,
  SectionTitle, faqJsonLd, fr, type FaqItem, type Level,
} from '../../../../components/marketing/compliance/parts';
import { OG_IMAGES } from '../../../../lib/marketing-og';
import { SITE_URL } from '../../../../lib/site';

const TITLE = 'Sensibilisation NIS2 : préparez le facteur humain · Humely';
const DESCRIPTION = 'Préparez votre organisation à NIS2 : formation et sensibilisation à la cybersécurité, mesure du risque humain, suivi et éléments documentés pour votre démarche.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/conformite/nis2' },
  openGraph: { images: OG_IMAGES, title: TITLE, description: DESCRIPTION, url: '/conformite/nis2', type: 'website', locale: 'fr_FR' },
};

/** Date of the status shown in the hero. To be re-checked (cyber.gouv.fr) at each publication. */
const STATUS_AS_OF = 'novembre 2026';

const FAQ: FaqItem[] = [
  {
    q: 'Mon organisation est-elle concernée par NIS2 ?',
    a: 'Cela dépend de votre secteur d’activité et de votre taille. La directive vise des entités dites essentielles ou importantes, dans de nombreux secteurs, à partir d’une certaine taille. Humely ne peut pas le déterminer à votre place : l’ANSSI publie des informations pour vérifier votre situation, et votre conseil juridique ou votre RSSI tranchera.',
  },
  {
    q: 'Faut-il attendre la loi française pour former ses équipes ?',
    a: 'Non. La loi précisera les obligations applicables en France, mais la formation à la cybersécurité est une mesure utile dès maintenant, et d’autres textes y conduisent déjà, comme l’obligation de sécurité du RGPD. Commencer tôt laisse le temps de former, de mesurer et de corriger avant qu’un contrôle ne soit possible.',
  },
  {
    q: 'La formation des salariés est-elle obligatoire avec NIS2 ?',
    a: 'Parmi les mesures minimales de gestion des risques que la directive énumère figurent la cyberhygiène de base et la formation à la cybersécurité (article 21). Elle impose en outre une formation aux membres de la direction et encourage les entités à proposer des formations similaires à leurs salariés, régulièrement (article 20). Les modalités exactes dépendront du texte français.',
  },
  {
    q: 'Comment Humely aide-t-il concrètement ?',
    a: 'Humely permet d’assigner des cours à des groupes, de relancer les retardataires, de lancer des simulations de phishing et de suivre l’évolution du risque humain dans le temps. Les résultats s’exportent en CSV ou en PDF, avec un certificat par personne. Cela couvre le volet formation et sensibilisation, et seulement lui.',
  },
  {
    q: 'Que peut-on présenter à un contrôle ou à un client ?',
    a: 'Des éléments qui montrent ce que vous avez fait : rapport de formation par personne et par cours, certificats de fin de cours, rapports de campagne, archives mensuelles ou trimestrielles de la vue d’ensemble, journal des actions d’administration. Ils documentent votre démarche. Ils ne remplacent ni votre politique de sécurité, ni vos autres mesures.',
  },
  {
    q: 'Humely garantit-il la conformité à NIS2 ?',
    a: 'Non, et aucun logiciel de sensibilisation ne le peut. NIS2 couvre la continuité d’activité, la chaîne d’approvisionnement, la cryptographie, la gestion des incidents et leur notification, entre autres. Humely vous aide sur un seul volet, le facteur humain, et l’indique clairement.',
  },
];

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebPage', name: TITLE, description: DESCRIPTION, url: `${SITE_URL}/conformite/nis2`, inLanguage: 'fr-FR', isPartOf: { '@type': 'WebSite', name: 'Humely', url: SITE_URL } },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Accueil', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Conformité', item: `${SITE_URL}/conformite` },
        { '@type': 'ListItem', position: 3, name: 'NIS2', item: `${SITE_URL}/conformite/nis2` },
      ],
    },
    faqJsonLd(FAQ),
  ],
};

const TIMELINE = [
  { when: 'Décembre 2022', title: 'La directive est publiée', text: 'Directive (UE) 2022/2555. Les États membres devaient la transposer avant le 17 octobre 2024.' },
  { when: 'Mars et septembre 2025', title: 'Deux étapes parlementaires', text: 'Le projet de loi relatif à la résilience des infrastructures critiques et au renforcement de la cybersécurité est adopté par le Sénat, puis voté en commission à l’Assemblée nationale.' },
  { when: `À ce jour (${STATUS_AS_OF})`, title: 'La loi n’est pas promulguée', text: 'Les obligations ne s’imposeront qu’après la loi, ses décrets et ses arrêtés. Se préparer reste possible, et utile.' },
];

const CHANGES = [
  { title: 'Davantage d’entités concernées', text: 'NIS2 s’applique à des entités dites essentielles ou importantes, dans de nombreux secteurs, à partir d’une certaine taille. Des organisations jusque-là hors périmètre découvrent qu’elles sont visées.' },
  { title: 'Des mesures minimales à mettre en place', text: 'L’article 21 en énumère au moins dix : analyse des risques, gestion des incidents, continuité, chaîne d’approvisionnement, cyberhygiène et formation, cryptographie, accès, authentification multifacteur… La formation en fait partie, elle n’est pas seule.' },
  { title: 'Une direction responsable', text: 'Les organes de direction approuvent ces mesures, en supervisent la mise en œuvre et peuvent être tenus responsables des manquements (article 20). Ses membres doivent eux-mêmes suivre une formation.' },
  { title: 'Des incidents à signaler vite', text: 'Pour un incident important : une alerte précoce sous 24 h, une notification sous 72 h, un rapport final au plus tard un mois après (article 23). Cela suppose que vos équipes reconnaissent un incident et le fassent remonter.' },
];

const READING: { ref: string; text: string; need: string; humely: string; level: Level }[] = [
  {
    ref: 'Article 20, § 2', text: 'Direction et salariés formés',
    need: 'Les membres de la direction suivent une formation, et l’organisation en propose une comparable à ses salariés, à intervalles réguliers.',
    humely: 'Assigner des cours à un groupe ou à toute l’organisation, relancer, suivre les fins de cours. La bibliothèque de 9 cours s’adresse aux salariés ; un contenu pour la direction se crée dans le studio de cours.',
    level: 'direct',
  },
  {
    ref: 'Article 21, § 2, point g', text: 'Cyberhygiène et formation',
    need: 'Des pratiques de base apprises, puis rappelées.',
    humely: 'Cours interactifs, simulations de phishing, page pédagogique affichée juste après un clic, rappels à la cadence que vous choisissez.',
    level: 'direct',
  },
  {
    ref: 'Article 21, § 2, point f', text: 'Évaluer l’efficacité des mesures',
    need: 'Savoir si ce qui est mis en place fonctionne.',
    humely: 'Score de risque humain avec son niveau de confiance, tendance, comparaison avant et après une formation à 30 jours quand les données suffisent. Cela mesure l’efficacité de la sensibilisation, pas celle de vos autres mesures.',
    level: 'direct',
  },
  {
    ref: 'Article 21, § 2, point b', text: 'Gestion des incidents',
    need: 'Des équipes qui reconnaissent un message suspect et le signalent.',
    humely: 'Mesure du taux de signalement pendant les simulations. La gestion de l’incident lui-même (analyse, notification) reste à votre charge.',
    level: 'indirect',
  },
  {
    ref: 'Article 21, § 2, point i', text: 'Ressources humaines et accès',
    need: 'Des nouveaux arrivants formés, des accès maîtrisés.',
    humely: 'Cours obligatoires, rôles et permissions dans Humely. Sentinel, en lecture seule, montre l’état de la double authentification et des comptes à privilèges de Microsoft 365 et d’Active Directory ; il ne corrige rien.',
    level: 'indirect',
  },
];

const SITUATIONS = [
  {
    icon: Landmark,
    title: 'Votre direction doit être formée',
    context: 'Huit dirigeants, des agendas chargés, aucune session commune possible.',
    action: 'Vous créez dans le studio un cours court sur le rôle de la direction dans votre cybersécurité, vous l’assignez à ce groupe et vous programmez les relances.',
    keep: 'Le rapport de formation du groupe et un certificat par personne.',
  },
  {
    icon: Users,
    title: 'Vos salariés doivent être sensibilisés, régulièrement',
    context: 'Cent à quelques centaines de personnes, des arrivées et des départs toute l’année.',
    action: 'Un programme automatique alterne simulations et cours ; les nouveaux arrivants reçoivent les cours obligatoires que vous avez désignés.',
    keep: 'Le suivi de chaque personne et de chaque cours, exportable en CSV.',
  },
  {
    icon: ClipboardCheck,
    title: 'Un donneur d’ordre vous demande ce que vous faites',
    context: 'Un client important interroge ses fournisseurs sur leur niveau de cybersécurité.',
    action: 'Vous répondez avec des faits : part des équipes formée, fréquence, évolution du risque. Humely ne remplit pas votre questionnaire à votre place.',
    keep: 'Une archive trimestrielle en PDF et les exports CSV correspondants.',
  },
];

const RECORDS = [
  { name: 'Rapport de formation', what: 'Par personne et par cours : statut, note, tentatives, dates d’inscription, de début et de fin.', format: 'Écran, CSV' },
  { name: 'Certificat de fin de cours', what: 'Nom de la personne, cours suivi, date, logo de votre organisation.', format: 'PDF' },
  { name: 'Rapport de campagne', what: 'Résultat d’une simulation : messages envoyés, clics, saisies, signalements.', format: 'PDF, CSV' },
  { name: 'Archives de rapports', what: 'La vue d’ensemble figée chaque mois ou chaque trimestre, relue telle qu’elle a été produite, jamais recalculée.', format: 'PDF' },
  { name: 'Journal d’audit', what: 'Qui a modifié quel droit, quel réglage, quel export, et quand. Conservé 12 mois par défaut.', format: 'Consultation dans l’application' },
];

const LIMITS = [
  { title: 'Analyse des risques et politiques de sécurité', text: 'Humely mesure le risque humain. Votre analyse de risques, votre politique et la décision d’approbation par la direction restent à écrire et à tenir.' },
  { title: 'Continuité d’activité, sauvegardes et gestion de crise', text: 'Aucune fonction de Humely ne concerne la reprise après incident.' },
  { title: 'Sécurité de la chaîne d’approvisionnement', text: 'Humely n’évalue pas vos fournisseurs.' },
  { title: 'Acquisition, développement et vulnérabilités', text: 'Hors du produit.' },
  { title: 'Cryptographie', text: 'Hors du produit.' },
  { title: 'Notification des incidents', text: 'Humely n’émet aucune alerte vers l’ANSSI ou le CSIRT. Le délai de 24 h puis de 72 h se tient avec votre propre procédure.' },
];

const SOURCES = [
  { label: 'Directive (UE) 2022/2555, texte officiel sur EUR-Lex', href: 'https://eur-lex.europa.eu/eli/dir/2022/2555/oj/fra' },
  { label: 'ANSSI : la directive NIS 2 et l’avancement de la transposition', href: 'https://www.cyber.gouv.fr/la-directive-nis-2' },
];

export default function Nis2Page() {
  return (
    <main className="min-h-screen bg-white text-slate-900">
      <MarketingMotion />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
      <MarketingHeader current="conformite" />

      <div id="contenu">
        <ComplianceHero
          tone="violet"
          pill="Conformité · NIS2 · Directive (UE) 2022/2555"
          icon={Landmark}
          title="Préparez votre organisation à NIS2"
          accent="en commençant par le facteur humain."
          lead="La directive NIS2 place la formation à la cybersécurité parmi les mesures minimales de gestion des risques, et fait porter à la direction la responsabilité de les superviser. Humely vous aide à former vos équipes, à suivre le risque humain et à garder une trace claire de ce que vous faites."
          primary={{ href: '/signup', label: 'Essayer 14 jours' }}
          secondary={{ href: '#perimetre', label: 'Voir ce que Humely couvre' }}
          checks={['Formation et simulations', 'Exports CSV et PDF', 'Limites annoncées']}
          aside={
            <div className="rounded-3xl border border-violet-100 bg-white p-7 shadow-2xl shadow-violet-900/10">
              <div className="flex items-center justify-between gap-3 text-xs text-slate-600">
                <span className="inline-flex items-center gap-2 font-semibold text-slate-800"><CalendarClock size={14} aria-hidden className="text-violet-600" />NIS2 en France</span>
                <span>Point de situation, {STATUS_AS_OF}</span>
              </div>
              <ol className="mt-6 space-y-0">
                {TIMELINE.map((step, i) => (
                  <li key={step.when} className="relative flex gap-4 pb-7 last:pb-0">
                    {i < TIMELINE.length - 1 && <span aria-hidden className="absolute left-[7px] top-5 h-full w-px bg-violet-200" />}
                    <span aria-hidden className={`relative mt-1.5 h-[15px] w-[15px] shrink-0 rounded-full border-2 ${i === TIMELINE.length - 1 ? 'border-amber-500 bg-amber-100' : 'border-violet-500 bg-white'}`} />
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-[0.14em] text-violet-700">{fr(step.when)}</p>
                      <p className="mt-1 font-semibold text-slate-900">{fr(step.title)}</p>
                      <p className="mt-1 text-sm leading-6 text-slate-600">{fr(step.text)}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="mt-6 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-600">
                Vérifiez l’avancement sur <a href="https://www.cyber.gouv.fr/la-directive-nis-2" target="_blank" rel="noopener noreferrer" className="font-semibold text-violet-700 underline underline-offset-2">cyber.gouv.fr</a><span className="sr-only"> (nouvel onglet)</span> : ce calendrier évolue.
              </p>
            </div>
          }
        />

        {/* La directive en quatre mouvements : colonne de titre fixe, liste éditoriale (pas de cartes). */}
        <section data-reveal aria-labelledby="directive-titre" className="mx-auto max-w-[76rem] px-6 py-24">
          <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <SectionTitle tone="violet" eyebrow="La directive en bref" id="directive-titre" lead="Quatre idées suffisent pour comprendre pourquoi les personnes comptent autant que les outils.">NIS2 parle autant de gouvernance que de technique.</SectionTitle>
            </div>
            <ol className="space-y-0">
              {CHANGES.map((c, i) => (
                <li key={c.title} className="grid grid-cols-[3rem_1fr] gap-4 border-t border-slate-200 py-8 first:border-t-0 first:pt-0">
                  <span aria-hidden className="text-3xl font-bold leading-none tracking-tight text-violet-300">{String(i + 1).padStart(2, '0')}</span>
                  <div>
                    <h3 className="text-xl font-semibold text-slate-900">{fr(c.title)}</h3>
                    <p className="mt-2 leading-7 text-slate-600">{fr(c.text)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Du texte au produit : la lecture article par article, avec le niveau de contribution. */}
        <section data-reveal aria-labelledby="lecture-titre" className="bg-violet-50/50">
          <div className="mx-auto max-w-[76rem] px-6 py-24">
            <SectionTitle tone="violet" eyebrow="Du texte à votre quotidien" id="lecture-titre" lead="Pour chaque point de la directive qui touche aux personnes : ce qu’il demande, et ce que Humely apporte, sans en dire plus.">Ce que NIS2 attend des personnes, et ce que Humely y apporte.</SectionTitle>
            <div className="mt-8"><LevelLegend /></div>
            <div aria-hidden className="mt-10 hidden gap-10 px-8 pb-3 text-xs font-bold uppercase tracking-[0.14em] text-slate-500 lg:grid lg:grid-cols-[13rem_1fr_1.2fr]">
              <span>Référence</span><span>Ce que le texte demande</span><span>Ce que Humely apporte</span>
            </div>
            <ul className="mt-4 divide-y divide-violet-100 overflow-hidden rounded-3xl border border-violet-100 bg-white lg:mt-0">
              {READING.map((r) => (
                <li key={r.ref} className="grid gap-5 p-6 sm:p-8 lg:grid-cols-[13rem_1fr_1.2fr] lg:gap-10">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-violet-700">{fr(r.ref)}</p>
                    <p className="mt-2 font-semibold text-slate-900">{fr(r.text)}</p>
                    <div className="mt-3"><LevelBadge level={r.level} /></div>
                  </div>
                  <p className="text-sm leading-7 text-slate-600"><span className="mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-slate-500 lg:hidden">Ce que le texte demande</span>{fr(r.need)}</p>
                  <p className="text-sm leading-7 text-slate-800"><span className="mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-violet-700 lg:hidden">Ce que Humely apporte</span>{fr(r.humely)}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Gouvernance : ce que la direction peut réellement superviser. */}
        <section data-reveal aria-labelledby="direction-titre" className="mx-auto max-w-[76rem] px-6 py-24">
          <div className="grid gap-14 lg:grid-cols-[1fr_1.05fr] lg:items-center">
            <div className="min-w-0">
              <SectionTitle tone="violet" eyebrow="Pour la direction" id="direction-titre">Donnez à la direction de quoi superviser, pas seulement signer.</SectionTitle>
              <p className="mt-5 text-lg leading-8 text-slate-600">{fr('L’article 20 attend de la direction qu’elle supervise. Cela suppose des chiffres comparables d’un trimestre à l’autre. Humely fige chaque mois ou chaque trimestre une archive de la vue d’ensemble : la même lecture, à des dates différentes.')}</p>
              <ul className="mt-8 space-y-4 text-slate-700">
                <li className="flex gap-3"><span aria-hidden className="mt-2.5 h-1.5 w-6 shrink-0 rounded-full bg-violet-400" /><span>{fr('Un score de risque humain, avec son niveau de confiance : un chiffre faible en données est signalé comme tel.')}</span></li>
                <li className="flex gap-3"><span aria-hidden className="mt-2.5 h-1.5 w-6 shrink-0 rounded-full bg-violet-400" /><span>{fr('La tendance sur 30 jours, 90 jours, un an, et les actions prioritaires chiffrées.')}</span></li>
                <li className="flex gap-3"><span aria-hidden className="mt-2.5 h-1.5 w-6 shrink-0 rounded-full bg-violet-400" /><span>{fr('Une archive en PDF à joindre à un compte rendu de comité.')}</span></li>
              </ul>
              <p className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-950">{fr('Une archive Humely n’est pas un horodatage certifié. Elle nourrit la supervision de la direction ; elle ne remplace ni le compte rendu d’un comité, ni la décision d’approuver vos mesures.')}</p>
            </div>
            <ProductShot asset="dashboard-overview" sizes="(min-width: 1024px) 560px, 100vw" />
          </div>
        </section>

        {/* Situations concrètes : trois lignes, trois icônes, une lecture « situation / action / trace ». */}
        <section data-reveal aria-labelledby="situations-titre" className="bg-slate-50">
          <div className="mx-auto max-w-[76rem] px-6 py-24">
            <SectionTitle tone="violet" eyebrow="En pratique" id="situations-titre">Trois situations que vous reconnaîtrez.</SectionTitle>
            <div className="mt-14 space-y-6">
              {SITUATIONS.map((s) => (
                <article key={s.title} className="grid gap-6 rounded-3xl border border-slate-200 bg-white p-7 sm:p-9 lg:grid-cols-[16rem_1fr_16rem] lg:gap-10">
                  <div>
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-violet-100 text-violet-700"><s.icon size={20} aria-hidden /></span>
                    <h3 className="mt-4 text-lg font-semibold leading-snug text-slate-900">{fr(s.title)}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{fr(s.context)}</p>
                  </div>
                  <div className="lg:border-l lg:border-slate-200 lg:pl-10">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-violet-700">Avec Humely</p>
                    <p className="mt-2 leading-7 text-slate-700">{fr(s.action)}</p>
                  </div>
                  <div className="rounded-2xl bg-violet-50 p-5">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-violet-700">Ce que vous gardez</p>
                    <p className="mt-2 text-sm leading-6 text-slate-700">{fr(s.keep)}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Traces : ce qui existe réellement dans l'application. */}
        <section data-reveal aria-labelledby="traces-titre" className="mx-auto max-w-[76rem] px-6 py-24">
          <SectionTitle tone="violet" eyebrow="Documenter" id="traces-titre" lead="Voici ce que Humely conserve et ce que vous pouvez en sortir. Ces éléments aident à documenter une démarche ; pris seuls, ils ne prouvent pas la conformité.">Ce que vous pouvez garder de vos actions.</SectionTitle>
          <div className="mt-12 overflow-hidden rounded-3xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Éléments conservés dans Humely, ce qu’ils contiennent et leur format</caption>
              <thead className="bg-slate-50 text-xs font-bold uppercase tracking-[0.14em] text-slate-600">
                <tr><th scope="col" className="px-6 py-4">Élément</th><th scope="col" className="hidden px-6 py-4 sm:table-cell">Ce qu’il contient</th><th scope="col" className="hidden px-6 py-4 md:table-cell">Format</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {RECORDS.map((r) => (
                  <tr key={r.name} className="align-top">
                    <th scope="row" className="px-6 py-5 font-semibold text-slate-900">
                      <span className="inline-flex items-start gap-3"><FileText size={16} aria-hidden className="mt-1 shrink-0 text-violet-600" />{fr(r.name)}</span>
                      <span className="mt-2 block text-sm font-normal leading-6 text-slate-600 sm:hidden">{fr(r.what)} <span className="font-semibold">{fr(r.format)}.</span></span>
                    </th>
                    <td className="hidden px-6 py-5 leading-6 text-slate-600 sm:table-cell">{fr(r.what)}</td>
                    <td className="hidden whitespace-nowrap px-6 py-5 text-slate-600 md:table-cell">{fr(r.format)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <ComplianceLimits
          tone="violet"
          title="NIS2 demande bien plus que de former."
          intro="Voici ce qui reste à votre charge, ou à celle d’autres outils et prestataires. Le dire clairement fait partie de l’aide que Humely vous doit."
          items={LIMITS}
        />

        <ComplianceFaq tone="violet" title="NIS2 et facteur humain : vos questions." items={FAQ} />

        <ComplianceSources
          note="Cette page présente des repères pour préparer une démarche. Elle ne constitue pas un conseil juridique et n’engage pas Humely sur la conformité de votre organisation. Les obligations applicables dépendent de votre statut et du texte français, encore en cours d’adoption."
          sources={SOURCES}
        />

        <ComplianceSeeAlso items={[
          { href: '/conformite/rgpd', label: 'RGPD', text: 'Lorsqu’un message piégé ouvre l’accès à des données personnelles, le RGPD entre en jeu. Voyez comment les deux démarches se rejoignent.' },
          { href: '/conformite/iso-27001', label: 'ISO 27001', text: 'Pour inscrire la formation et la mesure dans un système de management reconnu, et préparer un audit.' },
        ]} />

        <ComplianceCta
          title="Commencez par ce qui se mesure déjà."
          text="Lancez votre premier cours et votre première simulation pendant l’essai de 14 jours. Ou décrivez-nous votre situation : l’équipe vous dira honnêtement ce que Humely couvre."
          extra={{ href: '/produits/sensibilisation', label: 'Découvrir Humely Sensibilisation' }}
        />
      </div>

      <MarketingFooter />
    </main>
  );
}
