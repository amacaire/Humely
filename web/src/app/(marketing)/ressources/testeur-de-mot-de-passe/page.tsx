import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { MarketingFooter } from '../../../../components/marketing/MarketingFooter';
import { MarketingHeader } from '../../../../components/marketing/MarketingHeader';
import { PasswordTester } from '../../../../components/marketing/PasswordTester';
import { ButtonLink } from '../../../../components/marketing/ui';
import { OG_IMAGES } from '../../../../lib/marketing-og';

const TITLE = 'Testeur de mot de passe gratuit : robustesse, temps de cassage et fuites';
const DESCRIPTION = 'Testez gratuitement la robustesse d’un mot de passe : niveau, temps estimé pour le découvrir selon plusieurs scénarios, présence dans des fuites connues et conseils. Analysé dans votre navigateur, sans inscription.';

export const metadata: Metadata = {
  title: `${TITLE} · Humely`,
  description: DESCRIPTION,
  alternates: { canonical: '/ressources/testeur-de-mot-de-passe' },
  openGraph: { images: OG_IMAGES, title: TITLE, description: DESCRIPTION, url: '/ressources/testeur-de-mot-de-passe', type: 'website', locale: 'fr_FR' },
};

/** Every answer states only what the tool really does (see PasswordTester) or what the cited reference really says (NIST SP 800-63B-4, §3.1.1). */
const FAQ: { q: string; a: string }[] = [
  {
    q: 'Ce testeur est-il vraiment gratuit, et mon mot de passe est-il envoyé quelque part ?',
    a: 'Il est gratuit et sans inscription. L’analyse se fait dans votre navigateur : le mot de passe n’est ni envoyé à nos serveurs, ni enregistré, ni placé dans l’adresse de la page. La seule requête liée à votre saisie est la vérification facultative des fuites : elle transmet à Have I Been Pwned les 5 premiers caractères d’une empreinte (SHA-1) du mot de passe, jamais le mot de passe lui-même, et la comparaison se fait chez vous. Ce service voit tout de même cette demande, avec votre adresse IP. Par prudence, testez de préférence un mot de passe construit comme le vôtre plutôt que celui d’un compte sensible.',
  },
  {
    q: 'Comment le temps pour découvrir un mot de passe est-il calculé ?',
    a: 'Le moteur zxcvbn (créé par Dropbox) estime le nombre de tentatives qu’un attaquant ferait avant de le trouver, en tenant compte des mots courants, des prénoms, des dates, des suites et des touches voisines du clavier. Ce nombre est ensuite divisé par une vitesse d’attaque supposée, différente selon le scénario : essais sur la page de connexion d’un service, ou essais sur une base de mots de passe volée. Ces vitesses sont des hypothèses pédagogiques, affichées à côté de chaque résultat. Le temps réel dépend du matériel de l’attaquant, du procédé de protection du service et de la stratégie employée : c’est un ordre de grandeur, jamais une certitude.',
  },
  {
    q: 'Pourquoi un mot de passe avec majuscule, chiffre et symbole peut-il être jugé faible ?',
    a: 'Parce que les pirates ne testent pas au hasard : ils essaient d’abord les mots de passe courants, les mots du dictionnaire suivis d’un chiffre, les années et les substitutions classiques comme a → @. Un mot de passe qui coche toutes les cases peut donc être l’un des premiers essayés. Le NIST, dans sa référence SP 800-63B-4, demande d’ailleurs de ne pas imposer de règles de composition du type « mélanger plusieurs sortes de caractères ». Ici, les décomptes de majuscules, chiffres et symboles sont donnés à titre d’information, ils ne servent pas à noter.',
  },
  {
    q: 'Quelle longueur faut-il viser ?',
    a: 'Plus long est presque toujours mieux, à condition que ce soit imprévisible. Le NIST exige au moins 15 caractères pour un mot de passe utilisé comme seul moyen de connexion, et au moins 8 lorsqu’il accompagne une authentification multifacteur. Une phrase secrète de quelques mots sans lien entre eux est plus solide et plus facile à retenir qu’un mot court rempli de symboles. Le plus sûr reste un mot de passe unique par service, généré et retenu par un gestionnaire de mots de passe.',
  },
  {
    q: 'Mon mot de passe apparaît dans des fuites connues : que faire ?',
    a: 'Cessez de l’utiliser, partout. Remplacez-le sur chaque service où il sert par un mot de passe différent pour chacun, puis activez l’authentification multifacteur lorsque le service la propose. Un mot de passe qui a fuité est essayé en premier par les pirates, y compris sur d’autres services : c’est le principe du bourrage d’identifiants.',
  },
  {
    q: 'Aucune fuite n’est signalée : mon mot de passe est-il sûr ?',
    a: 'Pas nécessairement. La base recense uniquement des mots de passe issus de fuites rendues publiques. Un mot de passe court ou prévisible peut n’y figurer nulle part et se découvrir très vite. Lisez le niveau de robustesse et les points faibles en plus de ce résultat. Et si la vérification est indisponible, le testeur le dit : il n’affiche jamais « aucune fuite » faute de réponse.',
  },
];

