import { Check, Loader2, Mail, MailX } from 'lucide-react';
import type { InviteStatus } from '../../lib/course-learning';

/** Where the e-mail with the personal link stands, for one person. A failure carries its short human reason. */
export function InviteBadge({ status, error }: { status: InviteStatus | undefined; error?: string | null }) {
  const base = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium';
  if (status === 'SENT') return <span className={`${base} bg-emerald-50 text-emerald-700`}><Check size={11} aria-hidden />E-mail envoyé</span>;
  if (status === 'PENDING') return <span className={`${base} bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400`}><Loader2 size={11} className="animate-spin motion-reduce:animate-none" aria-hidden />Envoi…</span>;
  if (status === 'FAILED') return <span title={error ?? undefined} className={`${base} bg-rose-50 text-rose-700`}><MailX size={11} aria-hidden />Échec{error ? ` · ${error}` : ''}</span>;
  return <span className={`${base} bg-slate-50 dark:bg-slate-800 text-slate-400 dark:text-slate-500`}><Mail size={11} aria-hidden />Pas d’e-mail</span>;
}
