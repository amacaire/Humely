import { Activity, BarChart3, BookOpen, Bot, FileBarChart, FishingHook, GraduationCap, HelpCircle, LayoutDashboard, ListChecks, Mail, MousePointerClick, Radar, Rocket, ShieldAlert, ShieldCheck, SlidersHorizontal, Sparkles, Trophy, UserPlus, Users, Workflow, type LucideIcon } from 'lucide-react';
import { FOOTER_ITEMS, HOME_ITEM, visibleItems } from '../components/nav/nav-config';
import { tx } from './i18n';
import { visibleGroups, type NavGroup, type ProductModule } from '../components/nav/nav-groups';

/**
 * The guided tour of the product. The steps are NOT a fixed list: each one is shown only if the member can open what it presents
 * (the same permission and locked-module rules as the menu), so the tour never talks about a page the member cannot reach.
 * Each step answers three questions, in this order: what it is for (`purpose`), what you can do with it (`points`), why it is
 * worth it (`benefit`). Steps are grouped in chapters, so a long visit stays navigable: a chapter can be skipped or jumped to.
 */

export type TourChapterId = 'start' | 'people' | 'simulate' | 'train' | 'measure' | 'manage';
export type TourAccent = 'violet' | 'sky' | 'rose' | 'emerald' | 'indigo' | 'amber' | 'fuchsia' | 'teal' | 'cyan';

/** `from`/`to`: the colourful header; `ring`: the halo around the lit element; `solid`: the button (white text stays readable on it). */
export const ACCENTS: Record<TourAccent, { from: string; to: string; ring: string; solid: string }> = {
  violet: { from: '#7c3aed', to: '#4338ca', ring: '#8b5cf6', solid: '#6d28d9' },
  sky: { from: '#0284c7', to: '#1d4ed8', ring: '#38bdf8', solid: '#0369a1' },
  rose: { from: '#e11d48', to: '#ea580c', ring: '#fb7185', solid: '#be123c' },
  emerald: { from: '#059669', to: '#0f766e', ring: '#34d399', solid: '#047857' },
  indigo: { from: '#4f46e5', to: '#7e22ce', ring: '#818cf8', solid: '#4338ca' },
  amber: { from: '#d97706', to: '#c2410c', ring: '#fbbf24', solid: '#b45309' },
  fuchsia: { from: '#c026d3', to: '#6d28d9', ring: '#e879f9', solid: '#a21caf' },
  teal: { from: '#0f766e', to: '#0e7490', ring: '#2dd4bf', solid: '#0f766e' },
  cyan: { from: '#0891b2', to: '#2563eb', ring: '#22d3ee', solid: '#0e7490' },
};

export const CHAPTERS: Record<TourChapterId, { label: string; accent: TourAccent }> = {
  start: { label: tx('Prise en main'), accent: 'violet' },
  people: { label: tx('Vos équipes'), accent: 'sky' },
  simulate: { label: tx('Simuler'), accent: 'rose' },
  train: { label: tx('Former'), accent: 'emerald' },
  measure: { label: tx('Mesurer'), accent: 'indigo' },
  manage: { label: tx('Piloter'), accent: 'teal' },
};

export type TourStep = {
  /** Stable, [a-z0-9-]{1,40}: it is what the server remembers (api/src/me/dto.ts#SaveMyTourDto). */
  id: string;
  chapter: TourChapterId;
  accent: TourAccent;
  title: string;
  /** What it is for. */
  purpose: string;
  /** What you can do with it. */
  points: string[];
  /** Why it is worth it. */
  benefit: string;
  icon: LucideIcon;
  /** Three smaller icons floating in the header: the things this area deals with. */
  sparks: [LucideIcon, LucideIcon, LucideIcon];
  /** The page to be on; the tour opens it. Absent: the step stays where the person is. */
  route?: string;
  /** `data-tour` values of what to light up, in order of preference (a page element first, the menu entry as a fallback). None: a card in the middle. */
  targets: string[];
  /** The menu group to hold open so that its entries can be lit (without touching what the person chose to fold). */
  focusGroup?: NavGroup['id'];
  /** Skipped, rather than shown unlit, when nothing is found to light up (the assistant can be switched off by the organization). */
  optional?: boolean;
};

