#Requires -Version 5.1
<#
  Humely Sentinel: read-only Active Directory collector.

  Reads the attributes listed in $UserProperties and the membership of the sensitive groups, for the current domain only, and writes one JSON line per object to standard output (JSON Lines: domain, users, groups, then a closing "complete" line).
  It writes nothing to the directory: it only uses LDAP searches. It reads no password, no hash and no secret attribute (none of them is requested).
  It takes no parameter and runs under the identity of the scheduled task (a gMSA by preference), through integrated authentication: no directory password is stored anywhere.

  On failure it writes HUMELY_ERROR:<CODE> to standard error and exits non-zero, preceded by HUMELY_DETAIL: the step, the exception type and its HRESULT
  (never the message, which may name directory objects).
#>
[CmdletBinding()]
param()
Set-StrictMode -Version 3.0
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

$Step = 'rootdse'
function Fail([string]$Code, $Failure = $null) {
  if ($null -ne $Failure) {
    $exception = $Failure.Exception
    while ($null -ne $exception.InnerException) { $exception = $exception.InnerException }
    [Console]::Error.WriteLine("HUMELY_DETAIL:step=$($script:Step);type=$($exception.GetType().Name);hresult=0x$('{0:X8}' -f $exception.HResult)")
  }
  [Console]::Error.WriteLine("HUMELY_ERROR:$Code")
  exit 1
}

# PERF-03: one JSON line per object, written as soon as it is read (JSON Lines), instead of the whole directory held in memory and serialised in one
# block by ConvertTo-Json (slow and memory-hungry on PowerShell 5.1 for tens of thousands of accounts). The agent reassembles the lines.
function Emit([string]$Kind, $Object) {
  $Object['kind'] = $Kind
  [Console]::Out.WriteLine((ConvertTo-Json -InputObject $Object -Depth 4 -Compress))
}

$UserProperties = @('objectGUID', 'objectSid', 'sAMAccountName', 'userPrincipalName', 'displayName', 'userAccountControl', 'objectClass', 'whenCreated', 'lastLogonTimestamp', 'pwdLastSet', 'primaryGroupID', 'adminCount', 'servicePrincipalName', 'msDS-AllowedToDelegateTo', 'distinguishedName', 'accountExpires')
$PageSize = 1000

function Get-Value($Properties, [string]$Name) {
  $values = $Properties[$Name.ToLowerInvariant()]
  if ($null -eq $values -or $values.Count -eq 0) { return $null }
  return $values[0]
}
function Convert-Sid($Bytes) {
  if ($null -eq $Bytes) { return $null }
  return (New-Object System.Security.Principal.SecurityIdentifier -ArgumentList ([byte[]]$Bytes), 0).Value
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
  Fail 'AD_UNREACHABLE' $_
}

