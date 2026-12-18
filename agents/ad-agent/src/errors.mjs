/**
 * Every failure the agent can report, as a stable code, a process exit code and a sentence an administrator can act on. The same table drives the CLI,
 * install.ps1 (which passes exit codes through to GPO, Intune, ConfigMgr or PDQ), the diagnostic report and the documentation.
 * Messages never carry a token, a key, an account name or anything read from the directory.
 */
export const EXIT = Object.freeze({
  OK: 0,
  FAILURE: 1,
  USAGE: 2,
  CONFIG_INVALID: 3,
  NOT_INSTALLED: 4,
  NOT_ENROLLED: 5,
  ADMIN_REQUIRED: 7,
  UNSUPPORTED_PLATFORM: 8,
  NOT_DOMAIN_JOINED: 9,
  TOKEN_INVALID: 10,
  TOKEN_EXPIRED: 11,
  TOKEN_EXHAUSTED: 12,
  TOKEN_REVOKED: 13,
  AGENT_REVOKED: 14,
  AGENT_LIMIT: 15,
  MODULE_UNAVAILABLE: 16,
  NETWORK: 20,
  DNS: 21,
  TLS: 22,
  CLOCK_SKEW: 23,
  SERVER: 24,
  AD_ACCESS: 30,
  AD_UNREACHABLE: 31,
  COLLECTOR: 32,
  CREDENTIAL: 40,
  CREDENTIAL_EXPOSED: 41,
  UPDATE_REJECTED: 50,
  TASK: 60,
  TIMEOUT: 61,
});

