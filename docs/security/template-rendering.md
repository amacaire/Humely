# Sécurité du moteur de rendu des templates — modèle de menace

Complète [`docs/architecture/template-rendering.md`](../architecture/template-rendering.md). Couvre
la surface ajoutée par le support d'un `<style>` pasté et l'inlining CSS pour l'e-mail.

## Ce qui a changé dans le modèle de menace

Avant cette correction, `<style>` était simplement absent de la liste de balises autorisées — aucune
CSS arbitraire ne pouvait jamais atteindre un template stocké côté tenant. Le supporter exige une
garantie de sécurité **spécifique au contenu d'un `<style>`**, puisque `sanitize-html` ne le parse
jamais comme du CSS (il le traite comme du texte opaque, comme `<script>`) : l'allowlist de
propriétés (`allowedStyles`) qui protège un attribut `style="…"` ailleurs dans le document **ne
s'applique pas** à un bloc `<style>`.

## La garantie : liste noire, pas liste blanche, mais complète

`assertNoDangerousCss` (`api/src/common/html-sanitizer.ts`) rejette (400, avant tout stockage) tout
bloc `<style>` contenant :

- `@import` — chargerait une feuille de style externe ;
- `expression(` — exécution CSS historique (vieux Internet Explorer) ;
- `-moz-binding` — liait un XBL externe (ancien Firefox) ;
- `javascript:` — au cas où une propriété l'accepterait dans un moteur non standard ;
- `<script` — au cas où un bloc `<style>` mal formé contiendrait une balise imbriquée ;
- **`url(`** — la vraie protection pour ce contenu. Contrairement à `library/imported/` (dont les
  assets sont ré-hébergés sous `/imported-templates/assets/…` et dont l'allowlist de style restreint
  `background-image`/`background` à ce chemin précis), un template tenant n'a **aucun** pipeline de
  ré-hébergement — refuser `url()` entièrement dans un `<style>` pasté par un tenant retire toute
  possibilité de `background-image`/`@font-face`/`cursor` pointant vers un hôte tiers, donc tout canal
  de tracking ou d'exfiltration invisible par CSS.

Vérifié par 4 tests dans `testEmailCssCompilationAndTemplateImmutability` (`api/test/smoke.mjs`) :
`url()`, `@import url()`, `javascript:`, `expression()` — chacun rejeté (400) à la création d'un
template e-mail, d'un template landing, et sur l'endpoint de brouillon non enregistré
(`POST /templates/preview`).

## L'inlining CSS lui-même ne fait aucune requête réseau

`common/template-compiler/css-inliner.ts` appelle uniquement `juice(html)` — jamais
`juiceResources`/`juiceURL`, les seules fonctions de la librairie qui résolvent une URL. Ce n'est pas
une option désactivée : la fonction qui ferait une requête réseau n'est simplement jamais importée.
Un `@import url(http://hôte-interne/…)` qui aurait échappé à `assertNoDangerousCss` (il ne le peut
pas — `@import` est explicitement bloqué) n'aurait de toute façon rien à atteindre : rien ici ne
résout jamais une URL.

## `templateKind` : pourquoi un champ requis, pas une valeur par défaut

`PreviewController` (contenu brouillon, non enregistré) doit savoir s'il compile pour l'e-mail
(inlining) ou pour une landing page (`<style>` conservé tel quel, car servi dans un vrai navigateur).
Un défaut implicite aurait été un pari silencieux sur l'intention de l'appelant ; le champ est donc
`@IsIn(['EMAIL','LANDING_PAGE'])` sans `@IsOptional()` — une requête qui l'omet reçoit 400, jamais un
rendu deviné. Les neuf appels front-end existants ont tous été mis à jour en conséquence (voir le
rapport de session pour la liste).

## Éditeur visuel : `body` n'est jamais accepté du client

Pour un template `editorMode: VISUAL`, le DTO rend `body` optionnel (`@ValidateIf`) et `blocks`
obligatoire — mais même si un appelant envoie quand même un `body`, il est **silencieusement ignoré** :
`EmailTemplatesService.sanitizeBody`/`PageTemplatesService.sanitizeBody` ne le lisent jamais dans la
branche VISUAL, `body` est systématiquement recalculé depuis `blocks` par le renderer serveur. Testé
explicitement (`testVisualBlockEditor`) : un `body` contenant `<script>alert(1)</script>` envoyé aux
côtés d'un `blocks` légitime n'apparaît jamais dans le template créé.

