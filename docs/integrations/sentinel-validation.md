# Humely Sentinel : audit de maturité et critères de validation

Rédigé le 2026-11-07, à partir du code (`api/src/sentinel`, `agents/ad-agent`), de `docs/integrations/sentinel.md` et des tests exécutés ce jour. **Aucune exécution contre un vrai tenant ou un vrai domaine n'a eu lieu.**

## 1. Ce qui fonctionne réellement (vérifié)
| Élément | Preuve |
|---|---|
| Moteur de contrôles : 30 règles versionnées, statuts honnêtes (`NOT_VERIFIABLE`, `INSUFFICIENT_DATA`, `STALE`, `COLLECTION_ERROR`), cycle de vie des constats, corrélation cloud / local, indicateurs | 8 suites, **138 tests Jest** passés ce jour |
| API, permissions dédiées (`sentinel.*`), isolation multi-organisation, module verrouillable | Test de fumée `testSentinel` du dépôt, sur base de dev |
| Connecteur Microsoft Graph (Entra ID) en lecture seule, refus d'un jeton portant une permission d'écriture | Testé **contre un Graph simulé** (`test/mock-graph-server.mjs`) |
| Interface (vue d'ensemble, constats, comptes privilégiés, corrélations, recommandations, connexions) | Pages présentes ; vérifiées en navigateur sur données simulées |
| Export CSV des constats | Présent |

## 2. Ce qui est expérimental ou incomplet
| Élément | État |
|---|---|
| Connecteur Microsoft sur un **vrai tenant** | **Jamais exécuté.** Endpoints et permissions relevés dans la documentation Microsoft ; non confirmés |
| Détection de refus de licence (accès conditionnel, `signInActivity` exigent en général Entra ID P1, les rôles éligibles P2) | Reconnue par codes et messages d'erreur, **exercée uniquement sur le simulateur** ; peut demander des ajustements |
| Agent Active Directory, **collecteur PowerShell** | Cœur Node testé (y compris contre l'API avec un fichier synthétique) ; **le script PowerShell n'a jamais tourné**, ni sur un domaine ni sous un interpréteur PowerShell |
| Comptes désactivés | Non couverts par le rapport d'enregistrement MFA (état `UNKNOWN`) |
| Rôles personnalisés, MFA « par utilisateur » héritée | Non évalués |
| Accès conditionnel | Lecture de configuration seulement : ne dit pas ce qui se passe à chaque connexion ; conditions autres que rôles, utilisateurs et groupes → politique marquée partielle |
| Groupes à membres masqués | Peuvent être lus incomplètement |

## 3. Risques de fausses alertes et limites de fiabilité
- **Faux « conforme »** : le produit s'y oppose par conception (`PASS` n'est pas une preuve de sécurité ; une donnée manquante n'est jamais « OK »).
- **Fausses alertes plausibles** : comptes de service suspectés, comptes « inactifs » dont l'activité n'est connue qu'à quelques jours près dans l'Active Directory, comptes synchronisés sans correspondant local (domaine non collecté), politiques d'accès conditionnel partiellement lues.
- **Dépendances** : une application Entra multi-tenant dédiée avec consentement administrateur du client ; licences Entra ID ; HTTPS sortant de l'agent AD ; un secret client à renouveler.

## 4. Ce qui est disponible pour les clients aujourd'hui
Le module est ouvert selon l'offre (Essentiel, Pro, Entreprise, essai ; pas Académie) et **étiqueté « Bêta »** dans le menu, avec un bandeau sur chaque page qui dit : lecture seule, éprouvé sur données simulées, vérifier chaque constat avant d'agir, « conforme » n'est pas une preuve de sécurité. Il n'est **pas** vendu comme fonction finie, n'a **aucun prix propre** et n'apparaît dans aucune comparaison tarifaire.

## 5. Mécanisme de bêta contrôlée (implémenté)
1. **État actuel** : ouvert par l'offre, étiqueté bêta (`BETA_MODULES` dans le catalogue).
2. **Bêta sur invitation** : retirer `SENTINEL` des listes de modules des offres de `PLAN_ENTITLEMENTS` ; l'équipe Humely l'ouvre ensuite organisation par organisation depuis `/admin/commerce` par une exception de type `BETA` (raison obligatoire, date de fin conseillée, révocable, tracée). Testé.
3. **Commercialisation** : décidée seulement quand les critères du §6 sont atteints.

## 6. Critères objectifs pour lever l'étiquette « Bêta » et en faire un argument premium
Tous doivent être vrais et documentés :
1. Le connecteur Microsoft a **collecté avec succès** sur **au moins 3 tenants réels** distincts (dont un avec accès conditionnel, un sans licence P1), sans erreur non reconnue.
2. **La détection de licence insuffisante** a été observée sur un tenant réel et affiche « non vérifiable » (jamais un faux vert, jamais une erreur brute).
3. Une **revue manuelle** de chaque constat de ces tenants confirme un taux de faux positifs mesuré et accepté (seuil à fixer, ex. ≤ 10 % des constats de gravité élevée ou critique), consigné.
4. Le **collecteur PowerShell** a été exécuté sur **au moins 1 domaine réel** (ou de test complet) et son résultat rapproché de l'annuaire.
5. Les **limites** du §2 sont affichées dans l'interface partout où elles s'appliquent, ou levées.
6. **Au moins 3 clients pilotes** l'utilisent 30 jours et acceptent d'en témoigner.
7. Un **prix** est décidé (option payante ou argument d'offre supérieure) **après** les critères 1 à 6, jamais avant.

## 7. Développements nécessaires avant commercialisation
Exécution et validation réelles (critères 1 à 4), éventuel support des rôles personnalisés et de la MFA héritée, documentation d'installation validée par un tiers, procédure de révocation testée de bout en bout. Estimation : 5 à 10 jours de développement et de test, hors disponibilité de tenants d'essai.
