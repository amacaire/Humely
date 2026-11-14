import { alert, box, button, columns, credentials, divider, document as doc, file, heading, links, paragraph, social, spacer } from './builders';
import type { TemplateBlockDocument } from '../template-blocks';

// Starting points for the Studio. Each preset is a real, fully editable document — never a picture of one — built in code
// from the same blocks the editor offers, and checked by the server like any other save. A preset builds a NEW document
// (fresh block ids) each time, so two pages made from the same preset never share an id.

export type Preset = { id: string; name: string; description: string; tag: string; build: () => TemplateBlockDocument };

const SLATE = '#0f172a';
const MUTED = '#64748b';

const classic = (): TemplateBlockDocument => doc([
  heading('{{company_name}}', { size: 22, align: 'center', color: '#2563eb', letterSpacing: 0.5, container: { paddingBottom: 4 } }),
  heading('Connexion', { size: 28, align: 'center', color: SLATE, container: { paddingTop: 4, paddingBottom: 4 } }),
  paragraph('Saisissez vos identifiants pour accéder à votre espace.', { align: 'center', color: MUTED, size: 14, container: { paddingBottom: 12 } }),
  credentials(),
  button('Se connecter'),
  links(['Mot de passe oublié ?'], { container: { paddingTop: 12 } }),
  divider(),
  paragraph('© {{company_name}} — Accès réservé aux collaborateurs', { align: 'center', color: '#64748b', size: 12 }),
], { backgroundColor: '#eef2f7', cardBackgroundColor: '#ffffff', verticalAlign: 'center', contentWidth: 440, cardRadius: 16, cardShadow: 'md', cardPadding: 40 });

const minimal = (): TemplateBlockDocument => doc([
  heading('Se connecter', { size: 28, color: SLATE, container: { paddingBottom: 2 } }),
  paragraph('à {{company_name}}', { color: MUTED, size: 15, container: { paddingBottom: 16 } }),
  credentials({ radius: 8 }),
  button('Continuer', { background: SLATE, radius: 8, container: { paddingTop: 16 } }),
  links(['Mot de passe oublié ?'], { align: 'left', color: SLATE, container: { paddingTop: 12 } }),
], { backgroundColor: '#ffffff', cardBackgroundColor: null, verticalAlign: 'center', contentWidth: 380, primaryColor: SLATE });

const brandPanel = (title: string, lines: string[]) => [
  heading('{{company_name}}', { size: 24, color: '#ffffff', letterSpacing: 0.5, container: { paddingTop: 0 } }),
  spacer(24),
  heading(title, { level: 1, size: 28, color: '#ffffff', container: { paddingBottom: 6 } }),
  ...lines.map((line) => paragraph(line, { color: '#e0e7ff', size: 15, lineHeight: 1.6 })),
];

const illustration = (): TemplateBlockDocument => doc([
  columns([
    [...brandPanel('Votre espace de travail, en toute sécurité', ['Retrouvez vos outils, vos documents et vos équipes au même endroit.']), heading('🔐', { size: 48, color: '#ffffff', align: 'left', container: { paddingTop: 28 } })],
    [heading('Bon retour 👋', { size: 28, color: SLATE, container: { paddingBottom: 2 } }), paragraph('Connectez-vous pour continuer.', { color: MUTED, size: 14, container: { paddingBottom: 12 } }), credentials(), button('Se connecter', { container: { paddingTop: 16 } }), links(['Mot de passe oublié ?'], { align: 'left', container: { paddingTop: 12 } })],
  ], [46, 54], { gap: 0, valign: 'stretch', styles: [box({ backgroundColor: '#1d4ed8', paddingTop: 48, paddingBottom: 48, paddingX: 36 }), box({ backgroundColor: '#ffffff', paddingTop: 48, paddingBottom: 48, paddingX: 40 })] }),
], { backgroundColor: '#e8eefc', cardBackgroundColor: '#ffffff', verticalAlign: 'center', contentWidth: 900, cardRadius: 20, cardShadow: 'lg', cardPadding: 0 });

