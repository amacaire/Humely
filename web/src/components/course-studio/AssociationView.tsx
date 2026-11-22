"use client";

import { CheckCircle2, Link2, RotateCcw, XCircle } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AssociationItem } from '../../lib/course-content';
import { shuffledBySeed } from '../../lib/course-flow';

type Line = { id: string; d: string; state: 'pending' | 'right' | 'wrong' };

/** The right column in another order than the pairs were written in (a fixed order per exercise, never reshuffled under the cursor). */
function rightOrder(item: AssociationItem): AssociationItem['pairs'] {
  const shuffled = shuffledBySeed(item.pairs, item.id);
  // Never hand the answer over: if the shuffle happened to keep the written order, shift it by one.
  const same = shuffled.every((pair, i) => pair.id === item.pairs[i]?.id);
  return same && shuffled.length > 1 ? [...shuffled.slice(1), shuffled[0]] : shuffled;
}

const LINE_COLOR = { pending: '#7c3aed', right: '#059669', wrong: '#e11d48' } as const;

/**
 * The learner's side of « éléments à relier »: pick an element on the left, then the one it goes with on the right, and a line joins them.
 * Everything is checked here, in the browser (practice with feedback, like the other exercises): nothing is sent, `onSolved` only unlocks
 * « Suivant ». A wrong link can be changed and checked again; after two misses the solution can be shown, so nobody is stuck on it.
 */
