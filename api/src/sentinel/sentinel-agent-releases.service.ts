import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { Injectable, Logger } from '@nestjs/common';
import { compareVersions, ReleaseError, type ReleaseKey, type ReleaseManifest, sha256Hex, verifyPackageZip, verifyReleaseManifest } from './engine/agent-release';
import { hasAuthenticodeSignature, installerTail } from './engine/agent-installer';
import { appendEntryTail, readZipLayout, type ZipLayout } from './engine/zip-append';

const PACKAGE_PREFIX = 'HumelySentinel-Deployment';
/** Files an administrator may download one by one (the deployment JSON is never one of them: it only exists inside a generated package). */
export const DOWNLOADABLE = ['HumelySentinelAgent.exe', 'install.ps1', 'uninstall.ps1', 'detect.ps1', 'README.md', 'manifest.json', 'manifest.sig', 'SHA256SUMS'] as const;

const AGENT_EXE = 'HumelySentinelAgent.exe';
export const installerName = (version: string) => `HumelySentinelSetup-${version}.exe`;

/** The single-file installer: offered when the release has its executable, unsigned (appending to a signed one would break its signature). */
export type InstallerCapability = { available: true; agentSize: number } | { available: false; reason: 'NO_EXECUTABLE' | 'SIGNED_EXECUTABLE' | 'NOT_PE' };

export type VerifiedRelease = ReleaseManifest & { keyId: string; dir: string; packageFile: string; packageSize: number; packageSha256: string; zip: ZipLayout; centralDirectory: Buffer; installer: InstallerCapability };

/**
 * The verified releases of the AD agent, read from SENTINEL_AGENT_RELEASES_DIR (default: agents/ad-agent/dist/releases beside the API). A release is
 * kept only if its signature and all its hashes check out; the result is cached per folder and re-read when a file changes. Nothing is ever signed here.
 */
@Injectable()
export class SentinelAgentReleasesService {
  private readonly logger = new Logger(SentinelAgentReleasesService.name);
  private cache: { stamp: string; release: VerifiedRelease | null } | null = null;

  releasesDir() {
    return process.env.SENTINEL_AGENT_RELEASES_DIR ?? resolve(process.cwd(), '..', 'agents', 'ad-agent', 'dist', 'releases');
  }
  private keysFile() {
    return process.env.SENTINEL_AGENT_RELEASE_KEYS_FILE ?? resolve(process.cwd(), '..', 'agents', 'ad-agent', 'release', 'release-keys.json');
  }
  private keys(): ReleaseKey[] {
    try {
      const parsed = JSON.parse(readFileSync(this.keysFile(), 'utf8')) as { keys?: ReleaseKey[] };
      return Array.isArray(parsed.keys) ? parsed.keys : [];
    } catch {
      return [];
    }
  }

  /** The newest valid release, or null (then the interface says the agent is not available yet). */
  current(): VerifiedRelease | null {
    const dir = this.releasesDir();
    if (!existsSync(dir)) return null;
    const versions = readdirSync(dir).filter((name) => /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(name)).sort((a, b) => compareVersions(b, a));
    const stamp = versions.map((version) => {
      const folder = join(dir, version);
      return readdirSync(folder).map((name) => `${name}:${statSync(join(folder, name)).mtimeMs}:${statSync(join(folder, name)).size}`).join(',');
    }).join('|');
    if (this.cache?.stamp === stamp) return this.cache.release;
    let release: VerifiedRelease | null = null;
    for (const version of versions) {
      try {
        release = this.verify(join(dir, version), version);
        break;
      } catch (error) {
        this.logger.error(`agent release ${version} refused: ${error instanceof ReleaseError ? error.code : (error as Error).message}`);
      }
    }
    this.cache = { stamp, release };
    return release;
  }

