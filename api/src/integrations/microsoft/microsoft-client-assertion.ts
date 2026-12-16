import { createHash, createPrivateKey, randomUUID, sign, X509Certificate } from 'node:crypto';

/**
 * Certificate credential for Humely's Microsoft applications (SEC-05), in place of a client secret: Humely signs a short-lived assertion with a private
 * key that can live in a file readable by the API alone (or be swapped for an HSM later); Entra holds only the certificate. A leaked assertion is valid for
 * minutes and for one token endpoint; a leaked secret is valid for months, everywhere. Pure: no file, no network.
 */
export type CertificateCredential = { privateKeyPem: string; certificatePem: string };

const pemBody = (pem: string) => Buffer.from(pem.replace(/-----(BEGIN|END) [A-Z ]+-----/g, '').replace(/\s+/g, ''), 'base64');

/** The signed JWT Entra expects as `client_assertion` (RFC 7523): RS256, with both the SHA-1 and SHA-256 thumbprints of the certificate. */
export function clientAssertion(input: CertificateCredential & { clientId: string; tokenUrl: string; nowSeconds: number; jti?: string }): string {
  const der = pemBody(input.certificatePem);
  const header = { alg: 'RS256', typ: 'JWT', x5t: createHash('sha1').update(der).digest('base64url'), 'x5t#S256': createHash('sha256').update(der).digest('base64url') };
  const claims = { aud: input.tokenUrl, iss: input.clientId, sub: input.clientId, jti: input.jti ?? randomUUID(), nbf: input.nowSeconds, iat: input.nowSeconds, exp: input.nowSeconds + 300 };
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned = `${encode(header)}.${encode(claims)}`;
  return `${unsigned}.${sign('RSA-SHA256', Buffer.from(unsigned), createPrivateKey(input.privateKeyPem)).toString('base64url')}`;
}

/** A certificate and a key that do not belong together, or are unreadable, are refused at start-up rather than failing at every token request. */
export function checkCertificateCredential(credential: CertificateCredential): 'OK' | 'UNREADABLE' | 'KEY_MISMATCH' | 'NOT_RSA' {
  try {
    const certificate = new X509Certificate(credential.certificatePem);
    const key = createPrivateKey(credential.privateKeyPem);
    if (key.asymmetricKeyType !== 'rsa') return 'NOT_RSA';
    return certificate.checkPrivateKey(key) ? 'OK' : 'KEY_MISMATCH';
  } catch {
    return 'UNREADABLE';
  }
}
