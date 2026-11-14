# 19 · Assurance qualité technique

## Exécuté dans cette mission

| Contrôle | Commande / méthode | Résultat | Moment |
|---|---|---|---|
| Tests unitaires web | `npx vitest run` (dans `web/`) | 51 fichiers, **514 tests réussis** | Avant modifications et après D1 |
| Types web | `npx tsc --noEmit -p tsconfig.json` | 0 erreur | Avant et après D1 |
| Lint vitrine | `npx eslint "src/app/(marketing)" src/components/marketing` | 0 erreur, 0 avertissement | Après D1 |
| 15 routes × 4 tailles | Playwright | 200 partout, 1 `h1`, pas de débordement (hors tableau défilable volontaire) | Avant et après D1 |
| Console | Playwright | Avertissement d'hydratation sur `/login` (avant et après) et `/signup` (après), pages `(auth)` non touchées ; intermittent | Avant et après |
| Ancre `#clic` | `curl` sur le HTML rendu | `id="clic"` et `href="#clic"` présents. Clic réel non testé | Après D1 |
| Liens internes de la vitrine | Extraction des `href` de toutes les pages | 24 destinations distinctes ; **non toutes testées une à une** (voir ci-dessous) | Avant |

## Non exécuté (à ne pas déclarer fait)

| Contrôle | Raison |
|---|---|
| `next build` | Serveur de dev actif ; règle du dépôt : build puis nettoyage de `web/.next/` |
| Tests API (Jest 123 specs), smoke, e2e Playwright du dépôt | Hors périmètre : aucun fichier de l'API n'a été touché |
| Lighthouse, axe, performance réelle | Outils non installés ; temps mesurés en mode dev non représentatifs |
| Statut HTTP de chaque lien interne et des ancres (`#clic`, `#boucle`, `#contenu`) | Seule la présence est relevée ; le CTA secondaire `#clic` doit être vérifié par clic |
| Parcours `/signup` complet, checkout Stripe, formulaire de contact | Hors périmètre / consignes de sécurité (pas d'envoi réel) |
| Test d'une organisation Essentiel sur l'écart de droits (03) | À faire avec une org jetable |

## Points techniques à connaître

- Avertissement d'hydratation sur `/login` : à signaler au propriétaire (code `(auth)`, non touché).
- `web/src/lib/pricing.ts` et `api/src/billing/pricing.ts` sont synchronisés à la main : toute évolution de prix touche les deux.
- Deux fichiers modifiés **hors mission** présents avant mon travail : `web/src/app/(app)/layout.tsx`, `web/src/components/integrations/EntraSetupPanel.tsx`. Ils ne sont pas à inclure dans un commit de cette mission.
- Tout le code produit par cette mission reste **non commité**.


---

## Mise à jour finale (2026-11-06, après D2 à D4)

| Contrôle | Résultat |
|---|---|
| `npx vitest run` (web) | 51 fichiers, **514 tests réussis** |
| `npx tsc --noEmit` (web) | 0 erreur |
| `npx eslint "src/app/(marketing)" src/components/marketing src/lib/marketing-og.ts` | 0 erreur, 0 avertissement |
| **`npx next build` (web)** | **Réussi** (code 0). Ensuite `web/.next/` nettoyé : seul `dev/` conservé (règle du dépôt, chemins absolus) ; serveur de dev vérifié (200) |
| Playwright 15 routes × 4 tailles | 0 anomalie sur 60 combinaisons |
| Statut HTTP des 21 URLs internes et ressources (pages vitrine, `/signup?plan=…`, `/sitemap.xml`, 3 images) | Tous 200 |
| Clic « Voir comment ça marche » | Atterrit sur `#clic`, sous l'en-tête fixe (72 px) |
| Clic en-tête « Essayer 14 jours » | Mène à `/signup` |
| `/tarification` | Bandeau d'essai présent, FAQ des prix présente |
| Inscription réelle par le formulaire | Réussie (redirection `/dashboard`), organisation jetable supprimée ensuite |

**Toujours non exécuté** : tests API (Jest) et smoke (aucun fichier API modifié), e2e Playwright du dépôt (`@playwright/test` non installé), Lighthouse, axe, checkout Stripe, formulaire de contact, test d'une organisation Essentiel sur l'écart de droits (03), test d'envoi (volontairement : aucun envoi réel, SMTP factice).

**État de l'environnement laissé** : après un redémarrage de la machine, j'ai relancé Postgres, Redis, l'API (avec SMTP factice sur `127.0.0.1:2525`) et le site de dev, pour pouvoir vérifier. Ils tournent toujours, comme au départ.

**Base de dev** : les navigations de test ont ajouté des événements `marketing_events` (vues de pages) ; l'organisation et le compte de test ont été supprimés.
