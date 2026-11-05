"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, ArrowDown, ArrowUp, Columns as ColumnsIcon, Eye, FileText, Hash, Heading as HeadingIcon,
  Image as ImageIcon, KeyRound, LayoutTemplate, LogIn, Minus, MousePointerClick, Move, Plus,
  Redo2, Rows, Settings, Share2, Square, Trash2, Type, Undo2,
} from 'lucide-react';
import {
  DndContext, DragEndEvent, DragOverlay, DragStartEvent, PointerSensor, closestCenter,
  useDraggable, useDroppable, useSensor, useSensors,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertVariant, BLOCK_LABELS, ColumnsBlock, DesignTokens, DocumentFileType, LEAF_BLOCK_TYPES, LeafBlock, SECTION_PRESETS,
  SsoProvider, TemplateBlock, TemplateBlockDocument, createColumnsBlock, createLeafBlock, newBlockId,
} from '../../lib/template-blocks';
import { getApiOrigin } from '../../lib/api';
import { loadDraft, saveDraft } from '../../lib/template-draft';
import { PropertiesPanel } from './PropertiesPanel';
import { SettingsPanel } from './SettingsPanel';

type Selection = { topId: string; columnIndex?: number; leafId?: string } | null;
type PaletteDragId = `palette:${(typeof LEAF_BLOCK_TYPES)[number]}` | 'palette:COLUMNS-2' | 'palette:COLUMNS-3';

const BLOCK_ICONS: Record<TemplateBlock['type'], React.ComponentType<{ size?: number }>> = {
  HEADING: HeadingIcon, TEXT: Type, IMAGE: ImageIcon, BUTTON: MousePointerClick, DIVIDER: Minus, SPACER: Square, SOCIAL: Share2,
  CREDENTIALS: KeyRound, OTP: Hash, ALERT: AlertTriangle, DOCUMENT: FileText, SSO: LogIn, COLUMNS: ColumnsIcon,
};

// Mirrors api/src/common/template-compiler/blocks-renderer.ts's own ALERT_META/FILE_TYPE_COLOR — same
// hand-synced-duplication convention as the rest of this file's types (see template-blocks.ts's own note).
const ALERT_PREVIEW_META: Record<AlertVariant, { emoji: string; bg: string; border: string; text: string }> = {
  warning: { emoji: '⚠️', bg: '#fffbeb', border: '#fde68a', text: '#92400e' },
  danger: { emoji: '🔒', bg: '#fef2f2', border: '#fecaca', text: '#991b1b' },
  info: { emoji: 'ℹ️', bg: '#eff6ff', border: '#bfdbfe', text: '#1e40af' },
  success: { emoji: '✅', bg: '#f0fdf4', border: '#bbf7d0', text: '#166534' },
};
const FILE_TYPE_PREVIEW_COLOR: Record<DocumentFileType, string> = { PDF: '#dc2626', DOC: '#2563eb', XLS: '#16a34a', PPT: '#ea580c', ZIP: '#71717a', IMG: '#7c3aed' };
// Mirrors blocks-renderer.ts's own SSO_META — same real logos, same re-hosted path, but resolved to the API's
// own origin here: this canvas renders inside the web app's origin, so the API's root-relative path (correct once
// the page is actually served by the API itself) would otherwise 404 against the wrong host.
const SSO_PREVIEW_META: Record<SsoProvider, { label: string; logo: string }> = {
  google: { label: 'Google', logo: `${getApiOrigin()}/imported-templates/assets/sso-google-logo.png` },
  apple: { label: 'Apple', logo: `${getApiOrigin()}/imported-templates/assets/sso-apple-logo.png` },
  microsoft: { label: 'Microsoft', logo: `${getApiOrigin()}/imported-templates/assets/sso-microsoft-logo.png` },
};

function findTop(doc: TemplateBlockDocument, id: string): TemplateBlock | undefined {
  return doc.blocks.find((b) => b.id === id);
}

function getSelectedBlock(doc: TemplateBlockDocument, sel: Selection): LeafBlock | ColumnsBlock | undefined {
  if (!sel) return undefined;
  const top = findTop(doc, sel.topId);
  if (!top) return undefined;
  if (sel.columnIndex === undefined || sel.leafId === undefined) return top;
  if (top.type !== 'COLUMNS') return undefined;
  return top.props.columns[sel.columnIndex]?.find((l) => l.id === sel.leafId);
}

function cloneWithNewIds(block: TemplateBlock): TemplateBlock {
  if (block.type === 'COLUMNS') {
    return { ...block, id: newBlockId(), props: { ...block.props, columns: block.props.columns.map((col) => col.map((l) => ({ ...l, id: newBlockId() }))) } };
  }
  return { ...block, id: newBlockId() };
}

// --- undo/redo history (local, client-side only — no server autosave/versioning this pass, see
// the final report) ---

type HistoryState = { past: TemplateBlockDocument[]; present: TemplateBlockDocument; future: TemplateBlockDocument[] };

