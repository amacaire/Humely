import { inviteFailureReason } from './course-invite-reason';

describe('inviteFailureReason', () => {
  it('names the refusing side in plain French, never the raw SMTP dialog', () => {
    expect(inviteFailureReason({ code: 'EENVELOPE', responseCode: 550, response: '550 5.1.1 no such user secret-host' })).toBe('Adresse refusée par le serveur d’envoi.');
    expect(inviteFailureReason({ code: 'EMESSAGE', responseCode: 554 })).toBe('Message refusé par le serveur d’envoi.');
    expect(inviteFailureReason({ responseCode: 552 })).toBe('Message refusé par le serveur d’envoi.');
    expect(inviteFailureReason({ code: 'EAUTH', responseCode: 535 })).toMatch(/Authentification refusée/);
    expect(inviteFailureReason({ code: 'ECONNREFUSED' })).toMatch(/Connexion refusée/);
    expect(inviteFailureReason(new Error('boom'))).toMatch(/Connexion au serveur SMTP impossible/);
  });
});
