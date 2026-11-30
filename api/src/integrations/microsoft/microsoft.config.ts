/**
 * Server-side configuration of Humely's Microsoft Entra application. One application serves every client organisation
 * (multi-tenant): nothing here is per organisation, and the secret never leaves the server.
 */
export type MicrosoftConfig = {
  clientId: string;
  clientSecret: string;
  /** Where Entra sends the admin back after consent. Must be registered in the Entra app as a Redirect URI. */
  redirectUri: string;
  /** Where the browser is sent after the callback (the web app). */
  webUrl: string;
};

export const MICROSOFT_GRAPH_BASE = 'https://graph.microsoft.com/v1.0';
export const MICROSOFT_LOGIN_BASE = 'https://login.microsoftonline.com';
/** Application permission (client credentials): no user is signed in, so no user token is ever stored. */
export const GRAPH_APP_SCOPE = 'https://graph.microsoft.com/.default';

export function microsoftConfig(): MicrosoftConfig | null {
  const clientId = process.env.MICROSOFT_CLIENT_ID;
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return {
    clientId,
    clientSecret,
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
    missingVariables: ['MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET'].filter((name) => !env[name]),
  };
}
