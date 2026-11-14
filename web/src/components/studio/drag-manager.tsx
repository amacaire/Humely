"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DropTarget } from '../../lib/studio/doc-ops';
import type { TemplateBlock } from '../../lib/template-blocks';

// One pointer-driven drag for the whole Studio: a block from the library onto the canvas, a block moved on the canvas, a row of
// the layers panel. Native HTML5 drag-and-drop cannot cross into the sandboxed preview frame and gives no control over the
// drop indicator, so this works from raw pointer events: the zones (canvas, layers) each answer "if the pointer is HERE, where
// would the block land, and where do I draw it?" and the manager draws the ghost and the indicator once, above everything.

export type DragPayload =
  | { kind: 'add'; label: string; probe: Pick<TemplateBlock, 'type'>; make: () => TemplateBlock | TemplateBlock[] }
  | { kind: 'move'; label: string; probe: Pick<TemplateBlock, 'type'>; id: string };

export type ClientIndicator = { x: number; y: number; w: number; h: number; kind: 'line' | 'slot' };
export type ZoneResult = { target: DropTarget; indicator: ClientIndicator } | null;
type Zone = (clientX: number, clientY: number, payload: DragPayload) => ZoneResult;

type Api = {
  start: (payload: DragPayload, event: React.PointerEvent) => void;
  registerZone: (id: string, zone: Zone) => () => void;
  /** The payload being dragged right now (null when idle): zones use it to show their drop affordances. */
  active: DragPayload | null;
};

const Ctx = createContext<Api | null>(null);
export const useDrag = () => {
  const api = useContext(Ctx);
  if (!api) throw new Error('useDrag must be used inside <DragProvider>.');
  return api;
};

const THRESHOLD = 5;

export function DragProvider({ onDrop, children }: { onDrop: (payload: DragPayload, target: DropTarget) => void; children: ReactNode }) {
  const zones = useRef(new Map<string, Zone>());
  const [active, setActive] = useState<DragPayload | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);
  const [hit, setHit] = useState<ZoneResult>(null);
  const onDropRef = useRef(onDrop);
  useEffect(() => { onDropRef.current = onDrop; }, [onDrop]);

  const registerZone = useCallback((id: string, zone: Zone) => { zones.current.set(id, zone); return () => { zones.current.delete(id); }; }, []);

  const start = useCallback((payload: DragPayload, event: React.PointerEvent) => {
    if (event.button !== 0) return;
    const origin = { x: event.clientX, y: event.clientY };
    let dragging = false;
    let last: ZoneResult = null;

    const resolve = (x: number, y: number): ZoneResult => {
      for (const zone of zones.current.values()) { const r = zone(x, y, payload); if (r) return r; }
      return null;
    };
    const move = (e: PointerEvent) => {
      if (!dragging) {
        if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) < THRESHOLD) return;
        dragging = true;
        setActive(payload);
        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'grabbing';
      }
      setGhost({ x: e.clientX, y: e.clientY });
      last = resolve(e.clientX, e.clientY);
      setHit(last);
    };
    const finish = (drop: boolean) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', key, true);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      if (dragging) {
        // The click that follows the release belongs to the drag, not to whatever is under the pointer.
        const swallow = (ev: MouseEvent) => { ev.stopPropagation(); ev.preventDefault(); };
        window.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', swallow, true), 0);
        if (drop && last) onDropRef.current(payload, last.target);
      }
      setActive(null); setGhost(null); setHit(null);
    };
    const up = () => finish(true);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); finish(false); } };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('keydown', key, true);
  }, []);

  const api = useMemo<Api>(() => ({ start, registerZone, active }), [start, registerZone, active]);

  return (
    <Ctx.Provider value={api}>
      {children}
      {active && ghost && (
        <div aria-hidden className="pointer-events-none fixed z-[200] rounded-lg border border-violet-300 bg-white px-3 py-1.5 text-xs font-semibold text-violet-700 shadow-xl dark:border-violet-500/40 dark:bg-slate-900 dark:text-violet-300" style={{ left: ghost.x + 14, top: ghost.y + 10 }}>{active.kind === 'add' ? '+ ' : ''}{active.label}</div>
      )}
      {active && hit && (
        hit.indicator.kind === 'line' ? (
          <div aria-hidden className="pointer-events-none fixed z-[199] rounded-full bg-violet-600 shadow-[0_0_0_3px_rgba(124,58,237,0.18)]" style={{ left: hit.indicator.x, top: hit.indicator.y, width: hit.indicator.w, height: hit.indicator.h }} />
        ) : (
          <div aria-hidden className="pointer-events-none fixed z-[199] flex items-center justify-center rounded-xl border-2 border-dashed border-violet-500 bg-violet-500/10 text-[11px] font-semibold text-violet-700" style={{ left: hit.indicator.x, top: hit.indicator.y, width: hit.indicator.w, height: hit.indicator.h }}>Déposer ici</div>
        )
      )}
    </Ctx.Provider>
  );
}
