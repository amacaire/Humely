/* Audit probes for the AD agent's normalisation — what the Node side does with the values the PowerShell collector actually emits. */
import { normalizeUser, normalizeSnapshot } from '../../../agents/ad-agent/src/normalize.mjs';

const base = { objectGuid: '11111111-1111-4111-8111-111111111111', objectSid: 'S-1-5-21-1-2-3-1101', samAccountName: 'x', objectClass: ['user'], primaryGroupId: 513, adminCount: 0, hasSpn: false, hasAllowedToDelegateTo: false };
// Collect-AdSnapshot.ps1 line 84: userAccountControl = [int](Get-Value ...). In PowerShell, [int]$null is 0, so an unreadable UAC arrives as 0, never as null.
const unreadableUac = normalizeUser({ ...base, userAccountControl: 0 });
console.log('A1 UAC unreadable (PS emits 0) ->', { skipped: unreadableUac === null, enabled: unreadableUac?.enabled, passwordNotRequired: unreadableUac?.passwordNotRequired, preAuthNotRequired: unreadableUac?.preAuthNotRequired });
// Same snapshot: completeness is still claimed.
const snap = normalizeSnapshot({ domain: { dnsName: 'corp.example' }, users: [{ ...base, userAccountControl: 0 }], groups: [], complete: { users: true, groups: true } });
console.log('A2 snapshot completeness with that account ->', snap.complete);
// Reversible encryption (0x80), DES-only (0x200000), NOT_DELEGATED (0x100000), SMARTCARD_REQUIRED (0x40000): read by nobody.
const flags = normalizeUser({ ...base, userAccountControl: 0x200 | 0x80 | 0x200000 });
console.log('A3 fields derived from UAC 0x200|0x80|0x200000 ->', Object.keys(flags).filter((k) => typeof flags[k] === 'boolean'));