const backdrop = (): TemplateBlockDocument => doc([
  heading('{{company_name}}', { size: 20, align: 'center', color: '#4338ca', letterSpacing: 1, container: { paddingBottom: 2 } }),
  heading('Bienvenue', { size: 28, align: 'center', color: SLATE, container: { paddingTop: 2, paddingBottom: 2 } }),
  paragraph('Identifiez-vous pour accéder au portail.', { align: 'center', color: MUTED, size: 14, container: { paddingBottom: 12 } }),
  credentials({ radius: 12 }),
  button('Accéder au portail', { background: '#4338ca', radius: 12, container: { paddingTop: 16 } }),
  links(['Besoin d’aide ?'], { color: '#4338ca', container: { paddingTop: 12 } }),
], { backgroundColor: '#4f46e5', backgroundGradient: { from: '#4f46e5', to: '#0ea5e9', angle: 135 }, cardBackgroundColor: 'rgba(255,255,255,0.95)', verticalAlign: 'center', contentWidth: 420, cardRadius: 20, cardShadow: 'lg', cardPadding: 40, primaryColor: '#4338ca' });

const split = (): TemplateBlockDocument => doc([
  columns([
    [heading('Connexion', { size: 28, color: SLATE, container: { paddingBottom: 2 } }), paragraph('Accédez à votre compte {{company_name}}.', { color: MUTED, size: 14, container: { paddingBottom: 12 } }), credentials(), button('Se connecter', { container: { paddingTop: 16 } }), links(['Mot de passe oublié ?', 'Créer un compte'], { align: 'left', container: { paddingTop: 14 } })],
    [heading('{{company_name}}', { size: 22, color: '#ffffff', letterSpacing: 0.5 }), spacer(20), heading('Une seule identité pour tous vos services', { level: 2, size: 24, color: '#ffffff', container: { paddingBottom: 8 } }), paragraph('✔  Accès sécurisé à vos applications', { color: '#dbeafe', size: 15 }), paragraph('✔  Vos documents toujours à portée de main', { color: '#dbeafe', size: 15 }), paragraph('✔  Un support disponible en cas de besoin', { color: '#dbeafe', size: 15 })],
  ], [55, 45], { gap: 0, valign: 'stretch', stackOn: 'tablet', styles: [box({ backgroundColor: '#ffffff', paddingTop: 52, paddingBottom: 52, paddingX: 44 }), box({ backgroundColor: '#0f3d91', paddingTop: 52, paddingBottom: 52, paddingX: 36 })] }),
], { backgroundColor: '#f1f5f9', cardBackgroundColor: '#ffffff', verticalAlign: 'center', contentWidth: 980, cardRadius: 20, cardShadow: 'lg', cardPadding: 0 });

const institutional = (): TemplateBlockDocument => doc([
  heading('{{company_name}}', { level: 1, size: 26, color: '#ffffff', letterSpacing: 0.5, container: { backgroundColor: '#1e3a8a', paddingTop: 28, paddingBottom: 28, paddingX: 32 } }),
  alert('Portail réservé aux collaborateurs. Toute tentative d’accès non autorisée est enregistrée.', 'info', { backgroundColor: '#ffffff', paddingTop: 20, paddingBottom: 4, paddingX: 32 }),
  heading('Authentification', { size: 22, color: SLATE, container: { backgroundColor: '#ffffff', paddingTop: 20, paddingBottom: 2, paddingX: 32 } }),
  paragraph('Utilisez votre compte professionnel pour ouvrir une session.', { color: MUTED, size: 14, container: { backgroundColor: '#ffffff', paddingBottom: 8, paddingX: 32 } }),
  credentials({ radius: 6, container: { backgroundColor: '#ffffff', paddingX: 32 } }),
  button('Ouvrir une session', { background: '#1e3a8a', radius: 6, full: false, align: 'left', container: { backgroundColor: '#ffffff', paddingTop: 16, paddingBottom: 24, paddingX: 32 } }),
  links(['Aide', 'Confidentialité', 'Mentions légales'], { color: '#475569', size: 12, container: { paddingTop: 20 } }),
], { backgroundColor: '#f1f5f9', cardBackgroundColor: null, verticalAlign: 'top', contentWidth: 640, fontFamily: 'Georgia, serif', primaryColor: '#1e3a8a' });

