// Pure helpers around the e-mail a person actually receives. The stored body of a visual e-mail is a FRAGMENT (tables + inline styles);
// the document around it — doctype, language, viewport, title — is added when the message is previewed or sent, never stored, so a
// change here reaches every message without rewriting a single template.

import { escapeHtml } from '../text-escape';

export const TEST_SUBJECT_PREFIX = '[TEST] ';
/** At most this many test messages per organisation per rolling hour (counted from the audit trail). */
export const TEST_SENDS_PER_HOUR = 20;

export function wrapEmailDocument(opts: { body: string; subject: string; language: string; backgroundColor?: string }): string {
  const lang = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(opts.language) ? opts.language : 'fr';
  const bg = opts.backgroundColor && /^#[0-9a-fA-F]{3,8}$/.test(opts.backgroundColor) ? opts.backgroundColor : '#ffffff';
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="X-UA-Compatible" content="IE=edge"><title>${escapeHtml(opts.subject)}</title></head><body style="margin:0;padding:0;background-color:${bg}">${opts.body}</body></html>`;
}

/** A visible band at the top of a test message, so nobody mistakes it for a campaign message. */
export function testBanner(senderEmail: string): string {
  return `<div style="background:#fef3c7;color:#78350f;font-family:Arial,sans-serif;font-size:13px;line-height:1.4;padding:10px 16px;text-align:center;border-bottom:1px solid #fcd34d">Message de test envoyé depuis l’éditeur par ${escapeHtml(senderEmail)}. Les variables sont remplacées par des données fictives ; aucun suivi n’est actif et aucune campagne n’est concernée.</div>`;
}

export function testText(text: string, senderEmail: string): string {
  return `[Message de test envoyé depuis l’éditeur par ${senderEmail} — données fictives, aucun suivi, aucune campagne.]\n\n${text}`;
}

export type RecipientVerdict = { ok: true; address: string } | { ok: false; reason: string };

/** A test goes to the person who asks for it or to a member of the same organisation — never to an arbitrary address (no relay for outside mail). */
export function checkTestRecipient(to: string, allowed: Iterable<string>): RecipientVerdict {
  const address = to.trim().toLowerCase();
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(address) || address.length > 254) return { ok: false, reason: 'Adresse e-mail invalide.' };
  const set = new Set([...allowed].map((a) => a.trim().toLowerCase()));
  if (!set.has(address)) return { ok: false, reason: 'Un message de test ne peut être envoyé qu’à vous-même ou à un membre de votre organisation.' };
  return { ok: true, address };
}

export function testLimitReached(sentLastHour: number): boolean {
  return sentLastHour >= TEST_SENDS_PER_HOUR;
}
