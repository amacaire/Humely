"use client";

import { ArrowDown, ArrowUp, Copy, GripVertical, Trash2, TriangleAlert } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { findBlock, blockSummary, type DropTarget } from '../../lib/studio/doc-ops';
import { domId, resolveDrop, type Rects } from '../../lib/studio/drag';
import type { TemplateBlockDocument } from '../../lib/template-blocks';
import { IconButton } from './controls';
import { MAX_FRAME_WIDTH, MIN_FRAME_WIDTH, presetsFor, type DeviceId, type StudioKind } from './devices';
import { buildFrameDocument, type FrameMessage } from './bridge';
import { useDrag, type DragPayload } from './drag-manager';

export type CanvasKey = { key: string; ctrl: boolean; meta: boolean; shift: boolean; alt: boolean };

type Props = {
  kind: StudioKind;
  doc: TemplateBlockDocument;
  html: string | null;
  renderError: string | null;
  mode: 'edit' | 'test';
  device: DeviceId;
  frameWidth: number;
  onFrameWidth: (width: number) => void;
  fit: boolean;
  selectedId: string | null;
  hiddenIds: ReadonlySet<string>;
  onSelect: (id: string | null) => void;
  onEditRequest: (id: string) => void;
  onActivate: (id: string | null) => void;
  onKey: (key: CanvasKey) => void;
  onOverflow: (px: number) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onNudge: (direction: -1 | 1) => void;
  canNudge: { up: boolean; down: boolean };
  /** When the page has no block at all: what the empty canvas offers. */
  emptyHint?: React.ReactNode;
  /** An e-mail has no viewport of its own: the page colour fills the whole frame, as a mail client's reading pane would. */
  pageBackground?: string;
};

const FRAME_SRCDOC = buildFrameDocument();

/**
 * The preview frame and everything drawn over it. The page inside the frame is the server's real render at the device's real
 * width — so media queries, stacking and "hide on mobile" are the recipient's, not an approximation. Selection, hover and
 * drop indicators are drawn HERE, from the rectangles the frame reports, so nothing is injected into the previewed page itself.
 */
