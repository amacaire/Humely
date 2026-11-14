"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BarChart3, Copy, MoreHorizontal, Pencil, Send, Trash2, Undo2, Upload } from 'lucide-react';
import { STATUS_LABEL, metaLine, relativeDate, type TrainingCardData, type TrainingStatus } from '../../lib/training';
import { DropdownMenu } from '../ui/DropdownMenu';
import { TrainingThumbnail } from './TrainingThumbnail';

const STATUS_BANNER_STYLE: Record<TrainingStatus, string> = {
  DRAFT: 'bg-white/90 text-amber-800 ring-amber-200',
  PUBLISHED: 'bg-white/90 text-emerald-800 ring-emerald-200',
  ARCHIVED: 'bg-white/90 text-slate-600 ring-slate-200',
};
const STATUS_STYLE: Record<TrainingStatus, string> = {
  DRAFT: 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 ring-amber-200 dark:ring-amber-800/60',
  PUBLISHED: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 ring-emerald-200 dark:ring-emerald-800/60',
  ARCHIVED: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 ring-slate-200 dark:ring-slate-700',
};

export function StatusBadge({ status, onBanner = false }: { status: TrainingStatus; onBanner?: boolean }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${onBanner ? STATUS_BANNER_STYLE[status] : STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}

export function HumelyBadge({ onBanner = false }: { onBanner?: boolean }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${onBanner ? 'bg-white/90 text-violet-700 ring-violet-200' : 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 ring-violet-200 dark:ring-violet-800/60'}`}>Humely</span>;
}

/**
 * One course as a tile: its cover (or the category's coloured banner) with the status, then the title — which opens the course,
 * for the whole card — a short description, and one action row. The action that moves the course forward is always visible
 * (continue a draft, assign a published course, copy a Humely course to adapt it); the others sit in the "…" menu. Never revealed
 * on hover only: a touch screen has no hover.
 */
export function TrainingCard({ training, canEdit, showOrigin = true, onAssign, onDuplicate, onPublish, onUnpublish, onDeleteDraft }: { training: TrainingCardData; canEdit: boolean; showOrigin?: boolean; onAssign?: (training: TrainingCardData) => void; onDuplicate?: (training: TrainingCardData) => void; onPublish?: (training: TrainingCardData) => void; onUnpublish?: (training: TrainingCardData) => void; onDeleteDraft?: (training: TrainingCardData) => void }) {
  const router = useRouter();
  const meta = metaLine(training);
  const isDraft = training.status === 'DRAFT';
  const editable = canEdit && !training.isPlatform && training.status !== 'ARCHIVED';
  const assignable = Boolean(onAssign) && canEdit && (!training.isPlatform || training.studio) && training.status === 'PUBLISHED';
  // `onPublish`/`onUnpublish`/`onDuplicate` are already gated by the right permission upstream (training.edit, training.create
  // respectively) — `Boolean(...)` alone is the correct check here, not a second canEdit check, which would be wrong for
  // onDuplicate specifically (training.create is a distinct permission from training.edit, docs/audits/permissions-audit.md §J #15).
  const publishable = Boolean(onPublish) && !training.isPlatform && isDraft;
  // Back to draft, so it stops being offered for new assignments. Nobody already assigned is affected; publishing again is instant.
  const unpublishable = Boolean(onUnpublish) && !training.isPlatform && training.status === 'PUBLISHED';
  // Copying a Humely course into "Mes formations" (a new, independent draft) is how someone starts customizing it — never blocked by
  // `editable`, which is about the SOURCE course itself.
  const duplicable = Boolean(onDuplicate) && training.status !== 'ARCHIVED';
  const hasReport = !isDraft;
  // Only a draft that never reached learners (the server enforces it too). Asked for before it goes: it cannot be undone.
  const deletable = Boolean(onDeleteDraft) && !training.isPlatform && isDraft;

  const primary =
    editable && isDraft ? { kind: 'link' as const, label: 'Continuer l’édition', href: `/formations/${training.id}/edit`, icon: <Pencil size={13} aria-hidden /> }
    : assignable ? { kind: 'button' as const, label: 'Assigner', run: () => onAssign?.(training), icon: <Send size={13} aria-hidden /> }
    : duplicable ? { kind: 'button' as const, label: 'Dupliquer', run: () => onDuplicate?.(training), icon: <Copy size={13} aria-hidden /> }
    : { kind: 'link' as const, label: 'Voir la formation', href: `/formations/${training.id}`, icon: null };
  const items = [
    ...(publishable ? [{ label: 'Publier cette formation', icon: <Upload size={14} />, onClick: () => onPublish?.(training) }] : []),
    ...(editable && !isDraft ? [{ label: 'Modifier', icon: <Pencil size={14} />, onClick: () => router.push(`/formations/${training.id}/edit`) }] : []),
    ...(duplicable && primary.label !== 'Dupliquer' ? [{ label: 'Dupliquer', icon: <Copy size={14} />, onClick: () => onDuplicate?.(training) }] : []),
    ...(hasReport ? [{ label: 'Voir le rapport', icon: <BarChart3 size={14} />, onClick: () => router.push(`/formations/reports/courses/${training.id}`) }] : []),
    ...(unpublishable ? (['separator', { label: 'Remettre en brouillon', icon: <Undo2 size={14} />, onClick: () => onUnpublish?.(training) }] as const) : []),
    ...(deletable ? (['separator', { label: 'Supprimer le brouillon', icon: <Trash2 size={14} />, danger: true, onClick: () => { if (confirm(`Supprimer définitivement le brouillon « ${training.title} » ? Son contenu sera perdu. Cette action est irréversible.`)) onDeleteDraft?.(training); } }] as const) : []),
  ];
  const primaryClass = 'relative z-10 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800';

  return (
    <article className="group relative flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)] transition-shadow focus-within:ring-2 focus-within:ring-violet-400 hover:shadow-md motion-reduce:transition-none dark:border-slate-800 dark:bg-slate-900">
      {/* overflow-hidden lives here, not on the article itself — the "…" menu floats outside the card's bounds. */}
      <div className="relative overflow-hidden rounded-t-2xl">
        <TrainingThumbnail url={training.thumbnailUrl} category={training.category} className="aspect-video" />
        <div className="absolute right-2.5 top-2.5">{training.isPlatform ? (showOrigin ? <HumelyBadge onBanner /> : null) : <StatusBadge status={training.status} onBanner />}</div>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <span className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">{training.category}</span>
        <h3 className="mt-0.5 text-[15px] font-bold leading-snug text-slate-950 dark:text-slate-100">
          <Link href={`/formations/${training.id}`} className="outline-none after:absolute after:inset-0 after:rounded-2xl after:content-['']">{training.title}</Link>
        </h3>
        {training.description && <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{training.description}</p>}
        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">{meta || (training.isPlatform ? '' : `Modifié ${relativeDate(training.updatedAt)}`)}</p>

        <div className="mt-auto pt-3"><div className="flex items-center gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
          {primary.kind === 'link'
            ? <Link href={primary.href} className={primaryClass}>{primary.icon}{primary.label}</Link>
            : <button type="button" onClick={primary.run} className={primaryClass}>{primary.icon}{primary.label}</button>}
          {items.length > 0 && <span className="relative z-10 ml-auto"><DropdownMenu ariaLabel={`Autres actions pour ${training.title}`} trigger={<MoreHorizontal size={17} aria-hidden />} items={items} /></span>}
        </div></div>
      </div>
    </article>
  );
}
