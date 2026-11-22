import type { TemplateVariable } from '../TemplateVariablesPanel';

// Same set as /admin/email-templates's own VARIABLES: the one entry a landing page's own set does not have is `link`, since inside an e-mail it is the only place `{{link}}` means anything.
// `sample` values are what the preview shows; labels say, in plain words, what each one becomes in the message sent to a person.
export const EMAIL_VARIABLES: TemplateVariable[] = [
  { token: 'first_name', label: 'Prénom de l’employé', sample: 'Jean' },
  { token: 'last_name', label: 'Nom de famille de l’employé', sample: 'Dupont' },
  { token: 'email', label: 'Adresse e-mail de l’employé', sample: 'jean.dupont@exemple.fr' },
  { token: 'company_name', label: 'Nom de l’organisation', sample: 'Exemple SARL' },
  { token: 'campaign_name', label: 'Nom de la campagne', sample: 'Campagne de sensibilisation' },
  { token: 'campaign_date', label: 'Date de lancement de la campagne, en toutes lettres', sample: '12 septembre 2026' },
  { token: 'date', label: 'Date du jour — toujours actualisée au moment de l’ouverture, contrairement à campaign_date qui reste figée à la date de lancement', sample: new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) },
  { token: 'date_time', label: 'Date et heure exactes du moment de l’ouverture — comme date, plus l’heure précise', sample: `${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} à ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` },
  { token: 'link', label: 'Lien de clic de la campagne — à utiliser sur un bouton ou un lien', sample: 'https://app.humely.fr/t/…' },
];

/** The variables a landing page may use: the e-mail's, without `{{link}}` — a page IS the destination of that link, so it has none to point to. */
export const PAGE_VARIABLES: TemplateVariable[] = EMAIL_VARIABLES.filter((v) => v.token !== 'link');
