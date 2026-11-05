# Moteur de rendu des templates (e-mail / landing page)

Documente le pipeline qui transforme un template stocké (ou un brouillon non enregistré) en HTML
final — celui vraiment envoyé par e-mail ou servi comme page de simulation. Complète
[`docs/security/template-rendering.md`](../security/template-rendering.md) (modèle de menace).

## Le bug corrigé

Un `<style>…</style>` collé par un utilisateur était **silencieusement supprimé** à
l'enregistrement : `sanitizeTemplateHtml` (`api/src/common/html-sanitizer.ts`) n'a jamais eu `style`
dans sa liste de balises autorisées. Pour les templates e-mail importés (bibliothèque
`library/imported/`, sanitizés plus largement), le `<style>` survivait mais partait **tel quel** vers
le fournisseur SMTP — or la plupart des clients de messagerie (Gmail en tête) ignorent ou suppriment
`<head><style>`. Dans les deux cas, l'aperçu navigateur (qui lit `<style>` normalement) ne
correspondait pas au mail réellement reçu. Aucun inlining CSS n'existait nulle part dans le code.

## Architecture cible

```
Éditeur (HTML/CSS)
      │
sanitizeTemplateHtmlAllowingStyle   (garde <style>, valide son contenu — html-sanitizer.ts)
      │
      ├── EMAIL ──────────────► compileEmailHtml = inlineCss (juice)  ──► HTML final (e-mail)
      │
      └── LANDING_PAGE ───────► inchangé, <style> conservé tel quel  ──► HTML final (page)
```

