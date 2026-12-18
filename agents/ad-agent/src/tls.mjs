import tls from 'node:tls';

/**
 * Certificates. The executable carries Node's own list of authorities, which knows nothing of the company's: behind a TLS-inspecting proxy, whose
 * root is deployed to the Windows store by GPO, every request would fail. So the Windows store is trusted too (Node's list stays). Verification itself
 * is never disabled: there is no option for that, and NODE_TLS_REJECT_UNAUTHORIZED=0 is refused.
 * `"tls": { "systemCertificates": false }` in config.json keeps Node's list only.
 */
export function configureTrust(config, { tlsModule = tls, env = process.env, platform = process.platform } = {}) {
  if (env.NODE_TLS_REJECT_UNAUTHORIZED === '0') throw Object.assign(new Error('NODE_TLS_REJECT_UNAUTHORIZED=0 is refused: certificate checks cannot be disabled'), { code: 'CONFIG_INVALID' });
  if (config?.tls?.systemCertificates === false) return 'bundled';
  // The Windows store is the point; elsewhere (tests) only on request.
  if (platform !== 'win32' && config?.tls?.systemCertificates !== true) return 'bundled';
  if (typeof tlsModule.getCACertificates !== 'function' || typeof tlsModule.setDefaultCACertificates !== 'function') return 'bundled';
  try {
    const all = new Set([...tlsModule.getCACertificates('default'), ...tlsModule.getCACertificates('system')]);
    tlsModule.setDefaultCACertificates([...all]);
    return 'bundled+system';
  } catch {
    return 'bundled';
  }
}
