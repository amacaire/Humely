#Requires -Version 5.1
<#
  Humely Sentinel: read-only Active Directory collector.

  Reads the attributes listed in $UserProperties and the membership of the sensitive groups, for the current domain only, and writes one JSON document to standard output.
  It writes nothing to the directory: it only uses LDAP searches. It reads no password, no hash and no secret attribute (none of them is requested).
  It takes no parameter and runs under the identity of the scheduled task (a gMSA by preference), through integrated authentication: no directory password is stored anywhere.

  On failure it writes HUMELY_ERROR:<CODE> to standard error and exits non-zero.
#>
[CmdletBinding()]
param()
Set-StrictMode -Version 3.0
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

function Fail([string]$Code) {
  [Console]::Error.WriteLine("HUMELY_ERROR:$Code")
  exit 1
}

$UserProperties = @('objectGUID', 'objectSid', 'sAMAccountName', 'userPrincipalName', 'displayName', 'userAccountControl', 'objectClass', 'whenCreated', 'lastLogonTimestamp', 'pwdLastSet', 'primaryGroupID', 'adminCount', 'servicePrincipalName', 'msDS-AllowedToDelegateTo', 'distinguishedName')
$PageSize = 1000

function Get-Value($Properties, [string]$Name) {
  $values = $Properties[$Name.ToLowerInvariant()]
  if ($null -eq $values -or $values.Count -eq 0) { return $null }
  return $values[0]
}
function Convert-Sid($Bytes) {
  if ($null -eq $Bytes) { return $null }
  return (New-Object System.Security.Principal.SecurityIdentifier -ArgumentList @(, [byte[]]$Bytes), 0).Value
}
function New-Searcher([string]$Base, [string]$Filter, [string[]]$Properties) {
  $searcher = New-Object System.DirectoryServices.DirectorySearcher
  $searcher.SearchRoot = New-Object System.DirectoryServices.DirectoryEntry("LDAP://$Base")
  $searcher.Filter = $Filter
  $searcher.PageSize = $PageSize
  $searcher.SearchScope = 'Subtree'
  foreach ($property in $Properties) { [void]$searcher.PropertiesToLoad.Add($property) }
  return $searcher
}

try {
  $rootDse = New-Object System.DirectoryServices.DirectoryEntry('LDAP://RootDSE')
  $defaultContext = [string]$rootDse.Properties['defaultNamingContext'].Value
  $configContext = [string]$rootDse.Properties['configurationNamingContext'].Value
  $rootContext = [string]$rootDse.Properties['rootDomainNamingContext'].Value
  if (-not $defaultContext) { Fail 'AD_UNREACHABLE' }
} catch {
  Fail 'AD_UNREACHABLE'
}

$completeUsers = $true
$completeGroups = $true
try {
  $domainEntry = New-Object System.DirectoryServices.DirectoryEntry("LDAP://$defaultContext")
  $domainSid = (New-Object System.Security.Principal.SecurityIdentifier -ArgumentList @(, [byte[]]$domainEntry.Properties['objectSid'].Value), 0).Value
  $dnsName = (($defaultContext -split ',') | ForEach-Object { $_ -replace '^DC=', '' }) -join '.'
  $forestName = (($rootContext -split ',') | ForEach-Object { $_ -replace '^DC=', '' }) -join '.'
  $netbios = $null
  $partition = New-Searcher "CN=Partitions,$configContext" "(&(objectClass=crossRef)(nCName=$defaultContext))" @('nETBIOSName')
  $found = $partition.FindOne()
  if ($found) { $netbios = [string](Get-Value $found.Properties 'nETBIOSName') }

  # Accounts: people and managed service accounts. Computers are not collected.
  $users = New-Object System.Collections.Generic.List[object]
  $guidByDn = @{}
  $userFilter = '(|(&(objectCategory=person)(objectClass=user))(objectClass=msDS-GroupManagedServiceAccount)(objectClass=msDS-ManagedServiceAccount))'
  $userSearcher = New-Searcher $defaultContext $userFilter $UserProperties
  $results = $userSearcher.FindAll()
  foreach ($result in $results) {
    $p = $result.Properties
    $guid = ([guid][byte[]](Get-Value $p 'objectGUID')).ToString()
    $dn = [string](Get-Value $p 'distinguishedName')
    $guidByDn[$dn.ToLowerInvariant()] = $guid
    $created = Get-Value $p 'whenCreated'
    $users.Add([ordered]@{
      objectGuid = $guid
      objectSid = Convert-Sid (Get-Value $p 'objectSid')
      samAccountName = [string](Get-Value $p 'sAMAccountName')
      userPrincipalName = [string](Get-Value $p 'userPrincipalName')
      displayName = [string](Get-Value $p 'displayName')
      userAccountControl = [int](Get-Value $p 'userAccountControl')
      objectClass = @($p['objectclass'] | ForEach-Object { [string]$_ })
      whenCreated = $(if ($created) { ([datetime]$created).ToUniversalTime().ToString('o') } else { $null })
      lastLogonTimestamp = [string](Get-Value $p 'lastLogonTimestamp')
      pwdLastSet = [string](Get-Value $p 'pwdLastSet')
      primaryGroupId = $(if ($null -ne (Get-Value $p 'primaryGroupID')) { [int](Get-Value $p 'primaryGroupID') } else { $null })
      adminCount = $(if ($null -ne (Get-Value $p 'adminCount')) { [int](Get-Value $p 'adminCount') } else { 0 })
      # Only whether they exist: the service names themselves are not needed.
      hasSpn = ($p['serviceprincipalname'].Count -gt 0)
      hasAllowedToDelegateTo = ($p['msds-allowedtodelegateto'].Count -gt 0)
    })
  }
  $results.Dispose()
} catch [System.UnauthorizedAccessException] {
  Fail 'AD_ACCESS_DENIED'
} catch {
  Fail 'AD_READ_FAILED'
}

