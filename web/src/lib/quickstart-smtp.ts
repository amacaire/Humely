// The rules of the quick start's sending-server step, apart from the screen: the public submission settings of the two providers most
// organisations use, which provider a host belongs to, and the phase the step is in (what has really been saved and verified).

import { tx } from './i18n';

export type Encryption = 'NONE' | 'STARTTLS' | 'TLS';
export type TestStatus = 'UNTESTED' | 'SUCCESS' | 'FAILED';

// A click fills the server part (host, port, encryption), nothing else. Values are the existing ones.
export const PROVIDERS = [
  { id: 'microsoft', label: tx('Microsoft 365'), host: 'smtp.office365.com', port: 587, encryption: 'STARTTLS' as Encryption, note: tx('Utilisez une boîte dont l’envoi SMTP authentifié est activé dans Microsoft 365 (il est désactivé par défaut).') },
  { id: 'google', label: tx('Google Workspace'), host: 'smtp.gmail.com', port: 587, encryption: 'STARTTLS' as Encryption, note: tx('Si la validation en deux étapes est activée sur ce compte, utilisez un mot de passe d’application.') },
  { id: 'other', label: tx('Autre serveur'), host: null, port: null, encryption: null, note: tx('Les paramètres sont fournis par votre hébergeur de messagerie ou votre service informatique.') },
] as const;
export type ProviderId = (typeof PROVIDERS)[number]['id'];

export const providerOf = (host: string): ProviderId | null => (host ? PROVIDERS.find((p) => p.host === host.trim().toLowerCase())?.id ?? 'other' : null);

/** Whether the server fields are exactly what a one-click provider fills in: then they can stay folded away (they are still sent as they are). */
export function isPresetServer(provider: ProviderId | null, values: { host: string; port: string; encryption: Encryption }): boolean {
  const preset = PROVIDERS.find((p) => p.id === provider);
  if (!preset || !preset.host) return false;
  return values.host.trim().toLowerCase() === preset.host && values.port === String(preset.port) && values.encryption === preset.encryption;
}

export type SmtpPhase =
  /** Nothing saved yet, or edits not saved yet (a verification of the previous settings no longer counts for them). */
  | 'unsaved'
  | 'saving'
  /** Saved, never tested. */
  | 'untested'
  | 'testing'
  | 'verified'
  | 'failed';

/** One answer to "where is this step", from the server's record and what is in flight — the saved state is never inferred from a click. */
export function smtpPhase(input: { saved: boolean; dirty: boolean; saving: boolean; testing: boolean; lastTestStatus?: TestStatus }): SmtpPhase {
  if (input.saving) return 'saving';
  if (input.testing) return 'testing';
  if (!input.saved || input.dirty) return 'unsaved';
  if (input.lastTestStatus === 'SUCCESS') return 'verified';
  if (input.lastTestStatus === 'FAILED') return 'failed';
  return 'untested';
}
