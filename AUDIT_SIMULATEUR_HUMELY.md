# Audit du Simulateur Humely

Audit puis corrections du 2026-11-20, sur l'environnement de dev. Rien n'est commité.

Périmètre : Campagnes, Automatisation, Modèles de campagnes, Pages de simulation, Modèles d'e-mails, Ressources visuelles, Signalements, et ce dont ils dépendent pour fonctionner : envoi (worker BullMQ, SMTP), suivi des clics, rapports de campagne, droits.

Méthode :

1. Lecture du code.
2. Script d'exploitation contrôlé contre l'API réelle, sur des organisations jetables, des adresses `@example.com` et un SMTP local qui enregistre les messages.
3. Corrections.
4. Nouvelle exécution du même script, puis des suites existantes.

Chaque défaut ci-dessous a été **reproduit par l'exécution avant correction**, sauf mention contraire.

## 1. Synthèse

**État initial.** Les protections de base tenaient :

- isolation entre organisations sur les accès directs (20 routes testées) ;
- assainissement du HTML à l'enregistrement ;
- pages servies sous une CSP stricte ;
- images réellement décodées et réencodées ;
- jetons de suivi stockés uniquement hachés.

Les défauts étaient ailleurs : dans la **cohérence de l'envoi**, dans l'**autorisation fine** et dans l'**en-tête d'expéditeur**.

- La pause et l'annulation n'arrêtaient rien. 10 e-mails sur 10 partaient malgré la pause, puis la campagne passait « Terminée ».
- Trois approbations simultanées d'une proposition créaient 3 campagnes et envoyaient 3 fois le message à chaque personne.
- Un nom de modèle contenant un guillemet ajoutait une adresse forgée dans `From`.

**État final.** 17 défauts corrigés, chacun couvert par un test qui échoue sur l'ancien code :

- `api/test/simulator-audit-smoke.mjs` : 29 contrôles en échec sur le code d'origine, aujourd'hui 127 réussis ;
- 24 nouveaux tests Jest ;
- 16 contrôles navigateur.

Gains de performance mesurés :

- liste des ressources visuelles : ×14 plus rapide ;
- envoi d'une campagne : ×3 ;
- l'API n'est plus figée pendant un envoi.

**Verdict : PRÊT POUR UNE VALIDATION PRÉPRODUCTION**, avec réserves (§8), après un second passage qui a traité les risques résiduels (§7).

## 2. Résultats par sous-page

### Campagnes
- **Défauts corrigés.**
  - Pause et annulation sans effet sur l'envoi en cours, et statut écrasé par le worker (S-02).
  - Relance BullMQ pouvant renvoyer des e-mails (S-04).
  - Lancement bloqué en QUEUED, impossible à supprimer (S-05).
  - Expéditeur forgeable (S-01).
  - Rapport PDF envoyable par e-mail sans droit d'export (S-07).
  - Comparaison ignorant le périmètre de groupes (S-08).
  - Export CSV coupé à 100 lignes (S-18).
  - Erreurs 500 sur identifiants malformés ou noms trop longs (S-13, S-14).
  - Hash du jeton de partage renvoyé par l'API (S-11).
  - Rétrogradation possible « signalé » → « cliqué » (S-15).
  - Page de détail sans confirmation avant lancement ou annulation, sensible au double clic, sans suivi pendant l'envoi, statut affiché en anglais technique (S-19).
- **Ajouts.**
  - La reprise n'envoie qu'aux destinataires non atteints ; les liens déjà reçus restent valides (vérifié).
  - La pause est possible dès que l'envoi est en file.
  - La reprise est journalisée (`CAMPAIGN_RESUMED`).
  - La création d'une campagne et de ses destinataires se fait en une transaction.
  - La suppression revérifie le statut dans la même requête.
- **Optimisations.**
  - Jetons écrits en une requête au lieu d'une par destinataire.
  - Une connexion SMTP par envoi au lieu d'une par e-mail.
  - Images lues une fois par envoi.
  - Clé de chiffrement dérivée une seule fois.
  - Liste des campagnes allégée des copies figées.