type Draft = Omit<TourStep, 'accent'> & { accent?: TourAccent };
const step = (draft: Draft): TourStep => ({ ...draft, accent: draft.accent ?? CHAPTERS[draft.chapter].accent });

/** The `data-tour` of a menu entry, and of the folded header of its group when it has become a single link. */
export const leafTarget = (href: string) => `leaf:${href}`;
/** The entry itself; its group's header only stands in when the group has collapsed to a single link (see `buildTourSteps`). */
const nav = (href: string, group: NavGroup['id']) => [leafTarget(href), `nav-${group}`];

const WELCOME = step({
  id: 'welcome', chapter: 'start', title: tx('Bienvenue sur Humely'),
  purpose: tx('Humely réduit le risque de phishing dans votre organisation en répétant quatre gestes : simuler une attaque, former, mesurer, recommencer.'),
  points: [], benefit: '', icon: Sparkles, sparks: [FishingHook, GraduationCap, BarChart3], targets: [],
});

const DASH_SCORE = step({
  id: 'dash-score', chapter: 'start', title: tx('Votre tableau de bord'), icon: LayoutDashboard, sparks: [ShieldCheck, Activity, BarChart3],
  route: '/dashboard', targets: ['dash-score', 'dash-header'],
  purpose: tx('Le point de départ de chaque visite : le score de vigilance de vos équipes, calculé d’après vos campagnes terminées. Tant que rien n’est lancé, il vous guide vers la première étape.'),
  points: [tx('Comparer 7, 30 ou 90 jours avec les boutons de période.'), tx('Lire le score, sa tendance et la façon dont vos équipes réagissent face à un faux message : ignorer, cliquer ou signaler.')],
  benefit: tx('En un coup d’œil, vous savez si l’effort de sensibilisation porte ses fruits, et vous pouvez le montrer à votre direction.'),
});

const DASH_TODO = step({
  id: 'dash-todo', chapter: 'start', title: tx('Ce qu’il y a à faire'), icon: ListChecks, sparks: [Rocket, Mail, UserPlus],
  route: '/dashboard', targets: ['dash-todo'],
  purpose: tx('Humely repère à votre place ce qui demande une décision, et vous indique par où commencer quand vous n’avez encore rien lancé.'),
  points: [tx('Voir d’abord l’essentiel : campagne à terminer, signalement réel à examiner, prochaine étape de démarrage.'), tx('Cliquer sur une ligne pour arriver directement sur le bon écran.')],
  benefit: tx('Vous n’avez pas besoin de fouiller le produit : la prochaine action utile est toujours devant vous.'),
});

const QUICKSTART = step({
  id: 'quickstart', chapter: 'start', title: tx('Le démarrage rapide'), icon: Rocket, sparks: [Users, Mail, ShieldCheck], targets: ['quickstart'],
  purpose: tx('La fusée en haut de l’écran ouvre les trois réglages à faire avant votre première simulation, dans une fenêtre guidée.'),
  points: [tx('Ajouter vos collaborateurs, depuis un fichier ou votre annuaire Microsoft 365.'), tx('Régler l’envoi des e-mails pour que vos simulations arrivent bien.'), tx('Sécuriser votre propre compte avec la double authentification.')],
  benefit: tx('Elle reste disponible à tout moment : un clic suffit pour voir ce qu’il reste à configurer.'),
});

const PEOPLE = step({
  id: 'people', chapter: 'people', title: tx('Vos employés'), icon: Users, sparks: [UserPlus, Workflow, ShieldCheck],
  route: '/employees', targets: ['emp-actions', ...nav('/employees', 'people')], focusGroup: 'people',
  purpose: tx('La liste des personnes qui reçoivent vos simulations et vos formations. Rien ne part tant qu’elle n’est pas renseignée.'),
  points: [tx('Ajouter quelqu’un à la main, importer un fichier CSV ou relier votre annuaire Microsoft 365.'), tx('Ouvrir une fiche pour voir l’historique d’une personne : clics, signalements, cours suivis.'), tx('Les ranger en groupes (services, sites) pour viser ou comparer.')],
  benefit: tx('Plus la liste est juste, plus les chiffres sont fiables. Les départs sont archivés avec leur historique, et restaurables.'),
});