export default function PasswordTesterPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map((e) => ({ '@type': 'Question', name: e.q, acceptedAnswer: { '@type': 'Answer', text: e.a } })),
  };

  return (
    <main className="min-h-screen bg-white text-slate-900">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
      {/* Static JSON written in this file — never user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <MarketingHeader current="ressources" />

      <div id="contenu">
        <section aria-labelledby="testeur-titre" className="bg-gradient-to-b from-indigo-50 via-white to-white">
          <div className="mx-auto max-w-7xl px-6 pb-10 pt-16 text-center sm:pt-20">
            <nav aria-label="Fil d’Ariane" className="text-xs text-slate-500">
              <Link href="/ressources" className="inline-flex min-h-8 items-center hover:text-indigo-600">Ressources</Link> <span aria-hidden>›</span> Testeur de mot de passe
            </nav>
            <p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Outil gratuit · Sans inscription</p>
            <h1 id="testeur-titre" className="mt-3 text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl">Testeur de mot de passe</h1>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-7 text-slate-600">Voyez en direct la robustesse d’un mot de passe, le temps qu’un pirate pourrait mettre à le découvrir selon le type d’attaque, s’il a déjà fuité, et comment l’améliorer.</p>
          </div>
        </section>

        <section aria-label="Testeur" className="pb-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6"><PasswordTester /></div>
        </section>

        <section aria-labelledby="lire-titre" className="border-t border-slate-100 bg-slate-50">
          <div className="mx-auto max-w-7xl px-6 py-16">
            <h2 id="lire-titre" className="text-2xl font-bold tracking-tight text-slate-950">Comment lire le résultat</h2>
            <div className="mt-8 grid gap-8 md:grid-cols-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Le niveau</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">De « très faible » à « très fort », il découle du nombre de tentatives qu’un attaquant avisé ferait, pas du nombre de types de caractères. Un mot de passe retrouvé dans une fuite est toujours signalé comme compromis.</p>
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">Le temps estimé</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">Sur la page de connexion d’un service, les essais sont limités. Sur une base volée, l’attaquant teste sans limite, et la vitesse dépend du procédé de protection. Les deux cas sont séparés, avec leurs hypothèses.</p>
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">Les fuites connues</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">Le testeur interroge la base Pwned Passwords de Have I Been Pwned sans lui envoyer votre mot de passe. Absent de la base ne veut pas dire sûr : lisez aussi le niveau et les points faibles.</p>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="faq-titre" className="pb-20 pt-16">
          <div className="mx-auto max-w-7xl px-6">
            <h2 id="faq-titre" className="text-2xl font-bold tracking-tight text-slate-950">Questions fréquentes</h2>
            <div className="mt-6 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              {FAQ.map((entry) => (
                <details key={entry.q} className="group">
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-slate-900 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400 sm:text-base">
                    {entry.q}
                    <ChevronDown size={18} aria-hidden className="mt-0.5 shrink-0 text-slate-600 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                  </summary>
                  <div className="border-t border-slate-100 bg-slate-50/40 px-5 py-4 text-sm leading-6 text-slate-600">{entry.a}</div>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="cta-titre" className="border-t border-slate-100 bg-slate-50">
          <div className="mx-auto max-w-6xl px-6 py-16 text-center">
            <h2 id="cta-titre" className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Les mots de passe ne sont qu’un maillon</h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">Humely aide les PME à entraîner leurs équipes à reconnaître le phishing, le plus courant des vols d’identifiants, et à mesurer le risque dans le temps.</p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <ButtonLink href="/signup" size="lg">Essayer 14 jours</ButtonLink>
              <ButtonLink href="/produits/sensibilisation" variant="secondary" size="lg">Découvrir la sensibilisation</ButtonLink>
            </div>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
