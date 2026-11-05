# Humely Course Studio (P0)

Complète [`docs/features/training-library.md`](../features/training-library.md). La bibliothèque existait déjà ;
cette tâche construit le studio derrière `/formations/[trainingId]/edit`, qui n'était qu'un placeholder.

## Principe directeur

Le cahier des charges de départ décrivait un LMS complet (hotspot, mise en situation avec branchement,
gestionnaire d'assets avec upload, blocs réutilisables, modèles de formation, assistant IA, certification,
adaptive learning, lecteur employé, reporting) tout en demandant explicitement de ne pas tout construire :
« Ne construis pas le plus gros Course Builder possible ». Ce document livre **exactement le P0** que ce
cahier des charges définissait lui-même (§78) : éditeur de sections/diapositives, blocs texte/image/vidéo,
QCM (choix unique/multiple, vrai-faux) avec feedback, aperçu, sauvegarde automatique, undo/redo, duplication,
réorganisation, publication, versioning, validation, responsive, multi-tenant, RBAC.

## Décision d'architecture : une diapositive = titre + texte enrichi (style usecure/uLearn)

La v1 imposait six layouts nommés par diapositive (titre+texte, titre+image, deux colonnes, etc.). À l'usage,
retour explicite : trop proche d'un système de blocs, pas assez proche des éditeurs du marché (uLearn,
usecure) qu'il devait imiter. Décision (confirmée explicitement, en excluant volontairement les autres
types de contenu de ce changement — Question/Point clé/Conseil sécurité/Checklist/Résumé restent inchangés,
ce ne sont pas des « diapositives ») : **une diapositive n'a plus de layout du tout**, seulement un titre et
un champ de texte enrichi (gras/italique/souligné, titres, citation, listes, lien, image).

```ts
CourseDocument { version: 1; objectives: string[]; sections: CourseSection[] }
CourseSection  { id; title; items: CourseItem[] }                       // l'ordre du tableau EST l'ordre
CourseItem =
  | { type: 'SLIDE'; title: string; content: string }                  // content = HTML enrichi assaini
  | { type: 'KEY_POINT'; title; body }                                 // (texte brut, inchangé)
  | { type: 'SECURITY_TIP'; title; body }
  | { type: 'CHECKLIST'; title; items: string[] }
  | { type: 'SUMMARY'; title; points: string[] }
  | { type: 'QUESTION'; kind: 'SINGLE'|'MULTIPLE'|'TRUE_FALSE'; prompt; description; options; correctOptionIds;
      explanationCorrect; explanationIncorrect }
```

`SLIDE.content` est la seule exception à la règle « texte toujours brut » du reste du studio : c'est du HTML,
saisi via un éditeur WYSIWYG maison (`RichTextEditor.tsx`, basé sur `document.execCommand` — API dépréciée
mais toujours fonctionnelle ; choix délibéré pour ne pas ajouter de dépendance de texte riche au dépôt) et
systématiquement assaini avant stockage. Deux couches, jamais confondues :