const CAMPAIGNS = step({
  id: 'campaigns', chapter: 'simulate', title: tx('Vos campagnes'), icon: FishingHook, sparks: [Mail, MousePointerClick, ShieldCheck],
  route: '/campaigns', targets: ['camp-create', ...nav('/campaigns', 'simulator')], focusGroup: 'simulator',
  purpose: tx('Une campagne envoie un faux e-mail de phishing à des collaborateurs et observe qui l’ouvre, clique, saisit des identifiants ou le signale.'),
  points: [tx('Créer une campagne de zéro, ou partir d’un modèle prêt à l’emploi.'), tx('Choisir qui la reçoit et quand elle part.'), tx('Suivre les résultats au fil de l’eau, puis les retrouver dans Rapports.')],
  benefit: tx('Vous mesurez de vrais réflexes sans aucun danger : rien n’est envoyé tant que vous ne lancez pas, et chaque clic mène à une explication, pas à une sanction.'),
});

const LIBRARY = step({
  id: 'library', chapter: 'simulate', title: tx('Les modèles de campagnes'), icon: BookOpen, sparks: [Mail, MousePointerClick, Sparkles],
  route: '/campaigns/library', targets: nav('/campaigns/library', 'simulator'), focusGroup: 'simulator',
  purpose: tx('Des simulations complètes, conçues par Humely : l’e-mail, la page qui s’affiche après le clic, les indices à repérer et le quiz.'),
  points: [tx('Prévisualiser chaque simulation sans rien envoyer.'), tx('En choisir une pour préparer une campagne en quelques clics.'), tx('Retrouver vos propres e-mails et pages dans « Modèles d’e-mails » et « Pages de simulation ».')],
  benefit: tx('Vous lancez une simulation crédible sans rien rédiger, et vous gardez la possibilité de la personnaliser.'),
});

const AUTOMATION = step({
  id: 'automation', chapter: 'simulate', title: tx('L’automatisation'), icon: Workflow, sparks: [FishingHook, ListChecks, ShieldCheck],
  route: '/automatisation', targets: nav('/automatisation', 'simulator'), focusGroup: 'simulator',
  purpose: tx('Des programmes qui lancent des simulations à intervalle régulier, sans que vous ayez à y repenser.'),
  points: [tx('Choisir le rythme et les groupes concernés.'), tx('Valider chaque proposition avant son envoi, et voir les retests déclenchés par un mauvais résultat.'), tx('Tout suspendre d’un seul geste pour l’organisation en cas de besoin.')],
  benefit: tx('La sensibilisation devient continue, au lieu d’un événement annuel que tout le monde oublie.'),
});

const REPORTS_FROM_STAFF = step({
  id: 'signalements', chapter: 'simulate', title: tx('Les signalements'), icon: ShieldAlert, sparks: [Mail, ShieldCheck, ListChecks],
  route: '/phishing-reports', targets: nav('/phishing-reports', 'simulator'), focusGroup: 'simulator',
  purpose: tx('Quand un employé signale avec le bouton « Signaler » un e-mail suspect qui n’est pas une simulation, il arrive ici.'),
  points: [tx('Lire le message signalé et décider : vraie menace ou fausse alerte.'), tx('Savoir quelles attaques réelles visent votre organisation.')],
  benefit: tx('Vos équipes deviennent un système d’alerte : une vraie attaque peut être repérée avant qu’elle ne fasse des dégâts.'),
});

const COURSES = step({
  id: 'courses', chapter: 'train', title: tx('La bibliothèque de cours'), icon: GraduationCap, sparks: [BookOpen, Sparkles, ListChecks],
  route: '/formations', targets: nav('/formations', 'academy'), focusGroup: 'academy',
  purpose: tx('Des cours courts, créés et tenus à jour par Humely, pour apprendre à repérer les pièges et réagir.'),
  points: [tx('Parcourir et prévisualiser le catalogue.'), tx('Assigner un cours à des personnes ou à des groupes, et suivre qui l’a terminé.'), tx('Créer vos propres cours dans « Mes formations », avec l’aide de l’assistant.')],
  benefit: tx('Chacun apprend au bon moment, et vous voyez les résultats dans le rapport de formation.'),
});

