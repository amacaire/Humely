// Mirrors api/src/common/template-compiler/block-schema.ts — the block document the visual editor
// produces and the server validates/renders. Kept as a plain, hand-synced type (no shared package
// between api/ and web/ in this repo — every other cross-cutting shape here, e.g. TemplateVariables,
// is duplicated the same way).

export type Align = 'left' | 'center' | 'right';

/** Every top-level block carries its own background/padding — the single biggest lever for making a
 * block-built template look like a real, professionally designed one (a colored hero band, a white
 * card on a grey page, a footer band) instead of plain stacked content. */
// Studio additions (optional, written only when set — mirror of the server schema): rounded corners, shadow, border, a maximum
// width, and per-device visibility. The server honours `hideOn` in landing pages only (see blocks-renderer.ts).
export const DEVICES = ['desktop', 'tablet', 'mobile'] as const;
export type Device = (typeof DEVICES)[number];
export const SHADOWS = ['none', 'sm', 'md', 'lg'] as const;
export type Shadow = (typeof SHADOWS)[number];
export type ContainerStyle = {
  backgroundColor: string | null; paddingTop: number; paddingBottom: number; paddingX: number;
  radius?: number; shadow?: Shadow; borderColor?: string | null; borderWidth?: number; maxWidth?: number | null; hideOn?: Device[];
};
export const DEFAULT_CONTAINER: ContainerStyle = { backgroundColor: null, paddingTop: 8, paddingBottom: 8, paddingX: 0 };

export type TextFormat = { bold: boolean; italic: boolean; underline: boolean };
export type TextSpacing = { lineHeight?: number; letterSpacing?: number };

export type HeadingBlock = { id: string; type: 'HEADING'; container: ContainerStyle; props: { text: string; level: 1 | 2 | 3; align: Align; color: string; fontSize: number } & TextFormat & TextSpacing };
export type TextBlock = { id: string; type: 'TEXT'; container: ContainerStyle; props: { text: string; align: Align; color: string; fontSize: number } & TextFormat & TextSpacing };
export type ImageBlock = { id: string; type: 'IMAGE'; container: ContainerStyle; props: { src: string; alt: string; width: number; align: Align; href: string | null; borderRadius: number; caption?: string } };
export type ButtonBlock = { id: string; type: 'BUTTON'; container: ContainerStyle; props: { text: string; href: string; align: Align; backgroundColor: string; textColor: string; borderRadius: number; fullWidth: boolean; bold: boolean; paddingY: number; paddingX: number } };
export type DividerBlock = { id: string; type: 'DIVIDER'; container: ContainerStyle; props: { color: string; thickness: number } };
export type SpacerBlock = { id: string; type: 'SPACER'; container: ContainerStyle; props: { height: number } };
export type CredentialsBlock = { id: string; type: 'CREDENTIALS'; container: ContainerStyle; props: { usernameLabel: string; usernamePlaceholder: string; passwordLabel: string; passwordPlaceholder: string; borderRadius: number } };
export type OtpBlock = { id: string; type: 'OTP'; container: ContainerStyle; props: { label: string; digits: 4 | 5 | 6 | 7 | 8; borderRadius: number } };

export const ALERT_VARIANTS = ['warning', 'danger', 'info', 'success'] as const;
export type AlertVariant = (typeof ALERT_VARIANTS)[number];
export type AlertBlock = { id: string; type: 'ALERT'; container: ContainerStyle; props: { text: string; variant: AlertVariant } };

export const DOCUMENT_FILE_TYPES = ['PDF', 'DOC', 'XLS', 'PPT', 'ZIP', 'IMG'] as const;
export type DocumentFileType = (typeof DOCUMENT_FILE_TYPES)[number];
export type DocumentBlock = { id: string; type: 'DOCUMENT'; container: ContainerStyle; props: { fileType: DocumentFileType; fileName: string; fileMeta: string; buttonText: string; buttonColor: string; href: string; borderRadius: number } };

