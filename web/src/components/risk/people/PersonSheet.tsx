"use client";

import Link from 'next/link';
import { ArrowUpRight, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import type { EmployeeProfile, EmployeeRow } from '../../../lib/risk';
import { initialsOf } from '../../../lib/risk-people';
import { AssignCourseModal } from '../../training/AssignCourseModal';
import { FOCUS } from '../risk-ui';
import { PersonProfile } from './PersonProfile';

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

type Props = {
  /** The person of the list the sheet is open on (the row keeps the sheet's header available before the evaluation arrives). */
  row: EmployeeRow | null;
  personId: string;
  /** Neighbours in the list as it is now filtered and ordered. */
  position: { index: number; total: number; previous: EmployeeRow | null; next: EmployeeRow | null } | null;
  onClose: () => void;
  onNavigate: (id: string) => void;
};

/**
 * The individual file, beside the list instead of after it: the list (its filters, its page, its scroll) stays where it is behind the sheet, and the previous / next
 * buttons walk through the people of the CURRENT list. Opening a person reads their evaluation — one nominative consultation, recorded in the audit log like on the full
 * page; nothing is read ahead of time (no prefetch on hover), so only what is looked at is recorded.
 */
export function PersonSheet({ row, personId, position, onClose, onNavigate }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [assigning, setAssigning] = useState(false);
  const { data, isLoading, isError } = useQuery<EmployeeProfile>({ queryKey: ['risk', 'employee', personId], queryFn: () => apiFetch(`/risk/employees/${personId}`), staleTime: 60_000, refetchOnWindowFocus: false, retry: false });

  // Dialog manners: the focus goes in, stays in, and comes back to the row it left; the page behind does not scroll; Escape closes (but not while the course picker is open).
  useEffect(() => {
    const returnTo = document.activeElement as HTMLElement | null;
    closeButton.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; returnTo?.focus?.(); };
  }, []);
  useEffect(() => { panel.current?.scrollTo({ top: 0 }); }, [personId]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && !assigning) { e.stopPropagation(); onClose(); return; }
    if (e.key !== 'Tab' || !panel.current || assigning) return;
    const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    if (items.length === 0) return;
    const first = items[0]; const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const name = data?.employee.name ?? row?.name ?? '';
  const email = data?.employee.email ?? row?.email;
  const person = data ? { id: data.employee.id, firstName: data.employee.name.split(' ')[0], lastName: data.employee.name.split(' ').slice(1).join(' '), email: data.employee.email } : null;

  return (
    <div className="fixed inset-0 z-[90]" onKeyDown={onKeyDown}>
      <button type="button" tabIndex={-1} aria-label="Fermer la fiche" onClick={onClose} className="pe-veil absolute inset-0 cursor-default bg-slate-950/35" />
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="person-sheet-title" className="pe-slide absolute inset-y-0 right-0 flex w-full max-w-[34rem] flex-col overflow-y-auto bg-white shadow-2xl shadow-slate-900/25 dark:bg-slate-900">
        <header className="sticky top-0 z-10 border-b border-slate-100 bg-white/95 px-5 py-4 backdrop-blur-sm sm:px-6 dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex items-start gap-3">
            <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">{initialsOf(name)}</span>
            <div className="min-w-0 flex-1">
              <h3 id="person-sheet-title" className="truncate text-lg font-bold tracking-tight text-slate-950 dark:text-slate-100">{name}</h3>
              <p className="truncate text-xs text-slate-600 dark:text-slate-400">{email}{data && data.employee.groups.length > 0 && <> · {data.employee.groups.map((g) => g.name).join(', ')}</>}</p>
            </div>
            <button ref={closeButton} type="button" onClick={onClose} aria-label="Fermer la fiche" className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white ${FOCUS}`}><X size={17} aria-hidden /></button>
          </div>
          {position && (
            <div className="mt-3 flex items-center justify-between gap-2">
              <p className="text-xs text-slate-600 dark:text-slate-400" aria-live="polite">Personne {position.index + 1} sur {position.total} de la liste</p>
              <div className="flex items-center gap-1">
                <button type="button" disabled={!position.previous} onClick={() => position.previous && onNavigate(position.previous.employeeId)} aria-label={position.previous ? `Personne précédente : ${position.previous.name}` : 'Pas de personne précédente'} className={`flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 ${FOCUS}`}><ChevronLeft size={16} aria-hidden /></button>
                <button type="button" disabled={!position.next} onClick={() => position.next && onNavigate(position.next.employeeId)} aria-label={position.next ? `Personne suivante : ${position.next.name}` : 'Pas de personne suivante'} className={`flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 ${FOCUS}`}><ChevronRight size={16} aria-hidden /></button>
              </div>
            </div>
          )}
        </header>

        <div className="flex-1 px-5 py-5 sm:px-6">
          {isLoading && <div role="status" aria-label="Chargement de la fiche" className="space-y-4">{[150, 120, 160].map((h, i) => <div key={i} className="animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" style={{ height: h }} />)}</div>}
          {isError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">Cette fiche n’a pas pu être chargée. Elle n’existe plus, ou elle est hors de votre périmètre.</p>}
          {data && <PersonProfile data={data} onAssign={() => setAssigning(true)} />}
        </div>

        <footer className="border-t border-slate-100 px-5 py-4 sm:px-6 dark:border-slate-800">
          <Link href={`/risk/employees/${personId}`} className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-1 text-[13px] font-semibold text-violet-700 hover:underline dark:text-violet-300 ${FOCUS}`}>Ouvrir la fiche complète<ArrowUpRight size={14} aria-hidden /></Link>
          <p className="mt-1 text-[11px] leading-4 text-slate-600 dark:text-slate-400">Une évaluation décrit des comportements en simulation : elle aide à accompagner, elle ne juge pas la personne. Sa consultation est enregistrée dans le journal d’audit.</p>
        </footer>
      </div>
      {assigning && person && <AssignCourseModal open onClose={() => setAssigning(false)} initialPeople={[person]} />}
    </div>
  );
}