function useHistory(initial: TemplateBlockDocument) {
  const [state, setState] = useState<HistoryState>({ past: [], present: initial, future: [] });
  const lastPushRef = useRef(0);

  const set = useCallback((next: TemplateBlockDocument, { coalesce = false }: { coalesce?: boolean } = {}) => {
    setState((s) => {
      const now = Date.now();
      const shouldPush = !coalesce || now - lastPushRef.current > 800;
      lastPushRef.current = now;
      return { past: shouldPush ? [...s.past, s.present] : s.past, present: next, future: [] };
    });
  }, []);

  const undo = useCallback(() => {
    setState((s) => {
      if (s.past.length === 0) return s;
      const previous = s.past[s.past.length - 1];
      return { past: s.past.slice(0, -1), present: previous, future: [s.present, ...s.future] };
    });
  }, []);

  const redo = useCallback(() => {
    setState((s) => {
      if (s.future.length === 0) return s;
      const [next, ...rest] = s.future;
      return { past: [...s.past, s.present], present: next, future: rest };
    });
  }, []);

  return { doc: state.present, set, undo, redo, canUndo: state.past.length > 0, canRedo: state.future.length > 0 };
}


// --- canvas: visual, clickable/selectable/editable rendering per block ---

function LeafPreview({ block, editing, onPatch }: { block: LeafBlock; editing: boolean; onPatch: (patch: Record<string, unknown>) => void }) {
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  switch (block.type) {
    case 'HEADING': {
      const Tag = `h${block.props.level}` as 'h1' | 'h2' | 'h3';
      const style: React.CSSProperties = { margin: 0, textAlign: block.props.align, color: block.props.color, fontSize: block.props.fontSize, fontWeight: block.props.bold ? 'bold' : undefined, fontStyle: block.props.italic ? 'italic' : undefined, textDecoration: block.props.underline ? 'underline' : undefined };
      if (editing) return <input autoFocus value={block.props.text} onChange={(e) => onPatch({ text: e.target.value })} onClick={stop} style={{ ...style, width: '100%', border: 'none', outline: '1px dashed #a78bfa', background: 'transparent', fontFamily: 'inherit' }} />;
      return <Tag style={style}>{block.props.text || '(vide)'}</Tag>;
    }
    case 'TEXT': {
      const style: React.CSSProperties = { margin: 0, textAlign: block.props.align, color: block.props.color, fontSize: block.props.fontSize, whiteSpace: 'pre-wrap', fontWeight: block.props.bold ? 'bold' : undefined, fontStyle: block.props.italic ? 'italic' : undefined, textDecoration: block.props.underline ? 'underline' : undefined };
      if (editing) return <textarea autoFocus value={block.props.text} onChange={(e) => onPatch({ text: e.target.value })} onClick={stop} rows={Math.max(2, block.props.text.split('\n').length)} style={{ ...style, width: '100%', border: 'none', outline: '1px dashed #a78bfa', background: 'transparent', resize: 'vertical', fontFamily: 'inherit' }} />;
      return <p style={style}>{block.props.text || '(vide)'}</p>;
    }
    case 'IMAGE':
      return (
        <div style={{ textAlign: block.props.align }}>
          {block.props.src ? (
            // eslint-disable-next-line @next/next/no-img-element -- editor canvas preview only, never the compiled/sent output
            <img src={block.props.src} alt={block.props.alt} style={{ width: block.props.width, maxWidth: '100%', display: 'inline-block', borderRadius: block.props.borderRadius }} />
          ) : (
            <div style={{ width: block.props.width, maxWidth: '100%' }} className="mx-auto flex h-24 items-center justify-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-400 dark:text-slate-500"><ImageIcon size={16} className="mr-1.5" />Aucune image</div>
          )}
        </div>
      );
    case 'BUTTON': {
      const pillStyle: React.CSSProperties = { display: 'inline-block', padding: `${block.props.paddingY}px ${block.props.paddingX}px`, backgroundColor: block.props.backgroundColor, color: block.props.textColor, borderRadius: block.props.borderRadius, fontSize: 14, fontWeight: block.props.bold ? 700 : 400, width: block.props.fullWidth ? '100%' : undefined, textAlign: 'center', boxSizing: 'border-box' };
      return (
        <div style={{ textAlign: block.props.align }}>
          {editing ? (
            <input autoFocus value={block.props.text} onChange={(e) => onPatch({ text: e.target.value })} onClick={stop} style={{ ...pillStyle, border: 'none', outline: '1px dashed rgba(255,255,255,0.7)', fontFamily: 'inherit' }} />
          ) : (
            <span style={pillStyle}>{block.props.text || 'Bouton'}</span>
          )}
        </div>
      );
    }
    case 'DIVIDER':
      return <hr style={{ border: 0, borderTop: `${block.props.thickness}px solid ${block.props.color}`, margin: 0 }} />;
    case 'SPACER':
      return <div style={{ height: block.props.height }} className="rounded border border-dashed border-slate-200 dark:border-slate-800" />;
    case 'SOCIAL':
      return (
        <div style={{ display: 'flex', justifyContent: block.props.align === 'left' ? 'flex-start' : block.props.align === 'right' ? 'flex-end' : 'center', gap: 8, flexWrap: 'wrap' }}>
          {block.props.links.map((l, i) => <span key={i} style={{ padding: '5px 10px', borderRadius: 12, background: '#374151', color: '#fff', fontSize: 11, fontWeight: 700 }}>{l.platform}</span>)}
        </div>
      );
    case 'CREDENTIALS': {
      const fieldStyle: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: block.props.borderRadius, fontSize: 14, fontFamily: 'inherit', color: '#111827', background: '#fff' };
      const labelStyle: React.CSSProperties = { display: 'block', marginBottom: 4, fontSize: 13, color: '#374151' };
      return (
        <div>
          <div style={{ marginBottom: 12 }}><span style={labelStyle}>{block.props.usernameLabel || 'Identifiant'}</span><input type="text" disabled placeholder={block.props.usernamePlaceholder} style={fieldStyle} /></div>
          <div><span style={labelStyle}>{block.props.passwordLabel || 'Mot de passe'}</span><input type="password" disabled placeholder={block.props.passwordPlaceholder} style={fieldStyle} /></div>
        </div>
      );
    }
    case 'OTP': {
      const boxStyle: React.CSSProperties = { width: 36, height: 44, textAlign: 'center', fontSize: 18, fontWeight: 700, fontFamily: 'inherit', color: '#111827', border: '1px solid #d1d5db', borderRadius: block.props.borderRadius, boxSizing: 'border-box' };
      return (
        <div>
          <span style={{ display: 'block', marginBottom: 8, fontSize: 13, color: '#374151', textAlign: 'center' }}>{block.props.label || 'Code de vérification'}</span>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 8 }}>
            {Array.from({ length: block.props.digits }, (_, i) => <input key={i} type="text" disabled maxLength={1} style={boxStyle} />)}
          </div>
        </div>
      );
    }
    case 'ALERT': {
      const meta = ALERT_PREVIEW_META[block.props.variant];
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, backgroundColor: meta.bg, border: `1px solid ${meta.border}`, borderRadius: 8, padding: '12px 16px' }}>
          <span style={{ fontSize: 18 }}>{meta.emoji}</span>
          <span style={{ fontSize: 14, color: meta.text }}>{block.props.text || 'Message d’alerte'}</span>
        </div>
      );
    }
    case 'DOCUMENT': {
      const badgeColor = FILE_TYPE_PREVIEW_COLOR[block.props.fileType];
      return (
        <div style={{ border: '1px solid #e5e7eb', borderRadius: block.props.borderRadius, padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ backgroundColor: badgeColor, borderRadius: 6, padding: '6px 8px', fontSize: 11, fontWeight: 700, color: '#fff' }}>{block.props.fileType}</span>
            <div>
              <span style={{ display: 'block', fontSize: 14, fontWeight: 700, color: '#111827' }}>{block.props.fileName || 'document.pdf'}</span>
              <span style={{ display: 'block', fontSize: 12, color: '#6b7280', marginTop: 2 }}>{block.props.fileMeta}</span>
            </div>
          </div>
          <div style={{ paddingTop: 14 }}>
            <span style={{ display: 'inline-block', padding: '10px 18px', fontSize: 13, fontWeight: 700, color: '#fff', backgroundColor: block.props.buttonColor, borderRadius: block.props.borderRadius }}>{block.props.buttonText || 'Télécharger'}</span>
          </div>
        </div>
      );
    }
    case 'SSO': {
      const rowStyle = (first: boolean): React.CSSProperties => ({ display: 'flex', alignItems: 'center', gap: 10, width: '100%', boxSizing: 'border-box', padding: '12px 16px', border: '1px solid #d1d5db', borderRadius: block.props.borderRadius, background: '#fff', marginTop: first ? 0 : 10 });
      return (
        <div>
          {block.props.providers.map((p, i) => {
            const meta = SSO_PREVIEW_META[p];
            return (
              <div key={p} style={rowStyle(i === 0)}>
                {/* eslint-disable-next-line @next/next/no-img-element -- editor canvas preview only, never the compiled/sent output */}
                <img src={meta.logo} alt={meta.label} style={{ height: 22, width: 'auto' }} />
                <span style={{ flex: 1, textAlign: 'center', fontSize: 14, fontWeight: 600, color: '#1f2937' }}>Continuer avec {meta.label}</span>
              </div>
            );
          })}
        </div>
      );
    }
  }
}

