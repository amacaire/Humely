# Runs the real collector (collector/Collect-AdSnapshot.ps1) end to end against an in-memory directory. System.DirectoryServices and SecurityIdentifier only
# exist on Windows: New-Object is shadowed for those three types, with stand-ins that keep their constructor signatures and result collections.
# What it proves: the script's own logic under PowerShell's binder and strict mode. It does not prove LDAP, rights or Windows PowerShell 5.1 behaviour.
#   pwsh -NoProfile -File test/collector-fake-directory.ps1            (exit 0 and the JSON Lines of the fake domain)
Add-Type -TypeDefinition @'
using System; using System.Collections; using System.Collections.Generic; using System.Text.RegularExpressions;
public class FakeSid {
  public string Value;
  public FakeSid(byte[] b, int o) { long a = 0; for (int i = 2; i < 8; i++) a = (a << 8) | b[o + i]; Value = "S-" + b[o] + "-" + a; for (int i = 0; i < b[o + 1]; i++) Value += "-" + BitConverter.ToUInt32(b, o + 8 + 4 * i); }
  public FakeSid(string s) { Value = s; }
  public static byte[] Bytes(string s) { var p = s.Split('-'); var b = new byte[8 + 4 * (p.Length - 3)]; b[0] = 1; b[1] = (byte)(p.Length - 3); b[7] = byte.Parse(p[2]); for (int i = 3; i < p.Length; i++) Array.Copy(BitConverter.GetBytes(uint.Parse(p[i])), 0, b, 8 + 4 * (i - 3), 4); return b; }
}
public class FakeValues : ReadOnlyCollectionBase { public FakeValues(object[] v) { InnerList.AddRange(v); } public object this[int i] { get { return InnerList[i]; } } }
public class FakeProps : DictionaryBase {
  public FakeValues this[string n] { get { var k = n.ToLowerInvariant(); return InnerHashtable.Contains(k) ? (FakeValues)InnerHashtable[k] : new FakeValues(new object[0]); } }
  public ICollection PropertyNames { get { return InnerHashtable.Keys; } }
  public void Set(string n, object[] v) { InnerHashtable[n.ToLowerInvariant()] = new FakeValues(v); }
}
public class FakeResult { public FakeProps Properties = new FakeProps(); }
public class FakeResults : List<FakeResult>, IDisposable { public void Dispose() {} }
public class FakeValue { public object Value; }
public class FakeEntry { public string Path; public Dictionary<string, FakeValue> Properties = new Dictionary<string, FakeValue>(StringComparer.OrdinalIgnoreCase); }
public class FakeObject { public string Dn; public string[] Classes; public Dictionary<string, object[]> Attributes = new Dictionary<string, object[]>(StringComparer.OrdinalIgnoreCase); public List<string> Members = new List<string>(); }
public static class FakeDirectory {
  public static List<FakeObject> Objects = new List<FakeObject>();
}
public class FakeSearcher {
  public FakeEntry SearchRoot; public string Filter; public int PageSize; public string SearchScope; public ArrayList PropertiesToLoad = new ArrayList();
  static FakeResult Make(FakeObject o) { var r = new FakeResult(); foreach (var a in o.Attributes) r.Properties.Set(a.Key, a.Value); r.Properties.Set("distinguishedName", new object[] { o.Dn }); r.Properties.Set("objectClass", Array.ConvertAll(o.Classes, c => (object)c)); return r; }
  public FakeResults FindAll() {
    var list = new FakeResults();
    var bas = SearchRoot.Path.Substring(7).Replace("\\/", "/");
    foreach (var item in PropertiesToLoad) {
      var range = Regex.Match((string)item, @"^member;range=(\d+)-(\d+)$");
      if (!range.Success) continue;
      var group = FakeDirectory.Objects.Find(o => o.Dn == bas); var result = new FakeResult();
      int low = int.Parse(range.Groups[1].Value), high = int.Parse(range.Groups[2].Value);
      if (group != null && low < group.Members.Count) { bool last = high >= group.Members.Count - 1; var slice = group.Members.GetRange(low, Math.Min(high, group.Members.Count - 1) - low + 1); result.Properties.Set("member;range=" + low + "-" + (last ? "*" : high.ToString()), Array.ConvertAll(slice.ToArray(), m => (object)m)); }
      list.Add(result); return list;
    }
    foreach (var o in FakeDirectory.Objects) {
      bool match;
      Match m;
      if (Filter == "(objectClass=domainDNS)") match = o.Dn == bas;
      else if ((m = Regex.Match(Filter, @"^\(&\(objectClass=crossRef\)\(nCName=(.+)\)\)$")).Success) match = o.Attributes.ContainsKey("nCName") && (string)o.Attributes["nCName"][0] == m.Groups[1].Value;
      else if (Filter.Contains("objectCategory=person")) match = Array.IndexOf(o.Classes, "computer") < 0 && (Array.IndexOf(o.Classes, "user") >= 0 || Array.IndexOf(o.Classes, "msDS-GroupManagedServiceAccount") >= 0);
      else if ((m = Regex.Match(Filter, @"^\(&\(objectClass=group\)\(objectSid=(.+)\)\)$")).Success) match = Array.IndexOf(o.Classes, "group") >= 0 && new FakeSid((byte[])o.Attributes["objectSid"][0], 0).Value == m.Groups[1].Value;
      else if ((m = Regex.Match(Filter, @"^\(&\(objectClass=group\)\(sAMAccountName=(.+)\)\)$")).Success) match = Array.IndexOf(o.Classes, "group") >= 0 && (string)o.Attributes["sAMAccountName"][0] == m.Groups[1].Value;
      else if ((m = Regex.Match(Filter, @"^\(distinguishedName=(.+)\)$")).Success) match = o.Dn == m.Groups[1].Value.Replace("\\28", "(").Replace("\\29", ")").Replace("\\2a", "*").Replace("\\5c", "\\");
      else throw new InvalidOperationException("unexpected filter " + Filter);
      if (match) list.Add(Make(o));
    }
    return list;
  }
  public FakeResult FindOne() { var all = FindAll(); return all.Count > 0 ? all[0] : null; }
}
'@

