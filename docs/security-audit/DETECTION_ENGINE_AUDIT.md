# Humely Sentinel — Audit du moteur de détection

> **Mise à jour du 2026-12-16.** Ce document décrit l'état **avant** correction (30 règles). Après le lot P2, le catalogue compte 41 règles (30 + 1 en P1 + 10 en P2) : les points 2, 3, 5, 6, 7, 8, 9, 10 et 15 de la liste des détections absentes sont couverts. Chaque constat porte un niveau de confiance (`ruleConfidence`), et toutes les règles ont des tests directs. Voir `FINAL_VALIDATION.md`.

**Code examiné :** `api/src/sentinel/engine/` : `rules.ts` (30 règles), `evaluate.ts`, `lifecycle.ts`, `correlation.ts`, `ca-analysis.ts`, `entra-normalize.ts`, `metrics.ts`, `recommendations.ts`.

## 1. Architecture du moteur : points forts vérifiés

| Mécanisme | Appréciation |
|---|---|
| Portes de vérité (`evaluate.ts:187-203`) | Une donnée refusée ou sans licence donne `NOT_VERIFIABLE` ; une erreur `COLLECTION_ERROR` ; une donnée absente `NOT_RUN` ; une donnée trop ancienne `STALE` ; une donnée partielle permet d'exécuter mais pas de conclure. **Conception correcte et rare dans ce type de produit** |
| Cycle de vie (`lifecycle.ts`) | Un constat n'est `RESOLVED` que si le contrôle a conclu sur des données complètes **et** a pu décider pour ce sujet. Couvert par les tests |
| Corrélation (`correlation.ts`) | Confirmée seulement par ancre ou SID ; l'UPN rend probable ou ambiguë ; le nom d'affichage n'est jamais utilisé ; les décisions humaines sont réversibles. Le décodage `immutableId` vers GUID (ordre des octets .NET) est correct |
| Empreintes stables | `ruleId:connectionId:subjectId` : stables entre deux analyses identiques |
| Pas de score global | Choix explicite et documenté ; l'ordre des recommandations est présenté comme une heuristique |

**Faiblesses transverses :**
- **Posture** : FUN-02. La posture verte est atteignable avec un périmètre AD étroit.
- **Aucune notion de confiance par constat.** Le cahier demande de distinguer le risque confirmé, l'anomalie probable et le point à investiguer. Seul `AD_SERVICE_ACCOUNT_REVIEW` porte `certainty`, et `AD_PRIV_INACTIVE` porte `precision: APPROXIMATE`. Il manque un champ `confidence` homogène.
- **Exceptions** : pas d'exception par constat (compte de secours documenté). Le statut « risque accepté » existe seulement au niveau de la recommandation, et il ne change rien au contrôle, ce qui est voulu.
- **Preuves** : les preuves contiennent UPN, noms de groupes et dates, ce qui est proportionné. Pas de donnée sensible excessive observée.

## 2. Revue règle par règle

Colonnes :
- **Tests** : nombre de références à la règle dans les `*.spec.ts`. Ce n'est pas un nombre de cas.
- **Sév.** : sévérité codée.
- **Verdict** : correcte / à ajuster / défaut.

### Entra ID (13)

