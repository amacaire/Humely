"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, ArrowUpDown, Clock, Send, Copy } from 'lucide-react';
import { DIFFICULTY_LABEL, relativeDate, type LibrarySort, type TrainingCardData } from '../../lib/training';
import { HumelyBadge, StatusBadge } from './TrainingCard';
import { TrainingThumbnail } from './TrainingThumbnail';

const th = 'px-4 py-3.5 text-left text-[12.5px] font-semibold text-slate-700 dark:text-slate-300';

/**
 * The same courses as a horizontal list: one row each, the name first (sortable, server side), then what is needed to choose without opening
 * the course — category, status, length and level, last change — and the same actions as the card.
 */
export function TrainingList({ courses, canEdit, sort, onSort, onAssign, onDuplicate, showStatus }: {
  courses: TrainingCardData[];
  canEdit: boolean;
  sort: LibrarySort;
  onSort: (next: LibrarySort) => void;
  onAssign?: (training: TrainingCardData) => void;
  onDuplicate?: (training: TrainingCardData) => void;
  /** The status column is only meaningful for the organization's own courses (Humely's are all published). */
  showStatus: boolean;
}) {
  const router = useRouter();
  const nameSort = sort === 'name_asc' ? 'ascending' : sort === 'name_desc' ? 'descending' : 'none';
  const NameIcon = sort === 'name_asc' ? ArrowUp : sort === 'name_desc' ? ArrowDown : ArrowUpDown;
  const nextSort: LibrarySort = sort === 'name_asc' ? 'name_desc' : sort === 'name_desc' ? 'recent' : 'name_asc';

  // The whole row opens the course, exactly like a card in grid view — not just the narrow thumbnail/title cell the
  // hover highlight used to promise. A click that started on a real link or button (Assigner, Continuer, Voir) is left
  // alone: only a click that landed on plain row space falls through to this row-level navigation.
  const rowClick = (id: string) => (e: React.MouseEvent<HTMLTableRowElement>) => {
    if ((e.target as HTMLElement).closest('a, button')) return;
    router.push(`/formations/${id}`);
  };

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
      <table className="w-full min-w-[820px] border-collapse">
        <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800">
          <tr>
            <th className={th} aria-sort={nameSort}>
              <button type="button" onClick={() => onSort(nextSort)} className="inline-flex items-center gap-1.5 font-semibold outline-none hover:text-violet-700 focus-visible:text-violet-700" title={nextSort === 'recent' ? 'Revenir à l’ordre par défaut' : 'Trier par nom'}>Nom<NameIcon size={12} className={sort === 'recent' ? 'text-slate-300 dark:text-slate-600' : 'text-violet-600'} aria-hidden /></button>
            </th>
            <th className={th}>Catégorie</th>
            {showStatus && <th className={th}>Statut</th>}
            <th className={th}>Durée et niveau</th>
            {showStatus && <th className={th}>Modifié</th>}
            <th className={`${th} text-right`}>Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {courses.map((t) => {
            const editable = canEdit && !t.isPlatform && t.status !== 'ARCHIVED';
            const assignable = Boolean(onAssign) && canEdit && (!t.isPlatform || t.studio) && t.status === 'PUBLISHED';
            // Same rule as TrainingCard: copying a Humely course is never gated by `editable` (the SOURCE's own
            // editability) — it always creates a new, independent, organization-owned draft under "Mes formations".
            // `onDuplicate`'s own presence already reflects training.create (gated upstream), a distinct
            // permission from training.edit (docs/audits/permissions-audit.md §J action #15) — not `canEdit`.
            const duplicable = t.status !== 'ARCHIVED';
            const meta = [t.durationMinutes ? `${t.durationMinutes} min` : null, t.difficulty ? DIFFICULTY_LABEL[t.difficulty] : null].filter(Boolean).join(' · ');
            return (
              <tr key={t.id} onClick={rowClick(t.id)} className="cursor-pointer hover:bg-violet-50/30 dark:hover:bg-slate-800/60">
                <td className="px-4 py-3">
                  <Link href={`/formations/${t.id}`} className="group flex items-center gap-3 outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-violet-400">
                    <TrainingThumbnail url={t.thumbnailUrl} category={t.category} className="h-9 w-16 shrink-0 rounded-lg border border-slate-100 dark:border-slate-800 [&_.thumb-badge]:h-7 [&_.thumb-badge]:w-7 [&_.thumb-badge]:rounded-lg [&_.thumb-badge_svg]:h-4 [&_.thumb-badge_svg]:w-4 [&_.thumb-blob]:hidden" />
                    <span className="min-w-0">
                      <span className="block truncate text-[13.5px] font-semibold text-slate-900 dark:text-slate-100 group-hover:text-violet-700 dark:group-hover:text-violet-300">{t.title}</span>
                      {t.description && <span className="block max-w-[26rem] truncate text-xs text-slate-400 dark:text-slate-500">{t.description}</span>}
                    </span>
                  </Link>
                </td>
                <td className="px-4 py-3 text-[13px] text-slate-600 dark:text-slate-400">{t.category}</td>
                {showStatus && <td className="px-4 py-3">{t.isPlatform ? <HumelyBadge /> : <StatusBadge status={t.status} />}</td>}
                <td className="px-4 py-3 text-[13px] text-slate-600 dark:text-slate-400">{meta ? <span className="inline-flex items-center gap-1.5"><Clock size={12} aria-hidden />{meta}</span> : <span className="text-slate-300 dark:text-slate-600">—</span>}</td>
                {showStatus && <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500 dark:text-slate-400">{relativeDate(t.updatedAt)}{t.authorName ? <span className="block text-[11px] text-slate-400 dark:text-slate-500">{t.authorName}</span> : null}</td>}
                <td className="px-4 py-3">
                  <span className="flex items-center justify-end gap-2">
                    {duplicable && onDuplicate && <button type="button" onClick={() => onDuplicate(t)} aria-label={`Dupliquer « ${t.title} »`} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-600 dark:text-slate-400 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400"><Copy size={12} aria-hidden />Dupliquer</button>}
                    {assignable && <button type="button" onClick={() => onAssign?.(t)} aria-label={`Assigner « ${t.title} »`} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-violet-200 bg-white dark:border-violet-500/40 dark:bg-slate-900 px-3 text-xs font-semibold text-violet-700 dark:text-violet-300 outline-none hover:bg-violet-50 dark:hover:bg-violet-500/10 focus-visible:ring-2 focus-visible:ring-violet-400"><Send size={12} aria-hidden />Assigner</button>}
                    {editable && t.status === 'DRAFT'
                      ? <Link href={`/formations/${t.id}/edit`} className="inline-flex min-h-8 items-center rounded-lg bg-slate-950 px-3 text-xs font-semibold text-white outline-none hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400">Continuer</Link>
                      : <Link href={`/formations/${t.id}`} className="inline-flex min-h-8 items-center px-2 text-xs font-semibold text-violet-700 dark:text-violet-300 outline-none hover:underline focus-visible:underline">{t.isPlatform ? 'Voir la formation' : 'Voir'}</Link>}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
