import { describe, expect, it } from 'vitest';
import type { InboxEmail } from './course-content';
import { avatarColour, emailsInFolder, initialsOf, matchesQuery, placementOf, splitBody, unreadCount } from './inbox-mail';

const mail = (id: string, patch: Partial<InboxEmail> = {}): InboxEmail => ({
  id, fromName: 'Claire Martin', fromEmail: 'claire.martin@exemple.fr', subject: 'Réunion du lundi', preview: 'Ordre du jour en pièce jointe', date: 'Lun. 09:12',
  body: 'Bonjour,\n\nVoici l’ordre du jour.\n\nCordialement,\nClaire Martin\nDirectrice financière', attachments: [], links: [], isFraudulent: false, explanation: '', ...patch,
});
const a = mail('a'); const b = mail('b', { fromName: 'Support', fromEmail: 'help@exemple.io', subject: 'Votre colis' }); const c = mail('c', { isFraudulent: true, explanation: 'Adresse imitée.' });
const all = [a, b, c];
const ids = (list: InboxEmail[]) => list.map((e) => e.id);

describe('emailsInFolder', () => {
  it('shows everything in the inbox until the learner moves something', () => {
    expect(ids(emailsInFolder(all, 'inbox', {}, new Set()))).toEqual(['a', 'b', 'c']);
  });
  it('moves an email to the archive or the trash, and out of the inbox', () => {
    const placement = { a: 'archive', b: 'trash' } as const;
    expect(ids(emailsInFolder(all, 'inbox', placement, new Set()))).toEqual(['c']);
    expect(ids(emailsInFolder(all, 'archive', placement, new Set()))).toEqual(['a']);
    expect(ids(emailsInFolder(all, 'trash', placement, new Set()))).toEqual(['b']);
  });
  it('lists the learner’s own stars as Important, except what was thrown away', () => {
    expect(ids(emailsInFolder(all, 'important', { b: 'trash' }, new Set(['a', 'b'])))).toEqual(['a']);
  });
  it('has nothing in Sent and Drafts', () => {
    expect(emailsInFolder(all, 'sent', {}, new Set(['a']))).toEqual([]);
    expect(emailsInFolder(all, 'drafts', {}, new Set())).toEqual([]);
  });
  it('treats an email with no placement as being in the inbox', () => {
    expect(placementOf({}, 'a')).toBe('inbox');
  });
});

describe('matchesQuery', () => {
  it('matches everything on an empty query', () => expect(matchesQuery(a, '  ')).toBe(true));
  it('ignores case and accents', () => {
    expect(matchesQuery(a, 'REUNION')).toBe(true);
    expect(matchesQuery(a, 'directrice financiere')).toBe(true);
  });
  it('needs every word, anywhere in sender, subject, preview, body or attachment name', () => {
    expect(matchesQuery(a, 'claire ordre')).toBe(true);
    expect(matchesQuery(a, 'claire colis')).toBe(false);
    expect(matchesQuery(mail('d', { attachments: [{ id: 'x', name: 'Facture-2024.pdf', kind: 'pdf', preview: '' }] }), 'facture')).toBe(true);
  });
  it('is blind to the answer: the explanation is never searched', () => {
    expect(matchesQuery(c, 'imitee')).toBe(false);
  });
});

describe('splitBody', () => {
  it('sets a closing block apart as the signature, without changing the text', () => {
    const { paragraphs, signature } = splitBody(a.body);
    expect(paragraphs).toEqual(['Bonjour,', 'Voici l’ordre du jour.']);
    expect(signature).toBe('Cordialement,\nClaire Martin\nDirectrice financière');
  });
  it('keeps a body with no sign-off as plain paragraphs', () => {
    expect(splitBody('Premier paragraphe.\n\nDeuxième paragraphe qui est une phrase normale et assez longue pour ne pas ressembler à une signature du tout.')).toEqual({
      paragraphs: ['Premier paragraphe.', 'Deuxième paragraphe qui est une phrase normale et assez longue pour ne pas ressembler à une signature du tout.'], signature: null,
    });
  });
  it('never treats a one-paragraph email as only a signature', () => {
    expect(splitBody('Cordialement,\nMoi').signature).toBeNull();
  });
  it('copes with an empty body', () => expect(splitBody('')).toEqual({ paragraphs: [], signature: null }));
});

describe('unreadCount', () => {
  it('counts what has not been opened', () => expect(unreadCount(all, new Set(['a']))).toBe(2));
});

describe('avatars', () => {
  it('gives the same colour to the same sender, whatever the email says about itself', () => {
    expect(avatarColour('x@y.fr')).toEqual(avatarColour('x@y.fr'));
    expect(avatarColour(a.fromEmail)).toEqual(avatarColour(mail('z', { isFraudulent: true }).fromEmail));
  });
  it('makes initials from the first and last word of the name', () => {
    expect(initialsOf('Claire Martin')).toBe('CM');
    expect(initialsOf('Support')).toBe('S');
    expect(initialsOf('  jean  de la  Tour ')).toBe('JT');
    expect(initialsOf('')).toBe('?');
  });
});
