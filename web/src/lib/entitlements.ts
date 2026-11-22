'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from './api';
import { FEATURES, MODULE_LABELS, PLAN_MARKETING, cheapestPlanWith, type Feature, type PlanId, type ProductModule } from './commercial/catalog';
import { catalogText } from './commercial/catalog-texts';
import { tr, tx } from './i18n';
import type { SeatStatus } from './commercial/seats';

/** What GET /billing/entitlements returns: the server's own resolution of what this organisation may use, and why. The interface reflects it; the server enforces it. */
export type EntitlementsView = {
  phase: 'LEGACY' | 'TRIAL' | 'SUBSCRIBED' | 'GRACE' | 'PARTNER_MANAGED' | 'CONTRACT' | 'READ_ONLY' | 'EXPIRED';
  hasAccess: boolean;
  effectivePlan: PlanId | null;
  modules: ProductModule[];
  features: Feature[];
  betaModules: ProductModule[];
  sources: Record<string, 'plan' | 'trial' | 'grant'>;
  trialEndsAt: string | null;
  trialDaysLeft: number | null;
  graceEndsAt: string | null;
  /** READ_ONLY phase: until when the data stays consultable. */
  readOnlyEndsAt: string | null;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
  seats: SeatStatus;
  quotas: Record<string, { quota: string; label: string; unit: string; windows: Array<{ period: 'DAY' | 'MONTH'; limit: number | null; used: number; resetsAt: string }>; byFeature: Record<string, number> }>;
  catalogVersion: string;
};

export const ENTITLEMENTS_KEY = ['entitlements'] as const;

/** One read per page load, shared by the menu, the pages and the banners; cheap (three small queries) and invalidated after any billing change. */
export function useEntitlements() {
  const query = useQuery<EntitlementsView>({ queryKey: ENTITLEMENTS_KEY, queryFn: () => apiFetch('/billing/entitlements'), staleTime: 30_000 });
  const data = query.data;
  return {
    ...query,
    /** Unknown (still loading) counts as included: a screen never flashes a lock while the answer is on its way. The server refuses anyway. */
    hasModule: (module: ProductModule) => (data ? data.modules.includes(module) : true),
    hasFeature: (feature: Feature) => (data ? data.features.includes(feature) : true),
  };
}

/** What the upgrade explanation says for each thing a plan can include: a benefit, never a feature list. */
const PITCH: Record<string, { title: string; benefit: string; points: string[] }> = {
  'module:RISK': {
    title: tx('Humely Risques Humains'),
    benefit: tx('Voyez où est le risque, pourquoi, et quoi faire en premier : un score avec son niveau de confiance, des actions classées par priorité, et la preuve que vos formations changent quelque chose.'),
    points: [tx('Score de risque humain assorti de sa fiabilité'), tx('Actions prioritaires, chacune avec sa raison chiffrée'), tx('Comparaison avant et après une formation, quand les données suffisent'), tx('Vue par groupe et par équipe')],
  },
  'feature:risk.detail': {
    title: tx('Risque humain détaillé'),
    benefit: tx('Passez du score à l’action : voyez qui suivre, quels groupes sont exposés, ce qui pèse sur le risque et quoi faire en premier, avec la preuve que vos formations changent quelque chose.'),
    points: [tx('Les quatre comportements et leur évolution'), tx('Actions prioritaires, chacune avec sa raison chiffrée'), tx('Accompagnement individuel et vue par groupe'), tx('Rapport direction (PDF et CSV) et suivi des interventions')],
  },
  'feature:password.health': { title: tx('Password Health'), benefit: tx('Voyez si vos équipes saisissent des mots de passe solides sur les pages de simulation, sans jamais connaître le mot de passe lui-même.'), points: [tx('Mesure dans le navigateur, jamais la valeur'), tx('Un niveau parmi cinq, anonyme par défaut'), tx('Distribution par campagne')] },
  'feature:programs.automation': {
    title: tx('Programmes automatiques'),
    benefit: tx('Que la sensibilisation tourne sans vous : une formation est assignée après chaque clic, les retardataires sont relancés, et la simulation suivante vérifie ce qui a été appris.'),
    points: [tx('Formation assignée automatiquement après une simulation'), tx('Relances et échéances sans y penser'), tx('Nouvel essai programmé'), tx('Approbation avant envoi, si vous le souhaitez')],
  },
  'feature:league': {
    title: tx('Cyber League'),
    benefit: tx('Donnez envie de progresser : podium, classement mensuel et « Employé Cyber du Mois », uniquement pour les collaborateurs qui choisissent d’y participer.'),
    points: [tx('Classement mensuel sur adhésion volontaire'), tx('Podium et palmarès'), tx('Classement par équipe')],
  },
  'feature:course.studio': { title: tx('Course Studio'), benefit: tx('Créez vos propres cours, y compris à partir de votre politique de sécurité.'), points: [tx('Étapes interactives'), tx('Versions brouillon et publiée'), tx('Note de réussite réglable')] },
  'feature:ai.assistant': { title: tx('Assistant IA'), benefit: tx('Gagnez du temps sur les brouillons de cours et de modèles, et sur la lecture de vos résultats.'), points: [tx('Brouillons de cours et de modèles'), tx('Résumé du risque'), tx('Aide à l’analyse')] },
  'feature:reports.archive': { title: tx('Archives de rapports'), benefit: tx('Gardez une lecture figée de chaque mois ou trimestre, à joindre à un compte rendu.'), points: [tx('Instantanés mensuels et trimestriels'), tx('Envoi par e-mail'), tx('PDF')] },
  'feature:directory.sync': { title: tx('Synchronisation d’annuaire'), benefit: tx('Gardez vos collaborateurs à jour depuis Microsoft Entra ID, sans ressaisie.'), points: [tx('Import depuis Entra ID'), tx('Mise à jour automatique')] },
  'feature:roles.custom': { title: tx('Rôles personnalisés'), benefit: tx('Donnez à chaque membre de votre équipe exactement les droits dont il a besoin.'), points: [tx('Rôles sur mesure'), tx('Permissions fines')] },
  'feature:audit.export': { title: tx('Export du journal d’audit'), benefit: tx('Remettez à un auditeur ou à votre DPO la liste de qui a fait quoi et quand, sans recopier un écran.'), points: [tx('Toutes les actions d’administration de l’organisation'), tx('Fichier CSV, ouvert directement dans un tableur'), tx('Chaque export est lui-même inscrit au journal')] },
};

export type LockInfo = { title: string; benefit: string; points: string[]; requiredPlan: PlanId | null; requiredPlanName: string | null; currentPlanName: string | null };

export function lockInfo(kind: 'module' | 'feature', key: string, currentPlan: PlanId | null): LockInfo {
  const pitch = PITCH[`${kind}:${key}`] ?? { title: catalogText(kind === 'module' ? MODULE_LABELS[key as ProductModule] ?? key : FEATURES[key as Feature]?.label ?? key, tr), benefit: '', points: [] };
  const required = cheapestPlanWith(kind, key);
  const planName = (plan: PlanId) => catalogText(PLAN_MARKETING[plan].name, tr);
  return {
    title: PITCH[`${kind}:${key}`] ? tr(pitch.title) : pitch.title,
    benefit: pitch.benefit ? tr(pitch.benefit) : '',
    points: pitch.points.map((point) => tr(point)),
    requiredPlan: required,
    requiredPlanName: required ? planName(required) : null,
    currentPlanName: currentPlan ? planName(currentPlan) : null,
  };
}
