#!/usr/bin/env node
/**
 * Builds HumelySentinelAgent.exe: a Node.js single executable application (SEA). One file holds the Node runtime, the agent's code and the collector
 * script; the client installs nothing else. Reproducible from this repository alone:
 *   1. the runtime is downloaded from nodejs.org and checked against the SHA-256 pinned in runtime.lock.json (never "the latest");
 *   2. the agent (no dependency) is bundled into one CommonJS file by esbuild;
 *   3. the SEA blob is made by the SAME Node version as the target runtime (no snapshot, no code cache: the blob is then platform-independent);
 *   4. node.exe's own Authenticode signature is removed (injection would break it anyway), the blob injected with postject;
 *   5. optional: Authenticode signing with osslsigncode (AUTHENTICODE_PFX + AUTHENTICODE_PFX_PASSWORD_FILE);
 *   6. the release folder: executable, scripts, manifest.json signed with the offline release key (HUMELY_RELEASE_SIGNING_KEY), SHA256SUMS, and the
 *      deployment package zip, to which Humely adds humely-deployment.json at download time.
 *
 *   node scripts/build.mjs                 Windows release (and a Linux build of the same bundle, for tests: --linux)
 *   node scripts/build.mjs --linux-only    Linux executable only (tests)
 */
import { execFileSync } from 'node:child_process';
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zip } from './zip.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, '.build-cache');
const WORK = join(ROOT, '.build');
const args = new Set(process.argv.slice(2));
const lock = JSON.parse(readFileSync(join(ROOT, 'runtime.lock.json'), 'utf8'));
const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex');
const step = (message) => console.log(`• ${message}`);

const version = /AGENT_VERSION = '([0-9.]+)'/.exec(readFileSync(join(ROOT, 'src', 'agent.mjs'), 'utf8'))[1];
const pkgVersion = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
if (version !== pkgVersion) throw new Error(`version mismatch: src/agent.mjs ${version}, package.json ${pkgVersion}`);

