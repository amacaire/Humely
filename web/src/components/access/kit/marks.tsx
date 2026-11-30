import { Crown, Eye, ShieldCheck, Sparkles } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { UserAvatar } from '../../UserAvatar';
import type { Role } from '../roles';

/** A person's mark: their photo, or their initials on a flat tint (no gradient). */
export function PersonMark({ name, photo, size = 'md' }: { name: string; photo?: string | null; size?: 'sm' | 'md' | 'lg' }) {
  return <UserAvatar name={name} avatarDataUrl={photo} size={size} className="bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200" />;
}

export const ROLE_ICON: Record<Role | 'custom', typeof Crown> = { OWNER: Crown, ADMIN: ShieldCheck, ANALYST: Eye, custom: Sparkles };

const STATUS_DOT = { ok: 'bg-emerald-500', attention: 'bg-amber-500', error: 'bg-rose-500', neutral: 'bg-slate-400' };

/** A status in words with a small dot: the word carries the meaning, the dot only helps the eye find it. */
export function StatusDot({ tone, children }: { tone: keyof typeof STATUS_DOT; children: ReactNode }) {
  return <span className="inline-flex items-center gap-2 text-sm text-slate-800 dark:text-slate-200"><span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[tone]}`} />{children}</span>;
}

/** « a · b · c » with the separators hidden from assistive technology. */
export function Dotted({ parts }: { parts: ReactNode[] }) {
  const shown = parts.filter(Boolean);
  return <>{shown.map((part, index) => <Fragment key={index}>{index > 0 && <span aria-hidden className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>}{part}</Fragment>)}</>;
}
