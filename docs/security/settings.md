# Sécurité des paramètres — modèle de menace et vérifications

Complète [`docs/architecture/settings.md`](../architecture/settings.md). Couvre spécifiquement la
surface ajoutée/modifiée par la refonte compte personnel / organisation / plateforme.

## Dérivation du scope — jamais depuis le client

- **Personnel (`/me/*`)** : le seul identifiant possible est `req.user.sub`, dérivé du JWT signé
  côté serveur (`JwtAuthGuard`). Aucune route ne porte de paramètre `:id` : il n'existe
  structurellement aucun moyen de désigner le compte d'un tiers. Un champ `userId` envoyé dans le
  corps d'une requête `PUT /me/preferences` est rejeté par `forbidNonWhitelisted` (400) — jamais
  silencieusement ignoré puis potentiellement mal utilisé ailleurs.
- **Organisation (`/organizations/me`, `/settings/organization/*`)** : `TenantService.
  requireTenantId(user)` dérive toujours l'organisation courante du JWT signé (`tenantId`), jamais
  d'un `organizationId` de body/query/URL. Changer d'organisation exige un
  `POST /auth/switch-organization` qui vérifie une ligne `organization_members` ACTIVE réelle et
  **réémet** un nouveau token scopé — un `organizationId` connu sans appartenance réelle échoue en
  404 (vérifié par `testMultiOrganizationReseller`, réutilisé tel quel).

## IDOR / BOLA — ce qui a été testé

`api/test/smoke.mjs` → `testPersonalVsOrganizationSettings(orgA, orgB)` (30 assertions) :

- `PUT /me` avec `role`/`organizationId`/`isPlatformAdmin` en plus du champ légitime → **400**, la
  requête entière est rejetée (pas de mass assignment partiel).
- `PUT /me/preferences` avec un `userId` d'un autre compte glissé dans le corps → **400**, et le
  compte visé reste inchangé après coup.
- Une préférence modifiée par le compte A n'apparaît jamais en lisant le compte B (`GET
  /me/preferences` d'un compte fraîchement créé reste aux valeurs par défaut documentées).
- `PATCH /organizations/me` (nouveaux champs secteur/taille/pays) modifié par l'organisation A ne
  fuite jamais dans une lecture de l'organisation B.
- Un ANALYST ne peut pas changer la politique MFA de l'organisation (403) mais peut toujours gérer
  sa propre MFA — les deux permissions sont vérifiées indépendamment, dans les deux sens.

## Test critique obligatoire (multi-organisation)

Un compte réel à plusieurs organisations (`clara@humely.io`, seedé avec
`canCreateOrganizations`) : préférences personnelles définies dans l'organisation A → bascule vers
une organisation B fraîchement créée (jamais l'organisation démo réelle, pour ne pas la modifier) →
renommage de l'organisation B → vérifications :

1. Les préférences personnelles **survivent** au changement d'organisation, inchangées.
2. L'organisation A reste **strictement inchangée** par le renommage de B.
3. Après retour vers A, les préférences personnelles sont **toujours** inchangées.

Ce test correspond exactement au scénario obligatoire de l'audit (« changement d'organisation :
les paramètres d'organisation changent, les paramètres utilisateur NE changent PAS »).

## Notifications — pas un vecteur de fuite inter-organisation

`NotificationsService` filtre désormais par `user_notification_preferences`, mais la requête reste
scopée par `organizationId` comme avant (`testNotifications`, déjà existant, toujours vert) : un
membre de l'organisation A ne voit jamais une notification de l'organisation B, avec ou sans
préférence personnalisée.

## Ce qui n'a pas été affaibli

- `sanitizeTemplateHtml` (contenu soumis par un tenant) : **non touché** par cette refonte.
- `PermissionsGuard`/`effectivePermissions` : réutilisés sans modification.
- Aucune nouvelle route publique (non authentifiée) n'a été ajoutée.

## Risques résiduels (non couverts par cette refonte)

- **Pas de révocation de session** : un JWT volé reste valide jusqu'à expiration (7 jours),
  qu'importe ce que fait la victime dans Paramètres → Sécurité. Nécessite une table de session/
  refresh token — hors périmètre, documenté plutôt que simulé.
- **Changement d'e-mail personnel** : volontairement non implémenté (aucun flux de vérification de
  nouvelle adresse n'existe) plutôt que d'exposer un changement d'identité sans confirmation.
- **Suppression de compte / d'organisation, transfert de propriété** : aucun endpoint n'existe ;
  non ajoutés à l'interface pour éviter un bouton qui échouerait silencieusement.
