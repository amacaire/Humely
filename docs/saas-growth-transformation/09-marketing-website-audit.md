# 09 · Audit du site vitrine actuel

Date : 2026-11-06. Navigateur : Chromium via Playwright, serveur de dev `:3000`. 15 routes × 4 tailles (1440×900, 1280×720, 820×1180, 390×844), soit **60 captures** dans `screenshots/before/`, plus lecture visuelle détaillée de l'accueil (bureau et mobile), de `/tarification` et de `/produits/simulation`. Les autres captures ont été produites et mesurées (débordement, erreurs, métadonnées) mais **pas toutes regardées une par une** : à compléter en revue (18).

Les temps de chargement relevés (2 à 22 s) viennent du serveur de **développement** (compilation à la volée) : ils ne disent rien sur la performance réelle. Aucun Lighthouse n'a été lancé (non installé) : performance **non évaluée**.

## Mesures [V]

| Contrôle | Résultat |
|---|---|
| Routes publiques | 15 / 15 répondent 200 |
| Débordement horizontal | **Aucun** sur 60 combinaisons |
| `h1` unique | Oui sur toutes les pages |
| Meta description | Présente partout (longueurs 64 à 234 caractères ; certaines dépassent ~160 : `/produits/sentinel` 234, `/produits/simulation` 203, `/fonctionnalites` 206) |
| Canonical | Présent sur les pages vitrine ; absent sur `/login` et `/signup` (normal) |
| Données structurées JSON-LD | **Une seule page** (`/faq`) |
| Image Open Graph | **Aucune** (`og:image` absent) ; `og:url` relatif |
| `robots.txt`, `sitemap.xml` | Présents (200) |
| Erreurs console | 1 : avertissement d'hydratation sur `/login` (hors périmètre vitrine, à signaler au propriétaire) |
| Images dans le DOM | 2 par page (logo) : **aucune capture produit nulle part** |

## Constats d'expérience

### Critique
1. **Aucun visuel du produit réel sur tout le site.** Les « aperçus » sont des maquettes CSS étiquetées « exemple illustratif » (programme, compétences, constats Sentinel, podium). C'est honnête, mais le visiteur ne voit jamais l'application. Alors que les produits les plus démontrables (page post-simulation, boîte de réception d'enquête, éditeur, tableau de risque) existent.
2. **Le héros de l'accueil n'a pas de visuel.** La moitié droite du premier écran est vide (un halo jaune). La page produit Simulation, elle, a bien une maquette d'e-mail. Incohérence interne : la page la plus vue est la moins démonstrative. Sur mobile, le premier écran est un mur de texte puis deux boutons.
3. **Aucun élément de confiance dur.** Pas de logos, pas de témoignage, pas d'hébergeur, pas de certification (rien n'est disponible : c'est l'état réel). Le texte légal RGPD contient un marqueur `<Todo>` visible pour l'hébergement et le modèle de DPA. Pour un acheteur de sécurité, c'est la première objection et elle reste sans réponse.
4. **Écart offre / droits (03)** : le comparatif promet des restrictions qui ne sont pas appliquées côté serveur.

### Majeur
5. **Vocabulaire d'action incohérent** : « Démarrer » (en-tête), « Lancer mon pilote » (héros et CTA final), « Lancer ma première simulation » (page produit), « Démarrer avec Essentiel » (tarifs). « Pilote » suggère un projet encadré, alors que c'est une inscription libre avec 14 jours d'essai. La promesse « 14 jours » n'apparaît que dans le sous-texte du CTA final.
6. **Pas d'appel secondaire pour qui n'est pas prêt** : pas de « voir le produit en 90 secondes », pas de parcours de démonstration, seulement « Voir la boucle Humely » (ancre).
7. **Structure répétitive** : l'accueil enchaîne neuf sections à base de cartes et de listes à coches ; les sections se ressemblent. La section « Personnalisation » (`Chaque collaborateur ne présente pas les mêmes faiblesses.`) est un bandeau de deux lignes sans contenu : elle répète la boucle.
8. **Fonctions fortes absentes du site** (recherche dans `app/(marketing)`, `components/marketing`, `lib/faq.ts`, `lib/pricing.ts`) : enquête dans une messagerie simulée (Humely Mail), jeu d'association, simulateur de mot de passe, rapport consolidé et marque du cabinet (white label), Académie en offre autonome (existe dans les prix, jamais présentée ni comparée). Le bouton de signalement n'apparaît que dans trois pages produit.
9. **`/tarification` s'ouvre sur un calculateur sans cadrage de valeur** : pas de titre « ce que vous obtenez », pas de réponse aux objections, pas de FAQ dédiée, pas de rappel de l'essai. Choix assumé dans le code (« volontairement minimal ») mais défavorable à un visiteur qui découvre la marque. Le comparatif n'a que deux colonnes alors que trois offres existent (Académie).
10. **Pas de pied de décision** : aucune page « Comment ça marche en 3 étapes pour démarrer » (créer l'organisation, importer, lancer) alors que le produit a une visite guidée et un assistant de démarrage.

### Mineur
10 bis. **Défaut mobile découvert après durcissement du contrôle** : le héros de `/produits/simulation` déborde à droite sur téléphone (titre coupé). Un contrôle par `scrollWidth` ne le voit pas à cause de `overflow-hidden` ; corrigé en D1 (voir 17).
11. Titres de page longs (au-delà de 60 caractères sur les pages produit), meta descriptions trop longues sur 3 pages.
12. Pas d'image sociale : les liens partagés sur LinkedIn/Slack sont nus.
13. La navigation est dupliquée dans 14 fichiers (maintenance, risque d'incohérence).
14. Le halo décoratif (`marketing-blob`) occupe l'espace que devrait occuper une démonstration.

## Ce qui fonctionne et doit être conservé

- Ton sobre, bienveillant, honnête (les mentions « exemple illustratif » sont à garder partout où la donnée est fictive).
- Accessibilité de base : lien d'évitement, `aria-labelledby`, `h1` unique, pas de débordement mobile.
- Pages produit denses et bien argumentées (problème → démonstration → situations → écosystème).
- Mesure d'audience respectueuse de la vie privée (pas de bandeau cookies nécessaire).
- Calculateur de prix transparent.

## Évaluation par profil de visiteur

| Visiteur | Verdict |
|---|---|
| Première visite | Comprend l'idée (« risque humain, PME ») mais ne voit pas le produit |
| Acheteur potentiel | Veut « voir » et comparer ; trouve prix et textes, pas d'écran |
| Acheteur sceptique | Cherche hébergement, preuves, références : ne trouve rien ou un `Todo` |
| Utilisateur SaaS expérimenté | S'attend à une démo interactive ou une visite produit : absente |
| Comparateur | Trouve le prix public (un plus) ; rien pour se situer face à Arsen/Phished/Riot |
