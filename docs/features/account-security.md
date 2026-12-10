# Page « Sécurité » du compte personnel (refonte du 2026-12-05)

`/settings/account/security`. Livrée en dev, non commitée. **Front seul** : API, routes, validations et droits inchangés. Ne concerne que le compte personnel (mot de passe, double authentification) ; la politique de l'organisation (`organizations.requireMfa`) est ailleurs (Configuration → Sécurité), voir `docs/architecture/settings.md`.

## Ce que fait réellement le serveur (vérifié dans `api/src/auth`)
- `POST /auth/change-password` : `currentPassword` + `newPassword`, 5 essais par minute. **Seule règle sur le nouveau mot de passe : 8 caractères** (`ChangePasswordDto`). Un mauvais mot de passe actuel répond **401**. Aucune règle de complexité, aucune obligation de changer.
- Double authentification par application (TOTP) : `mfa/setup` (secret + QR, **active rien**, régénère le secret à chaque appel), `mfa/enable` (vérifie un code, active, renvoie les codes de secours **une seule fois**), `mfa/disable` (mot de passe + code ou code de secours ; **409 si une organisation du compte l'exige**, message nommant l'organisation), `mfa/backup-codes/regenerate` (mot de passe ; remplace les anciens codes). 10 appels par minute (5 pour la régénération).
- `/auth/me` n'expose que `mfaEnabled` : pas de date de changement de mot de passe, pas de nombre de codes restants. La page n'affiche donc ni l'un ni l'autre.

## Défauts de l'ancienne page, corrigés
- Un mauvais mot de passe (401) passait par `apiFetch`, qui **efface la session** : l'utilisateur était renvoyé à la connexion (même défaut sur le code de désactivation). Voir `askAgain` ci-dessous.
- 2FA en dernière carte, repliée ; trois cartes empilées ; bouton principal grisé sans explication ; erreurs 2FA seulement en toasts ; erreurs non reliées aux champs ; secret et QR affichés d'office ; « MFA » et « double authentification » mélangés.

## Architecture
Chaque section est posée sur un **panneau blanc** (même style que la page Profil : `rounded-2xl`, bordure fine, ombre légère ; sombre : ardoise), à la demande du fondateur le 2026-12-05 (la première version n'avait que des filets). Une section = titre et explication à gauche, action à droite (requête de conteneur `@2xl`, car le menu des réglages prend de la place). Ordre : en-tête (existant) → **synthèse** (deux faits réels : mot de passe « Défini » / « Modifié à l'instant », double authentification « Activée » / « Non activée » + lien « Activer ») → **Mot de passe** → **Double authentification** → rappel de périmètre (compte personnel).
- `app/(app)/settings/account/security/page.tsx` : assemble, lit `/auth/me` (clé `['auth','me']`).
- `components/account-security/` : `SecuritySummary`, `PasswordSection` (+ jauge, conseils), `TwoFactorSection` (parcours et gestion), `security-ui` (section, champ mot de passe, `ProblemNotice`). Boutons, `Notice`, `Field` repris du démarrage rapide et de `ui/FormField` pour que les deux endroits où l'on configure la 2FA se ressemblent.
- `lib/account-security.ts` (testé, 18 contrôles) : règles, aides de saisie, classement des réponses serveur, `askAgain`.

## Mot de passe
Libellés visibles (jamais de placeholder en guise d'explication), champs de 44 px, bouton afficher/masquer par champ (`aria-pressed`, nom qui change), champ identifiant caché pour les gestionnaires de mots de passe. Aide sous le nouveau mot de passe : « 8 caractères au minimum. 12 ou plus, c'est mieux », puis « Encore n caractères », « Accepté… », « Longueur recommandée atteinte ». **Aucune règle côté page autre que celle du serveur** (testé : 8 caractères quelconques acceptés, même mot de passe qu'avant accepté car le serveur l'accepte). La confirmation n'existe que côté page (le serveur ne la reçoit pas) : correspondance signalée en direct, erreur seulement une fois le champ quitté ou aussi long que le premier. Jauge de robustesse (zxcvbn, **calculée sur l'appareil**, jamais envoyée), libellée « Robustesse estimée », avec un avertissement (mot courant, suite…) seulement quand l'estimation n'est pas bonne. Soumission : le bouton reste actif, la validation indique et place le focus sur le premier champ à corriger ; pendant l'envoi « Changement… » ; après succès les champs sont vidés, une confirmation `role=status` s'efface seule après 9 s et la synthèse l'enregistre.