| Règle | Sév. | Logique | Faux positifs | Faux négatifs | Tests | Verdict |
|---|---|---|---|---|---|---|
| ENTRA_MFA_NOT_REGISTERED | MEDIUM | Comptes activés non privilégiés avec `isMfaRegistered=false` | Comptes protégés par une MFA « par utilisateur » héritée | Comptes désactivés (hors rapport : `UNKNOWN`), ce qui est voulu | 14 | Correcte |
| ENTRA_MFA_NOT_CAPABLE | LOW | Enregistré et `isMfaCapable=false` | — | — | 2 | Correcte |
| ENTRA_MFA_COVERAGE_UNDETERMINED | INFO | Ne fait qu'alimenter les indéterminés | — | — | **0** | Correcte, non testée |
| ENTRA_PRIV_NO_MFA | CRIT/HIGH | Privilégié actif sans MFA | — | Rôles non suivis (FUN-08) | 5 | Correcte ; couverture des rôles insuffisante |
| ENTRA_PRIV_WEAK_METHODS | MEDIUM | Niveau 0 sans méthode résistante au phishing | Noms de méthodes non confrontés à un vrai tenant | Application et Cloud Application Admin en niveau 1 (FUN-08) | 2 | À ajuster |
| ENTRA_PRIV_CA_EXCLUDED | HIGH/MED | Privilégié exclu ou non visé par une politique MFA active | Comptes de secours (documenté) | Conditions non modélisées (FUN-09) | 2 | À ajuster |
| ENTRA_CA_NO_MFA_POLICY | HIGH/MED | Ni sécurité par défaut, ni politique « tous / toutes applications » | — | **Faux PASS** possible (FUN-09, démontré) | 4 | Défaut |
| ENTRA_PRIV_GUEST | CRIT/HIGH | Invité avec rôle suivi | — | — | 1 | Correcte |
| ENTRA_PRIV_DISABLED | LOW | Compte désactivé avec rôle | — | — | 1 | Correcte. Sévérité LOW alors que l'équivalent AD est MEDIUM : incohérence mineure dans la famille `DISABLED_PRIVILEGED` |
| ENTRA_PRIV_INACTIVE | HIGH | Privilégié sans connexion depuis le seuil | Compte de secours | Sans date, indéterminé (correct) | 1 | Correcte |
| ENTRA_PRIV_PERMANENT | MEDIUM | Niveau 0 `Assigned` sans fin | Comptes de secours | Si les planifications sont illisibles, `ACTIVE_UNKNOWN` : non signalé, contrôle non vérifiable (correct) | 1 | Correcte |
| ENTRA_TOO_MANY_GLOBAL_ADMINS | MEDIUM | Plus de 5 détenteurs (personnes, actifs ou éligibles) | — | — | 2 | Correcte |
| ENTRA_INACTIVE | MEDIUM | Non privilégié sans connexion depuis le seuil | Comptes récemment créés sans connexion : non signalés (indéterminés) | — | 3 | Correcte |

### Active Directory (11)

| Règle | Sév. | Logique | Faux positifs | Faux négatifs | Tests | Verdict |
|---|---|---|---|---|---|---|
| AD_MFA_NOT_VERIFIABLE | INFO | Toujours non vérifiable | — | — | 1 | **Correcte et honnête** |
| AD_PRIV_NESTED | MEDIUM | Niveau 0 obtenu par imbrication | — | FUN-01 (membres perdus) | 2 | Correcte sur ce qui est vu |
| AD_PRIV_DISABLED | MEDIUM | Désactivé dans un groupe sensible | — | UAC illisible vue comme « activé » (FUN-03) | 3 | Correcte |
| AD_PRIV_INACTIVE | HIGH | Privilégié, `lastLogonTimestamp` au-delà du seuil + 14 j | Comptes expirés (FUN-06) | **Jamais connecté : indéterminé pour toujours** (FUN-05) | **0** | À ajuster, non testée |
| AD_PRIV_NEW_MEMBER | HIGH/MED | Privilège apparu après la référence, depuis moins de 30 j | Changement direct ↔ imbriqué (FUN-14) | Membres non résolus (FUN-01) | 2 | À ajuster |
| AD_PRIV_PASSWORD_NEVER_EXPIRES | MEDIUM | Privilégié actif + DONT_EXPIRE | — | **Âge réel du mot de passe ignoré** (FUN-05 : DA à 9 ans = 0 constat) | 1 | Insuffisante |
| AD_PASSWORD_NOT_REQUIRED | HIGH | Actif + PASSWD_NOTREQD | Indicateur fréquent et anodin sur des comptes créés par certains outils | — | 1 | Sévérité discutable : MEDIUM, ou HIGH si privilégié |
| AD_UNCONSTRAINED_DELEGATION | HIGH | Utilisateur actif + TRUSTED_FOR_DELEGATION | — | Ordinateurs non collectés (documenté) | 1 | Correcte sur son périmètre |
| AD_PREAUTH_DISABLED | HIGH | Actif + DONT_REQ_PREAUTH | Équipements anciens (documenté) | — | 1 | Correcte. À élever en CRITICAL si privilégié |
| AD_SERVICE_ACCOUNT_REVIEW | LOW/HIGH | Actif + SPN sur un compte utilisateur | SPN résiduel | — | 1 | Correcte. Un compte privilégié exposé au Kerberoasting mériterait CRITICAL |
| AD_INACTIVE | MEDIUM | Non privilégié, au-delà du seuil + 14 j | Comptes expirés (FUN-06) | Jamais connectés (FUN-05) | 4 | À ajuster |

