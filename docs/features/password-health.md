# Password Health

Évaluer la robustesse d'un mot de passe et savoir s'il a déjà été exposé dans une fuite, **sans que Humely ne reçoive jamais le mot de passe**.

> **Règle absolue : Humely ne doit jamais connaître le mot de passe analysé.**

## Ce que fait la fonctionnalité
1. **Analyse locale** de robustesse (zxcvbn-ts, dictionnaires FR/EN) : niveau Très faible → Très forte, caractéristiques détectées (longueur, répétitions, séquences, suites de touches, dates, mots et mots de passe courants), temps de découverte estimé.
2. **Vérification d'exposition** via l'API officielle *Pwned Passwords* (k-anonymity) : uniquement les 5 premiers caractères du SHA-1 sont envoyés, la comparaison finale est faite dans le navigateur.
3. **Verdict** (la compromission l'emporte toujours sur la robustesse), **explication** (« Pourquoi ce résultat ? ») et **recommandations** priorisées.

Page : `/password-health` (navigation « Suivi », carte sur le tableau de bord). Réglages : `/settings/password-health`.

## Parcours
```
Saisie → analyse locale en direct (aucune requête)
       → « Analyser la sécurité » ou sortie du champ → SHA-1 local → préfixe 5 car. → HIBP → comparaison locale → résultat
```
HIBP n'est **jamais** appelé à la frappe. Un mode « analyse locale uniquement » n'effectue aucune requête externe.

## Matrice de résultat
| Robustesse | Non compromis | Compromis |
|---|---|---|
| Très faible | À améliorer | **Critique** |
| Faible | À remplacer | **Critique** |
| Moyenne | À améliorer | **Critique** |
| Forte | Bon niveau | **À remplacer immédiatement** |
| Très forte | Très bon niveau | **À remplacer immédiatement** |

Si la vérification est **indisponible** (ou désactivée), le verdict repose sur la robustesse seule et l'interface l'écrit explicitement : jamais « sécurisé ».

## États
`idle → analyzing → checking → success | hibp_unavailable | error`. Une seule analyse active, un court délai de repos, annulation (`AbortController`) à « Effacer », au relancement et à la sortie de page, délai maximal 8 s.

## Configuration par organisation
`organizations.password_health_settings` : `enabled`, `hibpEnabled`, `localStrengthEnabled` (`PUT /settings/password-health`, permission `organization.settings.manage`, audit `PASSWORD_HEALTH_SETTINGS_CHANGED`). Pas de clé API : Pwned Passwords n'en exige aucune.
Permissions : `password_health.use` (tous les rôles), `password_health.insights` (statistiques agrégées : ADMIN, OWNER, ANALYST).
Le drapeau est appliqué par l'interface ; le serveur l'applique aussi aux compteurs d'usage. Comme l'analyse est locale, le serveur ne peut pas empêcher techniquement un navigateur d'appeler HIBP : c'est une limite assumée.

## Statistiques d'usage (anonymes)
Événements : `password_health_opened`, `_analysis_started`, `_analysis_completed` (niveau de robustesse + statut d'exposition, deux seaux grossiers), `_analysis_failed`, `_recommendation_clicked`. Table `password_health_events` **sans user_id** : personne ne peut être relié à un résultat. La vue agrégée n'apparaît qu'à partir de 5 analyses.

## Human Risk (préparé, non branché)
`SecuritySignal` (`PASSWORD_EXPOSURE`, sévérité, confiance, source) existe comme abstraction, **non persistée**. Une exposition est un signal contextuel, jamais un verdict sur une personne ; aucune vue ne permettra à un manager de savoir qui a testé quoi.

## Tests
- `web` (`npm test`, vitest) : SHA-1 (vecteurs connus, UTF-8, emoji, vide, longues chaînes), client HIBP (match, absence, doublons, padding, réponse malformée, réseau, HTTP 429/500/503, timeout, abort, une seule requête, préfixe seul), robustesse, matrice, recommandations, **confidentialité** (aucun secret dans requêtes, résultat, console, stockages, analytics), **garde statique** (aucun stockage, log, tracking ni appel Humely avec le mot de passe).
- `api` : `settings.spec.ts` (Jest) et `testPasswordHealth` dans `test/smoke.mjs` (aucune route d'analyse, un champ `password` est refusé en 400, vocabulaire fermé, drapeaux, agrégat masqué, isolation entre organisations).
- `web/e2e/password-health.spec.ts` (Playwright, à exécuter avec un navigateur) : parcours compromis, faible non compromis, HIBP indisponible, Effacer, CSP.

## Évolutions envisagées
V1.1 générateur (`crypto.getRandomValues`) et pédagogie ; V2 indicateurs organisationnels agrégés ; V3 signaux Microsoft 365 / Entra ID (projet séparé, permissions minimales) ; V4 corrélation Human Risk. Toujours sans stocker de mots de passe.

## Robustesse des mots de passe saisis pendant les campagnes (option)
Sur les pages de connexion simulées, l'organisation peut demander que la robustesse de la valeur saisie soit **mesurée dans le navigateur de la personne**, **sans envoyer ni conserver la valeur**.

- **Désactivé par défaut** (`campaignStrengthEnabled`, réglage *Password Health*). Il touche à ce que saisissent les collaborateurs : chaque organisation doit l'activer en connaissance de cause et informer son personnel et ses représentants selon ses règles internes.
- **Fonctionnement** : la page de simulation reçoit un petit script fixe (`api/assets/landing-strength.js`, ~1,1 Mo, ~580 Ko compressé, dictionnaires « lite » : mots de passe et mots courants FR/EN) — uniquement si l'option est active **et** que la page contient un champ mot de passe. À l'envoi du formulaire, le script estime la robustesse localement (même moteur zxcvbn-ts que la page Password Health), envoie `{ "level": "WEAK" }` (un niveau parmi cinq) à `POST /p/:token/strength`, puis laisse la soumission simulée se poursuivre. Attente maximale 2 s ; en cas d'échec la simulation n'est jamais bloquée.
- **Ce qui n'est jamais fait** : envoi de la valeur, d'un hash, d'un préfixe, d'une longueur ; requête vers HIBP (aucun tiers n'est contacté depuis la page) ; stockage local ; journalisation.
- **Deux modes, choisis par l'organisation** :
  - **Anonyme** (par défaut quand l'option est active) : le niveau est ajouté à un compteur **par campagne** (`campaign_password_strength`) ; le destinataire n'est marqué que « déjà mesuré » (`strength_recorded_at`), sans niveau. Répartition affichée **à partir de 5 mesures**.
  - **Identifié** (second réglage, `campaignStrengthIdentified`, désactivé par défaut) : le niveau est **aussi rattaché à la personne** (`campaign_recipients.password_strength_level`) afin de l'accompagner. Le rapport de campagne indique « qui a quel niveau » (colonne « Mot de passe saisi » du tableau des destinataires, liste « Par personne » les plus faibles d'abord, export CSV), pour les membres ayant la permission `reports.individual.view` (les autres ne voient que l'agrégat). **Jamais la valeur.** Le niveau est effacé si la personne est effacée (RGPD) et **supprimé pour tous** quand on quitte le mode identifié.
  - Le niveau n'alimente ni le score de Risque humain, ni la Cyber League, et n'est pas conçu pour sanctionner.
- **Sécurité de la page** : la CSP de la page reste `default-src 'none'` ; seule l'origine de l'API est autorisée en `script-src` et `connect-src` (ni `unsafe-inline`, ni `eval`), et seulement lorsque le script est présent. Les champs restent sans `name`. Les scripts saisis par les auteurs de modèles restent supprimés par l'assainisseur.
- **Reconstruction** : `npm run build:landing-strength` (dans `web`) régénère le script ; un test vérifie qu'il est à jour et qu'il n'utilise ni stockage ni cookie.
- **Limite** : la valeur saisie peut être un vrai mot de passe. Elle n'est jamais transmise, mais l'organisation reçoit une statistique dérivée (un niveau sur cinq, anonyme et agrégée).
