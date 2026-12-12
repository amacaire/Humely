# Audit de la Cyber League (gamification) — scoring, sécurité, isolation, expérience

**Date :** 2026-12-11
**Périmètre :**
- 9 pages ou vues ;
- 37 routes API : `gamification-admin.controller.ts` 14, `league-tools.controller.ts` 13, `public-league.controller.ts` 5, `public-league-recap.controller.ts` 5 ;
- le moteur `api/src/gamification/engine/*` : XP, badges, défis, saisons, conformité, impact ;
- la file de reconstruction et le récapitulatif mensuel par e-mail ;
- les points de contact avec les autres modules.

**Méthode :** chaque défaut a d'abord été reproduit, puis corrigé et vérifié par le même test. Base de dev uniquement, organisations jetables (`@example.com`), SMTP factice. Aucun score réel n'a été touché.
**Audit précédent :** la refonte du 2026-11-28 (`project-humely-cyber-league`), dont les règles métier n'ont pas changé.

---

## A. Synthèse

**État initial.** Le cœur du système de points est d'un bon niveau :
- l'XP n'est **jamais** fournie par le client ;
- le serveur la recalcule à partir des faits enregistrés (simulations, formations, vrais signalements confirmés) ;
- chaque récompense est idempotente (index unique sur organisation, personne, type, source et identifiant de source) ;
- le profil est un cache reconstruit depuis le journal ;
- le périmètre de groupe et l'affichage nominatif réservé aux responsables sont appliqués partout ;
- les jetons publics sont hachés, expirent et sont refusés pour une personne inactive.

**Défauts trouvés et corrigés :**

| ID | Criticité | Défaut |
|---|---|---|
| L1 | Moyen | Une mise à jour partielle des réglages réactivait une Ligue désactivée. |
| L3 | Moyen | Un responsable limité à certains groupes pouvait envoyer le récapitulatif à toute l'organisation. |
| L4 | Faible | L'aperçu de ce récapitulatif affichait un logo cassé. |

Un quatrième défaut supposé (L2, dépassement du plafond hebdomadaire sous concurrence) **n'a pas pu être reproduit** et n'a pas été modifié.

**Verdict : ACCEPTABLE SOUS RÉSERVE** (§J).

## B. Cartographie — 9 pages ou vues

| # | Page | Route | Fichier | Accès | Audit | Navigateur |
|---|---|---|---|---|---|---|
| 1 | Saison : podium, classement, palmarès, ma position, objectif collectif | `/gamification` | `app/(app)/gamification/page.tsx` → `components/league/*` | `gamification.view` | Complet | 1366 + 390 |
| 2 | Badges (catalogue) | `/gamification?vue=badges` | même page, `BadgeCatalogue` | `gamification.view` | Complet | 1366 + 390 |
| 3 | Pilotage de l'engagement : impact, niveaux, équipes, défis d'équipe | `/gamification?vue=pilotage` | même page, `components/gamification/pilotage/*` | `gamification.view` (création et suppression de défi : `gamification.manage`) | Complet | 1366 + 390 |
| 4 | Conformité France | `/gamification/conformite` | `app/(app)/gamification/conformite/page.tsx` | lecture `gamification.view`, déclaration `organization.settings.manage` | Complet | 1366 + 390 |
| 5 | Récap mensuel | `/gamification/recap` | `app/(app)/gamification/recap/page.tsx` | `gamification.manage` | Complet (L3, L4) | 1366 + 390 |
| 6 | Ancienne adresse des badges | `/achievements` | `app/(app)/achievements/page.tsx` (redirection) | — | Complet | redirection vérifiée |
| 7 | Réglages Cyber League | `/settings/gamification` | `app/(app)/settings/gamification/page.tsx` | `organization.settings.manage` | Complet (L1) | 1366 + 390 |
| 8 | Page publique de la Ligue | `/league/[token]` | `app/league/[token]/page.tsx` | jeton de simulation | Complet | 1366 + 390, jeton réel |
| 9 | Récapitulatif public | `/recap/[token]` | `app/recap/[token]/page.tsx` | jeton du récapitulatif | Complet | 1366 + 390, jeton valide et jeton inconnu |

