// Plain-language guidance around the sending server: which port goes with which encryption, what the usual providers use, and what the saved configuration
// says about itself. It GUIDES — it never refuses a combination: the server accepts any port and any of the three encryptions (api/src/smtp/dto.ts), and so does the form.

import { tr, tx } from './i18n';

export type Encryption = 'NONE' | 'STARTTLS' | 'TLS';
export type TestStatus = 'UNTESTED' | 'SUCCESS' | 'FAILED';

/** The port each encryption is normally used with. */
export const STANDARD_PORT: Record<Exclude<Encryption, 'NONE'>, number> = { STARTTLS: 587, TLS: 465 };

export type Guidance = { level: 'ok' | 'note' | 'warn'; message: string };

/** What to tell someone about the pair they chose. `ok` = standard, `note` = unusual but legitimate, `warn` = likely to fail or unsafe. */
export function portGuidance(port: number, encryption: Encryption): Guidance {
  if (encryption === 'NONE') return { level: 'warn', message: tr('Sans chiffrement, vos identifiants et les messages circulent en clair : à éviter, sauf serveur interne de confiance.') };
  if (port === 587 && encryption === 'STARTTLS') return { level: 'ok', message: tr('Combinaison standard : port 587 avec STARTTLS, la plus courante.') };
  if (port === 465 && encryption === 'TLS') return { level: 'ok', message: tr('Port 465 avec TLS : la connexion est chiffrée dès l’ouverture. Aussi très courant.') };
  if (port === 465 && encryption === 'STARTTLS') return { level: 'warn', message: tr('Le port 465 attend normalement TLS. Avec STARTTLS, la connexion échoue le plus souvent.') };
  if (port === 587 && encryption === 'TLS') return { level: 'warn', message: tr('Le port 587 attend normalement STARTTLS. Avec TLS, la connexion échoue le plus souvent.') };
  if (port === 25) return { level: 'note', message: tr('Le port 25 est souvent bloqué par les hébergeurs : si le test échoue, essayez le port 587 avec STARTTLS.') };
  if (port === 2525) return { level: 'note', message: tr('Le port 2525 est une alternative proposée par certains fournisseurs lorsque 587 est bloqué.') };
  return { level: 'note', message: tr('Port peu courant : vérifiez-le auprès de votre fournisseur de messagerie.') };
}

/**
 * Choosing another encryption moves the port with it — but only when the port is still the standard one of the previous choice (587 ↔ 465), so that a port
 * someone typed on purpose is never overwritten.
 */
export function portAfterEncryption(port: number, from: Encryption, to: Encryption): number {
  if (to === 'NONE' || from === 'NONE') return port;
  return port === STANDARD_PORT[from] ? STANDARD_PORT[to] : port;
}

export type ProviderPreset = { id: string; label: string; host: string; port: number; encryption: Encryption };
/** Public, well-known settings of the two providers most customers use. They only fill the form: nothing is saved until « Enregistrer ». */
export const PROVIDER_PRESETS: ProviderPreset[] = [
  { id: 'google', label: tx('Google (Gmail, Workspace)'), host: 'smtp.gmail.com', port: 587, encryption: 'STARTTLS' },
  { id: 'microsoft', label: tx('Microsoft 365'), host: 'smtp.office365.com', port: 587, encryption: 'STARTTLS' },
];

/** A reminder that fits the provider the host belongs to (and only then). */
export function providerHint(host: string): string | null {
  const h = host.trim().toLowerCase();
  if (h === 'smtp.gmail.com' || h.endsWith('.google.com')) return tr('Google demande un mot de passe d’application, pas votre mot de passe habituel.');
  if (h === 'smtp.office365.com' || h.endsWith('.office365.com') || h.endsWith('.outlook.com')) return tr('Microsoft 365 peut exiger que l’envoi SMTP authentifié soit activé pour ce compte.');
  return null;
}

export type SmtpStateKey = 'none' | 'untested' | 'testing' | 'ok' | 'failed';
export type SmtpState = { key: SmtpStateKey; tone: 'neutral' | 'attention' | 'busy' | 'ok' | 'error' };

/** The state of the SAVED configuration — never of the form: `testing` while a test runs, else what the last test really said. */
export function smtpState(config: { lastTestStatus: TestStatus } | null, testing: boolean): SmtpState {
  if (!config) return { key: 'none', tone: 'attention' };
  if (testing) return { key: 'testing', tone: 'busy' };
  if (config.lastTestStatus === 'SUCCESS') return { key: 'ok', tone: 'ok' };
  if (config.lastTestStatus === 'FAILED') return { key: 'failed', tone: 'error' };
  return { key: 'untested', tone: 'attention' };
}

export type SmtpDraft = { host: string; port: number; encryption: Encryption; username: string; fromEmail: string; fromName: string; passwordTyped: boolean };
export type SmtpSaved = { host: string; port: number; encryption: Encryption; username: string; fromEmail: string; fromName: string };

/** Which fields of the form differ from what is saved — the list shown when a test is about to use the SAVED values, not these. */
export function changedFields(saved: SmtpSaved, draft: SmtpDraft): string[] {
  const out: string[] = [];
  if (draft.host.trim() !== saved.host) out.push(tr('Hôte SMTP'));
  if (draft.port !== saved.port) out.push(tr('Port'));
  if (draft.encryption !== saved.encryption) out.push(tr('Chiffrement'));
  if (draft.username.trim() !== saved.username) out.push(tr('Nom d’utilisateur'));
  if (draft.passwordTyped) out.push(tr('Mot de passe'));
  if (draft.fromEmail.trim().toLowerCase() !== saved.fromEmail) out.push(tr('Adresse d’expédition'));
  if (draft.fromName.trim() !== saved.fromName) out.push(tr('Nom de l’expéditeur'));
  return out;
}

/**
 * What to try after a failed test, in plain words. The server answers with a short, safe sentence (api/src/smtp/smtp-errors.ts) — never the raw exception — and this
 * reads that sentence to suggest what to check first. An unknown sentence gets the general advice.
 */
export function failureAdvice(message: string | null | undefined): string[] {
  const m = (message ?? '').toLowerCase();
  if (m.includes('authentification refusée')) return [tr('Vérifiez le nom d’utilisateur : c’est souvent l’adresse e-mail complète.'), tr('Ressaisissez le mot de passe : une faute de frappe se voit mal dans un champ masqué.'), tr('Google et Microsoft peuvent exiger un mot de passe d’application ou l’activation de l’envoi SMTP pour ce compte.')];
  if (m.includes('connexion refusée')) return [tr('Vérifiez l’hôte et le port auprès de votre fournisseur.'), tr('Le serveur n’accepte peut-être pas les connexions de l’extérieur sur ce port.')];
  if (m.includes('résoudre')) return [tr('Vérifiez l’orthographe de l’hôte, par exemple smtp.exemple.fr.')];
  if (m.includes('pas répondu') || m.includes('interrompue')) return [tr('Vérifiez que le port et le chiffrement vont ensemble (587 avec STARTTLS, 465 avec TLS).'), tr('Un pare-feu ou votre hébergeur peut bloquer ce port : essayez-en un autre.')];
  if (m.includes('réseau interne')) return [tr('Utilisez l’adresse publique de votre serveur d’envoi, pas une adresse de réseau interne.')];
  return [tr('Vérifiez l’hôte, le port, le chiffrement et vos identifiants, puis relancez le test.')];
}
