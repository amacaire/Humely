import { html as swilePage } from './pages/swile';
import { html as bitwardenPage } from './pages/bitwarden';
import { html as dropboxLoginPage } from './pages/dropbox-login';
import { html as dropboxPasswordNoticeEmail } from './emails/dropbox-password-notice';

export type ImportedPageEntry = {
  slug: string;
  name: string;
  description: string;
  category: string;
  html: string;
};

export type ImportedEmailEntry = {
  slug: string;
  name: string;
  subject: string;
  category: string;
  html: string;
};

/**
 * Vendor-realistic landing pages and e-mails brought into the Humely library (see README.md in this folder for
 * provenance and the import process). Each entry's `html` has already been rewritten for Humely: external assets
 * re-hosted under /imported-templates/assets, and the source vendor's own placeholder syntax replaced by Humely's
 * ({{first_name}}, {{link}}, …). Sanitized with sanitizeImportedTemplateHtml() at seed time, same as everything
 * else that reaches page_templates/email_templates — see ImportedTemplatesSeed.
 */
export const IMPORTED_PAGES: ImportedPageEntry[] = [
  {
    slug: 'imported-swile-connexion',
    name: 'Swile — Connexion',
    description: "Page de connexion simulée d'un service de titres-restaurant/avantages salariés (formulaire e-mail + mot de passe).",
    category: 'Swile',
    html: swilePage,
  },
  {
    slug: 'imported-bitwarden-connexion',
    name: 'Bitwarden — Connexion au coffre-fort',
    description: 'Page de connexion simulée à un gestionnaire de mots de passe (adresse e-mail + mot de passe principal).',
    category: 'Bitwarden',
    html: bitwardenPage,
  },
  {
    slug: 'imported-dropbox-connexion',
    name: 'Dropbox — Connexion',
    description: "Page de connexion simulée à Dropbox (options Google/Apple + formulaire courriel + mot de passe).",
    category: 'Dropbox',
    html: dropboxLoginPage,
  },
];

export const IMPORTED_EMAILS: ImportedEmailEntry[] = [
  {
    slug: 'imported-mail-dropbox-password-notice',
    name: 'Dropbox — Avis de mise à jour du mot de passe',
    subject: 'Une action pourrait vous être demandée à votre prochaine connexion',
    category: 'Dropbox',
    html: dropboxPasswordNoticeEmail,
  },
];
