# Humely Sentinel — Audit de l'isolation multi-tenant

## 1. Principe

L'organisation courante vient **toujours** de l'une de ces sources :
- `req.user.tenantId`, extrait d'un JWT vérifié (`JwtAuthGuard`). L'appartenance est revérifiée en base à **chaque** requête (`assertActiveSession`) ;
- l'agent authentifié par HMAC (`SentinelAgentGuard`) : organisation et connexion sont fixées à l'émission du jeton d'enrôlement ;
- le `state` OAuth à usage unique, stocké avec `organizationId`.

Aucune route Sentinel ne lit un identifiant d'organisation dans la requête. Un champ `organizationId` dans le corps est refusé : la validation par liste blanche répond 400 pour les DTO ; `onlyKeys` le refuse pour le protocole agent. Le smoke `testSentinel` le vérifie (lignes 42-43 et 95 de la fonction).

## 2. Vérification route par route

Méthode : lecture de chaque méthode de service appelée. Pour chaque requête SQL, présence d'un filtre `organizationId` égal à la valeur de session, **y compris sur les sous-requêtes et les lectures secondaires**.

| Route | Service | Filtre organisation | Propriété de l'objet vérifiée | Verdict |
|---|---|---|---|---|
| GET overview, history, controls | query / analysis | Oui (SQL brut `history` paramétré) | — | OK |
| GET identities, identities/:id | query | Oui sur identités, privilèges, constats, corrélations, libellés | `id` + organisation | OK |
| GET findings, findings/:id, export.csv | query | Oui | `id` + organisation | OK |
| GET/PATCH recommendations… | query | Oui | Clé validée contre le catalogue | OK |
| GET/PATCH correlations/:id | query + analyse | Oui | `id` + organisation | OK |
| GET/PUT settings | query | Oui (clé primaire = organisation) | — | OK |
| GET connections, connections/revoked | connections | Oui (connexions **et** agents) | — | OK. Aucun secret renvoyé |
| POST connections/ad, /microsoft | connections | Écriture avec l'organisation de session | — | OK (voir SEC-01 pour /microsoft) |
| POST connections/:id/check, /sync ; PATCH auto-sync ; DELETE :id, :id/data | sync.activeConnection / purge | `id` + organisation | Oui | OK |
| GET connections/:id/runs | connections | `organization` + `connection` | Oui | OK |
| POST connections/:id/agents | agents.issueEnrollment | `activeConnection(org, id)` | Oui | OK. Tentative croisée : 404 (smoke) |
| DELETE agents/:id | agents.revokeAgent | `id` + organisation | Oui | OK |
| GET microsoft/callback | connections.complete… | Organisation tirée du `state` | — | **SEC-01** : l'organisation est juste, le *tenant* n'est pas prouvé |
| POST agent/enroll | agents.enroll | Organisation et connexion tirées du jeton haché | — | OK |
| POST agent/heartbeat, runs, chunks, complete, fail | agents.* | Contexte agent ; `openRun` vérifie `id` + organisation + connexion + agent + statut | Oui | OK |

## 3. Couches de défense en base

- Toutes les tables `sentinel_*` ont `organization_id NOT NULL`.
- Les liens enfant → parent utilisent des **clés étrangères composites** `(organization_id, id)`. Exemples : `sentinel_identities_conn_fk`, `sentinel_findings_identity_fk`, `sentinel_agent_chunks_run_fk`. Une ligne qui mêlerait deux organisations est **refusée par PostgreSQL**, même si un bug applicatif la construisait.
- Pas de RLS (Row Level Security) PostgreSQL : l'isolation repose sur l'application plus les clés étrangères. Acceptable, mais la RLS serait une défense en profondeur utile pour un produit de sécurité.

## 4. Tâches asynchrones

- Chaque job BullMQ porte `organizationId`. Les services relisent le run **dans** cette organisation (`runEntra` et `processAgentRun` : `id` + organisation + statut).
- Un job forgé (accès à Redis) ne peut traiter qu'un run existant de l'organisation qu'il désigne. Redis écoute en local, sans mot de passe (non vérifié). Un accès à l'hôte est donc nécessaire.
- Les tâches inter-organisations (`dueConnections`, `organizationsWithConnections`, `releaseStaleRuns`) ne renvoient que des identifiants et appellent ensuite des traitements limités à une organisation.

## 5. Accès privilégiés internes

- `isPlatformAdmin` contourne les **permissions**, pas l'appartenance : `switchOrganization` exige une adhésion (`requireMembership`). Un membre du personnel Humely ne voit donc les données Sentinel que des organisations dont il est membre.
- La console d'administration ne contient **aucune** route Sentinel (vérifié par recherche).
- **À cadrer contractuellement :** les accès partenaires et MSP (portefeuille) donnent accès aux données Sentinel des clients gérés. Non audité en détail.

## 6. Journaux

Les journaux Sentinel (`Logger`) ne contiennent que des identifiants d'organisation et de run, des codes et des noms d'erreur. Le journal d'audit (`audit_logs`) enregistre connexions, révocations, enrôlements, exports, décisions et réglages. Aucun secret, ni jeton d'enrôlement, ni nom de compte AD n'a été observé dans les chaînes journalisées.

## 7. Conclusion

| Point | Statut |
|---|---|
| Accès direct aux données d'un autre client par l'API | **Non trouvé** (vérifié par code, et par smoke selon son code source ; smoke **non exécuté** ici, voir `TEST_COVERAGE.md`) |
| Rattachement d'une source externe à la mauvaise organisation | **Possible : SEC-01** (latent) |
| Oracle inter-clients | **SEC-08** |
| Disponibilité inter-clients | **SEC-04** |
| Compromission de l'hôte | Expose tous les clients : **SEC-02, SEC-03** |
