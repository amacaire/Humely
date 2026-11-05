import { GAMIFICATION_V1 } from './config';
import type { GamificationSettings } from './types';

/**
 * Cyber League "conforme France": what the product guarantees by design (voluntary rankings, managers' visibility declared to
 * every employee, aggregates under a confidentiality threshold, no sanction), what the organisation still has to do itself
 * (inform its employees and, where it has one, consult its CSE), and ready-to-adapt information notices generated from the
 * settings actually in force — never a generic text that could contradict what the product does. Pure.
 *
 * Not legal advice: every notice says it is a template to be adapted and validated by the organisation's DPO or counsel.
 */

export interface LeagueComplianceRecord {
  /** ISO date (YYYY-MM-DD) the employees were informed, entered by the organisation. */
  employeesInformedAt?: string;
  /** ISO date (YYYY-MM-DD) the CSE was informed/consulted, entered by the organisation. */
  cseInformedAt?: string;
  /** The organisation states it has no CSE to consult (fewer than 50 employees, or none elected). */
  cseNotApplicable?: boolean;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Never trusts input: only the three known keys, dates as YYYY-MM-DD in a sane range. */
export function sanitizeComplianceRecord(raw: unknown): LeagueComplianceRecord {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: LeagueComplianceRecord = {};
  const date = (v: unknown) => (typeof v === 'string' && DATE.test(v) && !Number.isNaN(Date.parse(v)) && v >= '2000-01-01' && v <= '2100-12-31' ? v : undefined);
  const e = date(src.employeesInformedAt);
  const c = date(src.cseInformedAt);
  if (e) out.employeesInformedAt = e;
  if (c) out.cseInformedAt = c;
  if (src.cseNotApplicable === true) out.cseNotApplicable = true;
  return out;
}

export type ComplianceStatus = 'OK' | 'TODO' | 'INFO';

export interface ComplianceItem {
  key: string;
  status: ComplianceStatus;
  /** Who ensures it: the product by design, or the organisation. */
  owner: 'PRODUCT' | 'ORGANIZATION';
  label: string;
  detail: string;
  reference: string | null;
}

export interface ComplianceContext {
  orgName: string;
  /** Paramètres → Général → Contacts: fills the notices' contact lines when set. */
  dpoContact?: string | null;
  settings: GamificationSettings;
  minGroupSize: number;
  record: LeagueComplianceRecord;
}

const frDate = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

export function complianceChecklist(ctx: ComplianceContext): ComplianceItem[] {
  const s = ctx.settings;
  const rankings = s.enabled && s.leaderboard && (s.recognition || s.leaderboardIndividual);
  const r = ctx.record;
  return [
    {
      key: 'VOLUNTARY', status: 'OK', owner: 'PRODUCT', label: 'Classement sur la base du volontariat',
      detail: rankings
        ? 'Personne n’apparaît sur un podium, dans un classement ou au palmarès sans l’avoir choisi lui-même (désactivé par défaut). Chacun peut arrêter à tout moment : il disparaît alors aussi des mois passés. Le choix est daté et tracé.'
        : 'Aucun classement individuel n’est affiché dans votre organisation. Si vous en activez un, seules les personnes qui le choisissent y apparaîtront.',
      reference: 'Art. L1121-1 C. trav. (proportionnalité)',
    },
    {
      key: 'MANAGER_VISIBILITY', status: 'OK', owner: 'PRODUCT', label: 'Visibilité des managers déclarée aux salariés',
      detail: s.managerNames
        ? 'Affichage des noms aux managers ACTIVÉ : chaque collaborateur en est informé sur sa page Cyber League et dans « Mon espace », avec ce que les managers voient (classements nominatifs des participants, niveau, points et badges de chacun).'
        : 'Les managers voient le classement exactement comme les collaborateurs, sans nom supplémentaire ni chiffre individuel ; chaque collaborateur en est informé sur sa page.',
      reference: null,
    },
    {
      key: 'NO_SANCTION', status: 'INFO', owner: 'ORGANIZATION', label: 'Aucun usage disciplinaire ni d’évaluation',
      detail: 'Les points récompensent des bonnes pratiques ; ils ne sont pas un score de risque et aucun clic ni erreur n’y est affiché. Les conditions d’utilisation d’Humely interdisent de s’en servir pour sanctionner ou évaluer un salarié : à rappeler dans votre note d’information.',
      reference: null,
    },
    {
      key: 'MINIMISATION', status: 'OK', owner: 'PRODUCT', label: 'Données minimisées',
      detail: `Les résultats d’équipe, l’objectif collectif et les indicateurs de pilotage sont masqués en dessous de ${ctx.minGroupSize} personnes (seuil de confidentialité de votre organisation). La Cyber League n’affiche ni clic, ni erreur, ni score de risque.`,
      reference: 'Art. 5.1.c RGPD',
    },
    {
      key: 'EMPLOYEES_INFORMED', status: r.employeesInformedAt ? 'OK' : 'TODO', owner: 'ORGANIZATION', label: 'Information préalable des salariés',
      detail: r.employeesInformedAt
        ? `Salariés informés le ${frDate(r.employeesInformedAt)} (date déclarée par votre organisation).`
        : 'Avant de collecter ces données, chaque salarié doit en être informé. Utilisez la note d’information ci-dessous, puis indiquez la date de diffusion.',
      reference: 'Art. L1222-4 C. trav. ; art. 13 RGPD',
    },
    {
      key: 'CSE_INFORMED', status: r.cseInformedAt ? 'OK' : r.cseNotApplicable ? 'INFO' : 'TODO', owner: 'ORGANIZATION', label: 'Information-consultation du CSE',
      detail: r.cseInformedAt
        ? `CSE informé et consulté le ${frDate(r.cseInformedAt)} (date déclarée par votre organisation).`
        : r.cseNotApplicable
          ? 'Votre organisation a indiqué ne pas avoir de CSE à consulter (moins de 50 salariés ou pas de CSE élu).'
          : 'Dans les entreprises d’au moins 50 salariés, le CSE est informé et consulté avant la mise en œuvre d’un dispositif permettant un contrôle de l’activité des salariés. Utilisez la note destinée au CSE ci-dessous.',
      reference: 'Art. L2312-38 C. trav.',
    },
    {
      key: 'RIGHTS', status: 'OK', owner: 'PRODUCT', label: 'Droits des personnes',
      detail: 'Chaque collaborateur consulte ses propres points et badges, peut quitter les classements seul, et peut se désabonner des récapitulatifs mensuels. Le droit à l’effacement supprime ses points, badges et historique.',
      reference: 'Art. 15 à 21 RGPD',
    },
  ];
}

export interface NoticeSection {
  heading: string;
  paragraphs: string[];
}

export interface Notice {
  title: string;
  intro: string;
  sections: NoticeSection[];
  disclaimer: string;
}

const PLACEHOLDER = (what: string) => `[${what}]`;
const DISCLAIMER = 'Modèle fourni par Humely à titre indicatif, généré à partir des réglages actuels de votre Cyber League. Il doit être adapté à votre organisation et validé par votre DPO ou votre conseil avant diffusion ; il ne constitue pas un avis juridique. Les passages entre crochets sont à compléter.';

function whatIsShown(s: GamificationSettings, minGroupSize: number): string[] {
  const out: string[] = [];
  if (s.recognition) out.push('un podium mensuel et le titre « Employé Cyber du Mois », limités aux personnes qui ont choisi de participer');
  if (s.leaderboardIndividual) out.push('un classement mensuel des participants');
  if (s.leaderboardTeams) out.push(`un classement des équipes, sous forme de pourcentages, pour les équipes d’au moins ${minGroupSize} personnes`);
  if (s.badges) out.push('des badges');
  if (s.challenges) out.push('des défis');
  return out;
}

function displayModeText(s: GamificationSettings): string {
  if (s.displayMode === 'NAMES') return 'sous leur prénom et l’initiale de leur nom';
  if (s.displayMode === 'INITIALS') return 'sous leurs initiales';
  return 'sous un pseudonyme (par exemple « Vigilant #2 »), sans nom ni initiales';
}

/**
 * The information notice for employees (art. L1222-4 C. trav., art. 13 RGPD), filled from the settings in force. `forEmployees`:
 * the version an employee reads on their own League page — no "[à compléter]" placeholder and no template disclaimer: what the
 * organisation alone can say (retention, contact) points to its usual contact instead.
 */
export function employeeNotice(ctx: ComplianceContext, opts: { forEmployees?: boolean } = {}): Notice {
  const live = opts.forEmployees === true;
  const s = ctx.settings;
  const org = ctx.orgName.trim() || PLACEHOLDER('nom de l’organisation');
  const shown = whatIsShown(s, ctx.minGroupSize);
  const rankings = s.leaderboard && (s.recognition || s.leaderboardIndividual);
  return {
    title: `Note d’information — la Cyber League de ${org}`,
    intro: `${org} met en place la Cyber League, un programme de sensibilisation à la cybersécurité qui valorise les bons réflexes face aux e-mails frauduleux (hameçonnage). Cette note vous explique ce qui est collecté, qui le voit, ce que vous pouvez choisir et quels sont vos droits.`,
    sections: [
      {
        heading: 'Pourquoi',
        paragraphs: [
          'Le but est d’encourager et de reconnaître les bons réflexes : signaler un message suspect, suivre une formation, ne pas cliquer sur un lien piégé. Il ne s’agit ni d’évaluer, ni de surveiller, ni de sanctionner.',
          `Base légale : l’intérêt légitime de ${org} à sensibiliser ses équipes aux risques de cybersécurité (art. 6.1.f RGPD).`,
        ],
      },
      {
        heading: 'Ce qui est utilisé',
        paragraphs: [
          'Vos points sont calculés à partir d’actions déjà enregistrées par la plateforme de sensibilisation : signalement d’un e-mail de simulation, formation terminée, quiz réussi, simulation sans clic, et e-mail réellement malveillant que vous avez signalé et que l’équipe sécurité a confirmé.',
          'La Cyber League n’affiche jamais de clic, d’erreur ni de score de risque, et n’est pas utilisée pour en calculer un.',
        ],
      },
      {
        heading: 'Ce qui est affiché, et à qui',
        paragraphs: [
          'Vous seul voyez vos points, votre niveau, vos badges et votre progression, avec le lien personnel reçu par e-mail.',
          shown.length > 0 ? `La Cyber League de ${org} comporte : ${shown.join(' ; ')}.` : 'Aucun classement n’est affiché.',
          rankings ? `Participer aux classements est un choix personnel, désactivé par défaut. Les participants apparaissent ${displayModeText(s)}. Vous pouvez arrêter à tout moment : vous disparaissez alors aussi des mois passés, et vos points restent visibles par vous seul.` : 'Aucun classement individuel n’est affiché : personne n’est comparé nominativement.',
          s.managerNames
            ? 'Les personnes qui pilotent la sensibilisation voient le classement avec le nom des participants, ainsi que le niveau, les points et les badges de chaque collaborateur.'
            : 'Les responsables voient le classement exactement comme vous, sans nom supplémentaire, et ne voient ni vos points ni vos badges.',
          `Les résultats d’équipe ne sont affichés que pour les équipes d’au moins ${ctx.minGroupSize} personnes.`,
        ],
      },
      {
        heading: 'Ce qui n’est jamais fait',
        paragraphs: [
          'Vos points et votre participation ne sont utilisés ni pour une évaluation professionnelle, ni pour une décision disciplinaire, ni pour une rémunération. Ne pas participer n’a aucune conséquence.',
        ],
      },
      {
        heading: 'E-mails récapitulatifs',
        paragraphs: [
          'Vous pouvez recevoir en fin de mois un récapitulatif personnel (vos points, ce qui a compté, l’objectif collectif). Chaque récapitulatif contient un lien pour ne plus en recevoir.',
        ],
      },
      {
        heading: 'Conservation et destinataires',
        paragraphs: [
          live
            ? `Les données sont hébergées par Humely, sous-traitant de ${org}, et ne sont transmises à aucun autre tiers. Pour leur durée de conservation, adressez-vous à votre service RH ou à votre référent RGPD.`
            : `Les données sont conservées ${PLACEHOLDER('durée de conservation retenue par votre organisation')}. Elles sont hébergées par Humely, sous-traitant de ${org}, et ne sont transmises à aucun autre tiers.`,
        ],
      },
      {
        heading: 'Vos droits',
        paragraphs: [
          `Vous disposez d’un droit d’accès, de rectification, d’effacement, de limitation et d’opposition. Pour les exercer : ${ctx.dpoContact ? ctx.dpoContact : live ? 'votre service RH ou votre référent RGPD' : PLACEHOLDER('contact du DPO ou du référent RGPD')}. Vous pouvez aussi saisir la CNIL (www.cnil.fr).`,
        ],
      },
    ],
    disclaimer: live ? `Ce résumé est généré à partir des réglages actuels de la Cyber League de ${org}.` : DISCLAIMER,
  };
}

/** The note for the CSE (art. L2312-38 C. trav.), filled from the settings in force. */
export function cseNotice(ctx: ComplianceContext): Notice {
  const s = ctx.settings;
  const org = ctx.orgName.trim() || PLACEHOLDER('nom de l’organisation');
  const shown = whatIsShown(s, ctx.minGroupSize);
  return {
    title: `Note au CSE — mise en place de la Cyber League (${org})`,
    intro: `La direction de ${org} informe et consulte le comité social et économique sur la mise en place de la Cyber League, volet de valorisation du programme de sensibilisation à la cybersécurité, préalablement à sa mise en œuvre (art. L2312-38 du Code du travail).`,
    sections: [
      {
        heading: 'Objectif',
        paragraphs: [
          'Renforcer la sensibilisation au hameçonnage en reconnaissant les bons réflexes (signalements, formations), sans finalité d’évaluation ni de contrôle disciplinaire.',
        ],
      },
      {
        heading: 'Fonctionnement',
        paragraphs: [
          'Des points sont attribués à partir d’actions déjà enregistrées par la plateforme de sensibilisation (signalements de simulations, formations, quiz, absence de clic sur une simulation, e-mails réellement malveillants signalés et confirmés par l’équipe sécurité). Chaque type d’action est plafonné chaque semaine : le volume ne permet pas d’acheter une place.',
          shown.length > 0 ? `Éléments affichés : ${shown.join(' ; ')}.` : 'Aucun classement n’est affiché.',
        ],
      },
      {
        heading: 'Garanties pour les salariés',
        paragraphs: [
          'Volontariat : aucun salarié n’apparaît dans un classement sans l’avoir choisi ; il peut s’en retirer à tout moment, y compris pour les mois passés. Le choix est daté et tracé.',
          s.managerNames
            ? 'Visibilité des managers : l’affichage des noms aux responsables est activé ; chaque salarié en est informé sur sa page, avec le détail de ce qui est visible.'
            : 'Visibilité des managers : les responsables voient les classements comme les salariés, sans nom supplémentaire ni chiffre individuel ; chaque salarié en est informé.',
          `Minimisation : aucun clic, erreur ni score de risque n’est affiché dans la Cyber League ; les résultats d’équipe sont masqués en dessous de ${ctx.minGroupSize} personnes.`,
          'Absence de sanction : la direction s’engage à n’utiliser ni les points ni la participation pour une évaluation, une décision disciplinaire ou une rémunération.',
        ],
      },
      {
        heading: 'Information des salariés',
        paragraphs: [
          `Chaque salarié reçoit une note d’information individuelle avant la mise en œuvre (art. L1222-4 du Code du travail). Date de diffusion prévue : ${PLACEHOLDER('date')}.`,
        ],
      },
      {
        heading: 'Données et sécurité',
        paragraphs: [
          `Responsable de traitement : ${org}. Sous-traitant : Humely. Durée de conservation : ${PLACEHOLDER('durée retenue')}. Contact : ${ctx.dpoContact || PLACEHOLDER('DPO ou référent RGPD')}.`,
        ],
      },
    ],
    disclaimer: DISCLAIMER,
  };
}

/** Plain-text rendering (copy, .txt download, e-mail). */
export function noticeToText(n: Notice): string {
  return [n.title, '', n.intro, '', ...n.sections.flatMap((s) => [s.heading.toUpperCase(), ...s.paragraphs, '']), `— ${n.disclaimer}`].join('\n');
}

/** The threshold used when the organisation has not set one (privacy-settings.ts) — for callers that need a default. */
export const DEFAULT_COMPLIANCE_MIN_GROUP = GAMIFICATION_V1.minTeamSize;
