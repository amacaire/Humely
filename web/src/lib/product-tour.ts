import { Compass, type LucideIcon } from 'lucide-react';
import { FOOTER_ITEMS, HOME_ITEM, visibleItems } from '../components/nav/nav-config';
import { tx } from './i18n';
import { NAV_GROUPS, visibleGroups, type NavGroup, type ProductModule } from '../components/nav/nav-groups';

/**
 * The guided tour of the product. It follows the sidebar, entry by entry and in the sidebar's own order: what the menu shows from top to
 * bottom is what the tour presents from first step to last (then the two tools that float outside the menu). Nothing is hard-wired to a
 * page list: the steps are built from the same navigation model and the same permission and locked-module rules as the menu, so the tour
 * never talks about a page the member cannot open, and never drifts from the menu when it changes.
 *
 * A step is one of three kinds:
 *  - `welcome`: the opening card;
 *  - `module`: one entry of the menu, lit in the menu. It says what the module is for and lists its pages, in the menu's order;
 *  - `action`: the one essential gesture of a module, lit in the page itself (create a campaign, add employees).
 * The copy is short on purpose: a title that says the value, one or two sentences, and at most five rows.
 */

export type TourChapterId = 'welcome' | 'dashboard' | NavGroup['id'] | 'footer' | 'handy';
export type TourStepKind = 'welcome' | 'module' | 'action';
/** Where the lit element lives: `menu` (the sidebar, which is a drawer on small screens) or `page` (the content, the top bar, floating tools). */
export type TourRegion = 'menu' | 'page';

export type TourRow = { label: string; text: string };

export type TourStep = {
  /** Stable, [a-z0-9-]{1,40}: it is what the server remembers (api/src/me/dto.ts#SaveMyTourDto). */
  id: string;
  kind: TourStepKind;
  chapter: TourChapterId;
  /** The chapter's name and icon (the menu's own, so that the tour speaks the menu's language). */
  chapterLabel: string;
  icon: LucideIcon;
  title: string;
  body: string;
  /** The pages of the module, in the menu's order (module steps only). */
  rows: TourRow[];
  /** The page to be on; the tour opens it. Absent: the step stays where the person is. */
  route?: string;
  /** `data-tour` values of what to light up, in order of preference. None: a card in the middle. */
  targets: string[];
  region: TourRegion;
  /** The menu group to hold open so that its pages are visible (without touching what the person chose to fold). */
  focusGroup?: NavGroup['id'];
  /** Passed over, instead of shown unlit, when nothing is found to light up (the assistant can be switched off by the organization). */
  optional?: boolean;
};

/** The `data-tour` of a menu page, of a whole menu group (header and pages), and of the pinned footer of the menu. */
export const leafTarget = (href: string) => `leaf:${href}`;
export const groupTarget = (id: NavGroup['id']) => `group:${id}`;
export const FOOTER_TARGET = 'nav-footer';
/** The `data-tour` value of a menu entry of the pinned footer (kept for the sidebar). */
export const FOOTER_TOUR_ID: Record<string, string> = { '/settings/organization': 'nav-settings', '/help': 'nav-help' };

type ModuleCopy = {
  title: string;
  body: string;
  /** The pages worth naming, by address; the label is the menu's own. A page the member cannot open is left out. */
  rows: Array<[href: string, text: string]>;
  /** The module's essential gesture, lit in its page. */
  action?: { id: string; route: string; target: string; permission: string; title: string; body: string };
};

