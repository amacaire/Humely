// The logic behind "Recevoir mon lien" (components/portal/LinkRequest.tsx), kept pure so it can be tested.
//
// What the API really does (employees/public-portal.controller.ts): POST /public/portal/request-link answers `{requested: true}` WHATEVER the address — known or
// not, an e-mail on its way or not (the work is done after responding, so that neither the answer nor its timing leaks anything). The page therefore never says
// "e-mail sent": it says "if this address is known, a link has been sent". The same route is limited to 5 requests a minute per client (429), and an address that
// asked too often within the hour is silently absorbed — which is why "renvoyer" waits a little and why the help text ends on "contactez votre équipe informatique".
import { PublicApiError } from './api';

/** The subject of the e-mail ends with this (employees/portal-link-email.ts: `${org} · Le lien de votre espace de formation`): the one thing that tells it apart in a full inbox. */
export const LINK_EMAIL_SUBJECT_HINT = 'Le lien de votre espace de formation';

/** The organisation hint is only ever a slug (see api employees/portal-link.ts `isOrganisationHint`): anything else is ignored rather than sent. */
export const organisationHint = (value: string | null | undefined): string | null => (value && /^[a-z0-9][a-z0-9-]{0,119}$/.test(value) ? value : null);

export const EXAMPLE_ADDRESS = 'prenom.nom@entreprise.fr';

/** How long "Renvoyer le lien" waits after a request — long enough for the first e-mail to arrive, short enough not to feel stuck. */
export const RESEND_DELAY_SECONDS = 30;

/** What people paste or type: spaces around (or inside, from a copied signature), angle brackets, a `mailto:` prefix, an invisible character. */
export function cleanAddress(raw: string): string {
  return raw
    .replace(/[​-‍﻿]/g, '')
    .replace(/^\s*mailto:/i, '')
    .replace(/^\s*<|>\s*$/g, '')
    .replace(/\s+/g, '')
    .trim();
}

export type AddressProblem = 'empty' | 'incomplete';

/**
 * A deliberately gentle check: something before an @, something after it, a dot with letters on both sides. It only catches what is plainly a typo; the API
 * (class-validator) has the last word and its 400 is handled as "invalid" below. Nothing here says whether the address EXISTS.
 */
export function addressProblem(raw: string): AddressProblem | null {
  const email = cleanAddress(raw);
  if (!email) return 'empty';
  return /^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$/.test(email) ? null : 'incomplete';
}

export const PROBLEM_MESSAGE: Record<AddressProblem, string> = {
  empty: 'Indiquez votre adresse e-mail professionnelle.',
  incomplete: `Cette adresse semble incomplète. Exemple : ${EXAMPLE_ADDRESS}`,
};

export type RequestFailure = 'invalid' | 'rate' | 'unavailable';

/** From what the call threw: 400 = the API refused the address, 429 = too many requests, anything else (network, server) = try again. */
export function failureOf(cause: unknown): RequestFailure {
  if (cause instanceof PublicApiError) {
    if (cause.status === 400) return 'invalid';
    if (cause.status === 429) return 'rate';
  }
  return 'unavailable';
}

export const FAILURE_MESSAGE: Record<RequestFailure, string> = {
  invalid: `Cette adresse n’est pas valide. Vérifiez-la : elle ressemble à ${EXAMPLE_ADDRESS}.`,
  rate: 'Trop de demandes en peu de temps. Patientez une minute, puis réessayez.',
  unavailable: 'La demande n’a pas pu partir. Votre adresse est conservée : réessayez dans un instant.',
};

/** Seconds left before a resend is possible, from the time of the last request. Never negative. */
export function resendWait(sentAt: number, now: number, delaySeconds = RESEND_DELAY_SECONDS): number {
  return Math.max(0, Math.ceil(delaySeconds - (now - sentAt) / 1000));
}
