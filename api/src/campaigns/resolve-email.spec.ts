import { resolveCampaignEmail } from './resolve-email';

const version = { subject: 'Sujet scénario', senderName: 'Expéditeur', bodyHtml: '<p>Corps scénario</p>', library: { emailText: 'texte' } };
const snapshot = { templateId: 't', name: 'Modèle', subject: 'Sujet modèle', contentType: 'HTML' as const, body: '<p>Corps modèle</p>', capturedAt: '2026-01-01' };
const live = { subject: 'Sujet live', name: 'Live', body: '<p>Corps live</p>', contentType: 'HTML' as const };

describe('resolveCampaignEmail', () => {
  it('sends the scenario version when the campaign has no template', () => {
    expect(resolveCampaignEmail({ scenarioVersion: version, snapshot: null, liveTemplate: null })).toEqual({ subject: 'Sujet scénario', senderName: 'Expéditeur', bodyHtml: '<p>Corps scénario</p>', contentType: 'HTML', text: 'texte' });
  });

  it('lets the frozen template override the scenario, and never reads the live row when a snapshot exists', () => {
    const email = resolveCampaignEmail({ scenarioVersion: version, snapshot, liveTemplate: live });
    expect(email?.bodyHtml).toBe('<p>Corps modèle</p>');
    expect(email?.subject).toBe('Sujet modèle');
  });

  it('carries the text part frozen with the template, and does not fall back to the scenario\'s text when the snapshot has none', () => {
    expect(resolveCampaignEmail({ scenarioVersion: version, snapshot: { ...snapshot, text: 'Texte figé' }, liveTemplate: null })?.text).toBe('Texte figé');
    expect(resolveCampaignEmail({ scenarioVersion: version, snapshot, liveTemplate: null })?.text).toBeUndefined();
  });

  it('falls back to the live template only for a campaign that predates snapshots', () => {
    expect(resolveCampaignEmail({ scenarioVersion: null, snapshot: null, liveTemplate: live })?.bodyHtml).toBe('<p>Corps live</p>');
  });

  it('has nothing to send without a scenario or a template', () => {
    expect(resolveCampaignEmail({ scenarioVersion: null, snapshot: null, liveTemplate: null })).toBeNull();
  });
});