const MODULE_COPY: Record<NavGroup['id'], ModuleCopy> = {
  simulator: {
    title: tx('Testez les réflexes de vos équipes'),
    body: tx('Une campagne envoie un faux e-mail de phishing et montre qui l’ouvre, qui clique et qui le signale. Chaque clic mène à une explication.'),
    rows: [
      ['/campaigns', tx('Créer, programmer et suivre vos simulations.')],
      ['/automatisation', tx('Des simulations qui reviennent à intervalle régulier.')],
      ['/campaigns/library', tx('Des scénarios prêts à l’emploi pour vos campagnes.')],
      ['/phishing-reports', tx('Les vrais e-mails suspects signalés par vos équipes.')],
      ['/simulation/reports', tx('Les résultats de chaque campagne.')],
    ],
    action: {
      id: 'simulator-action', route: '/campaigns', target: 'camp-create', permission: 'campaigns.create',
      title: tx('Créez votre première campagne'),
      body: tx('Partez d’un modèle ou d’une page blanche, choisissez les destinataires, puis le moment de l’envoi. Rien ne part sans votre accord.'),
    },
  },
  academy: {
    title: tx('Formez vos équipes, un cours à la fois'),
    body: tx('Les cours aident à repérer les pièges et à bien réagir. Vous les assignez, puis vous voyez qui les a terminés.'),
    rows: [
      ['/formations', tx('Le catalogue créé et mis à jour par Humely.')],
      ['/formations/mes-cours', tx('Les cours que vous créez vous-même.')],
      ['/formations/reports', tx('Qui a suivi quoi, et qui relancer.')],
      ['/programs', tx('Des formations assignées automatiquement, à rythme régulier.')],
    ],
  },
  risk: {
    title: tx('Voyez où se concentre le risque'),
    body: tx('Ce module indique où en est la maturité de vos équipes, pourquoi, et par où commencer. Le risque se mesure collectivement, pour accompagner et suivre les progrès.'),
    rows: [
      ['/risk', tx('L’état de la maturité, en quatre questions.')],
      ['/risk/actions', tx('Quoi faire, et dans quel ordre.')],
      ['/risk/employees', tx('Les personnes à accompagner en premier.')],
      ['/risk/groups', tx('Comparer vos services et vos sites.')],
      ['/risk/exposure', tx('Vos adresses repérées dans une fuite publique, si vous activez la détection.')],
    ],
  },
  sentinel: {
    title: tx('Surveillez la santé de vos comptes'),
    body: tx('Sentinel analyse la sécurité de votre Microsoft 365 ou de votre Active Directory, en lecture seule. Humely ne modifie rien chez vous.'),
    rows: [
      ['/sentinel', tx('Ce qui est vérifié, et ce qui ne l’est pas.')],
      ['/sentinel/findings', tx('Les failles repérées, classées par gravité.')],
      ['/sentinel/recommendations', tx('Quoi corriger en premier, et pourquoi.')],
      ['/sentinel/identities', tx('Les comptes sans double authentification, ou inactifs.')],
    ],
  },
  people: {
    title: tx('Les personnes que vous formez'),
    body: tx('C’est la liste de celles et ceux qui reçoivent vos simulations et vos formations. Tant qu’elle est vide, rien ne peut partir.'),
    rows: [
      ['/employees', tx('Les fiches, leur historique et leur statut.')],
      ['/employees/groups', tx('Des services ou des sites, pour cibler ou comparer.')],
    ],
    action: {
      id: 'people-action', route: '/employees', target: 'emp-actions', permission: 'employees.create',
      title: tx('Ajoutez vos employés'),
      body: tx('Un par un, depuis un fichier CSV ou en connectant votre annuaire Microsoft 365 ou Google Workspace.'),
    },
  },
  insights: {
    title: tx('Suivez ce que vos actions changent'),
    body: tx('Cette page résume la sécurité humaine de votre organisation, avec sa maturité, son évolution et les actions à prioriser. Le rapport direction s’exporte en PDF.'),
    rows: [],
  },
  league: {
    title: tx('Un peu de jeu pour progresser'),
    body: tx('Les bons réflexes de vos équipes deviennent des saisons mensuelles, avec podium, classement et badges. La participation est volontaire, et rien ici ne mesure le risque.'),
    rows: [],
  },
};

const FOOTER_COPY: Record<string, string> = {
  '/settings/organization': tx('Membres, rôles, envoi des e-mails, domaines et bouton « Signaler ».'),
  '/help': tx('Des guides pas à pas et des réponses aux questions courantes.'),
};

const make = (step: Omit<TourStep, 'rows' | 'targets'> & Partial<Pick<TourStep, 'rows' | 'targets'>>): TourStep => ({ rows: [], targets: [], ...step });

export type TourContext = { can: (permission: string) => boolean; locked?: ReadonlySet<ProductModule> };

/**
 * The steps this member is shown, in the order of the menu. A module is kept only if the member can open at least one of its pages and the
 * organization has not switched it off; its rows are those of its pages the member can open.
 */
