# 00 · Vue d'ensemble de la mission

Mission : comprendre Humely en profondeur, en tirer une stratégie commerciale, puis transformer le site vitrine en expérience de vente premium **sans toucher à l'intégrité du SaaS** (facturation, authentification, droits, moteur de campagnes).

Langue des livrables : français (langue du site et de l'équipe). Code et commentaires en anglais, textes d'interface en français (règle du dépôt, `CLAUDE.md`).

## Le produit en une phrase

Humely est un SaaS B2B de sensibilisation au phishing pour TPE/PME : **simuler → mesurer le risque humain → former → retester**. Ancien nom : PhishAware (subsiste dans le README et l'infra Docker).

## Légende des niveaux de preuve (utilisée dans tous les documents)

| Sigle | Sens |
|---|---|
| **[V]** | Vérifié : code lu ET comportement observé (navigateur, test exécuté, requête) pendant cette mission |
| **[C]** | Code présent (lu ou compté) mais comportement non rejoué dans cette mission |
| **[D]** | Déclaré par la documentation du projet (`docs/project/*`), non revérifié |
| **[R]** | Recherche externe (web), source citée |
| **[H]** | Hypothèse d'analyse ou de marketing, à tester |

Règle : aucune promesse publique ne repose sur [H]. Une promesse publique exige [V] ou [C] au minimum, et [V] pour tout ce qui est mis en avant comme argument d'achat principal.

## État du dépôt au démarrage (2026-11-06)

- Chemin : `/home/amacaire/phishing-awareness` (monorepo npm : `api/` NestJS, `web/` Next.js 16).
- Git : 4 commits ; dernier commit « Premier upload du projet » (2026-11-05). Deux fichiers modifiés non commités, **hors mission** : `web/src/app/(app)/layout.tsx`, `web/src/components/integrations/EntraSetupPanel.tsx`. Ils ne doivent pas être touchés ni inclus dans un commit de cette mission.
- `docs/project/CURRENT_STATE.md` affirme « plus de 650 entrées dans `git status` / rien commité » : **périmé** (le travail a été versionné le 2026-11-05). À corriger par le propriétaire du projet, pas par cette mission.
- Services locaux actifs : web `:3000`, API `:3001`, Postgres, Redis, console admin `:3002`.

## Contraintes de sécurité qui s'appliquent à cette mission (extrait de `CLAUDE.md`)

- Vérifier sur la base de dev, avec des organisations jetables, des adresses `@example.com`, SMTP factice ; nettoyer dans un `finally`.
- Jamais de vraie simulation ni d'envoi réel ; jamais activer la surveillance d'exposition (HackMyIP).
- Ne pas changer l'organisation courante de clara@humely.io ; ne pas toucher aux anciennes organisations de test.
- Ne pas afficher de secret, ne pas modifier `.env`.
- Ne committer que sur demande. **Aucun commit n'a été fait.**
- Facturation : montants, logique de paiement, droits d'accès inchangés sans approbation explicite.

## Index des documents

| Fichier | Rôle |
|---|---|
| `MASTER-PROGRESS.md` | Point d'entrée de toute reprise de mission |
| 01 | Architecture et frontières marketing / produit |
| 02, 03 | Inventaire des fonctionnalités et statut opérationnel |
| 04 | Valeur par fonctionnalité et notation |
| 05, 06 | ICP, jobs-to-be-done, douleurs |
| 07, 08 | Concurrence et positionnement |
| 09 | Audit du site vitrine actuel |
| 10 à 14 | Direction visuelle, storytelling, architecture, copy, conversion |
| 15 | SEO / GEO |
| 16, 17 | Plan d'implémentation et suivi |
| 18, 19 | Assurance qualité visuelle et technique |
| 20 | Feuille de route commerciale |
| `screenshots/before/` | 60 captures de référence (15 routes × 4 tailles) |
| `screenshots/after/` | Captures après implémentation |
