# SEC-10 — Chiffrer les sauvegardes de la base

**Statut : mécanisme prêt et testé, NON activé.** Il attend votre certificat : la clé qui permet de lire les sauvegardes ne doit jamais être sur ce serveur, sinon quiconque le compromet les lit aussi.

## Principe

Chaque sauvegarde est chiffrée pour le titulaire d'un certificat (OpenSSL CMS, AES-256-GCM).
- **Le serveur n'a que le certificat**, c'est-à-dire la partie publique. Il peut chiffrer, jamais déchiffrer.
- **Vous gardez la clé privée** hors du serveur : votre ordinateur, plus une copie dans un coffre ou un gestionnaire de mots de passe.
- Une sauvegarde altérée est refusée au déchiffrement.

Testé le 2026-12-16 avec un certificat jetable, avec un faux `pg_dump` (aucune donnée réelle) :

| Cas testé | Résultat |
|---|---|
| Certificat configuré | Seul le fichier chiffré est écrit (mode 600), sans aucun texte en clair à l'intérieur, et il se déchiffre à l'identique |
| Certificat illisible ou expiré | Aucune sauvegarde écrite, et l'erreur le dit |
| Chiffrement obligatoire sans certificat | Refus d'écrire une sauvegarde en clair |
| `pg_dump` en échec | Aucun fichier, même partiel |
| Déchiffrement avec une autre clé | Impossible |

Sans configuration, le comportement est inchangé.

## 1. Ce que vous faites, sur votre ordinateur (une fois)

L'entreprise n'est pas nécessaire : ce certificat sert seulement à chiffrer, pas à prouver une identité. OpenSSL est présent sur macOS et Linux, et sous Windows avec Git Bash.

```bash
openssl req -x509 -newkey rsa:4096 -days 3650 -subj "/CN=Humely sauvegardes" \
  -keyout humely-backup-key.pem -out humely-backup-cert.pem
```

- La commande demande une **phrase de passe** pour protéger la clé privée. Choisissez-en une solide et notez-la dans votre gestionnaire de mots de passe.
- `humely-backup-key.pem` est la **clé privée**. Elle ne quitte jamais votre poste : gardez-en une copie hors ligne (coffre, clé USB rangée). **Si vous la perdez, les sauvegardes chiffrées sont illisibles.**
- `humely-backup-cert.pem` est le **certificat public**. C'est le seul fichier à me donner : vous pouvez le coller ici sans risque.
- Le certificat est valable 10 ans. À son expiration, les sauvegardes s'arrêtent et le disent : il faudra en refaire un.

**Vérifiez tout de suite que la clé fonctionne** avant de me donner le certificat :

```bash
echo test > t.txt
openssl cms -encrypt -binary -aes-256-gcm -in t.txt -out t.cms -outform DER humely-backup-cert.pem
openssl cms -decrypt -binary -inform DER -in t.cms -inkey humely-backup-key.pem    # doit afficher « test »
```

## 2. Ce que je fais ensuite, sur le serveur (environ 5 minutes, sans coupure)

1. Déposer le certificat dans `/opt/humely/backup-cert.pem` (`root:humely`, mode 640).
2. Déployer le code qui reconnaît les fichiers chiffrés dans la liste d'administration des sauvegardes. Il est déjà commité sur la branche `securite/sentinel-audit`, mais pas encore en production.
3. Ajouter à `humely-api.service`, et non au `.env` :
   ```ini
   Environment=BACKUP_ENCRYPTION_CERT=/opt/humely/backup-cert.pem
   Environment=BACKUP_REQUIRE_ENCRYPTION=true
   ```
   puis lancer `systemctl daemon-reload` et `systemctl restart humely-api`.
4. Déclencher une sauvegarde et vérifier qu'il en sort un `humely-<date>.sql.gz.cms` adressé à votre certificat.
5. **Vous** déchiffrez cette sauvegarde sur votre poste. C'est la seule preuve qu'elle est restaurable, et le serveur ne peut pas la faire lui-même.
6. Seulement alors, chiffrer et supprimer les anciennes sauvegardes en clair :
   ```bash
   api/scripts/encrypt-existing-backups.sh /opt/humely/backup-cert.pem \
     /opt/humely/api/backups /root/backups-prod /root/humely-20261213T145444Z.sql.gz --delete-plaintext
   ```
   Le script contrôle chaque copie (structure CMS et destinataire) avant de supprimer l'original. Il ne rechiffre jamais un fichier déjà chiffré.

## 3. Restaurer une sauvegarde (sur votre poste)

```bash
openssl cms -decrypt -binary -inform DER -in humely-<date>.sql.gz.cms -inkey humely-backup-key.pem -out humely-<date>.sql.gz
gunzip humely-<date>.sql.gz           # → humely-<date>.sql, à restaurer avec psql
```

Les dumps manuels `*.dump.cms` (format `pg_dump -Fc`) se déchiffrent de la même façon, puis se restaurent avec `pg_restore`.

## Ce qui reste après l'activation

Les sauvegardes chiffrées sont toujours **sur le même serveur** : une panne de disque les emporte avec la base. Il faudra les copier ailleurs (stockage objet, autre serveur), dès que vous aurez choisi une destination. Comme elles sont chiffrées, cette destination n'a pas besoin d'être de confiance.
