# Humely Sentinel — Synthèse de l'audit initial

> **Mise à jour du 2026-12-16 : lots P0, P1 et P2 réalisés (hors laboratoire AD) ; l'API de production tourne désormais sans `root`.** P2 ajoute 10 contrôles AD (krbtgt, mots de passe privilégiés anciens, comptes jamais utilisés, délégation contrainte, chiffrement réversible et DES, Protected Users, politique de mots de passe, quota de machines, membres hors inventaire…), corrige la lecture de l'accès conditionnel et les niveaux des rôles Entra, et donne à chaque constat un niveau de confiance et la possibilité d'une exception documentée.
>
> Détail des lots P0 et P1 :
> - La faille inter-clients SEC-01 est corrigée, de même que SEC-11 dans l'import d'annuaire.
> - Les agents signent désormais en Ed25519 : le serveur ne détient plus aucun secret d'agent nouveau.
> - Pertes silencieuses de membres et UAC illisible : corrigées côté serveur et agent.
> - La posture AD ne peut plus être verte.
> - Les expirations de collecte et la conservation sont fiables.
> - Microsoft s'authentifie par certificat, en option.
>
> Validation de bout en bout dans un environnement isolé de la production. **Toujours en suspens :**
> - `humely-web` tourne toujours en root (l'API, elle, ne l'est plus) ;
> - le collecteur PowerShell, jamais exécuté ;
> - le parcours avec le vrai Microsoft ;
> - les lots P2 à P4.
>
> Voir `FINAL_VALIDATION.md`.

**Date :** 2026-12-16 · **Phase :** 1 (diagnostic, aucune modification de code) · **Périmètre :** `api/src/sentinel/**`, `agents/ad-agent/**`, `web/src/app/(app)/sentinel/**`, `web/src/components/sentinel/**`, `web/src/lib/sentinel.ts`, migration `api/drizzle/0091_sentinel.sql`, chaîne d'authentification partagée (`auth/`, `common/crypto.ts`), configuration d'exécution de l'hôte.

> **Contexte d'exécution.** La machine auditée est le serveur de **production** (`humely-api.service`, nginx `app.humely.fr`, dumps de base). Aucune requête n'a été envoyée à l'API ni à la base de production. Seuls des tests unitaires purs et des sondes sans réseau ni base ont été exécutés. Aucun environnement Active Directory ou Entra ID n'était disponible.

## Verdict

**Le module n'est pas validable en l'état pour des environnements AD sensibles.** L'architecture est saine et plusieurs mécanismes sont d'un bon niveau. En revanche :

1. **une faille d'isolation inter-clients existe dans le flux de connexion Microsoft 365** (latente : le connecteur est désactivé en production) ;
2. **la collecte AD peut perdre silencieusement des administrateurs** et se déclarer complète ;
3. **la posture AD peut afficher « Aucun risque majeur détecté » sur un domaine objectivement dangereux** (démontré par exécution) ;
4. **le collecteur PowerShell n'a jamais été exécuté** : toute la chaîne AD réelle reste non prouvée.

## Ce qui fonctionne (vérifié)

| Élément | Preuve |
|---|---|
| Isolation multi-tenant des lectures et écritures côté API | Lecture de **toutes** les requêtes Sentinel : chaque requête filtre sur `organization_id` issu du JWT ou de l'agent authentifié. Clés étrangères composites `(organization_id, id)` en base |
| Protocole agent : HMAC sur méthode+chemin+horodatage+hash du corps, anti-rejeu atomique, liste fermée de champs, aucun canal de commande | Lecture de code. `rawBody: true` actif (`main.ts:32`). nginx préserve le chemin signé |
| Jeton d'enrôlement : 256 bits, haché, usage unique, 24 h | Lecture de code |
| Client Graph : GET uniquement, `nextLink` restreint à l'origine et aux chemins attendus, hôte de test refusé en production | Lecture de code |
| « Une collecte partielle ou en échec ne résout jamais un constat » | 138 tests Jest passés ce jour, relus |
| Neutralisation des formules dans l'export CSV | `common/csv.ts:68-73` |
| Aucune donnée fictive présentée comme réelle dans l'interface | Revue des 14 fichiers frontend |
| Exposition réseau : Postgres et Redis en local ; ports 3000-3002 filtrés par liste d'IP (IPv4) | `ss`, `iptables` (lecture seule) |

## Problèmes majeurs

