/**
 * Server-side configuration of Humely's Google Cloud OAuth client ("Web application"). One client serves every client organisation:
 * nothing here is per organisation, and the secret never leaves the server.
 */
export type GoogleWorkspaceConfig = {
  clientId: string;
  clientSecret: string;
  /** Where Google sends the administrator back after consent. Must be listed in the OAuth client's "Authorized redirect URIs". */
  redirectUri: string;
  /** Where the browser is sent after the callback (the web app). */
  webUrl: string;
  /** Google endpoints. Real ones in production; a loopback mock only in automated tests (see googleEndpoints). */
  endpoints: GoogleEndpoints;
};

export type GoogleEndpoints = { authorize: string; token: string; revoke: string; directory: string };

export const GOOGLE_ENDPOINTS: GoogleEndpoints = {
  authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  revoke: 'https://oauth2.googleapis.com/revoke',
  directory: 'https://admin.googleapis.com/admin/directory/v1',
};

/**
 * The ONLY Google scope that reads data: list and read the users of the Workspace, read-only. `openid email` add no data access: they return,
 * in the ID token, which administrator consented and the Workspace domain (`hd`), so the callback can refuse a personal Gmail account or the
 * wrong Workspace. Never Gmail, Drive, Calendar, groups, devices or write scopes.
 */
export const DIRECTORY_SCOPE = 'https://www.googleapis.com/auth/admin.directory.user.readonly';
export const GOOGLE_SCOPES = ['openid', 'email', DIRECTORY_SCOPE] as const;

/**
 * Automated tests only: `GOOGLE_WORKSPACE_TEST_BASE_URL=http://127.0.0.1:PORT` sends every Google call to a local mock (api/test/mock-google-server.mjs).
 * Ignored in production and for any host that is not loopback — same rule as STRIPE_API_TEST_BASE_URL — so a real secret never reaches another host.
 */
export function googleEndpoints(env: NodeJS.ProcessEnv = process.env): GoogleEndpoints {
  const raw = env.GOOGLE_WORKSPACE_TEST_BASE_URL;
  if (!raw || env.NODE_ENV === 'production') return GOOGLE_ENDPOINTS;
  try {
    const url = new URL(raw);
    if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') return GOOGLE_ENDPOINTS;
    const base = `${url.protocol}//${url.host}`;
    return { authorize: `${base}/o/oauth2/v2/auth`, token: `${base}/token`, revoke: `${base}/revoke`, directory: `${base}/admin/directory/v1` };
  } catch {
    return GOOGLE_ENDPOINTS;
  }
}

export function googleWorkspaceConfig(env: NodeJS.ProcessEnv = process.env): GoogleWorkspaceConfig | null {
  const clientId = env.GOOGLE_WORKSPACE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_WORKSPACE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  return {
    clientId,
    clientSecret,
    redirectUri: googleRedirectUri(env),
    webUrl: env.APP_URL ?? 'http://localhost:3000',
    endpoints: googleEndpoints(env),
  };
}

/** The callback the server really sends to Google: the value the OAuth client's "Authorized redirect URIs" must contain. */
export function googleRedirectUri(env: NodeJS.ProcessEnv = process.env): string {
  return env.GOOGLE_WORKSPACE_REDIRECT_URI?.trim() || `${env.API_URL ?? 'http://localhost:3001'}/api/v1/integrations/google-workspace/callback`;
}

/**
 * What the Humely team needs to finish the setup, shown only to platform administrators: the callback to declare and which variables are still
 * empty. Variable NAMES only: a value (above all the secret) never leaves the server.
 */
export function googleOperatorSetup(env: NodeJS.ProcessEnv = process.env): { redirectUri: string; missingVariables: string[] } {
  return {
    redirectUri: googleRedirectUri(env),
    missingVariables: ['GOOGLE_WORKSPACE_CLIENT_ID', 'GOOGLE_WORKSPACE_CLIENT_SECRET'].filter((name) => !env[name]?.trim()),
  };
}
