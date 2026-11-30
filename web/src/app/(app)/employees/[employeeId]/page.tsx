"use client";

import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { apiFetch } from '../../../../lib/api';
import { useT } from '../../../../lib/i18n';
import { EmployeeProfile } from '../../../../components/employees/EmployeeProfile';
import { readEmployeeOrder } from '../../../../components/employees/employee-order';

type Group = { id: string; name: string; memberCount: number };

/**
 * /employees/:id — the employee's profile. It replaces the side drawer: a real page with a durable link, tabs, and previous / next
 * buttons (and ← → keys) that walk the very list the person came from, so reviewing several people never means going back and forth.
 */
export default function EmployeeDetailPage() {
  return <Suspense fallback={<div role="status" className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />}><Detail /></Suspense>;
}

function Detail() {
  const t = useT();
  const params = useParams<{ employeeId: string }>();
  const router = useRouter();
  const { data: groups = [] } = useQuery<Group[]>({ queryKey: ['groups'], queryFn: () => apiFetch('/groups') });
  const [order, setOrder] = useState<{ ids: string[]; listUrl: string } | null>(null);
  useEffect(() => { const id = requestAnimationFrame(() => setOrder(readEmployeeOrder())); return () => cancelAnimationFrame(id); }, []);

  const position = useMemo(() => (order ? order.ids.indexOf(params.employeeId) : -1), [order, params.employeeId]);
  const prev = order && position > 0 ? order.ids[position - 1] : null;
  const next = order && position >= 0 && position < order.ids.length - 1 ? order.ids[position + 1] : null;
  const listUrl = order?.listUrl ?? '/employees';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || el?.closest('input, textarea, select, [role="tab"], [contenteditable="true"]')) return;
      if (e.key === 'ArrowLeft' && prev) router.push(`/employees/${prev}`);
      if (e.key === 'ArrowRight' && next) router.push(`/employees/${next}`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prev, next, router]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link href={listUrl} className="group -ml-1 inline-flex min-h-9 items-center gap-1 rounded-lg px-1 text-sm font-medium text-slate-600 outline-none transition-colors hover:text-slate-950 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:text-slate-100"><ChevronLeft size={16} aria-hidden className="transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none" />{t('Employés')}</Link>
        {order && position >= 0 && order.ids.length > 1 && (
          <div className="flex items-center gap-0.5" role="group" aria-label={t('Naviguer dans la liste')} title={t('Astuce : les flèches ← → du clavier changent de personne')}>
            <button type="button" onClick={() => prev && router.push(`/employees/${prev}`)} disabled={!prev} aria-label={t('Employé précédent')} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 outline-none transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-30 disabled:hover:bg-transparent dark:text-slate-400 dark:hover:bg-slate-800"><ChevronLeft size={16} aria-hidden /></button>
            <span className="min-w-[4.5rem] text-center text-xs font-medium tabular-nums text-slate-600 dark:text-slate-400" aria-live="polite">{t('{position} sur {total}', { position: position + 1, total: order.ids.length })}</span>
            <button type="button" onClick={() => next && router.push(`/employees/${next}`)} disabled={!next} aria-label={t('Employé suivant')} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 outline-none transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-30 disabled:hover:bg-transparent dark:text-slate-400 dark:hover:bg-slate-800"><ChevronRight size={16} aria-hidden /></button>
          </div>
        )}
      </div>
      <EmployeeProfile key={params.employeeId} employeeId={params.employeeId} groups={groups} onDeleted={() => router.push(listUrl)} />
    </div>
  );
}
