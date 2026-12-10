import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check, Minus } from 'lucide-react';
import { MarketingFooter } from '../../../../components/marketing/MarketingFooter';
import { MarketingHeader } from '../../../../components/marketing/MarketingHeader';
import { AppFrame } from '../../../../components/marketing/home/AppFrame';
import { HomeFaq } from '../../../../components/marketing/home/HomeFaq';
import { ExampleBench } from '../../../../components/marketing/password-tester/ExampleBench';
import { PasswordLab } from '../../../../components/marketing/password-tester/PasswordLab';
import { TesterMotion } from '../../../../components/marketing/password-tester/TesterMotion';
import { FAQ, MANAGER_POINTS, MFA_LADDER, PRIVACY_CHECK, PRIVACY_FACTS, SCENARIO_COPY, SCENARIO_ORDER } from '../../../../components/marketing/password-tester/content';
import { ATTACK_SCENARIOS, DISCLAIMER } from '../../../../lib/password-simulator/time';
import { OG_IMAGES } from '../../../../lib/marketing-og';
import { SITE_URL } from '../../../../lib/site';
import '../../../../components/marketing/home/home.css';

const PATH = '/ressources/testeur-de-mot-de-passe';
const TITLE = 'Testeur de mot de passe : robustesse et temps pour le craquer · Humely';
const DESCRIPTION = 'Testez gratuitement la robustesse d’un mot de passe : temps estimé pour le deviner selon trois scénarios, points faibles et conseils. Analysé dans votre navigateur.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: {
    images: OG_IMAGES,
    title: 'Votre mot de passe résisterait-il à une attaque ?',
    description: 'Un testeur gratuit : robustesse, temps estimé selon trois scénarios d’attaque, points faibles et conseils. Rien ne quitte votre navigateur.',
    url: PATH,
    type: 'website',
    locale: 'fr_FR',
  },
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebApplication',
      name: 'Testeur de mot de passe Humely',
      url: `${SITE_URL}${PATH}`,
      applicationCategory: 'SecurityApplication',
      operatingSystem: 'Tout navigateur récent',
      inLanguage: 'fr-FR',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: 0, priceCurrency: 'EUR' },
      description: DESCRIPTION,
      publisher: { '@type': 'Organization', name: 'Humely', url: SITE_URL },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Accueil', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Ressources', item: `${SITE_URL}/ressources` },
        { '@type': 'ListItem', position: 3, name: 'Testeur de mot de passe', item: `${SITE_URL}${PATH}` },
      ],
    },
    { '@type': 'FAQPage', mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
  ],
};

function Eyebrow({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return <p className={`hm-eyebrow ${light ? 'text-mist' : 'text-slate-500'}`}><span className={light ? 'text-violet-300' : 'text-violet-700'}>—</span> {children}</p>;
}

function Lede({ id, eyebrow, title, text, light = false }: { id: string; eyebrow: string; title: string; text?: string; light?: boolean }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr] lg:items-end lg:gap-16">
      <div>
        <Eyebrow light={light}>{eyebrow}</Eyebrow>
        <h2 id={id} data-split className={`hm-h2 hm-h2--sm mt-5 max-w-[20ch] ${light ? 'text-white' : ''}`}>{title}</h2>
      </div>
      {text && <p data-up className={`hm-lead ${light ? 'text-mist' : 'text-slate-600'}`}>{text}</p>}
    </div>
  );
}

function Intro() {
  return (
    <>
      <nav aria-label="Fil d’Ariane" data-hero-in="eyebrow" className="text-[13px] text-slate-500">
        <Link href="/ressources" className="hm-link">Ressources</Link> <span aria-hidden className="mx-1">/</span> Testeur de mot de passe
      </nav>
      <h1 id="hero-titre" data-hero-title className="hm-h1 mt-6 max-w-[14ch] text-[clamp(2.3rem,4.3vw,3.7rem)]">Votre mot de passe résisterait‑il à une attaque ?</h1>
      <div data-hero-in="copy">
        <p className="hm-lead mt-5 max-w-[42ch] text-slate-600 lg:mt-6">Testez-le ici, gratuitement et sans inscription. Voyez sa robustesse, le temps qu’un attaquant mettrait à le deviner selon trois scénarios, ce qui le fragilise et comment le renforcer.</p>
        <ul className="mt-7 hidden space-y-2.5 lg:block">
          {['Une robustesse mesurée, pas un simple décompte de caractères', 'Trois scénarios d’attaque comparés sur une même échelle', 'Rien ne quitte votre navigateur'].map((t) => (
            <li key={t} className="flex items-start gap-2.5 text-[15px] leading-6 text-slate-700"><Check size={17} aria-hidden className="mt-1 shrink-0 text-violet-700" />{t}</li>
          ))}
        </ul>
      </div>
    </>
  );
}

