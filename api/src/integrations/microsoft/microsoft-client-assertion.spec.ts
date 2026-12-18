import { execFileSync } from 'node:child_process';
import { createHash, createPublicKey, generateKeyPairSync, verify, X509Certificate } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkCertificateCredential, clientAssertion } from './microsoft-client-assertion';

/** A throw-away self-signed certificate made for this test only (openssl), deleted afterwards: no key material lives in the repository. */
function selfSigned() {
  const dir = mkdtempSync(join(tmpdir(), 'humely-cert-'));
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=humely-test', '-keyout', join(dir, 'key.pem'), '-out', join(dir, 'cert.pem')], { stdio: 'ignore' });
    return { privateKeyPem: readFileSync(join(dir, 'key.pem'), 'utf8'), certificatePem: readFileSync(join(dir, 'cert.pem'), 'utf8') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const credential = selfSigned();
const TOKEN_URL = 'https://login.microsoftonline.com/11111111-2222-4333-8444-555555555555/oauth2/v2.0/token';
const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

describe('clientAssertion (SEC-05)', () => {
  const jwt = clientAssertion({ ...credential, clientId: 'app-id', tokenUrl: TOKEN_URL, nowSeconds: 1_800_000_000, jti: 'j-1' });
  const [header, claims, signature] = jwt.split('.');

  it('is an RS256 JWT naming the certificate by its SHA-1 and SHA-256 thumbprints', () => {
    const der = new X509Certificate(credential.certificatePem).raw;
    expect(decode(header)).toEqual({ alg: 'RS256', typ: 'JWT', x5t: createHash('sha1').update(der).digest('base64url'), 'x5t#S256': createHash('sha256').update(der).digest('base64url') });
  });
  it('is bound to this application and this token endpoint, for five minutes', () => {
    expect(decode(claims)).toEqual({ aud: TOKEN_URL, iss: 'app-id', sub: 'app-id', jti: 'j-1', nbf: 1_800_000_000, iat: 1_800_000_000, exp: 1_800_000_300 });
  });
  it('is signed by the private key matching the certificate Entra holds', () => {
    const publicKey = createPublicKey(credential.certificatePem);
    expect(verify('RSA-SHA256', Buffer.from(`${header}.${claims}`), publicKey, Buffer.from(signature, 'base64url'))).toBe(true);
  });
  it('gives each assertion its own identifier', () => {
    const a = decode(clientAssertion({ ...credential, clientId: 'x', tokenUrl: TOKEN_URL, nowSeconds: 1 }).split('.')[1]).jti;
    const b = decode(clientAssertion({ ...credential, clientId: 'x', tokenUrl: TOKEN_URL, nowSeconds: 1 }).split('.')[1]).jti;
    expect(a).not.toBe(b);
  });
});

describe('checkCertificateCredential', () => {
  it('accepts a certificate with its own key', () => {
    expect(checkCertificateCredential(credential)).toBe('OK');
  });
  it('refuses a key that is not the certificate\'s, a non-RSA key, and unreadable material', () => {
    const otherRsa = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ format: 'pem', type: 'pkcs8' }) as string;
    expect(checkCertificateCredential({ ...credential, privateKeyPem: otherRsa })).toBe('KEY_MISMATCH');
    const ed = generateKeyPairSync('ed25519').privateKey.export({ format: 'pem', type: 'pkcs8' }) as string;
    expect(checkCertificateCredential({ ...credential, privateKeyPem: ed })).toBe('NOT_RSA');
    expect(checkCertificateCredential({ certificatePem: 'nope', privateKeyPem: 'nope' })).toBe('UNREADABLE');
  });
});
