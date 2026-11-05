"use client";

import Link from 'next/link';
import { ArrowRight, DatabaseZap } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import type { ExposureOverview } from '../../lib/risk';

/** Entry to the data-breach monitoring from the dashboard: its state in one line, and where to go. Never lists a person. */
export function ExposureTeaser() {
  const { data } = useQuery<ExposureOverview>({ queryKey: ['exposure', 'overview'], queryFn: () => apiFetch('/exposure/overview') });
  if (!data) return null;
  const summary = !data.enabled
    ? 'Détectez les collaborateurs dont l’adresse apparaît dans une fuite de données publique. Désactivé par défaut : rien n’est transmis tant que vous ne l’activez pas.'
    : data.affectedHidden
      ? `Quelques collaborateurs (moins de ${data.minGroupSize ?? 5}) sont concernés.`
      : data.progress && data.progress.pending > 0
        ? `Analyse en cours : ${data.progress.checked + data.progress.unavailable} sur ${data.progress.eligible} collaborateurs.`
        : `${data.affected ?? 0} collaborateur${(data.affected ?? 0) > 1 ? 's' : ''} dans au moins une fuite${(data.plainTextPasswords ?? 0) > 0 ? `, dont ${data.plainTextPasswords} avec un mot de passe en clair exposé` : ''}.`;
  return (
    <Link href="/risk/exposure" className="group flex items-center gap-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)] outline-none hover:border-violet-200 focus-visible:ring-2 focus-visible:ring-violet-400">
      <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"><DatabaseZap size={19} /></span>
      <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-900 dark:text-slate-100">Exposition aux fuites de données</span><span className="mt-0.5 block text-xs leading-5 text-slate-500 dark:text-slate-400">{summary}</span></span>
      <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-300">{data.enabled ? 'Voir' : 'Découvrir'}<ArrowRight size={13} aria-hidden className="transition group-hover:translate-x-0.5 motion-reduce:transition-none" /></span>
    </Link>
  );
}