async function runtime(kind) {
  const entry = lock.runtimes[kind];
  const file = join(CACHE, `node-${lock.node}`, entry.file);
  if (!existsSync(file)) {
    step(`downloading ${entry.url}`);
    mkdirSync(dirname(file), { recursive: true });
    const response = await fetch(entry.url);
    if (!response.ok) throw new Error(`download failed: ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (entry.archiveSha256) {
      if (sha256(bytes) !== entry.archiveSha256) throw new Error(`${entry.url}: SHA-256 does not match runtime.lock.json`);
      const archive = `${file}.tar.xz`;
      writeFileSync(archive, bytes);
      execFileSync('tar', ['-xJf', archive, '-C', dirname(file), `node-${lock.node}-linux-x64/bin/node`]);
      copyFileSync(join(dirname(file), `node-${lock.node}-linux-x64`, 'bin', 'node'), file);
      rmSync(join(dirname(file), `node-${lock.node}-linux-x64`), { recursive: true, force: true });
      rmSync(archive, { force: true });
    } else {
      writeFileSync(file, bytes);
    }
  }
  const actual = sha256(readFileSync(file));
  if (actual !== entry.sha256) throw new Error(`${file}: SHA-256 ${actual} does not match runtime.lock.json (${entry.sha256})`);
  return file;
}

/** Removes the Authenticode certificate table of a PE file (IMAGE_DIRECTORY_ENTRY_SECURITY), as `signtool remove /s` does. */
export function stripAuthenticode(buffer) {
  const pe = buffer.readUInt32LE(0x3c);
  if (buffer.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw new Error('not a PE file');
  const optional = pe + 24;
  const magic = buffer.readUInt16LE(optional);
  const directories = optional + (magic === 0x20b ? 112 : 96);
  const security = directories + 4 * 8;
  const offset = buffer.readUInt32LE(security);
  const size = buffer.readUInt32LE(security + 4);
  if (offset === 0 || size === 0) return buffer;
  if (offset + size !== buffer.length) throw new Error('certificate table is not at the end of the file');
  const out = Buffer.from(buffer.subarray(0, offset));
  out.writeUInt32LE(0, security);
  out.writeUInt32LE(0, security + 4);
  out.writeUInt32LE(0, optional + 64); // checksum: recomputed by signing, unchecked for user-mode programs
  return out;
}

async function bundle() {
  const esbuild = await import('esbuild');
  mkdirSync(WORK, { recursive: true });
  const outfile = join(WORK, 'agent.cjs');
  await esbuild.build({ entryPoints: [join(ROOT, 'src', 'cli.mjs')], bundle: true, platform: 'node', format: 'cjs', target: 'node24', outfile, legalComments: 'none', logLevel: 'warning', define: { 'import.meta.url': 'undefined' } });
  return outfile;
}

function makeBlob(nodeBinary, main) {
  const config = { main, output: join(WORK, 'sea.blob'), disableExperimentalSEAWarning: true, useSnapshot: false, useCodeCache: false, assets: { 'Collect-AdSnapshot.ps1': join(ROOT, 'collector', 'Collect-AdSnapshot.ps1') } };
  writeFileSync(join(WORK, 'sea-config.json'), JSON.stringify(config, null, 2));
  execFileSync(nodeBinary, ['--experimental-sea-config', join(WORK, 'sea-config.json')], { stdio: 'inherit' });
  return config.output;
}

function inject(target, blob, macho = false) {
  const postject = join(CACHE, 'postject', 'node_modules', '.bin', 'postject');
  if (!existsSync(postject)) throw new Error(`postject missing: npm install --prefix ${join(CACHE, 'postject')} postject@${lock.postject}`);
  execFileSync(postject, [target, 'NODE_SEA_BLOB', blob, '--sentinel-fuse', 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2', ...(macho ? ['--macho-segment-name', 'NODE_SEA'] : [])], { stdio: ['ignore', 'ignore', 'inherit'] });
}

function authenticode(file) {
  const pfx = process.env.AUTHENTICODE_PFX;
  if (!pfx) return false;
  const passwordFile = process.env.AUTHENTICODE_PFX_PASSWORD_FILE;
  const signed = `${file}.signed`;
  execFileSync('osslsigncode', ['sign', '-pkcs12', pfx, ...(passwordFile ? ['-readpass', passwordFile] : []), '-h', 'sha256', '-n', 'Humely Sentinel Agent', '-i', 'https://app.humely.fr', '-ts', process.env.AUTHENTICODE_TIMESTAMP_URL ?? 'http://timestamp.digicert.com', '-in', file, '-out', signed], { stdio: 'inherit' });
  copyFileSync(signed, file);
  rmSync(signed);
  return true;
}

async function main() {
  const bundled = await bundle();
  step(`bundle ${bundled} (${readFileSync(bundled).length} bytes)`);
  const linuxNode = await runtime('linux-x64');
  const blob = makeBlob(linuxNode, bundled);
  const out = join(ROOT, 'dist');
  mkdirSync(out, { recursive: true });

  // Linux executable of the same bundle: the automated tests run it in a container that has no Node.js.
  const linuxExe = join(out, 'linux-x64', 'humely-sentinel-agent');
  mkdirSync(dirname(linuxExe), { recursive: true });
  copyFileSync(linuxNode, linuxExe);
  inject(linuxExe, blob);
  chmodSync(linuxExe, 0o755);
  step(`linux test executable ${linuxExe}`);
  if (args.has('--linux-only')) return;

  const release = join(out, 'releases', version);
  rmSync(release, { recursive: true, force: true });
  mkdirSync(release, { recursive: true });
  const exe = join(release, 'HumelySentinelAgent.exe');
  writeFileSync(exe, stripAuthenticode(readFileSync(await runtime('win-x64'))));
  inject(exe, blob);
  const signedAuthenticode = authenticode(exe);
  step(`windows executable ${exe} (${readFileSync(exe).length} bytes, Authenticode: ${signedAuthenticode ? 'signed' : 'NOT signed'})`);

  const deploy = join(ROOT, 'deploy');
  const shipped = ['install.ps1', 'uninstall.ps1', 'detect.ps1', 'README.md'];
  for (const name of shipped) writeFileSync(join(release, name), readFileSync(join(deploy, name), 'utf8').replaceAll('__VERSION__', version));
  const files = ['HumelySentinelAgent.exe', ...shipped].map((name) => {
    const bytes = readFileSync(join(release, name));
    return { name, sha256: sha256(bytes), size: bytes.length };
  });
  const manifest = { product: 'humely-sentinel-agent', version, channel: 'stable', publishedAt: new Date().toISOString(), runtime: `node ${lock.node}`, platform: 'win32-x64', minimumOs: 'Windows Server 2016 / Windows 10 (64 bits)', authenticode: signedAuthenticode, files };
  const manifestBytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(join(release, 'manifest.json'), manifestBytes);
  const keyPath = process.env.HUMELY_RELEASE_SIGNING_KEY;
  if (keyPath) {
    writeFileSync(join(release, 'manifest.sig'), `${sign(null, manifestBytes, createPrivateKey(readFileSync(keyPath))).toString('base64')}\n`);
    step('manifest signed with the release key');
  } else {
    console.warn('! HUMELY_RELEASE_SIGNING_KEY not set: manifest NOT signed. Humely will refuse to distribute this release, and agents to update to it.');
  }
  const sums = [...files.map((f) => `${f.sha256}  ${f.name}`), ...['manifest.json', 'manifest.sig'].filter((n) => existsSync(join(release, n))).map((n) => `${sha256(readFileSync(join(release, n)))}  ${n}`)].join('\n');
  writeFileSync(join(release, 'SHA256SUMS'), `${sums}\n`);

  const packaged = ['HumelySentinelAgent.exe', ...shipped, 'manifest.json', 'manifest.sig', 'SHA256SUMS'].filter((n) => existsSync(join(release, n)));
  const archive = zip(packaged.map((name) => ({ name: `HumelySentinel-Deployment/${name}`, data: readFileSync(join(release, name)) })));
  writeFileSync(join(release, `HumelySentinel-Deployment-${version}.zip`), archive);
  step(`deployment package HumelySentinel-Deployment-${version}.zip (${archive.length} bytes)`);
  console.log(`\nRelease ${version} in ${release}\nSHA-256 HumelySentinelAgent.exe: ${files[0].sha256}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
