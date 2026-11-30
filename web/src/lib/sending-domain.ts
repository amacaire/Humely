// The sending domain, as a person types it and as it relates to the sender address. Pure helpers: the server only requires 3 characters (api/src/onboarding/dto.ts),
// so the checks here are help for the person typing — they do not stand in for a server rule, and the server remains the authority on what it accepts.

import { tr } from './i18n';

export type DomainParse = { value: string; error: string | null; fixed: string | null };

const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

/**
 * Reads what was typed as a domain name. It quietly forgives what is easy to forgive (capitals, spaces, « https:// », a path) and says so; it explains what it cannot
 * (an e-mail address, a name with no dot, forbidden characters) and, for an address, offers the domain that follows the « @ ».
 */
export function parseDomainInput(raw: string): DomainParse {
  const typed = raw.trim();
  if (!typed) return { value: '', error: null, fixed: null };
  if (typed.includes('@')) {
    const after = typed.split('@').pop()!.trim().toLowerCase();
    return { value: after, error: tr('Saisissez le nom de domaine, pas une adresse e-mail. Le domaine de cette adresse est « {domain} ».', { domain: after }), fixed: null };
  }
  let value = typed.toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '').replace(/\.$/, '');
  const changed = value !== typed;
  if (/\s/.test(value)) return { value, error: tr('Un nom de domaine ne contient pas d’espace.'), fixed: null };
  const labels = value.split('.');
  if (labels.length < 2 || labels.some((l) => l === '')) return { value, error: tr('Il manque l’extension, par exemple « .fr » ou « .com » : exemple.fr.'), fixed: null };
  if (!labels.every((l) => LABEL.test(l))) return { value, error: tr('Seuls les lettres, les chiffres, les tirets et les points sont permis dans un nom de domaine.'), fixed: null };
  if (!/^[a-z]{2,}$/.test(labels[labels.length - 1])) return { value, error: tr('L’extension du domaine n’est pas valide.'), fixed: null };
  value = labels.join('.');
  return { value, error: null, fixed: changed ? value : null };
}

export type SenderCheck = 'no-domain' | 'unverified' | 'match' | 'mismatch' | 'no-sender';

/**
 * Does the sender address belong to the domain the organisation proved? An address on a subdomain of it counts. `unverified` = a domain is declared but not (yet) proved.
 * No server rule enforces this today: the check only tells the administrator what the page next to this one asks for.
 */
export function senderCheck(fromEmail: string | undefined, domain: { domain: string; status: string } | null | undefined): SenderCheck {
  const address = (fromEmail ?? '').trim().toLowerCase();
  if (!address.includes('@')) return 'no-sender';
  if (!domain || domain.status === 'NOT_CONFIGURED') return 'no-domain';
  if (domain.status !== 'VERIFIED') return 'unverified';
  const host = address.split('@').pop()!;
  const verified = domain.domain.toLowerCase();
  return host === verified || host.endsWith(`.${verified}`) ? 'match' : 'mismatch';
}

/** The message to hand to whoever manages the DNS of the domain: what to add, where, and why. Built from the record the server just returned. */
export function dnsRequestText(domain: string, record: { name: string; value: string }): string {
  return [
    tr('Bonjour,'),
    '',
    tr('Pour prouver que {domain} nous appartient, merci d’ajouter cet enregistrement DNS de type TXT :', { domain }),
    '',
    tr('Nom : {name}', { name: record.name }),
    tr('Type : TXT'),
    tr('Valeur : {value}', { value: record.value }),
    '',
    tr('Il n’affecte ni la messagerie ni le site. Merci de me prévenir une fois ajouté.'),
  ].join('\n');
}
