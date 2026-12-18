import { execFileSync } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deploymentDocument, DEPLOYMENT_LIMITS, enrollmentKeyRefusal, enrollmentKeyState, GMSA_PATTERN, parseRunAs } from './agent-deployment';
import { compareVersions, ReleaseError, sha256Hex, verifyPackageZip, verifyReleaseManifest } from './agent-release';
import { UPLOAD_LIMITS } from './ad-protocol';
import { appendEntryTail, centralEntries, readZipLayout } from './zip-append';

const now = new Date('2026-12-17T12:00:00Z');
const key = (over: Partial<{ revokedAt: Date | null; expiresAt: Date; usedCount: number; maxUses: number }> = {}) => ({ revokedAt: null, expiresAt: new Date(now.getTime() + 3_600_000), usedCount: 0, maxUses: 3, ...over });

describe('deployment keys', () => {
  it('accepts a live key with uses left', () => {
    expect(enrollmentKeyRefusal(key(), now)).toBeNull();
    expect(enrollmentKeyState(key({ usedCount: 2 }), now)).toBe('ACTIVE');
  });
  it('refuses a revoked key first, then an expired one, then an exhausted one', () => {
    expect(enrollmentKeyRefusal(key({ revokedAt: now, expiresAt: new Date(0), usedCount: 9 }), now)).toBe('ENROLLMENT_KEY_REVOKED');
    expect(enrollmentKeyRefusal(key({ expiresAt: now, usedCount: 9 }), now)).toBe('ENROLLMENT_KEY_EXPIRED');
    expect(enrollmentKeyRefusal(key({ usedCount: 3 }), now)).toBe('ENROLLMENT_KEY_EXHAUSTED');
    expect(enrollmentKeyState(key({ usedCount: 3 }), now)).toBe('EXHAUSTED');
  });
  it('expires at the exact instant', () => {
    expect(enrollmentKeyRefusal(key({ expiresAt: new Date(now.getTime() + 1) }), now)).toBeNull();
    expect(enrollmentKeyRefusal(key({ expiresAt: now }), now)).toBe('ENROLLMENT_KEY_EXPIRED');
  });
  it('never lets one key enroll more machines than a connection may have live agents', () => {
    expect(DEPLOYMENT_LIMITS.maxUsesPerKey).toBeLessThanOrEqual(UPLOAD_LIMITS.liveAgentsPerConnection);
    expect(DEPLOYMENT_LIMITS.maxTtlHours).toBeLessThanOrEqual(7 * 24);
  });
});

describe('run-as identity', () => {
  it('defaults to NETWORK SERVICE and accepts a gMSA only', () => {
    expect(parseRunAs(undefined)).toEqual({ mode: 'NetworkService' });
    expect(parseRunAs({ mode: 'gMSA', account: ' CORP\\svc-humely$ ' })).toEqual({ mode: 'gMSA', account: 'CORP\\svc-humely$' });
    expect(parseRunAs({ mode: 'gMSA', account: 'CORP\\alice' })).toBeNull();
    expect(parseRunAs({ mode: 'gMSA', account: 'CORP\\svc"; calc; "$' })).toBeNull();
    expect(parseRunAs({ mode: 'System' })).toBeNull();
    expect(GMSA_PATTERN.test('svc-humely$')).toBe(false);
  });
});

describe('deployment document', () => {
  it('carries the token, its expiry and no other secret', () => {
    const doc = deploymentDocument({ apiUrl: 'https://app.humely.fr', token: 'hse_abc', expiresAt: now, maxUses: 2, connectionLabel: 'Siège', organizationName: 'Org', runAs: { mode: 'NetworkService' }, mode: 'GPO' });
    expect(doc).toMatchObject({ schema: 1, apiUrl: 'https://app.humely.fr', enrollmentToken: 'hse_abc', expiresAt: now.toISOString(), maxMachines: 2, runAs: { mode: 'NetworkService' } });
    expect(Object.keys(doc).filter((k) => /secret|private|password/i.test(k))).toEqual([]);
  });
});

/** An archive built entry by entry with appendEntryTail, starting from an empty one. */
function buildZip(files: Array<[string, Buffer]>) {
  let zip = Buffer.alloc(22);
  zip.writeUInt32LE(0x06054b50, 0);
  for (const [name, data] of files) {
    const layout = readZipLayout(zip, zip.length);
    const tail = appendEntryTail(layout, zip.subarray(layout.centralOffset, layout.centralOffset + layout.centralSize), name, data, now);
    zip = Buffer.concat([zip.subarray(0, layout.centralOffset), tail]);
  }
  return zip;
}

