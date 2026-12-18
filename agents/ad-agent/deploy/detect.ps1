#Requires -Version 5.1
<#
  Règle de détection pour Intune (application Win32) et Configuration Manager (méthode de détection par script).
  « Installé » = l'exécutable de la version __VERSION__ ou plus récente est en place, sa tâche planifiée existe et la machine a une identité d'agent.
  Convention des deux outils : code 0 ET une ligne écrite = détecté ; code 0 sans rien écrire = non détecté.
#>
$ErrorActionPreference = 'SilentlyContinue'
$exe = Join-Path ${env:ProgramFiles} 'Humely\Sentinel Agent\HumelySentinelAgent.exe'
$credential = Join-Path $env:ProgramData 'HumelySentinel\credential.json'
if (-not (Test-Path -LiteralPath $exe) -or -not (Test-Path -LiteralPath $credential)) { exit 0 }
if (-not (Get-ScheduledTask -TaskPath '\Humely\' -TaskName 'Sentinel Agent')) { exit 0 }
$installed = [version]((& $exe version) | Select-Object -First 1)
if ($installed -ge [version]'__VERSION__') { Write-Output "Humely Sentinel Agent $installed"; exit 0 }
exit 0