export const SSO_PROVIDERS = ['google', 'apple', 'microsoft'] as const;
export type SsoProvider = (typeof SSO_PROVIDERS)[number];
export type SsoBlock = { id: string; type: 'SSO'; container: ContainerStyle; props: { providers: SsoProvider[]; href: string; borderRadius: number } };

export const SOCIAL_PLATFORMS = ['facebook', 'twitter', 'linkedin', 'instagram', 'youtube', 'website'] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];
export type SocialLink = { platform: SocialPlatform; url: string };
export type SocialBlock = { id: string; type: 'SOCIAL'; container: ContainerStyle; props: { links: SocialLink[]; align: Align } };

export type TextLink = { label: string; href: string };
export type LinksBlock = { id: string; type: 'LINKS'; container: ContainerStyle; props: { links: TextLink[]; align: Align; color: string; fontSize: number } };

export const MAX_LIST_ITEMS = 30;
export const MAX_TABLE_ROWS = 12;
export const MAX_TABLE_COLUMNS = 4;
export type ListBlock = { id: string; type: 'LIST'; container: ContainerStyle; props: { ordered: boolean; items: string[]; color: string; fontSize: number; align: Align } };
export type QuoteBlock = { id: string; type: 'QUOTE'; container: ContainerStyle; props: { text: string; author: string; accentColor: string; color: string; fontSize: number } };
export type TableBlock = { id: string; type: 'TABLE'; container: ContainerStyle; props: { rows: string[][]; header: boolean; borderColor: string; headerBackground: string; color: string; fontSize: number } };

export type LeafBlock = ListBlock | QuoteBlock | TableBlock | HeadingBlock | TextBlock | ImageBlock | ButtonBlock | DividerBlock | SpacerBlock | SocialBlock | CredentialsBlock | OtpBlock | AlertBlock | DocumentBlock | SsoBlock | LinksBlock;
export const STACK_ON = ['mobile', 'tablet', 'never'] as const;
export type StackOn = (typeof STACK_ON)[number];
export const COLUMN_VALIGN = ['top', 'center', 'stretch'] as const;
export type ColumnValign = (typeof COLUMN_VALIGN)[number];
export type ColumnsBlock = { id: string; type: 'COLUMNS'; container: ContainerStyle; props: { columns: LeafBlock[][]; widths: number[]; gap: number; columnStyles?: ContainerStyle[]; stackOn?: StackOn; valign?: ColumnValign } };
export type TemplateBlock = LeafBlock | ColumnsBlock;

// backgroundImage: a small raster image as a data: URL (max 100KB decoded — same cap/validation as an
// organization logo, see api/src/common/small-image.ts), landing-only in the Réglages panel. The same cap/upload
// mechanism is also used by an IMAGE block's own `src` (see PropertiesPanel.tsx) — MAX_SMALL_IMAGE_BYTES below
// isn't background-specific, hence its name. cardBackgroundColor: a plain solid color behind the content column
// (the "login card" look), available in both e-mail and landing. verticalAlign: 'top' (default) or 'center' —
// where that content column sits within the page's own height; landing-only (an e-mail has no fixed viewport).
export const VERTICAL_ALIGNS = ['top', 'center'] as const;
export type VerticalAlign = (typeof VERTICAL_ALIGNS)[number];
export type BackgroundGradient = { from: string; to: string; angle: number };
export type DesignTokens = {
  primaryColor: string; backgroundColor: string; backgroundImage: string | null; cardBackgroundColor: string | null; verticalAlign: VerticalAlign; fontFamily: string; contentWidth: number;
  backgroundGradient?: BackgroundGradient | null; backgroundAssetId?: string | null; cardRadius?: number; cardShadow?: Shadow; cardPadding?: number;
};

/** An image of the Studio asset library, as stored in an IMAGE block's `src` (`asset:<uuid>`). */
export const ASSET_REF = /^asset:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
export type TemplateBlockDocument = { version: 1; blocks: TemplateBlock[]; designTokens: DesignTokens; /** E-mail only: the inbox-list teaser shown after the subject. */ preheader?: string; /** E-mail only: a hand-written text alternative; `basedOn` is the hash of the generated text it was started from. */ plainText?: { text: string; basedOn: string } };

