import { AlertTriangle, List, Quote, Table2, Columns as ColumnsIcon, FileText, Hash, Heading as HeadingIcon, Image as ImageIcon, KeyRound, Link2, LogIn, Minus, MousePointerClick, Share2, Square, Type } from 'lucide-react';
import type { TemplateBlock } from '../../lib/template-blocks';

export const BLOCK_ICONS: Record<TemplateBlock['type'], React.ComponentType<{ size?: number; className?: string }>> = {
  HEADING: HeadingIcon, TEXT: Type, IMAGE: ImageIcon, BUTTON: MousePointerClick, DIVIDER: Minus, SPACER: Square, SOCIAL: Share2,
  CREDENTIALS: KeyRound, OTP: Hash, ALERT: AlertTriangle, DOCUMENT: FileText, SSO: LogIn, LINKS: Link2, LIST: List, QUOTE: Quote, TABLE: Table2, COLUMNS: ColumnsIcon,
};