export default function PasswordTesterPage() {
  return (
    <main className="hm min-h-screen bg-paper text-ink">
      {/* Static, server-authored JSON, never user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-violet-700 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
      <MarketingHeader current="ressources" />
      <TesterMotion />

      <div id="contenu">
        <PasswordLab intro={<Intro />} />

        {/* ============ La méthode ============ */}
        <section id="methode" aria-labelledby="methode-titre" className="scroll-mt-24">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-24">
            <Lede id="methode-titre" eyebrow="La méthode" title="Comment le testeur estime le temps pour deviner un mot de passe." text="Il compte d’abord les tentatives qu’un attaquant avisé ferait, puis les divise par une vitesse d’attaque supposée. Les deux étapes reposent sur des choix que voici." />
            <div className="mt-14 grid gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
              <ol data-steps-list className="space-y-7">
                <li>
                  <p className="font-mono text-[12px] text-violet-700">01 · Compter les tentatives</p>
                  <p className="mt-2 leading-7 text-slate-700">Le moteur open source <strong className="font-semibold text-ink">zxcvbn</strong>, créé par Dropbox, repère ce qu’un attaquant essaie en premier : mots de passe courants, mots, prénoms, dates, suites, touches voisines, substitutions. Humely y ajoute les expressions connues et traite les phrases de passe mot par mot.</p>
                </li>
                <li>
                  <p className="font-mono text-[12px] text-violet-700">02 · Supposer une vitesse</p>
                  <p className="mt-2 leading-7 text-slate-700">Ce nombre est divisé par la vitesse d’attaque de chaque scénario. Ces vitesses sont des hypothèses pédagogiques, choisies pour illustrer des situations très différentes.</p>
                </li>
                <li>
                  <p className="font-mono text-[12px] text-violet-700">03 · En tirer un niveau</p>
                  <p className="mt-2 leading-7 text-slate-700">Les cinq niveaux suivent la même estimation que les temps. « Très fort » veut dire au moins un an dans le pire scénario. Sous 8 caractères, le niveau reste « très faible » ; sous 12, il ne dépasse pas « moyen ».</p>
                </li>
              </ol>
              <div>
                <ul className="divide-y divide-hairline border-y border-hairline">
                  {SCENARIO_ORDER.map((id) => {
                    const s = ATTACK_SCENARIOS.find((x) => x.id === id)!;
                    return (
                      <li key={id} data-up className="py-5">
                        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-violet-700">{SCENARIO_COPY[id].family}</p>
                        <p className="mt-1 font-semibold">{SCENARIO_COPY[id].short}</p>
                        <p className="mt-1.5 text-[14.5px] leading-6 text-slate-600">{s.method}</p>
                        <p className="mt-1.5 text-[14px] leading-6 text-ink">{s.hypothesis}</p>
                      </li>
                    );
                  })}
                </ul>
                <p data-up className="mt-5 text-[14px] leading-6 text-slate-600">{DISCLAIMER} Un mot de passe estimé solide peut aussi être volé autrement : phishing, logiciel espion, réutilisation après une fuite.</p>
              </div>
            </div>
          </div>
        </section>

        {/* ============ Longueur et imprévisibilité ============ */}
        <section id="comprendre" aria-labelledby="comprendre-titre" className="scroll-mt-24 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-24">
            <Lede id="comprendre-titre" eyebrow="Comprendre" title="La longueur et l’imprévisibilité comptent plus que les symboles." text="Une majuscule, une année et un point d’exclamation ne trompent pas un attaquant : ce sont ses premières idées. Comparez." />
            <div className="mt-12"><ExampleBench /></div>
            <div className="mt-14 grid gap-px overflow-hidden rounded-[20px] bg-hairline ring-1 ring-hairline md:grid-cols-3">
              {[
                { t: 'La longueur protège', d: 'Chaque caractère imprévisible multiplie le travail de l’attaquant. Quatre mots tirés au hasard dépassent vite 20 caractères.' },
                { t: 'L’imprévisible aussi', d: 'Un mot du dictionnaire, une date, une suite ou un parcours du clavier font partie des premiers essais, même déguisés.' },
                { t: 'La complexité seule ne suffit pas', d: 'Remplacer un a par @ ou ajouter « 2026! » est une astuce connue : elle allonge à peine la recherche.' },
              ].map((x) => (
                <div key={x.t} data-up className="bg-white p-6 sm:p-7">
                  <p className="font-semibold tracking-[-0.01em]">{x.t}</p>
                  <p className="mt-2 text-[14.5px] leading-6 text-slate-600">{x.d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ============ Les bonnes pratiques ============ */}
        <section id="bonnes-pratiques" aria-labelledby="pratiques-titre" className="scroll-mt-24">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-24">
            <Lede id="pratiques-titre" eyebrow="Bonnes pratiques" title="Un bon mot de passe ne suffit pas s’il sert partout." text="Trois habitudes protègent davantage que n’importe quelle règle de composition." />

            <div className="mt-14 grid gap-14 lg:grid-cols-3 lg:gap-10">
              {/* Unique */}
              <article aria-labelledby="unique-titre" data-up>
                <p className="font-mono text-[12px] text-violet-700">01</p>
                <h3 id="unique-titre" className="mt-2 text-[1.35rem] font-semibold tracking-[-0.03em]">Un mot de passe par service</h3>
                <p className="mt-3 text-[15px] leading-6 text-slate-600">Quand un service est piraté, les identifiants volés sont essayés automatiquement ailleurs. Un mot de passe réutilisé ouvre alors tous vos comptes.</p>
                <div aria-hidden className="mt-6 rounded-2xl bg-white p-4 ring-1 ring-hairline">
                  <p className="text-[12.5px] font-semibold text-red-700">Un service fuit</p>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-center text-[12px]">
                    {['Messagerie', 'Banque', 'Boutique'].map((n) => <span key={n} className="rounded-lg bg-red-50 px-2 py-2 text-red-800 ring-1 ring-red-200">{n}</span>)}
                  </div>
                  <p className="mt-2 text-[12px] text-slate-500">Même mot de passe : trois comptes exposés.</p>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[12px]">
                    {['Messagerie', 'Banque', 'Boutique'].map((n, i) => <span key={n} className={`rounded-lg px-2 py-2 ring-1 ${i === 0 ? 'bg-red-50 text-red-800 ring-red-200' : 'bg-emerald-50 text-emerald-800 ring-emerald-200'}`}>{n}</span>)}
                  </div>
                  <p className="mt-2 text-[12px] text-slate-500">Un mot de passe par service : un seul compte touché.</p>
                </div>
              </article>

              {/* Manager */}
              <article aria-labelledby="gestionnaire-titre" data-up>
                <p className="font-mono text-[12px] text-violet-700">02</p>
                <h3 id="gestionnaire-titre" className="mt-2 text-[1.35rem] font-semibold tracking-[-0.03em]">Un gestionnaire de mots de passe</h3>
                <p className="mt-3 text-[15px] leading-6 text-slate-600">C’est la façon la plus simple d’avoir des secrets longs, aléatoires et uniques sans compter sur sa mémoire.</p>
                <ul className="mt-5 space-y-2.5">
                  {MANAGER_POINTS.map((m) => <li key={m} className="flex gap-2.5 text-[14.5px] leading-6 text-slate-700"><Check size={16} aria-hidden className="mt-1 shrink-0 text-violet-700" />{m}</li>)}
                </ul>
                <p className="mt-4 text-[14px] leading-6 text-slate-600">Sa phrase de passe principale doit être longue, unique, et protégée par l’authentification multifacteur.</p>
              </article>

              {/* MFA */}
              <article aria-labelledby="mfa-titre" data-up>
                <p className="font-mono text-[12px] text-violet-700">03</p>
                <h3 id="mfa-titre" className="mt-2 text-[1.35rem] font-semibold tracking-[-0.03em]">L’authentification multifacteur</h3>
                <p className="mt-3 text-[15px] leading-6 text-slate-600">Un second élément protège le compte même si le mot de passe est volé. Toutes les méthodes ne se valent pas face au phishing :</p>
                <ol className="mt-5 space-y-3">
                  {MFA_LADDER.map((m, i) => (
                    <li key={m.name} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-3">
                      <span aria-hidden className="mt-1 flex h-6 items-end gap-[3px]">{[0, 1, 2].map((b) => <span key={b} className={`w-[7px] rounded-sm ${b <= i ? 'bg-violet-600' : 'bg-violet-100'}`} style={{ height: `${(b + 1) * 33}%` }} />)}</span>
                      <span><span className="block font-medium">{m.name}</span><span className="block text-[14px] leading-[1.35rem] text-slate-600">{m.text}</span></span>
                    </li>
                  ))}
                </ol>
              </article>
            </div>

            <div data-up className="mt-16 rounded-[20px] bg-white p-6 ring-1 ring-hairline sm:p-8">
              <h3 className="text-[1.1rem] font-semibold">Les erreurs les plus fréquentes</h3>
              <ul className="mt-4 grid gap-x-10 gap-y-3 sm:grid-cols-2">
                {['Réutiliser le même mot de passe sur plusieurs services', 'Y glisser un prénom, une date de naissance, un animal', 'Partir d’un mot courant et le « complexifier »', 'Choisir une suite ou des touches voisines (123, azerty)', 'Se contenter de 8 caractères', 'Changer un seul caractère de l’ancien mot de passe'].map((e) => (
                  <li key={e} className="flex gap-2.5 text-[15px] leading-6 text-slate-700"><Minus size={16} aria-hidden className="mt-1 shrink-0 text-red-600" />{e}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ============ Confidentialité ============ */}
        <section id="confidentialite" aria-labelledby="confidentialite-titre" className="scroll-mt-24 bg-ink text-white">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-24">
            <Lede id="confidentialite-titre" light eyebrow="Confidentialité" title="Votre mot de passe ne quitte pas votre navigateur." text="Ce n’est pas une promesse de principe : la page est construite pour qu’aucune donnée saisie ne puisse partir." />
            <ul className="mt-14 grid gap-px overflow-hidden rounded-[20px] bg-white/10 ring-1 ring-white/10 md:grid-cols-3">
              {PRIVACY_FACTS.map((f) => (
                <li key={f.title} data-up className="bg-ink p-6 sm:p-7">
                  <p className="flex items-center gap-2.5 font-semibold"><Check size={16} aria-hidden className="text-violet-300" />{f.title}</p>
                  <p className="mt-2 text-[14.5px] leading-6 text-mist">{f.text}</p>
                </li>
              ))}
            </ul>
            <p data-up className="mt-6 max-w-[70ch] text-[14.5px] leading-6 text-white/80">{PRIVACY_CHECK} Par prudence, testez plutôt un mot de passe construit comme le vôtre que celui d’un compte sensible.</p>
          </div>
        </section>

        {/* ============ Aller plus loin avec Humely ============ */}
        <section aria-labelledby="humely-titre">
          <div className="mx-auto grid max-w-[78rem] gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center lg:gap-16 lg:py-24">
            <div>
              <Eyebrow>Humely Sensibilisation</Eyebrow>
              <h2 id="humely-titre" data-split className="hm-h2 hm-h2--sm mt-5 max-w-[17ch]">Un mot de passe robuste est une première étape.</h2>
              <p data-up className="mt-6 max-w-[46ch] leading-7 text-slate-600">La sécurité de vos équipes va plus loin. Humely aide les organisations à entraîner leurs collaborateurs, avec des formations courtes, des quiz et des exercices interactifs, dont un simulateur de mot de passe construit sur le même moteur que ce testeur.</p>
              <ul data-up className="mt-6 space-y-2 text-[14.5px] leading-6 text-slate-700">
                <li><span className="font-semibold text-ink">Simulation</span> : des campagnes de phishing pour observer les réflexes.</li>
                <li><span className="font-semibold text-ink">Risque humain</span> : les progrès des équipes, en indicateurs et en actions prioritaires.</li>
                <li><span className="font-semibold text-ink">Sentinel</span> : des contrôles en lecture seule des comptes Microsoft 365 et Active Directory.</li>
              </ul>
              <div data-up className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="/signup" className="hm-btn hm-btn-primary">Essayer gratuitement 14 jours <ArrowRight size={16} aria-hidden /></Link>
                <Link href="/produits/sensibilisation" className="hm-btn hm-btn-outline">Découvrir Humely Sensibilisation</Link>
              </div>
            </div>
            <AppFrame asset="sen-hotspot" title="Humely · Exercice interactif" motion="reveal" sizes="(min-width: 1024px) 640px, 100vw" />
          </div>
        </section>

        {/* ============ Questions ============ */}
        <section id="faq" aria-labelledby="faq-titre" className="scroll-mt-24 bg-white">
          <div className="mx-auto grid max-w-[78rem] gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16 lg:py-24">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <Eyebrow>Questions</Eyebrow>
              <h2 id="faq-titre" data-split className="hm-h2 hm-h2--sm mt-5 max-w-[14ch]">Tester un mot de passe, en questions.</h2>
              <p data-up className="mt-6 max-w-[40ch] leading-7 text-slate-600">Une autre question ? <Link href="/contact" className="hm-link">Écrivez-nous</Link>.</p>
            </div>
            <HomeFaq items={FAQ} />
          </div>
        </section>

        {/* ============ Conclusion ============ */}
        <section aria-labelledby="fin-titre" className="bg-ink text-white">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-24">
            <h2 id="fin-titre" data-split className="hm-h2 hm-h2--sm max-w-[20ch]">Même robuste, un mot de passe peut se voler par phishing. Entraînez vos équipes à le reconnaître.</h2>
            <p data-up className="hm-lead mt-6 max-w-[52ch] text-mist">Humely réunit simulations, formations et pilotage du risque humain sur une même plateforme.</p>
            <div data-up className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link href="/signup" className="hm-btn hm-btn-primary">Essayer gratuitement 14 jours <ArrowRight size={16} aria-hidden /></Link>
              <Link href="/" className="hm-btn hm-btn-ghost">Découvrir Humely</Link>
            </div>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
