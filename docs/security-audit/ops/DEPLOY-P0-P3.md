# Déploiement des corrections Sentinel (P0 à P3) : mode opératoire

**Statut au 2026-12-16 soir : étapes 1 à 4 faites** :
- build de l'API dans `/root/humely-staging-dist` ;
- sources copiées dans `/opt/humely`, identiques au dépôt (`diff` vide) ;
- build web réussi dans `/opt/humely/web` ;
- droits posés.

La production sert toujours l'ancien code : l'API tourne et répond 200. **Étape 5 faite** après accord : les migrations 0117 à 0120 sont appliquées en production (121 au total, les 4 colonnes vérifiées), et l'ancien code continue de répondre 200. **Étape 6 faite le 2026-12-16 à 20:35** :
- l'API sert le nouveau build, sous `humely`, avec `SENTINEL_WORKER=external` ; l'ancien build est conservé dans `/opt/humely/api/dist.prev` ;
- `humely-sentinel-worker` est actif, sous `humely` ;
- santé 200 en HTTPS ; routes Sentinel protégées (401 sans session) ;
- aucune erreur au démarrage ;
- `systemd-analyze security` : 3.0 pour l'API comme pour le worker.

**Étape 7 faite le 2026-12-16 à 20:38** :
- le site web sert le nouveau build depuis `/opt/humely/web`, sous `humely` ;
- `/login`, `/sentinel` et la santé de l'API répondent 200 en HTTPS ;
- aucune erreur au démarrage ;
- `systemd-analyze security` : 3.0.

**Déploiement terminé.**

Statut initial : L'étape de copie vers `/opt/humely` a été refusée par le garde-fou de la session le 2026-12-16 : elle demande l'accord explicite du propriétaire.

**Déjà fait :**
- sauvegarde de la base de production : `/root/backups-prod/humely-before-sentinel-p3-20261216T201927.dump` (format `pg_dump -Fc`, 859 entrées, mode 600) ;
- copie des unités actuelles : `/root/backups-prod/humely-{api,web}.service.20261216T201927`.

## Déploiement de P4 (2026-12-16, 21:17 à 21:20)

Sauvegarde : `/root/backups-prod/humely-before-sentinel-p4-20261216T211713.dump`.
- Migration 0121 (index trigrammes) : 122 migrations, 4 index.
- API et worker : build P4. Retours arrière disponibles : `dist.prev` (P3) et `dist.pre-p0` (avant toute correction).
- Web : reconstruit sur place, car le build enregistre son chemin absolu (`appDir`), d'où 23 s de coupure.
- Contrôles : `/login`, `/sentinel`, `/sentinel/connections` et santé en 200 via HTTPS ; nouveau build servi ; aucune erreur.

**Incident :** l'API a été coupée 85 s au lieu de 10. Après la copie `tar`, je n'avais rétabli les droits que sur les sources : `node_modules`, revenu en `0700 root`, était illisible pour `humely` (`Cannot find module 'dotenv/config'`). Corrigé par l'étape 4 complète.

> **À chaque déploiement, l'étape 4 (droits sur tout `/opt/humely`) est obligatoire après la copie, avant tout redémarrage.**

## Déploiement de la page Connexions et du code serveur de l'agent 1.2.0 (2026-12-17, 21:15)

Sauvegardes : `/root/backups-prod/humely-before-connexions-20261217T211307.dump` (base), `humely-src-before-connexions-20261217.tgz` (sources).
- Migration 0122 : 123 migrations. API relancée en 3 s, web en 2 s.
- Copiés seulement : `api/src`, `api/drizzle`, `web/src`. **Pas** copiés : `agents/ad-agent` (package 1.2.0 non publié) et `api/scripts` (chiffrement des sauvegardes, SEC-10).
- Web construit à part sans coupure : copie de l'arbre montée sur `/opt/humely` dans un espace de montage privé (`unshare -m` + `mount --bind`), pour que le build enregistre le bon chemin, puis échange de `.next`.
- Retour arrière : remettre `api/dist.pre-connexions` et `web/.next.pre-connexions`, puis redémarrer les trois services. La migration peut rester.
- `app.humely.fr` n'accepte que des adresses IP autorisées : tester depuis le serveur avec `curl --resolve app.humely.fr:443:127.0.0.1`.

