// Pure, dependency-free (no @nestjs/common import) JSON-schema shape shared by every entry point that
// asks a model for a TemplateBlockDocument: the chat tool `create_template_draft`
// (create-template-draft.tool.ts, which persists a new template) and the one-shot "Générer avec l'IA"
// editor action (template-generation.service.ts, which only returns content for the open page's own
// editor state — nothing is saved until the person hits the page's existing Save button). Both funnel
// their result through the same buildBlockDocument/validateBlockDocument pair either way; this is only
// the part the model itself sees, kept in one place so the two never drift apart.

export const TEMPLATE_VARIABLES_NOTE =
  "Dans les textes, tu peux utiliser UNIQUEMENT ces variables, qui seront remplacées automatiquement à l'envoi — n'en invente aucune autre, une variable inconnue reste affichée telle quelle : {{first_name}}, {{last_name}}, {{email}}, {{company_name}}, {{campaign_name}}, {{campaign_date}}, {{date}}, {{date_time}}. Utilise {{link}} comme destination de tout bouton ou lien vers la page de simulation (jamais une URL inventée). Le champ \"text\" de chaque bloc est du texte brut, jamais du HTML : pour un retour à la ligne, utilise un vrai saut de ligne (\\n), jamais une balise comme <br>.";

export const TEMPLATE_BLOCKS_PARAMETERS = {
  type: 'object',
  properties: {
    kind: { type: 'string', enum: ['EMAIL', 'LANDING_PAGE'], description: 'EMAIL pour un faux e-mail, LANDING_PAGE pour une fausse page web (ex. une fausse page de connexion)' },
    name: { type: 'string', description: 'Nom interne du template (visible seulement par l’équipe sécurité)' },
    subject: { type: 'string', description: 'Pour EMAIL uniquement : l’objet du message' },
    category: { type: 'string', description: 'Ex. Finance, RH, IT, Livraison, Réseaux sociaux' },
    primaryColor: { type: 'string', description: 'Couleur principale au format hexadécimal (ex. #2563eb), pour évoquer la marque imitée' },
    blocks: {
      type: 'array',
      description: 'Le contenu du message ou de la page, dans l’ordre d’affichage',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['HEADING', 'TEXT', 'BUTTON', 'DIVIDER', 'SPACER', 'CREDENTIALS', 'OTP', 'ALERT', 'SSO'], description: 'HEADING: titre. TEXT: paragraphe. BUTTON: bouton d’action. DIVIDER/SPACER: séparateurs visuels. CREDENTIALS: champs identifiant+mot de passe (LANDING_PAGE uniquement). OTP: champ de code de vérification. ALERT: bandeau d’alerte. SSO: boutons de connexion type Google/Microsoft.' },
          text: { type: 'string', description: 'Pour HEADING, TEXT, BUTTON (texte du bouton), ALERT' },
          level: { type: 'integer', enum: [1, 2, 3], description: 'Pour HEADING : niveau de titre' },
          href: { type: 'string', description: 'Pour BUTTON ou SSO : {{link}} (recommandé) pour pointer vers la simulation' },
          variant: { type: 'string', enum: ['warning', 'danger', 'info', 'success'], description: 'Pour ALERT' },
          usernameLabel: { type: 'string', description: 'Pour CREDENTIALS : libellé du champ identifiant' },
          passwordLabel: { type: 'string', description: 'Pour CREDENTIALS : libellé du champ mot de passe' },
          label: { type: 'string', description: 'Pour OTP : libellé du champ' },
          digits: { type: 'integer', enum: [4, 5, 6, 7, 8], description: 'Pour OTP : nombre de chiffres du code' },
          providers: { type: 'array', items: { type: 'string', enum: ['google', 'apple', 'microsoft'] }, description: 'Pour SSO : fournisseurs affichés' },
        },
        required: ['type'],
      },
    },
  },
  required: ['kind', 'name', 'blocks'],
} as const;
