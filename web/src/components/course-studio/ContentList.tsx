"use client";

import { closestCenter, DndContext, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type Announcements, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { AlertTriangle, ArrowDown, ArrowUp, Copy, Eye, GripVertical, Pencil, Trash2, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { ITEM_TYPE_LABEL, flattenCourseItems, itemKindLabel, type CourseDocument, type CourseItem } from '../../lib/course-content';
import { estimateMinutes } from '../../lib/course-duration';
import { statusOf, type CourseAnalysis } from '../../lib/course-completion';
import { ActionMenu } from './ActionMenu';
import { AddContentMenu, AddContentTiles, type AddableKind } from './AddContentMenu';
import { CompletionSummary } from './CompletionSummary';
import { ITEM_TYPE_ICON } from './item-icons';
import { itemFamily, itemSummary, type ItemFamily } from './item-summary';

export type Selection = { sectionId: string; itemId: string } | null;

export function itemLabel(item: CourseItem): string {
  if (item.type === 'SLIDE') return item.title.trim() || 'Texte sans titre';
  if (item.type === 'QUESTION') return item.prompt.trim() || 'Question sans intitulé';
  return item.title.trim() || ITEM_TYPE_LABEL[item.type];
}

/** The tint of a content's icon tile: four families, told apart by shape of colour and by the kind written next to it — never by colour alone. */
const FAMILY_TILE: Record<ItemFamily, string> = {
  text: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
  question: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300',
  exercise: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
  media: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
};

/** Its own component (matching components/gamification/BadgeIcon.tsx's convention: a direct object index, not a call through `itemIcon()`) — the react-hooks lint rule
 * can't prove a cross-module function call always returns the same reference, and flags it as "creating a component during render". */
export function ItemTile({ item, className = 'h-10 w-10 rounded-xl', size = 18 }: { item: CourseItem; className?: string; size?: number }) {
  const Icon = ITEM_TYPE_ICON[item.type];
  return <span aria-hidden className={`flex shrink-0 items-center justify-center ${FAMILY_TILE[itemFamily(item)]} ${className}`}><Icon size={size} aria-hidden /></span>;
}

const ANNOUNCEMENTS = (labelOf: (id: string | number) => string, positionOf: (id: string | number) => number): Announcements => ({
  onDragStart: ({ active }) => `« ${labelOf(active.id)} » est saisi, en position ${positionOf(active.id)}. Les flèches haut et bas le déplacent, Espace le dépose, Échap annule.`,
  onDragOver: ({ active, over }) => (over ? `« ${labelOf(active.id)} » passe en position ${positionOf(over.id)}.` : undefined),
  onDragEnd: ({ active, over }) => (over ? `« ${labelOf(active.id)} » est déposé en position ${positionOf(over.id)}.` : `« ${labelOf(active.id)} » est remis à sa place.`),
  onDragCancel: ({ active }) => `Déplacement annulé : « ${labelOf(active.id)} » reste à sa place.`,
});

const iconButton = 'flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 outline-none transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200';

function ContentRow({ item, number, total, first, last, issue, readOnly, variant, onInsert, onSelect, onPreview, onDuplicate, onRemove, onMove }: {
  item: CourseItem; number: number; total: number; first: boolean; last: boolean;
  /** What still stops or weakens this content, in words (the first one). */
  issue: { level: 'blocking' | 'warning'; message: string } | null;
  readOnly: boolean; variant: 'organization' | 'platform';
  onInsert: (kind: AddableKind) => void; onSelect: () => void; onPreview: () => void; onDuplicate: () => void; onRemove: () => void; onMove: (direction: -1 | 1) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled: readOnly });
  const label = itemLabel(item);
  const summary = itemSummary(item);
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`relative pl-9 sm:pl-12 ${isDragging ? 'z-20' : ''}`}>
      {!first && !readOnly && (
        <div className="group/insert relative z-10 h-5">
          <div className="absolute left-[-2.25rem] sm:left-[-2.875rem] top-1/2 -translate-y-1/2 opacity-0 transition-opacity focus-within:opacity-100 group-hover/insert:opacity-100 has-[[aria-expanded=true]]:opacity-100 pointer-coarse:opacity-60 motion-reduce:transition-none">
            <AddContentMenu trigger="insert" variant={variant} onPick={onInsert} insertLabel={`Insérer un contenu avant « ${label} »`} />
          </div>
        </div>
      )}
      {!first && readOnly && <div className="h-5" />}

      <div className="relative">
      {/* The learner's path: a thin line from one number to the next (through the gap where a content can be inserted). */}
      {!last && <span aria-hidden className="absolute -bottom-[38px] -left-[22px] top-[3.25rem] w-px sm:-left-8 bg-slate-200 dark:bg-slate-800" />}
      <span aria-hidden className="absolute -left-9 top-[1.25rem] flex h-7 w-7 items-center justify-center rounded-full border sm:-left-12 sm:top-[1.125rem] sm:h-8 sm:w-8 border-slate-200 bg-white text-xs font-bold tabular-nums text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">{number}</span>
      <div className={`group/card flex items-stretch rounded-2xl border bg-white transition-[border-color,box-shadow] motion-reduce:transition-none dark:bg-slate-900 ${isDragging ? 'border-violet-300 shadow-xl shadow-slate-900/15 ring-2 ring-violet-300 dark:border-violet-700 dark:ring-violet-700' : 'border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-violet-200 hover:shadow-md hover:shadow-slate-900/5 dark:border-slate-800 dark:hover:border-violet-800/60'}`}>
        {!readOnly && (
          <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Déplacer « ${label} »`} title="Glisser pour déplacer (ou Espace, puis les flèches)" className="flex w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-l-2xl text-slate-300 outline-none transition-opacity hover:text-slate-500 focus-visible:text-violet-600 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 active:cursor-grabbing motion-reduce:transition-none max-sm:hidden sm:opacity-0 sm:group-hover/card:opacity-100 dark:text-slate-600 dark:hover:text-slate-400">
            <GripVertical size={16} aria-hidden />
          </button>
        )}
        <button type="button" onClick={onSelect} className={`flex min-w-0 flex-1 items-center gap-3.5 py-4 pr-2 text-left outline-none focus-visible:rounded-xl focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 ${readOnly ? 'pl-4' : 'pl-4 sm:pl-1'}`}>
          <ItemTile item={item} className="h-9 w-9 rounded-xl sm:h-10 sm:w-10" />
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">{itemKindLabel(item)}</span>
            <span className="mt-0.5 line-clamp-2 break-words text-[15px] sm:line-clamp-1 font-semibold leading-snug text-slate-900 dark:text-slate-100">{label}</span>
            {issue ? (
              <span className={`mt-1 flex items-start gap-1.5 text-[13px] leading-5 ${issue.level === 'blocking' ? 'text-rose-700 dark:text-rose-300' : 'text-amber-800 dark:text-amber-300'}`}>
                {issue.level === 'blocking' ? <XCircle size={14} className="mt-[3px] shrink-0" aria-hidden /> : <AlertTriangle size={14} className="mt-[3px] shrink-0" aria-hidden />}
                <span className="min-w-0"><span className="sr-only">{issue.level === 'blocking' ? 'À compléter : ' : 'À vérifier : '}</span>{issue.message}</span>
              </span>
            ) : summary ? (
              <span className="mt-1 line-clamp-2 text-[13px] leading-5 text-slate-500 dark:text-slate-400">{summary}</span>
            ) : null}
          </span>
        </button>
        <div className="flex shrink-0 items-center gap-1 pr-2.5">
          <button type="button" onClick={onSelect} className="hidden min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 outline-none transition-colors hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none sm:inline-flex dark:border-slate-700 dark:text-slate-300 dark:hover:border-violet-700 dark:hover:bg-violet-500/10 dark:hover:text-violet-300">
            <Pencil size={13} aria-hidden />{readOnly ? 'Consulter' : 'Modifier'}<span className="sr-only"> « {label} »</span>
          </button>
          <button type="button" onClick={onPreview} aria-label={`Prévisualiser « ${label} »`} title="Prévisualiser" className={`${iconButton} max-sm:hidden`}><Eye size={16} aria-hidden /></button>
          <ActionMenu
            label={`Actions pour « ${label} »`}
            buttonClassName="pointer-coarse:h-11 pointer-coarse:w-11"
            items={[
              { label: 'Prévisualiser', icon: Eye, onSelect: onPreview },
              ...(readOnly ? [] : [
                { label: 'Dupliquer', icon: Copy, onSelect: onDuplicate },
                { label: 'Monter', icon: ArrowUp, onSelect: () => onMove(-1), disabled: first },
                { label: 'Descendre', icon: ArrowDown, onSelect: () => onMove(1), disabled: number === total },
                { label: 'Supprimer', icon: Trash2, onSelect: onRemove, danger: true },
              ]),
            ]}
          />
        </div>
      </div>
      </div>
    </li>
  );
}

/**
 * One continuous, untitled sequence of content — no section headers or section management shown (the user found named sections unnecessary for how they build a
 * course: "il faut tout mettre à la suite"). The document still has a `sections` array underneath (unchanged, versioned, published exactly as before) — the studio
 * keeps everything inside a single implicit section, so nothing here exposes that structure.
 *
 * Each content is one card on a thin line that is the learner's path. A card says what the content is (kind, title, one factual line) and what it still lacks, in words.
 * Reordering: the handle (mouse, finger, keyboard) or "Monter / Descendre" in the card's menu. Adding: the "+" that appears between two contents, or the button at the end.
 */
export function ContentList({
  variant, analysis, doc, readOnly, actions, onSelect, onPreviewItem, onAddItem, onRemoveItem, onDuplicateItem, onMoveItem, onReorder,
}: {
  variant: 'organization' | 'platform';
  /** What each content still lacks, from the publish rules themselves. */
  analysis: CourseAnalysis;
  doc: CourseDocument;
  readOnly: boolean;
  /** The buttons beside the heading (AI assistant, course settings): they belong to the studio, which owns what they open. */
  actions: ReactNode;
  onSelect: (selection: Selection) => void;
  onPreviewItem: (sectionId: string, itemId: string) => void;
  /** `index` = where in the sequence (0 = first); absent = at the end. */
  onAddItem: (kind: AddableKind, index?: number) => void;
  onRemoveItem: (sectionId: string, itemId: string) => void;
  onDuplicateItem: (sectionId: string, itemId: string) => void;
  onMoveItem: (sectionId: string, itemId: string, direction: -1 | 1) => void;
  onReorder: (itemId: string, targetIndex: number) => void;
}) {
  const flat = flattenCourseItems(doc);
  const ids = flat.map((f) => f.item.id);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const labelOf = (id: string | number) => { const found = flat.find((f) => f.item.id === id); return found ? itemLabel(found.item) : ''; };
  const positionOf = (id: string | number) => ids.indexOf(String(id)) + 1;
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from !== -1 && to !== -1) onReorder(String(active.id), arrayMove(ids, from, to).indexOf(String(active.id)));
  };

  const minutes = estimateMinutes(doc);
  const goTo = (itemId: string) => { const found = flat.find((f) => f.item.id === itemId); if (found) onSelect({ sectionId: found.sectionId, itemId }); };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Contenu de la formation</h2>
          <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">
            {flat.length === 0 ? 'Rien pour l’instant : ajoutez un premier contenu.' : `${flat.length} contenu${flat.length > 1 ? 's' : ''}, dans l’ordre où l’apprenant les parcourt${minutes > 0 ? ` · environ ${minutes} min` : ''}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </div>

      {flat.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 px-5 py-8 sm:px-8 dark:border-slate-700">
          {readOnly ? (
            <p className="text-center text-sm text-slate-500 dark:text-slate-400">Cette formation ne contient aucun contenu.</p>
          ) : (
            <>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Par quoi commencer ?</h3>
              <p className="mb-5 mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">Choisissez un premier contenu. Vous pourrez ensuite en ajouter à la suite ou entre deux contenus, et les déplacer à tout moment.</p>
              <AddContentTiles variant={variant} onPick={(kind) => onAddItem(kind)} />
            </>
          )}
        </div>
      ) : (
        <>
          <div className="mb-6 max-w-xl"><CompletionSummary analysis={analysis} onGoTo={goTo} /></div>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} accessibility={{ announcements: ANNOUNCEMENTS(labelOf, positionOf), screenReaderInstructions: { draggable: 'Pour déplacer ce contenu, appuyez sur Espace, utilisez les flèches haut et bas, puis Espace pour le déposer. Échap annule.' } }}>
            <SortableContext items={ids} strategy={verticalListSortingStrategy}>
              <ol aria-label="Contenus de la formation">
                {flat.map(({ item, sectionId, index }, i) => {
                  const issues = analysis.byItem.get(item.id) ?? [];
                  const worst = issues.find((x) => x.level === 'blocking') ?? issues.find((x) => x.level === 'warning');
                  return (
                    <ContentRow
                      key={item.id}
                      item={item}
                      number={index + 1}
                      total={flat.length}
                      first={i === 0}
                      last={i === flat.length - 1}
                      issue={statusOf(issues) !== 'ok' && worst ? { level: worst.level === 'blocking' ? 'blocking' : 'warning', message: worst.message } : null}
                      readOnly={readOnly}
                      variant={variant}
                      onInsert={(kind) => onAddItem(kind, i)}
                      onSelect={() => onSelect({ sectionId, itemId: item.id })}
                      onPreview={() => onPreviewItem(sectionId, item.id)}
                      onDuplicate={() => onDuplicateItem(sectionId, item.id)}
                      onRemove={() => onRemoveItem(sectionId, item.id)}
                      onMove={(direction) => onMoveItem(sectionId, item.id, direction)}
                    />
                  );
                })}
              </ol>
            </SortableContext>
          </DndContext>
          {!readOnly && <AddContentMenu variant={variant} side="top" className="mt-5 max-w-[16rem] sm:ml-12" onPick={(kind) => onAddItem(kind)} />}
        </>
      )}
    </div>
  );
}
