import { DISABLE_AFTER_FAILURES, MAX_ATTEMPTS, buildEnvelope, checkWebhookUrl, cleanEvents, isPrivateAddress, nextAttemptAt, signPayload, verifySignature } from './partner-webhooks';

describe('webhook signature', () => {
  const body = JSON.stringify({ hello: 'world' });
  const at = new Date('2026-11-05T10:00:00Z');
  it('is verifiable by the receiver with the secret', () => {
    const header = signPayload('whsec_abc', body, at);
    expect(header).toMatch(/^t=\d+,v1=[0-9a-f]{64}$/);
    expect(verifySignature('whsec_abc', body, header, at)).toBe(true);
  });
  it('fails for another secret, another body, or a malformed header', () => {
    const header = signPayload('whsec_abc', body, at);
    expect(verifySignature('whsec_other', body, header, at)).toBe(false);
    expect(verifySignature('whsec_abc', body + ' ', header, at)).toBe(false);
    expect(verifySignature('whsec_abc', body, 'v1=00', at)).toBe(false);
    expect(verifySignature('whsec_abc', body, header.replace(/v1=./, 'v1=z'), at)).toBe(false);
  });
  it('refuses a replay older than five minutes (the timestamp is signed)', () => {
    const header = signPayload('whsec_abc', body, at);
    expect(verifySignature('whsec_abc', body, header, new Date(at.getTime() + 299_000))).toBe(true);
    expect(verifySignature('whsec_abc', body, header, new Date(at.getTime() + 301_000))).toBe(false);
    const forged = header.replace(/t=\d+/, `t=${Math.floor(at.getTime() / 1000) + 1000}`);
    expect(verifySignature('whsec_abc', body, forged, at)).toBe(false);
  });
});

describe('webhook retries', () => {
  const now = new Date('2026-11-05T10:00:00Z');
  it('backs off, then gives up', () => {
    expect(nextAttemptAt(1, now)!.getTime() - now.getTime()).toBe(60_000);
    expect(nextAttemptAt(2, now)!.getTime() - now.getTime()).toBe(300_000);
    expect(nextAttemptAt(5, now)!.getTime() - now.getTime()).toBe(43_200_000);
    expect(nextAttemptAt(MAX_ATTEMPTS, now)).toBeNull();
    expect(DISABLE_AFTER_FAILURES).toBeGreaterThan(MAX_ATTEMPTS);
  });
});

describe('which addresses may be called', () => {
  it.each(['10.0.0.1', '127.0.0.1', '169.254.169.254', '172.16.5.5', '172.31.255.255', '192.168.1.1', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', '[::1]'])('%s is internal', (ip) => expect(isPrivateAddress(ip)).toBe(true));
  it.each(['8.8.8.8', '1.1.1.1', '172.32.0.1', '100.128.0.1', '2606:4700::1111', 'example.com'])('%s is public', (ip) => expect(isPrivateAddress(ip)).toBe(false));

  it('in production: https, public, no credentials, no fragment', () => {
    expect(checkWebhookUrl('https://hooks.example.com/humely', false).ok).toBe(true);
    for (const bad of ['http://hooks.example.com/x', 'https://localhost/x', 'https://127.0.0.1/x', 'https://169.254.169.254/latest/meta-data', 'https://[::1]/x', 'https://intranet/x', 'https://db.internal/x', 'https://printer.local/x', 'https://user:pw@hooks.example.com/x', 'https://hooks.example.com/x#frag', 'ftp://hooks.example.com', 'javascript:alert(1)', 'not a url', '']) {
      expect(checkWebhookUrl(bad, false).ok).toBe(false);
    }
    expect(checkWebhookUrl(undefined, false).ok).toBe(false);
    expect(checkWebhookUrl('https://' + 'a'.repeat(2100) + '.com', false).ok).toBe(false);
  });
  it('outside production a local receiver is allowed (to test), credentials are still not', () => {
    expect(checkWebhookUrl('http://localhost:9999/hook', true).ok).toBe(true);
    expect(checkWebhookUrl('http://127.0.0.1:9999/hook', true).ok).toBe(true);
    expect(checkWebhookUrl('http://u:p@127.0.0.1:9999/hook', true).ok).toBe(false);
    expect(checkWebhookUrl('ftp://localhost/x', true).ok).toBe(false);
  });
});

describe('events', () => {
  it('keeps known events once each', () => expect(cleanEvents(['ping', 'x', 'ping', 'member.invited'])).toEqual(['member.invited', 'ping']));
  it('builds an envelope with a stable shape', () => {
    const e = buildEnvelope('d1', 'ping', { a: 1 }, new Date('2026-11-05T10:00:00Z'));
    expect(e).toEqual({ id: 'd1', type: 'ping', createdAt: '2026-11-05T10:00:00.000Z', data: { a: 1 } });
  });
});