## Double authentification
- **Non activée** : état en mots, « Ce qui va se passer » en trois lignes, un bouton, « Environ deux minutes. Rien n'est activé tant que le code n'est pas confirmé. »
- **Parcours guidé, une action par étape** (étape n sur 3, focus sur le titre à chaque étape) : 1 scanner le QR (la clé de saisie manuelle est **repliée** par défaut, par groupes de quatre) → 2 saisir le code à 6 chiffres (chiffres seuls, `one-time-code`) → 3 codes de secours.
- **« Activée » n'est affiché que d'après le serveur** : la réponse de `mfa/enable` ouvre l'étape 3, l'état vient de `mfaEnabled` relu après coup.
- **Codes de secours** : panneau ambre, en mémoire du composant seulement (ni cache de requêtes, ni stockage, ni adresse — vérifié), supprimés dès « J'ai conservé mes codes » ; avertissement du navigateur si l'on quitte la page avant ; conseil de les ranger dans un gestionnaire de mots de passe. Pas de téléchargement de fichier (un fichier de codes dans les téléchargements est précisément un emplacement peu sûr).
- **Activée** : état + deux lignes de gestion qui ouvrent chacune leur formulaire, une à la fois : générer de nouveaux codes (mot de passe), désactiver (mot de passe + code ou code de secours).

## Erreurs (`classifyProblem`, d'après les vraies réponses)
Mauvais mot de passe → sous le champ concerné ; mauvais code → sous le champ du code ; 429 → « Trop de tentatives. Patientez une minute… » ; 409 à l'activation (secret périmé) → « Recommencez » ; 409 à la désactivation → **la phrase du serveur telle quelle** (elle nomme l'organisation qui exige la 2FA), en ambre ; 5xx → message générique (le texte interne n'est jamais affiché) ; coupure réseau → « Impossible de joindre le serveur… ». **Session expirée** : après un 401, `askAgain` demande `/auth/me` ; si la session est réellement finie, message + bouton « Se reconnecter ».

## Vérifié
`tsc`, `eslint`, Vitest (18 contrôles de règles + couverture i18n), navigateur sur compte jetable `@example.com` contre le vrai backend : validations, **mauvais mot de passe sans perdre la session**, changement réel (ancien refusé / nouveau accepté côté API), parcours 2FA complet avec un vrai code TOTP calculé depuis le secret, mauvais code, codes de secours (10, absents du stockage navigateur et de la page une fois acquittés), régénération (anciens ≠ nouveaux), désactivation (mauvais code, puis bon), états simulés par interception (429, réseau coupé, 500, 409 « organisation », session expirée), clavier (ordre de tabulation, Entrée), libellés, mouvement réduit, 1440 / 768 / 390 et sombre, aucun défilement horizontal.

## Pièges
- La connexion est limitée (quelques essais par minute) : réutiliser un état de session (`storageState`) entre les cas de test.
- `mfa/setup` sur un compte dont la 2FA est activée la **désactiverait** : la page ne l'appelle que quand `mfaEnabled` est faux.
- Les anciens textes (`settingsAccount`) ont été retirés de l'anglais ; l'anglais des nouveaux est écrit à la main.

## Reste
Pas de test e2e versionné ; pas de lecteur d'écran réel ; l'état « organisation exige la 2FA » n'est connu qu'au refus du serveur (la page ne lit pas la politique de l'organisation, volontairement) ; pas de date de dernier changement de mot de passe ni de nombre de codes restants (le serveur ne les expose pas).
