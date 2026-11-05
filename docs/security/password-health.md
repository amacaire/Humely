# Password Health — sécurité et confidentialité

## Garanties
| Garantie | Comment elle est tenue |
|---|---|
| Le mot de passe n'est jamais envoyé à Humely | Aucune route serveur ne l'accepte (`/password-health/check` n'existe pas) ; les événements d'usage suivent un vocabulaire fermé et `forbidNonWhitelisted` rejette tout champ inconnu (400). Le champ de saisie n'a pas de `name` : il ne peut pas être sérialisé dans un formulaire |
| Jamais envoyé à HIBP | Seul un préfixe de 5 caractères d'un SHA-1 calculé localement (Web Crypto) part vers `api.pwnedpasswords.com/range/{préfixe}` |
| Le hash complet n'est jamais envoyé | Test : ni le hash, ni le suffixe, ni le mot de passe n'apparaissent dans l'URL, les en-têtes ou le corps |
| Jamais dans une URL, un stockage, un cookie | `localStorage`, `sessionStorage`, `indexedDB`, `document.cookie`, `location`… interdits par la garde statique |
| Jamais dans les analytics, logs, Sentry | Aucune console dans le module ; charge d'événement construite champ par champ ; pas de Sentry/PostHog dans le dépôt |
| Jamais en base | Aucune colonne mot de passe/hash/préfixe ; `password_health_events` ne contient que type, niveau, statut d'exposition |
| Pas de cache serveur | Aucun cache de résultats individuels |
| Un administrateur ne peut pas le voir | Il n'existe aucune donnée à voir : ni pour un OWNER, ni pour l'équipe Humely |
| L'état ne contient pas le mot de passe | Champ non contrôlé ; le résultat (`PasswordHealthResult`) n'a aucun champ mot de passe/hash |

## Mécanisme HIBP (k-anonymity)
1. SHA-1 UTF-8 du mot de passe, en majuscules hexadécimales, calculé dans le navigateur.
2. `GET https://api.pwnedpasswords.com/range/{5 premiers caractères}` avec `Add-Padding: true`, `credentials: omit`, `referrerPolicy: no-referrer`, `cache: no-store`.
3. La réponse liste des suffixes de 35 caractères et des compteurs ; les lignes de padding (compteur 0) sont ignorées.
4. Comparaison du suffixe local avec la liste, dans le navigateur. Le résultat exposé à l'interface est `{compromised, occurrenceCount}`.
5. Une indisponibilité (réseau, HTTP ≠ 2xx, timeout, réponse illisible) est **une erreur**, jamais « non compromis ».
Le `User-Agent` ne peut pas être fixé par une page web : le navigateur envoie le sien.

## En-têtes (page `/password-health`)
`Content-Security-Policy` : `default-src 'self'` ; `connect-src` = l'application, l'API Humely et `https://api.pwnedpasswords.com` (jamais `*`) ; `object-src 'none'` ; `frame-ancestors 'none'` ; `form-action 'self'`. `Referrer-Policy: no-referrer`, `Permissions-Policy` restrictif, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`. **Limite** : `script-src` contient `'unsafe-inline'` (les scripts d'amorçage de Next.js ne passent pas par un nonce dans ce projet) ; aucun hôte de script tiers n'est autorisé. Derrière un autre domaine d'API, ajouter l'origine dans `NEXT_PUBLIC_API_URL` ou `PASSWORD_HEALTH_CSP_EXTRA_CONNECT`.

## Session replay et analytics tiers
Le dépôt n'embarque aucun outil de session replay ni d'analytics tiers. Par précaution, le champ porte `data-private`, `data-sentry-mask`, `data-ph-no-capture`, `data-openreplay-obscured`, `data-hj-suppress`. **Si un tel outil est ajouté, il devra être désactivé sur cette page** tant que le masquage du champ n'est pas garanti.

## Modèle de menaces
| Menace | Mitigation | Limite |
|---|---|---|
| Extension de navigateur malveillante | — | Une extension ayant accès à la page peut lire le champ. Humely ne peut pas l'empêcher |
| XSS | CSP, échappement React, pas de `dangerouslySetInnerHTML` dans le module, dépendances auditées | `'unsafe-inline'` pour les scripts d'amorçage |
| Observateur réseau | HTTPS ; seul un préfixe de 5 caractères circule ; padding | Un observateur voit qu'une vérification a lieu |
| Journaux serveur / analytics | Rien de sensible n'est envoyé ; vocabulaire fermé | — |
| Session replay | Absent ; attributs de masquage ; à désactiver si ajouté | — |
| Compromission du serveur Humely | Il ne détient aucun mot de passe, hash ni préfixe | Il détient des compteurs agrégés anonymes |
| Compromission / falsification de HIBP | Le préfixe seul ne permet pas de retrouver le mot de passe ; un faux « non compromis » reste possible | Aucun outil ne garantit qu'un mot de passe est sûr (rappelé à l'utilisateur) |
| Mémoire du navigateur | Le champ est vidé à « Effacer » et à `pagehide` ; le mot de passe n'est ni dans l'état React ni dans un résultat | JavaScript ne permet pas d'effacer la mémoire de façon garantie |

## Ne pas confondre
Les mots de passe de **connexion à Humely** relèvent du système d'authentification (hachage adaptatif côté serveur). Password Health est une analyse **volontaire et locale**, sans aucun lien avec ce stockage.

## Mesure de robustesse sur les pages de simulation (option, désactivée par défaut)
| Garantie | Comment elle est tenue |
|---|---|
| La valeur saisie n'est jamais envoyée | Le script ne transmet que `{level}` ; `POST /p/:token/strength` accepte uniquement un niveau parmi cinq (`forbidNonWhitelisted` : un champ `password`, `hash`, `length`… donne 400) |
| Aucun tiers contacté | Aucun appel HIBP depuis les pages de simulation ; `connect-src` = origine de l'API |
| Aucune persistance dans le navigateur | Test sur le script livré : pas de `localStorage`, `sessionStorage`, `indexedDB`, `document.cookie` |
| Anonyme par défaut | Mode anonyme : compteur par campagne ; le destinataire n'a qu'un marqueur « déjà mesuré » sans niveau ; répartition masquée sous 5 mesures |
| Mode identifié : contrôlé | Second réglage explicite (désactivé par défaut) ; seul un niveau parmi cinq est rattaché à la personne ; lecture réservée à `reports.individual.view` ; effacé avec la personne (RGPD) et supprimé pour tous en quittant le mode ; réglage tracé dans l'audit (`PASSWORD_HEALTH_SETTINGS_CHANGED`) |
| La simulation n'est pas dégradée | Attente bornée (2 s), échec silencieux, la soumission simulée se poursuit toujours |
| Surface de script minimale | Un seul script, fixe, de l'origine de l'API, seulement si l'option est active et la page a un champ mot de passe ; pas de `unsafe-inline`/`eval` |
| Pas d'oracle | Même réponse 204 pour jeton inconnu, option désactivée ou mesure déjà comptée ; limite de 60 requêtes/min/IP |

Limites : une extension malveillante ou un script tiers injecté dans la page pourrait lire le champ (la CSP le limite) ; en mode identifié l'organisation apprend le niveau (un sur cinq) d'une personne donnée — donnée personnelle et sensible, car la valeur saisie peut être un vrai mot de passe : à utiliser pour accompagner, jamais pour sanctionner, avec l'information des personnes et des représentants exigée par les règles applicables. Jamais une valeur.
