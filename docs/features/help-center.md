# Centre d'aide (`/help`)

Documentation produit destinée aux membres d'une organisation (OWNER, ADMIN, ANALYST, rôles personnalisés). Les articles sont stockés dans `knowledge_base_articles` avec l'audience `ADMIN` et sans organisation (`organization_id` null). Aucune permission n'est requise : il suffit d'être connecté. La bibliothèque employés (`/learn/:orgSlug`, audience `EMPLOYEE`) est un autre contenu.

## Contenu versionné

- **Source de vérité : le dépôt.** Les articles sont dans `api/src/knowledge-base/help-center/content.ts` (`slug`, catégorie, ordre, titre, résumé, corps HTML). Modifier un article signifie modifier ce fichier, le faire relire et le déployer avec le produit qu'il décrit.
- **Publication au démarrage** (`HelpCenterSyncService`) : à chaque boot, l'API calcule ce qui diffère (`sync-plan.ts`, module pur) et ne réécrit que les articles modifiés. Un article inchangé garde sa date « Mis à jour le ». Le log annonce `Help centre ready (17 articles, N created/updated/retired).` : au redémarrage sans changement, N = 0.
- **Retrait** : un article retiré de `content.ts` est désactivé, jamais supprimé, si bien que ses retours (« utile ? ») sont conservés.
- **Adoption** : les articles écrits à la main avant le versionnement sont repris par leur ancien titre (`LEGACY_TITLES`). Ils gardent leur id, donc leurs anciens liens et leurs retours.
- **Verrouillage** : un article qui a un `slug` est « Géré dans le dépôt ». L'API refuse de le modifier ou de le supprimer (409), et l'admin plateforme (`/admin/knowledge-base`) l'affiche en lecture seule. Un article sans slug, créé dans l'admin pour un besoin ponctuel, reste modifiable.
- **Catégories : liste fermée**, dans l'ordre d'affichage : Prise en main, Campagnes, Formations, Risque humain, Rapports, Cyber League, Organisation, Compte & sécurité.
  - Elle est définie dans `help-center/categories.ts`, avec une copie côté web dans `web/src/lib/help-categories.ts` ; un test de parité vérifie qu'elles sont identiques.
  - L'API rejette toute autre catégorie pour l'audience `ADMIN` (400).
- **Tests** (`help-center.spec.ts`) : slugs uniques et URL-safe, catégories connues, liens internes `/help/<slug>` résolus, ordre de « Prise en main », plan de synchronisation (création, mise à jour, adoption, retrait, comparaison du corps *après* nettoyage). Côté web, `help-links.test.ts` vérifie que **chaque lien d'un article vers un écran de l'app correspond à une page existante** (`web/src/app/**/page.tsx`).
- **Données de test** : le smoke test enregistre les articles globaux qu'il crée et les supprime dans son nettoyage final, même s'il plante en cours de route. C'est ainsi que 61 « Global help » s'étaient accumulés dans le centre d'aide partagé.

### Rédiger un article

- Vérifier chaque phrase sur l'écran et dans le code : un libellé cité doit être celui que l'interface affiche, et un chiffre (seuil, délai, fréquence) celui du code. Les sources utilisées pour les articles actuels sont citées ci-dessous.
- Un article par tâche, de 3 à 6 sections `<h2>` (le sommaire apparaît dès 3), avec les prérequis, les étapes, ce qui se passe ensuite, et les limites.
- La FAQ du site public (`web/src/lib/faq.ts`) s'adresse aux prospects. Le centre d'aide ne la duplique pas.

### Sommaire du contenu (17 articles)

| Catégorie | Articles (slug) | Sources vérifiées |
|---|---|---|
| Prise en main | `demarrer-avec-humely`, `configurer-serveur-envoi`, `importer-collaborateurs`, `premiere-campagne`, `bouton-signaler` | pages SMTP, import, assistant de campagne, bouton Signaler |
| Campagnes | `delivrabilite-simulations`, `niveaux-difficulte`, `automatisations-et-programmes` | `campaigns/email.service.ts` (expéditeur et en-tête `X-PhishAware-Report-Token`), `onboarding/email-domains.service.ts` (le TXT ne prouve que la propriété du domaine), `awareness-programs/program-decision.service.ts` (Facile au départ, au moins 5 destinataires, recul à 40 % de clics, progression sur 3 campagnes, retest à 14 jours), `training-selection.ts` (seuil de 50 %, 3 tentatives) |
| Formations | `assigner-formation`, `creer-cours-studio` | `training/engine/settings.ts` (rappels tous les 1, 3, 7, 14 ou 30 jours ; ancienneté de 7 jours), `training/course-content.ts` (contrôles bloquants à la publication) |
| Risque humain | `lire-risque-humain` | moteur de risque, seuil de confidentialité |
| Rapports | `lire-tableau-de-bord`, `envoi-automatique-rapports` | `campaigns/awareness-score.ts`, `reports/measurement.ts`, `docs/features/dashboard.md` |
| Cyber League | `activer-cyber-league` | `gamification/engine/settings.ts` |
| Organisation | `roles-et-permissions`, `donnees-et-rgpd` | `auth/permissions.ts`, `organization-deletion.service.ts` (30 jours), fiche employé (effacement RGPD) |
| Compte & sécurité | `securiser-compte` | MFA, `password-reset.service.ts` (30 min, usage unique) |

