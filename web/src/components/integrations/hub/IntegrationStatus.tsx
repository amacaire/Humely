import { AlertTriangle, CheckCircle2, CircleDashed, Loader2, XCircle } from 'lucide-react';
import type { Tone } from '../../../lib/integrations-status';

const STYLE: Record<Tone, string> = {
  ok: 'text-emerald-700 dark:text-emerald-300',
  attention: 'text-amber-800 dark:text-amber-300',
  error: 'text-rose-700 dark:text-rose-300',
  busy: 'text-violet-700 dark:text-violet-300',
  neutral: 'text-slate-600 dark:text-slate-300',
};

/**
 * The state of a connection: an icon AND a sentence, coloured by meaning (green works, amber needs a person, red failed, violet in progress,
 * grey is neutral). The icon's shape differs per state, so the state never rests on colour alone.
 */
export function IntegrationStatus({ tone, label, className = '' }: { tone: Tone; label: string; className?: string }) {
  const Icon = { ok: CheckCircle2, attention: AlertTriangle, error: XCircle, busy: Loader2, neutral: CircleDashed }[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${STYLE[tone]} ${className}`}>
      <Icon size={16} aria-hidden className={`shrink-0 ${tone === 'busy' ? 'animate-spin motion-reduce:animate-none' : ''}`} />
      {label}
    </span>
  );
}