/** code -> [exit code, message for an administrator]. */
const CATALOGUE = {
  USAGE: [EXIT.USAGE, 'Commande ou option inconnue. Lancez « HumelySentinelAgent.exe help ».'],
  CONFIG_MISSING: [EXIT.NOT_INSTALLED, 'Aucune configuration trouvée : l’agent n’est pas installé sur cette machine (lancez install.ps1 ou « HumelySentinelAgent.exe install »).'],
  CONFIG_INVALID: [EXIT.CONFIG_INVALID, 'La configuration de l’agent est invalide. Réinstallez l’agent avec un package téléchargé depuis Humely.'],
  DEPLOYMENT_INVALID: [EXIT.CONFIG_INVALID, 'Le fichier humely-deployment.json est absent ou invalide. Téléchargez un nouveau package depuis Humely (Sentinel > Connexions).'],
  NOT_ENROLLED: [EXIT.NOT_ENROLLED, 'L’agent est installé mais pas encore enrôlé.'],
  ENROLLMENT_PENDING: [EXIT.NOT_ENROLLED, 'L’enrôlement est en attente : la tâche planifiée ne l’a pas encore effectué.'],
  ADMIN_REQUIRED: [EXIT.ADMIN_REQUIRED, 'Cette opération demande une console ou un contexte administrateur (ou SYSTEM).'],
  NOT_DOMAIN_JOINED: [EXIT.NOT_DOMAIN_JOINED, 'Cette machine n’est pas membre d’un domaine Active Directory : l’agent n’y lirait rien. Installez-le sur un poste ou un serveur du domaine.'],
  ELEVATION_REFUSED: [EXIT.ADMIN_REQUIRED, 'L’élévation a été refusée : l’installation demande un compte administrateur de la machine.'],
  UNSUPPORTED_PLATFORM: [EXIT.UNSUPPORTED_PLATFORM, 'Cette opération n’existe que sous Windows (Windows Server 2016 / Windows 10 ou plus récent, 64 bits).'],
  NO_TOKEN: [EXIT.TOKEN_INVALID, 'Aucun jeton d’enrôlement fourni.'],
  TOKEN_FORMAT: [EXIT.TOKEN_INVALID, 'Le jeton d’enrôlement n’a pas le bon format (il commence par hse_).'],
  AGENT_UNAUTHORIZED: [EXIT.TOKEN_INVALID, 'Humely a refusé la requête : jeton inconnu, déjà utilisé ou expiré, ou identité d’agent inconnue.'],
  ENROLLMENT_KEY_EXPIRED: [EXIT.TOKEN_EXPIRED, 'Le jeton de déploiement a expiré. Générez un nouveau package dans Humely.'],
  ENROLLMENT_KEY_EXHAUSTED: [EXIT.TOKEN_EXHAUSTED, 'Le jeton de déploiement a déjà servi pour le nombre de machines prévu. Générez un nouveau package ou augmentez le nombre de machines.'],
  ENROLLMENT_KEY_REVOKED: [EXIT.TOKEN_REVOKED, 'Le jeton de déploiement a été révoqué dans Humely.'],
  AGENT_REVOKED: [EXIT.AGENT_REVOKED, 'Cet agent a été révoqué dans Humely. Réinstallez-le avec un nouveau package pour lui donner une nouvelle identité.'],
  AGENT_LIMIT: [EXIT.AGENT_LIMIT, 'Nombre maximal d’agents atteint pour cette connexion Active Directory : révoquez un agent inutile dans Humely.'],
  PUBLIC_KEY_REQUIRED: [EXIT.TOKEN_INVALID, 'Humely exige une clé publique : version de l’agent trop ancienne.'],
  INVALID_PUBLIC_KEY: [EXIT.CREDENTIAL, 'La clé publique de l’agent a été refusée.'],
  MODULE_DISABLED: [EXIT.MODULE_UNAVAILABLE, 'Le module Sentinel n’est pas actif pour cette organisation.'],
  ORGANIZATION_SUSPENDED: [EXIT.MODULE_UNAVAILABLE, 'L’organisation est suspendue dans Humely.'],
  NETWORK: [EXIT.NETWORK, 'Humely est injoignable (connexion refusée, coupée ou trop lente). Vérifiez l’accès HTTPS sortant (443) et le proxy.'],
  DNS_FAILURE: [EXIT.DNS, 'Le nom du serveur Humely ne se résout pas. Vérifiez le DNS de la machine.'],
  TLS_CERTIFICATE_INVALID: [EXIT.TLS, 'Le certificat présenté pour Humely n’est pas reconnu. Un proxy d’inspection TLS doit voir son autorité racine installée dans le magasin Windows de la machine.'],
  AGENT_CLOCK_SKEW: [EXIT.CLOCK_SKEW, 'L’horloge de la machine est décalée de plus de 5 minutes : corrigez la synchronisation de l’heure (w32tm /resync).'],
  SERVER_ERROR: [EXIT.SERVER, 'Humely a répondu par une erreur. Réessayez plus tard ; si cela persiste, contactez le support avec le rapport de diagnostic.'],
  UPLOAD_REFUSED: [EXIT.SERVER, 'Humely a refusé une partie de l’envoi.'],
  AD_UNREACHABLE: [EXIT.AD_UNREACHABLE, 'L’annuaire Active Directory est injoignable depuis cette machine (contrôleur de domaine, DNS, machine hors domaine ?).'],
  AD_ACCESS_DENIED: [EXIT.AD_ACCESS, 'L’identité de l’agent n’a pas le droit de lire l’annuaire.'],
  AD_READ_FAILED: [EXIT.AD_ACCESS, 'La lecture de l’annuaire a échoué.'],
  COLLECTOR_FAILED: [EXIT.COLLECTOR, 'Le collecteur PowerShell a échoué.'],
  COLLECTOR_INVALID_OUTPUT: [EXIT.COLLECTOR, 'Le collecteur PowerShell a produit un résultat illisible ou interrompu.'],
  COLLECTOR_MISSING: [EXIT.COLLECTOR, 'Le script collecteur est absent : réinstallez l’agent.'],
  COLLECTOR_TAMPERED: [EXIT.COLLECTOR, 'Le script collecteur installé ne correspond pas à celui de cette version de l’agent : il a été modifié. Réinstallez l’agent.'],
  CREDENTIAL_INVALID: [EXIT.CREDENTIAL, 'Le fichier d’identité de l’agent est illisible. Réinstallez l’agent avec un nouveau package.'],
  CREDENTIAL_PROTECTION_FAILED: [EXIT.CREDENTIAL, 'La protection DPAPI de la clé a échoué : l’agent doit tourner sous l’identité qui l’a enrôlé.'],
  CREDENTIAL_FILE_EXPOSED: [EXIT.CREDENTIAL_EXPOSED, 'Le fichier d’identité de l’agent est lisible par des groupes larges : restreignez ses droits (réinstaller les corrige).'],
  UPDATE_SIGNATURE_INVALID: [EXIT.UPDATE_REJECTED, 'La mise à jour n’est pas signée par Humely : refusée.'],
  UPDATE_HASH_MISMATCH: [EXIT.UPDATE_REJECTED, 'Le fichier de mise à jour ne correspond pas à son empreinte signée : refusé.'],
  UPDATE_DOWNGRADE: [EXIT.UPDATE_REJECTED, 'Cette version est plus ancienne que celle installée : retour arrière refusé.'],
  UPDATE_INVALID: [EXIT.UPDATE_REJECTED, 'Le package de mise à jour est incomplet ou illisible.'],
  TASK_REGISTRATION_FAILED: [EXIT.TASK, 'La tâche planifiée n’a pas pu être créée (compte d’exécution introuvable, droit « Ouvrir une session en tant que tâche » manquant ?).'],
  TASK_FAILED: [EXIT.TASK, 'La tâche planifiée de l’agent a échoué. Consultez les journaux dans C:\\ProgramData\\HumelySentinel\\logs.'],
  INSTALL_TIMEOUT: [EXIT.TIMEOUT, 'L’agent est installé, mais Humely n’a reçu aucun signe de vie de sa tâche planifiée dans le délai. Consultez « HumelySentinelAgent.exe status » et le journal (C:\\ProgramData\\HumelySentinel\\logs).'],
  BUSY: [EXIT.FAILURE, 'Une autre exécution de l’agent est en cours.'],
  UNKNOWN: [EXIT.FAILURE, 'Erreur inattendue.'],
};

