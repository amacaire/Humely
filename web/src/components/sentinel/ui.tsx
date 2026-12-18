"use client";

import { ChevronRight, Search } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { HttpError } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { CONTROL_META, FINDING_STATE_META, MFA_META, SEVERITY_META, type ControlStatus, type FindingState, type MfaStatus, type Severity } from '../../lib/sentinel';

export const cardClass = 'rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900';
export const buttonClass = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
export const primaryButtonClass = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-violet-700 px-3.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50';
export const selectClass = 'h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';
export const inputClass = 'h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

/** What a failed action says: the API's own sentence. */
export function useErr() {
  const toast = useToast();
  return (cause: unknown) => toast.error(cause instanceof Error ? cause.message : 'Action impossible');
}

type ChipMeta = { label: string; icon?: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }>; chip: string };
export function Chip({ meta, title }: { meta: ChipMeta; title?: string }) {
  const Icon = meta.icon;
  return <span title={title} className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${meta.chip}`}>{Icon && <Icon size={12} aria-hidden />}{meta.label}</span>;
}
export const SeverityChip = ({ severity }: { severity: Severity }) => <Chip meta={SEVERITY_META[severity]} />;
export const ControlChip = ({ status }: { status: ControlStatus }) => <Chip meta={CONTROL_META[status]} title={CONTROL_META[status].help} />;
export const FindingStateChip = ({ state }: { state: FindingState }) => <Chip meta={FINDING_STATE_META[state]} />;
export const MfaChip = ({ status }: { status: MfaStatus }) => <Chip meta={MFA_META[status]} title={MFA_META[status].help} />;

export function PageHeader({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{title}</h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">{description}</p>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export const Loading = () => <div role="status" aria-label="Chargement" className="h-40 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />;

/** Says why: a locked module or a missing right is not "an error, try again". */
export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const status = error instanceof HttpError ? error.status : 0;
  const forbidden = status === 403 || status === 402;
  return (
    <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
      {forbidden ? (error as Error).message || 'Vous n’avez pas accès à cette page.' : 'Ces données n’ont pas pu se charger. Cela ne dit rien de votre posture de sécurité.'}
      {!forbidden && <button type="button" onClick={onRetry} className="ml-2 font-semibold underline">Réessayer</button>}
    </p>
  );
}

export function SearchBox({ value, onChange, label, placeholder }: { value: string; onChange: (value: string) => void; label: string; placeholder?: string }) {
  return (
    <label className="relative min-w-0 grow sm:grow-0">
      <span className="sr-only">{label}</span>
      <Search size={14} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder ?? label} className={`${inputClass} pl-8 sm:w-56`} />
    </label>
  );
}

export function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: Array<{ value: string; label: string }> }) {
  return (
    <label>
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={selectClass}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function ConnectFirst({ canManage }: { canManage: boolean }) {
  return (
    <div className={`${cardClass} px-6 py-10 text-center`}>
      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Aucun environnement connecté</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">Sentinel lit vos identités en lecture seule, sans jamais les modifier. Tant qu’aucune source n’est connectée, il n’y a rien à afficher ici.</p>
      {canManage ? <Link href="/sentinel/connections" className={`${primaryButtonClass} mt-4`}>Connecter un environnement<ChevronRight size={15} aria-hidden /></Link> : <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">La connexion demande le droit de gérer les environnements Sentinel.</p>}
    </div>
  );
}