function LeafRow({ block, selected, onSelect, onPatch, onRemove, onMove, canMoveUp, canMoveDown }: { block: LeafBlock; selected: boolean; onSelect: () => void; onPatch: (patch: Record<string, unknown>) => void; onRemove: () => void; onMove: (dir: -1 | 1) => void; canMoveUp: boolean; canMoveDown: boolean }) {
  const container = block.container;
  return (
    <div
      onClick={onSelect}
      className={`group relative cursor-pointer rounded-lg border transition ${selected ? 'border-violet-400 ring-2 ring-violet-200' : 'border-transparent hover:border-slate-200 dark:hover:border-slate-800'}`}
      style={{ backgroundColor: container.backgroundColor ?? undefined, padding: `${container.paddingTop}px ${container.paddingX}px ${container.paddingBottom}px` }}
    >
      <LeafPreview block={block} editing={selected && ['HEADING', 'TEXT', 'BUTTON'].includes(block.type)} onPatch={onPatch} />
      <div className="absolute -top-3 right-1 hidden gap-1 group-hover:flex">
        <button type="button" onClick={(e) => { e.stopPropagation(); onMove(-1); }} disabled={!canMoveUp} className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 text-slate-500 dark:text-slate-400 shadow-sm disabled:opacity-30"><ArrowUp size={11} /></button>
        <button type="button" onClick={(e) => { e.stopPropagation(); onMove(1); }} disabled={!canMoveDown} className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 text-slate-500 dark:text-slate-400 shadow-sm disabled:opacity-30"><ArrowDown size={11} /></button>
        <button type="button" onClick={(e) => { e.stopPropagation(); onRemove(); }} className="rounded border border-rose-200 bg-white dark:bg-slate-900 p-1 text-rose-500 shadow-sm"><Trash2 size={11} /></button>
      </div>
    </div>
  );
}

