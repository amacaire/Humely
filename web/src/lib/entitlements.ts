'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from './api';
import { FEATURES, MODULE_LABELS, PLAN_MARKETING, cheapestPlanWith, type Feature, type PlanId, type ProductModule } from './commercial/catalog';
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
    title: 'Humely Risques Humains',
    benefit: 'Voyez où est le risque, pourquoi, et quoi faire en premier : un score avec son niveau de confiance, des actions classées par priorité, et la preuve que vos formations changent quelque chose.',
    points: ['Score de risque humain assorti de sa fiabilité', 'Actions prioritaires, chacune avec sa raison chiffrée', 'Comparaison avant et après une formation, quand les données suffisent', 'Vue par groupe et par équipe'],
  },
  'feature:risk.detail': {
    title: 'Risque humain détaillé',
    benefit: 'Passez du score à l’action : voyez qui suivre, quels groupes sont exposés, ce qui pèse sur le risque et quoi faire en premier, avec la preuve que vos formations changent quelque chose.',
    points: ['Les quatre comportements et leur évolution', 'Actions prioritaires, chacune avec sa raison chiffrée', 'Accompagnement individuel et vue par groupe', 'Rapport direction (PDF et CSV) et suivi des interventions'],
  },
  'feature:password.health': { title: 'Password Health', benefit: 'Voyez si vos équipes saisissent des mots de passe solides sur les pages de simulation, sans jamais connaître le mot de passe lui-même.', points: ['Mesure dans le navigateur, jamais la valeur', 'Un niveau parmi cinq, anonyme par défaut', 'Distribution par campagne'] },
  'feature:programs.automation': {
    title: 'Programmes automatiques',
    benefit: 'Que la sensibilisation tourne sans vous : une formation est assignée après chaque clic, les retardataires sont relancés, et la simulation suivante vérifie ce qui a été appris.',
    points: ['Formation assignée automatiquement après une simulation', 'Relances et échéances sans y penser', 'Nouvel essai programmé', 'Approbation avant envoi, si vous le souhaitez'],
  },
  'feature:league': {
    title: 'Cyber League',
    benefit: 'Donnez envie de progresser : podium, classement mensuel et « Employé Cyber du Mois », uniquement pour les collaborateurs qui choisissent d’y participer.',
    points: ['Classement mensuel sur adhésion volontaire', 'Podium et palmarès', 'Classement par équipe'],
  },
  'feature:course.studio': { title: 'Course Studio', benefit: 'Créez vos propres cours, y compris à partir de votre politique de sécurité.', points: ['Étapes interactives', 'Versions brouillon et publiée', 'Note de réussite réglable'] },
  'feature:ai.assistant': { title: 'Assistant IA', benefit: 'Gagnez du temps sur les brouillons de cours et de modèles, et sur la lecture de vos résultats.', points: ['Brouillons de cours et de modèles', 'Résumé du risque', 'Aide à l’analyse'] },
  'feature:reports.archive': { title: 'Archives de rapports', benefit: 'Gardez une lecture figée de chaque mois ou trimestre, à joindre à un compte rendu.', points: ['Instantanés mensuels et trimestriels', 'Envoi par e-mail', 'PDF'] },
  'feature:directory.sync': { title: 'Synchronisation d’annuaire', benefit: 'Gardez vos collaborateurs à jour depuis Microsoft Entra ID, sans ressaisie.', points: ['Import depuis Entra ID', 'Mise à jour automatique'] },
  'feature:roles.custom': { title: 'Rôles personnalisés', benefit: 'Donnez à chaque membre de votre équipe exactement les droits dont il a besoin.', points: ['Rôles sur mesure', 'Permissions fines'] },
};

export type LockInfo = { title: string; benefit: string; points: string[]; requiredPlan: PlanId | null; requiredPlanName: string | null; currentPlanName: string | null };

export function lockInfo(kind: 'module' | 'feature', key: string, currentPlan: PlanId | null): LockInfo {
  const pitch = PITCH[`${kind}:${key}`] ?? { title: kind === 'module' ? MODULE_LABELS[key as ProductModule] ?? key : FEATURES[key as Feature]?.label ?? key, benefit: '', points: [] };
  const required = cheapestPlanWith(kind, key);
  return { ...pitch, requiredPlan: required, requiredPlanName: required ? PLAN_MARKETING[required].name : null, currentPlanName: currentPlan ? PLAN_MARKETING[currentPlan].name : null };
}
