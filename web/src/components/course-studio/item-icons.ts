import { Link2, CheckSquare, ClipboardCheck, FileText, PlayCircle, GitBranch, HelpCircle, Inbox, KeyRound, LayoutTemplate, ListChecks, Mail, Puzzle, ShieldAlert, Sparkles, type LucideIcon } from 'lucide-react';
import type { CourseItemType } from '../../lib/course-content';

// Indexed directly (never through a wrapper function) wherever this is rendered as a JSX tag — the react-hooks lint rule
// can verify a plain object index is a stable reference, but not a value returned through a cross-module function call.
export const ITEM_TYPE_ICON: Record<CourseItemType, LucideIcon> = {
  SLIDE: LayoutTemplate,
  KEY_POINT: Sparkles,
  SECURITY_TIP: ShieldAlert,
  CHECKLIST: ListChecks,
  SUMMARY: CheckSquare,
  QUESTION: HelpCircle,
  EMAIL_HOTSPOT: Mail,
  INBOX_INVESTIGATION: Inbox,
  SCENARIO: GitBranch,
  MATCHING_GAME: Puzzle,
  ASSOCIATION: Link2,
  PASSWORD_SIMULATOR: KeyRound,
  ENGAGEMENT: ClipboardCheck,
  DOCUMENT: FileText,
  VIDEO: PlayCircle,
};
