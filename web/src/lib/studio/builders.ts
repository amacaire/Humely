import { newBlockId, type SocialBlock, type Align, type ButtonBlock, type ColumnsBlock, type ContainerStyle, type CredentialsBlock, type DesignTokens, type DividerBlock, type HeadingBlock, type LeafBlock, type LinksBlock, type SpacerBlock, type TemplateBlock, type TemplateBlockDocument, type TextBlock, DEFAULT_DESIGN_TOKENS, type AlertBlock, type AlertVariant, type DocumentBlock, type DocumentFileType, type ListBlock, type QuoteBlock, type TableBlock } from '../template-blocks';

// Small, typed constructors for building a document in code (the presets). Every block they return is one the server validates.

export const box = (o: Partial<ContainerStyle> = {}): ContainerStyle => ({ backgroundColor: null, paddingTop: 8, paddingBottom: 8, paddingX: 0, ...o });
const none = { bold: false, italic: false, underline: false };

export const heading = (text: string, o: { level?: 1 | 2 | 3; align?: Align; color?: string; size?: number; bold?: boolean; letterSpacing?: number; container?: Partial<ContainerStyle> } = {}): HeadingBlock => ({
  id: newBlockId(), type: 'HEADING', container: box(o.container),
  props: { text, level: o.level ?? 2, align: o.align ?? 'left', color: o.color ?? '#0f172a', fontSize: o.size ?? 24, ...none, bold: o.bold ?? true, ...(o.letterSpacing ? { letterSpacing: o.letterSpacing } : {}) },
});

export const paragraph = (text: string, o: { align?: Align; color?: string; size?: number; lineHeight?: number; bold?: boolean; container?: Partial<ContainerStyle> } = {}): TextBlock => ({
  id: newBlockId(), type: 'TEXT', container: box(o.container),
  props: { text, align: o.align ?? 'left', color: o.color ?? '#475569', fontSize: o.size ?? 15, ...none, bold: o.bold ?? false, ...(o.lineHeight ? { lineHeight: o.lineHeight } : {}) },
});

export const button = (text: string, o: { background?: string; color?: string; radius?: number; full?: boolean; align?: Align; href?: string; container?: Partial<ContainerStyle> } = {}): ButtonBlock => ({
  id: newBlockId(), type: 'BUTTON', container: box({ paddingTop: 12, paddingBottom: 8, ...o.container }),
  props: { text, href: o.href ?? '{{link}}', align: o.align ?? 'center', backgroundColor: o.background ?? '#2563eb', textColor: o.color ?? '#ffffff', borderRadius: o.radius ?? 10, fullWidth: o.full ?? true, bold: true, paddingY: 13, paddingX: 24 },
});

export const credentials = (o: { username?: string; password?: string; radius?: number; container?: Partial<ContainerStyle> } = {}): CredentialsBlock => ({
  id: newBlockId(), type: 'CREDENTIALS', container: box({ paddingTop: 12, paddingBottom: 4, ...o.container }),
  props: { usernameLabel: o.username ?? 'Adresse e-mail', usernamePlaceholder: 'prenom.nom@entreprise.fr', passwordLabel: o.password ?? 'Mot de passe', passwordPlaceholder: '••••••••', borderRadius: o.radius ?? 10 },
});

export const links = (items: string[], o: { align?: Align; color?: string; size?: number; container?: Partial<ContainerStyle> } = {}): LinksBlock => ({
  id: newBlockId(), type: 'LINKS', container: box(o.container),
  props: { links: items.map((label) => ({ label, href: '#' })), align: o.align ?? 'center', color: o.color ?? '#2563eb', fontSize: o.size ?? 13 },
});

export const spacer = (height = 16): SpacerBlock => ({ id: newBlockId(), type: 'SPACER', container: box({ paddingTop: 0, paddingBottom: 0 }), props: { height } });
export const divider = (color = '#e2e8f0', container: Partial<ContainerStyle> = {}): DividerBlock => ({ id: newBlockId(), type: 'DIVIDER', container: box({ paddingTop: 12, paddingBottom: 12, ...container }), props: { color, thickness: 1 } });
export const alert = (text: string, variant: AlertVariant = 'info', container: Partial<ContainerStyle> = {}): AlertBlock => ({ id: newBlockId(), type: 'ALERT', container: box(container), props: { text, variant } });
export const file = (fileName: string, fileMeta: string, fileType: DocumentFileType = 'PDF', buttonText = 'Consulter le document', buttonColor = '#2563eb'): DocumentBlock => ({ id: newBlockId(), type: 'DOCUMENT', container: box(), props: { fileType, fileName, fileMeta, buttonText, buttonColor, href: '{{link}}', borderRadius: 10 } });

export const columns = (cells: LeafBlock[][], widths: number[], o: { gap?: number; styles?: ContainerStyle[]; stackOn?: 'mobile' | 'tablet' | 'never'; valign?: 'top' | 'center' | 'stretch'; container?: Partial<ContainerStyle> } = {}): ColumnsBlock => ({
  id: newBlockId(), type: 'COLUMNS', container: box({ paddingTop: 0, paddingBottom: 0, ...o.container }),
  props: { columns: cells, widths, gap: o.gap ?? 16, ...(o.styles ? { columnStyles: o.styles } : {}), ...(o.stackOn && o.stackOn !== 'mobile' ? { stackOn: o.stackOn } : {}), ...(o.valign && o.valign !== 'top' ? { valign: o.valign } : {}) },
});

export const tokens = (o: Partial<DesignTokens> = {}): DesignTokens => ({ ...DEFAULT_DESIGN_TOKENS, ...o });
export const document = (blocks: TemplateBlock[], t: Partial<DesignTokens> = {}): TemplateBlockDocument => ({ version: 1, blocks, designTokens: tokens(t) });

export const social = (platforms: ('facebook' | 'instagram' | 'linkedin' | 'twitter' | 'youtube' | 'website')[], o: { align?: Align; container?: Partial<ContainerStyle> } = {}): SocialBlock => ({
  id: newBlockId(), type: 'SOCIAL', container: box(o.container),
  props: { links: platforms.map((platform) => ({ platform, url: '#' })), align: o.align ?? 'center' },
});

export const list = (items: string[], o: { ordered?: boolean; color?: string; size?: number; container?: Partial<ContainerStyle> } = {}): ListBlock => ({
  id: newBlockId(), type: 'LIST', container: box(o.container),
  props: { ordered: o.ordered ?? false, items, color: o.color ?? '#374151', fontSize: o.size ?? 15, align: 'left' },
});

export const quote = (text: string, o: { author?: string; accent?: string; container?: Partial<ContainerStyle> } = {}): QuoteBlock => ({
  id: newBlockId(), type: 'QUOTE', container: box(o.container),
  props: { text, author: o.author ?? '', accentColor: o.accent ?? '#2563eb', color: '#374151', fontSize: 16 },
});

export const table = (rows: string[][], o: { header?: boolean; container?: Partial<ContainerStyle> } = {}): TableBlock => ({
  id: newBlockId(), type: 'TABLE', container: box(o.container),
  props: { rows, header: o.header ?? true, borderColor: '#e5e7eb', headerBackground: '#f3f4f6', color: '#374151', fontSize: 14 },
});
