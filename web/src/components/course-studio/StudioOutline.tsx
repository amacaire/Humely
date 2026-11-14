"use client";

import { closestCenter, DndContext, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent, type Announcements } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, Copy, Eye, GripVertical, Sparkles, Trash2 } from 'lucide-react';
import { itemKindLabel, flattenCourseItems, type CourseDocument, type CourseItem } from '../../lib/course-content';
import { statusOf, type CourseAnalysis } from '../../lib/course-completion';
import { ActionMenu } from './ActionMenu';
import { AddContentMenu, type AddableKind } from './AddContentMenu';
import { CompletionSummary } from './CompletionSummary';
import { ITEM_TYPE_ICON } from './item-icons';

export type Selection = { sectionId: string; itemId: string } | null;

export function itemLabel(item: CourseItem): string {
  if (item.type === 'QUESTION') return item.prompt.trim() || 'Question sans intitulé';
  const title = item.title.trim();
  if (title) return title;
  return `${itemKindLabel(item)} sans titre`;
}

/** Its own component (matching components/gamification/BadgeIcon.tsx's convention: a direct object index, not a call through `itemIcon()`) — the react-hooks lint rule
 * can't prove a cross-module function call always returns the same reference, and flags it as "creating a component during render". */
function ItemIcon({ item }: { item: CourseItem }) {
  const Icon = ITEM_TYPE_ICON[item.type];
  return <Icon size={13} aria-hidden />;
}

