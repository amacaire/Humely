"use client";

import { AlertTriangle, Archive, Info, PauseCircle } from 'lucide-react';
import { STATUS_LABEL, toneOf, type OrgStatus, type Signal, type Tone } from '../../lib/portfolio-view';

const TONE: Record<Tone, string> = {
  bad: 'text-rose-700 dark:text-rose-300',
  warn: 'text-amber-800 dark:text-amber-300',
  neutral: 'text-slate-600 dark:text-slate-400',
};

/** One signal of a client: an icon AND the words — the colour only reinforces. */
export function SignalLine({ signal }: { signal: Signal }) {
  const tone = toneOf(signal.severity);
  const Icon = tone === 'neutral' ? Info : AlertTriangle;
  return <span className={`inline-flex items-center gap-1 text-xs font-semibold ${TONE[tone]}`}><Icon size={12} aria-hidden className="shrink-0" />{signal.label}</span>;
}

/** Suspended / archived: said in words with an icon, next to the name. Nothing for an active client. */
export function StatusBadge({ status }: { status: OrgStatus }) {
  if (status === 'ACTIVE') return null;
  const Icon = status === 'ARCHIVED' ? Archive : PauseCircle;
  return <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300"><Icon size={11} aria-hidden />{STATUS_LABEL[status]}</span>;
}