const PROGRAMS = step({
  id: 'programs', chapter: 'train', title: tx('Les programmes de formation'), icon: Workflow, sparks: [GraduationCap, ListChecks, Users],
  route: '/programs', targets: nav('/programs', 'academy'), focusGroup: 'academy',
  purpose: tx('Des programmes qui assignent des cours à un public selon un calendrier, comme l’automatisation le fait pour les simulations.'),
  points: [tx('Choisir le public, les cours et le rythme.'), tx('Approuver chaque cycle avant que les formations ne soient assignées.'), tx('Tout suspendre d’un geste si besoin.')],
  benefit: tx('La formation suit un rythme régulier sans que vous ayez à relancer chacun à la main.'),
});

const RISK = step({
  id: 'risk', chapter: 'measure', title: tx('Le risque humain'), icon: ShieldAlert, sparks: [Activity, Users, ListChecks],
  route: '/risk', targets: nav('/risk', 'risk'), focusGroup: 'risk',
  purpose: tx('Où se concentre le risque dans votre organisation, pourquoi, et quelles actions mener en premier.'),
  points: [tx('Suivre les actions prioritaires : quoi faire, dans quel ordre, pour combien de personnes.'), tx('Repérer les personnes et les groupes à accompagner, classés par priorité.'), tx('Savoir si des adresses professionnelles apparaissent dans une fuite de données publique, si vous activez cette détection.')],
  benefit: tx('Vous concentrez vos efforts là où ils comptent, plutôt que de former tout le monde de la même façon.'),
});

const SENTINEL = step({
  id: 'sentinel', chapter: 'measure', accent: 'cyan', title: tx('Sentinel'), icon: Radar, sparks: [ShieldCheck, Users, Activity],
  route: '/sentinel', targets: nav('/sentinel', 'sentinel'), focusGroup: 'sentinel',
  purpose: tx('La santé de sécurité des comptes de votre Microsoft 365 ou de votre Active Directory, en lecture seule : Humely ne modifie rien chez vous.'),
  points: [tx('Repérer les comptes sans double authentification, inactifs ou aux droits trop larges.'), tx('Suivre des recommandations classées par priorité, avec ce qui les justifie.')],
  benefit: tx('Vous voyez les failles que le phishing exploiterait, avant qu’elles ne soient utilisées.'),
});

const REPORTS = step({
  id: 'reports', chapter: 'measure', title: tx('Les rapports'), icon: FileBarChart, sparks: [BarChart3, MousePointerClick, ListChecks],
  route: '/reports', targets: nav('/reports', 'insights'), focusGroup: 'insights',
  purpose: tx('La posture de sécurité humaine de toute l’organisation : maturité, évolution, effet de la sensibilisation et actions à prioriser.'),
  points: [tx('Choisir la période et le groupe à analyser.'), tx('Relier simulations, formations et risque humain sans les mélanger.'), tx('Exporter le rapport direction en PDF.')],
  benefit: tx('Vous disposez de preuves chiffrées à présenter à votre direction ou à vos auditeurs.'),
});

const LEAGUE = step({
  id: 'league', chapter: 'measure', accent: 'amber', title: tx('La Cyber League'), icon: Trophy, sparks: [Sparkles, Users, ShieldCheck],
  route: '/gamification', targets: ['nav-league', ...nav('/gamification', 'league')],
  purpose: tx('Les bons réflexes de vos équipes transformés en saisons mensuelles, avec podium, classement et badges.'),
  points: [tx('Voir qui se distingue et quels badges ont été gagnés.'), tx('Rien ne mesure le risque ici, et la participation au classement est volontaire.')],
  benefit: tx('Un peu de jeu entretient l’envie de progresser, sans exposer ni sanctionner personne.'),
});

const ASSISTANT = step({
  id: 'assistant', chapter: 'manage', accent: 'fuchsia', title: tx('Votre assistant'), icon: Bot, sparks: [Sparkles, BookOpen, Mail], targets: ['assistant'], optional: true,
  purpose: tx('Un assistant intégré, toujours disponible en bas à droite, qui connaît votre organisation.'),
  points: [tx('Lui poser une question, par exemple « Que dois-je prioriser en ce moment ? ».'), tx('Lui demander de résumer les résultats de votre dernière campagne.'), tx('Lui faire rédiger un brouillon de cours ou de modèle d’e-mail à relire.')],
  benefit: tx('Il vous fait gagner du temps et vous gardez la main : ce qu’il prépare reste un brouillon jusqu’à ce que vous le validiez.'),
});

