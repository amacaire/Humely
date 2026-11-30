import { describe, expect, it } from 'vitest';
import { PROVIDER_PRESETS, changedFields, portAfterEncryption, portGuidance, providerHint, smtpState } from './smtp-guidance';

describe('portGuidance', () => {
  it('says the two standard pairs are fine', () => {
    expect(portGuidance(587, 'STARTTLS').level).toBe('ok');
    expect(portGuidance(465, 'TLS').level).toBe('ok');
  });
  it('warns about the mismatched pairs (never refuses them)', () => {
    expect(portGuidance(465, 'STARTTLS').level).toBe('warn');
    expect(portGuidance(587, 'TLS').level).toBe('warn');
  });
  it('warns that no encryption sends credentials in clear, whatever the port', () => {
    expect(portGuidance(587, 'NONE')).toMatchObject({ level: 'warn' });
    expect(portGuidance(25, 'NONE').message).toContain('en clair');
  });
  it('notes the unusual ports without alarm', () => {
    expect(portGuidance(25, 'STARTTLS').level).toBe('note');
    expect(portGuidance(2525, 'STARTTLS').level).toBe('note');
    expect(portGuidance(8025, 'TLS').level).toBe('note');
  });
});

describe('portAfterEncryption', () => {
  it('moves the standard port with the encryption', () => {
    expect(portAfterEncryption(587, 'STARTTLS', 'TLS')).toBe(465);
    expect(portAfterEncryption(465, 'TLS', 'STARTTLS')).toBe(587);
  });
  it('never overwrites a port that was typed on purpose, nor touches it for no encryption', () => {
    expect(portAfterEncryption(2525, 'STARTTLS', 'TLS')).toBe(2525);
    expect(portAfterEncryption(587, 'STARTTLS', 'NONE')).toBe(587);
    expect(portAfterEncryption(587, 'NONE', 'TLS')).toBe(587);
  });
});

describe('providers', () => {
  it('offers real, standard settings and hints only for the matching host', () => {
    expect(PROVIDER_PRESETS.map((p) => [p.host, p.port, p.encryption])).toEqual([['smtp.gmail.com', 587, 'STARTTLS'], ['smtp.office365.com', 587, 'STARTTLS']]);
    expect(providerHint('smtp.gmail.com')).toContain('mot de passe d’application');
    expect(providerHint('SMTP.Office365.com')).toContain('Microsoft 365');
    expect(providerHint('smtp.exemple.fr')).toBeNull();
  });
});

describe('smtpState', () => {
  it('is the state of the saved configuration, and a test in progress takes over', () => {
    expect(smtpState(null, false)).toMatchObject({ key: 'none', tone: 'attention' });
    expect(smtpState({ lastTestStatus: 'UNTESTED' }, false).key).toBe('untested');
    expect(smtpState({ lastTestStatus: 'SUCCESS' }, false)).toMatchObject({ key: 'ok', tone: 'ok' });
    expect(smtpState({ lastTestStatus: 'FAILED' }, false)).toMatchObject({ key: 'failed', tone: 'error' });
    expect(smtpState({ lastTestStatus: 'SUCCESS' }, true).key).toBe('testing');
  });
});

describe('changedFields', () => {
  const saved = { host: 'smtp.a.fr', port: 587, encryption: 'STARTTLS' as const, username: 'u', fromEmail: 'a@a.fr', fromName: 'A' };
  const same = { ...saved, passwordTyped: false };
  it('is empty for an untouched form (case and spaces ignored where the server normalises)', () => {
    expect(changedFields(saved, same)).toEqual([]);
    expect(changedFields(saved, { ...same, host: ' smtp.a.fr ', fromEmail: 'A@A.fr' })).toEqual([]);
  });
  it('names what differs, and a typed password', () => {
    expect(changedFields(saved, { ...same, port: 465, encryption: 'TLS', passwordTyped: true })).toEqual(['Port', 'Chiffrement', 'Mot de passe']);
  });
});

describe('failureAdvice', () => {
  it('reads the server’s sentence and points to what to check first', async () => {
    const { failureAdvice } = await import('./smtp-guidance');
    expect(failureAdvice('Authentification refusée par le serveur SMTP. Vérifiez le nom d\'utilisateur et le mot de passe.')[0]).toContain('nom d’utilisateur');
    expect(failureAdvice('Le serveur SMTP n’a pas répondu à temps. Vérifiez l’hôte, le port et le chiffrement.').join(' ')).toContain('587');
    expect(failureAdvice('Impossible de résoudre l\'hôte SMTP. Vérifiez le nom d\'hôte.')[0]).toContain('orthographe');
    expect(failureAdvice('Cet hôte SMTP désigne un réseau interne : utilisez l’adresse publique de votre serveur d’envoi.')[0]).toContain('publique');
  });
  it('has general advice for a sentence it does not know, and for none', async () => {
    const { failureAdvice } = await import('./smtp-guidance');
    expect(failureAdvice('???')).toHaveLength(1);
    expect(failureAdvice(null)).toHaveLength(1);
  });
});
