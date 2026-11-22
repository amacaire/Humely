import { currentLocale, tx, type Vars } from '../i18n';

type Translate = (key: string, vars?: Vars) => string;

/**
 * The French texts of the commercial catalogue (catalog.ts is a verbatim copy of the API's file, never edited here) that the application shows to its users:
 * listed with `tx` so that each one has an English text, found by the coverage test. catalog-texts.test.ts fails when a text of the catalogue is not listed.
 */
const CATALOG_TEXTS: ReadonlySet<string> = new Set([
  // Offers
  tx('Essentiel'), tx('Pro'), tx('Entreprise'),
  tx('Pour lancer une sensibilisation sérieuse sans y consacrer de temps.'),
  tx('Pour automatiser la formation et piloter le risque humain dans la durée.'),
  tx('Pour les organisations qui doivent encadrer les accès, rendre des comptes et former à grande échelle.'),
  // What each offer includes
  tx('Campagnes de phishing et scénarios prêts à l’emploi'),
  tx('Modèles d’e-mails et pages de destination'),
  tx('Bibliothèque de formations et quiz'),
  tx('Assignation manuelle des formations'),
  tx('Espace personnel pour chaque collaborateur, sans compte à créer'),
  tx('Gamification : XP, badges et défis'),
  tx('Rapports de campagne et de formation'),
  tx('Score de risque humain global et sa tendance'),
  tx('Tout ce qui est inclus dans Essentiel'),
  tx('Programmes automatiques : formation assignée après chaque clic'),
  tx('Relances, échéances et nouvel essai automatiques'),
  tx('Humely Risques Humains détaillé : quatre comportements, actions prioritaires, accompagnement individuel, rapport direction'),
  tx('Cyber League : podium, classement et « Employé Cyber du Mois », sur adhésion volontaire'),
  tx('Vue par groupe et par équipe'),
  tx('Course Studio : créez vos propres cours'),
  tx('Synchronisation d’annuaire Microsoft Entra ID'),
  tx('Archives de rapports mensuels et trimestriels'),
  tx('Password Health : solidité des mots de passe saisis en simulation'),
  tx('Rapports de progression sur la durée'),
  tx('Tout ce qui est inclus dans Pro'),
  tx('Rôles personnalisés et permissions fines'),
  tx('Export du journal d’audit en CSV'),
  tx('Humely Sentinel, sécurité des comptes Microsoft 365'),
  tx('Humely Vault, gestionnaire de mots de passe'),
  tx('Authentification unique (SSO)'),
  tx('disponible à la commercialisation'),
  tx('bientôt'),
  // Features and modules
  tx('Programmes automatiques'), tx('Une formation assignée après chaque clic, relances, échéances et nouvel essai automatiques.'),
  tx('Risque humain détaillé'), tx('Les quatre comportements, les actions prioritaires, l’accompagnement individuel, les groupes, le suivi des interventions et le rapport direction. Essentiel garde la maturité globale et sa tendance.'),
  tx('Password Health'), tx('Mesure, dans le navigateur, la solidité des mots de passe saisis sur les pages de simulation : jamais la valeur, seulement un niveau.'),
  tx('Cyber League'), tx('Podium, classement mensuel et « Employé Cyber du Mois », sur adhésion volontaire.'),
  tx('Course Studio'), tx('Créer vos propres cours, y compris à partir de votre politique de sécurité.'),
  tx('Assistant IA'), tx('Brouillons de cours et de modèles, résumé du risque, aide à l’analyse.'),
  tx('Archives de rapports'), tx('Instantanés mensuels et trimestriels figés, envoyés par e-mail.'),
  tx('Synchronisation d’annuaire'), tx('Import et mise à jour des collaborateurs depuis Microsoft Entra ID.'),
  tx('Rôles personnalisés'), tx('Rôles et permissions fines pour votre équipe d’administration.'),
  tx('Export du journal d’audit'), tx('Le journal des actions d’administration (qui a fait quoi, quand) téléchargeable en CSV, pour un auditeur ou un dossier de conformité.'),
  tx('Simulation'), tx('Sensibilisation'), tx('Risque humain'), tx('Sentinel'),
]);

/** A text of the catalogue in the interface language. Texts built from a number or an availability word ("Assistant IA : 300 requêtes par mois", "… : bientôt") are recomposed. */
export function catalogText(text: string, t: Translate): string {
  const quota = /^Assistant IA : (.+) requêtes par mois$/.exec(text);
  if (quota) return t('Assistant IA : {count} requêtes par mois', { count: Number(quota[1].replace(/\D/g, '')).toLocaleString(currentLocale()) });
  const planned = /^(.+) : (disponible à la commercialisation|bientôt)$/.exec(text);
  if (planned && CATALOG_TEXTS.has(planned[1])) return t('{what} : {availability}', { what: t(planned[1]), availability: t(planned[2]) });
  return CATALOG_TEXTS.has(text) ? t(text) : text;
}

export const isCatalogText = (text: string): boolean => CATALOG_TEXTS.has(text);