export function buildTourSteps({ can, locked = new Set() }: TourContext): TourStep[] {
  const steps: TourStep[] = [
    make({ id: 'welcome', kind: 'welcome', chapter: 'welcome', chapterLabel: tx('Visite guidée'), icon: Compass, title: tx('Bienvenue sur Humely'), body: tx('Faisons le tour ensemble, module par module, dans l’ordre de votre menu de gauche.'), region: 'page' }),
  ];

  if (!HOME_ITEM.permission || can(HOME_ITEM.permission)) {
    steps.push(make({
      id: 'dashboard', kind: 'module', chapter: 'dashboard', chapterLabel: tx('Tableau de bord'), icon: HOME_ITEM.icon,
      title: tx('Votre point de départ'),
      body: tx('Le tableau de bord affiche le score de vigilance de vos équipes, calculé à partir de vos campagnes terminées. Tant que rien n’est lancé, il vous aide à démarrer.'),
      // The score once there is something to measure; before that, the card that tells a new organization where to begin.
      route: '/dashboard', targets: ['dash-score', 'dash-todo', 'dash-header'], region: 'page',
    }));
  }

  // The menu draws the products first, then what cuts across them: the tour reads it the same way.
  const groups = visibleGroups(can, locked);
  const ordered = [...groups.filter(({ group }) => group.zone === 'modules'), ...groups.filter(({ group }) => group.zone === 'workspace')];
  for (const { group, leaves } of ordered) {
    const open = leaves.filter((leaf) => !leaf.locked);
    if (open.length === 0) continue;
    const copy = MODULE_COPY[group.id];
    const openHrefs = new Set(open.map((leaf) => leaf.href));
    // A group with one page is a plain link in the menu, written like its neighbours: that link is what there is to light, and there is nothing to list.
    const single = leaves.length === 1;
    const rows = single ? [] : copy.rows.filter(([href]) => openHrefs.has(href)).map(([href, text]) => ({ label: open.find((leaf) => leaf.href === href)!.label, text }));
    steps.push(make({
      id: group.id, kind: 'module', chapter: group.id, chapterLabel: group.label, icon: group.icon,
      title: copy.title, body: copy.body, rows,
      route: open[0].href, targets: single ? [`nav-${group.id}`] : [groupTarget(group.id), `nav-${group.id}`], region: 'menu', focusGroup: group.id,
    }));
    const action = copy.action;
    if (action && can(action.permission) && openHrefs.has(action.route)) {
      steps.push(make({
        id: action.id, kind: 'action', chapter: group.id, chapterLabel: group.label, icon: group.icon,
        title: action.title, body: action.body, route: action.route, targets: [action.target], region: 'page', focusGroup: group.id,
      }));
    }
  }

  const footer = visibleItems(FOOTER_ITEMS, can, false);
  if (footer.length > 0) {
    steps.push(make({
      id: 'footer', kind: 'module', chapter: 'footer', chapterLabel: tx('Configuration et aide'), icon: footer[0].icon,
      title: tx('Réglages et aide, en bas du menu'),
      body: tx('Ces deux entrées restent épinglées en bas du menu, quelle que soit la page où vous vous trouvez.'),
      rows: footer.filter((item) => FOOTER_COPY[item.href]).map((item) => ({ label: item.label, text: FOOTER_COPY[item.href] })),
      targets: [FOOTER_TARGET], region: 'menu',
    }));
  }

  // Outside the menu: the two tools that float over every page.
  if (can('organization.settings.manage')) {
    steps.push(make({
      id: 'quickstart', kind: 'module', chapter: 'handy', chapterLabel: tx('À portée de main'), icon: Compass,
      title: tx('Le démarrage rapide'),
      body: tx('La fusée, en haut de l’écran, ouvre la mise en route. Elle vous aide à ajouter vos collaborateurs, à régler l’envoi des e-mails et, si vous le souhaitez, à sécuriser votre compte.'),
      targets: ['quickstart'], region: 'page',
    }));
  }
  steps.push(make({
    id: 'assistant', kind: 'module', chapter: 'handy', chapterLabel: tx('À portée de main'), icon: Compass,
    title: tx('Un assistant qui connaît vos résultats'),
    body: tx('Posez-lui une question, demandez un résumé de votre dernière campagne ou un brouillon de cours. Ce qu’il prépare reste un brouillon tant que vous ne l’avez pas validé.'),
    targets: ['assistant'], region: 'page', optional: true,
  }));
  return steps;
}

