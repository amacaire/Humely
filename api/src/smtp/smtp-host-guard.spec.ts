import { assertSmtpHostAllowed, isNonPublicAddress, privateSmtpHostsAllowed, resolveSmtpTarget, SmtpHostRefused } from './smtp-host-guard';

const PROD = { NODE_ENV: 'production' } as NodeJS.ProcessEnv;

describe('SMTP host guard (SSRF)', () => {
  it('recognises every non-public IPv4 range', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '198.18.0.1', '192.0.0.8']) {
      expect(isNonPublicAddress(ip)).toBe(true);
    }
    for (const ip of ['8.8.8.8', '172.32.0.1', '100.128.0.1', '193.168.1.1', '52.95.110.1']) expect(isNonPublicAddress(ip)).toBe(false);
  });

  it('recognises non-public IPv6, including an IPv4 address mapped into IPv6', () => {
    for (const ip of ['::1', '::', 'fc00::1', 'fd12:3456::1', 'fe80::1', 'ff02::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1']) expect(isNonPublicAddress(ip)).toBe(true);
    // The same addresses written differently: expanded, upper case, IPv4 mapped in hexadecimal, IPv4-compatible, NAT64.
    for (const ip of ['0:0:0:0:0:0:0:1', 'FC00::1', '::ffff:7f00:1', '::FFFF:a9fe:a9fe', '::7f00:1', '64:ff9b::7f00:1']) expect(isNonPublicAddress(ip)).toBe(true);
    expect(isNonPublicAddress('::ffff:808:808')).toBe(false);
    expect(isNonPublicAddress('2001:4860:4860::8888')).toBe(false);
    expect(isNonPublicAddress('::ffff:8.8.8.8')).toBe(false);
  });

  it('allows private hosts outside production, or when the deployment says so', () => {
    expect(privateSmtpHostsAllowed({ NODE_ENV: 'development' } as NodeJS.ProcessEnv)).toBe(true);
    expect(privateSmtpHostsAllowed(PROD)).toBe(false);
    expect(privateSmtpHostsAllowed({ NODE_ENV: 'production', SMTP_ALLOW_PRIVATE_HOSTS: 'true' } as NodeJS.ProcessEnv)).toBe(true);
  });

  it('refuses, in production, an internal address, a name resolving to one, and local names', async () => {
    const resolve = async (host: string) => (host === 'relay.example.com' ? ['203.0.113.7'] : host === 'rebind.example.com' ? ['198.51.100.1', '10.0.0.5'] : []);
    await expect(assertSmtpHostAllowed('127.0.0.1', PROD, resolve)).rejects.toBeInstanceOf(SmtpHostRefused);
    await expect(assertSmtpHostAllowed('169.254.169.254', PROD, resolve)).rejects.toBeInstanceOf(SmtpHostRefused);
    await expect(assertSmtpHostAllowed('[::1]', PROD, resolve)).rejects.toBeInstanceOf(SmtpHostRefused);
    await expect(assertSmtpHostAllowed('0:0:0:0:0:0:0:1', PROD, resolve)).rejects.toBeInstanceOf(SmtpHostRefused);
    await expect(assertSmtpHostAllowed('::ffff:7f00:1', PROD, resolve)).rejects.toBeInstanceOf(SmtpHostRefused);
    // A decimal or hexadecimal IPv4 spelling is not an IP for isIP: it goes through the resolver, whose answer is checked.
    await expect(assertSmtpHostAllowed('2130706433', PROD, async () => ['127.0.0.1'])).rejects.toBeInstanceOf(SmtpHostRefused);
    await expect(assertSmtpHostAllowed('localhost', PROD, resolve)).rejects.toBeInstanceOf(SmtpHostRefused);
    await expect(assertSmtpHostAllowed('redis.internal', PROD, resolve)).rejects.toBeInstanceOf(SmtpHostRefused);
    await expect(assertSmtpHostAllowed('rebind.example.com', PROD, resolve)).rejects.toBeInstanceOf(SmtpHostRefused);
    await expect(assertSmtpHostAllowed('relay.example.com', PROD, resolve)).resolves.toBeUndefined();
    // Unresolvable: left to the connection's own "host not found" answer.
    await expect(assertSmtpHostAllowed('nowhere.example.com', PROD, resolve)).resolves.toBeUndefined();
  });

  it('connects to the address it checked, and checks the certificate against the name (no second resolution: DNS rebinding)', async () => {
    let calls = 0;
    const rebinding = async () => { calls += 1; return calls === 1 ? ['203.0.113.7'] : ['127.0.0.1']; };
    await expect(resolveSmtpTarget('smtp.example.com', PROD, rebinding)).resolves.toEqual({ connectHost: '203.0.113.7', servername: 'smtp.example.com' });
    expect(calls).toBe(1);
    await expect(resolveSmtpTarget('203.0.113.9', PROD)).resolves.toEqual({ connectHost: '203.0.113.9' });
    // A name that does not resolve at the check is never handed to a second resolution.
    await expect(resolveSmtpTarget('nowhere.example.com', PROD, async () => [])).rejects.toMatchObject({ code: 'ENOTFOUND' });
    await expect(resolveSmtpTarget('127.0.0.1', { NODE_ENV: 'development' } as NodeJS.ProcessEnv)).resolves.toEqual({ connectHost: '127.0.0.1' });
  });

  it('lets everything through in development (the local fake SMTP)', async () => {
    await expect(assertSmtpHostAllowed('127.0.0.1', { NODE_ENV: 'development' } as NodeJS.ProcessEnv)).resolves.toBeUndefined();
  });
});
