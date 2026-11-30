import { googleOperatorSetup, googleRedirectUri, googleWorkspaceConfig } from './google.config';

describe('google.config — what the Humely team sees', () => {
  it('derives the callback from API_URL, like the real configuration', () => {
    const env = { API_URL: 'https://api.humely.test', GOOGLE_WORKSPACE_CLIENT_ID: 'id', GOOGLE_WORKSPACE_CLIENT_SECRET: 'secret' };
    expect(googleRedirectUri(env)).toBe('https://api.humely.test/api/v1/integrations/google-workspace/callback');
    expect(googleWorkspaceConfig(env)?.redirectUri).toBe(googleRedirectUri(env));
  });

  it('prefers an explicit GOOGLE_WORKSPACE_REDIRECT_URI, and falls back to localhost', () => {
    expect(googleRedirectUri({ GOOGLE_WORKSPACE_REDIRECT_URI: ' https://x.test/cb ' })).toBe('https://x.test/cb');
    expect(googleRedirectUri({})).toBe('http://localhost:3001/api/v1/integrations/google-workspace/callback');
  });

  it('names the variables still missing and never carries a value', () => {
    const setup = googleOperatorSetup({ GOOGLE_WORKSPACE_CLIENT_ID: 'an-id', GOOGLE_WORKSPACE_CLIENT_SECRET: '   ' });
    expect(setup.missingVariables).toEqual(['GOOGLE_WORKSPACE_CLIENT_SECRET']);
    expect(JSON.stringify(setup)).not.toContain('an-id');
    expect(googleOperatorSetup({}).missingVariables).toEqual(['GOOGLE_WORKSPACE_CLIENT_ID', 'GOOGLE_WORKSPACE_CLIENT_SECRET']);
  });
});
