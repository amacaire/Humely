"use client";

import { CheckCircle2, Circle, Lightbulb, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { QuestionItem } from '../../lib/course-content';
import { useDebouncedValue } from '../../lib/use-debounced-value';
import { CourseItemView } from './CourseItemView';
import { requirements, tips } from './question-quality';

/**
 * « Avant de publier » — the requirements of the publication, one line each and ticked as they are met (so nothing is discovered late), then up to three tips about the text itself.
 * A requirement that is not met is said as something to do, never as a reproach; it only turns into an alert when a save was just refused for it.
 */
export function QuestionChecklist({ item, refused = false }: { item: QuestionItem; refused?: boolean }) {
  const list = requirements(item);
  const done = list.filter((r) => r.done).length;
  const advice = tips(item);
  return (
    <section aria-labelledby={`check-${item.id}`} className="rounded-2xl border border-slate-200 p-5 dark:border-slate-700">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id={`check-${item.id}`} className="text-sm font-semibold text-slate-950 dark:text-slate-50">Avant de publier</h3>
        <span className={`text-xs font-semibold tabular-nums ${done === list.length ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>{done === list.length ? 'Prête' : `${done} / ${list.length}`}</span>
      </div>
      <ul className="mt-3 space-y-2.5">
        {list.map((r) => (
          <li key={r.id} className="flex items-start gap-2.5 text-sm">
            {r.done ? <CheckCircle2 size={17} aria-hidden className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" /> : <Circle size={17} aria-hidden className="mt-0.5 shrink-0 text-slate-400 dark:text-slate-500" />}
            <span className="min-w-0">
              <span className={r.done ? 'text-slate-600 dark:text-slate-400' : 'font-medium text-slate-900 dark:text-slate-100'}><span className="sr-only">{r.done ? 'Fait : ' : 'À faire : '}</span>{r.label}</span>
              {!r.done && <span role={refused && r.id === 'correct' ? 'alert' : undefined} className={`mt-0.5 block text-[13px] leading-5 ${refused && r.id === 'correct' ? 'font-semibold text-rose-700 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>{r.todo}</span>}
            </span>
          </li>
        ))}
      </ul>
      {advice.length > 0 && (
        <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Pour une meilleure question</p>
          <ul className="mt-2 space-y-2">
            {advice.map((tip) => <li key={tip} className="flex items-start gap-2 text-[13px] leading-5 text-slate-700 dark:text-slate-300"><Lightbulb size={15} aria-hidden className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />{tip}</li>)}
          </ul>
        </div>
      )}
    </section>
  );
}

const DESIGN_WIDTH = 440;

/** The learner's screen laid out at a fixed width and scaled to the room there is: its own sizes and line breaks are kept (it is a screen made for far more space than a side rail), nothing in it is restyled. */
function Scaled({ children }: { children: React.ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: DESIGN_WIDTH, height: 0 });
  useEffect(() => {
    const a = outer.current; const b = inner.current;
    if (!a || !b) return;
    const read = () => setBox({ width: a.clientWidth, height: b.offsetHeight });
    const watch = new ResizeObserver(read);
    watch.observe(a); watch.observe(b); read();
    return () => watch.disconnect();
  }, []);
  const scale = Math.min(1, box.width / DESIGN_WIDTH);
  return (
    <div ref={outer} style={{ height: box.height * scale }} className="overflow-hidden">
      <div ref={inner} style={{ width: DESIGN_WIDTH, transform: `scale(${scale})`, transformOrigin: 'top left' }}>{children}</div>
    </div>
  );
}

/**
 * The question as the learner gets it: the learner's own component, graded here by the same rules as the server (see `PreviewQuestion`), nothing is sent anywhere. It follows the text
 * a moment after typing stops and starts over each time — a half-answered preview of a question that just changed would be misleading — and « Recommencer » starts it over on demand.
 */
export function QuestionPreview({ item }: { item: QuestionItem }) {
  const settled = useDebouncedValue(item, 350);
  const [round, setRound] = useState(0);
  const empty = !settled.prompt.trim() && settled.options.every((o) => !o.text.trim());
  return (
    <section aria-labelledby={`preview-${item.id}`} className="rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
        <h3 id={`preview-${item.id}`} className="text-sm font-semibold text-slate-950 dark:text-slate-50">Aperçu apprenant</h3>
        <button type="button" onClick={() => setRound((n) => n + 1)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-slate-600 outline-none hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"><RotateCcw size={14} aria-hidden />Recommencer</button>
      </div>
      <div className="p-5">
        {empty
          ? <p className="py-8 text-center text-sm leading-6 text-slate-500 dark:text-slate-400">Rédigez la question et ses réponses : elles apparaissent ici telles que les verra l’apprenant, avec la correction.</p>
          : <Scaled><CourseItemView key={`${round}:${JSON.stringify(settled)}`} item={settled} /></Scaled>}
      </div>
    </section>
  );
}