const compact = (): TemplateBlockDocument => doc([
  heading('Connexion', { size: 20, align: 'center', color: SLATE, container: { paddingBottom: 12 } }),
  credentials({ radius: 8, container: { paddingTop: 0 } }),
  button('Se connecter', { radius: 8, container: { paddingTop: 14 } }),
  paragraph('{{company_name}}', { align: 'center', color: '#64748b', size: 12, container: { paddingTop: 12, paddingBottom: 0 } }),
], { backgroundColor: '#0f172a', cardBackgroundColor: '#ffffff', verticalAlign: 'center', contentWidth: 340, cardRadius: 14, cardShadow: 'lg', cardPadding: 28 });

const fullscreen = (): TemplateBlockDocument => doc([
  heading('{{company_name}}', { size: 22, align: 'center', color: '#ffffff', letterSpacing: 1.5, container: { paddingBottom: 18 } }),
  heading('Connexion sécurisée', { size: 30, align: 'center', color: '#ffffff', container: { paddingBottom: 4 } }),
  paragraph('Identifiez-vous pour poursuivre.', { align: 'center', color: '#cbd5e1', size: 15, container: { paddingBottom: 12 } }),
  credentials({ radius: 10 }),
  button('Se connecter', { background: '#ffffff', color: SLATE, container: { paddingTop: 18 } }),
  links(['Mot de passe oublié ?', 'Aide'], { color: '#cbd5e1', container: { paddingTop: 14 } }),
], { backgroundColor: '#0f172a', backgroundGradient: { from: '#0f172a', to: '#1e3a8a', angle: 160 }, cardBackgroundColor: null, verticalAlign: 'center', contentWidth: 420 });

const blank = (): TemplateBlockDocument => doc([heading('Titre de votre page', { size: 28, align: 'center', color: SLATE })], { backgroundColor: '#f1f5f9', cardBackgroundColor: '#ffffff', verticalAlign: 'center', contentWidth: 440, cardRadius: 16, cardShadow: 'md', cardPadding: 40 });

export const BLANK_PRESET: Preset = { id: 'blank', name: 'Page vierge', description: 'Une carte centrée avec un titre : tout reste à construire.', tag: 'Libre', build: blank };

export const PAGE_PRESETS: Preset[] = [
  { id: 'classic', name: 'Carte centrée', description: 'La connexion classique : une carte blanche au centre de la page.', tag: 'Classique', build: classic },
  { id: 'minimal', name: 'Minimaliste', description: 'Sans carte ni décor : un titre, deux champs, un bouton.', tag: 'Sobre', build: minimal },
  { id: 'illustration', name: 'Avec illustration', description: 'Un panneau de marque à gauche, le formulaire à droite.', tag: 'Marque', build: illustration },
  { id: 'backdrop', name: 'Arrière-plan personnalisé', description: 'Un dégradé de fond et une carte légèrement translucide.', tag: 'Visuel', build: backdrop },
  { id: 'split', name: 'Deux colonnes', description: 'Formulaire à gauche, présentation de l’organisation à droite.', tag: 'Institutionnel', build: split },
  { id: 'institutional', name: 'Présentation institutionnelle', description: 'Bandeau d’en-tête, avertissement, formulaire et pied de page.', tag: 'Institutionnel', build: institutional },
  { id: 'compact', name: 'Carte compacte', description: 'Une petite carte sur fond sombre, comme un pop-up de connexion.', tag: 'Compact', build: compact },
  { id: 'fullscreen', name: 'Plein écran', description: 'Un fond dégradé plein écran, sans carte, texte clair.', tag: 'Immersif', build: fullscreen },
];

// --- E-mails -------------------------------------------------------------------------------------------------------------

const mailTokens = { backgroundColor: '#f1f5f9', cardBackgroundColor: '#ffffff', contentWidth: 560, cardRadius: 12, cardPadding: 0 } as const;
const band = (text: string, background = '#1e3a8a') => heading(text, { size: 20, color: '#ffffff', letterSpacing: 0.5, container: { backgroundColor: background, paddingTop: 22, paddingBottom: 22, paddingX: 32 } });
const body = (extra: Parameters<typeof paragraph>[1] = {}) => ({ container: { paddingX: 32 }, ...extra });

