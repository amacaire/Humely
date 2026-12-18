#Requires -Version 5.1
<#
.SYNOPSIS
  Installe, met à niveau ou répare l'agent Active Directory de Humely Sentinel. Silencieux, idempotent, sans paramètre obligatoire.

.DESCRIPTION
  Point d'entrée unique pour GPO (script de démarrage), Intune (application Win32), Configuration Manager, PDQ Deploy, une session distante
  PowerShell ou une installation à la main. Exécuté en administrateur ou en SYSTEM, depuis le dossier du package :

    powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install.ps1

  Ce qu'il fait :
    1. vérifie les prérequis (Windows 64 bits, Windows Server 2016 / Windows 10 ou plus, PowerShell 5.1, droits administrateur, machine du domaine) ;
    2. vérifie l'intégrité du package (empreinte SHA-256 et, si présente, signature Authenticode de HumelySentinelAgent.exe) ;
    3. si une version plus ancienne est installée, la fait vérifier la nouvelle (signature Humely, pas de retour arrière) avant de la remplacer ;
    4. lance « HumelySentinelAgent.exe install », qui place les fichiers, restreint les droits NTFS, crée la tâche planifiée et enrôle la machine ;
    5. attend que Humely confirme l'enrôlement et le premier signe de vie, puis rend le code de sortie de l'agent.

  Une seconde exécution ne crée ni seconde installation ni second agent : une machine déjà enrôlée garde son identité.
  Le jeton d'enrôlement est lu dans humely-deployment.json, jamais passé en argument ni écrit dans le journal.

.PARAMETER DeploymentFile
  Le fichier de déploiement généré par Humely. Par défaut : humely-deployment.json à côté de ce script.
.PARAMETER WaitSeconds
  Délai d'attente de la confirmation par Humely (défaut 180). 0 : ne pas attendre.
.PARAMETER Reenroll
  Force un nouvel enrôlement (nouvelle identité ; l'ancienne est remplacée dans Humely).
.PARAMETER RequireSignature
  Refuse un exécutable sans signature Authenticode valide.

.NOTES
  Codes de sortie : 0 succès ; 7 droits administrateur requis ; 8 système non pris en charge ; 9 machine hors domaine ; 3 fichier de déploiement
  invalide ; 10 à 16 enrôlement refusé (jeton invalide, expiré, épuisé, révoqué, agent révoqué, limite atteinte, module inactif) ; 20 à 24 réseau,
  DNS, certificat, horloge, serveur ; 40-41 identité locale ; 50 package non vérifié ; 60 tâche planifiée ; 61 confirmation non reçue dans le délai.
  Journal : %ProgramData%\HumelySentinel\logs\install.log
#>
[CmdletBinding()]
param(
  [string]$DeploymentFile = (Join-Path $PSScriptRoot 'humely-deployment.json'),
  [ValidateRange(0, 3600)][int]$WaitSeconds = 180,
  [switch]$Reenroll,
  [switch]$RequireSignature
)
Set-StrictMode -Version 3.0
$ErrorActionPreference = 'Stop'

# A 32-bit host (some deployment tools) would see the 32-bit Program Files and System32: start again in 64-bit PowerShell.
if ($env:PROCESSOR_ARCHITEW6432 -eq 'AMD64') {
  $native = Join-Path $env:windir 'sysnative\WindowsPowerShell\v1.0\powershell.exe'
  $forward = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $PSCommandPath, '-DeploymentFile', $DeploymentFile, '-WaitSeconds', $WaitSeconds)
  if ($Reenroll) { $forward += '-Reenroll' }
  if ($RequireSignature) { $forward += '-RequireSignature' }
  & $native @forward
  exit $LASTEXITCODE
}

$DataDir = Join-Path $env:ProgramData 'HumelySentinel'
$LogDir = Join-Path $DataDir 'logs'
$LogFile = Join-Path $LogDir 'install.log'
$InstalledExe = Join-Path ${env:ProgramFiles} 'Humely\Sentinel Agent\HumelySentinelAgent.exe'
$PackageExe = Join-Path $PSScriptRoot 'HumelySentinelAgent.exe'

function Write-InstallLog([string]$Level, [string]$Message) {
  # Tokens never reach this function; the filter is a second safety net.
  $clean = $Message -replace 'hse_[A-Za-z0-9_-]{8,}', 'hse_[REDACTED]'
  $line = '{0} {1} {2}' -f (Get-Date).ToUniversalTime().ToString('o'), $Level, $clean
  try {
    if (-not (Test-Path -LiteralPath $LogDir)) { New-Item -ItemType Directory -Path $LogDir -Force | Out-Null }
    Add-Content -LiteralPath $LogFile -Value $line -Encoding UTF8
  } catch {
    # The log file is best effort: an unwritable log must not stop the installation; the line still goes to the console below.
    $null = $_
  }
  # Write-Host, not Write-Output: the line must not become part of a function's return value (Invoke-Agent returns an exit code).
  Write-Host $line
}

function Stop-Install([int]$Code, [string]$Message) {
  Write-InstallLog 'ERROR' "$Message (code $Code)"
  exit $Code
}

function Get-Sha256([string]$Path) {
  return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}