  private verify(folder: string, version: string): VerifiedRelease {
    const manifestBytes = readFileSync(join(folder, 'manifest.json'));
    const signatureBytes = existsSync(join(folder, 'manifest.sig')) ? readFileSync(join(folder, 'manifest.sig')) : Buffer.alloc(0);
    const manifest = verifyReleaseManifest(manifestBytes, signatureBytes.toString('utf8'), this.keys());
    if (manifest.version !== version) throw new ReleaseError('VERSION_MISMATCH');
    for (const file of manifest.files) {
      if (sha256Hex(readFileSync(join(folder, file.name))) !== file.sha256) throw new ReleaseError('FILE_HASH_MISMATCH');
    }
    const packageFile = `${PACKAGE_PREFIX}-${version}.zip`;
    const zip = readFileSync(join(folder, packageFile));
    const layout = readZipLayout(zip.subarray(Math.max(0, zip.length - 65_557)), zip.length);
    verifyPackageZip(zip, layout.centralOffset, layout.centralSize, manifest, manifestBytes, signatureBytes, PACKAGE_PREFIX);
    const installer = this.installerCapability(folder, manifest.files);
    this.logger.log(`agent release ${version} verified (key ${manifest.keyId}; single-file installer: ${installer.available ? 'yes' : installer.reason})`);
    return { ...manifest, dir: folder, packageFile, packageSize: zip.length, packageSha256: sha256Hex(zip), zip: layout, centralDirectory: Buffer.from(zip.subarray(layout.centralOffset, layout.centralOffset + layout.centralSize)), installer };
  }

  private installerCapability(folder: string, files: ReleaseManifest['files']): InstallerCapability {
    const exe = files.find((file) => file.name === AGENT_EXE);
    if (!exe) return { available: false, reason: 'NO_EXECUTABLE' };
    try {
      const head = readFileSync(join(folder, AGENT_EXE)).subarray(0, 4096);
      return hasAuthenticodeSignature(head) ? { available: false, reason: 'SIGNED_EXECUTABLE' } : { available: true, agentSize: exe.size };
    } catch {
      return { available: false, reason: 'NOT_PE' };
    }
  }

  /** What the interface shows: version, files and their SHA-256, signing facts. No path. */
  describe(release: VerifiedRelease | null) {
    if (!release) return { available: false as const };
    return {
      available: true as const,
      version: release.version,
      publishedAt: release.publishedAt,
      runtime: release.runtime ?? null,
      platform: release.platform ?? null,
      minimumOs: release.minimumOs ?? null,
      authenticode: Boolean(release.authenticode),
      signedBy: release.keyId,
      files: release.files.map(({ name, sha256, size }) => ({ name, sha256, size })),
      package: { name: release.packageFile, size: release.packageSize },
      installer: release.installer.available ? { available: true as const, name: installerName(release.version), size: release.installer.agentSize } : { available: false as const, reason: release.installer.reason },
    };
  }

  /** One file of the current release, verified at load. */
  file(release: VerifiedRelease, name: string) {
    if (!(DOWNLOADABLE as readonly string[]).includes(name)) return null;
    const path = join(release.dir, name);
    if (!existsSync(path)) return null;
    return { stream: createReadStream(path), size: statSync(path).size };
  }

  /** The package with humely-deployment.json added: the verified archive streamed from disk, then the new entry and directory. */
  async packageWith(release: VerifiedRelease, deploymentJson: string) {
    const tail = appendEntryTail(release.zip, release.centralDirectory, `${PACKAGE_PREFIX}/humely-deployment.json`, Buffer.from(deploymentJson, 'utf8'));
    const path = join(release.dir, release.packageFile);
    // Re-checked just before serving: the file must still be the one verified.
    const handle = await open(path, 'r');
    try {
      if ((await handle.stat()).size !== release.packageSize) throw new ReleaseError('PACKAGE_CHANGED');
    } finally {
      await handle.close();
    }
    const head = createReadStream(path, { start: 0, end: release.zip.centralOffset - 1 });
    async function* body() {
      for await (const chunk of head) yield chunk as Buffer;
      yield tail;
    }
    return { stream: Readable.from(body()), size: release.zip.centralOffset + tail.length, fileName: `HumelySentinel-Deployment-${release.version}.zip` };
  }

  /** The single-file installer: the verified executable streamed from disk, then the deployment document and the trailer the agent looks for. */
  async installerWith(release: VerifiedRelease, deploymentJson: string) {
    if (!release.installer.available) throw new ReleaseError('INSTALLER_UNAVAILABLE');
    const path = join(release.dir, AGENT_EXE);
    const handle = await open(path, 'r');
    try {
      if ((await handle.stat()).size !== release.installer.agentSize) throw new ReleaseError('EXECUTABLE_CHANGED');
    } finally {
      await handle.close();
    }
    const tail = installerTail(deploymentJson);
    const head = createReadStream(path);
    async function* body() {
      for await (const chunk of head) yield chunk as Buffer;
      yield tail;
    }
    return { stream: Readable.from(body()), size: release.installer.agentSize + tail.length, fileName: installerName(release.version) };
  }
}