- **Serveur, seule autorité** : `api/src/training/rich-text.ts` (`sanitizeSlideContent`, via `sanitize-html`)
  — liste blanche stricte (`p, br, b, strong, i, em, u, h2, h3, blockquote, ol, ul, li, a, img`), attributs
  limités (`a[href]`, `img[src,alt]`), `href`/`src` uniquement `https`/`mailto`. Appelé une seule fois, dans
  `TrainingService.updateContent()` (`sanitizeCourseDocument`, jamais dans `course-content.ts` — voir
  « Pourquoi la validation et l'assainissement sont dans deux fichiers différents » plus bas). C'est le seul
  résultat qui est jamais persisté ou servi à un autre lecteur.
- **Client, défense en profondeur, uniquement pour l'aperçu du studio lui-même** :
  `web/src/lib/sanitize-rich-text.ts` (`sanitizeRichTextForDisplay`) — même liste blanche, réimplémentée à
  la main avec `DOMParser` (aucune dépendance ajoutée côté web non plus). Utilisé uniquement par
  `CourseItemView`/`SlideView` avant un `dangerouslySetInnerHTML`, pour fermer une fenêtre de risque étroite
  mais réelle : entre une frappe/un collage dans l'éditeur et le prochain autosave réussi, le contenu affiché
  dans l'aperçu du studio n'est pas encore passé par le serveur ; sans cette passe, un `<script>` collé
  depuis une page web s'exécuterait dans la session de l'auteur lui-même au moment d'ouvrir « Prévisualiser ».

Image : uniquement une URL **https** (même règle qu'ailleurs dans le studio). Pas de vidéo dans le texte
enrichi (le parseur d'URL vidéo et son type `VideoSource` de la v1 layout ont été supprimés avec elle).

Validateur pur et testable, inchangé dans son principe : `api/src/training/course-content.ts`
(`validateCourseDocument`) ne fait **aucun** assainissement — il vérifie seulement que `content` est bien une
chaîne dans les bornes de longueur (`MAX_SLIDE_CONTENT_LENGTH = 20 000`). `course-content.spec.ts` le prouve
explicitement : un `<script>` survit intact à travers `validateCourseDocument` (test dédié), preuve que la
séparation des responsabilités est réelle, pas seulement documentée. Un mirroir client existe dans
`web/src/lib/course-content.ts` (mêmes types, fabrique `createSlide()`) — dupliqué à la main comme le reste
de ce dépôt, pour un retour instantané dans l'interface, jamais la source de vérité.

### Pourquoi la validation et l'assainissement sont dans deux fichiers différents

`sanitize-html` (et sa dépendance `htmlparser2`) est un paquet ESM que Jest (configuré en `ts-jest`,
CommonJS) ne peut pas importer directement — tout fichier qui l'importe, même transitivement, fait échouer
**tous** les tests Jest de sa chaîne d'imports. C'est déjà le cas pour `common/html-sanitizer.ts` (aucun
test Jest, testé uniquement via `test/smoke.mjs`). Convention du dépôt, réappliquée ici : `course-content.ts`
reste un module pur, testable, sans aucune dépendance à `sanitize-html` ; l'assainissement a lieu une couche
plus haut, dans le service NestJS, jamais dans le validateur.

## Formations Humely : le même studio, côté administration (`/admin/formations`)

Les administrateurs du SaaS (`isPlatformAdmin`) créent le **catalogue Humely** avec **exactement le même éditeur** que les organisations : `/admin` → « Formations Humely » → liste (`/admin/formations`), création (`/admin/formations/create`), studio (`/admin/formations/:id/edit`), aperçu plein écran (`/admin/formations/:id/preview`).

**Une seule implémentation, deux catalogues.** Le studio, le formulaire de création et l'aperçu sont des composants partagés (`Studio`, `StudioPage`, `CreateTrainingForm`, `CoursePreview`) paramétrés par un `TrainingScopeConfig` (`web/src/lib/training-scope.ts` : racine d'API, URLs, clé de cache, textes). Les routes `/formations/create`, `/formations/:id/edit` et `/formations/:id/preview` ne sont plus que de fines enveloppes ; aucune branche « admin / non admin » dans l'éditeur.

**Backend** : `TrainingService` et `TrainingRepository` travaillent sur un *propriétaire* (`string | null`, `null` = Humely) : `createDraft`, `updateMetadata`, `archive`, `getContent`, `updateContent`, `listVersions`, `publish`… sont **les mêmes méthodes** (mêmes validations, assainissement, verrou de révision, versioning, publication atomique). Seul `AdminTrainingsController` (`/api/v1/admin/trainings`, `JwtAuthGuard` + `PlatformAdminGuard`, audit `PLATFORM_TRAINING_*`) décide du propriétaire `null` ; il n'accepte aucun `organizationId`/`scope`/`status` dans le corps (400) et ne peut atteindre que des cours `PLATFORM` : le cours d'une organisation y est un 404. Aucune migration : le schéma prévoyait déjà `scope = PLATFORM` (`organization_id` NULL) et `training_versions.organization_id` nullable.

**Publication = visible par tous les tenants.** La visibilité est portée par `scope = PLATFORM` + `status = PUBLISHED` (règle `visibleTo`) : dès que l'admin publie, le cours apparaît dans la « Bibliothèque de cours » de **toutes** les organisations, sans copie ; un brouillon reste invisible (liste, détail par id, contenu publié : 404). Republier crée une nouvelle version ; ce que les tenants voient/jouent ne change qu'à la publication suivante. Archiver le retire de toutes les bibliothèques sans casser les assignations existantes.

**Ce que peut faire un tenant d'un cours Humely publié** : le voir, **l'assigner** à ses collaborateurs (lien personnel, score, rapports : tout reste par organisation, la version publiée est figée à l'assignation) et en voir un **aperçu** (`GET /trainings/:id/published-content`, bouton « Aperçu du cours »). Il ne peut ni le modifier, ni lire son brouillon, ni le publier, ni l'archiver (403). Les 6 cours Humely historiques (créés avant le studio, sans version publiée) restent en lecture seule et non assignables ; l'admin les voit dans sa liste, marqués « Contenu historique ».

**Tests** : `smoke.mjs` → `testPlatformCourses` (accès staff uniquement, propriétaire décidé par le serveur, brouillon invisible des tenants, même validation/verrou, publication → visible dans les organisations A et B, tenants en 403 sur toute écriture, brouillon suivant sans effet sur la version publiée, assignation + lecture par le collaborateur, isolation des assignations, archivage).

## Versioning et publication

Reprend **exactement** le mécanisme déjà éprouvé pour les scénarios
(`scenarios.publishedVersionId` → `scenario_versions`, voir `docs/architecture` si besoin) : une ligne
`PUBLISHED` n'est plus jamais modifiée, appliqué en code, pas seulement par convention.

- `training_versions` (posée lors de la tâche précédente, inutilisée jusqu'ici) porte maintenant `state`
  (`DRAFT`/`PUBLISHED`/`ARCHIVED`), `content` (le `CourseDocument`), et `revision` (verrou optimiste).
- Un index unique partiel `(training_id) WHERE state = 'DRAFT'` garantit **au plus un brouillon en vol**
  par formation — au niveau de la base, pas seulement de l'application.
- `training_modules` gagne `published_version_id`/`draft_version_id` (mêmes colonnes que `scenarios`).
- `createDraft()` crée maintenant la version 1 (brouillon vide) dans la **même transaction** que la
  formation elle-même : une formation n'existe jamais un instant sans brouillon à éditer.
- **Publier** : valide (bloquant uniquement si le contenu est réellement vide), la version courante
  passe `DRAFT → PUBLISHED`, l'ancienne `PUBLISHED` (s'il y en avait une) passe `ARCHIVED`, et une
  nouvelle version `DRAFT` (copie du contenu publié) est créée **immédiatement** dans la même
  transaction. Il existe donc toujours un brouillon éditable, et **aucune route n'écrit jamais sur une
  ligne `PUBLISHED`** — vérifié par les tests, pas seulement affirmé.

### Verrou optimiste (autosave)

`PATCH /trainings/:id/content` exige la `revision` que le client a chargée en dernier ; en cas
d'écart (édition concurrente dans un autre onglet, ou republication entre-temps), la requête est
refusée (409) plutôt que d'écraser silencieusement une modification plus récente. Le studio affiche
alors un bandeau « Modifié ailleurs » et arrête d'autosauvegarder jusqu'au rechargement de la page —
il ne retente jamais en boucle contre un état déjà en conflit.

## API (`/api/v1/trainings/:trainingId`, permissions déjà existantes)

| Route | Rôle |
|---|---|
| `GET /content` | Le document du brouillon courant + `revision`. |
| `PATCH /content` | Remplace le document du brouillon (`{revision, content}`) ; 409 si la révision est dépassée, 403 sur une formation Humely, 409 si la formation est archivée. |
| `POST /publish` | Valide et publie ; renvoie le nouveau statut et l'identifiant du nouveau brouillon. |
| `GET /versions` | Historique léger (id, numéro, état, dates) — pas de restauration en P0. |
| `GET /versions/:versionId` | Le contenu d'**une** version précise, y compris archivée — lecture seule ; ajouté spécifiquement pour pouvoir prouver (et tester en HTTP) que publier ne modifie jamais une version devenue immuable, sans quoi cette garantie n'aurait été vérifiable qu'en base. Aucune action de restauration n'existe encore derrière. |

`training.view` lit, `training.manage` écrit — aucune permission n'a été créée. Le tenant vient
toujours de la session (`TenantService`), jamais du corps de la requête.

## Frontend

`/formations/[trainingId]/edit` (remplace le placeholder) — trois colonnes, même structure et mêmes
classes responsives que l'éditeur de blocs de templates (`BlockEditor.tsx`, déjà éprouvé cette session).

### Deux modes plutôt que trois colonnes persistantes

La v1 gardait en permanence trois colonnes visibles (plan/canevas/propriétés) — plus proche d'un éditeur
de blocs que d'un outil de cours au sens uLearn/usecure. Retour explicite : « fait plutôt comme usecure ».
Décision (état/autosauvegarde/verrou de révision entièrement inchangés — seule la présentation change) :
un seul contenu plein écran, dans l'un de deux modes.

- **Mode liste** (`ContentList.tsx`, par défaut) : chaque section affiche ses contenus sous forme de
  grandes lignes numérotées **globalement sur toute la formation** (`flattenCourseItems`, aussi utilisé
  par l'aperçu), avec type, titre, identifiant, et une barre d'actions à quatre icônes (Modifier/Aperçu/
  Dupliquer/Supprimer) — inspirée de uLearn, avec la couleur de marque Humely plutôt que des icônes
  neutres. Réordonner un contenu à l'intérieur d'une section reste des chevrons haut/bas (pas de
  glisser-déposer à ce niveau — plus simple et déjà entièrement accessible au clavier) ; réordonner les
  sections entre elles reste `@dnd-kit`, comme avant. Le menu « + Ajouter du contenu » est maintenant un
  simple menu déroulant à plat (`AddContentMenu.tsx`), plus proche de la capture uLearn fournie que
  l'ancien menu groupé par catégories.
- **Mode focus** (quand un contenu est sélectionné) : `ItemFocusBar.tsx` en haut (« Retour au contenu du
  cours », Diapo précédente/suivante — sur la séquence globale, pas seulement la section — Aperçu,
  Dupliquer, Supprimer), puis le formulaire du contenu en dessous, plein écran. Pour une diapositive,
  `SlideEditor.tsx` (titre + `RichTextEditor.tsx`) ; `QuestionEditor`/`PedagogicalEditor` inchangés pour
  les autres types. Dans `QuestionEditor`, chaque réponse affiche maintenant explicitement une coche verte
  ou une croix rouge (jamais un état neutre) — plus proche de la lisibilité « bon/mauvais » de uLearn,
  tout en gardant le style Humely plutôt qu'un pouce littéral.
- **Réglages** (titre, catégorie, difficulté, durée, image de couverture, objectifs pédagogiques) : un
  onglet dédié dans une colonne n'a plus sa place une fois qu'il n'y a plus de colonne — devenu une
  fenêtre modale (`Modal.tsx`, déjà utilisé ailleurs dans l'app), ouverte depuis le mode liste.
- **Aperçu** : désormais un **onglet plein écran** (`/formations/[id]/preview`, hors du gabarit de l'application : en-tête avec logo et titre, bandeau « aperçu — aucune progression enregistrée » avec « Réinitialiser le cours », un contenu par écran, « Retourner en arrière » / « Suivant »). Le bouton enregistre d'abord les modifications en cours, puis l'onglet lit le brouillon enregistré ; `?start=N` ouvre directement sur un contenu précis. (Ancienne description de la fenêtre modale, remplacée : plein écran, Précédent/Suivant, barre de progression côté client, et
  peut maintenant s'ouvrir directement sur un contenu précis (`initialIndex`) plutôt que toujours depuis
  le début — utilisé par le bouton « Aperçu » du mode focus et par celui de chaque ligne en mode liste. Le
  rendu utilise `CourseItemView`, **le même composant qu'un futur lecteur employé réutiliserait** (§33 :
  jamais deux renderers qui peuvent diverger) — une question y est réellement interactive (répondre,
  voir le vrai texte de feedback), rien n'est envoyé au serveur.
- **Publier** (`PublishDialog`) : une checklist, jamais une note arbitraire (§46) — les points bloquants
  empêchent réellement de publier, les recommandations n'empêchent rien.
- **Sauvegarde automatique** : débouncée (~1,2 s, même coalescing que l'éditeur de templates),
  indicateur « Enregistré à HH:MM » / « Échec — Réessayer » / « Modifié ailleurs ». Une confirmation
  navigateur (`beforeunload`) prévient la perte de travail non sauvegardé à la fermeture de l'onglet.
- **Undo/redo** : local, côté client uniquement (`useDocumentHistory`, même hook que `BlockEditor`) —
  aucune version en base n'est créée par frappe.
- **Formation archivée** : reste consultable, mais un bandeau l'indique et toute tentative d'écriture
  est refusée par le serveur (409).

## Sécurité

- **XSS** : tous les champs sauf `SLIDE.content` sont du texte brut, jamais de HTML — testé explicitement
  avec `<script>alert(1)</script>`, `<img onerror=…>`, des URLs `javascript:`, qui ressortent inertes.
  `SLIDE.content` (texte enrichi) est la seule exception : assaini côté serveur (`sanitizeSlideContent`) —
  testé de bout en bout via smoke (`<script>`, `onclick=`, `javascript:` disparaissent réellement du
  contenu stocké et reservi, `<b>` et le texte survivent) — puis assaini une seconde fois côté client avant
  tout `dangerouslySetInnerHTML` dans l'aperçu du studio (défense en profondeur, voir plus haut).
- **Multi-tenant** : mêmes contrôles que le reste du module `training` (`findOwned`/`requireOwned`) sur
  `/content`, `/publish`, `/versions` — testé A↔B (lecture, écriture, publication, version précise).
- **RBAC** : un ANALYST lit le studio (contenu et historique) mais ne peut ni sauvegarder ni publier.
- **Immutabilité** : testée de bout en bout via `GET /versions/:versionId` — après une première
  publication puis une modification du nouveau brouillon, la version publiée est relue et son contenu
  est bit-à-bit celui qui a été publié, jamais celui du brouillon suivant.

## Tests

- `api/src/training/course-content.spec.ts` — structure, questions, XSS-inerte sur les champs texte brut,
  checklist de publication, **et** preuve explicite que `validateCourseDocument` n'assainit jamais
  `SLIDE.content` (un `<script>` y survit intact — c'est `TrainingService`, pas ce module, qui assainit).
- `api/test/smoke.mjs` → `testCourseStudio` — cycle complet, verrou de révision (409), isolation tenant,
  RBAC, formation Humely sans studio, publication bloquante sur contenu vide, deux cycles
  publish/republish avec vérification d'immutabilité à chaque fois, formation archivée, **et** une charge
  `<script>`/`onclick=` dans `SLIDE.content` confirmée neutralisée dans le contenu réellement stocké et
  reservi. Suite complète (`api/test/smoke.mjs`) : 858 tests, tous verts.
- `web/src/lib/course-content.test.ts` — fabriques, checklist côté client.
- `sanitize-rich-text.ts` n'a pas de test vitest (module navigateur uniquement, `DOMParser`/`document` —
  l'environnement vitest de ce paquet est `node`, sans DOM ; même convention que côté serveur). Vérifié
  autrement : reproduction exacte, via `jsdom` en script Node jetable, du HTML réel capturé dans un
  navigateur (`<div><ul><li>…` — artefact connu de `execCommand('insertUnorderedList')` sous Chromium) pour
  confirmer que la liste survit à l'assainissement (voir bug ci-dessous) et que les charges XSS usuelles
  restent neutralisées.
- Parcours navigateur réel (Playwright local) : création → section → diapositive (titre + texte enrichi,
  gras + liste à puces via la barre d'outils) → aperçu → autosauvegarde. Les autres types de contenu
  n'ont pas été retestés en navigateur dans ce changement (non modifiés).
- Refonte de l'interface (mode liste/focus, menu à plat, réglages en modale) : Playwright réel, y compris
  desktop **et** mobile (390 px) — création, ajout de section, menu « + Ajouter du contenu », diapositive
  en mode focus, retour au mode liste, ajout d'une question avec marquage bonne/mauvaise réponse, modale
  Réglages, aperçu. Navigateur lancé via l'image Docker officielle `mcr.microsoft.com/playwright` (le
  Chromium local de cet environnement n'a plus les bibliothèques système nécessaires et aucun accès root
  pour les réinstaller) contre le serveur `next start` de ce dépôt, `--network host`.

### Bug trouvé et corrigé pendant la vérification : liste perdue dans l'aperçu

`document.execCommand('insertUnorderedList')` fait envelopper la liste dans un `<div>` sous Chromium
(`<div><ul><li>…</li></ul></div>`) — un artefact normal de cette API. `sanitize-rich-text.ts` (couche
client) traitait une balise interdite comme celle-ci en la remplaçant par son `textContent` aplati,
perdant `<ul>/<li>` avec elle : l'aperçu du studio affichait « Premier pointSecond point » sans puces ni
saut de ligne, alors que le contenu réellement stocké côté serveur (assaini par `sanitize-html`, dont le
mode `discard` déballe une balise interdite sans jeter ses enfants autorisés) était correct. Corrigé pour
que `sanitize-rich-text.ts` fasse la même chose : assainir récursivement les enfants d'une balise interdite
puis les déplacer dans le parent, plutôt que les aplatir en texte. Reproduit et vérifié avec le HTML exact
capturé en navigateur avant et après le correctif (voir « Tests » ci-dessus) ; les charges XSS existantes
(`<script>`, `onerror=`, `javascript:`, balise interdite imbriquant un `<script>`) restent neutralisées
après ce changement.

## Ce qui n'est volontairement pas construit (P1/P2)

Blocs réutilisables inter-formations, modèles de formation Humely prêts à cloner, assistant IA
(l'emplacement n'a même pas été réservé dans l'interface pour ne rien promettre), adaptive learning et
objectifs pédagogiques reliés au Human Risk (les objectifs existent toujours comme simples chaînes, pas
comme codes structurés), vidéo dans une diapositive (supprimée avec les layouts — à réintroduire plus
tard si besoin, par exemple comme balise `<iframe>` dédiée et contrôlée, pas via le texte enrichi),
restauration d'une ancienne version depuis `GET /versions/:versionId` (lecture seule pour l'instant),
interception de la navigation interne (seule la fermeture d'onglet/rechargement est couverte par
`beforeunload` ; un clic sur un lien interne avec une sauvegarde en cours n'est pas bloqué — risque
limité, l'autosauvegarde est déclenchée 1,2 s après chaque modification).

**Construit depuis ce document, non mis à jour jusqu'ici** — à ne plus lister comme manquant :
- **Hotspot e-mail et enquête boîte mail** (types de contenu `EMAIL_HOTSPOT`/`INBOX_INVESTIGATION`,
  `course-content.ts`, avec leurs propres éditeurs `EmailHotspotEditor`/`InboxInvestigationEditor`) —
  bien distincts d'une diapositive, chacun avec ses propres règles de publication bloquantes. En mode
  `explore`, l'apprenant peut clore la recherche (« J'ai terminé : voir les indices manqués ») : les
  indices non trouvés s'affichent alors à part, avec leur explication.
- **Scénario à choix** (type `SCENARIO`, `ScenarioView`/`ScenarioEditor`) — une mise en situation en
  quelques étapes (e-mail, appel, message…), chaque choix ayant son retour et son issue : `continue`
  (étape suivante), `retry` (à revoir, nouvel essai), `fail` (conséquences, puis reprise à la même
  décision) ou `success` (fin réussie). Déterministe, non noté (le score reste celui des questions),
  il bloque « Suivant » jusqu'à l'issue réussie, comme l'enquête boîte mail. Règles bloquantes à la
  publication (mêmes messages côté Studio et API, `scenarioPublishIssues`) : au moins une étape, 2 à 4
  choix par étape, situation et question renseignées, aucun « continuer » sans étape cible, au moins une
  issue réussie. Premier usage : le cours « fraude au président et faux RIB »
  (`fraud-president-course.ts`, publié par `redesign-fraud-president-cli.ts`).
- **Upload de fichiers** : une vraie infrastructure existe pour l'image de couverture d'un cours
  (`api/src/training/course-image.ts` — décision par octets magiques, jamais extension/mimetype client,
  SVG refusé — stockage local sous `public/uploads/course-images`), exposée dans l'onglet Réglages du
  Studio. Reste vrai : pas d'upload à l'étape de création du cours (`CreateTrainingForm.tsx`, URL
  uniquement), ni pour une image insérée dans le texte enrichi d'une diapositive (toujours une URL https).
- **Certification** : un certificat PDF réel est généré à la volée (`certificate-pdf.service.ts`),
  téléchargeable par l'apprenant depuis `/cours/:token` et « Mon espace » — jamais depuis l'interface
  admin (`/formations`).
- **Lecteur employé et intégration `training_assignments`** (progression, score, reporting) : construits
  dans l'étape suivante, documentée dans [`course-scoring.md`](./course-scoring.md), elle-même mise à
  jour depuis pour refléter le seuil de réussite, les certificats et les relances automatiques.

## Brouillon incomplet vs publication

Un brouillon peut être incomplet : une question qu'on vient d'ajouter a un intitulé vide, des réponses vides et
aucune bonne réponse, et la sauvegarde automatique doit l'accepter (avant, le serveur la refusait, d'où un
« Échec — Réessayer » permanent). `validateCourseDocument` ne contrôle donc que la **forme** (types, bornes,
références valides, une seule bonne réponse maximum pour choix unique et vrai/faux). La **complétude** est
contrôlée à la publication par `validateForPublish` (serveur et miroir client) : intitulé de question vide,
réponse sans texte ou absence de bonne réponse **bloquent** la publication avec un message explicite.

Côté interface, la sauvegarde automatique ne renvoie plus jamais d'elle-même le document exact dont la dernière
sauvegarde a échoué (elle attendait 1,2 s puis réessayait à l'infini) : elle reprend à la prochaine modification, ou
via le bouton « Enregistrer » de chaque contenu, qui force une sauvegarde immédiate.