export function describe(code) {
  const entry = CATALOGUE[code] ?? CATALOGUE.UNKNOWN;
  return { code: CATALOGUE[code] ? code : 'UNKNOWN', exitCode: entry[0], message: entry[1] };
}

export const knownCodes = () => Object.keys(CATALOGUE);

/** An error carrying a catalogue code. `detail` is for the log only and must never hold a secret. */
export class AgentError extends Error {
  constructor(code, detail) {
    super(describe(code).message);
    this.code = code;
    this.detail = detail;
  }
}

/** Server codes that only mean something once a valid token or key was presented (the server says nothing else to strangers). */
const SERVER_CODES = new Set(['AGENT_UNAUTHORIZED', 'AGENT_REVOKED', 'AGENT_CLOCK_SKEW', 'AGENT_LIMIT', 'ENROLLMENT_KEY_EXPIRED', 'ENROLLMENT_KEY_EXHAUSTED', 'ENROLLMENT_KEY_REVOKED', 'PUBLIC_KEY_REQUIRED', 'INVALID_PUBLIC_KEY', 'MODULE_DISABLED', 'ORGANIZATION_SUSPENDED']);

/** Any thrown value -> a catalogue code. */
export function codeOf(error) {
  if (!error) return 'UNKNOWN';
  if (error instanceof AgentError) return error.code;
  if (typeof error.status === 'number') {
    if (SERVER_CODES.has(error.code)) return error.code;
    if (error.status === 401) return 'AGENT_UNAUTHORIZED';
    if (error.status === 402 || error.status === 403) return 'MODULE_DISABLED';
    if (error.status >= 500) return 'SERVER_ERROR';
    return 'UPLOAD_REFUSED';
  }
  if (typeof error.code === 'string' && CATALOGUE[error.code]) return error.code;
  return 'UNKNOWN';
}