## Installateur à fichier unique et publication de l'agent 1.2.0 (2026-12-18, 10:24 UTC)

Sauvegarde : `/root/backups-prod/humely-src-before-installer-20261218T102102.tgz` (`api/src`, `web/src`, `agents/ad-agent`). Pas de migration, pas de dump de base.
- API : build dans `/root/humely-staging-dist-installer-20261218T102102`, ne différant du build servi que par `sentinel/engine/agent-installer.*`, `sentinel-agent-releases.service.*` et `sentinel.controller.*`. Ancien build : `api/dist.pre-installer`.
- Web : arbre de `/opt/humely` copié dans `/root/humely-staging-web-installer-20261218T102102/tree` (sans `.env`, `dist*`, `.next*`), 3 fichiers remplacés, build dans un espace de montage privé (`unshare -m`, `mount --bind … /opt/humely`), puis échange de `.next`. Ancien : `web/.next.pre-installer`, anciennes sources : `web/src.pre-installer`.
- Agent : `src`, `collector`, `deploy`, `scripts`, `test`, `package.json`, `runtime.lock.json`, `config.example.json`, `release/release-keys.json` (clé publique) et `dist/releases/1.2.0` copiés dans `/opt/humely/agents/ad-agent/`. La clé privée de publication n'est pas copiée.
- Étape 4 (droits) appliquée, puis redémarrage de `humely-api` et `humely-web` ; worker non relancé (code inchangé pour lui).
- Contrôles : le code servi, lancé sous `humely` hors HTTP, vérifie la version (« agent release 1.2.0 verified (key release-2026-12; single-file installer: yes) ») et produit un installateur de 91 331 656 octets terminé par `HUMELY-SENTINEL1` ; `/login`, `/sentinel`, `/sentinel/connections`, `/api/v1/health` en 200 via HTTPS ; la nouvelle route répond 401 sans session ; le bundle servi contient l'option « Installateur unique .exe ».
- Retour arrière : remettre `api/dist.pre-installer` et `web/.next.pre-installer`, redémarrer `humely-api` et `humely-web`. Pour retirer la version publiée, supprimer `/opt/humely/agents/ad-agent/dist/releases/1.2.0` (l'interface repasse alors à « aucune version vérifiée »).
- **nginx, appliqué le 2026-12-18 avec l'accord du propriétaire** : `app.humely.fr` n'autorise que deux adresses IP, et un agent installé ailleurs recevait 403 (constaté depuis un conteneur). Modification dans `/etc/nginx/sites-available/humely.fr`, avant la `location ~ ^/(api/v1|…)` : `location ^~ /api/v1/sentinel/agent/ { allow all; proxy_pass http://127.0.0.1:3001; … }` et `location = /api/v1/health { allow all; … }`, sauvegarde préalable dans `/root/backups-prod/nginx-humely.fr.before-agent-routes-20261218T102102`. Retour arrière : remettre ce fichier, `nginx -t`, `systemctl reload nginx`. Contrôle depuis une adresse non autorisée : `agent/enroll` 400, `agent/heartbeat` 401, `health` 200 ; `/login`, `/sentinel/connections`, `/api/v1/sentinel/connections`, `agent-releases/current`, `/api/v1/healthx`, `/api/v1/sentinel/agentx` restent en 403.

## Ce qui part en production

L'arbre `/root/Humely` actuel, soit la production d'aujourd'hui augmentée de mes corrections. Vérifié : la seule autre modification non commitée, `email-domains.service.ts`, est déjà dans le build servi. Le build web actuel date du 13 décembre, après le dernier commit, et l'arbre web ne diffère du commit que par mes fichiers.

Migrations : **0117 à 0120**, uniquement des `ALTER TABLE … ADD COLUMN` (colonnes nullables ou avec valeur par défaut). Elles sont sans effet sur l'ancien code, donc un retour arrière du code n'exige pas de retour arrière de la base.

## Étapes

```bash
# 1. Build de l'API hors de la production
ST=/root/humely-staging-dist; rm -rf "$ST"
(cd /root/Humely/api && npx tsc -p tsconfig.build.json --outDir "$ST" --incremental false)

# 2. Sources vers /opt/humely, sans toucher à ce que la production a écrit ni à son .env
tar -C /root/Humely --exclude=./.git --exclude=./api/.env --exclude=./api/dist --exclude=./api/public/uploads \
    --exclude=./api/storage --exclude=./api/backups --exclude='./web/.next*' --exclude=./api/tsconfig.tsbuildinfo -cf - . \
  | tar -C /opt/humely -xpf -

# 3. Build web dans /opt/humely/web (la production continue de servir /root/Humely/web pendant ce temps)
(cd /opt/humely/web && npx next build)
mkdir -p /opt/humely/web/.next/cache

# 4. Droits
chown -R root:humely /opt/humely && chmod -R g+rX,g-w,o-rwx /opt/humely
for d in api/public/uploads api/storage api/backups web/.next/cache; do chown -R humely:humely /opt/humely/$d; chmod 0750 /opt/humely/$d; done
chown humely:humely /opt/humely/api/.env && chmod 0600 /opt/humely/api/.env

# 5. Migrations (additives)
(cd /opt/humely/api && npx drizzle-kit migrate)

# 6. Bascule de l'API (environ 10 s) : nouveau dist, conservation de l'ancien
mv /opt/humely/api/dist /opt/humely/api/dist.prev && cp -a "$ST" /opt/humely/api/dist && chown -R root:humely /opt/humely/api/dist
# Worker séparé : l'API ne fait plus que mettre en file
sed -i 's/^Environment=NODE_ENV=production$/Environment=NODE_ENV=production\nEnvironment=SENTINEL_WORKER=external/' /etc/systemd/system/humely-api.service
cp /root/Humely/docs/security-audit/ops/humely-sentinel-worker.service /etc/systemd/system/
systemctl daemon-reload && systemctl restart humely-api && systemctl enable --now humely-sentinel-worker

# 7. Bascule du web (environ 10 s)
cp /root/Humely/docs/security-audit/ops/humely-web.service /etc/systemd/system/humely-web.service
systemctl daemon-reload && systemctl restart humely-web
```

## Vérifications

- `systemctl is-active humely-api humely-sentinel-worker humely-web` ; les trois processus tournent sous `humely`.
- `curl https://app.humely.fr/api/v1/health` répond 200 ; pages `/login` et `/sentinel` en 200 ou 302.
- `journalctl -u humely-api` affiche « only enqueues them » ; `journalctl -u humely-sentinel-worker` affiche « Sentinel worker started ».
- `journalctl` ne montre ni `EACCES` ni `EROFS` ; `systemd-analyze security` sur les trois services.
- En base : les colonnes `last_activity_at`, `public_key`, `exception_*` et `bytes` sont présentes.

## Retour arrière

- **API** : `rm -rf /opt/humely/api/dist && mv /opt/humely/api/dist.prev /opt/humely/api/dist`, puis remettre `/root/backups-prod/humely-api.service.20261216T201927`, `systemctl disable --now humely-sentinel-worker`, `daemon-reload` et `restart humely-api`.
- **Web** : remettre `/root/backups-prod/humely-web.service.20261216T201927`, `daemon-reload` et `restart humely-web`. Il sert alors de nouveau `/root/Humely/web`, intact.
- **Base** : inutile, les colonnes ajoutées sont ignorées par l'ancien code. En dernier recours : `pg_restore` de la sauvegarde ci-dessus.

## Après le déploiement

- **Agents AD déjà installés** : ils restent acceptés (HMAC) jusqu'à leur réenrôlement en 1.1.0. Tout nouvel enrôlement exige 1.1.0.
- **Connecteurs Microsoft** : avant toute activation, ajouter `RoleManagement.Read.Directory` et les permissions déléguées `openid` et `profile` aux deux applications, de préférence avec un certificat (SEC-05).
