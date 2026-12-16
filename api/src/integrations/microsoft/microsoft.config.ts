import { readFileSync } from 'node:fs';
import { checkCertificateCredential, type CertificateCredential } from './microsoft-client-assertion';
/**
 * Server-side configuration of Humely's Microsoft Entra application. One application serves every client organisation
 * (multi-tenant): nothing here is per organisation, and the secret never leaves the server.
 */
export type MicrosoftConfig = {
  clientId: string;
  /** Either a client secret, or (preferred, SEC-05) a certificate whose private key signs short-lived assertions. With both, the certificate is used. */
  clientSecret?: string;
  certificate?: CertificateCredential;
  /** Where Entra sends the admin back after consent. Must be registered in the Entra app as a Redirect URI. */
  redirectUri: string;
  /** Where the browser is sent after the callback (the web app). */
  webUrl: string;
};

const certificateCache = new Map<string, CertificateCredential | null>();
/**
 * Reads the certificate credential named by two file paths (never by value: a key has no place in an environment variable). Read once per pair of paths, and
 * checked: a certificate and a key that do not match are refused at start, loudly, rather than at every token request.
 */
export function loadCertificateCredential(certificatePath?: string, privateKeyPath?: string): CertificateCredential | null {
  if (!certificatePath || !privateKeyPath) return null;
  const cacheKey = `${certificatePath}\n${privateKeyPath}`;
  if (certificateCache.has(cacheKey)) return certificateCache.get(cacheKey) ?? null;
  let credential: CertificateCredential | null = null;
  try {
    credential = { certificatePem: readFileSync(certificatePath, 'utf8'), privateKeyPem: readFileSync(privateKeyPath, 'utf8') };
  } catch {
    credential = null;
  }
  const verdict = credential ? checkCertificateCredential(credential) : 'UNREADABLE';
  if (verdict !== 'OK') {
    // No Nest logger here: this module is imported by pure, Jest-tested modules (.claude/rules/api.md). A process warning reaches the service logs all the same.
    process.emitWarning(`Microsoft certificate credential refused (${verdict}): the application falls back to its client secret, if any.`, { code: 'HUMELY_MICROSOFT_CERTIFICATE' });
    credential = null;
  }
  certificateCache.set(cacheKey, credential);
  return credential;
}

export const MICROSOFT_GRAPH_BASE = 'https://graph.microsoft.com/v1.0';
export const MICROSOFT_LOGIN_BASE = 'https://login.microsoftonline.com';
/** Application permission (client credentials): no user is signed in, so no user token is ever stored. */
export const GRAPH_APP_SCOPE = 'https://graph.microsoft.com/.default';

export function microsoftConfig(): MicrosoftConfig | null {
  const clientId = process.env.MICROSOFT_CLIENT_ID;
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET;
  const certificate = loadCertificateCredential(process.env.MICROSOFT_CERTIFICATE_PATH, process.env.MICROSOFT_PRIVATE_KEY_PATH);
  if (!clientId || (!clientSecret && !certificate)) return null;
  return {
    clientId,
    clientSecret,
    certificate: certificate ?? undefined,
    redirectUri: microsoftRedirectUri(),
    webUrl: process.env.APP_URL ?? 'http://localhost:3000',
  };
}

/** The callback the server really sends to Entra: the value the app registration's Web "Redirect URIs" must contain. */
export function microsoftRedirectUri(env: NodeJS.ProcessEnv = process.env): string {
  return env.MICROSOFT_REDIRECT_URI ?? `${env.API_URL ?? 'http://localhost:3001'}/api/v1/integrations/microsoft/callback`;
}

/** What the Humely team needs to finish the setup, shown only to platform administrators. Variable NAMES only, never a value. */
export function microsoftOperatorSetup(env: NodeJS.ProcessEnv = process.env): { redirectUri: string; missingVariables: string[] } {
  return {
    redirectUri: microsoftRedirectUri(env),
    // A certificate (MICROSOFT_CERTIFICATE_PATH + MICROSOFT_PRIVATE_KEY_PATH) replaces the secret, and is the preferred credential (SEC-05).
    missingVariables: ['MICROSOFT_CLIENT_ID', ...(env.MICROSOFT_CERTIFICATE_PATH && env.MICROSOFT_PRIVATE_KEY_PATH ? [] : ['MICROSOFT_CLIENT_SECRET'])].filter((name) => !env[name]),
  };
}