export const EMAIL_PRESETS: Preset[] = [
  {
    id: 'security-alert', name: 'Alerte de sécurité', description: 'Une activité inhabituelle à confirmer, avec un bouton d’action.', tag: 'Urgence',
    build: () => doc([
      band('{{company_name}} · Sécurité'),
      alert('Une connexion inhabituelle a été détectée sur votre compte.', 'warning', { paddingTop: 24, paddingBottom: 4, paddingX: 32 }),
      heading('Bonjour {{first_name}},', { size: 20, color: SLATE, container: { paddingX: 32, paddingTop: 16, paddingBottom: 4 } }),
      paragraph('Pour votre protection, nous vous demandons de vérifier cette activité dès maintenant. Sans action de votre part, l’accès pourra être suspendu.', body({ lineHeight: 1.6 })),
      button('Vérifier mon compte', { full: false, container: { paddingX: 32, paddingTop: 12, paddingBottom: 16 } }),
      paragraph('Si vous êtes à l’origine de cette connexion, vous pouvez ignorer ce message.', body({ size: 13, color: MUTED })),
      paragraph('© {{company_name}} — Service informatique', body({ size: 12, color: '#64748b', container: { paddingX: 32, paddingTop: 16, paddingBottom: 24 } })),
    ], { ...mailTokens, primaryColor: '#1e3a8a' }),
  },
  {
    id: 'shared-document', name: 'Document partagé', description: 'Un collègue partage un document : carte de fichier et bouton.', tag: 'Collaboration',
    build: () => doc([
      band('{{company_name}}', '#0f766e'),
      heading('Un document a été partagé avec vous', { size: 20, color: SLATE, container: { paddingX: 32, paddingTop: 24, paddingBottom: 4 } }),
      paragraph('Bonjour {{first_name}}, un document vous attend dans l’espace partagé.', body({ lineHeight: 1.6 })),
      { ...file('Planning-T4.pdf', 'Partagé aujourd’hui · 1,2 Mo', 'PDF', 'Ouvrir le document', '#0f766e'), container: box({ paddingX: 32, paddingTop: 12, paddingBottom: 20 }) },
      paragraph('Ce lien est réservé aux collaborateurs de {{company_name}}.', body({ size: 12, color: '#64748b', container: { paddingX: 32, paddingBottom: 24 } })),
    ], { ...mailTokens, primaryColor: '#0f766e' }),
  },
  {
    id: 'hr-notice', name: 'Information RH', description: 'Un message de la direction des ressources humaines à consulter.', tag: 'Interne',
    build: () => doc([
      band('Ressources humaines', '#7c3aed'),
      heading('Mise à jour de votre dossier', { size: 20, color: SLATE, container: { paddingX: 32, paddingTop: 24, paddingBottom: 4 } }),
      paragraph('Bonjour {{first_name}},\n\nDe nouveaux éléments sont disponibles dans votre espace personnel. Merci de les consulter avant la fin de la semaine.', body({ lineHeight: 1.6 })),
      button('Consulter mon espace', { background: '#7c3aed', full: false, container: { paddingX: 32, paddingTop: 12, paddingBottom: 20 } }),
      paragraph('Cordialement,\nLa direction des ressources humaines', body({ size: 14, container: { paddingX: 32, paddingBottom: 28 } })),
    ], { ...mailTokens, primaryColor: '#7c3aed' }),
  },
];

export const BLANK_EMAIL_PRESET: Preset = {
  id: 'blank-email', name: 'E-mail vierge', description: 'Un titre et un bouton : tout reste à écrire.', tag: 'Libre',
  build: () => doc([heading('Bonjour {{first_name}},', { size: 22, color: SLATE, container: { paddingX: 32, paddingTop: 28 } }), paragraph('Votre message ici.', body({ container: { paddingX: 32 } })), button('Consulter', { full: false, container: { paddingX: 32, paddingTop: 12, paddingBottom: 28 } })], mailTokens),
};

export const presetsFor = (kind: 'page' | 'email') => (kind === 'page' ? [BLANK_PRESET, ...PAGE_PRESETS] : [BLANK_EMAIL_PRESET, ...EMAIL_PRESETS]);
