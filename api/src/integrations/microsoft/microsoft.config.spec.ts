import { loadCertificateCredential, microsoftConfig, microsoftOperatorSetup, microsoftRedirectUri } from './microsoft.config';

describe('microsoft.config — what the Humely team sees', () => {
  const saved = { ...process.env };
  afterEach(() => { process.env = { ...saved }; });

  it('exposes the same callback the real configuration sends to Entra', () => {
    process.env = { ...saved, MICROSOFT_CLIENT_ID: 'id', MICROSOFT_CLIENT_SECRET: 'secret', MICROSOFT_REDIRECT_URI: 'https://api.humely.test/api/v1/integrations/microsoft/callback' };
    expect(microsoftConfig()?.redirectUri).toBe(microsoftRedirectUri(process.env));
    expect(microsoftOperatorSetup(process.env).redirectUri).toBe('https://api.humely.test/api/v1/integrations/microsoft/callback');
  });

  it('falls back to API_URL, then localhost', () => {
    expect(microsoftRedirectUri({ API_URL: 'https://api.humely.test' })).toBe('https://api.humely.test/api/v1/integrations/microsoft/callback');
    expect(microsoftRedirectUri({})).toBe('http://localhost:3001/api/v1/integrations/microsoft/callback');
  });

  it('names the variables still missing and never carries a value', () => {
    const setup = microsoftOperatorSetup({ MICROSOFT_CLIENT_ID: 'an-id' });
    expect(setup.missingVariables).toEqual(['MICROSOFT_CLIENT_SECRET']);
    expect(JSON.stringify(setup)).not.toContain('an-id');
  });

  it('a certificate replaces the secret, which is then no longer asked for (SEC-05)', () => {
    expect(microsoftOperatorSetup({ MICROSOFT_CLIENT_ID: 'id', MICROSOFT_CERTIFICATE_PATH: '/c.pem', MICROSOFT_PRIVATE_KEY_PATH: '/k.pem' }).missingVariables).toEqual([]);
    expect(microsoftOperatorSetup({ MICROSOFT_CLIENT_ID: 'id', MICROSOFT_CERTIFICATE_PATH: '/c.pem' }).missingVariables).toEqual(['MICROSOFT_CLIENT_SECRET']);
  });

  it('unreadable certificate files are no credential: not configured without a secret, never a half-working client', () => {
    const warn = jest.spyOn(process, 'emitWarning').mockImplementation(() => undefined);
    expect(loadCertificateCredential('/nonexistent/cert.pem', '/nonexistent/key.pem')).toBeNull();
    process.env = { ...saved, MICROSOFT_CLIENT_ID: 'id', MICROSOFT_CLIENT_SECRET: '', MICROSOFT_CERTIFICATE_PATH: '/nonexistent/cert.pem', MICROSOFT_PRIVATE_KEY_PATH: '/nonexistent/key.pem' };
    expect(microsoftConfig()).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

