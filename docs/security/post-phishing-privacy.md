# Post-phishing learning — vie privée et sécurité

## Règle absolue : rien de ce qui est tapé dans une page simulée ne quitte le navigateur

Constat d'audit (avant ce chantier) : le formulaire de la page de connexion simulée envoyait bien le mot de passe saisi à `/p/:token/submit` ; le contrôleur ne lisait pas le corps, mais les octets
transitaient (proxy, logs). C'est corrigé **structurellement, sans JavaScript** :

- `neuterFormActions` (`api/src/common/html-sanitizer.ts`) force `action`/`method` du `<form>`, **retire l'attribut `name` de tous les `<input>/<textarea>/<select>`** et pose `autocomplete="off"`.
  Un navigateur ne sérialise que les champs nommés : le POST part vide.
- `/p/:token/submit` répond **303** (le POST n'est pas rejoué) ; seul un événement anonymisé `FORM_SUBMITTED` est enregistré.
- Aucune valeur saisie n'est stockée, loguée, envoyée à l'API, affichée, ni transmise à un outil de monitoring : elle n'existe pas côté serveur.
- Vérifié de bout en bout (smoke) : un faux mot de passe est saisi ; aucune réponse d'API, aucune table (`learning_events`, `campaign_events`), aucun log ne le contient.

## Identifiants et URL

Le token de suivi (haché en base) est le seul identifiant. Aucun e-mail, nom ou identifiant d'employé/organisation dans les URL ni dans les réponses publiques (testé).

## Accès public

- Erreurs distinctes `INVALID` / `EXPIRED` (410) sans indiquer pourquoi un token est invalide : inconnu, personne effacée, organisation inactive et campagne non démarrée renvoient la même réponse.
- Expiration : `LEARNING_TOKEN_TTL_DAYS` (défaut 180 j depuis le lancement de la campagne).
- Throttling par route ; DTO whitelistés (`forbidNonWhitelisted`) : un champ supplémentaire (par ex. une valeur saisie) est **rejeté**, jamais stocké.
- Métadonnées d'événements : liste blanche (identifiants sûrs `[A-Za-z0-9_:.-]`, booléens, entiers bornés) — aucun texte libre.
- Les bonnes réponses du quiz ne sont jamais envoyées avant la réponse (le champ `correctIndex` de l'ancienne API publique a aussi été retiré). `submitQuiz` est devenu idempotent.

## XSS

Le contenu du scénario (potentiellement personnalisé) est converti en segments texte côté serveur ; aucune injection de HTML, aucun `dangerouslySetInnerHTML`, pas d'iframe. Les réglages d'organisation sont nettoyés (balisage retiré, longueur bornée, couleur validée).

## Isolation multi-tenant

Routes d'administration : organisation issue de la session uniquement ; rapport de campagne 404 hors tenant ; réglages propres à chaque organisation ; aperçu limité au contenu global ou du tenant.

## Effacement

`EmployeesService.eraseData` supprime `learning_sessions` et `learning_events` de la personne.


> **Mise à jour (option Password Health)** : si l'organisation active « Mesurer la robustesse des valeurs saisies pendant les campagnes », un script fixe mesure localement la robustesse de la valeur et n'envoie qu'un niveau parmi cinq (jamais la valeur), agrégé par campagne ; en mode « identifié » (second réglage, désactivé par défaut) ce niveau est aussi rattaché à la personne pour l'accompagner. La règle « aucune valeur saisie n'est lue, journalisée ni stockée par le serveur » reste vraie. Voir `docs/security/password-health.md`.
