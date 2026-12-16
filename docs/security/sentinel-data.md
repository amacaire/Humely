# Sentinel : données traitées, finalités, conservation

Document technique, à faire valider sur le plan juridique et contractuel avant commercialisation. Sentinel n'est ni certifié ni conforme à une norme du seul fait de ses contrôles.

## Données

| Donnée | Source | Finalité |
|---|---|---|
| Identifiant d'objet, nom d'affichage, UPN, nom de compte | Entra, AD | Identifier le compte concerné |
| État du compte, type (invité, service), dates de création | Entra, AD | Contrôles d'hygiène |
| Dernière connexion (`signInActivity`, `lastLogonTimestamp`) | Entra, AD | Comptes inactifs |
| Méthodes MFA enregistrées | Entra | Contrôles MFA |
| Rôles d'annuaire, groupes sensibles | Entra, AD | Comptes privilégiés |
| Indicateurs de compte AD, date du dernier changement de mot de passe | AD | Hygiène |
| Noms et cibles des politiques d'accès conditionnel | Entra | Exigences MFA |
| SID, ancre de synchronisation | Entra, AD | Corrélation hybride |

Non collecté : mots de passe et empreintes, contenu de messagerie, fichiers, téléphone, adresse. Ces données concernent des personnes : la base légale et l'information des salariés relèvent du client et sont à cadrer contractuellement (sous-traitance).

## Mesures

- **Isolation :** `organization_id` sur chaque table, tiré de la session ou de l'agent authentifié. Clés étrangères composites : la base refuse une ligne mêlant deux organisations.
- **Secrets :** application Microsoft authentifiée de préférence par **certificat** (`*_CERTIFICATE_PATH` et `*_PRIVATE_KEY_PATH` : assertions signées valables 5 minutes), à défaut par un secret en variable d'environnement ; aucun secret par client. Jeton d'accès en mémoire uniquement. Jeton d'enrôlement haché. **Agents (protocole 2) : Humely ne stocke que leur clé publique Ed25519**, et aucun secret. Les agents enrôlés avant la version 1.1.0 gardent leur secret HMAC chiffré (AES-256-GCM, clé dérivée propre à cet usage) jusqu'à leur réenrôlement.
- **Journal :** connexions, révocations, enrôlements, exports, décisions de corrélation, statuts de recommandation, réglages et effacements vont dans `audit_logs`. Les journaux techniques ne portent ni secret ni nom de compte.
- **Limites :** taille et fréquence des requêtes d'agent, champs en liste fermée, anti-rejeu.

## Conservation

| Donnée | Durée |
|---|---|
| Constats résolus, comptes disparus de la source | Réglable, 365 jours par défaut (30 à 1 825) |
| Historique des indicateurs (agrégats) | Le double |
| Lots d'agent en attente (inventaire envoyé) | Effacés dès la fin de la collecte, quelle qu'elle soit (réussite, échec, expiration, déconnexion). La purge quotidienne efface tout lot dont la collecte n'est plus ouverte, ou vieux de plus de 24 heures |
| Historique des collectes | Durée de conservation réglée |
| Historiques des constats et des recommandations | Le double de la durée de conservation |
| Environnement déconnecté | Conservé jusqu'à « Supprimer ses données » (`sentinel.admin`), puis effacé en cascade |
| Suppression de l'organisation | Effacement en cascade |

Les historiques de collecte et d'événements de constats suivent le compte ou le constat, et la connexion. Les sauvegardes conservent ces données selon leur propre durée : une restauration peut les faire réapparaître et les durées ci-dessus se réappliquent à la tâche quotidienne suivante.

**Point ouvert :** ces données ne sont pas reliées aux employés Humely. L'effacement RGPD d'un employé ne les efface donc pas ; une demande de personne concernée se traite en effaçant l'objet dans la source, puis par la conservation, ou par la suppression des données de la connexion.