**Points de contact hors du module** (lus, non modifiés) :
- bloc Ligue de « Mon espace » ;
- `EmployeeProgressBlock` de la fiche employé et colonne Badges de la liste (`/gamification/employees/*`, réservés à l'affichage nominatif) ;
- récompense affichée après un signalement (`/s/[token]`) ;
- vrais signalements confirmés (`report-button`, `awardXP` / `withdrawRealReport`) ;
- effacement RGPD (le journal, le profil, les badges et les résultats de saison de la personne sont supprimés).

**Recherche croisée** (routes des 4 contrôleurs, `page.tsx` qui citent league, gamification, badge ou challenge, redirections) : aucune page supplémentaire. Les autres `page.tsx` trouvés par mot-clé sont des pages marketing, d'administration ou d'autres modules qui ne font que citer la Ligue.

## C. Résultats par page

- **1 à 3. Saison, Badges, Pilotage.** Aucun défaut trouvé.
  - Les chiffres se recoupent : objectif collectif 4 sur 7 = 57 % pour 50 % visés ; le total du profil est égal à la somme du journal.
  - Les règles sont expliquées sur la page (« Comment sont calculés les points ? », barème, départage, conditions du titre).
  - Les classements excluent les personnes supprimées, en pause ou non volontaires.
- **4. Conformité.** Aucun défaut ; la déclaration est validée par son DTO (dates au format).
- **5. Récap mensuel.** L3 et L4 corrigés.
- **7. Réglages.** L1 corrigé. L'écran envoyait déjà le formulaire complet, mais l'API le permettait.
- **8 et 9. Pages publiques.**
  - Jeton haché, expiration, même réponse 410 pour un lien inconnu ou expiré.
  - Pas de redirection ouverte (`go` mène toujours à l'application).
  - L'e-mail échappe tous les contenus variables.

## D. Rapport de cybersécurité

| ID | Référence | Criticité | Description | Cause racine | Correction | Vérification | État |
|---|---|---|---|---|---|---|---|
| L3 | CWE-285 / API5 | Moyen | Un ADMIN limité à des groupes (qui a `gamification.manage` par défaut) envoyait le récapitulatif mensuel à **toute** l'organisation : test d'origine 202, e-mails mis en file. | Route sans notion de périmètre ; un envoi à tous est une action sur toute l'organisation. | `WholeOrganizationGuard`, généralisée et déplacée dans `api/src/auth/` (elle protège aussi les annuaires depuis l'audit Employés). L'aperçu et l'envoi de test à soi-même restent permis. | `league-audit-smoke` L3 (403 et rien en file) ; le propriétaire n'est pas refusé. | Corrigé |
| L1 | CWE-15 / CWE-840 | Moyen | `PUT /settings/gamification` repartait des réglages **par défaut**. Une requête qui ne nommait que `displayMode` réactivait une Ligue désactivée (`enabled` vaut vrai par défaut), relançait l'attribution de points et l'affichage. C'est un sujet sensible, la Ligue étant soumise à l'information des salariés et du CSE. | `sanitizeGamificationSettings` appliqué à la requête seule. | `mergeGamificationSettings` (pur, testé) : ce que la requête nomme avec le bon type change, le reste garde la valeur enregistrée ; `enabledAt` n'est jamais lu de la requête. | `settings.spec.ts` (5) ; smoke L1 (2 contrôles, dont valeurs de mauvais type et clés inconnues). | Corrigé |
| L4 | — (fiabilité de l'interface) | Faible | L'aperçu du récapitulatif affichait un logo cassé (`ERR_UNKNOWN_URL_SCHEME`) : le logo d'un e-mail est une pièce jointe `cid:`, qu'un navigateur ne charge pas. | La réponse d'aperçu renvoyait le HTML de l'e-mail tel quel. | `withInlineLogoForPreview` (déjà utilisé par l'aperçu des invitations), dans la route d'aperçu seulement : l'e-mail envoyé garde sa pièce jointe. | Smoke (plus de `cid:`, image intégrée) ; navigateur sans erreur de console. | Corrigé |

**Contrôles sans défaut** (smoke, organisations A et B) :
- une activité client de type `XP_EARNED`, ou qui porte `xp` ou un `employeeId`, est refusée (400) ;
- un événement d'usage autorisé n'accorde rien ;
- 4 signalements simultanés de la même simulation donnent une seule récompense ;
- 5 ouvertures simultanées de la page personnelle, qui recalcule les droits à chaque fois, n'ajoutent rien en double ;
- un défi hebdomadaire ne peut pas être « démarré » à la main ; un défi démarré deux fois en même temps ne l'est qu'une fois ;
- une récompense de défi n'existe que pour un défi réellement terminé ;
- l'isolation tient : progression d'une personne de B, défi d'équipe sur un groupe de B (404), suppression d'un défi de A par B (404), 7 lectures de B sans rien de A ;
- les paramètres mal formés (`season`, `period`, `limit`, `launch`) retombent sur une valeur par défaut, sans erreur 500 ;
- objectif d'équipe sous 10 % et mois inexistant : 400.

Aucun secret n'a été lu ni affiché.

## E. Système de points et de jeu

- **Points.** L'XP est entièrement dérivée côté serveur (`deriveAwards`, `dedupeAwards`) des faits enregistrés. `awardXP` ne reçoit qu'un type d'événement et un identifiant de source, jamais un montant ; une source usurpée, d'une autre organisation ou d'un comportement qui n'a pas eu lieu ne donne rien.
- **Historique.** Le journal `gamification_xp_events`, en ajout seul, fait foi. Le profil n'est que sa somme (vérifié : total = somme). Un seul retrait est prévu : celui d'un vrai signalement dont le verdict de confirmation est retiré.
- **Plafonds hebdomadaires** (simulation sans clic : 3 ; vrai phishing confirmé : 2). Ils ont tenu sous 3 puis 2 × 10 confirmations simultanées. En théorie, deux calculs concurrents qui ne visent pas les mêmes sources pourraient lire le journal avant que l'autre n'écrive. Ce cas n'a pas été reproduit, donc aucun verrou n'a été ajouté sans preuve (§I).
- **Badges et défis.** Les conditions sont évaluées côté serveur sur les faits. Les insertions sont idempotentes (index uniques), et les points de badge sont plafonnés en nombre de tours.
- **Classements.** La saison, le podium, le titre et les équipes ne comptent que les personnes actives et volontaires. Les équipes respectent le seuil de confidentialité de l'organisation. Le périmètre de groupe s'applique aux vues des responsables.
- **Employés en pause.** Une personne inactive mais non supprimée peut encore recevoir des points pour un vrai signalement confirmé (bouton de signalement). J'ai jugé que c'était correct : c'est un vrai bon réflexe, et elle n'apparaît dans aucun classement. Aucun changement, mais c'est noté ici.

## F. Performance

Aucune lenteur constatée pendant les essais (petites organisations). Aucune optimisation n'a été faite sans mesure.

**Limite connue :**
- la page publique recalcule les droits de la personne à chaque ouverture (limitée à 30 par minute) ;
- la reconstruction d'une organisation parcourt toutes les personnes une par une.

Ni l'un ni l'autre n'a été mesuré à grande échelle : à mesurer avant d'ouvrir la Ligue à une organisation de plusieurs milliers de personnes.

## G. Tests

| Suite | Avant | Après |
|---|---|---|
| `api/test/league-audit-smoke.mjs` (nouveau, 46 contrôles) | 41/45 : L1 ×2 et L3 ×2 reproduits | **46/46** (+1 contrôle de l'aperçu) |
| Navigateur (scratchpad `pw/league-pages-check.mjs`) | 18/22 : L4 ×2, plus 2 erreurs 410 attendues mal filtrées par mon script | **22/22** |
| Jest API complet | 2 618 | **2 623 réussis, 0 échec** ; +5 (`engine/settings.spec.ts`) ; module gamification : 108 |
| Non-régression | — | `employees-audit-smoke` 91/91 (la garde déplacée) ; smoke principal (copie sans HackMyIP) : 1 086 réussis, 21 échecs puis arrêt, **à l'identique de la référence connue** (routes Password Health retirées, session de membre, modèle importé), aucun dans la Ligue ; 3 organisations laissées par ce smoke effacées |

**Non testé :**
- le vrai e-mail du récapitulatif reçu dans une boîte (l'organisation de test n'a pas de SMTP configuré : 409 attendu) ;
- les grandes volumétries ;
- un lecteur d'écran et le tactile réels.

## H. Fichiers modifiés

| Fichier | Raison |
|---|---|
| `api/src/gamification/engine/settings.ts` (+ `settings.spec.ts`, nouveau) | `mergeGamificationSettings` (L1). |
| `api/src/gamification/gamification.service.ts` | `updateSettings` fusionne avec l'enregistré (L1). |
| `api/src/auth/whole-organization.guard.ts` (déplacé depuis `integrations/directory/`) | Garde générique « accès à toute l'organisation » (L3). |
| `api/src/gamification/league-tools.controller.ts` | Garde sur `recap/send` (L3) ; logo intégré dans l'aperçu (L4). |
| `api/src/integrations/{google,microsoft}/*.controller.ts` | Nouveau chemin d'import de la garde. |
| `api/test/league-audit-smoke.mjs` (nouveau) | Preuves. |

## I. Risques résiduels

1. **Plafond hebdomadaire sous concurrence (L2)** : non reproduit. Si un jour des confirmations en masse le dépassaient, la correction serait un verrou consultatif par personne autour de « lire le journal, puis écrire ».
2. **Échelle** : le recalcul à l'ouverture de la page publique et la reconstruction complète n'ont pas été mesurés au-delà de quelques personnes.
3. **Incohérences laissées par la refonte précédente** (connues) : la participation du mois précédent est rapportée à l'effectif d'aujourd'hui ; la croissance de l'XP est partielle pour un mois en cours.
4. **Réglages et conformité** : un responsable restreint qui a `organization.settings.manage` peut toujours changer les réglages de la Ligue, qui s'appliquent à toute l'organisation, comme tous les réglages de l'organisation. C'est un choix de produit, non modifié.

## J. Verdict

**ACCEPTABLE SOUS RÉSERVE.** Aucun problème critique connu. Les 3 défauts confirmés ont été reproduits, corrigés et testés, et les protections anti-manipulation ont été vérifiées sous concurrence. Restent incomplets : les grandes volumétries, la réception réelle du récapitulatif et un risque théorique de concurrence non reproduit. Ce verdict ne signifie pas que le module est exempt de vulnérabilités.