## Pages

- **Accueil** : un sommaire de **tous** les guides, groupés par thème dans l'ordre fixe (colonnes CSS, de 1 à 3 selon la largeur).
  - « Prise en main » arrive en premier : sa vue d'ensemble, puis ses 4 étapes numérotées de 1 à 4, comme dans l'article de démarrage.
  - Chaque thème a une ancre (`/help#theme-…`), cible du fil d'Ariane des articles.
  - Ce sommaire remplace les cartes de catégorie, qui imposaient un clic de plus pour atteindre, souvent, un seul article, ainsi que le grand bloc « Par où commencer ? ».
  - Un seul bouton « Contacter l'équipe », en en-tête.
- **Recherche** (côté client, `web/src/lib/help-search.ts`) :
  - elle porte sur le titre, le résumé et le corps, sans tenir compte des accents ni de la casse ;
  - chaque mot saisi doit être trouvé ;
  - la requête est gardée dans l'URL (`?q=`, via `history.replaceState`, que Next synchronise avec `useSearchParams`) : le bouton Retour depuis un article retrouve les résultats, et un lien `/help?q=…` ouvre directement une recherche ;
  - Entrée ouvre le premier résultat ; les mots trouvés sont surlignés (`highlightSegments`, texte brut, jamais de HTML) ; les extraits sont cités tels qu'écrits (apostrophes, accents) et coupés sur une fin de mot ;
  - classement par poids (titre 6, résumé 3, corps 1), plus un bonus pour l'expression exacte d'une requête de plusieurs mots (titre 24, résumé 12, corps 8), avec un extrait autour de l'expression ou du premier mot trouvé ;
  - le nombre de résultats est annoncé aux lecteurs d'écran (`aria-live`) ;
  - sans résultat, « Poser la question à l'équipe Humely » ouvre le formulaire pré-rempli avec « Je cherche : … ».
  - Le paramètre `search` de l'API a été supprimé : la liste complète (17 articles) est déjà chargée.
