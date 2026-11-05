---
paths:
  - "web/**"
---

# Règles web

- **Version de Next :** Next 16 diffère des versions connues. En cas de doute sur une API, lire `web/node_modules/next/dist/docs/` (`web/AGENTS.md`, régénéré par `next dev`, à ne pas retoucher).
- **Après `next build` avec le serveur de dev actif :** supprimer dans `web/.next/` tout sauf `dev/`, avec des chemins absolus en toutes lettres, pour ne laisser que les fichiers du serveur de dev.
- **Lint :** seule erreur connue, `set-state-in-effect` dans `auth-context.tsx`.
- **Pages publiques des employés** (`/s`, `/cours`, `/league`, `/mon-espace`) : pas de compte, un jeton secret résolu côté serveur. Aucune adresse e-mail ni identifiant interne dans les réponses. Un jeton de simulation (`/s`, `/league`) ne remet jamais de lien vers `/mon-espace` : celui-ci part à l'adresse enregistrée.
- **Surface admin :** le build `NEXT_PUBLIC_APP_SURFACE=admin` sert la console de la plateforme. Le lancement local classique ne la reflète pas.