function SortableTopBlock({ block, selected, isColumnsSelected, onSelect, children }: { block: TemplateBlock; selected: boolean; isColumnsSelected: boolean; onSelect: () => void; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: block.id });
  const container = block.container;
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }} className="group/top relative">
      <div
        onClick={onSelect}
        className={`rounded-xl border-2 transition ${selected || isColumnsSelected ? 'border-violet-300' : 'border-transparent hover:border-slate-200 dark:hover:border-slate-800'}`}
        style={block.type === 'COLUMNS' ? { backgroundColor: container.backgroundColor ?? undefined, padding: `${container.paddingTop}px ${container.paddingX}px ${container.paddingBottom}px` } : undefined}
      >
        {children}
      </div>
      <button type="button" {...attributes} {...listeners} className="absolute -left-7 top-1/2 hidden -translate-y-1/2 cursor-grab rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 text-slate-400 dark:text-slate-500 shadow-sm group-hover/top:flex active:cursor-grabbing">
        <Move size={13} />
      </button>
    </div>
  );
}

const COLUMN_RATIO_PRESETS: Record<number, { label: string; widths: number[] }[]> = {
  2: [{ label: '50/50', widths: [50, 50] }, { label: '33/67', widths: [33, 67] }, { label: '67/33', widths: [67, 33] }, { label: '25/75', widths: [25, 75] }, { label: '75/25', widths: [75, 25] }],
  3: [{ label: '33/33/33', widths: [33.33, 33.33, 33.33] }, { label: '25/50/25', widths: [25, 50, 25] }, { label: '50/25/25', widths: [50, 25, 25] }],
};

