"use client";

import { ChevronDown, ChevronUp, Copy, Eye, Pencil, Trash2 } from 'lucide-react';
import { ITEM_TYPE_LABEL, flattenCourseItems, itemKindLabel, type CourseDocument, type CourseItem } from '../../lib/course-content';
import { statusOf, type CourseAnalysis } from '../../lib/course-completion';
import { AddContentMenu, type AddableKind } from './AddContentMenu';
import { ITEM_TYPE_ICON } from './item-icons';

export type Selection = { sectionId: string; itemId: string } | null;

function itemLabel(item: CourseItem): string {
  if (item.type === 'SLIDE') return item.title.trim() || 'Texte sans titre';
  if (item.type === 'QUESTION') return item.prompt.trim() || 'Question sans intitulé';
  return item.title.trim() || ITEM_TYPE_LABEL[item.type];
}

/** Its own component (matching components/gamification/BadgeIcon.tsx's convention: a direct object index, not a call through
 * `itemIcon()`) — the react-hooks lint rule can't prove a cross-module function call always returns the same reference, and
 * flags it as "creating a component during render"; indexing the map directly here is what the rule can verify is stable. */
function ItemIcon({ item }: { item: CourseItem }) {
  const Icon = ITEM_TYPE_ICON[item.type];
  return <Icon size={12} aria-hidden />;
}

function ContentRow({ item, number, status, canMoveUp, canMoveDown, onSelect, onPreview, onDuplicate, onRemove, onMoveUp, onMoveDown }: {
  item: CourseItem; number: number; status: 'ok' | 'review' | 'todo'; canMoveUp: boolean; canMoveDown: boolean;
  onSelect: () => void; onPreview: () => void; onDuplicate: () => void; onRemove: () => void; onMoveUp: () => void; onMoveDown: () => void;
}) {
  return (
    <div className="flex items-stretch gap-1.5">
      <div className="flex shrink-0 flex-col justify-center gap-0.5">
        <button type="button" onClick={onMoveUp} disabled={!canMoveUp} aria-label="Monter" className="rounded p-0.5 text-slate-300 dark:text-slate-600 hover:text-slate-600 dark:hover:text-slate-400 disabled:opacity-0"><ChevronUp size={14} /></button>
        <button type="button" onClick={onMoveDown} disabled={!canMoveDown} aria-label="Descendre" className="rounded p-0.5 text-slate-300 dark:text-slate-600 hover:text-slate-600 dark:hover:text-slate-400 disabled:opacity-0"><ChevronDown size={14} /></button>
      </div>
      <div className="flex-1 overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_2px_10px_rgba(15,23,42,0.025)] transition-all hover:border-violet-200 dark:hover:border-violet-800/60 hover:shadow-md motion-reduce:transition-none">
        <button type="button" onClick={onSelect} className="flex w-full items-start gap-3 px-5 py-5 text-left outline-none focus-visible:bg-violet-50/60 dark:focus-visible:bg-violet-500/10 sm:items-center">
          <span aria-hidden className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-600 text-xs font-bold text-white sm:mt-0">{number}</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide text-violet-500 dark:text-violet-400"><ItemIcon item={item} />{itemKindLabel(item)}{status !== 'ok' && <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal ring-1 ring-inset ${status === 'todo' ? 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30' : 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30'}`}>{status === 'todo' ? 'À compléter' : 'À vérifier'}</span>}</span>
            <span className="mt-1 block truncate text-sm font-semibold text-slate-800 dark:text-slate-200">{itemLabel(item)}</span>
          </span>
        </button>
        <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 sm:grid-cols-4 sm:divide-y-0">
          <button type="button" onClick={onSelect} className="flex items-center justify-center gap-1.5 py-3 text-[11.5px] font-medium text-slate-500 dark:text-slate-400 outline-none transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-violet-600 dark:hover:text-violet-400 focus-visible:bg-slate-50 dark:focus-visible:bg-slate-800"><Pencil size={12} aria-hidden />Modifier</button>
          <button type="button" onClick={onPreview} className="flex items-center justify-center gap-1.5 py-3 text-[11.5px] font-medium text-slate-500 dark:text-slate-400 outline-none transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-violet-600 dark:hover:text-violet-400 focus-visible:bg-slate-50 dark:focus-visible:bg-slate-800"><Eye size={12} aria-hidden />Aperçu</button>
          <button type="button" onClick={onDuplicate} className="flex items-center justify-center gap-1.5 py-3 text-[11.5px] font-medium text-slate-500 dark:text-slate-400 outline-none transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-violet-600 dark:hover:text-violet-400 focus-visible:bg-slate-50 dark:focus-visible:bg-slate-800"><Copy size={12} aria-hidden />Dupliquer</button>
          <button type="button" onClick={onRemove} className="flex items-center justify-center gap-1.5 py-3 text-[11.5px] font-medium text-slate-500 dark:text-slate-400 outline-none transition-colors hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 focus-visible:bg-rose-50 dark:focus-visible:bg-rose-500/10"><Trash2 size={12} aria-hidden />Supprimer</button>
        </div>
      </div>
    </div>
  );
}

/**
 * One continuous, untitled sequence of content — no section headers or section management shown (the user found named
 * sections unnecessary for how they build a course: "il faut tout mettre à la suite"). The document still has a `sections`
 * array underneath (unchanged, versioned, published exactly as before) — the studio just always keeps everything inside a
 * single implicit section now (see `Studio.tsx`'s `addContent`), so nothing here needs to expose that structure.
 */
export function ContentList({
  variant, analysis, doc, onSelect, onPreviewItem, onAddItem, onRemoveItem, onDuplicateItem, onMoveItem,
}: {
  variant: 'organization' | 'platform';
  /** What each content still lacks, from the publish rules themselves (a pill on the card). */
  analysis: CourseAnalysis;
  doc: CourseDocument;
  onSelect: (selection: Selection) => void;
  onPreviewItem: (sectionId: string, itemId: string) => void;
  onAddItem: (kind: AddableKind) => void;
  onRemoveItem: (sectionId: string, itemId: string) => void;
  onDuplicateItem: (sectionId: string, itemId: string) => void;
  onMoveItem: (sectionId: string, itemId: string, direction: -1 | 1) => void;
}) {
  const flat = flattenCourseItems(doc);

  if (flat.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 px-6 py-16 text-center">
        <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">Cette formation ne contient encore aucun contenu.</p>
        <AddContentMenu variant={variant} className="mx-auto max-w-[220px]" onPick={onAddItem} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {flat.map(({ item, sectionId, index }, i) => (
          <ContentRow
            key={item.id}
            item={item}
            number={index + 1}
            status={statusOf(analysis.byItem.get(item.id) ?? [])}
            canMoveUp={i > 0}
            canMoveDown={i < flat.length - 1}
            onSelect={() => onSelect({ sectionId, itemId: item.id })}
            onPreview={() => onPreviewItem(sectionId, item.id)}
            onDuplicate={() => onDuplicateItem(sectionId, item.id)}
            onRemove={() => onRemoveItem(sectionId, item.id)}
            onMoveUp={() => onMoveItem(sectionId, item.id, -1)}
            onMoveDown={() => onMoveItem(sectionId, item.id, 1)}
          />
        ))}
      </div>

      <AddContentMenu variant={variant} className="max-w-[220px]" onPick={onAddItem} />
    </div>
  );
}
