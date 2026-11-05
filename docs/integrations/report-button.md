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
- **Token absent ou inconnu** → email réel, potentiellement une vraie menace → org résolue au
  mieux via l'email du rapporteur (`employees.email`) → enregistré dans `real_phishing_reports`,
  visible sur la page **Signalements** de l'organisation concernée.

La réponse de l'API ne révèle jamais *pourquoi* un token n'a pas été reconnu (expiré / jamais
valide / absent) — comme partout ailleurs dans ce produit, on ne confirme ni n'infirme l'existence
d'une ressource à un appelant non authentifié.

## Déploiement — Outlook (Microsoft 365)

1. Récupérez l'URL du manifeste depuis **Paramètres → Bouton « Signaler »** dans l'application
   (`{API_URL}/addins/outlook/manifest.xml`).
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
   API Humely.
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
- La résolution d'organisation pour un signalement réel se fait par correspondance sur l'email du
  rapporteur (`employees.email`). Comme cette colonne n'est unique que par organisation (pas
  globalement), un email présent chez plusieurs organisations clientes de Humely serait résolu de
  façon ambiguë (premier match retenu) — cas limite, non traité spécifiquement.
- Aucune notification automatique (email/Slack) n'est envoyée à l'équipe sécurité à la réception
  d'un signalement réel — ils apparaissent sur la page **Signalements**, à consulter activement
  pour l'instant.
