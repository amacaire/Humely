import { describe, expect, it } from 'vitest';
import { isPresetServer, providerOf, smtpPhase } from './quickstart-smtp';

describe('quick start sending server', () => {
  it('knows the two one-click providers by their server, and calls anything else "other"', () => {
    expect(providerOf('smtp.gmail.com')).toBe('google');
    expect(providerOf(' SMTP.Office365.com ')).toBe('microsoft');
    expect(providerOf('mail.acme.fr')).toBe('other');
    expect(providerOf('')).toBeNull();
  });

  it('folds the server part away only when it is exactly what the provider fills in', () => {
    expect(isPresetServer('google', { host: 'smtp.gmail.com', port: '587', encryption: 'STARTTLS' })).toBe(true);
    expect(isPresetServer('google', { host: 'smtp.gmail.com', port: '465', encryption: 'TLS' })).toBe(false);
    expect(isPresetServer('microsoft', { host: 'smtp.gmail.com', port: '587', encryption: 'STARTTLS' })).toBe(false);
    expect(isPresetServer('other', { host: 'mail.acme.fr', port: '587', encryption: 'STARTTLS' })).toBe(false);
    expect(isPresetServer(null, { host: '', port: '587', encryption: 'STARTTLS' })).toBe(false);
  });

  const base = { saved: true, dirty: false, saving: false, testing: false };
  it('never calls a server verified because it was saved', () => {
    expect(smtpPhase({ ...base, saved: false })).toBe('unsaved');
    expect(smtpPhase({ ...base, lastTestStatus: 'UNTESTED' })).toBe('untested');
    expect(smtpPhase({ ...base })).toBe('untested');
    expect(smtpPhase({ ...base, lastTestStatus: 'SUCCESS' })).toBe('verified');
    expect(smtpPhase({ ...base, lastTestStatus: 'FAILED' })).toBe('failed');
  });

  it('forgets the verification as soon as there are unsaved edits (the test is of the saved settings)', () => {
    expect(smtpPhase({ ...base, dirty: true, lastTestStatus: 'SUCCESS' })).toBe('unsaved');
    expect(smtpPhase({ ...base, dirty: true, lastTestStatus: 'FAILED' })).toBe('unsaved');
  });

  it('says what is in flight first', () => {
    expect(smtpPhase({ ...base, dirty: true, saving: true })).toBe('saving');
    expect(smtpPhase({ ...base, testing: true, lastTestStatus: 'SUCCESS' })).toBe('testing');
  });
});