$base = 'DC=lab,DC=local'
$sid = 'S-1-5-21-1111111111-2222222222-3333333333'
function Add-Fake([string]$Dn, [string[]]$Classes, [hashtable]$Attributes, [string[]]$Members = @()) {
  $o = [FakeObject]::new(); $o.Dn = $Dn; $o.Classes = $Classes
  foreach ($k in $Attributes.Keys) { $o.Attributes[$k] = [object[]]@(, $Attributes[$k]) }
  foreach ($m in $Members) { $o.Members.Add($m) }
  [FakeDirectory]::Objects.Add($o)
}
function New-Account([string]$Name, [int]$Rid, [string[]]$Classes = @('top', 'person', 'organizationalPerson', 'user'), [hashtable]$Extra = @{}) {
  $attributes = @{ objectGUID = [guid]::NewGuid().ToByteArray(); objectSid = [FakeSid]::Bytes("$sid-$Rid"); sAMAccountName = $Name; userAccountControl = 512; whenCreated = [datetime]'2025-01-01'; lastLogonTimestamp = [long]133800000000000000; pwdLastSet = [long]133800000000000000; primaryGroupID = 513; accountExpires = [long]0 }
  foreach ($k in $Extra.Keys) { $attributes[$k] = $Extra[$k] }
  Add-Fake "CN=$Name,CN=Users,$base" $Classes $attributes
}
function New-Group([string]$Name, [string]$Sid, [string[]]$Members) {
  Add-Fake "CN=$Name,CN=Users,$base" @('top', 'group') @{ objectGUID = [guid]::NewGuid().ToByteArray(); objectSid = [FakeSid]::Bytes($Sid); sAMAccountName = $Name } $Members
}
Add-Fake $base @('domainDNS') @{ minPwdLength = 7; pwdHistoryLength = 24; maxPwdAge = [long]-36288000000000; lockoutThreshold = 0; pwdProperties = 1; 'ms-DS-MachineAccountQuota' = 10 }
Add-Fake "CN=LAB,CN=Partitions,CN=Configuration,$base" @('crossRef') @{ nCName = $base; nETBIOSName = 'LAB' }
New-Account 'Administrator' 500 -Extra @{ adminCount = 1; userPrincipalName = 'administrator@lab.local'; displayName = 'Admin (lab)' }
New-Account 'Guest' 501 -Extra @{ userAccountControl = 66082 }
New-Account 'svc-sql' 1103 -Extra @{ servicePrincipalName = 'MSSQLSvc/sql.lab.local' }
New-Account 'gmsa$' 1104 -Classes @('top', 'computer', 'msDS-GroupManagedServiceAccount')
[FakeDirectory]::Objects[-1].Classes = @('top', 'msDS-GroupManagedServiceAccount')
Add-Fake "CN=PC-01,CN=Computers,$base" @('top', 'person', 'user', 'computer') @{ objectGUID = [guid]::NewGuid().ToByteArray() }
New-Group 'Domain Admins' "$sid-512" @("CN=Administrator,CN=Users,$base", "CN=Ops (nested),CN=Users,$base", "CN=PC-01,CN=Computers,$base", "CN=S-1-5-21-9,CN=ForeignSecurityPrincipals,$base")
New-Group 'Ops (nested)' "$sid-1200" @("CN=svc-sql,CN=Users,$base")
New-Group 'Administrators' 'S-1-5-32-544' @("CN=Domain Admins,CN=Users,$base")
New-Group 'DnsAdmins' "$sid-1101" @()
$many = 1..1600 | ForEach-Object { "CN=u$_,CN=Users,$base" }
1..1600 | ForEach-Object { New-Account "u$_" (2000 + $_) }
New-Group 'Print Operators' 'S-1-5-32-550' $many

function global:New-Object {
  param([Parameter(Position = 0)][string]$TypeName, [Parameter(Position = 1)][object[]]$ArgumentList)
  switch ($TypeName) {
    'System.Security.Principal.SecurityIdentifier' { return Microsoft.PowerShell.Utility\New-Object -TypeName FakeSid -ArgumentList $ArgumentList }
    'System.DirectoryServices.DirectorySearcher' { return [FakeSearcher]::new() }
    'System.DirectoryServices.DirectoryEntry' {
      $entry = [FakeEntry]::new(); $entry.Path = [string]$ArgumentList[0]
      $values = @{}
      if ($entry.Path -eq 'LDAP://RootDSE') { $values = @{ defaultNamingContext = $base; configurationNamingContext = "CN=Configuration,$base"; rootDomainNamingContext = $base } }
      elseif ($entry.Path -eq "LDAP://$base") { $values = @{ objectSid = [FakeSid]::Bytes($sid) } }
      foreach ($k in $values.Keys) { $v = [FakeValue]::new(); $v.Value = $values[$k]; $entry.Properties[$k] = $v }
      return $entry
    }
    default {
      if ($null -eq $ArgumentList) { return , (Microsoft.PowerShell.Utility\New-Object -TypeName $TypeName) }
      return , (Microsoft.PowerShell.Utility\New-Object -TypeName $TypeName -ArgumentList $ArgumentList)
    }
  }
}

& (Join-Path $PSScriptRoot '../collector/Collect-AdSnapshot.ps1')