function ColumnRatioPicker({ block, onChange }: { block: ColumnsBlock; onChange: (widths: number[]) => void }) {
  const presets = COLUMN_RATIO_PRESETS[block.props.columns.length] ?? [];
  return (
    <div className="mb-2 flex flex-wrap gap-1.5 px-1">
      {presets.map((p) => (
        <button key={p.label} type="button" onClick={() => onChange(p.widths)} className={`rounded-md border px-2 py-1 text-[10px] font-semibold ${JSON.stringify(block.props.widths.map((w) => Math.round(w))) === JSON.stringify(p.widths.map((w) => Math.round(w))) ? 'border-violet-400 bg-violet-50 text-violet-700' : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>{p.label}</button>
      ))}
    </div>
  );
}

function DraggablePaletteItem({ id, label, icon: Icon, onQuickAdd }: { id: PaletteDragId; label: string; icon: React.ComponentType<{ size?: number }>; onQuickAdd: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id });
  return (
    <button
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={onQuickAdd}
      style={{ opacity: isDragging ? 0.3 : 1 }}
      className="flex cursor-grab flex-col items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[10px] font-medium text-slate-600 dark:text-slate-400 hover:border-violet-300 hover:text-violet-600 active:cursor-grabbing"
      title="Glisser sur le canevas, ou cliquer pour ajouter à la fin"
    >
      <Icon size={17} />{label}
    </button>
  );
}

function CanvasEndDropzone({ empty }: { empty: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'canvas-end' });
  return (
    <div ref={setNodeRef} className={`rounded-lg border-2 border-dashed p-3 text-center text-[11px] font-semibold transition ${isOver ? 'border-violet-400 bg-violet-50 text-violet-600' : empty ? 'border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500' : 'border-transparent text-slate-300 dark:text-slate-600'}`}>
      {empty ? 'Glissez un bloc ici, ou cliquez-en un à gauche' : 'Déposer ici pour ajouter à la fin'}
    </div>
  );
}

// ALERT and DOCUMENT are plain presentational content (an urgency banner, a shared-file card) — equally common
// and equally harmless to render in an e-mail or a landing page, so they stay in the base, always-offered list.
const PALETTE_ICON_LABELS: { type: (typeof LEAF_BLOCK_TYPES)[number]; label: string }[] = [
  { type: 'HEADING', label: 'Titre' }, { type: 'TEXT', label: 'Texte' }, { type: 'IMAGE', label: 'Image' },
  { type: 'BUTTON', label: 'Bouton' }, { type: 'SOCIAL', label: 'Réseaux' }, { type: 'DIVIDER', label: 'Ligne' }, { type: 'SPACER', label: 'Espace' },
  { type: 'ALERT', label: 'Alerte' }, { type: 'DOCUMENT', label: 'Document' },
];
// Offered only when editing a landing page. CREDENTIALS/OTP rely on TrackingService's serve-time
// ensureSubmittable/neuterFormActions, which only ever runs on a served page, never an e-mail (see their own
// comment in api/src/common/template-compiler/block-schema.ts). SSO's own fields are plain <a> links, not a
// form, but the 3-stacked-provider-buttons pattern itself is a login-page convention, not something a real
// sensitization e-mail would ever contain — kept here for that reason, not a technical one.
const LANDING_ONLY_ITEMS: { type: 'CREDENTIALS' | 'OTP' | 'SSO'; label: string }[] = [
  { type: 'CREDENTIALS', label: 'Identifiants' },
  { type: 'OTP', label: 'Code de vérification' },
  { type: 'SSO', label: 'Connexion via un fournisseur' },
];

export function BlockEditor({ value, onChange, storageId, primaryColor: primaryColorProp, kind = 'LANDING_PAGE', fillHeight = false }: { value: TemplateBlockDocument; onChange: (doc: TemplateBlockDocument) => void; storageId?: string; primaryColor?: string; kind?: 'EMAIL' | 'LANDING_PAGE'; /** Stretches to the height of its parent instead of sizing itself off the viewport — for a dedicated full-screen host page (see /page-templates/[templateId]/editor) rather than the usual embedded-in-a-form usage. */ fillHeight?: boolean }) {
  const { doc, set, undo, redo, canUndo, canRedo } = useHistory(value);
  const [selection, setSelection] = useState<Selection>(null);
  const [tab, setTab] = useState<'content' | 'settings'>('content');
  const [activeDrag, setActiveDrag] = useState<{ kind: 'palette' | 'block'; label: string } | null>(null);
  const [draftBanner, setDraftBanner] = useState<'none' | 'offered' | 'dismissed'>('none');
  const primaryColor = primaryColorProp ?? doc.designTokens.primaryColor;

  const docRef = useRef(doc);
  useEffect(() => { docRef.current = doc; }, [doc]);

  const valueRef = useRef(value);
  useEffect(() => {
    if (value !== valueRef.current) { valueRef.current = value; set(value); }
  }, [value, set]);

  // Marking valueRef as already-synced the moment we emit `doc`, not only when it later echoes back down as the
  // `value` prop, is what breaks an infinite render loop: every edit (e.g. a Réglages color change) updates `doc`,
  // which this effect sends to the parent via onChange, which stores it and passes it straight back down as
  // `value` — the SAME object. Without updating valueRef here too, the effect above still sees that echoed
  // `value` as "new" (valueRef still pointed at the pre-edit value) and calls set(value) again, which produces yet
  // another `doc` update, re-triggering this effect, forever ("Maximum update depth exceeded").
  useEffect(() => {
    valueRef.current = doc;
    onChange(doc);
  }, [doc, onChange]);

  // Local draft recovery: offered once, on mount, only if a newer local draft exists than what was
  // actually loaded (e.g. the tab crashed or was closed before the "Enregistrer" button was ever
  // clicked) — never overwrites anything automatically, purely an opt-in "Restaurer ?" prompt.
  useEffect(() => {
    if (!storageId) return;
    const draft = loadDraft(storageId);
    if (draft && JSON.stringify(draft) !== JSON.stringify(valueRef.current)) setDraftBanner('offered');
  }, [storageId]);

  useEffect(() => {
    if (!storageId) return;
    const t = setTimeout(() => saveDraft(storageId, doc), 600);
    return () => clearTimeout(t);
  }, [doc, storageId]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const addTop = useCallback((block: TemplateBlock, atIndex?: number) => {
    const blocks = [...docRef.current.blocks];
    blocks.splice(atIndex === undefined ? blocks.length : atIndex, 0, block);
    set({ ...docRef.current, blocks });
  }, [set]);

  const removeTop = useCallback((id: string) => { set({ ...docRef.current, blocks: docRef.current.blocks.filter((b) => b.id !== id) }); setSelection((s) => (s?.topId === id ? null : s)); }, [set]);

  const removeSelection = useCallback(() => {
    const sel = selection;
    if (!sel) return;
    if (sel.columnIndex === undefined) { removeTop(sel.topId); return; }
    const top = findTop(docRef.current, sel.topId);
    if (!top || top.type !== 'COLUMNS') return;
    const columns = top.props.columns.map((c, i) => (i === sel.columnIndex ? c.filter((l) => l.id !== sel.leafId) : c));
    set({ ...docRef.current, blocks: docRef.current.blocks.map((b) => (b.id === sel.topId ? { ...top, props: { ...top.props, columns } } : b)) });
    setSelection(null);
  }, [selection, set, removeTop]);

  const duplicateSelection = useCallback(() => {
    const sel = selection;
    if (!sel) return;
    if (sel.columnIndex === undefined) {
      const top = findTop(docRef.current, sel.topId);
      if (!top) return;
      const copy = cloneWithNewIds(top);
      const idx = docRef.current.blocks.findIndex((b) => b.id === sel.topId);
      const blocks = [...docRef.current.blocks];
      blocks.splice(idx + 1, 0, copy);
      set({ ...docRef.current, blocks });
      setSelection({ topId: copy.id });
      return;
    }
    const top = findTop(docRef.current, sel.topId);
    if (!top || top.type !== 'COLUMNS') return;
    const col = top.props.columns[sel.columnIndex];
    const leaf = col.find((l) => l.id === sel.leafId);
    if (!leaf) return;
    const copy = { ...leaf, id: newBlockId() };
    const idx = col.findIndex((l) => l.id === sel.leafId);
    const nextCol = [...col];
    nextCol.splice(idx + 1, 0, copy);
    const columns = top.props.columns.map((c, i) => (i === sel.columnIndex ? nextCol : c));
    set({ ...docRef.current, blocks: docRef.current.blocks.map((b) => (b.id === sel.topId ? { ...top, props: { ...top.props, columns } } : b)) });
    setSelection({ topId: sel.topId, columnIndex: sel.columnIndex, leafId: copy.id });
  }, [selection, set]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
      const meta = e.metaKey || e.ctrlKey;
      if (meta && e.key.toLowerCase() === 'z' && e.shiftKey) { e.preventDefault(); redo(); return; }
      if (meta && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
      if (typing) return;
      if (meta && e.key.toLowerCase() === 'd' && selection) { e.preventDefault(); duplicateSelection(); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selection) { e.preventDefault(); removeSelection(); return; }
      if (e.key === 'Escape') setSelection(null);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, selection, duplicateSelection, removeSelection]);

  // useCallback (not a plain function) specifically so it stays current with `primaryColor` — this
  // is read inside onDragEnd below, which is itself memoized and would otherwise close over a
  // stale primaryColor from whenever it was first created (primaryColor changes when the "Réglages"
  // tab's primary color token is edited).
  const blockFromPaletteId = useCallback((id: PaletteDragId): TemplateBlock => {
    if (id === 'palette:COLUMNS-2') return createColumnsBlock(2);
    if (id === 'palette:COLUMNS-3') return createColumnsBlock(3);
    return createLeafBlock(id.slice('palette:'.length) as (typeof LEAF_BLOCK_TYPES)[number], primaryColor);
  }, [primaryColor]);

  const onDragStart = useCallback((e: DragStartEvent) => {
    const id = String(e.active.id);
    if (id.startsWith('palette:')) {
      const kind = id.slice('palette:'.length);
      setActiveDrag({ kind: 'palette', label: kind.startsWith('COLUMNS') ? `Colonnes (${kind.endsWith('3') ? 3 : 2})` : BLOCK_LABELS[kind as TemplateBlock['type']] });
    } else {
      const block = findTop(docRef.current, id);
      setActiveDrag(block ? { kind: 'block', label: BLOCK_LABELS[block.type] } : null);
    }
  }, []);

  const onDragEnd = useCallback((e: DragEndEvent) => {
    setActiveDrag(null);
    const { active, over } = e;
    if (!over) return;
    const activeId = String(active.id);

    if (activeId.startsWith('palette:')) {
      const newBlock = blockFromPaletteId(activeId as PaletteDragId);
      const overId = String(over.id);
      const insertIndex = overId === 'canvas-end' ? docRef.current.blocks.length : docRef.current.blocks.findIndex((b) => b.id === overId);
      addTop(newBlock, insertIndex === -1 ? undefined : insertIndex);
      setSelection({ topId: newBlock.id });
      return;
    }

    if (active.id === over.id) return;
    const oldIndex = docRef.current.blocks.findIndex((b) => b.id === active.id);
    const newIndex = docRef.current.blocks.findIndex((b) => b.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    set({ ...docRef.current, blocks: arrayMove(docRef.current.blocks, oldIndex, newIndex) });
  }, [addTop, set, blockFromPaletteId]);

  const selectedBlock = useMemo(() => getSelectedBlock(doc, selection), [doc, selection]);

  const updateSelected = useCallback((mutated: LeafBlock) => {
    if (!selection) return;
    if (selection.columnIndex === undefined) {
      set({ ...docRef.current, blocks: docRef.current.blocks.map((b) => (b.id === selection.topId ? mutated : b)) }, { coalesce: true });
    } else {
      const top = findTop(docRef.current, selection.topId);
      if (!top || top.type !== 'COLUMNS') return;
      const columns = top.props.columns.map((c, i) => (i === selection.columnIndex ? c.map((leaf) => (leaf.id === selection.leafId ? mutated : leaf)) : c));
      set({ ...docRef.current, blocks: docRef.current.blocks.map((b) => (b.id === selection.topId ? { ...top, props: { ...top.props, columns } } : b)) }, { coalesce: true });
    }
  }, [selection, set]);

  const patchSelectedLeafText = useCallback((patch: Record<string, unknown>) => {
    if (!selectedBlock || selectedBlock.type === 'COLUMNS') return;
    updateSelected({ ...selectedBlock, props: { ...selectedBlock.props, ...patch } } as LeafBlock);
  }, [selectedBlock, updateSelected]);

  const moveLeaf = useCallback((topId: string, columnIndex: number, leafId: string, dir: -1 | 1) => {
    const top = findTop(docRef.current, topId);
    if (!top || top.type !== 'COLUMNS') return;
    const col = top.props.columns[columnIndex];
    const idx = col.findIndex((l) => l.id === leafId);
    const swapWith = idx + dir;
    if (swapWith < 0 || swapWith >= col.length) return;
    const nextCol = [...col];
    [nextCol[idx], nextCol[swapWith]] = [nextCol[swapWith], nextCol[idx]];
    const columns = top.props.columns.map((c, i) => (i === columnIndex ? nextCol : c));
    set({ ...docRef.current, blocks: docRef.current.blocks.map((b) => (b.id === topId ? { ...top, props: { ...top.props, columns } } : b)) });
  }, [set]);

  const removeLeaf = useCallback((topId: string, columnIndex: number, leafId: string) => {
    const top = findTop(docRef.current, topId);
    if (!top || top.type !== 'COLUMNS') return;
    const columns = top.props.columns.map((c, i) => (i === columnIndex ? c.filter((l) => l.id !== leafId) : c));
    set({ ...docRef.current, blocks: docRef.current.blocks.map((b) => (b.id === topId ? { ...top, props: { ...top.props, columns } } : b)) });
    setSelection((s) => (s?.leafId === leafId ? null : s));
  }, [set]);

  const setDesignTokens = useCallback((tokens: DesignTokens) => set({ ...docRef.current, designTokens: tokens }), [set]);

  // A preset's blocks are appended as several independent top-level blocks (never wrapped into one
  // container), so each stays individually selectable/movable/deletable afterwards — one history
  // step regardless of how many blocks the preset contains, so a single Ctrl+Z removes the whole
  // section, not just its last piece.
  const insertPreset = useCallback((build: (primary: string) => TemplateBlock[]) => {
    const blocks = build(primaryColor);
    set({ ...docRef.current, blocks: [...docRef.current.blocks, ...blocks] });
  }, [primaryColor, set]);

  const restoreDraft = useCallback(() => {
    if (!storageId) return;
    const draft = loadDraft(storageId);
    if (draft) set(draft);
    setDraftBanner('dismissed');
  }, [set, storageId]);

  const columnMaxHeight = fillHeight ? 'lg:max-h-full' : 'lg:max-h-[78vh]';

  return (
    <div className={fillHeight ? 'flex h-full flex-col space-y-2' : 'space-y-2'}>
      {draftBanner === 'offered' && (
        <div className="flex shrink-0 items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <span>Une version modifiée non enregistrée a été trouvée sur cet appareil.</span>
          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={restoreDraft} className="rounded-md bg-amber-600 px-2.5 py-1 font-semibold text-white">Restaurer</button>
            <button type="button" onClick={() => setDraftBanner('dismissed')} className="rounded-md border border-amber-300 px-2.5 py-1 font-semibold text-amber-700">Ignorer</button>
          </div>
        </div>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={onDragStart} onDragEnd={onDragEnd}>
        <div className={`grid grid-cols-1 gap-0 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 lg:grid-cols-[230px_minmax(0,1fr)_300px] min-[1500px]:grid-cols-[260px_minmax(0,1fr)_360px] ${fillHeight ? 'flex-1 min-h-0' : ''}`} style={fillHeight ? undefined : { minHeight: 'max(680px, 78vh)' }}>
          {/* --- Palette --- */}
          <div className={`overflow-y-auto border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800 p-3 ${columnMaxHeight} lg:border-b-0 lg:border-r`}>
            <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">Blocs</p>
            <div className="grid grid-cols-2 gap-1.5">
              {(kind === 'LANDING_PAGE' ? [...PALETTE_ICON_LABELS, ...LANDING_ONLY_ITEMS] : PALETTE_ICON_LABELS).map(({ type, label }) => (
                <DraggablePaletteItem key={type} id={`palette:${type}`} label={label} icon={BLOCK_ICONS[type]} onQuickAdd={() => { const b = createLeafBlock(type, primaryColor); addTop(b); setSelection({ topId: b.id }); }} />
              ))}
              <DraggablePaletteItem id="palette:COLUMNS-2" label="2 col." icon={Rows} onQuickAdd={() => { const b = createColumnsBlock(2); addTop(b); setSelection({ topId: b.id }); }} />
              <DraggablePaletteItem id="palette:COLUMNS-3" label="3 col." icon={ColumnsIcon} onQuickAdd={() => { const b = createColumnsBlock(3); addTop(b); setSelection({ topId: b.id }); }} />
            </div>

            <p className="mb-2 mt-5 px-1 text-[11px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">Sections prêtes</p>
            <div className="space-y-1.5">
              {SECTION_PRESETS.map((preset) => (
                <button key={preset.id} type="button" onClick={() => insertPreset(preset.build)} title={preset.description} className="flex w-full items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-2 text-left text-[10px] font-medium text-slate-600 dark:text-slate-400 hover:border-violet-300 hover:text-violet-600">
                  <LayoutTemplate size={14} className="shrink-0" />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* --- Canvas --- */}
          <div
            className={`overflow-y-auto p-4 ${columnMaxHeight} xl:p-8`}
            style={{
              backgroundColor: doc.designTokens.backgroundColor,
              backgroundImage: doc.designTokens.backgroundImage ? `url(${doc.designTokens.backgroundImage})` : undefined,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              // Mirrors renderBlocksToLandingHtml's own verticalAlign handling — a reasonable approximation within
              // the editor's own bounded, scrollable canvas (there is no true 100vh here to center against, unlike
              // the real served page), still enough to preview "Haut" vs "Centré" accurately relative to each other.
              display: kind === 'LANDING_PAGE' && doc.designTokens.verticalAlign === 'center' ? 'flex' : undefined,
              alignItems: kind === 'LANDING_PAGE' && doc.designTokens.verticalAlign === 'center' ? 'center' : undefined,
              minHeight: kind === 'LANDING_PAGE' && doc.designTokens.verticalAlign === 'center' ? '100%' : undefined,
            }}
            onClick={() => setSelection(null)}
          >
            <div
              className="mx-auto space-y-3 rounded-xl p-4 shadow-sm"
              // fontFamily here, not per block: every block's own real server-side render (blocks-renderer.ts)
              // already applies it per-element, but this canvas preview never did at all — font-family IS an
              // inherited CSS property, so setting it once on the block tree's own root propagates to every
              // heading/paragraph/span automatically. The few real <input>/<textarea>/<button> elements in the
              // canvas (form controls are the one well-known exception to CSS inheritance) still need their own
              // explicit `fontFamily: 'inherit'`, which LeafPreview below sets individually where relevant.
              style={{ maxWidth: doc.designTokens.contentWidth, width: '100%', backgroundColor: doc.designTokens.cardBackgroundColor ?? undefined, padding: doc.designTokens.cardBackgroundColor ? 32 : undefined, fontFamily: doc.designTokens.fontFamily }}
              onClick={(e) => e.stopPropagation()}
            >
              <SortableContext items={doc.blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
                {doc.blocks.map((block) => (
                  <SortableTopBlock key={block.id} block={block} selected={selection?.topId === block.id && selection.columnIndex === undefined} isColumnsSelected={selection?.topId === block.id && selection.columnIndex !== undefined} onSelect={() => { setSelection({ topId: block.id }); setTab('content'); }}>
                    {block.type === 'COLUMNS' ? (
                      <div>
                        {(selection?.topId === block.id && selection.columnIndex === undefined) && <ColumnRatioPicker block={block} onChange={(widths) => updateSelected({ ...block, props: { ...block.props, widths } } as unknown as LeafBlock)} />}
                        <div className="flex" style={{ gap: block.props.gap }}>
                          {block.props.columns.map((col, ci) => (
                            <div key={ci} style={{ flex: `1 1 ${block.props.widths[ci]}%` }} className="min-w-0 space-y-2 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-2">
                              {col.map((leaf) => (
                                <LeafRow
                                  key={leaf.id}
                                  block={leaf}
                                  selected={selection?.topId === block.id && selection.columnIndex === ci && selection.leafId === leaf.id}
                                  onSelect={() => { setSelection({ topId: block.id, columnIndex: ci, leafId: leaf.id }); setTab('content'); }}
                                  onPatch={(patch) => { const columns = block.props.columns.map((c, i) => (i === ci ? c.map((l) => (l.id === leaf.id ? ({ ...l, props: { ...l.props, ...patch } } as LeafBlock) : l)) : c)); set({ ...docRef.current, blocks: docRef.current.blocks.map((b) => (b.id === block.id ? { ...block, props: { ...block.props, columns } } : b)) }, { coalesce: true }); }}
                                  onRemove={() => removeLeaf(block.id, ci, leaf.id)}
                                  onMove={(dir) => moveLeaf(block.id, ci, leaf.id, dir)}
                                  canMoveUp={col.indexOf(leaf) > 0}
                                  canMoveDown={col.indexOf(leaf) < col.length - 1}
                                />
                              ))}
                              <button type="button" onClick={() => { const nb = createLeafBlock('TEXT', primaryColor); const columns = block.props.columns.map((c, i) => (i === ci ? [...c, nb] : c)); set({ ...docRef.current, blocks: docRef.current.blocks.map((b) => (b.id === block.id ? { ...block, props: { ...block.props, columns } } : b)) }); setSelection({ topId: block.id, columnIndex: ci, leafId: nb.id }); }} className="flex w-full items-center justify-center gap-1 rounded-md border border-dashed border-slate-300 dark:border-slate-700 py-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400 hover:border-violet-300 hover:text-violet-600">
                                <Plus size={11} />Bloc
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <LeafRow
                        block={block}
                        selected={selection?.topId === block.id}
                        onSelect={() => { setSelection({ topId: block.id }); setTab('content'); }}
                        onPatch={patchSelectedLeafText}
                        onRemove={() => removeTop(block.id)}
                        onMove={(dir) => { const idx = doc.blocks.findIndex((b) => b.id === block.id); const swap = idx + dir; if (swap < 0 || swap >= doc.blocks.length) return; set({ ...doc, blocks: arrayMove(doc.blocks, idx, swap) }); }}
                        canMoveUp={doc.blocks.indexOf(block) > 0}
                        canMoveDown={doc.blocks.indexOf(block) < doc.blocks.length - 1}
                      />
                    )}
                  </SortableTopBlock>
                ))}
              </SortableContext>
              <CanvasEndDropzone empty={doc.blocks.length === 0} />
            </div>
          </div>

          {/* --- Properties / toolbar --- */}
          <div className={`flex flex-col border-t border-slate-100 dark:border-slate-800 ${columnMaxHeight} lg:overflow-y-auto lg:border-l lg:border-t-0`}>
            <div className="flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 p-2.5">
              <button type="button" onClick={undo} disabled={!canUndo} title="Annuler (Ctrl+Z)" className="rounded-md p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"><Undo2 size={15} /></button>
              <button type="button" onClick={redo} disabled={!canRedo} title="Rétablir (Ctrl+Maj+Z)" className="rounded-md p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"><Redo2 size={15} /></button>
              <div className="ml-auto flex gap-1 rounded-lg border border-slate-200 dark:border-slate-800 p-0.5">
                <button type="button" onClick={() => setTab('content')} title="Propriétés du bloc" className={`rounded-md p-1.5 ${tab === 'content' ? 'bg-slate-900 text-white' : 'text-slate-400 dark:text-slate-500'}`}><Eye size={13} /></button>
                <button type="button" onClick={() => setTab('settings')} title="Réglages du template" className={`rounded-md p-1.5 ${tab === 'settings' ? 'bg-slate-900 text-white' : 'text-slate-400 dark:text-slate-500'}`}><Settings size={13} /></button>
              </div>
            </div>
            {tab === 'settings' ? (
              <SettingsPanel tokens={doc.designTokens} onChange={setDesignTokens} kind={kind} />
            ) : selectedBlock ? (
              <PropertiesPanel
                block={selectedBlock}
                onChange={(b) => { if (selectedBlock.type !== 'COLUMNS') updateSelected(b); }}
                onDelete={removeSelection}
                onDuplicate={duplicateSelection}
                kind={kind}
              />
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-xs text-slate-400 dark:text-slate-500">
                <Eye size={18} />Sélectionnez un bloc pour modifier ses propriétés
              </div>
            )}
          </div>
        </div>

        <DragOverlay>
          {activeDrag && (
            <div className="rounded-lg border border-violet-300 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-violet-700 shadow-lg">
              {activeDrag.kind === 'palette' ? `+ ${activeDrag.label}` : activeDrag.label}
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