# Sensitive groups, by SID so that a renamed or translated group is still found. Enterprise and Schema Admins only exist in the forest root domain: absent elsewhere, which is expected.
$Sensitive = @{
  "$domainSid-512" = 'DOMAIN_ADMINS'; "$domainSid-519" = 'ENTERPRISE_ADMINS'; "$domainSid-518" = 'SCHEMA_ADMINS'; "$domainSid-520" = 'GROUP_POLICY_CREATOR_OWNERS'
  "$domainSid-526" = 'KEY_ADMINS'; "$domainSid-527" = 'ENTERPRISE_KEY_ADMINS'
  'S-1-5-32-544' = 'ADMINISTRATORS'; 'S-1-5-32-548' = 'ACCOUNT_OPERATORS'; 'S-1-5-32-549' = 'SERVER_OPERATORS'; 'S-1-5-32-550' = 'PRINT_OPERATORS'; 'S-1-5-32-551' = 'BACKUP_OPERATORS'
}
$GroupProperties = @('objectGUID', 'objectSid', 'sAMAccountName', 'distinguishedName')

# `member` holds at most 1500 values in one answer: ranged retrieval reads the rest.
function Get-Members([string]$Dn) {
  $members = New-Object System.Collections.Generic.List[string]
  $low = 0
  $step = 1500
  while ($true) {
    $attribute = "member;range=$low-$($low + $step - 1)"
    $searcher = New-Object System.DirectoryServices.DirectorySearcher
    $searcher.SearchRoot = New-Object System.DirectoryServices.DirectoryEntry("LDAP://$($Dn -replace '/', '\/')")
    $searcher.SearchScope = 'Base'
    $searcher.Filter = '(objectClass=*)'
    [void]$searcher.PropertiesToLoad.Add($attribute)
    $result = $searcher.FindOne()
    if (-not $result) { break }
    $name = @($result.Properties.PropertyNames | Where-Object { $_ -like 'member;range=*' }) | Select-Object -First 1
    if (-not $name) { break }
    foreach ($value in $result.Properties[$name]) { $members.Add([string]$value) }
    if ($name -like '*-`*') { break }
    $low += $result.Properties[$name].Count
  }
  return , $members
}

$groups = New-Object System.Collections.Generic.List[object]
$seen = @{}
$queue = New-Object System.Collections.Generic.Queue[object]

function Add-Group($Result, [string]$Key) {
  $p = $Result.Properties
  $dn = [string](Get-Value $p 'distinguishedName')
  if ($script:seen.ContainsKey($dn.ToLowerInvariant())) { return }
  $script:seen[$dn.ToLowerInvariant()] = $true
  $script:queue.Enqueue([pscustomobject]@{ Dn = $dn; Key = $Key; Guid = ([guid][byte[]](Get-Value $p 'objectGUID')).ToString(); Sid = Convert-Sid (Get-Value $p 'objectSid'); Name = [string](Get-Value $p 'sAMAccountName') })
}

try {
  foreach ($sid in $Sensitive.Keys) {
    $searcher = New-Searcher $defaultContext "(&(objectClass=group)(objectSid=$sid))" $GroupProperties
    $found = $searcher.FindOne()
    if ($found) { Add-Group $found $Sensitive[$sid] }
  }
  $dnsAdmins = (New-Searcher $defaultContext '(&(objectClass=group)(sAMAccountName=DnsAdmins))' $GroupProperties).FindOne()
  if ($dnsAdmins) { Add-Group $dnsAdmins 'DNS_ADMINS' }

  while ($queue.Count -gt 0) {
    $group = $queue.Dequeue()
    $memberGuids = New-Object System.Collections.Generic.List[string]
    $foreign = 0
    foreach ($memberDn in (Get-Members $group.Dn)) {
      $lower = $memberDn.ToLowerInvariant()
      if ($guidByDn.ContainsKey($lower)) { $memberGuids.Add($guidByDn[$lower]); continue }
      if ($lower -like '*,cn=foreignsecurityprincipals,*' -or $lower -notlike "*,$($defaultContext.ToLowerInvariant())") { $foreign++; continue }
      # A member that is not a known account: a nested group to follow, or an object out of scope (a computer).
      $escaped = $memberDn -replace '\\', '\5c' -replace '\(', '\28' -replace '\)', '\29' -replace '\*', '\2a'
      $nested = (New-Searcher $defaultContext "(&(objectClass=group)(distinguishedName=$escaped))" $GroupProperties).FindOne()
      if ($nested) {
        $memberGuids.Add(([guid][byte[]](Get-Value $nested.Properties 'objectGUID')).ToString())
        Add-Group $nested $null
      }
    }
    $groups.Add([ordered]@{ objectGuid = $group.Guid; objectSid = $group.Sid; name = $group.Name; sensitiveKey = $group.Key; memberGuids = @($memberGuids); foreignMembers = $foreign })
  }
} catch [System.UnauthorizedAccessException] {
  $completeGroups = $false
} catch {
  $completeGroups = $false
}

[ordered]@{
  domain = [ordered]@{ dnsName = $dnsName; netbiosName = $netbios; sid = $domainSid; forestName = $forestName }
  users = $users
  groups = $groups
  complete = [ordered]@{ users = $completeUsers; groups = $completeGroups }
} | ConvertTo-Json -Depth 6 -Compress