describe('zip append', () => {
  it('produces an archive that standard tools read back intact', () => {
    const zip = buildZip([['P/a.txt', Buffer.from('alpha')], ['P/b.bin', Buffer.alloc(100_000, 7)], ['P/humely-deployment.json', Buffer.from('{"schema":1}')]]);
    const layout = readZipLayout(zip, zip.length);
    expect(layout.entries).toBe(3);
    expect(centralEntries(zip.subarray(layout.centralOffset, layout.centralOffset + layout.centralSize)).map((e) => e.name)).toEqual(['P/a.txt', 'P/b.bin', 'P/humely-deployment.json']);
    const dir = mkdtempSync(join(tmpdir(), 'zip-append-'));
    try {
      writeFileSync(join(dir, 'x.zip'), zip);
      const listing = execFileSync('python3', ['-I', '-c', 'import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(z.read("P/humely-deployment.json").decode())', join(dir, 'x.zip')]).toString();
      expect(listing.trim()).toBe('{"schema":1}');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it('refuses something that is not a zip', () => {
    expect(() => readZipLayout(Buffer.from('not a zip at all, not at all'), 28)).toThrow('not a zip archive');
  });
});

describe('release verification', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const keys = [{ id: 'test', publicKey: publicKey.export({ format: 'der', type: 'spki' }).toString('base64') }];
  const exe = Buffer.from('MZ fake executable');
  const manifest = { product: 'humely-sentinel-agent', version: '1.2.0', publishedAt: now.toISOString(), files: [{ name: 'HumelySentinelAgent.exe', sha256: sha256Hex(exe), size: exe.length }] };
  const manifestBytes = Buffer.from(JSON.stringify(manifest));
  const signature = sign(null, manifestBytes, privateKey).toString('base64');

  it('accepts a manifest signed by a published key', () => {
    expect(verifyReleaseManifest(manifestBytes, signature, keys)).toMatchObject({ version: '1.2.0', keyId: 'test' });
  });
  it('refuses a manifest altered after signing, a missing signature, or another key', () => {
    const altered = Buffer.from(JSON.stringify({ ...manifest, version: '9.9.9' }));
    expect(() => verifyReleaseManifest(altered, signature, keys)).toThrow(ReleaseError);
    expect(() => verifyReleaseManifest(manifestBytes, '', keys)).toThrow('SIGNATURE_INVALID');
    const other = generateKeyPairSync('ed25519');
    expect(() => verifyReleaseManifest(manifestBytes, sign(null, manifestBytes, other.privateKey).toString('base64'), keys)).toThrow('SIGNATURE_INVALID');
  });
  it('checks every file inside the package against the signed hashes, and refuses anything extra', () => {
    const sig = Buffer.from(signature);
    const good = buildZip([['P/HumelySentinelAgent.exe', exe], ['P/manifest.json', manifestBytes], ['P/manifest.sig', sig], ['P/SHA256SUMS', Buffer.from('x')]]);
    const layout = readZipLayout(good, good.length);
    expect(verifyPackageZip(good, layout.centralOffset, layout.centralSize, manifest, manifestBytes, sig, 'P')).toBe(3);
    const tampered = buildZip([['P/HumelySentinelAgent.exe', Buffer.from('MZ evil')], ['P/manifest.json', manifestBytes], ['P/manifest.sig', sig]]);
    const t = readZipLayout(tampered, tampered.length);
    expect(() => verifyPackageZip(tampered, t.centralOffset, t.centralSize, manifest, manifestBytes, sig, 'P')).toThrow('PACKAGE_HASH_MISMATCH');
    const extra = buildZip([['P/HumelySentinelAgent.exe', exe], ['P/manifest.json', manifestBytes], ['P/manifest.sig', sig], ['P/humely-deployment.json', Buffer.from('{}')]]);
    const e = readZipLayout(extra, extra.length);
    expect(() => verifyPackageZip(extra, e.centralOffset, e.centralSize, manifest, manifestBytes, sig, 'P')).toThrow('PACKAGE_UNEXPECTED_FILE');
  });
  it('orders versions numerically', () => {
    expect(compareVersions('1.10.0', '1.9.9')).toBe(1);
    expect(compareVersions('1.2.0', '1.2.0')).toBe(0);
    expect(compareVersions('x', '1.0.0')).toBe(-1);
  });
});
