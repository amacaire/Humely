import type { TemplateVariable } from '../components/TemplateVariablesPanel';

// What a landing page actually receives at render time (TrackingService#renderLandingPage) — not the
// e-mail-only variable set (template-renderer.ts's TemplateVariables also has `link`, which only makes
// sense inside an e-mail button: the landing page IS the destination, so it's left out here). Shared
// between the page-template editor (/page-templates/[templateId]) and its full-screen visual editor
// (/page-templates/[templateId]/editor).
export const LANDING_PAGE_VARIABLES: TemplateVariable[] = [
  { token: 'first_name', label: 'Prénom de l’employé', sample: 'Jean' },
  { token: 'last_name', label: 'Nom de famille de l’employé', sample: 'Dupont' },
  { token: 'email', label: 'Adresse e-mail de l’employé', sample: 'jean.dupont@exemple.fr' },
  { token: 'company_name', label: 'Nom de l’organisation', sample: 'Exemple SARL' },
  { token: 'campaign_name', label: 'Nom de la campagne', sample: 'Campagne de sensibilisation' },
  { token: 'campaign_date', label: 'Date de lancement de la campagne, en toutes lettres', sample: '12 septembre 2026' },
  { token: 'date', label: 'Date du jour — toujours actualisée au moment de l’ouverture, contrairement à campaign_date qui reste figée à la date de lancement', sample: new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) },
  { token: 'date_time', label: 'Date et heure exactes du moment de l’ouverture — comme date, plus l’heure précise', sample: `${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} à ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` },
];