const SETTINGS = step({
  id: 'settings', chapter: 'manage', title: tx('Configuration et aide'), icon: SlidersHorizontal, sparks: [Users, Mail, HelpCircle], targets: ['nav-settings'],
  purpose: tx('Tous les réglages de votre organisation, regroupés au même endroit, et le centre d’aide juste en dessous.'),
  points: [tx('Gérer les membres et leurs rôles : qui peut faire quoi.'), tx('Régler l’envoi des e-mails, vos domaines et le bouton « Signaler » d’Outlook.'), tx('Ouvrir le centre d’aide : guides pas à pas et réponses aux questions courantes.')],
  benefit: tx('Ce qui se règle une seule fois est ici ; le reste du produit reste centré sur le suivi.'),
});

const HELP = step({
  id: 'help', chapter: 'manage', title: tx('Le centre d’aide'), icon: HelpCircle, sparks: [BookOpen, Sparkles, ListChecks], targets: ['nav-help'],
  purpose: tx('Des guides pas à pas et des réponses aux questions courantes, pour avancer sans attendre.'),
  points: [tx('Chercher un sujet ou parcourir les catégories.'), tx('Ouvrir le guide qui correspond à la page où vous vous trouvez.')],
  benefit: tx('Vous trouvez la réponse vous-même, au moment où vous en avez besoin.'),
});

export type TourContext = { can: (permission: string) => boolean; locked?: ReadonlySet<ProductModule> };

/**
 * The steps this member is shown, in the order of the product: setup first, then the loop simulate → train → measure, then
 * administration. A step needing a menu entry is kept only if that entry is visible and not locked for the organization.
 */
export function buildTourSteps({ can, locked = new Set() }: TourContext): TourStep[] {
  const open = new Set(visibleGroups(can, locked).flatMap(({ leaves }) => leaves.filter((l) => !l.locked).map((l) => l.href)));
  const withEntry = (href: string, candidate: TourStep) => (open.has(href) ? [candidate] : []);
  // A group with several entries shows each of them: the step lights its own entry, never the group's header. With a single entry the group is
  // a plain link, and that link is what there is to light.
  const entries = new Map(visibleGroups(can, locked).map(({ group, leaves }) => [group.id, leaves.filter((l) => !l.locked).length]));
  const own = (candidate: TourStep): TourStep => (candidate.focusGroup && (entries.get(candidate.focusGroup) ?? 0) > 1 ? { ...candidate, targets: candidate.targets.filter((t) => t !== `nav-${candidate.focusGroup}`) } : candidate);
  const canHome = !HOME_ITEM.permission || can(HOME_ITEM.permission);
  const footer = visibleItems(FOOTER_ITEMS, can, false);
  return [
    WELCOME,
    ...(canHome ? [DASH_SCORE, DASH_TODO] : []),
    ...(can('organization.settings.manage') ? [QUICKSTART] : []),
    ...withEntry('/employees', own(PEOPLE)),
    ...withEntry('/campaigns', own(CAMPAIGNS)),
    ...withEntry('/campaigns/library', own(LIBRARY)),
    ...withEntry('/automatisation', own(AUTOMATION)),
    ...withEntry('/phishing-reports', own(REPORTS_FROM_STAFF)),
    ...withEntry('/formations', own(COURSES)),
    ...withEntry('/programs', own(PROGRAMS)),
    ...withEntry('/risk', own(RISK)),
    ...withEntry('/sentinel', own(SENTINEL)),
    ...withEntry('/reports', own(REPORTS)),
    ...withEntry('/gamification', own(LEAGUE)),
    ASSISTANT,
    ...(footer.some((item) => item.href === '/settings/organization') ? [SETTINGS] : footer.some((item) => item.href === '/help') ? [HELP] : []),
  ];
}

/** Where to pick the tour up: the step it stopped on, or — when that step no longer exists for this member — the beginning. */
export function resolveStartIndex(steps: readonly TourStep[], stepId: string | null | undefined): number {
  const index = stepId ? steps.findIndex((s) => s.id === stepId) : -1;
  return index < 0 ? 0 : index;
}

/** The `data-tour` value of a menu entry of the pinned footer. */
export const FOOTER_TOUR_ID: Record<string, string> = { '/settings/organization': 'nav-settings', '/help': 'nav-help' };

