"use client";

import { Mail } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useT } from '../../lib/i18n';

export type ArrivalCourses = { courses: Array<{ id: string; title: string }>; canSendEmail: boolean };

/** What adding someone sets in motion: the mandatory courses (Paramètres → Formation) are assigned at once. Said where people are added, never discovered afterwards. */
export function useArrivalCourses(enabled = true) {
  const { hasPermission } = useAuth();
  return useQuery<ArrivalCourses>({ queryKey: ['employees', 'arrival-courses'], queryFn: () => apiFetch('/employees/arrival-courses'), enabled: enabled && hasPermission('employees.create'), staleTime: 60_000, retry: false });
}

export function ArrivalCoursesNotice({ people, className = '' }: { people?: number; className?: string }) {
  const t = useT();
  const { data } = useArrivalCourses();
  if (!data || data.courses.length === 0) return null;
  const n = data.courses.length;
  const who = people === undefined ? t('chaque personne ajoutée') : people === 1 ? t('cette personne') : t('ces {count} personnes', { count: people });
  return (
    <p role="note" className={`flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600 dark:bg-slate-800 dark:text-slate-300 ${className}`}>
      <Mail size={14} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-300" />
      <span>
        {t('{count, plural, one {La formation obligatoire} other {Les # formations obligatoires}}', { count: n })} <strong className="font-semibold">{data.courses.map((c) => t('« {title} »', { title: c.title })).join(', ')}</strong> {t('{count, plural, one {sera assignée} other {seront assignées}} à {who}', { count: n, who })}
        {data.canSendEmail ? t(', avec une invitation par e-mail dès l’ajout.') : t('. Aucun expéditeur n’est configuré : les liens ne seront pas envoyés par e-mail.')}
      </span>
    </p>
  );
}
