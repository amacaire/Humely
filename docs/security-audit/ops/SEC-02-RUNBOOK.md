# SEC-02 — Faire tourner l'API sans `root` : mode opératoire

**Statut : APPLIQUÉ le 2026-12-16 à 15:30**, aucun utilisateur connecté. Coupure de l'API : 1 min 17 s (15:30:03 → 15:31:20). Sauvegarde de l'ancienne unité : `/root/backups-prod/humely-api.service.20261216T152855`.

**Écarts rencontrés, à reprendre pour `humely-web` :**
1. `rsync` n'est pas installé sur l'hôte : la copie s'est faite par `tar -C /root/Humely --exclude=./.git -cf - . | tar -C /opt/humely -xpf -`.
2. `node_modules` (racine) était en `0700` : `chmod -R g-w,o-rwx` ne donne alors aucun droit au groupe, et l'API ne trouvait plus `dotenv/config`. Correctif : `chmod -R g+rX,g-w /opt/humely`, puis `.env` remis en `0600` et les trois dossiers d'écriture en `0750`. **Les commandes de l'étape 0 ci-dessous l'intègrent désormais.**

**Vérifié après la bascule :**
- processus `humely` ;
- santé 200 en direct et via nginx/HTTPS ; fichiers statiques et images déjà envoyées servis ;
- aucune erreur `EACCES`/`EROFS` ;
- écriture possible dans `public/uploads`, `storage` et `backups`, et seulement là ; `/root` masqué dans le bac à sable ;
- `pg_dump` fonctionnel sous `humely` ;
- `systemd-analyze security` : **3.0 OK**.

Non vérifié par l'application : téléversement réel par un utilisateur. Les règles du projet interdisent d'écrire des données de test en production ; l'écriture a été testée directement sur le système de fichiers.

Statut initial du document : préparé, non appliqué. À exécuter pendant une fenêtre de maintenance validée, par une personne ayant un accès console : en cas d'erreur, SSH reste disponible, il n'est pas touché. Durée estimée : 20 à 30 minutes, dont environ 2 minutes d'indisponibilité de l'API.

## Ce qui change

| Avant | Après |
|---|---|
| Processus `root` | Utilisateur système `humely`, sans shell ni privilège |
| Code exécuté depuis le dépôt git `/root/Humely` | Copie déployée dans `/opt/humely` |
| Écriture possible partout | Lecture seule, sauf `public/uploads`, `storage`, `backups` |
| `.env` lisible par root | `.env` en `0600`, propriété de `humely` |

La même démarche est recommandée ensuite pour `humely-web.service` (Next.js), dans un second temps.

## 0. Préparation (sans interruption)

```bash
# Sauvegarde de la configuration actuelle
sudo cp /etc/systemd/system/humely-api.service /root/backups-prod/humely-api.service.$(date +%Y%m%dT%H%M%S)
# Compte de service
sudo useradd --system --home-dir /opt/humely --shell /usr/sbin/nologin humely
# Copie du déploiement (le dépôt git reste en place pour le développement)
sudo mkdir -p /opt/humely
sudo tar -C /root/Humely --exclude=./.git -cf - . | sudo tar -C /opt/humely -xpf -   # rsync absent de l'hôte
sudo chown -R root:humely /opt/humely
sudo chmod -R g-w,o-rwx /opt/humely
sudo chmod -R g+rX /opt/humely   # certains dossiers (node_modules) sont en 0700 dans le dépôt
# Dossiers écrits par l'API (api/src/common/storage-paths.ts)
for d in api/public/uploads api/storage api/backups; do sudo mkdir -p /opt/humely/$d; sudo chown -R humely:humely /opt/humely/$d; sudo chmod 0750 /opt/humely/$d; done
sudo chown humely:humely /opt/humely/api/.env && sudo chmod 0600 /opt/humely/api/.env
```

Vérifier que `pg_dump` (sauvegardes de l'application) et la base restent accessibles à `humely` : l'accès passe par `DATABASE_URL`, en TCP, sans dépendance au compte Unix.

## 1. Bascule (interruption de l'API)

```bash
sudo cp /root/Humely/docs/security-audit/ops/humely-api.service /etc/systemd/system/humely-api.service
sudo systemd-analyze verify /etc/systemd/system/humely-api.service
sudo systemctl daemon-reload
sudo systemctl restart humely-api
```

## 2. Vérifications

```bash
systemctl is-active humely-api                      # active
ps -o user= -p "$(systemctl show -p MainPID --value humely-api)"   # humely
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3001/api/v1/health   # 200
journalctl -u humely-api -n 50 --no-pager | grep -iE 'EACCES|EROFS|error' || echo "aucune erreur d'accès"
systemd-analyze security humely-api | tail -1      # score d'exposition, à noter dans FINAL_VALIDATION.md
```

Puis, dans l'application :
- connexion d'un compte de test ;
- envoi d'une image dans Course Studio (écrit dans `public/uploads`) ;
- ajout d'un document à un cours (écrit dans `storage`) ;
- déclenchement d'une sauvegarde, si l'opération est disponible (écrit dans `backups`).

## 3. Retour arrière (moins d'une minute)

```bash
sudo cp /root/backups-prod/humely-api.service.<horodatage> /etc/systemd/system/humely-api.service
sudo systemctl daemon-reload && sudo systemctl restart humely-api
```

Les fichiers écrits entre-temps dans `/opt/humely/api/{public/uploads,storage,backups}` sont à recopier vers `/root/Humely/api/` avant de rendre la main.

## 4. Après la bascule

- Les déploiements suivants se font vers `/opt/humely` : `rsync` + `npm ci` + build + redémarrage, plus jamais depuis `/root`.
- SEC-10 : sortir les dumps `/root/humely-*.sql.gz` et `/root/backups-prod/*.dump` de l'hôte, après chiffrement.
