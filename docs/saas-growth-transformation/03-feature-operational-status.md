# 03 · Statut opérationnel des fonctionnalités

Classement demandé par la mission. Le projet n'a **aucune preuve d'usage en production** dans le dépôt (`FEATURES.md`) : « opérationnel » signifie ici « fonctionne en développement, avec tests » et non « validé en production ».

## Classement

| Statut | Fonctionnalités | Preuve |
|---|---|---|
| **Pleinement opérationnel (en dev)** | Campagnes et suivi, modèles et éditeur, page post-simulation, rapports et partage, Académie et Course Studio, programmes automatiques, moteur de risque, personnes/groupes/import CSV, portail « Mon espace », gamification, accès et rôles, console multi-organisations, confidentialité, notifications, visite guidée, jeu d'association, simulateur de mot de passe | [D] `FEATURES.md` (tests + smoke + navigateur) ; Vitest web 514/514 [V] |
| **Opérationnel avec configuration** | Envoi réel (SMTP par organisation obligatoire), Microsoft Entra ID (application Entra requise), bouton de signalement (module Gmail à installer), IA (clé OpenRouter), facturation Stripe (clés requises, 503 sinon) | [C] |
| **Code présent, non validé de bout en bout** | Surveillance d'exposition HackMyIP (jamais activée, consigne de sécurité), Stripe (parcours réel non vérifié), Entra (pas de vrai annuaire), **Sentinel** (testé sur Graph simulé et AD synthétique ; jamais sur un vrai tenant ; collecteur PowerShell jamais exécuté), bouton de signalement | [D] |
| **Partiellement implémenté** | Assistant IA (lecture et brouillons ; pas d'actions : rejet de recommandation, relance, propositions d'assignation) ; offre partenaire (aucune valeur par défaut : décision commerciale en attente) ; facturation réelle revendeur | [D] |
| **Expérimental / non exposé** | API partenaire et webhooks (documentés, non revendiqués publiquement) ; assistant d'analyse revendeur (règles, pas un LLM) | [D] |
| **Abandonné** | Compte employé et rôle `EMPLOYEE` ; classement/League/certificats sur la page post-simulation | [D] |

## Bugs et risques connus qui limitent ce qu'on peut promettre

| Sujet | Impact marketing |
|---|---|
| Suppression d'une organisation ayant un article de base de connaissances personnalisé échoue (`executeDeletion`) | Ne pas promettre « suppression complète en un clic » sans nuance. Le droit à l'effacement des **personnes** est distinct |
| `/t/:token` ne contrôle pas l'état de campagne/organisation/personne | Ne pas communiquer sur la robustesse des liens de suivi |
| Extension de signalement : le rapporteur n'est pas authentifié | Ne pas présenter le signalement comme infalsifiable |
| Images distantes chargées dans le rejeu Humely Mail | À ne pas contredire dans un argument « tout est isolé » |
| Smoke tests : échecs ouverts (Password Health 404, etc.) | Password Health : prudence sur l'argument « fuites gratuites » tant que non revérifié |
| Hébergement de production non choisi (`rgpd/page.tsx` : `<Todo>` visible dans le texte légal) | **Objection d'achat majeure** : « où sont mes données ? ». À régler avant tout contenu de confiance |

## ⚠ Écart critique : les offres annoncées ne sont pas appliquées côté serveur [V code]

Constat établi par lecture de `api/src/modules/plan-modules.ts`, `api/src/billing/plan-features.ts` et recherche des usages de `planIncludes` :

- La page `/tarification` et `lib/pricing.ts` annoncent comme **réservés à Pro** : assignation automatique après clic, relances/échéances/nouvel essai automatiques, rapports de progression, Humely Risques Humains (compétences, actions, vue par groupe), Cyber League.
- Dans le code : `PLAN_MODULES.essentiel` et `.pro` accordent **les quatre modules** (`SIMULATOR`, `TRAINING`, `RISK`, `SENTINEL`). `PLAN_FEATURES` ne contient que `LEAGUE` pour Pro, et `planIncludes` n'est appelé que dans `gamification.service.ts`.
- Conclusion : **seule la Cyber League est réellement réservée à Pro.** Les autres lignes « Pro uniquement » du comparatif ne sont pas bloquées pour une organisation Essentiel. (Les organisations en essai ou sans plan voient tout, ce qui est voulu.)
- Je n'ai pas fait de test d'exécution avec une organisation Essentiel : constat par lecture de code, donc **[C]**, à confirmer par un test jetable.
- Sentinel est dans `PRODUCT_MODULES` donc accordé par les deux offres, alors qu'il n'est dans aucune grille de prix : « rattachement commercial à décider » (`CURRENT_STATE.md`).

**Décision requise du propriétaire du produit (non prise ici, car c'est de la facturation / des droits) :**
- A. Faire appliquer la grille côté serveur (travail produit) ; ou
- B. Aligner la grille publique sur l'état réel (par exemple tout inclus dès Essentiel, Pro = League + support) ; ou
- C. Garder la grille et accepter l'écart.

Tant que ce n'est pas tranché, la mission **ne réécrit pas** les lignes de comparatif et **n'ajoute pas** de nouvelle promesse liée à l'offre. Les textes que je produis décrivent ce que fait le produit, pas quelle offre le débloque.
