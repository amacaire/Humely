/**
 * The Active Directory agent fleet and its deployment, as the connections page shows them. Pure: every status is derived from what Humely
 * recorded (enrollment, last signed request, last error reported by the agent), never assumed.
 */

export type AgentStatus = 'PENDING' | 'ACTIVE' | 'REVOKED';
export type RevocationReason = 'ADMIN' | 'REPLACED' | 'UNINSTALLED' | 'CONNECTION_REVOKED';
export type Agent = {
  id: string;
  name: string;
  status: AgentStatus;
  enrolledAt: string | null;
  enrollmentExpiresAt: string | null;
  lastSeenAt: string | null;
  agentVersion: string | null;
  health: { lastError?: string | null; at?: string } | null;
  revokedAt: string | null;
  hostname?: string | null;
  enrollmentKeyId?: string | null;
  keyRotatedAt?: string | null;
  revocationReason?: RevocationReason | string | null;
  createdAt?: string;
};

export const DEPLOYMENT_MODES = ['MANUAL', 'GPO', 'INTUNE', 'SCCM', 'PDQ', 'SCRIPT'] as const;
export type DeploymentMode = (typeof DEPLOYMENT_MODES)[number];
export type EnrollmentKeyState = 'ACTIVE' | 'EXPIRED' | 'EXHAUSTED' | 'REVOKED';
export type EnrollmentKey = {
  id: string;
  label: string;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  deploymentMode: DeploymentMode | string;
  settings: { runAs?: RunAs } | null;
  createdAt: string;
  state: EnrollmentKeyState;
};
export type RunAs = { mode: 'NetworkService' } | { mode: 'gMSA'; account: string };

export type ReleaseFile = { name: string; sha256: string; size: number };
export type AgentRelease =
  | { available: false }
  | { available: true; version: string; publishedAt: string; runtime: string | null; platform: string | null; minimumOs: string | null; authenticode: boolean; signedBy: string; files: ReleaseFile[]; package: { name: string; size: number }; installer?: InstallerOffer };

/** The single-file installer the API can build for this release (an unsigned executable only: appending to a signed one would break its signature). */
export type InstallerOffer = { available: true; name: string; size: number } | { available: false; reason: 'NO_EXECUTABLE' | 'SIGNED_EXECUTABLE' | 'NOT_PE' };
export const INSTALLER_UNAVAILABLE: Record<'NO_EXECUTABLE' | 'SIGNED_EXECUTABLE' | 'NOT_PE', string> = {
  NO_EXECUTABLE: 'la version publiée ne contient pas l’exécutable de l’agent',
  SIGNED_EXECUTABLE: 'l’exécutable est signé Authenticode, et y ajouter votre configuration casserait sa signature',
  NOT_PE: 'l’exécutable publié n’est pas un programme Windows valide',
};
export const installerOffer = (release: AgentRelease | undefined): InstallerOffer | null => (release?.available && release.installer ? release.installer : null);

/** Must match the API (engine/agent-deployment.ts). */
export const DEPLOYMENT_LIMITS = { maxUsesPerKey: 10, minTtlHours: 1, maxTtlHours: 168, liveAgentsPerConnection: 10 } as const;
export const GMSA_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}\\[A-Za-z0-9][A-Za-z0-9._-]{0,62}\$$/;
export const TTL_CHOICES = [
  { hours: 1, label: '1 heure' },
  { hours: 24, label: '24 heures' },
  { hours: 72, label: '3 jours' },
  { hours: 168, label: '7 jours' },
] as const;

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Versions

export function compareVersions(a: string, b: string): number {
  const parse = (v: string) => v.split(/[.+-]/).slice(0, 3).map((part) => Number.parseInt(part, 10) || 0);
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i += 1) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0) ? -1 : 1;
  return 0;
}

/** Agents before 1.2 run once a day (Node.js and a task the administrator made): they are heard from daily, not hourly. */
export const isDailyAgent = (version: string | null | undefined) => Boolean(version) && compareVersions(version as string, '1.2.0') < 0;