### Hybride (4) et collecte (2)

| Règle | Sév. | Verdict |
|---|---|---|
| HYBRID_UNCORRELATED | LOW | Correcte : hors périmètre si le domaine n'est pas collecté. **0 test direct** |
| HYBRID_AMBIGUOUS | MEDIUM | Correcte. **0 test direct** |
| HYBRID_STATE_MISMATCH | HIGH | Correcte ; restée ouverte après déconnexion (FUN-10) |
| HYBRID_PRIV_SYNCED | HIGH | Correcte (recommandation Microsoft) |
| SYS_SOURCE_STALE | MEDIUM | Correcte |
| SYS_DATASET_UNAVAILABLE | LOW | Correcte, mais aveugle à FUN-01 et FUN-03 : la couverture annonce `COMPLETE` |

### Détections AD attendues d'un outil de sécurité AD, absentes

Classées par impact (toutes **absentes**) :
1. Droits DCSync accordés hors DC et administrateurs.
2. krbtgt : mot de passe de plus de 180 jours.
3. Âge du mot de passe des comptes privilégiés (plus d'un an).
4. Délégation non contrainte et RBCD sur les ordinateurs.
5. Délégation contrainte avec transition de protocole (données **déjà collectées**).
6. Comptes privilégiés hors de Protected Users, ou sans « ne peut pas être délégué ».
7. Chiffrement réversible et DES (données **déjà dans l'UAC**).
8. `adminCount=1` orphelins (données **déjà collectées**).
9. `ms-DS-MachineAccountQuota` > 0.
10. Politique de mot de passe et de verrouillage du domaine.
11. GPO modifiables par des non-administrateurs.
12. Relations de confiance sans filtrage SID.
13. ADCS ESC1-ESC8.
14. LAPS absent.
15. Comptes jamais connectés (données **déjà collectées**).

Les points 3, 5, 7, 8 et 15 ne demandent **aucune nouvelle collecte**.

## 3. Sévérités et scoring

- Les sévérités sont globalement cohérentes. Des ajustements sont proposés ci-dessus : AD_PASSWORD_NOT_REQUIRED, escalade quand le compte est privilégié, alignement de ENTRA_PRIV_DISABLED et AD_PRIV_DISABLED.
- Pas de score de risque : aucune pondération à contester. L'ordre des recommandations (`priorityOrder`) donne bien l'avantage à une seule sévérité CRITICAL (1000) sur toute masse de LOW (plafonnée à 40 + 10). C'est **correct**.
- **Stabilité :** deux analyses identiques produisent les mêmes empreintes, les mêmes états et les mêmes indicateurs (moteur pur, `now` injecté). Le seul effet temporel est `isNew` (fenêtre de 7 jours).
- **Dédoublonnage hybride :** même famille et corrélation confirmée donnent un seul constat compté. Correct.

## 4. Matrice de tests à ajouter (non encore écrits : phase 1)

Pour **chaque** règle : un cas positif, un cas négatif, un cas limite au seuil exact (par exemple `inactivityDays + 14` jours pile), un cas de donnée manquante (`lastActivityAt=null`, `mfaStatus=UNKNOWN`, signal absent) et un cas incohérent (compte `enabled=null`, privilège sur une identité `missingSince`). Priorités :

- les quatre règles sans test direct ;
- `AD_PRIV_INACTIVE` au seuil exact ;
- non-régression de FUN-02, FUN-05, FUN-09 et FUN-10, à partir des sondes de `evidence/`.

Modèle : `engine/rules.spec.ts` existant, avec les fixtures `engine/fixtures.ts`.