function CanvasImpl({ kind, doc, html, renderError, mode, device, frameWidth, onFrameWidth, fit, selectedId, hiddenIds, onSelect, onEditRequest, onActivate, onKey, onOverflow, onDuplicate, onDelete, onNudge, canNudge, emptyHint, pageBackground }: Props) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [rects, setRects] = useState<Rects>({});
  const [scrollTop, setScrollTop] = useState(0);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const { registerZone, start, active } = useDrag();

  // A tablet or a phone has a real screen height, so the frame keeps it. A desktop browser window has no fixed height: its frame
  // takes the room the stage has (never less than a laptop's 560 px), so the page is as large as it can be while editing.
  const presets = presetsFor(kind);
  const deviceHeight = presets[device].height;
  // Less margin around the page on a small screen: every pixel there is the message's own.
  const gutter = stage.w > 0 && stage.w < 600 ? 24 : 48;
  // A frame as wide as the stage is the phone in the person's hand: it takes the room there is, like a computer window, instead of a fixed phone height that would shrink it.
  const phoneOwn = device === 'mobile' && stage.w > 0 && frameWidth >= stage.w - 48;
  const fillsStage = (device === 'desktop' || phoneOwn) && fit && stage.w > 0;
  // Fit: shrink to the stage so the whole device is visible; otherwise 100% (the stage scrolls).
  const scale = fit && stage.w > 0 ? Math.min(1, (stage.w - gutter) / frameWidth, fillsStage ? Infinity : (stage.h - 72) / deviceHeight) : 1;
  // Rounded DOWN: a fraction of a pixel too tall is what used to make a scrollbar appear, which narrows the stage, which changes
  // the scale, which changes this height again: an endless resize loop. In fit mode the stage never scrolls (see its class below).
  const frameHeight = fillsStage ? Math.max(560, Math.floor((stage.h - 72) / scale)) : deviceHeight;
  const scaleRef = useRef(scale);
  const scrollRef = useRef(scrollTop);
  const rectsRef = useRef(rects);
  const docRef = useRef(doc);
  useEffect(() => { scaleRef.current = scale; scrollRef.current = scrollTop; rectsRef.current = rects; docRef.current = doc; });

  // domId → block id (the frame only knows element ids).
  const idByDom = useMemo(() => {
    const map = new Map<string, string>();
    const visit = (id: string) => map.set(domId(id), id);
    for (const top of doc.blocks) { visit(top.id); if (top.type === 'COLUMNS') top.props.columns.forEach((col) => col.forEach((leaf) => visit(leaf.id))); }
    return map;
  }, [doc]);
  const idByDomRef = useRef(idByDom);
  useEffect(() => { idByDomRef.current = idByDom; });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setStage({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const send = useCallback((message: Record<string, unknown>) => { iframeRef.current?.contentWindow?.postMessage({ studio: true, ...message }, '*'); }, []);

  // Frame → editor.
  useEffect(() => {
    const onMessage = (event: MessageEvent<FrameMessage>) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const m = event.data;
      if (!m || m.studio !== true) return;
      switch (m.type) {
        case 'ready': setReady(true); break;
        case 'rects': setRects(m.rects); setScrollTop(m.scrollTop); onOverflow(m.overflowX); break;
        case 'scroll': setScrollTop(m.top); break;
        case 'select': onSelect(m.id ? (idByDomRef.current.get(m.id) ?? null) : null); break;
        case 'hover': setHoverId(m.id ? (idByDomRef.current.get(m.id) ?? null) : null); break;
        case 'edit': { const id = idByDomRef.current.get(m.id); if (id) onEditRequest(id); break; }
        case 'activate': onActivate(m.id ? (idByDomRef.current.get(m.id) ?? null) : null); break;
        case 'key': onKey({ key: m.key, ctrl: m.ctrl, meta: m.meta, shift: m.shift, alt: m.alt }); break;
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onSelect, onEditRequest, onActivate, onKey, onOverflow]);

  // Editor → frame. The page body is replaced in place (no reload), so scroll and focus survive every edit.
  const hiddenDom = useMemo(() => [...hiddenIds].map(domId), [hiddenIds]);
  useEffect(() => { if (ready && html !== null) send({ type: 'render', html, mode, hidden: hiddenDom, background: pageBackground }); }, [ready, html, send]); // eslint-disable-line react-hooks/exhaustive-deps -- mode/hidden changes go through the lighter 'state' message below
  useEffect(() => { if (ready && html !== null) send({ type: 'state', mode, hidden: hiddenDom, background: pageBackground }); }, [ready, mode, hiddenDom, pageBackground, send]); // eslint-disable-line react-hooks/exhaustive-deps
  // A different device width changes the layout: ask for fresh measurements.
  useEffect(() => { if (ready) send({ type: 'state', mode, hidden: hiddenDom }); }, [frameWidth, device]); // eslint-disable-line react-hooks/exhaustive-deps

  // Drop zone: client pointer → frame coordinates → the drop geometry.
  useEffect(() => registerZone('canvas', (cx, cy, payload: DragPayload) => {
    const frame = frameRef.current?.getBoundingClientRect();
    if (!frame || cx < frame.left || cx > frame.right || cy < frame.top || cy > frame.bottom) return null;
    const s = scaleRef.current;
    const x = (cx - frame.left) / s;
    const y = (cy - frame.top) / s + scrollRef.current;
    const resolved = resolveDrop(docRef.current, rectsRef.current, x, y, payload.probe, payload.kind === 'move' ? payload.id : undefined);
    if (!resolved) return null;
    const i = resolved.indicator;
    return { target: resolved.target as DropTarget, indicator: { x: frame.left + i.x * s, y: frame.top + (i.y - scrollRef.current) * s, w: i.w * s, h: Math.max(3, i.h * s), kind: i.kind } };
  }), [registerZone]);

  // Width handle.
  const onHandleDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = frameWidth;
    const move = (ev: PointerEvent) => onFrameWidth(Math.round(Math.min(MAX_FRAME_WIDTH, Math.max(MIN_FRAME_WIDTH, startW + (ev.clientX - startX) / scaleRef.current))));
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // Overlay geometry (unscaled px inside the scaled wrapper).
  const box = (id: string | null) => {
    if (!id) return null;
    const r = rects[domId(id)];
    if (!r || hiddenIds.has(id)) return null;
    return { x: r[0] * scale, y: (r[1] - scrollTop) * scale, w: r[2] * scale, h: r[3] * scale };
  };
  const sel = mode === 'edit' ? box(selectedId) : null;
  const hov = mode === 'edit' && hoverId !== selectedId ? box(hoverId) : null;
  const selected = selectedId ? findBlock(doc, selectedId) : null;
  const wrapperW = frameWidth * scale;
  const wrapperH = frameHeight * scale;
  const toolbarAbove = sel ? sel.y >= 34 : false;

  return (
    <div ref={stageRef} className={`relative min-h-0 flex-1 ${fit ? 'overflow-hidden' : 'overflow-auto'} bg-[radial-gradient(circle_at_1px_1px,rgba(100,116,139,0.18)_1px,transparent_0)] [background-size:18px_18px] bg-slate-100 dark:bg-slate-950 dark:[background-image:radial-gradient(circle_at_1px_1px,rgba(148,163,184,0.12)_1px,transparent_0)]`}>
      <div className="mx-auto flex min-h-full w-fit flex-col items-center px-3 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-5">
        {/* The device and its width are in the bar above; only a reduction needs saying, because it changes how big everything looks. */}
        <p className={`mb-2 h-4 text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400 ${scale < 1 ? '' : 'invisible'}`} aria-hidden={scale >= 1}>Aperçu réduit à {Math.round(scale * 100)} % ({frameWidth} px)</p>

        <div className="relative" style={{ width: wrapperW + 10, height: wrapperH }}>
          <div ref={frameRef} className="absolute left-0 top-0 overflow-hidden rounded-xl bg-white shadow-[0_8px_30px_rgba(15,23,42,0.14)] ring-1 ring-slate-300/70 dark:ring-slate-700" style={{ width: wrapperW, height: wrapperH }}>
            <iframe
              ref={iframeRef}
              title="Aperçu de la page"
              sandbox="allow-scripts"
              srcDoc={FRAME_SRCDOC}
              className="block origin-top-left border-0"
              style={{ width: frameWidth, height: frameHeight, transform: `scale(${scale})` }}
            />
            {html === null && !renderError && <div aria-hidden className="absolute inset-0 animate-pulse bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />}

            {/* While a drag is in progress the frame would swallow the pointer: this layer keeps every event in the editor. */}
            {active && <div className="absolute inset-0 z-20" />}

            {doc.blocks.length === 0 && html !== null && emptyHint && <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-8">{emptyHint}</div>}

            {mode === 'edit' && hov && <div aria-hidden className="pointer-events-none absolute z-10 rounded-sm outline outline-1 outline-violet-400/70" style={{ left: hov.x, top: hov.y, width: hov.w, height: hov.h }} />}
            {sel && (
              <div aria-hidden className="pointer-events-none absolute z-10 rounded-sm outline outline-2 outline-violet-600" style={{ left: sel.x, top: sel.y, width: sel.w, height: sel.h }} />
            )}
          </div>

          {/* The block's toolbar lives OUTSIDE the clipped frame so it is never cut off at the top or the edge. */}
          {sel && selected && !active && (
            <div className="absolute z-30 flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5 shadow-lg dark:border-slate-700 dark:bg-slate-900" style={{ left: Math.max(0, Math.min(sel.x, wrapperW - 220)), top: toolbarAbove ? sel.y - 38 : Math.max(2, sel.y + 4) }}>
              <button type="button" aria-label="Déplacer le bloc" title="Glisser pour déplacer" onPointerDown={(e) => start({ kind: 'move', id: selected.block.id, probe: selected.block, label: blockSummary(selected.block) }, e)} className="flex h-8 w-7 cursor-grab touch-none items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 active:cursor-grabbing dark:text-slate-400 dark:hover:bg-slate-800"><GripVertical size={15} aria-hidden /></button>
              <span className="max-w-[9rem] truncate px-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">{blockSummary(selected.block).split(' · ')[0]}</span>
              <IconButton label="Monter" shortcut="Alt+↑" onClick={() => onNudge(-1)} disabled={!canNudge.up}><ArrowUp size={14} aria-hidden /></IconButton>
              <IconButton label="Descendre" shortcut="Alt+↓" onClick={() => onNudge(1)} disabled={!canNudge.down}><ArrowDown size={14} aria-hidden /></IconButton>
              <IconButton label="Dupliquer" shortcut="Ctrl+D" onClick={onDuplicate}><Copy size={14} aria-hidden /></IconButton>
              <IconButton label="Supprimer" shortcut="Suppr" onClick={onDelete} danger><Trash2 size={14} aria-hidden /></IconButton>
            </div>
          )}

          {mode === 'edit' && (
            <div role="separator" aria-orientation="vertical" aria-label="Ajuster la largeur de l’aperçu" onPointerDown={onHandleDown} className="absolute right-0 top-1/2 flex h-16 w-3 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center rounded-full bg-slate-300/70 hover:bg-violet-400 dark:bg-slate-700">
              <span aria-hidden className="h-6 w-0.5 rounded-full bg-white/80" />
            </div>
          )}
        </div>

        {renderError && (
          <p role="status" className="mt-3 flex max-w-lg items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200"><TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" /><span>Aperçu non actualisé : {renderError}</span></p>
        )}
      </div>
    </div>
  );
}

export const Canvas = memo(CanvasImpl);