# The collector claims completeness only for what it read without error. Accounts whose mandatory attributes were unreadable are dropped by the
# agent's normalisation, which then withdraws the claim (agents/ad-agent/src/normalize.mjs): the two together decide, never this flag alone.
$completeUsers = $true
$completeGroups = $true
try {
  $Step = 'domain_sid'
  $domainEntry = New-Object System.DirectoryServices.DirectoryEntry("LDAP://$defaultContext")
  $domainSid = Convert-Sid $domainEntry.Properties['objectSid'].Value
  $dnsName = (($defaultContext -split ',') | ForEach-Object { $_ -replace '^DC=', '' }) -join '.'
  $forestName = (($rootContext -split ',') | ForEach-Object { $_ -replace '^DC=', '' }) -join '.'
  $netbios = $null
  # FUN-06: the domain's default password policy and machine account quota, read on the domain object itself. A searcher (not DirectoryEntry.Properties)
  # returns the large integers (maxPwdAge) as Int64 rather than COM objects. Anything unreadable stays null: the controls then say "unknown".
  $policy = $null
  try {
    $policySearcher = New-Searcher $defaultContext '(objectClass=domainDNS)' @('minPwdLength', 'pwdHistoryLength', 'maxPwdAge', 'lockoutThreshold', 'pwdProperties', 'ms-DS-MachineAccountQuota')
    $policySearcher.SearchScope = 'Base'
    $domainObject = $policySearcher.FindOne()
    if ($domainObject) {
      $dp = $domainObject.Properties
      $asInt = { param($name) $value = Get-Value $dp $name; if ($null -ne $value) { [int]$value } else { $null } }
      $policy = [ordered]@{
        minPwdLength = & $asInt 'minPwdLength'; pwdHistoryLength = & $asInt 'pwdHistoryLength'; lockoutThreshold = & $asInt 'lockoutThreshold'
        pwdProperties = & $asInt 'pwdProperties'; machineAccountQuota = & $asInt 'ms-DS-MachineAccountQuota'
        maxPwdAge = $(if ($null -ne (Get-Value $dp 'maxPwdAge')) { [string](Get-Value $dp 'maxPwdAge') } else { $null })
      }
    }
  } catch {
    $policy = $null
  }
  $Step = 'partition'
  $partition = New-Searcher "CN=Partitions,$configContext" "(&(objectClass=crossRef)(nCName=$defaultContext))" @('nETBIOSName')
  $found = $partition.FindOne()
  if ($found) { $netbios = [string](Get-Value $found.Properties 'nETBIOSName') }
  Emit 'domain' ([ordered]@{ dnsName = $dnsName; netbiosName = $netbios; sid = $domainSid; forestName = $forestName; policy = $policy })

  # Accounts: people and managed service accounts. Computers are not collected.
  $Step = 'accounts'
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
    Emit 'user' ([ordered]@{
      objectGuid = $guid
      objectSid = Convert-Sid (Get-Value $p 'objectSid')
      samAccountName = [string](Get-Value $p 'sAMAccountName')
      userPrincipalName = [string](Get-Value $p 'userPrincipalName')
      displayName = [string](Get-Value $p 'displayName')
      # [int]$null is 0 in PowerShell: an unreadable value must stay null, so that the account is skipped and the collection declared incomplete (FUN-03).
      userAccountControl = $(if ($null -ne (Get-Value $p 'userAccountControl')) { [int](Get-Value $p 'userAccountControl') } else { $null })
      objectClass = @($p['objectclass'] | ForEach-Object { [string]$_ })
      whenCreated = $(if ($created) { ([datetime]$created).ToUniversalTime().ToString('o') } else { $null })
      lastLogonTimestamp = [string](Get-Value $p 'lastLogonTimestamp')
      pwdLastSet = [string](Get-Value $p 'pwdLastSet')
      # FUN-06: FILETIME like pwdLastSet; 0 or the largest value mean "never expires" (normalised by the agent).
      accountExpires = [string](Get-Value $p 'accountExpires')
      primaryGroupId = $(if ($null -ne (Get-Value $p 'primaryGroupID')) { [int](Get-Value $p 'primaryGroupID') } else { $null })
      adminCount = $(if ($null -ne (Get-Value $p 'adminCount')) { [int](Get-Value $p 'adminCount') } else { 0 })
      # Only whether they exist: the service names themselves are not needed.
      hasSpn = ($p['serviceprincipalname'].Count -gt 0)
      hasAllowedToDelegateTo = ($p['msds-allowedtodelegateto'].Count -gt 0)
    })
  }
  $results.Dispose()
} catch [System.UnauthorizedAccessException] {
  Fail 'AD_ACCESS_DENIED' $_
} catch {
  Fail 'AD_READ_FAILED' $_
}