- **Tests.** Sections 1 à 8, 13 à 15 et 17 du smoke d'audit, contrôle navigateur, smoke principal.

### Automatisation
- **Défauts corrigés.**
  - Approbations concurrentes d'une même proposition (S-03).
  - Brouillon laissé derrière quand le lancement échoue, ce qui bloquait le programme pour toujours (« une campagne est déjà en cours ») (S-03b).
  - Refus d'une proposition non atomique.
  - Rapport PDF envoyable par e-mail sans droit d'export (S-07).
- **Tests.** Section 10 du smoke d'audit ; `program-reliability-smoke` 30/30.

### Modèles de campagnes
- La page `/campaigns/library` lit le catalogue Humely publié, en lecture seule. Les scénarios propres à une organisation passent par `/scenarios`.
- **Défaut corrigé.** Le droit « modifier ses propres modèles » permettait de modifier les scénarios des autres (S-10).
- **Vérifié.** Une campagne fige la version du scénario. Modifier un modèle ne change pas une campagne existante : copies figées, vérifiées par le smoke principal.
- **Tests.** Section 9 du smoke d'audit.

### Pages de simulation
- **Vérifié, sans défaut.** Un balisage hostile est refusé ou retiré à l'enregistrement : `<script>`, gestionnaires `on*`, `javascript:`, `url()` dans `<style>`, `action` de formulaire vers l'extérieur. La page servie :
  - porte la CSP `default-src 'none'`, `frame-ancestors 'none'`, sans script en ligne ;
  - n'a aucun champ nommé, donc rien de ce qui est saisi ne part ;
  - ne laisse aucune valeur saisie dans les événements.
- **Défauts corrigés.** Compteurs d'usage révélant l'activité des autres organisations (S-06), noms trop longs (S-14).
- **Tests.** Sections 5, 6, 11 et 14 du smoke d'audit.

### Modèles d'e-mails
- **Défauts corrigés.**
  - Expéditeur forgeable par le nom du modèle (S-01).
  - Compteurs d'usage partagés entre organisations (S-06).
  - Objet de plus de 255 caractères provoquant une erreur 500 (S-14).
- **Vérifié.** Les variables sont échappées selon le contexte : HTML dans le corps, texte brut sans caractère de contrôle dans l'objet. Un saut de ligne dans l'objet n'ajoute pas d'en-tête (`Bcc` testé). Les aperçus sont isolés dans des iframes `sandbox` sans script.
- **Tests.** Sections 1, 5, 6 et 14 du smoke d'audit ; smoke Studio 93/93.

### Ressources visuelles
- **Vérifié, sans défaut.** Sont refusés : un SVG déguisé en PNG, du HTML déguisé en JPEG, un fichier de 3 Mo. Un nom de fichier contenant un chemin (`../../etc/passwd.png`) reste un simple libellé. L'image servie porte `nosniff` et `sandbox`. Une organisation ne peut ni voir ni utiliser l'image d'une autre.
- **Défaut corrigé.** Comptage d'usage en 3 requêtes par image, chacune parcourant tous les modèles : 1,2 s pour 80 images (S-20). Désormais une seule requête, 88 ms.
- **Ajout.** Plafond de 500 images par organisation. La bibliothèque n'en affichait que 500, et les octets s'accumulaient sans limite en base (S-17).
- **Tests.** Sections 5, 12 et 16 du smoke d'audit.

### Signalements
- **Vérifié.** Les signalements sont limités à leur organisation (PATCH d'un signalement d'une autre organisation → 404). Les doublons sont écartés : même message par la même personne sur 24 h, plus de 10 par heure. Le signalement d'une simulation passe par le jeton de suivi.
- **Défaut corrigé.** L'adresse de la personne était écrite dans les journaux pour les signalements non attribués (S-16).
- **Corrigé au second passage (R-01).** Le point d'entrée public n'authentifiait que l'adresse saisie : n'importe qui connaissant l'adresse d'un salarié pouvait créer de faux signalements et les notifications qui vont avec. Chaque organisation a désormais sa clé, portée par le module Outlook/Gmail (§7).