Un seul point de compilation par type (`common/template-compiler/email-compiler.ts`), appelé par
**les trois** consommateurs — aucun ne peut diverger des deux autres :
- `PreviewController` (`POST /templates/preview`, brouillon non enregistré) ;
- `EmailTemplatesService.render`/`renderPreview` (template déjà stocké, `GET :id/preview`) ;
- `CampaignsService.prepareDelivery` (envoi réel d'une campagne).

## Pourquoi deux compilateurs différents

Un e-mail est rendu par un client de messagerie très hétérogène (Gmail, Outlook desktop qui utilise
le moteur Word, Apple Mail…) — le CSS doit être *inliné* en attribut `style="…"` pour survivre. Une
landing page est servie dans un vrai navigateur (iframe sandboxée pour l'aperçu, page réellement
servie pour la simulation) — un `<style>`, y compris `@media`/`:hover`, fonctionne nativement,
inliner n'apporterait rien et casserait les media queries. D'où `templateKind: 'EMAIL' |
'LANDING_PAGE'` sur `PreviewController`, pour appliquer le bon compilateur même à un brouillon non
enregistré.

## CSS inlining (`common/template-compiler/css-inliner.ts`)

Utilise [`juice`](https://github.com/Automattic/juice) — un seul appel synchrone `juice(html)`,
jamais `juiceResources`/`juiceURL` (qui effectuent des requêtes réseau : aucune n'a de raison d'être
appelée ici, donc aucune ne l'est — pas une option desactivée, une fonction jamais importée). Ce qui
ne peut pas être résolu à un élément précis (media queries, `:hover`/`:focus`, `@font-face`,
`@keyframes`) reste dans un `<style>` réduit — comportement par défaut de juice, vérifié contre le
template Dropbox importé réel (`library/imported/emails/dropbox-password-notice.ts`) : ses deux
media queries `.hml-row` survivent, toutes ses autres règles (y compris les sélecteurs `#hml_body a`)
sont inlinées. Les commentaires conditionnels MSO (`<!--[if mso]>…<![endif]-->`) traversent
l'inlining sans être touchés (un parseur HTML standard les traite comme de simples commentaires).

## Sécurité du `<style>` (le vrai changement du modèle de menace)

`sanitize-html` ne parse **jamais** le contenu d'un `<style>` comme du CSS — c'est du texte opaque,
comme `<script>`. L'allowlist de propriétés (`allowedStyles`) qui protège un attribut `style="…"` ne
s'applique donc pas à un bloc `<style>`. La garantie réelle est `assertNoDangerousCss`
(`html-sanitizer.ts`) : rejette (400, pas une suppression silencieuse) tout bloc contenant `@import`,
`expression(`, `-moz-binding`, `javascript:`, `<script`, **ou `url(`** — le contenu tenant n'a pas de
pipeline de ré-hébergement d'assets (contrairement à `library/imported/`), donc `url()` n'a aucun
usage légitime et serait un canal de tracking/exfiltration invisible. Voir
[`docs/security/template-rendering.md`](../security/template-rendering.md) pour la matrice de tests.

## Immutabilité des campagnes (`emailTemplateSnapshot` / `landingPageTemplateSnapshot`)

Deuxième écart trouvé à l'audit : `page_templates`/`email_templates` n'avaient **aucune table de
version** (contrairement à `scenarios`/`scenario_versions`). Une campagne référençait l'ID du
template — une ligne mutable — donc modifier un template après avoir créé (ou même seulement lancé
plus tard, pour une campagne planifiée) une campagne changeait rétroactivement ce qui était envoyé ou
affiché.

Migration `0025` (additive) ajoute deux colonnes `jsonb` sur `campaigns` :
`emailTemplateSnapshot { templateId, name, subject, contentType, body, capturedAt }` et
`landingPageTemplateSnapshot { templateId, name, contentType, body, capturedAt }`. Capturées une
seule fois, à la création de la campagne (`CampaignsService.create`, exactement comme
`scenarioVersionId` juste au-dessus dans le même fichier) — il n'existe aucune route qui modifie le
choix de template d'une campagne après coup, donc la création est le bon (et seul) moment. Lues par
`prepareDelivery` (lancement) et `TrackingService.getLandingPage` (révélation, potentiellement des
semaines après l'envoi) à la place de la ligne live — avec repli sur la ligne live uniquement pour
une campagne créée **avant** cette migration (`snapshot === null`), un cas connu et documenté, jamais
rétro-comblé (le contenu réel au moment de la création de ces anciennes campagnes est déjà perdu —
mieux vaut un repli explicite qu'un remplissage a posteriori qui prétendrait à une exactitude qu'il
n'a pas).

`compileEmailHtml` est appelé **une fois par campagne** dans `prepareDelivery` (pas une fois par
destinataire) — la personnalisation par destinataire ({{first_name}}…) reste une simple substitution
de texte appliquée ensuite dans `CampaignQueueService`, sur le HTML déjà inliné.

## Ce qui n'a pas changé

`sanitizeTemplateHtml` (la fonction stricte d'origine) reste utilisée telle quelle partout où aucun
`<style>` n'est nécessaire (contenu texte, attributs). `sanitizeImportedTemplateHtml` (contenu
`library/imported/`, revu par un développeur) est inchangée — `compileEmailHtml` ne la remplace pas,
il s'ajoute après elle. Aucune nouvelle route publique non authentifiée.

## Éditeur visuel par blocs (`web/src/components/template-builder/`, migration `0026`)

Un deuxième mode d'édition, `editorMode: 'HTML' | 'VISUAL'` (colonne sur `page_templates` et
`email_templates`, à côté de `contentType`). En mode VISUAL, `blocks` (jsonb) est la **source de
vérité éditable** — huit types de blocs (`HEADING`, `TEXT`, `IMAGE`, `BUTTON`, `DIVIDER`, `SPACER`,
`SOCIAL`, `COLUMNS` à 2-3 colonnes, sans imbrication) — et `body` reste ce que tout le reste du pipeline lit
déjà (preview, campagne, snapshot) : **toujours recalculé côté serveur** à partir de `blocks`
(`common/template-compiler/blocks-renderer.ts`), jamais accepté du client — un `body` envoyé par le
client en mode VISUAL est silencieusement ignoré (pas un chemin de mass-assignment vers du HTML
arbitraire). Deux renderers distincts, cohérents avec le reste de cette doc :
`renderBlocksToEmailHtml` (tables, jamais flex/grid) et `renderBlocksToLandingHtml` (div/flex — la
raison directe d'avoir ajouté `flex-direction`/`align-items`/`justify-content`/`gap`/… à l'allowlist
CSS, voir plus haut). Le résultat retraverse ensuite exactement le même
`sanitizeTemplateHtmlAllowingStyle` (+ `compileEmailHtml` pour l'e-mail) que le mode HTML — défense
en profondeur même si le HTML est généré côté serveur, pas collé par l'utilisateur.

Validation stricte et séparée (`block-schema.ts`, testée en Jest) : couleurs (`#hex`/`rgb()`/mot-clé
CSS), tailles bornées, et surtout les URLs (`href`/`src`) limitées à `https://`, `#` ou
`{{variable}}` — jamais `javascript:`/`data:`. `PreviewController` accepte aussi `{editorMode:
'VISUAL', blocks}` pour l'aperçu d'un brouillon non enregistré, par le même compilateur.

Périmètre assumé : huit blocs (pas les 15+ du brief initial — Header/Quote/Alert/Signature/blocs
"Simulation" restent à construire), pas de conversion HTML → blocs (un template importé en HTML
repart d'une page blanche s'il passe en visuel — annoncé explicitement dans l'UI, cf. §68/§69 du
brief : jamais de conversion silencieuse qui détruirait le code), pas de gestionnaire d'assets/upload
d'image (l'IMAGE attend une URL `https://` déjà hébergée), pas d'autosave **serveur** avec debounce
(bouton « Enregistrer » explicite, comme partout ailleurs dans cette codebase — voir cependant le
brouillon local ci-dessous, qui couvre un besoin voisin autrement).

## Éditeur visuel v2 — réalisme et ergonomie (audit de suivi)

Ajouts inspirés des grands éditeurs SaaS (Unlayer, Mailchimp, Klaviyo), après audit de la V1 :

- **Style par bloc** (`container: {backgroundColor, paddingTop, paddingBottom, paddingX}` sur
  chaque bloc de premier niveau) — la bande colorée derrière un titre, une carte blanche sur fond
  gris, un pied de page teinté : le levier n°1 pour qu'un template construit par blocs ait l'air
  d'un vrai design, pas d'un simple empilement.
- **Ratios de colonnes** (`widths: number[]`, pourcentages, tolérance d'arrondi ±5) au lieu d'un
  partage forcément égal — un layout 30/70 icône+texte est plus réaliste qu'un 50/50 systématique.
- **E-mail réellement responsive** : `renderBlocksToEmailHtml` émet désormais un `<style>` avec
  `@media (max-width:480px)` qui empile les colonnes en pleine largeur sur mobile (classe partagée
  `.hml-col`, règle `!important` — la technique standard des builders e-mail pro). Avant ce
  changement, un e-mail construit par blocs ne se réorganisait jamais sur mobile.
- **Mise en forme du texte** (gras/italique/souligné) et **bouton enrichi** (pleine largeur,
  padding, poids de police réglables — plus seulement une couleur et un arrondi).
- **Bloc RÉSEAUX SOCIAUX** — pastilles de couleur par plateforme (pas d'image/SVG : aucun pipeline
  d'assets n'existe dans ce dépôt, donc rendu 100% garanti, identique partout, sans dépendance
  externe).
- **Réglages du template éditables** (`designTokens.contentWidth`, couleurs, police) — auparavant
  figés à la création sans aucune UI pour y revenir ; nouvel onglet dédié dans le panneau de
  propriétés.
- **Glisser-déposer depuis la palette** vers une position précise du canevas (pas seulement
  « cliquer pour ajouter à la fin ») — un seul `DndContext` partagé entre les éléments de palette
  (`useDraggable`) et les blocs déjà posés (`useSortable`).
- **Édition en ligne** : un bloc Titre/Texte/Bouton sélectionné affiche directement un champ modifiable
  à sa place dans le canevas (au lieu de systématiquement passer par le panneau de droite).
- **Dupliquer un bloc** et **raccourcis clavier** (Suppr/Retour arrière, Ctrl/Cmd+D, Échap).
- **Sections prêtes à l'emploi** (`SECTION_PRESETS` — en-tête avec logo, titre+bouton, image+texte
  2 colonnes, pied de page) : un clic insère plusieurs blocs déjà configurés, en une seule étape
  d'annulation (Ctrl+Z retire toute la section, pas juste son dernier bloc).
- **Avertissements de contraste WCAG** (`web/src/lib/contrast.ts`, formule de luminance relative
  standard) — purement côté client, jamais envoyé au serveur, jamais bloquant : « informer sans
  bloquer », le même principe que les avertissements de compatibilité e-mail déjà présents ailleurs.
- **Brouillon local** (`localStorage`, par template/session — jamais synchronisé, jamais lu par le
  serveur) : si l'onglet se ferme avant le premier « Enregistrer », un bandeau propose de restaurer
  au retour ; effacé automatiquement dès qu'un enregistrement serveur réussit.

Écarts assumés dans cette v2 également : le glisser-déposer reste au niveau supérieur des blocs (les
blocs à l'intérieur d'une colonne se réordonnent par boutons haut/bas, pas glisser-déposer, pour
limiter la complexité de `@dnd-kit` à un seul niveau) ; pas de golden-file tests ; pas de test
d'envoi e-mail réel déclenché depuis l'éditeur ; pas de statut DRAFT/PUBLISHED par version
(l'immutabilité choisie est un instantané figé
à la création de la campagne, pas un historique de versions consultable comme celui des scénarios).
Voir le rapport de session pour le détail complet des sections non traitées et pourquoi.