function Invoke-Agent([string]$Exe, [string[]]$Arguments) {
  Write-InstallLog 'INFO' ("> HumelySentinelAgent.exe " + ($Arguments -join ' '))
  $output = & $Exe @Arguments 2>&1
  $code = $LASTEXITCODE
  foreach ($line in $output) { Write-InstallLog 'INFO' ("  " + [string]$line) }
  return $code
}

try {
  Write-InstallLog 'INFO' "Humely Sentinel : installation depuis $PSScriptRoot (utilisateur $([Security.Principal.WindowsIdentity]::GetCurrent().Name))"

  # 1. Prerequisites
  if (-not [Environment]::Is64BitOperatingSystem) { Stop-Install 8 'Windows 64 bits requis.' }
  $os = Get-CimInstance -ClassName Win32_OperatingSystem
  if ([int]$os.BuildNumber -lt 14393) { Stop-Install 8 "Windows Server 2016 / Windows 10 (build 14393) ou plus récent requis ; trouvé : $($os.Caption) build $($os.BuildNumber)." }
  if ($PSVersionTable.PSVersion -lt [version]'5.1') { Stop-Install 8 'PowerShell 5.1 ou plus récent requis.' }
  $principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
  if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { Stop-Install 7 'Exécutez ce script en administrateur (ou en SYSTEM via votre outil de déploiement).' }
  $computer = Get-CimInstance -ClassName Win32_ComputerSystem
  if (-not $computer.PartOfDomain) { Stop-Install 9 "Cette machine n'est pas membre d'un domaine Active Directory : l'agent ne pourrait rien lire." }
  if ($computer.DomainRole -ge 4) { Write-InstallLog 'WARN' 'Cette machine est un contrôleur de domaine : Humely recommande un serveur membre (moins de privilèges exposés).' }

  # 2. Package integrity
  if (-not (Test-Path -LiteralPath $PackageExe)) { Stop-Install 50 'HumelySentinelAgent.exe est absent du package.' }
  $sums = Join-Path $PSScriptRoot 'SHA256SUMS'
  if (Test-Path -LiteralPath $sums) {
    $expected = (Get-Content -LiteralPath $sums | Where-Object { $_ -match '\sHumelySentinelAgent\.exe$' } | Select-Object -First 1) -replace '\s.*$', ''
    $actual = Get-Sha256 $PackageExe
    if ($expected -ne $actual) { Stop-Install 50 "Empreinte de HumelySentinelAgent.exe inattendue ($actual) : package altéré ou incomplet." }
    Write-InstallLog 'INFO' "Empreinte SHA-256 vérifiée : $actual"
  } else {
    Write-InstallLog 'WARN' 'SHA256SUMS absent : empreinte non vérifiée. Comparez-la avec celle affichée dans Humely.'
  }
  $signature = Get-AuthenticodeSignature -LiteralPath $PackageExe
  switch ($signature.Status) {
    'Valid' { Write-InstallLog 'INFO' "Signature Authenticode valide : $($signature.SignerCertificate.Subject)" }
    'NotSigned' {
      if ($RequireSignature) { Stop-Install 50 'Exécutable non signé (Authenticode) et -RequireSignature demandé.' }
      Write-InstallLog 'WARN' "Exécutable sans signature Authenticode : son intégrité repose sur l'empreinte SHA-256 publiée par Humely."
    }
    default { Stop-Install 50 "Signature Authenticode invalide ($($signature.Status)) : package refusé." }
  }

  if (-not (Test-Path -LiteralPath $DeploymentFile)) {
    if (-not (Test-Path -LiteralPath $InstalledExe)) { Stop-Install 3 "Fichier de déploiement introuvable : $DeploymentFile. Téléchargez le package depuis Humely (Sentinel > Connexions)." }
    Write-InstallLog 'WARN' "Pas de fichier de déploiement : réparation de l'installation existante."
  }

  # 3. Upgrade, verified by the installed (already trusted) version
  $agentArgs = @('install', '--wait', [string]$WaitSeconds, '--no-prompt')
  if (Test-Path -LiteralPath $DeploymentFile) { $agentArgs += @('--deployment', $DeploymentFile) }
  if ($Reenroll) { $agentArgs += '--reenroll' }
  $packageVersion = [version]((& $PackageExe version) | Select-Object -First 1)
  $runner = $PackageExe
  if (Test-Path -LiteralPath $InstalledExe) {
    $installedVersion = [version]((& $InstalledExe version) | Select-Object -First 1)
    Write-InstallLog 'INFO' "Version installée $installedVersion, version du package $packageVersion"
    if ($packageVersion -gt $installedVersion) {
      $code = Invoke-Agent -Exe $InstalledExe -Arguments @('update', '--package', $PSScriptRoot)
      if ($code -ne 0) { Stop-Install $code 'La version installée a refusé la mise à jour (signature, empreinte ou version).' }
    }
    $runner = $InstalledExe
  } else {
    Write-InstallLog 'INFO' "Nouvelle installation, version $packageVersion"
  }

  # 4-5. Install, enroll, wait for Humely's confirmation
  $code = Invoke-Agent -Exe $runner -Arguments $agentArgs
  if ($code -ne 0) { Stop-Install $code "L'installation n'a pas abouti : voir les lignes ci-dessus et « HumelySentinelAgent.exe diagnose »." }
  Write-InstallLog 'INFO' 'Agent installé, enrôlé et confirmé par Humely.'
  exit 0
} catch {
  Stop-Install 1 ("Erreur inattendue : " + $_.Exception.Message)
}
