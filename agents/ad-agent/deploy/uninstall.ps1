#Requires -Version 5.1
<#
.SYNOPSIS
  Désinstalle l'agent Active Directory de Humely Sentinel. Silencieux et idempotent (rien à faire : succès).

.DESCRIPTION
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1 [-KeepData]

  L'agent révoque d'abord sa propre identité dans Humely (s'il le peut), puis la tâche planifiée, les données (%ProgramData%\HumelySentinel, sauf
  -KeepData) et le programme sont supprimés. Fonctionne aussi pour une installation antérieure à la version 1.2.0 (tâche « Humely Sentinel »).
  Codes de sortie : 0 succès ; 7 droits administrateur requis ; autre : voir la documentation.
#>
[CmdletBinding()]
param([switch]$KeepData)
Set-StrictMode -Version 3.0
$ErrorActionPreference = 'Stop'

if ($env:PROCESSOR_ARCHITEW6432 -eq 'AMD64') {
  $forward = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $PSCommandPath)
  if ($KeepData) { $forward += '-KeepData' }
  & (Join-Path $env:windir 'sysnative\WindowsPowerShell\v1.0\powershell.exe') @forward
  exit $LASTEXITCODE
}

$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { Write-Output 'Exécutez ce script en administrateur ou en SYSTEM.'; exit 7 }

$InstallDir = Join-Path ${env:ProgramFiles} 'Humely\Sentinel Agent'
$Exe = Join-Path $InstallDir 'HumelySentinelAgent.exe'
$DataDir = Join-Path $env:ProgramData 'HumelySentinel'

try {
  if (Test-Path -LiteralPath $Exe) {
    $arguments = @('uninstall')
    if ($KeepData) { $arguments += '--keep-data' }
    & $Exe @arguments 2>&1 | ForEach-Object { Write-Output ([string]$_) }
    $code = $LASTEXITCODE
    if ($code -ne 0) { Write-Output "La désinstallation par l'agent a rendu le code $code : nettoyage direct." }
    Start-Sleep -Seconds 6
  }
  # Whatever is left (an older installation, or an interrupted one).
  foreach ($task in @(@{ Path = '\Humely\'; Name = 'Sentinel Agent' }, @{ Path = '\'; Name = 'Humely Sentinel' })) {
    Unregister-ScheduledTask -TaskPath $task.Path -TaskName $task.Name -Confirm:$false -ErrorAction SilentlyContinue
  }
  if (Test-Path -LiteralPath $InstallDir) { Remove-Item -LiteralPath $InstallDir -Recurse -Force -ErrorAction SilentlyContinue }
  $legacyDir = Join-Path ${env:ProgramFiles} 'HumelySentinel'
  if (Test-Path -LiteralPath (Join-Path $legacyDir 'src\cli.mjs')) { Remove-Item -LiteralPath $legacyDir -Recurse -Force -ErrorAction SilentlyContinue }
  if (-not $KeepData -and (Test-Path -LiteralPath $DataDir)) { Remove-Item -LiteralPath $DataDir -Recurse -Force }
  if (Test-Path -LiteralPath $InstallDir) { Write-Output "Le dossier $InstallDir n'a pas pu être supprimé entièrement : il le sera au prochain redémarrage ou à la main."; exit 1 }
  Write-Output 'Agent Humely Sentinel désinstallé.'
  exit 0
} catch {
  Write-Output ("Erreur : " + $_.Exception.Message)
  exit 1
}