- **Article** (`/help/<slug>`, ou `/help/<uuid>` pour un article sans slug) :
  - fil d'Ariane « Centre d'aide / Thème » ;
  - « Mis à jour le … · N min de lecture » ;
  - « Sur cette page » à partir de 3 sections `<h2>`, sur grand écran seulement (sur téléphone, les sections se suivent en quelques défilements) ;
  - en pied d'article, « Cet article vous a-t-il aidé ? » et « Poser une question à l'équipe », réunis ;
  - « Dans la même catégorie » en simple liste.
  - Titre d'onglet : `<titre> · Centre d'aide Humely`, via `useDocumentTitle`, qui le réapplique si les métadonnées de Next, chargées en streaming, l'écrasent ; titre par défaut dans `help/layout.tsx`.
- **Identifiant invalide ou inconnu** : 404 « Article introuvable », avec des liens vers l'accueil de l'aide et vers le support. Avant, un identifiant non-UUID provoquait une 500.

## API (`/api/v1/help-center`, JWT requis)

| Route | Rôle |
|---|---|
| `GET /` | Articles publiés, dans l'ordre de lecture (rang de catégorie, ordre, titre). Aucun champ interne (organisation, auteur, audience). |
| `GET /:idOrSlug` | Un article, avec `updatedAt` et `myFeedback` (`true`, `false` ou `null`). 404 si l'identifiant est mal formé ou inconnu. |
| `POST /:idOrSlug/feedback` | `{ helpful: boolean }`. Une réponse par personne et par article, modifiable (upsert dans `help_article_feedback`). |
| `POST /support` | `{ message (10 à 4000 caractères), article? }`, limité à 5 requêtes par minute. Nom, e-mail et organisation sont lus depuis la session, jamais depuis le corps de la requête. Le message est enregistré comme demande de contact `support` et apparaît dans `/admin/contacts` (« Support client »), préfixé par l'article d'origine. |

Les totaux de retours (`feedback: { helpful, notHelpful }`) sont renvoyés par `GET /admin/knowledge-base` pour les articles du centre d'aide.

## Liens contextuels

Le composant `HelpLink` (« Guide : … ») renvoie vers l'article qui explique l'écran où il se trouve :

| Écran | Article |
|---|---|
| `/settings/smtp` | `configurer-serveur-envoi` |
| `/employees/import` | `importer-collaborateurs` |
| `/settings/report-button` | `bouton-signaler` |
| `/reports/archive` | `envoi-automatique-rapports` |
| `/risk` | `lire-risque-humain` |
| `/settings/gamification` | `activer-cyber-league` |
| `/settings/training` | `assigner-formation` |
| `/settings/account/security` | `securiser-compte` |
| `/settings/organization/users` et l'onglet Rôles | `roles-et-permissions` |
| `/settings/organization/data` | `donnees-et-rgpd` |
| `/settings/organization/domains` | `delivrabilite-simulations` |
| `/dashboard` | `lire-tableau-de-bord` |
| `/automatisation` et `/programs` | `automatisations-et-programmes` |
| `/formations/mes-cours` | `creer-cours-studio` |

`web/src/components/help/help-links.test.ts` vérifie que chaque slug utilisé existe dans `content.ts`. Renommer ou retirer un article sans mettre à jour l'écran qui y renvoie fait échouer ce test.

## Sécurité du contenu

- **Sanitiseur « documentation »** (`api/src/knowledge-base/article-html.ts`), distinct de celui des modèles de phishing (`common/html-sanitizer.ts`), qui doit conserver formulaires, champs et images distantes pour les pages de simulation.
  - Il couvre les deux audiences : le centre d'aide (rédigé par Humely) **et la bibliothèque employés** (rédigée par les admins de chaque organisation et publiée sur la page publique `/learn/:orgSlug`).
  - Balises autorisées : titres h2 à h4 (un `<h1>` devient `<h2>`), paragraphes, listes, emphase, `code`/`pre`, `blockquote`, `sup`/`sub` et liens.
  - Tout le reste est retiré : `form`, `input`, `button`, `img`, `iframe`, `script`, `style`, ainsi que les attributs `style`, `class`, `id` et `on*`.
  - Liens : `http`, `https`, `mailto` et chemins relatifs uniquement ; ni `javascript:`, ni `data:`, ni `//domaine`. Un lien externe reçoit `target="_blank" rel="noopener noreferrer"`, un lien interne reste dans l'onglet.
  - Appliqué **à l'écriture et à la lecture** : les articles stockés avant ce sanitiseur sont servis aussi proprement que les nouveaux, sans migration de données. La synchronisation compare les corps après ce même nettoyage.
- **Identifiants** : un id d'article qui n'est pas un UUID renvoie 404 sur toutes les routes (centre d'aide, bibliothèque, page publique, admin), jamais 500.
- **Tests** :
  - `web/src/lib/article-html.test.ts` : formulaire, image distante, script, schémas dangereux, liens externes, et les 17 articles du dépôt qui passent intacts. Il est côté Vitest, parce que Jest (api) ne charge pas les dépendances ESM de `sanitize-html`.
  - Smoke `testKnowledgeBase` : un article d'organisation hostile est nettoyé, à la création comme sur la page publique, et les ids malformés renvoient 404.

## Volume et performance

La liste `GET /help-center` renvoie le corps de chaque article : la recherche plein texte se fait dans le navigateur. Elle pèse 44 Ko pour 17 articles (l'API ne compresse pas ses réponses ; à faire au niveau du reverse proxy). C'est acceptable à ce volume. **Seuil** : au-delà de 250 Ko, le smoke test échoue. Il faudra alors chercher côté serveur (Postgres, `unaccent` et index plein texte) et ne plus envoyer les corps dans la liste.

## Tests de rendu et mobile

- `web/src/app/(app)/help/help-render.test.ts` rend l'accueil et une page article en HTML, à partir de données en cache (React Query) et sans navigateur :
  - parcours « Par où commencer ? » ;
  - ordre des catégories ;
  - absence de « Derniers articles » ;
  - contact ;
  - zone `aria-live` et libellé de la recherche ;
  - date « Mis à jour le », sommaire et ancres, question « utile ? ».
- **Mobile** : un balayage à 320, 360, 375, 390 et 414 px de tous les écrans (accueil, recherche, résultats vides, catégorie, dialogue de support, chaque article, 404) n'a mesuré aucun débordement horizontal.
  - Le débordement observé pendant l'audit venait des grilles sans `grid-cols-1` : une piste `auto` s'élargit jusqu'au contenu, et le `truncate` des liens « Dans la même catégorie » devenait inopérant.
  - Les grilles du centre d'aide déclarent désormais `grid-cols-1` (soit `minmax(0, 1fr)`), et les longs `<code>` passent à la ligne.
