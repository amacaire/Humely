# API partenaire et webhooks

Pour relier un PSA ou un CRM à Humely : créer un client, inviter des personnes, importer des collaborateurs. Réservée aux comptes **revendeur**.

## Clés

Créées par le revendeur (Mes organisations → Intégrations). Une clé `hk_live_…` est affichée **une seule fois** ; seule son empreinte SHA-256 est conservée. Elle porte des **autorisations** : `organizations:read`, `organizations:create`, `members:invite`, `employees:import`. Une clé agit **comme son compte** : chez chaque client, ce sont les droits du compte, relus à chaque appel, qui décident (un analyste d'un client ne peut pas y inviter, même avec une clé). Retirer le statut de revendeur arrête toutes les clés. Une clé révoquée, expirée ou inconnue répond toujours la même chose : `401 INVALID_API_KEY`.

`Authorization: Bearer hk_live_…` sur `/api/v1/partner/…`.

| Route | Autorisation | Rôle |
|---|---|---|
| `GET /me` | — | compte et autorisations de la clé |
| `GET /organizations` | `organizations:read` | vos clients |
| `POST /organizations` | `organizations:create` | crée un client : `{name, country?, timezone?, templateOrganizationId?, ownerEmail?}`. Reprend les réglages du modèle, porte la marque du cabinet par défaut, invite le dirigeant. **Le lien d'invitation n'est jamais renvoyé** |
| `POST /organizations/:id/invitations` | `members:invite` | `{emails[≤25], role}` ; mêmes règles que le portefeuille (droits du compte, MFA du client, client actif) |
| `POST /organizations/:id/employees/import` | `employees:import` | `{csv}` (colonnes `email`, `first_name`, `last_name`, `department`) |

Codes : `201` créé, `200` rejeu idempotent, `400` corps invalide, `401` clé, `403` autorisation (`SCOPE_MISSING`) ou refus du client (`REFUSED`, avec la raison), `404` organisation étrangère ou inconnue (même réponse), `409` CSV invalide, `422` `Idempotency-Key` réutilisée avec un autre corps, `429` limite (60 requêtes par minute).

**Idempotence** : un `POST` avec `Idempotency-Key` (8 à 120 caractères) rejoué avec le même corps renvoie la première réponse (`Idempotent-Replayed: true`), sans créer un second client.

## Webhooks

Humely appelle votre adresse en `POST` JSON `{id, type, createdAt, data}`. Événements : `organization.created`, `organization.status_changed`, `member.invited`, `employees.imported`, `ping` (test).

En-têtes : `X-Humely-Event`, `X-Humely-Delivery`, `X-Humely-Signature: t=<secondes>,v1=<hex>` où `v1 = HMAC-SHA256(secret, "<t>.<corps brut>")`. Le receveur refuse un `t` vieux de plus de 5 minutes (rejeu) et compare en temps constant.

Une réponse `2xx` = remis. Sinon nouvel essai après 1 min, 5 min, 30 min, 2 h, 12 h (6 essais), puis « échec définitif » (renvoi manuel possible). Un webhook en échec 20 fois de suite est désactivé. Les redirections ne sont **jamais suivies** ; le corps de la réponse n'est jamais lu.

**Adresses** : en production, HTTPS vers une adresse **publique** uniquement (refus de `localhost`, des adresses privées, de `169.254.x.x`, des noms internes ; le nom est aussi résolu avant chaque appel). Hors production, `http` et les adresses locales sont acceptés pour tester.

## Ce qui n'est pas dans l'API

Création de comptes avec mot de passe (personne ne tape le mot de passe d'un autre), lecture de données individuelles, suppression d'une organisation, facturation.