export function AssociationView({ item, onSolved, player = false }: { item: AssociationItem; onSolved?: () => void; player?: boolean }) {
  const [links, setLinks] = useState<Record<string, string>>({}); // left pair id → right pair id
  const [active, setActive] = useState<string | null>(null);
  const [checked, setChecked] = useState<Record<string, boolean> | null>(null);
  const [misses, setMisses] = useState(0);
  const [solved, setSolved] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);

  const right = useMemo(() => rightOrder(item), [item]);
  const boardRef = useRef<HTMLDivElement>(null);
  const leftRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const rightRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const total = item.pairs.length;
  const linkedCount = Object.keys(links).length;
  const rightText = (id: string) => item.pairs.find((pair) => pair.id === id)?.right ?? '';
  const leftOfRight = (rightId: string) => Object.keys(links).find((leftId) => links[leftId] === rightId);

  // Where each line goes is measured from the real buttons (their height depends on their text and on the screen), after every change and resize.
  const measure = useCallback(() => {
    const board = boardRef.current;
    if (!board) return;
    const box = board.getBoundingClientRect();
    const next: Line[] = [];
    for (const [leftId, rightId] of Object.entries(links)) {
      const from = leftRefs.current[leftId]?.getBoundingClientRect();
      const to = rightRefs.current[rightId]?.getBoundingClientRect();
      if (!from || !to) continue;
      const x1 = from.right - box.left;
      const y1 = from.top + from.height / 2 - box.top;
      const x2 = to.left - box.left;
      const y2 = to.top + to.height / 2 - box.top;
      const mid = (x1 + x2) / 2;
      next.push({ id: leftId, d: `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`, state: checked ? (checked[leftId] ? 'right' : 'wrong') : 'pending' });
    }
    setLines(next);
  }, [links, checked]);

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    let frame = 0;
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
    const observer = new ResizeObserver(schedule);
    observer.observe(board);
    schedule();
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [measure]);

  const change = (next: Record<string, string>) => { setLinks(next); setChecked(null); };

  const pickLeft = (leftId: string) => { if (!solved) setActive((current) => (current === leftId ? null : leftId)); };
  const pickRight = (rightId: string) => {
    if (solved) return;
    if (active) {
      const next = { ...links };
      for (const leftId of Object.keys(next)) if (next[leftId] === rightId) delete next[leftId];
      next[active] = rightId;
      change(next);
      // On to the next element still alone, so a whole exercise is done with a tap on each side in turn.
      const order = item.pairs.map((pair) => pair.id);
      const following = [...order.slice(order.indexOf(active) + 1), ...order.slice(0, order.indexOf(active))].find((id) => !next[id]);
      setActive(following ?? null);
      return;
    }
    const owner = leftOfRight(rightId);
    if (owner) { const next = { ...links }; delete next[owner]; change(next); setActive(owner); }
  };

  const check = () => {
    const result = Object.fromEntries(item.pairs.map((pair) => [pair.id, links[pair.id] === pair.id]));
    setChecked(result);
    setActive(null);
    if (Object.values(result).every(Boolean)) { setSolved(true); onSolved?.(); } else setMisses((n) => n + 1);
  };
  const showSolution = () => {
    setLinks(Object.fromEntries(item.pairs.map((pair) => [pair.id, pair.id])));
    setChecked(Object.fromEntries(item.pairs.map((pair) => [pair.id, true])));
    setActive(null);
    setRevealed(true);
    setSolved(true);
    onSolved?.();
  };
  const reset = () => { change({}); setActive(null); setMisses(0); };

  const wrongCount = checked ? Object.values(checked).filter((ok) => !ok).length : 0;
  const cell = (state: 'idle' | 'active' | 'linked' | 'right' | 'wrong') => ({
    idle: 'border-slate-200 bg-white hover:border-violet-300 hover:bg-violet-50/40 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-violet-500',
    active: 'border-violet-500 bg-violet-50 ring-4 ring-violet-100 dark:border-violet-400 dark:bg-violet-500/15 dark:ring-violet-500/20',
    linked: 'border-violet-300 bg-violet-50/50 dark:border-violet-500/60 dark:bg-violet-500/10',
    right: 'border-emerald-500 bg-emerald-50 dark:border-emerald-500/70 dark:bg-emerald-500/10',
    wrong: 'border-rose-400 bg-rose-50 dark:border-rose-400/70 dark:bg-rose-500/10',
  })[state];
  const stateOf = (leftId: string | undefined): 'idle' | 'active' | 'linked' | 'right' | 'wrong' => {
    if (!leftId) return 'idle';
    if (checked && links[leftId]) return checked[leftId] ? 'right' : 'wrong';
    return links[leftId] ? 'linked' : 'idle';
  };
  const text = player ? 'text-base leading-6' : 'text-[15px] leading-6';

  return (
    <div className="space-y-6">
      <div>
        <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"><Link2 size={12} aria-hidden />Éléments à relier</span>
        {item.title && <h2 className={`font-bold leading-tight text-slate-950 dark:text-slate-100 ${player ? 'text-2xl sm:text-3xl' : 'text-xl'}`}>{item.title}</h2>}
        {item.instruction && <p className={`mt-2 whitespace-pre-line text-slate-700 dark:text-slate-300 ${player ? 'text-lg leading-8' : 'text-[15px] leading-7'}`}>{item.instruction}</p>}
        {!solved && <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Touchez un élément de gauche, puis celui de droite qui lui correspond. Touchez un élément de droite déjà relié pour défaire la liaison.</p>}
      </div>

      <div ref={boardRef} className="relative grid grid-cols-2 gap-x-10 gap-y-3 sm:gap-x-24">
        <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
          {lines.map((line) => <path key={line.id} d={line.d} fill="none" stroke={LINE_COLOR[line.state]} strokeWidth={2.5} strokeLinecap="round" />)}
        </svg>
        <ul className="contents">
          {item.pairs.map((pair) => {
            const isActive = active === pair.id;
            const target = links[pair.id];
            return (
              <li key={`l-${pair.id}`} className="contents">
                <button
                  type="button"
                  ref={(el) => { leftRefs.current[pair.id] = el; }}
                  onClick={() => pickLeft(pair.id)}
                  aria-pressed={isActive}
                  disabled={solved}
                  className={`relative z-10 flex min-h-14 items-center rounded-xl border-2 px-3.5 py-2.5 text-left font-medium text-slate-900 outline-none transition-colors focus-visible:ring-4 focus-visible:ring-violet-300 motion-reduce:transition-none dark:text-slate-100 ${text} ${cell(isActive ? 'active' : stateOf(pair.id))}`}
                  style={{ gridColumn: 1 }}
                >
                  <span className="min-w-0 flex-1">{pair.left}</span>
                  {target && <span className="sr-only"> — relié à : {rightText(target)}</span>}
                  <span aria-hidden className="absolute -right-[7px] top-1/2 size-3 -translate-y-1/2 rounded-full border-2 border-violet-400 bg-white dark:bg-slate-900" />
                </button>
              </li>
            );
          })}
        </ul>
        {right.map((pair, row) => {
          const owner = leftOfRight(pair.id);
          return (
            <button
              key={`r-${pair.id}`}
              type="button"
              ref={(el) => { rightRefs.current[pair.id] = el; }}
              onClick={() => pickRight(pair.id)}
              disabled={solved}
              style={{ gridColumn: 2, gridRow: row + 1 }}
              className={`relative z-10 flex min-h-14 items-center rounded-xl border-2 px-3.5 py-2.5 text-left font-medium text-slate-900 outline-none transition-colors focus-visible:ring-4 focus-visible:ring-violet-300 motion-reduce:transition-none dark:text-slate-100 ${text} ${active && !owner ? 'border-dashed border-violet-300 bg-white hover:bg-violet-50 dark:bg-slate-900' : cell(stateOf(owner))}`}
            >
              <span className="min-w-0 flex-1">{pair.right}</span>
              {owner && <span className="sr-only"> — relié à : {item.pairs.find((p) => p.id === owner)?.left}</span>}
              <span aria-hidden className="absolute -left-[7px] top-1/2 size-3 -translate-y-1/2 rounded-full border-2 border-violet-400 bg-white dark:bg-slate-900" />
            </button>
          );
        })}
      </div>

      <div aria-live="polite" className="space-y-4">
        {!solved && (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={check} disabled={linkedCount < total} className="inline-flex min-h-11 items-center rounded-full bg-slate-950 px-6 text-sm font-semibold text-white outline-none transition-opacity hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500">Vérifier mes liaisons</button>
            <span className="text-sm tabular-nums text-slate-500 dark:text-slate-400">{linkedCount} / {total} reliés</span>
            {linkedCount > 0 && <button type="button" onClick={reset} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-500 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:text-slate-100"><RotateCcw size={14} aria-hidden />Tout défaire</button>}
          </div>
        )}
        {checked && !solved && (
          <p role="status" className="flex items-start gap-2 text-sm font-semibold text-rose-700 dark:text-rose-400"><XCircle size={16} className="mt-0.5 shrink-0" aria-hidden />{wrongCount === 1 ? '1 liaison est à revoir' : `${wrongCount} liaisons sont à revoir`} : modifiez celles en rouge, puis vérifiez à nouveau.</p>
        )}
        {!solved && misses >= 2 && <button type="button" onClick={showSolution} className="text-sm font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">Voir la solution</button>}
        {solved && (
          <div role="status" className="lx-rise rounded-2xl bg-emerald-50 p-4 dark:bg-emerald-500/10">
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300"><CheckCircle2 size={16} aria-hidden />{revealed ? 'Voici les bonnes liaisons.' : 'Toutes les liaisons sont justes.'}</p>
            {item.debrief && <p className={`mt-2 whitespace-pre-line text-slate-800 dark:text-slate-200 ${player ? 'text-base leading-7' : 'text-[15px] leading-7'}`}>{item.debrief}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