export const DEFAULT_DESIGN_TOKENS: DesignTokens = { primaryColor: '#2563eb', backgroundColor: '#f3f4f6', backgroundImage: null, cardBackgroundColor: null, verticalAlign: 'top', fontFamily: 'Helvetica, Arial, sans-serif', contentWidth: 600 };
export const MAX_SMALL_IMAGE_BYTES = 100 * 1024;

export function emptyDocument(): TemplateBlockDocument {
  return { version: 1, blocks: [], designTokens: { ...DEFAULT_DESIGN_TOKENS } };
}

let idCounter = 0;
/** Client-side-unique ids (never persisted as a real identifier elsewhere) — timestamp + counter is
 * enough to avoid collisions within one editing session without pulling in a uuid dependency. */
export function newBlockId(): string {
  idCounter += 1;
  return `blk_${Date.now().toString(36)}_${idCounter}`;
}

export const LEAF_BLOCK_TYPES = ['HEADING', 'TEXT', 'IMAGE', 'BUTTON', 'DIVIDER', 'SPACER', 'SOCIAL', 'CREDENTIALS', 'OTP', 'ALERT', 'DOCUMENT', 'SSO', 'LINKS', 'LIST', 'QUOTE', 'TABLE'] as const;

export function createLeafBlock(type: (typeof LEAF_BLOCK_TYPES)[number], primaryColor: string): LeafBlock {
  const id = newBlockId();
  const container = { ...DEFAULT_CONTAINER };
  switch (type) {
    case 'HEADING':
      return { id, type, container, props: { text: 'Titre', level: 2, align: 'left', color: '#111827', fontSize: 24, bold: false, italic: false, underline: false } };
    case 'TEXT':
      return { id, type, container, props: { text: 'Votre texte ici.', align: 'left', color: '#374151', fontSize: 15, bold: false, italic: false, underline: false } };
    case 'IMAGE':
      return { id, type, container, props: { src: '', alt: '', width: 300, align: 'center', href: null, borderRadius: 0 } };
    case 'BUTTON':
      // {{link}} is what campaigns/email.service.ts and TrackingService actually substitute at send/serve
      // time (the click-tracking URL) — this is the real variable, matching every other editor in the app.
      return { id, type, container, props: { text: 'Consulter', href: '{{link}}', align: 'center', backgroundColor: primaryColor, textColor: '#ffffff', borderRadius: 8, fullWidth: false, bold: true, paddingY: 14, paddingX: 24 } };
    case 'DIVIDER':
      return { id, type, container, props: { color: '#e5e7eb', thickness: 1 } };
    case 'SPACER':
      return { id, type, container: { ...DEFAULT_CONTAINER, paddingTop: 0, paddingBottom: 0 }, props: { height: 24 } };
    case 'SOCIAL':
      return { id, type, container, props: { links: [{ platform: 'facebook', url: '#' }, { platform: 'instagram', url: '#' }, { platform: 'linkedin', url: '#' }], align: 'center' } };
    case 'CREDENTIALS':
      return { id, type, container, props: { usernameLabel: 'Identifiant', usernamePlaceholder: 'nom@entreprise.fr', passwordLabel: 'Mot de passe', passwordPlaceholder: '••••••••', borderRadius: 8 } };
    case 'OTP':
      return { id, type, container, props: { label: 'Code reçu par SMS', digits: 6, borderRadius: 8 } };
    case 'ALERT':
      return { id, type, container, props: { text: 'Une action est requise de votre part.', variant: 'warning' } };
    case 'DOCUMENT':
      return { id, type, container, props: { fileType: 'PDF', fileName: 'document.pdf', fileMeta: 'Partagé avec vous', buttonText: 'Télécharger', buttonColor: primaryColor, href: '{{link}}', borderRadius: 8 } };
    case 'SSO':
      return { id, type, container, props: { providers: ['google', 'apple', 'microsoft'], href: '{{link}}', borderRadius: 8 } };
    case 'LINKS':
      return { id, type, container, props: { links: [{ label: 'Aide', href: '#' }, { label: 'Confidentialité', href: '#' }, { label: 'Mentions légales', href: '#' }], align: 'center', color: '#6b7280', fontSize: 12 } };
    case 'LIST':
      return { id, type, container, props: { ordered: false, items: ['Premier point', 'Deuxième point', 'Troisième point'], color: '#374151', fontSize: 15, align: 'left' } };
    case 'QUOTE':
      return { id, type, container, props: { text: 'Une citation ou un message à mettre en avant.', author: '', accentColor: primaryColor, color: '#374151', fontSize: 16 } };
    case 'TABLE':
      return { id, type, container, props: { rows: [['Élément', 'Détail'], ['Ligne 1', 'Valeur'], ['Ligne 2', 'Valeur']], header: true, borderColor: '#e5e7eb', headerBackground: '#f3f4f6', color: '#374151', fontSize: 14 } };
  }
}

