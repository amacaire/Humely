import { MarketingHeader } from '../../../../components/marketing/MarketingHeader';
import { OG_IMAGES } from '../../../../lib/marketing-og';
import type { Metadata } from 'next';
import Link from 'next/link';
import { MarketingFooter } from '../../../../components/marketing/MarketingFooter';
import { MarketingMotion } from '../../../../components/marketing/MarketingMotion';
import {
  Activity, ArrowRight, BookOpenCheck, Check, EyeOff, Gauge, GraduationCap, Heart,
  LineChart, Lock, Sparkles, Target, TrendingUp, Users2,
} from 'lucide-react';

export const metadata: Metadata = {
  title: "Humely Risques Humains · Mesurer, comprendre, accompagner",
  description: "Mesure la maturité cyber humaine de l’organisation, évalue chaque collaborateur dans un cadre transparent et sécurisé, et vous aide à l’accompagner vers de meilleures pratiques.",
  alternates: { canonical: '/produits/risques-humains' },
  openGraph: {
    images: OG_IMAGES,
    title: 'Humely Risques Humains · Pilotage du risque humain',
    description: 'Vous savez combien de personnes ont cliqué. Risques Humains mesure la maturité, comprend les comportements et vous aide à accompagner chaque collaborateur.',
    url: '/produits/risques-humains',
    type: 'website',
    locale: 'fr_FR',
  },
};

const PROBLEMS = [
  { title: 'Un taux de clic ne dit rien de l’organisation', text: 'Il décrit ce qui s’est passé un jour donné. Il ne dit pas qui progresse, ni sur quel réflexe insister en premier.', tone: 'bg-rose-500' },
  { title: 'Les signaux restent dispersés', text: 'Les résultats des simulations d’un côté, ceux des formations de l’autre : personne n’a le temps de les croiser à la main chaque mois.', tone: 'bg-amber-500' },
  { title: 'Par où commencer n’est jamais évident', text: 'Dix recommandations génériques n’aident pas davantage qu’aucune. Il faut une priorité, justifiée par de vrais chiffres.', tone: 'bg-violet-500' },
];

const DIMENSIONS = [
  { label: 'Reconnaître les leurres', band: 'Solide', width: 'w-5/6', bar: 'bg-emerald-500', text: 'text-emerald-700' },
  { label: 'Protéger ses identifiants', band: 'À pratiquer', width: 'w-3/5', bar: 'bg-amber-400', text: 'text-amber-700' },
  { label: 'Signaler les menaces', band: 'À renforcer', width: 'w-2/5', bar: 'bg-orange-500', text: 'text-orange-700' },
  { label: 'Se former et progresser', band: 'Solide', width: 'w-11/12', bar: 'bg-emerald-500', text: 'text-emerald-700' },
];

const ACTIONS = [
  { title: 'Renforcer la protection des identifiants', text: 'Déclenchée quand la saisie d’identifiants reste élevée sur les simulations récentes.' },
  { title: 'Encourager le signalement', text: 'Déclenchée quand trop peu de personnes signalent les messages suspects qu’elles reçoivent.' },
  { title: 'Augmenter progressivement la difficulté', text: 'Déclenchée quand les résultats sont bons depuis plusieurs campagnes — pour continuer à progresser, pas se reposer.' },
];

const BENEFITS = [
  { title: 'Une priorité, pas dix recommandations génériques', situation: 'Vous avez des rapports de campagnes et de formations, mais pas le temps de les croiser pour savoir par où commencer.', value: 'Un centre d’actions qui indique la donnée précise ayant déclenché chaque recommandation, et l’action concrète à lancer — jamais un conseil détaché du contexte.' },
  { title: 'Lisible sans expertise en sécurité', situation: 'Vous devez rendre compte de la maturité cyber de l’organisation à une direction qui n’est pas technique.', value: 'Une maturité sur trois niveaux — Solide, À pratiquer, À renforcer — et quatre comportements, jamais un score brut difficile à interpréter. Un rapport direction prêt à remettre.' },
  { title: 'Des données individuelles dans un cadre clair', situation: 'Vous voulez accompagner les personnes qui en ont besoin, sans que l’outil soit perçu comme de la surveillance.', value: 'Les chiffres collectifs ne s’affichent qu’à partir d’un seuil de personnes mesurées (5 par défaut, réglable de 3 à 50) et jamais s’ils permettent de retrouver le résultat de quelques personnes. Les évaluations individuelles sont réservées aux personnes habilitées, consultées sous journal d’audit, et servent à accompagner — pas à sanctionner.' },
  { title: 'Savoir si une action a fonctionné', situation: 'Vous avez formé, relancé, testé à nouveau — et vous voulez savoir si cela a servi.', value: 'Les effets observés après chaque intervention : nombre de cas mesurés, évolution moyenne, méthode et limites. Une évolution observée, jamais une promesse ni une projection sur des personnes qui n’ont pas encore suivi l’action.' },
  { title: 'Distinguer un incident d’une vraie dérive', situation: 'Un mauvais résultat ponctuel ne veut pas forcément dire que la situation se dégrade.', value: 'Une tendance sur plusieurs semaines, par organisation ou par groupe, pas seulement une photo à un instant T.' },
];