export type ChapterProgress = { id: TourChapterId; label: string; accent: TourAccent; first: number; count: number; /** Steps of this chapter already reached (0 = none). */ reached: number };

/** The chapters in order, each with where it starts, how many steps it has and how far the tour has gone through it. */
export function chaptersOf(steps: readonly TourStep[], index: number): ChapterProgress[] {
  const chapters: ChapterProgress[] = [];
  steps.forEach((s, i) => {
    let chapter = chapters[chapters.length - 1];
    if (!chapter || chapter.id !== s.chapter) { chapter = { id: s.chapter, label: CHAPTERS[s.chapter].label, accent: CHAPTERS[s.chapter].accent, first: i, count: 0, reached: 0 }; chapters.push(chapter); }
    chapter.count += 1;
    if (i <= index) chapter.reached += 1;
  });
  return chapters;
}

/** The first step of the next chapter, or null when this is the last one. */
export function nextChapterStart(steps: readonly TourStep[], index: number): number | null {
  const current = steps[index]?.chapter;
  const next = steps.findIndex((s, i) => i > index && s.chapter !== current);
  return next < 0 ? null : next;
}

/* ─── Placement of the explanation card ──────────────────────────────────────────────────────────────────────────── */

export type Rect = { top: number; left: number; width: number; height: number };
export type Size = { width: number; height: number };
export type Side = 'right' | 'left' | 'bottom' | 'top';
export type Placement = { side: Side; top: number; left: number; /** Where the pointer sits along the card's edge, from its start. */ pointer: number };

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

/**
 * The first side, in order of preference, where the card fits entirely on screen next to the element, centred on it and kept
 * `margin` away from the edges. Null when it fits nowhere: the interface then docks the card at the bottom of the screen rather
 * than covering the element or running off screen.
 */
export function computePlacement(target: Rect, card: Size, viewport: Size, options: { gap?: number; margin?: number; order?: Side[] } = {}): Placement | null {
  const { gap = 18, margin = 12, order = ['right', 'bottom', 'left', 'top'] } = options;
  const centreX = target.left + target.width / 2;
  const centreY = target.top + target.height / 2;
  for (const side of order) {
    const fits = side === 'right' ? target.left + target.width + gap + card.width <= viewport.width - margin
      : side === 'left' ? target.left - gap - card.width >= margin
      : side === 'bottom' ? target.top + target.height + gap + card.height <= viewport.height - margin
      : target.top - gap - card.height >= margin;
    if (!fits) continue;
    if (side === 'right' || side === 'left') {
      if (card.height > viewport.height - margin * 2) continue;
      const top = clamp(centreY - card.height / 2, margin, viewport.height - card.height - margin);
      const left = side === 'right' ? target.left + target.width + gap : target.left - gap - card.width;
      return { side, top, left, pointer: clamp(centreY - top, 24, card.height - 24) };
    }
    const left = clamp(centreX - card.width / 2, margin, viewport.width - card.width - margin);
    const top = side === 'bottom' ? target.top + target.height + gap : target.top - gap - card.height;
    return { side, top, left, pointer: clamp(centreX - left, 24, card.width - 24) };
  }
  return null;
}

/**
 * Where a wide card goes when the lit element is too wide for a card beside it: just below it, else just above it, else docked at the
 * bottom of the screen. `clear` says whether the card then leaves the element uncovered (false only for that last resort, which covers
 * part of the page). `minTop` keeps it clear of the sticky page header.
 */
export function computeDock(target: Rect | null, cardHeight: number, viewport: Size, options: { minTop?: number; margin?: number; gap?: number } = {}): { top: number; clear: boolean } {
  const { minTop = 84, margin = 16, gap = 16 } = options;
  if (target) {
    const below = target.top + target.height + gap;
    if (below + cardHeight <= viewport.height - margin) return { top: below, clear: true };
    const above = target.top - gap - cardHeight;
    if (above >= minTop) return { top: above, clear: true };
  }
  return { top: Math.max(margin, viewport.height - cardHeight - margin), clear: target === null };
}

/** Below this width the menu is a drawer, not a visible sidebar. The card then becomes a panel at the bottom of the screen (Tailwind `lg`). */
export const TOUR_MIN_SPOTLIGHT_WIDTH = 1024;