`block-schema.ts` est la vraie frontière de sécurité pour le contenu généré par l'éditeur — pas une
validation de forme seulement : `href`/`src` sont restreints à `https://`, `#` ou `{{variable}}`
(rejet, jamais de suppression silencieuse, d'un `javascript:` ou `data:`), les couleurs à un format
CSS sûr, les tailles à des bornes numériques, les types de blocs à une liste fermée, et une
`COLUMNS` ne peut pas en contenir une autre (empêche un document pathologiquement imbriqué). Couvert
par 30 tests Jest dédiés (`block-schema.spec.ts`) et par la suite HTTP (URL dangereuse, type de bloc
inconnu, `blocks` manquant en mode VISUAL → 400 dans les trois cas).

**Surfaces de validation ajoutées avec la v2 de l'éditeur** (même principe : échec fermé, jamais de
valeur dangereuse propagée silencieusement) :

- `ContainerStyle.backgroundColor` (fond par bloc) passe par le même `SAFE_COLOR` que les couleurs
  existantes ; une valeur invalide retombe sur `null` (transparent), elle n'est jamais recopiée telle
  quelle dans le CSS généré — testé explicitement (`testVisualBlockEditorV2`).
- `SocialBlock.props.links[].url` passe par le même `checkUrl` que `ButtonBlock.props.href` — un
  `javascript:` sur un lien de réseau social est rejeté (400) exactement comme sur un bouton ; borné à
  `MAX_SOCIAL_LINKS = 6` et à une plateforme dans une liste fermée (`SOCIAL_PLATFORMS`).
- `ColumnsBlock.props.widths` est numérique et borné (tolérance de somme 95–105, sinon repli sur un
  partage égal) — aucune valeur ne peut produire un CSS `flex-basis`/`width` hors de tout contrôle.
- Aucune de ces surfaces n'introduit de nouvelle voie d'accès réseau ou de nouveau point d'écriture
  fichier ; toutes restent dans le même modèle « JSON validé → HTML/CSS généré par le renderer serveur
  → re-sanitizé par `sanitizeTemplateHtmlAllowingStyle` ».

## Immutabilité des campagnes : ce que ça protège, et ce que ça ne protège pas

`emailTemplateSnapshot`/`landingPageTemplateSnapshot` (voir le doc d'architecture) empêchent qu'éditer
un template après la création d'une campagne change silencieusement ce qui est envoyé ou affiché —
un problème de **cohérence**, pas directement un problème d'IDOR/BOLA (le snapshot est une copie des
données déjà accessibles au créateur au moment de la création, pas un nouveau chemin d'accès).
Couvert par `testEmailCssCompilationAndTemplateImmutability` : création → snapshot posé → édition du
template source → `GET /campaigns/:id` confirme le snapshot inchangé → lancement réel → la page
réellement servie (`/t/:token` → `/p/:token`) montre le contenu figé, pas l'édition.

## Ce qui n'a pas été affaibli

- `sanitizeTemplateHtml` (fonction stricte d'origine, sans `<style>`) : toujours utilisée telle quelle
  partout où elle l'était déjà.
- `sanitizeImportedTemplateHtml` (contenu `library/imported/`, revu par un développeur) : inchangée.
- Isolation multi-tenant des templates (`organizationId`, `PermissionsGuard`) : non touchée par cette
  correction — `testEmailCssCompilationAndTemplateImmutability` teste la nouvelle surface
  (compilation, sécurité du `<style>`, immutabilité), les tests déjà existants
  (`testTemplateIsolationAndRbac`, `testEmailTemplateIsolationSymmetry`, `testMultiTenantSecurityMatrix`)
  continuent de couvrir l'isolation classique et restent verts.
- Aucune nouvelle route publique non authentifiée.

## Risques résiduels

- **Pas de scan anti-abus du volume de CSS** : un `<style>` très volumineux (des milliers de règles)
  ralentirait juice, sans limite de taille dédiée au-delà de la limite générale de taille de requête
  déjà en place pour tous les endpoints. Un DoS applicatif reste théoriquement possible via un corps
  très volumineux — pas spécifique à cette fonctionnalité, non traité ici.
- **Pas de golden-file/snapshot testing du rendu compilé** (voir §82 de la demande initiale) — les
  tests actuels vérifient des propriétés (contient/ne contient pas), pas une comparaison de sortie
  complète figée. Une régression subtile de juice (mise à jour de version) ne serait détectée que si
  elle casse l'une des assertions ciblées.