/** Where to pick the tour up: the step it stopped on, or — when that step no longer exists for this member — the beginning. */
export function resolveStartIndex(steps: readonly TourStep[], stepId: string | null | undefined): number {
  const index = stepId ? steps.findIndex((s) => s.id === stepId) : -1;
  return index < 0 ? 0 : index;
}

/** The menu's group ids in the order the sidebar draws them (products, then what cuts across them). */
export const MENU_ORDER: NavGroup['id'][] = [...NAV_GROUPS.filter((g) => g.zone === 'modules'), ...NAV_GROUPS.filter((g) => g.zone === 'workspace')].map((g) => g.id);

/* ─── Progress ───────────────────────────────────────────────────────────────────────────────────────────────────────── */

export type ChapterProgress = { id: TourChapterId; label: string; first: number; count: number; /** Steps of this chapter already reached (0 = none). */ reached: number };

/** The chapters in order (the welcome card is not one), each with where it starts, how many steps it has and how far the tour has gone through it. */
export function chaptersOf(steps: readonly TourStep[], index: number): ChapterProgress[] {
  const chapters: ChapterProgress[] = [];
  steps.forEach((s, i) => {
    if (s.kind === 'welcome') return;
    let chapter = chapters[chapters.length - 1];
    if (!chapter || chapter.id !== s.chapter) { chapter = { id: s.chapter, label: s.chapterLabel, first: i, count: 0, reached: 0 }; chapters.push(chapter); }
    chapter.count += 1;
    if (i <= index) chapter.reached += 1;
  });
  return chapters;
}

/** How long the visit is said to last: a step is read in about twelve seconds. */
export function estimateMinutes(stepCount: number): number {
  return Math.max(2, Math.round((stepCount * 12) / 60));
}

/* ─── Placement of the explanation card ──────────────────────────────────────────────────────────────────────────────── */

export type Rect = { top: number; left: number; width: number; height: number };
export type Size = { width: number; height: number };
export type Side = 'right' | 'left' | 'bottom' | 'top';
export type Placement = { side: Side; x: number; y: number };

export const MENU_ORDER_SIDES: readonly Side[] = ['right'];
export const PAGE_ORDER_SIDES: readonly Side[] = ['bottom', 'top', 'right', 'left'];

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

/**
 * The first side, in order of preference, where the card fits entirely on screen next to the element, centred on it and kept `margin` away
 * from the edges. `prefer` (the side it had a moment ago) is tried first, so that a card does not flip sides while the element moves a few
 * pixels. Null when it fits nowhere: the caller then moves it to the corner away from the element (`placeInCorner`).
 */
export function placeCard(target: Rect, card: Size, viewport: Size, options: { gap?: number; margin?: number; order?: readonly Side[]; prefer?: Side | null } = {}): Placement | null {
  const { gap = 16, margin = 16, order = PAGE_ORDER_SIDES, prefer = null } = options;
  const sides = prefer && order.includes(prefer) ? [prefer, ...order.filter((s) => s !== prefer)] : order;
  const centreX = target.left + target.width / 2;
  const centreY = target.top + target.height / 2;
  for (const side of sides) {
    const fits = side === 'right' ? target.left + target.width + gap + card.width <= viewport.width - margin && card.height <= viewport.height - margin * 2
      : side === 'left' ? target.left - gap - card.width >= margin && card.height <= viewport.height - margin * 2
      : side === 'bottom' ? target.top + target.height + gap + card.height <= viewport.height - margin && card.width <= viewport.width - margin * 2
      : target.top - gap - card.height >= margin && card.width <= viewport.width - margin * 2;
    if (!fits) continue;
    if (side === 'right' || side === 'left') {
      return { side, x: side === 'right' ? target.left + target.width + gap : target.left - gap - card.width, y: clamp(centreY - card.height / 2, margin, viewport.height - card.height - margin) };
    }
    return { side, x: clamp(centreX - card.width / 2, margin, viewport.width - card.width - margin), y: side === 'bottom' ? target.top + target.height + gap : target.top - gap - card.height };
  }
  return null;
}

