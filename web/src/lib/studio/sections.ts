import { newBlockId, SECTION_PRESETS, type TemplateBlock } from '../template-blocks';
import { alert, box, button, credentials, divider, heading, links, list, paragraph, quote, table } from './builders';

// Ready-made groups of blocks, inserted in one click. Unlike a preset (a whole page), a section is one part of a page: a brand
// header, a complete sign-in form, a footer. Each build() makes new blocks with new ids.
export type Section = { id: string; label: string; description: string; kind: 'page' | 'email' | 'both'; build: (primary: string) => TemplateBlock[] };

export const SECTIONS: Section[] = [
  {
    id: 'signin-form', label: 'Formulaire de connexion', description: 'Titre, champs, bouton et lien « mot de passe oublié ».', kind: 'page',
    build: (primary) => [heading('Connexion', { size: 26, align: 'center' }), paragraph('Saisissez vos identifiants pour continuer.', { align: 'center', size: 14, container: { paddingBottom: 8 } }), credentials(), button('Se connecter', { background: primary }), links(['Mot de passe oublié ?'], { color: primary, container: { paddingTop: 12 } })],
  },
  {
    id: 'brand-header', label: 'En-tête de marque', description: 'Le nom de l’organisation en grand, centré.', kind: 'both',
    build: (primary) => [heading('{{company_name}}', { size: 22, align: 'center', color: primary, letterSpacing: 0.5, container: { paddingTop: 12, paddingBottom: 12 } })],
  },
  {
    id: 'legal-footer', label: 'Pied de page', description: 'Liens d’information et mention légale.', kind: 'both',
    build: () => [divider(), links(['Aide', 'Confidentialité', 'Mentions légales'], { color: '#475569', size: 12 }), paragraph('© {{company_name}} — Tous droits réservés', { align: 'center', color: '#64748b', size: 12 })],
  },
  {
    id: 'security-notice', label: 'Avis de sécurité', description: 'Un bandeau d’information au-dessus du formulaire.', kind: 'page',
    build: () => [{ id: newBlockId(), type: 'ALERT', container: box(), props: { text: 'Cet espace est réservé aux collaborateurs. Vos accès sont protégés.', variant: 'info' } }],
  },
  // Optional building blocks for an e-mail. None of them is a starting template: the canvas always begins empty.
  { id: 'mail-title-text', label: 'Titre et texte', description: 'Un titre suivi d’un paragraphe.', kind: 'email', build: () => [heading('Votre titre', { size: 24 }), paragraph('Bonjour {{first_name}},\n\nVotre message ici.')] },
  { id: 'mail-cta', label: 'Appel à l’action', description: 'Une phrase d’accroche et un bouton vers le lien de la campagne.', kind: 'email', build: (primary) => [paragraph('Consultez le message en cliquant sur le bouton ci-dessous.'), button('Consulter', { background: primary, full: false })] },
  { id: 'mail-info-box', label: 'Encadré d’information', description: 'Une bannière colorée pour une information importante.', kind: 'email', build: () => [alert('Information importante à porter à votre attention.', 'info')] },
  { id: 'mail-checklist', label: 'Liste de points', description: 'Trois points à puces à compléter.', kind: 'email', build: () => [paragraph('Voici ce qu’il faut retenir :'), list(['Premier point', 'Deuxième point', 'Troisième point'])] },
  { id: 'mail-quote', label: 'Citation', description: 'Un message mis en avant avec un filet de couleur.', kind: 'email', build: (primary) => [quote('Une citation à mettre en avant.', { author: 'Nom', accent: primary })] },
  { id: 'mail-table', label: 'Tableau simple', description: 'Un tableau de deux colonnes avec en-tête.', kind: 'email', build: () => [table([['Élément', 'Détail'], ['Référence', 'À compléter'], ['Date', '{{campaign_date}}']])] },
  { id: 'mail-signature', label: 'Signature', description: 'Formule de politesse, nom, fonction et organisation.', kind: 'email', build: () => [paragraph('Cordialement,\n**Prénom Nom**\nFonction — {{company_name}}', { container: { paddingTop: 16 } })] },
  ...SECTION_PRESETS.map((p) => ({ id: `legacy-${p.id}`, label: p.label, description: p.description, kind: 'both' as const, build: p.build })),
];
