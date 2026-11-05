# Centre de notifications

Ce qui est dit à une personne dans l'application, sans qu'elle ait à aller le chercher : cloche de la barre supérieure et page `/notifications`. Le principe qui commande tout : **chaque notification doit mériter l'attention de la personne**. Pas de flux d'activité : un échec, une décision attendue, un résultat définitif.

## Les notifications

| Type | Gravité | Déclencheur | Destinataires | Désactivable |
|---|---|---|---|---|
| `CAMPAIGN_FAILED` | critique | l'envoi d'une campagne s'arrête (`CampaignsService.markFailed`) | `campaigns.launch` + le créateur | non |
| `PROGRAM_RUN_FAILED` | critique | une exécution planifiée de programme échoue | `programs.activate` | non |
| `DIRECTORY_SYNC_ATTENTION` | critique | synchronisation d'annuaire qui se met à échouer, départs bloqués | `organization.settings.manage` | non |
| `SENTINEL_ATTENTION` | critique | une collecte Sentinel se met à échouer (une fois, pas à chaque reprise) | `sentinel.connections.manage` | non |
| `ORGANIZATION_DELETION` | critique | demande ou annulation de suppression | `organization.settings.manage` | non |
| `PROGRAM_APPROVAL_NEEDED` | à traiter | une proposition attend une validation | `programs.activate` | oui |
| `REAL_PHISHING_REPORT` | à traiter | un employé signale un e-mail suspect (un par message, avec un compteur) | `reports.view` | oui |
| `SECURITY_POLICY_CHANGED` | à traiter | politique MFA modifiée | autres propriétaires | non |
| `CAMPAIGN_REPORT_READY` | information | le rapport d'une campagne est définitif (fin de la période d'observation), avec taux de clic et de signalement | le créateur | oui (« Rapport de campagne prêt ») |
| `CAMPAIGN_COMPLETED` | information | **n'est plus émis** : « terminée » voulait dire « tous les e-mails sont partis », avant toute réaction. Gardé pour les anciennes lignes. | — | — |

Gravité, désactivation et regroupement : `api/src/notifications/notification-rules.ts` (pur, testé). Une notification critique ou à traiter reste dans « À traiter » tant qu'elle n'est pas marquée **traitée**, lue ou non ; une information sort de l'attention une fois lue.

## Cycle de vie

`non lue` → `lue` → `traitée` (archivée). Lue peut redevenir non lue ; traitée peut revenir dans la boîte. Suppression automatique chaque nuit (`NotificationsRetentionService`, 03 h 30) : traitée depuis 30 jours, lue depuis 90 jours (informations seulement), quel que soit l'état au bout de 365 jours.

## Regroupement

La même situation qui se répète met à jour **une** notification ouverte par personne au lieu d'en ajouter (`group_key`, index unique partiel sur `(user_id, group_key)` tant qu'elle n'est pas traitée) : `event_count` augmente, elle redevient non lue, son texte annonce le nombre (« 12 personnes ont signalé ce message »). Une fois traitée, la même situation en ouvre une nouvelle. Clés : message signalé (par organisation), connexion d'annuaire, programme, campagne, connexion Sentinel.

## Destinataires

Jamais un membre retiré ou un compte désactivé (`activeMembers`). Les préférences personnelles (`user_notification_preferences`) ne portent que sur les types « oui » ci-dessus : une défaillance n'est jamais silencieuse.

## API (`/api/v1/notifications`, session obligatoire, aucune permission)

`GET /` (`page`, `limit` ≤ 50, `filter` = `open|unread|archived`, `type`), `GET /panel` (ce que montre la cloche : « À traiter » critique d'abord, puis « Dernières informations »), `GET /unread-count` (non lues, dont critiques, et ce qui attend dans les **autres organisations** dont la personne est membre actif), `POST /:id/read|unread|archive|restore`, `POST /read-all`, `POST /archive-read`. L'organisation et la personne viennent du JWT. Une notification qui n'est pas la sienne, d'une autre organisation ou inexistante : même 404. Identifiant mal formé ou paramètre invalide : 400, jamais une erreur de base de données. La réponse ne contient pas `metadata`.

## Interface

`NotificationBell.tsx` (panneau : boîte de dialogue non modale, focus dans le panneau à l'ouverture, Échap rend le focus à la cloche, panneau pleine largeur sous la barre sur téléphone), `notifications/NotificationRow.tsx`, `use-notification-actions.ts` (actions + synchronisation entre onglets par `BroadcastChannel`), `lib/notifications.ts` (libellés, dates, lien sûr : seulement un chemin de l'application). Le compteur se rafraîchit toutes les 30 s (arrêté quand l'onglet est caché), la liste du panneau aussi pendant qu'il est ouvert.

## Signalement d'un e-mail suspect (point d'entrée public)

L'extension n'a pas de connexion : l'adresse du rapporteur n'est **pas une preuve**. Une adresse connue d'**une seule** organisation est rattachée à elle ; connue de plusieurs ou d'aucune, le signalement est conservé sans organisation et personne n'est notifié. Le même signalement de la même personne dans les 24 h, ou plus de 10 par heure depuis une adresse, est ignoré (la réponse à l'extension ne change pas). **Limite connue** : sans jeton par organisation dans l'extension, quelqu'un qui connaît l'adresse d'un employé peut encore se faire passer pour lui dans les limites ci-dessus.

## Volontairement absent

Temps réel (WebSocket, SSE), notifications push navigateur, périodes de silence, recherche, résumé par e-mail, notifications côté employé, alertes de facturation. Le compteur interrogé toutes les 30 s suffit à l'échelle visée ; les administrateurs d'une TPE/PME ouvrent peu l'outil et reçoivent déjà les rapports et alertes de sécurité par e-mail. À reprendre si un besoin client le démontre.