/** The last resort when the card fits beside the element on no side (an element as big as the window): the corner of the window farthest from its centre. */
export function placeInCorner(target: Rect, card: Size, viewport: Size, margin = 24): { x: number; y: number } {
  const centreX = target.left + target.width / 2;
  const centreY = target.top + target.height / 2;
  const right = centreX < viewport.width / 2;
  const bottom = centreY < viewport.height / 2;
  return { x: Math.max(margin, right ? viewport.width - card.width - margin : margin), y: Math.max(margin, bottom ? viewport.height - card.height - margin : margin) };
}

/**
 * The card as a panel on the edge of a small screen: at the bottom, unless the element would be covered there and the top is clear (then at the top).
 * When neither side is clear, the side with more room (the least covered).
 */
export function placeSheet(target: Rect | null, card: Size, viewport: Size, margin = 12): { at: 'top' | 'bottom'; x: number; y: number } {
  const roomBelow = target ? viewport.height - (target.top + target.height) : viewport.height;
  const roomAbove = target ? target.top : viewport.height;
  const need = card.height + margin;
  const at = roomBelow >= need ? 'bottom' : roomAbove >= need ? 'top' : roomBelow >= roomAbove ? 'bottom' : 'top';
  return { at, x: Math.round((viewport.width - card.width) / 2), y: at === 'top' ? margin : Math.max(margin, viewport.height - card.height - margin) };
}

/**
 * How far to scroll the page so that an element of the content and its card are both comfortably on screen: nothing when they already are, else
 * the element is brought up so that the element and its card, together, are centred (or the element sits at the top when they cannot both fit).
 * Positive = scroll down.
 */
export function scrollDeltaFor(target: Rect, card: Size, viewport: Size, options: { topInset?: number; gap?: number; margin?: number; order?: readonly Side[] } = {}): number {
  const { topInset = 88, gap = 16, margin = 16, order = PAGE_ORDER_SIDES } = options;
  const visible = target.top >= topInset - 16 && target.top + target.height <= viewport.height - margin;
  if (visible && placeCard(target, card, viewport, { gap, margin, order }) !== null) return 0;
  const stack = target.height + gap + card.height;
  const desiredTop = stack + topInset + margin <= viewport.height ? Math.max(topInset, Math.round((viewport.height - stack) / 2)) : topInset;
  return Math.round(target.top - desiredTop);
}

/** Below this width the menu is a drawer, not a visible sidebar (Tailwind `lg`). */
export const TOUR_MIN_SPOTLIGHT_WIDTH = 1024;
/** Below this width the card is a panel on the edge of the screen: there is no room beside anything. */
export const TOUR_SHEET_WIDTH = 640;

/* ─── Motion ─────────────────────────────────────────────────────────────────────────────────────────────────────────── */

/**
 * A critically damped spring: it reaches its target smoothly, accelerating and slowing down without ever overshooting. Used for the lit frame
 * and the card, so that both glide from one element to the next and keep following an element that moves (a menu group unfolding, a scroll).
 * `omega` is the stiffness in rad/s: 16 settles in about a third of a second.
 */
export class Spring {
  value: number;
  velocity = 0;
  private readonly omega: number;
  constructor(value = 0, omega = 16) { this.value = value; this.omega = omega; }
  snap(value: number) { this.value = value; this.velocity = 0; }
  /** Advance by `dt` seconds towards `target`; true while it is still moving. */
  step(target: number, dt: number): boolean {
    // Exact solution of the critically damped oscillator over dt: stable whatever the frame time.
    const x = this.value - target;
    const w = this.omega;
    const e = Math.exp(-w * dt);
    const next = (x + (this.velocity + w * x) * dt) * e;
    this.velocity = (this.velocity - (this.velocity + w * x) * w * dt) * e;
    this.value = target + next;
    if (Math.abs(this.value - target) < 0.05 && Math.abs(this.velocity) < 0.5) { this.value = target; this.velocity = 0; return false; }
    return true;
  }
}
