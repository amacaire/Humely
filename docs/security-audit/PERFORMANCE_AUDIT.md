# Humely Sentinel — Performance et scalabilité

> **Mise à jour du 2026-12-16 (P3), mesurée dans l'environnement isolé** avec `evidence/bench-analysis.mjs` (20 000 comptes, 20 000 constats ouverts) :
> - réanalyse complète : **19,2 s → 2,4 s** ;
> - ingestion et première analyse : **94 s → 16 s** ;
> - PERF-02 : le worker peut tourner dans son propre processus, avec sa propre limite mémoire ;
> - PERF-03 : le collecteur écrit en JSON Lines.
>
> - P4 :
>   - PERF-04 corrigé ;
>   - PERF-06 : recherche sur 200 000 comptes, 125 ms → 0,7 ms (index trigrammes).
>
> Les estimations ci-dessous sont l'état d'avant.

**Aucune mesure n'a été faite** : il n'y a ni environnement de charge, ni AD, et l'hôte est en production. Tout ce qui suit est une analyse de complexité à partir du code. Les volumes cités sont des estimations, à confirmer par un banc de charge (voir P3-1).

## Constats

### PERF-01 — Analyse de toute l'organisation, synchrone et ligne par ligne (MEDIUM)

- **Fichiers :** `sentinel-analysis.service.ts:324-382`.
- **Ce que fait chaque analyse :**
  - elle relit **toute** l'organisation : connexions, identités, privilèges, corrélations, constats ;
  - elle exécute **un `UPDATE` par constat observé** (`:361-367`) et un par constat changé, dans **une** transaction, sous `pg_advisory_xact_lock`.
- **Quand elle tourne :**
  - à chaque fin de run ;
  - chaque nuit ;
  - et **de façon synchrone dans des requêtes HTTP** : `PATCH correlations/:id`, `PUT settings`, `DELETE connections/:id`, `DELETE connections/:id/data`.
- **Estimation :** une organisation de 50 000 comptes avec quelques dizaines de milliers de constats ouverts, c'est autant d'allers-retours SQL par analyse. La requête HTTP de l'administrateur attend toute la durée, et le verrou consultatif sérialise toutes les analyses de cette organisation.
- **Correction :**
  - `UPDATE … FROM (VALUES …)` par lots ;
  - ne mettre à jour que ce qui change (preuves identiques : ne mettre à jour que `last_observed_at`, en une seule requête) ;
  - routes HTTP : enfiler `ANALYSE` et répondre 202.

### PERF-02 — Worker dans le processus HTTP, lots chargés en mémoire (MEDIUM)

- **Fichiers :** `sentinel-queue.service.ts:37`, `sentinel-sync.service.ts:274-281`, `:316`.
- **Description :** le worker BullMQ (concurrence 2) partage la boucle d'événements et le tas mémoire de l'API de tous les clients. `processAgentRun` matérialise tous les lots, puis toutes les identités connues. Voir SEC-04 pour la forme abusive.
- **Correction :** processus worker séparé (même code, point d'entrée distinct), `--max-old-space-size` dimensionné, traitement en flux.

### PERF-03 — Collecteur PowerShell : tout en mémoire, puis `ConvertTo-Json` (LOW)

- **Fichier :** `Collect-AdSnapshot.ps1:179-184`.
- **Description :** tous les comptes sont accumulés, puis sérialisés d'un bloc. `ConvertTo-Json` de PowerShell 5.1 est notoirement lent sur des collections de plusieurs dizaines de milliers d'objets. Combiné au délai fixe de 30 min (FUN-04), c'est le plafond probable sur un grand domaine.
- **Correction :** écrire en JSON Lines, un objet à la fois. Côté Node, lire en flux et découper en lots au fil de l'eau.

### PERF-04 — Motifs quadratiques mineurs (LOW)

- `evaluate.ts:229` : `privilegesByIdentity.set(id, [...(get ?? []), p])` recopie le tableau à chaque ajout. C'est en O(k²) par identité ; négligeable sauf pour un compte qui a des centaines de privilèges.
- `entra-collector.ts:192` : `snapshot.users.every(...)` pour **chaque** instance éligible, soit O(E × U). Avec 10 000 comptes et 500 éligibilités, cela fait 5 millions de comparaisons. Acceptable, mais un `Set` suffit.
- `correlation.ts:89` : `pairs.find` par décision d'administrateur. Négligeable.

### PERF-05 — Charge sur l'AD audité (INFO)

- Recherche paginée unique des comptes ; requêtes sur les groupes sensibles ; une requête par membre non résolu (N+1 borné). Charge faible et en lecture seule.
- Une seule collecte vivante par connexion (index unique partiel). Aucun mécanisme ne peut provoquer de rafale sur un DC.

### PERF-06 — Recherche textuelle (INFO)

`ilike '%…%'` sur `subject_label`, `display_name` et `principal_name` sans index trigramme : parcours séquentiel dans l'organisation. Acceptable pour des PME. Prévoir `pg_trgm` au-delà d'environ 100 000 identités.

## Index (revus)

Les index présents couvrent les accès principaux :
- constats par (organisation, état, sévérité) ;
- identités par source ;
- privilèges par connexion ;
- runs par connexion et date ;
- unicité de l'empreinte ;
- unicité du run vivant.

Pas d'index manquant évident pour les requêtes existantes.

## Comportement par taille (projection, non mesurée)

| Contexte | Attendu |
|---|---|
| Petit AD (moins de 1 000 comptes) | Sans difficulté |
| Moyen (10 000) | Correct ; analyse en quelques secondes (estimation) |
| Grand (plus de 100 000) | Risque élevé de dépasser 30 min de collecte (PERF-03), forte pression mémoire sur l'API (PERF-02), analyses longues (PERF-01) |
| Multi-domaines | Une connexion et un agent par domaine. Analyse globale de l'organisation à chaque fin de run |
| Plusieurs scans simultanés (plusieurs organisations) | Concurrence 2 dans le processus API. Les autres attendent dans Redis ; un run en attente expire entre 30 et 90 min (FUN-04) |