| ID | Sév. | Problème | Statut de vérification |
|---|---|---|---|
| SEC-01 | **CRITICAL** (latent) | Le callback de consentement Microsoft accepte `tenant` et `admin_consent=true` fournis par le navigateur, sans preuve que l'utilisateur administre ce tenant. Toute organisation Humely, y compris en essai gratuit, peut relier à elle un tenant qui a déjà consenti à l'application Sentinel, par exemple un ancien client qui a seulement cliqué sur « Déconnecter ». Elle lit ensuite chaque jour ses comptes, son état MFA, ses rôles d'administration et ses politiques d'accès conditionnel | Vérifié par lecture de code ; non exploité (nécessite un vrai tenant). Connecteur désactivé en production |
| SEC-02 | HIGH | L'API tourne en `root`, sans aucun durcissement systemd. La même machine porte la clé de chiffrement, les dumps de base et les certificats | Vérifié (`systemctl cat`) |
| FUN-01 | HIGH | Le collecteur ignore silencieusement tout membre d'un groupe sensible qui n'est pas un compte collecté : ordinateurs, comptes dans une OU illisible, contacts. Il les ignore sans les compter et maintient `complete = true` | Vérifié par lecture de code ; PowerShell non exécutable ici |
| FUN-02 | HIGH | Sur un AD avec krbtgt inchangé depuis 10 ans et un Domain Admin au mot de passe de 9 ans, Sentinel affiche **« Aucun risque majeur détecté »**, avec 12 contrôles « satisfaisants ». Cela contredit la promesse marketing « jamais un faux tout va bien » | **Vérifié par exécution** (`evidence/verify-posture.ts`) |
| FUN-03 | MEDIUM | Un `userAccountControl` illisible devient `0` (`[int]$null`). Le compte est alors vu comme activé, sans aucun indicateur de risque, et la collecte reste « complète ». De plus, `$completeUsers` n'est jamais mis à `false` | **Vérifié par exécution** côté Node ; sémantique PowerShell connue |
| FUN-16 | INFO / bloquant | Le collecteur PowerShell n'a jamais été exécuté, ni sur un domaine ni par un interpréteur | Déclaré par l'équipe, confirmé (aucun test Pester, pas de `pwsh` sur l'hôte) |

Liste complète : 11 constats de sécurité, 18 constats fonctionnels, 6 constats de performance. Voir `SECURITY_FINDINGS.md`, `FUNCTIONAL_FINDINGS.md` et `PERFORMANCE_AUDIT.md`.

## Ce que Sentinel AD ne regarde pas du tout

Ces domaines ne sont ni collectés ni signalés comme hors périmètre dans les contrôles :

- ordinateurs ;
- GPO ;
- ACL et droits DCSync ;
- AdminSDHolder ;
- relations de confiance ;
- politique de mots de passe ;
- krbtgt ;
- chiffrement réversible, DES et RC4 ;
- Protected Users ;
- LAPS ;
- ADCS ;
- `ms-DS-MachineAccountQuota`.

Le produit est un **contrôle d'hygiène des comptes et des groupes**, pas un audit de sécurité AD. C'est défendable, à condition que l'interface le dise, et que la posture ne puisse pas devenir verte sur cette base.

## Risques résiduels après correction des P0/P1

- Fiabilité réelle de la collecte : elle restera non prouvée tant qu'un domaine de laboratoire réaliste n'aura pas été collecté (voir `REMEDIATION_PLAN.md`, lot P2).
- Détection des licences Entra : elle n'a été exercée que sur le simulateur.
- Confiance accordée à l'agent : un serveur membre compromis chez le client peut falsifier l'inventaire de son propre domaine (masquer un administrateur). Ce risque est inhérent au modèle à agent ; il peut être réduit, pas supprimé.

## Priorités

1. **P0** : corriger SEC-01 avant toute activation du connecteur Microsoft, ainsi que l'intégration d'import d'annuaire, qui a le même schéma (SEC-11). Faire tourner l'API sous un compte dédié non privilégié (SEC-02).
2. **P1** : rendre visibles les membres non résolus (FUN-01) et l'UAC illisible (FUN-03). Empêcher une posture verte quand le périmètre est partiel (FUN-02). Corriger la conservation des lots d'agent (SEC-06).
3. **P2** : faire exécuter le collecteur sur un domaine de laboratoire, puis compléter les règles AD et Entra.

Le plan détaillé est dans `REMEDIATION_PLAN.md`. **Aucune correction n'a été appliquée** : elles attendent la validation de cette stratégie.
