# 🚀 Démarrage rapide du développement Humely

## Scripts de lancement

Deux scripts bash sont fournis pour simplifier le démarrage :

### Démarrer tout

```bash
./start-dev.sh
```

Cela va :
1. ✅ Démarrer les conteneurs Docker (PostgreSQL, Redis)
2. ✅ Arrêter les serveurs Node.js précédents (s'il y en a)
3. ✅ Lancer l'API NestJS sur le port **3001**
4. ✅ Lancer le Web Next.js sur le port **3000**

### Arrêter tout

```bash
./stop-dev.sh
```

Arrête l'API, le Web et les conteneurs Docker.

---

## 📍 Accès après démarrage

| Service | URL | Notes |
|---------|-----|-------|
| **Web** | http://localhost:3000 | Interface principale |
| **API** | http://localhost:3001 | API REST |
| **PostgreSQL** | localhost:5432 | Base de données |
| **Redis** | localhost:6379 | Cache/Jobs |

Identifiants par défaut :
- PostgreSQL : `postgres` / `postgres`
- SMTP : factice sur 127.0.0.1:2525

---

## 📋 Consulter les logs

En temps réel dans des terminaux séparés :

```bash
# Logs de l'API
tail -f /tmp/api.log

# Logs du Web
tail -f /tmp/web.log

# Logs des conteneurs
docker compose logs -f postgres redis
```

---

## 🔧 Commandes supplémentaires

```bash
# Tests API
npm --prefix api test

# Tests Web
npm --prefix web test

# Linter API
npm --prefix api run lint

# Linter Web
npm --prefix web run lint

# Types API
cd api && npx tsc --noEmit -p tsconfig.build.json

# Migrations BD
cd api && npx drizzle-kit generate --name <name> && npx drizzle-kit migrate
```

---

## ⚠️ Points importants

- Les scripts utilisent des répertoires de logs temporaires (`/tmp/api.log`, `/tmp/web.log`)
- Docker doit être en cours d'exécution
- Les serveurs Node.js redémarrent au changement de fichier (hot reload)
- Ne modifiez pas l'API pendant qu'un test s'exécute (risque d'EPIPE)

---

## 🐳 Lancement manuel sans script

```bash
# 1. Démarrer les services Docker
docker compose up -d postgres redis

# 2. Dans un terminal
SMTP_HOST=127.0.0.1 SMTP_PORT=2525 npm --prefix api run start:dev

# 3. Dans un autre terminal
npm --prefix web run dev
```