export default function RisquesHumainsPage() {
  return (
    <main className="min-h-screen bg-white text-slate-900">
      <MarketingMotion />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
      <MarketingHeader current="produits" />

      <div id="contenu">
        {/* Hero */}
        <section data-reveal aria-labelledby="hero-titre" className="relative overflow-hidden bg-gradient-to-b from-amber-50 via-white to-white">
          <div aria-hidden className="marketing-blob pointer-events-none absolute -left-24 top-10 h-96 w-96 rounded-full bg-amber-200/50 blur-3xl" />
          <div aria-hidden className="marketing-blob pointer-events-none absolute -right-20 top-40 h-96 w-96 rounded-full bg-emerald-200/50 blur-3xl" />
          <div className="relative mx-auto grid max-w-[76rem] grid-cols-1 gap-14 px-6 pb-20 pt-16 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-24">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-2 rounded-full bg-amber-600 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-white"><Activity size={13} aria-hidden />Humely Risques Humains · Pour RSSI et dirigeants</p>
              <h1 id="hero-titre" className="mt-6 text-4xl font-bold leading-[1.15] tracking-tight text-slate-900 sm:text-5xl">
                Mesurez collectivement, <span className="marketing-shimmer bg-gradient-to-r from-amber-600 via-orange-500 to-emerald-600 bg-clip-text text-transparent">comprenez individuellement, accompagnez concrètement.</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
                Humely identifie les comportements qui exposent votre organisation, mesure le risque humain à l’échelle collective et individuelle, et vous aide à accompagner chaque collaborateur vers de meilleures pratiques de cybersécurité — dans un cadre transparent, proportionné et sécurisé.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Link href="/signup" className="inline-flex items-center justify-center gap-2 rounded-full bg-amber-600 px-7 py-3.5 font-semibold text-white shadow-lg shadow-amber-600/25 hover:bg-amber-500">
                  Voir mon tableau de bord <ArrowRight size={16} aria-hidden />
                </Link>
                <a href="#demo" className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-7 py-3.5 font-semibold text-slate-800 hover:border-amber-300 hover:text-amber-700">Voir les quatre comportements</a>
              </div>
              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Évaluations individuelles encadrées et journalisées</li>
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Seuil de confidentialité intégré</li>
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Rapport direction</li>
              </ul>
            </div>

            {/* Hero mockup: the four-behaviour panel. */}
            <div id="demo" className="scroll-mt-24 rounded-3xl border border-amber-100 bg-white p-7 shadow-2xl shadow-amber-900/10">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-slate-700">Les quatre comportements</span>
                <span>Exemple illustratif</span>
              </div>
              <ul className="mt-6 space-y-4">
                {DIMENSIONS.map((s) => (
                  <li key={s.label}>
                    <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                      <span className="font-medium text-slate-800">{s.label}</span>
                      <span className={`text-xs font-bold ${s.text}`}>{s.band}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${s.bar} ${s.width}`} /></div>
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-center text-xs text-slate-600">Aperçu illustratif du tableau de bord Risques Humains.</p>
            </div>
          </div>
        </section>

        {/* Problem */}
        <section data-reveal aria-labelledby="probleme-titre" className="mx-auto max-w-[76rem] px-6 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-rose-600">Le problème</p>
          <h2 id="probleme-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Des chiffres, vous en avez déjà. Une priorité claire, beaucoup moins.</h2>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">Pour un RSSI ou un dirigeant qui doit rendre compte de la maturité humaine de l’organisation — en COMEX, pour une assurance cyber ou un audit — l’absence de vue d’ensemble est le vrai point de friction.</p>
          <div className="mt-14 grid gap-5 md:grid-cols-3">
            {PROBLEMS.map((p) => (
              <article key={p.title} className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
                <span aria-hidden className={`mb-5 block h-1.5 w-12 rounded-full ${p.tone}`} />
                <h3 className="text-lg font-semibold text-slate-900">{p.title}</h3>
                <p className="mt-3 text-sm leading-6 text-slate-600">{p.text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* How scores are built */}
        <section data-reveal aria-labelledby="moteur-titre" className="bg-amber-50/50">
          <div className="mx-auto max-w-[76rem] px-6 py-24">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-700">Comment ça fonctionne</p>
            <h2 id="moteur-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Deux sources de signaux, croisées automatiquement.</h2>
            <div className="mt-12 grid gap-6 md:grid-cols-2">
              <div className="rounded-2xl border border-rose-100 bg-white p-7 shadow-sm">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-100 text-rose-700"><Target size={18} aria-hidden /></span>
                <h3 className="mt-4 font-semibold text-slate-900">Depuis Humely Simulation</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">Clics, soumissions d’identifiants, signalements : le comportement réel face à une simulation.</p>
              </div>
              <div className="rounded-2xl border border-sky-100 bg-white p-7 shadow-sm">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-100 text-sky-700"><GraduationCap size={18} aria-hidden /></span>
                <h3 className="mt-4 font-semibold text-slate-900">Depuis Humely Sensibilisation</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">Modules terminés, résultats aux quiz, réussite d’un nouvel essai après formation.</p>
              </div>
            </div>
            <p className="mx-auto mt-10 max-w-2xl text-center text-sm leading-6 text-slate-600">Chaque signal pèse différemment, et son poids s’atténue avec le temps : un bon réflexe récent compte davantage qu’un incident ancien. Quand trop peu de données existent pour qu’un chiffre soit fiable, Risques Humains l’indique plutôt que d’afficher une estimation trompeuse.</p>
          </div>
        </section>

        {/* Benefits — situation → valeur */}
        <section data-reveal aria-labelledby="benefices-titre" className="mx-auto max-w-[76rem] px-6 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-700">Ce que ça change pour vous</p>
          <h2 id="benefices-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Cinq situations où Humely Risques Humains fait la différence.</h2>
          <div className="mt-14 space-y-5">
            {BENEFITS.map((b, i) => (
              <div key={b.title} className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:flex-row sm:items-start">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-sm font-bold text-amber-700">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">{b.title}</h3>
                  <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-600">{b.situation}</p>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{b.value}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Action Center */}
        <section data-reveal aria-labelledby="actions-titre" className="bg-amber-50/50">
          <div className="mx-auto max-w-[76rem] px-6 py-24">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-700">Centre d’actions</p>
            <h2 id="actions-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Une recommandation, jamais une liste de dix choses à faire.</h2>
            <div className="mt-14 space-y-4">
              {ACTIONS.map((a) => (
                <div key={a.title} className="flex items-start gap-4 rounded-2xl border border-amber-100 bg-white p-6 shadow-sm">
                  <Gauge size={20} aria-hidden className="mt-0.5 shrink-0 text-amber-600" />
                  <div>
                    <h3 className="font-semibold text-slate-900">{a.title}</h3>
                    <p className="mt-1.5 text-sm leading-6 text-slate-600">{a.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Privacy */}
        <section data-reveal aria-labelledby="confidentialite-titre" className="bg-gradient-to-br from-emerald-50 via-white to-sky-50">
          <div className="mx-auto max-w-[76rem] px-6 py-24">
            <div className="flex items-center gap-3 text-emerald-700"><Lock size={20} aria-hidden /><span className="text-xs font-bold uppercase tracking-[0.18em]">Confidentialité</span></div>
            <h2 id="confidentialite-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Mesurer collectivement, évaluer individuellement, dans un cadre transparent.</h2>
            <div className="mt-12 grid gap-6 md:grid-cols-3">
              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <Users2 size={18} aria-hidden className="text-emerald-600" />
                <h3 className="mt-3 font-semibold text-slate-900">Seuil de groupe</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">En dessous d’un seuil de personnes mesurées (5 par défaut, réglable par votre organisation), ni l’organisation ni un groupe n’est affiché — et un groupe qu’on pourrait reconstituer par différence avec d’autres chiffres reste masqué. La règle est appliquée par le serveur, pas par l’écran.</p>
              </div>
              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <EyeOff size={18} aria-hidden className="text-emerald-600" />
                <h3 className="mt-3 font-semibold text-slate-900">Évaluations individuelles encadrées</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">Consulter l’évaluation d’une personne est une permission à part, jamais incluse par défaut. Chaque consultation de la liste ou d’une fiche est enregistrée dans le journal d’audit.</p>
              </div>
              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <Heart size={18} aria-hidden className="text-emerald-600" />
                <h3 className="mt-3 font-semibold text-slate-900">Accompagner, pas sanctionner</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">Les évaluations décrivent des comportements observés en simulation, avec un vocabulaire d’accompagnement : ni palmarès, ni stigmatisation. Elles ne justifient pas à elles seules une décision à l’égard d’une personne.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Effects observed */}
        <section data-reveal aria-labelledby="effets-titre" className="mx-auto max-w-[76rem] px-6 py-24">
          <div className="grid gap-14 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-700">Effets observés</p>
              <h2 id="effets-titre" className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Après chaque action, voyez ce qu’elle a produit.</h2>
              <p className="mt-5 text-lg leading-8 text-slate-600">Humely compare les résultats avant et après chaque formation terminée : nombre de cas mesurés, évolution moyenne, méthode et limites de la comparaison.</p>
              <p className="mt-5 text-sm text-slate-500">Une évolution observée, jamais une projection : elle n’est pas appliquée à des personnes qui n’ont pas encore suivi l’action, et n’est affichée qu’à partir d’un nombre de cas suffisant.</p>
            </div>
            <div className="rounded-3xl border border-amber-100 bg-white p-7 shadow-xl shadow-amber-900/5">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Effets observés — exemple</p>
              <div className="mt-5 space-y-3">
                <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm">
                  <span className="text-slate-700">Cas mesurés après une formation</span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">nombre de cas</span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm">
                  <span className="text-slate-700">Évolution moyenne de la maturité</span>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700">points observés</span>
                </div>
              </div>
              <p className="mt-5 text-xs text-slate-500">Aperçu illustratif. Les chiffres réels dépendent des données de votre organisation, avec leur méthode et leurs limites.</p>
            </div>
          </div>
        </section>

        {/* Trend */}
        <section data-reveal aria-labelledby="tendance-titre" className="bg-amber-50/50">
          <div className="mx-auto max-w-[76rem] px-6 py-24">
            <div className="flex items-center gap-3 text-amber-700"><TrendingUp size={20} aria-hidden /><span className="text-xs font-bold uppercase tracking-[0.18em]">Dans le temps</span></div>
            <h2 id="tendance-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Une tendance, pas une photo isolée.</h2>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">L’évolution sur plusieurs semaines, pour toute l’organisation ou par groupe, distingue un incident isolé d’une dérive réelle — et confirme qu’un progrès se maintient.</p>
            <div className="mt-10 flex items-center gap-3 rounded-2xl border border-amber-100 bg-white p-6 shadow-sm">
              <LineChart size={24} aria-hidden className="shrink-0 text-amber-600" />
              <p className="text-sm text-slate-600">En amélioration, stable, ou en recul — avec un indicateur explicite quand trop peu de données existent encore pour conclure.</p>
            </div>
          </div>
        </section>

        {/* Cyber Health */}
        <section data-reveal aria-labelledby="health-titre" className="mx-auto max-w-[76rem] px-6 py-24">
          <div className="grid gap-14 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-600">Côté salarié</p>
              <h2 id="health-titre" className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">« Mon Cyber Health » : une progression, jamais une note.</h2>
              <p className="mt-5 text-lg leading-8 text-slate-600">Chaque collaborateur voit sa propre version, pensée pour encourager plutôt que surveiller.</p>
              <ul className="mt-8 space-y-4 text-slate-700">
                <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1 shrink-0 text-sky-600" />Aucun score, aucun niveau de risque, aucune comparaison avec ses collègues.</li>
                <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1 shrink-0 text-sky-600" />Une progression qui ne redescend jamais : stable ou en amélioration, jamais présentée comme un recul.</li>
                <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1 shrink-0 text-sky-600" />Ses points forts, et jusqu’à trois prochaines étapes formulées comme des habitudes à prendre.</li>
              </ul>
            </div>
            <div className="rounded-3xl border border-sky-100 bg-white p-7 shadow-xl shadow-sky-900/5">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Mon Cyber Health — aperçu</p>
              <div className="mt-5 rounded-2xl bg-gradient-to-br from-sky-500 via-indigo-500 to-violet-600 p-6 text-white">
                <p className="text-xs font-bold uppercase tracking-wide text-sky-100">Réflexes solides</p>
                <p className="mt-2 text-sm text-sky-50">Vous avez de bons réflexes face aux messages suspects. Continuez à les signaler : c’est ce qui protège aussi vos collègues.</p>
                <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-sky-100">Prochaine étape</p>
                <p className="mt-1 text-sm text-sky-50">Terminer le module en attente sur la vérification des demandes de paiement.</p>
              </div>
              <p className="mt-4 text-xs text-slate-500">Aperçu illustratif.</p>
            </div>
          </div>
        </section>

        {/* AI */}
        <section data-reveal aria-labelledby="ia-titre" className="bg-gradient-to-r from-amber-50 via-white to-sky-50">
          <div className="mx-auto max-w-4xl px-6 py-24 text-center">
            <Sparkles size={26} aria-hidden className="mx-auto text-amber-600" />
            <h2 id="ia-titre" className="mx-auto mt-5 max-w-2xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Demandez un résumé à l’assistant, pas une interprétation inventée.</h2>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-8 text-slate-600">L’assistant Humely peut résumer votre rapport de risque dans le chat — en lisant exactement les mêmes chiffres que le tableau de bord, jamais recalculés ni devinés.</p>
          </div>
        </section>

        {/* Cross-module — différenciation explicite */}
        <section data-reveal aria-labelledby="ecosysteme-titre" className="mx-auto max-w-[76rem] px-6 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">Dans l’écosystème Humely</p>
          <h2 id="ecosysteme-titre" className="mt-4 max-w-2xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Risques Humains oriente. Il ne teste pas, et ne forme pas — deux modules complémentaires font le terrain.</h2>
          <div className="mt-12 grid gap-5 md:grid-cols-2">
            <Link href="/produits/simulation" className="group marketing-card rounded-2xl border border-rose-200 bg-white p-7 shadow-sm">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-100 text-rose-700"><Target size={18} aria-hidden /></span>
              <h3 className="mt-4 text-lg font-semibold text-slate-900">Humely Simulation</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">La donnée qui alimente trois des quatre comportements suivis par Risques Humains.</p>
              <span className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-rose-700 group-hover:gap-2.5">Découvrir Simulation <ArrowRight size={14} aria-hidden /></span>
            </Link>
            <Link href="/produits/sensibilisation" className="group marketing-card rounded-2xl border border-sky-200 bg-white p-7 shadow-sm">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-100 text-sky-700"><BookOpenCheck size={18} aria-hidden /></span>
              <h3 className="mt-4 text-lg font-semibold text-slate-900">Humely Sensibilisation</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">L’action recommandée se termine presque toujours par un module à assigner ici.</p>
              <span className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-sky-700 group-hover:gap-2.5">Découvrir Sensibilisation <ArrowRight size={14} aria-hidden /></span>
            </Link>
          </div>
        </section>

        {/* Final CTA */}
        <section data-reveal aria-labelledby="cta-titre" className="relative overflow-hidden bg-gradient-to-br from-amber-600 via-orange-500 to-emerald-600">
          <div className="relative mx-auto max-w-4xl px-6 py-24 text-center">
            <h2 id="cta-titre" className="text-3xl font-bold tracking-tight text-white sm:text-5xl">Voyez où en est réellement votre organisation.</h2>
            <p className="mx-auto mt-6 max-w-xl text-lg text-amber-50">Un tableau de bord lisible, une priorité claire, aucune surprise sur ce qui est affiché à qui ni sur la façon dont les données individuelles sont utilisées.</p>
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/signup" className="inline-flex items-center gap-2 rounded-full bg-white px-8 py-3.5 font-semibold text-amber-700 shadow-lg hover:bg-amber-50">Essayer 14 jours <ArrowRight size={16} aria-hidden /></Link>
              <Link href="/tarification" className="inline-flex items-center rounded-full border border-white/40 px-8 py-3.5 font-semibold text-white hover:bg-white/10">Voir les tarifs</Link>
            </div>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
