# 15 · SEO, GEO et croissance organique

## État mesuré [V] (voir 09)

Bon : `h1` unique, canonical, meta descriptions, `robots.txt` et `sitemap.xml` présents, `lang`/locale `fr_FR` sur l'accueil, `/faq` avec JSON-LD.
Manque : JSON-LD sur les autres pages, **aucune image Open Graph**, `og:url` relatif, titres et descriptions parfois trop longs, aucun contenu éditorial hors pages produit. Performance : **non mesurée** (pas de Lighthouse, serveur de dev).

## Actions proposées

| Action | Détail | Risque |
|---|---|---|
| Image Open Graph et Twitter card | Une image 1200×630 par défaut dérivée de la charte (pas de capture avec données personnelles) | Faible |
| `metadataBase` | Définir l'URL de production pour des `og:url` et canonical absolus ; **la valeur dépend du domaine de production, non défini dans le dépôt** | Moyen : nécessite le domaine |
| JSON-LD | `Organization` + `WebSite` sur l'accueil ; `SoftwareApplication` (sans `aggregateRating`, sans `offers` tant que la grille n'est pas validée) ; `FAQPage` existe déjà | Faible |
| Titres | ≤ 60 caractères, mot-clé en tête (« Simulation de phishing pour PME · Humely ») | Faible |
| Meta descriptions | 120 à 160 caractères ; raccourcir Sentinel (234), Simulation (203), Fonctionnalités (206) | Faible |
| Maillage interne | Chaque page produit renvoie vers les deux autres et vers `/tarification` ; ajouter des liens contextuels depuis l'accueil vers les ancres | Faible |
| Images | Quand des captures arriveront : `next/image`, `alt` descriptif, dimensions fixées (anti-décalage) | Faible |
| `sitemap` / `robots` | Vérifier la liste après les nouvelles pages ; les routes à jeton employés doivent rester exclues (`/s`, `/cours`, `/mon-espace`…) | Sécurité : ne rien ouvrir |

## Intentions de recherche (hypothèses [H], non mesurées : volumes inconnus)

| Intention | Page cible |
|---|---|
| « simulation de phishing PME » | `/produits/simulation` |
| « sensibilisation cybersécurité salariés » | `/produits/sensibilisation` |
| « faux virement président / fraude au président » | contenu à créer (guide), CTA vers simulation |
| « formation phishing automatique » | `/produits/sensibilisation` |
| « outil sensibilisation cybersécurité cabinet / MSP » | `/partenaire` |
| « tarif sensibilisation phishing » | `/tarification` |
| « obligation sensibilisation NIS2 » | **ne pas viser sans validation juridique** |

## GEO (visibilité dans les assistants IA)

Faits clairs, vérifiables et cohérents entre pages : nom, ce que fait le produit, pour qui, prix affichés, essai de 14 jours, ce que le produit ne fait pas. La FAQ en JSON-LD et des pages « factuelles » (comment ça marche, confidentialité, limites) sont les meilleurs vecteurs. Ne pas bourrer de mots-clés, ne pas fabriquer d'avis.

## Contenu éditorial (phase 2)

Trois guides courts, utiles et honnêtes : « Fraude au président : comment tester vos équipes », « Que faire quand un collaborateur clique ? », « Premier test de phishing en PME : mode d'emploi ». Chaque guide mène à la démo. Ne pas publier sans relecture humaine.