export function createColumnsBlock(count: 2 | 3): ColumnsBlock {
  const width = Number((100 / count).toFixed(2));
  return { id: newBlockId(), type: 'COLUMNS', container: { ...DEFAULT_CONTAINER }, props: { columns: Array.from({ length: count }, () => []), widths: Array(count).fill(width), gap: 16 } };
}

export const BLOCK_LABELS: Record<TemplateBlock['type'], string> = {
  HEADING: 'Titre',
  TEXT: 'Paragraphe',
  IMAGE: 'Image',
  BUTTON: 'Bouton',
  DIVIDER: 'Séparateur',
  SPACER: 'Espacement',
  SOCIAL: 'Réseaux sociaux',
  CREDENTIALS: 'Identifiants',
  OTP: 'Code de vérification',
  ALERT: 'Bannière d’alerte',
  DOCUMENT: 'Document',
  SSO: 'Connexion via un fournisseur',
  LINKS: 'Liens de pied de page',
  LIST: 'Liste',
  QUOTE: 'Citation',
  TABLE: 'Tableau',
  COLUMNS: 'Colonnes',
};

/** Variables recognized by the render pipeline (common/template-renderer.ts) — kept in sync by
 * hand, same as every other place in this codebase that lists them (the amber hint box on the
 * HTML-mode editors, the DTO validation message). */
export const TEMPLATE_VARIABLES: { key: string; label: string }[] = [
  { key: 'first_name', label: 'Prénom' },
  { key: 'last_name', label: 'Nom' },
  { key: 'email', label: 'E-mail' },
  { key: 'company_name', label: "Nom de l'entreprise" },
  { key: 'campaign_name', label: 'Nom de la campagne' },
  { key: 'campaign_date', label: 'Date' },
];
// {{link}} is kept out of the generic TEMPLATE_VARIABLES list above (it's for a link's href, not for body text)
// but IS one of the variables common/template-renderer.ts resolves (CampaignQueueService.process — see its own
// doc comment on TemplateVariables.link). At send time it becomes this campaign's own per-recipient click-tracking
// URL, which the server then routes to whichever landing page the campaign selected — or to the pedagogical
// reveal page when it didn't select one. A button/link using it therefore always points at the right destination
// for THIS campaign, automatically; a hard-coded URL typed instead is left exactly as written.
export const LINK_VARIABLE = { key: 'link', label: 'Page de destination de la campagne' };

// --- section presets: common combinations inserted in one click, the same idea as Unlayer/BeeFree's
// "saved rows" — a faster starting point than an empty canvas, without pretending to auto-design a
// whole template. Each preset is a small array of fully-formed TemplateBlocks (fresh ids assigned on
// insert, not baked in here, so inserting the same preset twice never collides).

export type SectionPreset = { id: string; label: string; description: string; build: (primaryColor: string) => TemplateBlock[] };

