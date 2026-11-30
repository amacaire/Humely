'use client';

import { Bot, Lock } from 'lucide-react';
import type { ReactNode } from 'react';
import { useT } from '../../../lib/i18n';
import { actorInitials, actorName, isAutomatic, shortId, targetView, type AuditEntryLike } from '../../../lib/audit-view';

/** The mark of whoever acted: the initials of a person, or the robot of the platform acting on its own. */
export function ActorMark({ email, size = 'md' }: { email: string; size?: 'sm' | 'md' }) {
  const auto = isAutomatic(email);
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full ${size === 'md' ? 'h-9 w-9 text-[11px]' : 'h-7 w-7 text-[10px]'} font-bold ${auto ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' : 'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200'}`}>
      {auto ? <Bot size={size === 'md' ? 16 : 14} /> : actorInitials(email)}
    </span>
  );
}

/** Who acted, in words: a person's address, or « Plateforme » (with its technical address on a second line) for an automatic event. */
export function ActorLine({ email, withMark = true }: { email: string; withMark?: boolean }) {
  const t = useT();
  const auto = isAutomatic(email);
  return (
    <span className="flex min-w-0 items-center gap-3">
      {withMark && <ActorMark email={email} />}
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{actorName(email)}</span>
        <span className="block truncate text-xs text-slate-600 dark:text-slate-400">{auto ? t('Automatique') : t('Utilisateur')}</span>
      </span>
    </span>
  );
}

/** What was acted on: its kind in words, then its name when there is one, then its identifier shortened (the full one is in the detail). */
export function TargetLine({ entry }: { entry: AuditEntryLike }) {
  const view = targetView(entry);
  if (!view.kind && !view.id) return <span className="text-sm text-slate-500 dark:text-slate-400">—</span>;
  return (
    <span className="block min-w-0">
      <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{view.kind ?? '—'}</span>
      {view.name ? <span className="block truncate text-xs text-slate-600 dark:text-slate-400">{view.name}</span> : view.id && view.kind !== null && entry.resourceType !== 'organization' ? <span title={view.id} className="block truncate font-mono text-xs text-slate-600 dark:text-slate-400">{shortId(view.id)}</span> : null}
    </span>
  );
}

/** The sensitive marker: a lock and a word, quiet — the event is found at a glance without any alarm colour. */
export function SensitiveMark({ className = '' }: { className?: string }) {
  const t = useT();
  return <span className={`inline-flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-300 ${className}`}><Lock size={12} aria-hidden />{t('Sensible')}</span>;
}

/** A labelled fact of the detail panel. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt className="text-xs font-semibold text-slate-600 dark:text-slate-400">{label}</dt><dd className="mt-0.5 break-words text-sm text-slate-900 dark:text-slate-100">{children}</dd></div>;
}