# Sensitive groups, by SID so that a renamed or translated group is still found. Enterprise and Schema Admins only exist in the forest root domain: absent elsewhere, which is expected.
$Sensitive = @{
  "$domainSid-512" = 'DOMAIN_ADMINS'; "$domainSid-519" = 'ENTERPRISE_ADMINS'; "$domainSid-518" = 'SCHEMA_ADMINS'; "$domainSid-520" = 'GROUP_POLICY_CREATOR_OWNERS'
  "$domainSid-526" = 'KEY_ADMINS'; "$domainSid-527" = 'ENTERPRISE_KEY_ADMINS'
  'S-1-5-32-544' = 'ADMINISTRATORS'; 'S-1-5-32-548' = 'ACCOUNT_OPERATORS'; 'S-1-5-32-549' = 'SERVER_OPERATORS'; 'S-1-5-32-550' = 'PRINT_OPERATORS'; 'S-1-5-32-551' = 'BACKUP_OPERATORS'
  # FUN-07: domain controllers (498 and 519-like groups only exist in the forest root), certificate publishers, replication, and Protected Users (read for
  # its members: it protects, it grants nothing).
  "$domainSid-516" = 'DOMAIN_CONTROLLERS'; "$domainSid-521" = 'READONLY_DOMAIN_CONTROLLERS'; "$domainSid-498" = 'ENTERPRISE_READONLY_DOMAIN_CONTROLLERS'
  "$domainSid-517" = 'CERT_PUBLISHERS'; 'S-1-5-32-552' = 'REPLICATOR'; "$domainSid-525" = 'PROTECTED_USERS'
}
# Groups without a well-known SID, found by name: renamed or translated, they are missed (a stated limit). Exchange's historically held WriteDACL on the domain.
$SensitiveByName = [ordered]@{ 'DnsAdmins' = 'DNS_ADMINS'; 'Exchange Windows Permissions' = 'EXCHANGE_WINDOWS_PERMISSIONS'; 'Organization Management' = 'EXCHANGE_ORGANIZATION_MANAGEMENT' }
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
  foreach ($name in $SensitiveByName.Keys) {
    $escapedName = $name -replace '\\', '\5c' -replace '\(', '\28' -replace '\)', '\29' -replace '\*', '\2a'
    $byName = (New-Searcher $defaultContext "(&(objectClass=group)(sAMAccountName=$escapedName))" $GroupProperties).FindOne()
    if ($byName) { Add-Group $byName $SensitiveByName[$name] }
  }

  while ($queue.Count -gt 0) {
    $group = $queue.Dequeue()
    $memberGuids = New-Object System.Collections.Generic.List[string]
    $foreign = 0
    $computers = 0
    $otherMembers = 0
    $unresolved = 0
    foreach ($memberDn in (Get-Members $group.Dn)) {
      $lower = $memberDn.ToLowerInvariant()
      if ($guidByDn.ContainsKey($lower)) { $memberGuids.Add($guidByDn[$lower]); continue }
      if ($lower -like '*,cn=foreignsecurityprincipals,*' -or $lower -notlike "*,$($defaultContext.ToLowerInvariant())") { $foreign++; continue }
      # A member that is not a collected account: a nested group to follow, a computer, another kind of object, or an object this identity cannot read.
      # None of them is dropped silently (FUN-01): each is counted, and one that cannot be read withdraws the completeness of the groups.
      $escaped = $memberDn -replace '\\', '\5c' -replace '\(', '\28' -replace '\)', '\29' -replace '\*', '\2a'
      $found = (New-Searcher $defaultContext "(distinguishedName=$escaped)" ($GroupProperties + 'objectClass')).FindOne()
      if (-not $found) { $unresolved++; continue }
      $classes = @($found.Properties['objectclass'] | ForEach-Object { ([string]$_).ToLowerInvariant() })
      if ($classes -contains 'group') {
        $memberGuids.Add(([guid][byte[]](Get-Value $found.Properties 'objectGUID')).ToString())
        Add-Group $found $null
      } elseif ($classes -contains 'computer') {
        $computers++
      } elseif ($classes -contains 'user') {
        # A person-type account missing from the inventory read a moment ago: the two reads disagree, nothing can be concluded about it.
        $unresolved++
      } else {
        $otherMembers++
      }
    }
    if ($unresolved -gt 0) { $completeGroups = $false }
    Emit 'group' ([ordered]@{ objectGuid = $group.Guid; objectSid = $group.Sid; name = $group.Name; sensitiveKey = $group.Key; memberGuids = @($memberGuids); foreignMembers = $foreign; computerMembers = $computers; otherMembers = $otherMembers; unresolvedMembers = $unresolved })
  }
} catch [System.UnauthorizedAccessException] {
  $completeGroups = $false
} catch {
  $completeGroups = $false
}

# Last line: without it, the agent treats the output as cut short (COLLECTOR_INVALID_OUTPUT), never as a complete collection.
Emit 'complete' ([ordered]@{ users = $completeUsers; groups = $completeGroups })