export const SECTION_PRESETS: SectionPreset[] = [
  {
    id: 'header-logo',
    label: 'En-tête avec logo',
    description: 'Bande de couleur + image centrée (logo).',
    build: (primaryColor) => [
      { id: newBlockId(), type: 'IMAGE', container: { backgroundColor: primaryColor, paddingTop: 24, paddingBottom: 24, paddingX: 0 }, props: { src: '', alt: 'Logo', width: 140, align: 'center', href: null, borderRadius: 0 } },
    ],
  },
  {
    id: 'hero-cta',
    label: 'Titre + bouton',
    description: 'Bloc d’accroche avec un appel à l’action.',
    build: (primaryColor) => [
      { id: newBlockId(), type: 'HEADING', container: { backgroundColor: null, paddingTop: 24, paddingBottom: 8, paddingX: 0 }, props: { text: 'Bonjour {{first_name}}', level: 1, align: 'center', color: '#111827', fontSize: 28, bold: true, italic: false, underline: false } },
      { id: newBlockId(), type: 'TEXT', container: { backgroundColor: null, paddingTop: 0, paddingBottom: 16, paddingX: 0 }, props: { text: 'Une action est requise de votre part.', align: 'center', color: '#4b5563', fontSize: 15, bold: false, italic: false, underline: false } },
      { id: newBlockId(), type: 'BUTTON', container: { backgroundColor: null, paddingTop: 8, paddingBottom: 24, paddingX: 0 }, props: { text: 'Consulter', href: '{{link}}', align: 'center', backgroundColor: primaryColor, textColor: '#ffffff', borderRadius: 8, fullWidth: false, bold: true, paddingY: 14, paddingX: 28 } },
    ],
  },
  {
    id: 'two-col-feature',
    label: 'Image + texte (2 col.)',
    description: 'Colonne image à gauche, texte à droite.',
    build: () => [
      {
        id: newBlockId(), type: 'COLUMNS', container: { backgroundColor: null, paddingTop: 16, paddingBottom: 16, paddingX: 0 },
        props: {
          widths: [40, 60], gap: 20,
          columns: [
            [{ id: newBlockId(), type: 'IMAGE', container: { ...DEFAULT_CONTAINER }, props: { src: '', alt: '', width: 200, align: 'center', href: null, borderRadius: 8 } }],
            [{ id: newBlockId(), type: 'HEADING', container: { ...DEFAULT_CONTAINER }, props: { text: 'Titre', level: 3, align: 'left', color: '#111827', fontSize: 18, bold: true, italic: false, underline: false } }, { id: newBlockId(), type: 'TEXT', container: { ...DEFAULT_CONTAINER }, props: { text: 'Description courte.', align: 'left', color: '#4b5563', fontSize: 14, bold: false, italic: false, underline: false } }],
          ] as LeafBlock[][],
        },
      },
    ],
  },
  {
    id: 'footer-legal',
    label: 'Pied de page',
    description: 'Séparateur, réseaux sociaux, mention légale.',
    build: () => [
      { id: newBlockId(), type: 'DIVIDER', container: { backgroundColor: null, paddingTop: 16, paddingBottom: 8, paddingX: 0 }, props: { color: '#e5e7eb', thickness: 1 } },
      { id: newBlockId(), type: 'SOCIAL', container: { backgroundColor: null, paddingTop: 8, paddingBottom: 8, paddingX: 0 }, props: { links: [{ platform: 'facebook', url: '#' }, { platform: 'instagram', url: '#' }, { platform: 'linkedin', url: '#' }], align: 'center' } },
      { id: newBlockId(), type: 'TEXT', container: { backgroundColor: null, paddingTop: 8, paddingBottom: 16, paddingX: 0 }, props: { text: '© {{company_name}} — Vous recevez cet e-mail dans le cadre d’un programme de sensibilisation Humely.', align: 'center', color: '#9ca3af', fontSize: 12, bold: false, italic: false, underline: false } },
    ],
  },
];