const STATUS_PILL = {
  todo: { text: 'À compléter', className: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30' },
  review: { text: 'À vérifier', className: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30' },
} as const;

const FRENCH_ANNOUNCEMENTS = (labelOf: (id: string | number) => string, positionOf: (id: string | number) => number): Announcements => ({
  onDragStart: ({ active }) => `« ${labelOf(active.id)} » est saisi, en position ${positionOf(active.id)}. Les flèches haut et bas le déplacent, Espace le dépose, Échap annule.`,
  onDragOver: ({ active, over }) => (over ? `« ${labelOf(active.id)} » passe en position ${positionOf(over.id)}.` : undefined),
  onDragEnd: ({ active, over }) => (over ? `« ${labelOf(active.id)} » est déposé en position ${positionOf(over.id)}.` : `« ${labelOf(active.id)} » est remis à sa place.`),
  onDragCancel: ({ active }) => `Déplacement annulé : « ${labelOf(active.id)} » reste à sa place.`,
});

function Row({ item, index, total, active, status, firstIssue, readOnly, onSelect, onPreview, onDuplicate, onRemove, onMove }: {
  item: CourseItem; index: number; total: number; active: boolean; status: 'ok' | 'review' | 'todo'; firstIssue: string | undefined; readOnly: boolean;
  onSelect: () => void; onPreview: () => void; onDuplicate: () => void; onRemove: () => void; onMove: (direction: -1 | 1) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled: readOnly });
  const pill = status === 'ok' ? null : STATUS_PILL[status];
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group relative flex items-center gap-1 rounded-xl border bg-white dark:bg-slate-900 ${isDragging ? 'z-20 shadow-lg shadow-slate-900/15 ring-2 ring-violet-300 dark:ring-violet-700' : ''} ${active ? 'border-violet-300 dark:border-violet-700 bg-violet-50/60 dark:bg-violet-500/10' : 'border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'}`}
    >
      {!readOnly && (
        <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Déplacer « ${itemLabel(item)} »`} title="Glisser pour déplacer (ou Espace, puis les flèches)" className="flex h-11 w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-l-xl text-slate-300 outline-none hover:text-slate-500 focus-visible:ring-2 focus-visible:ring-violet-400 active:cursor-grabbing dark:text-slate-600 dark:hover:text-slate-400">
          <GripVertical size={15} aria-hidden />
        </button>
      )}
      <button type="button" onClick={onSelect} aria-current={active ? 'true' : undefined} title={firstIssue} className={`flex min-h-11 min-w-0 flex-1 items-center gap-2.5 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${readOnly ? 'pl-3' : ''}`}>
        <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-600 text-[11px] font-bold text-white">{index + 1}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-violet-600 dark:text-violet-400"><ItemIcon item={item} />{itemKindLabel(item)}</span>
          <span className="block truncate text-[13px] font-semibold text-slate-800 dark:text-slate-200">{itemLabel(item)}</span>
        </span>
        {pill && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${pill.className}`}>{pill.text}</span>}
      </button>
      <ActionMenu
        label={`Actions pour « ${itemLabel(item)} »`}
        buttonClassName="h-8 w-8"
        items={[
          { label: 'Prévisualiser', icon: Eye, onSelect: onPreview },
          ...(readOnly ? [] : [
            { label: 'Dupliquer', icon: Copy, onSelect: onDuplicate },
            { label: 'Monter', icon: ArrowUp, onSelect: () => onMove(-1), disabled: index === 0 },
            { label: 'Descendre', icon: ArrowDown, onSelect: () => onMove(1), disabled: index === total - 1 },
            { label: 'Supprimer', icon: Trash2, onSelect: onRemove, danger: true },
          ]),
        ]}
      />
    </li>
  );
}

/**
 * The plan of the course: one compact row per content, in reading order, with its kind, its title and — straight from the real publish rules — whether it is
 * "À compléter" or "À vérifier". Reordering works three ways, none of them required: dragging the handle (mouse or finger), the keyboard on the handle (Space, the
 * arrows, Space), and "Monter / Descendre" in each row's menu. Everything is one continuous list: the sections underneath are not shown.
 */
export function StudioOutline({ variant, doc, analysis, activeItemId, readOnly, onSelect, onPreviewItem, onAddItem, onRemoveItem, onDuplicateItem, onMoveItem, onReorder, onOpenAi }: {
  variant: 'organization' | 'platform';
  doc: CourseDocument;
  analysis: CourseAnalysis;
  activeItemId: string | null;
  readOnly: boolean;
  onSelect: (selection: NonNullable<Selection>) => void;
  onPreviewItem: (sectionId: string, itemId: string) => void;
  onAddItem: (kind: AddableKind) => void;
  onRemoveItem: (sectionId: string, itemId: string) => void;
  onDuplicateItem: (sectionId: string, itemId: string) => void;
  onMoveItem: (itemId: string, direction: -1 | 1) => void;
  onReorder: (itemId: string, targetIndex: number) => void;
  onOpenAi: () => void;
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

  return (
    <div className="space-y-3">
      <CompletionSummary analysis={analysis} onGoTo={(itemId) => { const found = flat.find((f) => f.item.id === itemId); if (found) onSelect({ sectionId: found.sectionId, itemId }); }} />

      {flat.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-4 py-8 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">Cette formation ne contient encore aucun contenu.</p>
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} accessibility={{ announcements: FRENCH_ANNOUNCEMENTS(labelOf, positionOf), screenReaderInstructions: { draggable: 'Pour déplacer ce contenu, appuyez sur Espace, utilisez les flèches haut et bas, puis Espace pour le déposer. Échap annule.' } }}>
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <ol className="space-y-1.5" aria-label="Contenus de la formation">
              {flat.map(({ item, sectionId, index }) => {
                const issues = analysis.byItem.get(item.id) ?? [];
                return (
                  <Row
                    key={item.id}
                    item={item}
                    index={index}
                    total={flat.length}
                    active={item.id === activeItemId}
                    status={statusOf(issues)}
                    firstIssue={issues.find((i) => i.level !== 'suggestion')?.message}
                    readOnly={readOnly}
                    onSelect={() => onSelect({ sectionId, itemId: item.id })}
                    onPreview={() => onPreviewItem(sectionId, item.id)}
                    onDuplicate={() => onDuplicateItem(sectionId, item.id)}
                    onRemove={() => onRemoveItem(sectionId, item.id)}
                    onMove={(direction) => onMoveItem(item.id, direction)}
                  />
                );
              })}
            </ol>
          </SortableContext>
        </DndContext>
      )}

      {!readOnly && (
        <div className="space-y-2">
          <AddContentMenu variant={variant} onPick={onAddItem} />
          <button type="button" onClick={onOpenAi} className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-violet-200 dark:border-violet-800 px-3 py-2 text-[12.5px] font-semibold text-violet-700 dark:text-violet-300 outline-none hover:bg-violet-50 dark:hover:bg-violet-500/10 focus-visible:ring-2 focus-visible:ring-violet-400"><Sparkles size={14} aria-hidden />Générer avec l’IA</button>
        </div>
      )}
    </div>
  );
}