export const updateAvailable = (agentVersion: string | null | undefined, release: AgentRelease | undefined) =>
  Boolean(agentVersion && release?.available && compareVersions(agentVersion, release.version) < 0);

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Fleet status

export type FleetStatus = 'ONLINE' | 'OFFLINE' | 'ERROR' | 'PENDING' | 'REVOKED';

/** The scheduled task runs hourly with up to 20 minutes of random delay: silent for 2h30 means it missed two runs. Daily agents get 26 hours. */
export const SILENCE_LIMIT_MS = { hourly: 150 * 60_000, daily: 26 * 3_600_000 } as const;

export function agentFleetStatus(agent: Agent, now: number): FleetStatus {
  if (agent.status === 'REVOKED') return 'REVOKED';
  if (agent.status === 'PENDING') return 'PENDING';
  const seen = agent.lastSeenAt ? Date.parse(agent.lastSeenAt) : Number.NaN;
  if (Number.isNaN(seen)) return 'PENDING';
  const limit = isDailyAgent(agent.agentVersion) ? SILENCE_LIMIT_MS.daily : SILENCE_LIMIT_MS.hourly;
  if (now - seen > limit) return 'OFFLINE';
  if (agent.health?.lastError) return 'ERROR';
  return 'ONLINE';
}

export const FLEET_META: Record<FleetStatus, { label: string; chip: string; help: string }> = {
  ONLINE: { label: 'En ligne', chip: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30', help: 'Signe de vie reçu à l’heure prévue, aucune erreur signalée.' },
  ERROR: { label: 'En erreur', chip: 'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30', help: 'L’agent répond, mais sa dernière collecte a échoué.' },
  OFFLINE: { label: 'Hors ligne', chip: 'bg-amber-50 text-amber-900 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/30', help: 'Aucun signe de vie depuis plus longtemps que prévu : machine éteinte, tâche arrêtée ou réseau coupé.' },
  PENDING: { label: 'En attente', chip: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700', help: 'Jeton créé, machine pas encore enrôlée.' },
  REVOKED: { label: 'Révoqué', chip: 'bg-slate-100 text-slate-500 ring-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700', help: 'Cette identité est refusée par Humely.' },
};

export type FleetSummary = Record<FleetStatus, number> & { live: number };
export function fleetSummary(agents: Agent[], now: number): FleetSummary {
  const summary: FleetSummary = { ONLINE: 0, OFFLINE: 0, ERROR: 0, PENDING: 0, REVOKED: 0, live: 0 };
  for (const agent of agents) {
    summary[agentFleetStatus(agent, now)] += 1;
    if (agent.status !== 'REVOKED') summary.live += 1;
  }
  return summary;
}

/** Live first (problems before healthy ones), revoked last; most recently seen first within a group. */
export function sortFleet(agents: Agent[], now: number): Agent[] {
  const rank: Record<FleetStatus, number> = { ERROR: 0, OFFLINE: 1, PENDING: 2, ONLINE: 3, REVOKED: 4 };
  const seen = (a: Agent) => Date.parse(a.lastSeenAt ?? a.revokedAt ?? a.createdAt ?? '') || 0;
  return [...agents].sort((a, b) => rank[agentFleetStatus(a, now)] - rank[agentFleetStatus(b, now)] || seen(b) - seen(a));
}

export const REVOCATION_LABEL: Record<RevocationReason, string> = {
  ADMIN: 'révoqué par un administrateur',
  REPLACED: 'remplacé par une réinstallation de la même machine',
  UNINSTALLED: 'désinstallé de la machine',
  CONNECTION_REVOKED: 'connexion déconnectée',
};
export const revocationLabel = (reason: string | null | undefined) => (reason && reason in REVOCATION_LABEL ? REVOCATION_LABEL[reason as RevocationReason] : 'révoqué');

/** "il y a 5 min", "il y a 3 h", "il y a 2 j": an honest age, never "à l'instant" for something minutes old. */
export function ago(iso: string | null | undefined, now: number): string {
  if (!iso) return 'jamais';
  const ms = now - Date.parse(iso);
  if (Number.isNaN(ms)) return 'inconnu';
  if (ms < 60_000) return 'il y a moins d’une minute';
  if (ms < 3_600_000) return `il y a ${Math.floor(ms / 60_000)} min`;
  if (ms < 86_400_000) return `il y a ${Math.floor(ms / 3_600_000)} h`;
  return `il y a ${Math.floor(ms / 86_400_000)} j`;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Deployment keys

export const KEY_STATE_META: Record<EnrollmentKeyState, { label: string; chip: string }> = {
  ACTIVE: { label: 'Utilisable', chip: FLEET_META.ONLINE.chip },
  EXHAUSTED: { label: 'Épuisé', chip: FLEET_META.PENDING.chip },
  EXPIRED: { label: 'Expiré', chip: FLEET_META.PENDING.chip },
  REVOKED: { label: 'Révoqué', chip: FLEET_META.REVOKED.chip },
};

/** While a key made in the last 30 minutes can still enroll a machine, the page polls so the new agent appears as soon as Humely accepts it. */
export function awaitingEnrollment(keys: EnrollmentKey[] | undefined, now: number): boolean {
  return (keys ?? []).some((key) => key.state === 'ACTIVE' && key.usedCount < key.maxUses && now - Date.parse(key.createdAt) < 30 * 60_000);
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Deployment wizard

export type DeploymentDraft = { mode: DeploymentMode; label: string; maxUses: number; ttlHours: number; runAs: 'NetworkService' | 'gMSA'; gmsaAccount: string };

export function defaultDraft(mode: DeploymentMode, today: Date): DeploymentDraft {
  const date = today.toLocaleDateString('fr-FR');
  return { mode, label: `${MODE_META[mode].label} du ${date}`, maxUses: mode === 'MANUAL' ? 1 : 2, ttlHours: mode === 'MANUAL' ? 24 : 72, runAs: 'NetworkService', gmsaAccount: '' };
}

/** French reasons the draft cannot be sent, field by field; empty when it can. Same limits as the API, which checks again. */
export function draftErrors(draft: DeploymentDraft): Partial<Record<'label' | 'maxUses' | 'ttlHours' | 'gmsaAccount', string>> {
  const errors: Partial<Record<'label' | 'maxUses' | 'ttlHours' | 'gmsaAccount', string>> = {};
  const label = draft.label.trim();
  if (label.length < 2 || label.length > 120) errors.label = 'Entre 2 et 120 caractères.';
  if (!Number.isInteger(draft.maxUses) || draft.maxUses < 1 || draft.maxUses > DEPLOYMENT_LIMITS.maxUsesPerKey) errors.maxUses = `Entre 1 et ${DEPLOYMENT_LIMITS.maxUsesPerKey} machines.`;
  if (!Number.isInteger(draft.ttlHours) || draft.ttlHours < DEPLOYMENT_LIMITS.minTtlHours || draft.ttlHours > DEPLOYMENT_LIMITS.maxTtlHours) errors.ttlHours = 'Entre 1 heure et 7 jours.';
  if (draft.runAs === 'gMSA' && !GMSA_PATTERN.test(draft.gmsaAccount.trim())) errors.gmsaAccount = 'Format attendu : DOMAINE\\nom$ (le $ final désigne un compte de service géré).';
  return errors;
}

export function draftBody(draft: DeploymentDraft) {
  return {
    label: draft.label.trim(),
    maxUses: draft.maxUses,
    ttlHours: draft.ttlHours,
    mode: draft.mode,
    runAs: draft.runAs === 'gMSA' ? { mode: 'gMSA', account: draft.gmsaAccount.trim() } : { mode: 'NetworkService' },
  };
}

/** Free places on the connection: Humely refuses enrollment beyond 10 live agents. A reinstall of the same machine replaces its agent and needs none. */
export const freePlaces = (agents: Agent[]) => Math.max(0, DEPLOYMENT_LIMITS.liveAgentsPerConnection - agents.filter((a) => a.status !== 'REVOKED').length);

export const INSTALL_COMMAND = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File install.ps1';
export const UNINSTALL_COMMAND = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File uninstall.ps1';
export const AGENT_EXE = '"C:\\Program Files\\Humely\\Sentinel Agent\\HumelySentinelAgent.exe"';
export const INSTALL_LOG = 'C:\\ProgramData\\HumelySentinel\\logs\\install.log';

export type Step = { text: string; command?: string };
/** What the person downloaded: the single-file installer, or the zip package (or a deployment file beside the files of one). */
export type DeployTarget = { kind: 'installer'; file: string } | { kind: 'package'; folder: string };
export const INSTALLED_DIR = 'C:\\Program Files\\Humely\\Sentinel Agent';
export const SILENT_SWITCH = '/quiet';

const unblock = (file: string): Step => ({ text: `Après le téléchargement, retirez à ${file} la marque « provenant d’Internet » que Windows lui a posée (sinon SmartScreen peut bloquer son exécution) :`, command: `Unblock-File .\\${file}` });
const silentInstall = (file: string) => `${file} ${SILENT_SWITCH}`;
const UNINSTALL_AGENT = `${AGENT_EXE} uninstall`;

const PACKAGE_STEPS: Record<DeploymentMode, (folder: string) => Step[]> = {
  MANUAL: (folder) => [
    { text: `Copiez l’archive sur la machine membre du domaine qui hébergera l’agent, puis extrayez-la : elle contient le dossier ${folder}.` },
    { text: 'Ouvrez PowerShell en administrateur dans ce dossier et lancez :', command: INSTALL_COMMAND },
    { text: 'Le script rend 0 une fois que Humely a confirmé l’enrôlement : l’agent apparaît alors ci-dessous. Tout autre code est expliqué à l’écran et dans le journal.', command: INSTALL_LOG },
  ],
  GPO: (folder) => [
    { text: `Extrayez l’archive sur un partage lisible par les seuls comptes ordinateurs des machines ciblées (pas NETLOGON, lisible par tous), par exemple \\\\fichiers\\deploiement$\\${folder}.` },
    { text: 'Dans une GPO liée à l’OU (ou filtrée sur le groupe) des machines de l’agent : Configuration ordinateur > Stratégies > Paramètres Windows > Scripts > Démarrage, onglet Scripts PowerShell, ajoutez :', command: `\\\\fichiers\\deploiement$\\${folder}\\install.ps1` },
    { text: 'Au redémarrage suivant, le script installe et enrôle l’agent. Les démarrages suivants ne changent rien : il est idempotent.' },
    { text: 'Une fois les agents apparus ci-dessous, supprimez le dossier du partage ou révoquez le jeton.' },
  ],
  INTUNE: (folder) => [
    { text: 'Emballez le dossier extrait avec l’outil Microsoft Win32 Content Prep :', command: `IntuneWinAppUtil.exe -c .\\${folder} -s install.ps1 -o .\\sortie` },
    { text: 'Commande d’installation (comportement : Système) :', command: INSTALL_COMMAND },
    { text: 'Commande de désinstallation :', command: UNINSTALL_COMMAND },
    { text: 'Règle de détection : script personnalisé, detect.ps1 (fourni). Code de retour 0 = succès ; affectez l’application à un groupe d’appareils contenant les seules machines de l’agent.' },
  ],
  SCCM: () => [
    { text: 'Créez une application, type de déploiement « Programme d’installation par script », contenu : le dossier extrait.' },
    { text: 'Programme d’installation :', command: INSTALL_COMMAND },
    { text: 'Programme de désinstallation :', command: UNINSTALL_COMMAND },
    { text: 'Méthode de détection : script personnalisé PowerShell, detect.ps1. Installer pour le système, que l’utilisateur soit connecté ou non ; code 0 = succès.' },
  ],
  PDQ: () => [
    { text: 'Nouveau package, étape PowerShell (ou Install) pointant sur install.ps1 du dossier extrait, avec l’option « Include Entire Directory ».' },
    { text: 'Exécution en Local System (ou Deploy User administrateur), code de succès 0.' },
    { text: 'Pour désinstaller, un second package avec uninstall.ps1.' },
  ],
  SCRIPT: (folder) => [
    { text: 'Depuis le dossier où l’archive a été extraite, en administrateur des machines ciblées :', command: [
      "$machines = 'PC-ADMIN-01', 'SRV-GEST-01'",
      'foreach ($m in $machines) {',
      '  $session = New-PSSession -ComputerName $m',
      `  Copy-Item -Path .\\${folder} -Destination 'C:\\Windows\\Temp\\' -Recurse -ToSession $session -Force`,
      `  Invoke-Command -Session $session { & powershell.exe -NoProfile -ExecutionPolicy Bypass -File C:\\Windows\\Temp\\${folder}\\install.ps1; "$env:COMPUTERNAME : code $LASTEXITCODE" }`,
      `  Invoke-Command -Session $session { Remove-Item C:\\Windows\\Temp\\${folder} -Recurse -Force }`,
      '  Remove-PSSession $session',
      '}',
    ].join('\n') },
    { text: 'Chaque machine rend 0 quand Humely a confirmé son enrôlement ; le dossier temporaire, jeton compris, est ensuite effacé.' },
  ],
};

const INSTALLER_STEPS: Record<DeploymentMode, (file: string) => Step[]> = {
  MANUAL: (file) => [
    { text: `Copiez ${file} sur le poste ou le serveur membre du domaine qui hébergera l’agent, double-cliquez dessus et acceptez la demande d’autorisation administrateur.` },
    { text: 'Si Windows affiche « Windows a protégé votre ordinateur » (l’exécutable n’est pas signé par un certificat de signature de code), cliquez sur « Informations complémentaires » puis « Exécuter quand même ». Vous pouvez aussi débloquer le fichier avant, en PowerShell :', command: `Unblock-File .\\${file}` },
    { text: 'La fenêtre suit l’installation (jusqu’à 3 minutes) et se termine par « Installation terminée et confirmée par Humely » : la machine apparaît alors ci-dessous. En cas d’échec, la fenêtre et le journal disent pourquoi :', command: INSTALL_LOG },
  ],
  GPO: (file) => [
    unblock(file),
    { text: 'Déposez-le sur un partage lisible par les seuls comptes ordinateurs des machines ciblées (pas NETLOGON, lisible par tous), par exemple :', command: `\\\\fichiers\\deploiement$\\${file}` },
    { text: 'Créez un groupe de sécurité contenant les une ou deux machines de l’agent, puis une GPO filtrée sur ce groupe : Configuration ordinateur > Stratégies > Paramètres Windows > Scripts > Démarrage, onglet Scripts, Ajouter. Nom du script : le chemin ci-dessus ; paramètres :', command: SILENT_SWITCH },
    { text: 'Au redémarrage suivant, l’installateur s’exécute en SYSTEM, installe et enrôle l’agent. Les démarrages suivants ne refont rien : il reconnaît un agent déjà installé et en contact avec Humely.' },
    { text: 'Une fois les agents apparus ci-dessous, retirez le fichier du partage ou révoquez le jeton.' },
  ],
  INTUNE: (file) => [
    unblock(file),
    { text: `Placez-le seul dans un dossier (ici HumelySentinel) et emballez-le avec l’outil Microsoft Win32 Content Prep :`, command: `IntuneWinAppUtil.exe -c .\\HumelySentinel -s ${file} -o .\\sortie` },
    { text: 'Commande d’installation (comportement : Système) :', command: silentInstall(file) },
    { text: 'Commande de désinstallation :', command: UNINSTALL_AGENT },
    { text: `Règle de détection : Fichier, chemin ${INSTALLED_DIR}, fichier HumelySentinelAgent.exe, « Le fichier ou dossier existe ». Code de retour 0 = succès. Affectez l’application à un groupe d’appareils contenant les seules machines de l’agent.` },
  ],
  SCCM: (file) => [
    unblock(file),
    { text: 'Créez une application, type de déploiement « Programme d’installation par script », contenu : un dossier contenant ce seul fichier. Programme d’installation :', command: silentInstall(file) },
    { text: 'Programme de désinstallation :', command: UNINSTALL_AGENT },
    { text: `Méthode de détection : Système de fichiers, type Fichier, chemin ${INSTALLED_DIR}, nom HumelySentinelAgent.exe. Installer pour le système, que l’utilisateur soit connecté ou non ; code 0 = succès.` },
  ],
  PDQ: (file) => [
    unblock(file),
    { text: `Nouveau package, étape Install : fichier d’installation ${file}, paramètres :`, command: SILENT_SWITCH },
    { text: 'Exécution en Local System (ou Deploy User administrateur), code de succès 0.' },
    { text: 'Pour désinstaller, un second package avec une étape Command :', command: UNINSTALL_AGENT },
  ],
  SCRIPT: (file) => [
    unblock(file),
    { text: 'Depuis ce dossier, en administrateur des machines ciblées :', command: [
      "$machines = 'PC-ADMIN-01', 'SRV-GEST-01'",
      'foreach ($m in $machines) {',
      '  $session = New-PSSession -ComputerName $m',
      `  Copy-Item -Path .\\${file} -Destination 'C:\\Windows\\Temp\\' -ToSession $session -Force`,
      `  Invoke-Command -Session $session { & 'C:\\Windows\\Temp\\${file}' ${SILENT_SWITCH}; "$env:COMPUTERNAME : code $LASTEXITCODE"; Remove-Item 'C:\\Windows\\Temp\\${file}' -Force }`,
      '  Remove-PSSession $session',
      '}',
    ].join('\n') },
    { text: 'Chaque machine rend 0 quand Humely a confirmé son enrôlement ; l’installateur temporaire, jeton compris, est ensuite effacé.' },
  ],
};

export const MODE_META: Record<DeploymentMode, { label: string; summary: string; steps: (target: DeployTarget) => Step[] }> = {
  MANUAL: { label: 'Installation manuelle', summary: 'Une machine, en quelques minutes : un double-clic sur l’installateur.', steps: (t) => (t.kind === 'installer' ? INSTALLER_STEPS.MANUAL(t.file) : PACKAGE_STEPS.MANUAL(t.folder)) },
  GPO: { label: 'Stratégie de groupe (GPO)', summary: 'Script de démarrage exécuté en SYSTEM, sans intervention sur les machines.', steps: (t) => (t.kind === 'installer' ? INSTALLER_STEPS.GPO(t.file) : PACKAGE_STEPS.GPO(t.folder)) },
  INTUNE: { label: 'Microsoft Intune', summary: 'Application Win32 avec règle de détection, déployée en contexte Système.', steps: (t) => (t.kind === 'installer' ? INSTALLER_STEPS.INTUNE(t.file) : PACKAGE_STEPS.INTUNE(t.folder)) },
  SCCM: { label: 'Configuration Manager', summary: 'Application à programme d’installation, installée pour le système.', steps: (t) => (t.kind === 'installer' ? INSTALLER_STEPS.SCCM(t.file) : PACKAGE_STEPS.SCCM(t.folder)) },
  PDQ: { label: 'PDQ Deploy', summary: 'Un package exécuté en Local System.', steps: (t) => (t.kind === 'installer' ? INSTALLER_STEPS.PDQ(t.file) : PACKAGE_STEPS.PDQ(t.folder)) },
  SCRIPT: { label: 'Script PowerShell à distance', summary: 'Depuis un poste d’administration, sur une liste de machines, par WinRM.', steps: (t) => (t.kind === 'installer' ? INSTALLER_STEPS.SCRIPT(t.file) : PACKAGE_STEPS.SCRIPT(t.folder)) },
};

export const PACKAGE_FOLDER = 'HumelySentinel-Deployment';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

/** Lower-case hex SHA-256, from the browser's WebCrypto: a downloaded file is compared with the hash Humely verified before it is saved. */
export async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
