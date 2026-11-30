import type { Tone } from '../../lib/integrations-status';

const DOT: Record<Tone, string> = { ok: 'bg-emerald-500', attention: 'bg-amber-500', error: 'bg-rose-500', busy: 'bg-violet-500', neutral: 'bg-slate-400' };

/** A status in words with a small dot. The word carries the meaning; the dot only helps the eye find it. */
export function IntegrationStatusLine({ tone, text }: { tone: Tone; text: string }) {
  return <span className="mt-0.5 inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-slate-600 dark:text-slate-400"><span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT[tone]}`} />{text}</span>;
}