## 3. Rapport de cybersécurité

| Id | Réf. | Gravité | Défaut | Cause racine | Correction | Preuve | État |
|---|---|---|---|---|---|---|---|
| S-01 | CWE-93, OWASP A03 | Élevée | `From: Support <ceo@forged.example>, Service <org@…>` obtenu avec un modèle nommé `Support" <ceo@forged.example>, "Service` | En-tête construit par concaténation (3 endroits : simulation ×2, test SMTP) | `{ name, address }` partout (`common/mail-address.ts`), caractères de contrôle retirés | Smoke §1 (analyse de l'en-tête), `mail-address.spec.ts` | Corrigé |
| S-02 | CWE-362 | Élevée (métier) | Pause/annulation sans effet ; statut remis à COMPLETED | Le worker ne relisait jamais le statut ; transitions en lecture puis écriture | Statut relu avant chaque destinataire ; UPDATE conditionnels (`delivery-state.ts`) | Smoke §2, §3 ; navigateur | Corrigé |
| S-03 | CWE-362 | Élevée | 3 approbations simultanées → 3 campagnes, 9 e-mails pour 3 personnes | Vérification puis action, sans réclamation atomique | PLANNED → RUNNING en un UPDATE ; refus conditionnel | Smoke §10 | Corrigé |
| S-04 | CWE-362 | Moyenne | Relance BullMQ (3 tentatives) pouvant renvoyer à tous | Aucune marque « déjà envoyé » | `dispatched_at` posé dans l'UPDATE qui réclame le destinataire | Smoke §2 (deux jobs simultanés après pause/reprise : 10 messages pour 10 personnes) | Corrigé ; relance réelle non provoquée |
| S-05 | CWE-460 | Moyenne | Campagne bloquée en QUEUED, impossible à supprimer | Statut réclamé avant une préparation qui pouvait échouer | Retour au statut précédent (manuel) ou FAILED (planifié) | Smoke §4 | Corrigé |
| S-06 | CWE-200, API3 | Moyenne | Une organisation voyait combien de campagnes les autres avaient lancées avec un modèle partagé | Comptage sans filtre d'organisation | Comptage limité à l'organisation (global : console admin seulement) | Smoke §6 | Corrigé |
| S-07 | CWE-285, API5 | Moyenne | Sans `reports.export`, faire envoyer le PDF de chaque campagne à n'importe quelle adresse | Réglage par campagne soumis au seul `campaigns.create` / `programs.*` | Règle `report-mail-permission.ts` (campagne, programme, copie) ; option masquée dans l'interface | Smoke §13, spec | Corrigé |
| S-08 | CWE-285 | Moyenne | `/campaigns/compare` donnait les chiffres de toute l'organisation à un membre limité à des groupes | Le tableau de bord appliquait le périmètre, pas cette route | Périmètre et seuil de confidentialité appliqués comme au tableau de bord | Smoke §15 | Corrigé |
| S-09 | CWE-918, API7 | Moyenne | Hôte SMTP `127.0.0.1` ou interne accepté ; le test de connexion distinguait « refusé » de « délai dépassé » (scan de ports) | Aucune règle sur l'hôte | `smtp-host-guard.ts` en production (formes IPv6 et décimales comprises), vérifié à l'enregistrement et avant chaque connexion | `smtp-host-guard.spec.ts` | Corrigé (production) ; non testé en conditions réelles (§8) |
| S-10 | CWE-285 | Faible | `templates.edit_own` modifiait les scénarios des autres | Contrôle sans l'auteur | Même règle que pages et e-mails | Smoke §9 | Corrigé |
| S-11 | CWE-200 | Faible | `reportShareTokenHash` dans `GET /campaigns`, `/campaigns/:id` | `select()` complet renvoyé | `publicView` | Smoke §17 | Corrigé |
| S-12 | CWE-312 | Faible | Jetons bruts des 100 derniers jobs terminés conservés dans Redis | `removeOnComplete: 100` | Jobs terminés supprimés ; échoués gardés 7 jours | Lecture de code | Corrigé (partiel : jobs échoués) |
| S-13 | CWE-20 | Faible | 500 sur `/campaigns/not-a-uuid` (11 routes testées) | Paramètres non validés | `LooseUuidPipe` sur campagnes, modèles, scénarios, programmes | Smoke §8 | Corrigé |
| S-14 | CWE-20 | Faible | Nom de plus de 255 caractères → 500 ; copie d'un nom de 255 → 500 | DTO sans longueur maximale ; « (copie) » ajouté sans borne | `MaxLength` + troncature des copies | Smoke §14 | Corrigé |
| S-15 | CWE-362 | Faible | Un clic arrivant en même temps qu'un signalement pouvait remettre « cliqué » | Lecture puis écriture du statut | UPDATE « en avant seulement » | `delivery-state.spec.ts` | Corrigé ; course non provoquée en direct |
| S-16 | CWE-532 | Faible | Adresse e-mail dans les journaux | Journalisation brute | Domaine seulement | Lecture de code | Corrigé |
| S-17 | CWE-770 | Faible | Images sans plafond | — | 500 par organisation | Lecture de code (plafond non atteint en test) | Corrigé |

Autres défauts, hors sécurité :

- **S-18** : export CSV coupé à 100 lignes. La taille de page de l'écran s'appliquait à l'export. Prouvé par le smoke §7.
- **S-19** : défauts d'interface de la page de détail (§2).
- **S-20** : lenteur de la liste des ressources visuelles (§4).

## 4. Rapport de performance

Mesures sur la base de dev, par `api/test/simulator-perf-check.mjs` (organisation jetable, SMTP local sans délai). Médiane de 5 appels sauf mention.

| Mesure | Avant | Après |
|---|---|---|
| `GET /studio/assets` (80 images, 120 grands modèles, 40 campagnes) | 1 209 ms | 88 à 91 ms |
| Envoi de 1 000 e-mails (du lancement à « Terminée ») | 168,6 s | 54,7 s |
| Réponse de l'API pendant cet envoi (`/health` toutes les 100 ms) | p95 99 ms, max 453 ms | p95 11 ms, max 249 ms |
| Écriture des jetons au lancement, 1 000 destinataires | 4,5 à 5,6 s | 53 à 191 ms |
| Lancement de 1 000 destinataires, requête complète | non mesuré | 400 à 555 ms |
| Poids d'une campagne dans la liste | non mesuré | 0,8 Kio (contre 26,6 Kio pour la fiche complète, qui garde la copie figée) |

Comment lire ces chiffres :

- **Écriture des jetons.** L'ancien et le nouveau schéma de requête ont été rejoués sur les mêmes 1 000 lignes, 3 passes chacun. Le serveur de dev avait déjà rechargé le nouveau code ; une mesure de bout en bout « avant » n'existe donc pas.
- **Lancement complet et poids de la liste.** Mesurés uniquement après correction, pour la même raison.

Cause principale de la lenteur d'envoi : `decryptSecret` dérivait sa clé par `scryptSync`, soit 61 ms de calcul **synchrone** par appel. Cet appel avait lieu à chaque e-mail : l'API entière était bloquée environ une minute par tranche de 1 000 e-mails, pour toutes les organisations.

Il reste environ 55 ms par e-mail en local : 4 allers-retours en base et la transmission SMTP.

## 5. Rapport de tests

| Suite | Au départ | Aujourd'hui |
|---|---|---|
| Jest API | 168 suites, 2 284 tests | 173 suites, 2 308 réussis (+24 : `delivery-state`, `mail-address`, `report-mail-permission`, `smtp-host-guard`, `crypto`, `template-renderer`) |
| Vitest web | 95 fichiers, 896 tests | 95 fichiers, 896 réussis (aucun ajout) |
| `simulator-audit-smoke.mjs` (nouveau) | 82 contrôles sur le code d'origine : 53 réussis, 29 échecs | 127 réussis, 0 échec (§19 attend le vrai cron de surveillance) |
| `simulator-ui-check.mjs` (nouveau, navigateur) | — | 16/16 |
| `smoke.mjs` principal (sans `testBreachMonitoring`) | 1 086 réussis / 21 échecs, **mais arrêté à mi-parcours** | 1 605 réussis / 27 échecs, aucun dans le Simulateur (voir ci-dessous) |
| `rbac-smoke` / `studio-smoke` / `journey-smoke` / `program-reliability-smoke` | — | 62/62, 93/93, 33/33, 30/30 |
| Types (`tsc` api et web), lint | propres (erreur eslint connue d'`auth-context` seulement) | idem |

**Le smoke principal cachait la moitié de ses tests.** Le plantage connu de `testImportedTemplates` (modèle Dropbox importé absent de la base de dev) arrêtait tout ce qui suivait, sans le signaler autrement : la référence « 1 086 / 21 » ne couvrait pas `testReportButton`, `testCampaignDeletion`, `testSmtpConfigIsolation`, `testMultiTenantSecurityMatrix`, ni une vingtaine d'autres fonctions. Lancé en sautant uniquement ce test, il exécute **519 contrôles de plus**.

Défauts de test révélés et corrigés dans `smoke.mjs` (le code produit n'était pas en cause) :

- une suppression de campagne tentée pendant l'envoi : le refus est voulu, le nettoyage attend désormais la fin de l'envoi ;
- une assertion de l'éditeur visuel périmée : le rapport 30/70 s'écrit `flex:30 1 0%` ;
- `testCourseConcurrency` laissait le SMTP de l'organisation A pointé vers un serveur factice fermé, ce qui faisait échouer toute campagne suivante ;
- une attente de 40 ms au lieu de 40 s sur l'agrégat de risque ;
- une liste des membres lue au-delà de la limite de débit par IP (attente d'un 429, comme ailleurs dans le fichier).

Les tests de signalement avec clé ont réellement tourné : 15/15.

**Les 27 échecs restants, tous hors du Simulateur :**

- password-health ×18 (échec déjà documenté) ;
- catalogue de formations « no Humely course is duplicated by the seed » ;
- e-mail de formation ×2 : le test suppose qu'aucun SMTP n'est configuré, alors que l'API de dev tourne avec le SMTP factice ;
- préférences personnelles ×6 : tests en décalage avec la suppression de la langue personnelle, un autre chantier.

**Couverture :** non mesurée.

**Non exécutés :**

- `program-followup-smoke`, `report-pdf-smoke`, `commercial-smoke` ;
- la suite Playwright `web/e2e` (`@playwright/test` absent du projet).

**Non testé en conditions réelles :**

- une relance BullMQ effective ;
- le garde SSRF en mode production (tests unitaires seulement) ;
- la branche « sans droit d'export » de l'assistant de campagne dans un navigateur (la règle serveur, elle, est testée) ;
- le plafond de 500 images.

## 6. Fichiers modifiés

Le dépôt contient aussi des modifications non commitées d'autres chantiers ; seuls les fichiers ci-dessous relèvent de cet audit.

**API, nouveaux :**

- `campaigns/delivery-state.ts` : règles de statut ;
- `campaigns/report-mail-permission.ts` : droit d'envoi du rapport ;
- `common/mail-address.ts` : expéditeur sûr ;
- `smtp/smtp-host-guard.ts` : SSRF ;
- les `.spec.ts` de ces quatre modules, et `common/crypto.spec.ts` ;
- `drizzle/0113_simulator_delivery_claim.sql` : colonne additive et rétro-remplissage.

**API, modifiés :**

| Fichier | Modification |
|---|---|
| `db/schema.ts` | Colonne `dispatched_at` |
| `campaigns/campaigns.service.ts` | Transitions conditionnelles, reprise, remise en état d'un lancement raté, jetons groupés, transaction, `publicView` |
| `campaigns/campaign-queue.service.ts` | Réclamation par destinataire, statut relu, fin conditionnelle, session SMTP, échec après les relances |
| `campaigns/campaigns.controller.ts` | Pipes, reprise auditée, droit d'envoi du rapport, comparaison restreinte |
| `campaigns/campaign-analytics.service.ts` | Export complet, pagination robuste |
| `campaigns/tracking.service.ts` | Statut en avant seulement |
| `campaigns/email.service.ts` | Expéditeur structuré, session d'envoi, cache d'images, garde SMTP |
| `campaigns/dto.ts` | Longueurs maximales |
| `common/crypto.ts` | Clé dérivée une fois. Module transversal (secrets SMTP et TOTP) ; seule la performance change |
| `smtp/smtp-config.service.ts`, `smtp/smtp-errors.ts` | Garde, transport réutilisable, expéditeur |
| `email-templates/*`, `page-templates/*` | Compteurs par organisation, pipes, longueurs, copies bornées |
| `scenarios/*` | Règle de l'auteur, pipes, copies bornées |
| `studio/studio.service.ts` | Comptage en une requête, plafond d'images |
| `awareness-programs/*` | Approbation atomique, brouillon jamais laissé, droit d'envoi du rapport, pipes |
| `report-button/report-button.service.ts` | Journal sans adresse |

**Second passage (risques résiduels) :**

- `db/schema.ts` et `drizzle/0114_report_button_key.sql` : table des clés ;
- `report-button/*` : clé, manifeste, script du module ;
- `integrations/gmail-addon/Code.gs` : clé ;
- `smtp/smtp-host-guard.ts`, `smtp/smtp-config.service.ts` : `openTransport`, connexion à l'adresse vérifiée ;
- `campaigns/campaign-queue.service.ts` : jetons chiffrés, nettoyage au démarrage ;
- `campaigns/campaigns.service.ts`, `campaigns/campaign-scheduler.service.ts` : surveillance, chiffres par périmètre ;
- `campaigns/campaigns.controller.ts` : périmètre ;
- `common/preview.controller.ts` : droit ;
- `common/template-renderer.ts` : liens neutralisés ;
- `knowledge-base/help-center/content.ts` : article d'aide ;
- `auth/route-authorization.spec.ts` : l'aperçu quitte la liste des routes sans permission ;
- web : `settings/report-button/page.tsx`, `CampaignRow.tsx`, `campaign-utils.ts`, la fiche campagne, les deux boîtes de confirmation, le catalogue anglais ;
- `docs/integrations/report-button.md` ;
- `api/test/smoke.mjs` : signalements avec clé et nouveaux cas, attente d'un 429 sur la liste des membres.

**Tests, nouveaux :** `simulator-audit-smoke.mjs`, `simulator-perf-check.mjs`, `simulator-ui-check.mjs`.

**Web :**

- `app/(app)/campaigns/[campaignId]/page.tsx` : confirmations, garde contre le double clic, suivi pendant l'envoi, statut en français ;
- `components/campaigns/CampaignRow.tsx` : pause aussi en file ;
- `components/campaigns/ConfirmActionDialog.tsx`, `components/campaign-wizard/DeleteCampaignDialog.tsx` : un seul déclenchement ;
- `components/campaign-wizard/NewCampaignDialog.tsx`, `components/programs/NewAutomationDialog.tsx` : option d'envoi du rapport réservée au droit d'export ;
- `lib/use-single-fire.ts` (nouveau) ;
- `lib/audit-labels.ts` ;
- catalogue anglais : `campaigns.ts`, `settingsOrgB.ts`.

## 7. Risques résiduels — second passage (2026-11-20)

Le premier passage laissait des risques ouverts ; ils ont été traités à la demande du fondateur.

| Id | Risque | Traitement | Preuve | État |
|---|---|---|---|---|
| R-01 | Signalements falsifiables (point public sans authentification) | Clé propre à chaque organisation (`report_button_keys`, hachée pour la recherche et chiffrée pour le réaffichage, migration `0114`) dans le manifeste Outlook (`?k=`) et le script Gmail. Sans clé valide, un signalement réel n'est plus enregistré et la personne est invitée à transférer le message. Rotation de la clé, journalisée. Page Configuration → Bouton « Signaler » | Smoke principal (testReportButton : sans clé, clé inventée, ancienne clé, adresse connue de deux organisations) ; audit §18 ; navigateur (affichage, rotation) | Corrigé |
| R-02 | Rebinding DNS sur l'hôte SMTP | Une seule résolution ; connexion à l'adresse vérifiée, certificat vérifié contre le nom (`openTransport`). Un nom introuvable est refusé, jamais résolu une seconde fois | `smtp-host-guard.spec.ts` (scénario de rebinding) | Corrigé (production) |
| R-03 | Chiffres de la liste et de la fiche hors périmètre de groupes | Calculés sur les personnes du périmètre ; sans vue individuelle et sous le seuil de confidentialité, chiffres retenus (« — ») | Audit §15 | Corrigé |
| R-04 | Jetons bruts dans Redis | Jetons chiffrés dans les jobs ; les jobs terminés anciens (100 avec jetons et adresses en clair trouvés en dev) sont supprimés au démarrage | Audit §2 (job en file inspecté) ; contrôle Redis : 0 job avec jeton en clair | Corrigé |
| R-05 | Destinataire perdu sans signal, campagne figée « en cours » | Tâche de surveillance toutes les 5 min : destinataire réclamé depuis plus de 15 min sans issue → « Échec » (raison `interrupted`) ; campagne sans activité depuis 45 min → en pause avec la raison, auteur prévenu, reprise sans double envoi | Audit §19 (vrai cron attendu) | Corrigé |
| R-08 | Aperçu des brouillons ouvert à tout membre | `templates.view`, ou console de la plateforme | Audit §20 ; `route-authorization.spec` ; smoke RBAC 62/62 | Corrigé |
| R-09 | Variable produisant un lien `javascript:` | Neutralisée au rendu (`renderTemplate`), entités et caractères invisibles compris ; images `data:` conservées | `template-renderer.spec.ts` ; audit §21 (page servie) | Corrigé |
| — | Double clic sur « Lancer » refermait la confirmation | Clics sur le fond ignorés pendant 400 ms | Navigateur | Corrigé |

**Restent ouverts, sans être des failles :**

- **R-06 : pause non instantanée.** Un e-mail déjà remis au serveur SMTP arrive quand même. C'est inhérent au protocole, et l'interface le dit.
- **R-07 : débit d'envoi.** Environ 18 e-mails par seconde en local, sans réglage de cadence par organisation. C'est une question de capacité, pas de sécurité.
- **Expéditeur affiché d'une campagne « personnalisée ».** C'est le nom interne du modèle : choix produit à faire.
- **Garde SMTP non testé en conditions réelles.** Il n'est actif qu'en production et n'a été testé qu'unitairement.
- **Limite de débit par IP.** Constat fait en cherchant un échec intermittent du smoke : le limiteur global (120 requêtes par minute) compte par adresse IP même pour une session connectée. Plusieurs administrateurs d'une même entreprise derrière une seule IP pourraient l'atteindre. C'est hors du périmètre Simulateur et non modifié ; à trancher.

## 8. Verdict

**PRÊT POUR UNE VALIDATION PRÉPRODUCTION**, sous les réserves suivantes.

Aucun défaut critique ni élevé connu ne subsiste. Les risques résiduels du premier passage sont traités et prouvés (§7). Les suites définies passent pour tout le Simulateur.

À faire avant la mise en production :

- **Réinstaller le bouton « Signaler »** avec la nouvelle clé. Sans elle, les signalements de vrai phishing ne sont plus transmis.
- **Vérifier en préproduction** :
  - le garde SMTP avec `NODE_ENV=production` et un vrai relais public ;
  - une relance BullMQ réelle ;
  - le parcours « sans droit d'export » de l'assistant dans un navigateur.

Ce verdict ne signifie pas que la section est exempte de vulnérabilités.
