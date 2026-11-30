# Bouton "Signaler" (Outlook / Gmail)

Permet à un employé de signaler un email suspect en un clic natif, directement depuis sa
messagerie — sans avoir à cliquer sur le lien du message pour atteindre la page pédagogique
`/s/:token`. Mesure le bon réflexe (signaler avant de cliquer), pas seulement le taux de clic.

## Principe

Chaque email de simulation envoyé porte déjà, en en-tête invisible (`X-PhishAware-Report-Token`),
le même token unique que celui utilisé pour le suivi de clic — aucun secret supplémentaire créé.
Le bouton lit cet en-tête et l'envoie à `POST /api/v1/report-button/report` :

- **Token reconnu** → c'était une simulation → le destinataire est marqué `REPORTED` dans la
  campagne concernée (`TrackingService.reportSuspicious`, réutilisé tel quel) → confirmation
  immédiate affichée dans le client mail.
- **Token absent ou inconnu** → email réel, potentiellement une vraie menace → l'organisation est
  celle de la **clé** que porte le bouton (`reportKey`, voir ci-dessous) → enregistré dans
  `real_phishing_reports`, rattaché à l'employé de CETTE organisation qui a cette adresse (ou à
  personne si elle n'en connaît pas), visible sur la page **Signalements**.
- **Signalement réel sans clé valide** → rien n'est enregistré ; la personne lit qu'il faut mettre
  le bouton à jour et transférer le message à son équipe sécurité. Le point d'entrée n'a pas de
  connexion : sans clé, n'importe qui pouvait déposer de faux signalements (et les notifications
  qui vont avec) au nom de tout salarié dont il connaît l'adresse.

## La clé de l'organisation

Créée au premier affichage de **Paramètres → Bouton « Signaler »** (droit
`organization.settings.manage`), stockée hachée (recherche) et chiffrée (réaffichage), table
`report_button_keys`. Elle est dans l'URL du manifeste Outlook (`?k=…`, transmise à
`commands.html` puis envoyée avec chaque signalement) et dans le script Gmail
(`HUMELY_REPORT_KEY`). Elle n'est connue que des postes de l'organisation : un salarié peut la
lire, ce qui limite un abus à sa propre organisation (plafonds par personne et doublons inchangés).
**Créer une nouvelle clé** l'invalide aussitôt (à faire si elle a circulé) ; les boutons installés
avec l'ancienne doivent être mis à jour. Les signalements de simulations n'en dépendent pas.

La réponse de l'API ne révèle jamais *pourquoi* un token n'a pas été reconnu (expiré / jamais
valide / absent) — comme partout ailleurs dans ce produit, on ne confirme ni n'infirme l'existence
d'une ressource à un appelant non authentifié.

## Déploiement — Outlook (Microsoft 365)

1. Récupérez l'URL du manifeste depuis **Paramètres → Bouton « Signaler »** dans l'application
   (`{API_URL}/addins/outlook/manifest.xml?k=<clé de l'organisation>`).
2. Centre d'administration Microsoft 365 → **Paramètres → Applications intégrées → Charger une
   application personnalisée** → collez l'URL du manifeste.
3. Le bouton apparaît dans le ruban de lecture des emails pour tous les utilisateurs ciblés par le
   déploiement.

Le manifeste et les pages qu'il référence (`commands.html`/`commands.js`, icônes) sont servis
dynamiquement par l'API elle-même (`AddinAssetsController`) — rien à héberger séparément.

## Déploiement — Gmail (Google Workspace)

Contrairement à Outlook, Gmail n'accepte pas un module complémentaire "prêt à l'emploi" hébergé
ailleurs sans passer par Google Apps Script :

1. Sur [script.google.com](https://script.google.com), créez un projet et copiez-y le contenu de
   `integrations/gmail-addon/appsscript.json` et `integrations/gmail-addon/Code.gs` (dans ce
   dépôt).
2. Remplacez `REPLACE_WITH_YOUR_HUMELY_API_URL` (dans les deux fichiers) par l'URL réelle de votre
   API Humely, et `REPLACE_WITH_YOUR_REPORT_KEY` (dans `Code.gs`) par la clé de l'organisation
   affichée dans **Paramètres → Bouton « Signaler »**.
3. Déployez comme **module complémentaire Gmail** (`Déployer → Nouveau déploiement → Module
   complémentaire`) puis installez-le pour tout le domaine depuis l'admin Google Workspace
   (**Apps → Google Workspace Marketplace → Applications privées**), ou installez-le
   individuellement pour un premier test.

Le script tourne entièrement sur l'infrastructure Google — il n'est pas hébergé par Humely. Il lit
uniquement les métadonnées du message actuellement ouvert (portée OAuth
`gmail.addons.current.message.metadata`, jamais un accès complet à la boîte de réception).

## Limites connues

- Nécessite une instance Humely accessible en **HTTPS** depuis Internet pour fonctionner en
  production (le manifeste Outlook et les appels `UrlFetchApp` de Gmail exigent tous deux HTTPS).
- Un bouton installé avant la clé (2026-11-20) ne transmet plus les signalements réels : le
  réinstaller avec l'URL du manifeste (ou la clé Gmail) affichée dans les paramètres.
- Un signalement réel notifie dans l'application les membres ayant `reports.view` (regroupé par
  message) ; aucune notification e-mail ou Slack.

## Module Gmail prêt à coller (`GET /api/v1/report-button/gmail-addon`)

Réservé à `organization.settings.manage`. Renvoie `{ files: [{ name, content }] }` (`appsscript.json`, `Code.gs`) avec l'URL d'API et la clé de l'organisation déjà inscrites (`api/src/report-button/gmail-addon.ts`). 404 si `integrations/gmail-addon/` est absent du serveur : la page Configuration › Simulations › Bouton « Signaler » affiche alors les étapes manuelles. Après une rotation de clé, les fichiers sont à recopier.
