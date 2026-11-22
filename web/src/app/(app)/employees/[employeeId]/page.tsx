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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label={t('Fil d’Ariane')} className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400"><Link href={listUrl} className="font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100">{t('Employés')}</Link><span aria-hidden>/</span><span className="text-slate-400 dark:text-slate-500">{t('Fiche')}</span></nav>
        {order && position >= 0 && order.ids.length > 1 && (
          <div className="flex items-center gap-1.5" role="group" aria-label={t('Naviguer dans la liste')}>
            <button type="button" onClick={() => prev && router.push(`/employees/${prev}`)} disabled={!prev} aria-label={t('Employé précédent')} className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-30"><ChevronLeft size={16} aria-hidden /></button>
            <span className="min-w-[64px] text-center text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400" aria-live="polite">{position + 1} / {order.ids.length}</span>
            <button type="button" onClick={() => next && router.push(`/employees/${next}`)} disabled={!next} aria-label={t('Employé suivant')} className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-30"><ChevronRight size={16} aria-hidden /></button>
          </div>
        )}
      </div>
      <EmployeeProfile key={params.employeeId} employeeId={params.employeeId} groups={groups} onDeleted={() => router.push(listUrl)} />
    </div>
  );
}
