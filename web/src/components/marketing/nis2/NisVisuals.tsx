import { Check, Minus } from 'lucide-react';
import { LADDER, MEASURES, SENTINEL_EXAMPLES, SENTINEL_GUARANTEES, TIMELINE } from './content';

/**
 * Visual pieces of the NIS2 page (server components; NisMotion animates them). None shows a figure or a result: the
 * measures board restates the directive, the Sentinel sheet lists catalogue checks (it is not a capture), the ladder
 * separates what Humely can document from what only the whole approach can satisfy, the timeline is the official one.
 */

/** Article 21(2) as a board of ten measures; the violet mark shows where Humely contributes, even in part. */
export function MeasuresBoard() {
  return (
    <figure data-measures className="m-0">
      <ol className="grid grid-cols-2 gap-px overflow-hidden rounded-[18px] bg-hairline ring-1 ring-hairline lg:grid-cols-5">
        {MEASURES.map((m) => (
          <li key={m.letter} data-measure className={`relative flex min-h-[7.5rem] flex-col bg-white p-4 sm:min-h-[8.5rem] sm:p-5 ${m.humely ? '' : 'text-slate-500'}`}>
            <span className="font-mono text-[13px] text-violet-700">({m.letter})</span>
            <span className="mt-2 text-[14px] font-medium leading-snug sm:text-[15px]">{m.text}</span>
            {m.humely && (
              <span data-measure-mark className="mt-auto inline-flex items-center gap-1.5 pt-4 text-[12px] font-semibold text-violet-800">
                <span aria-hidden className="h-2 w-2 rounded-full bg-violet-600" /> Humely contribue
              </span>
            )}
          </li>
        ))}
      </ol>
      <figcaption className="mt-4 text-[13px] leading-5 text-slate-500">Article 21, paragraphe 2, de la directive (UE) 2022/2555, en substance. « Humely contribue » ne veut pas dire « couvert » : le détail et les limites sont dans les correspondances plus bas.</figcaption>
    </figure>
  );
}

/** Sentinel, shown without a capture: what it reads, from its catalogue, and what it never does. */
export function SentinelSheet() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-start">
      <figure data-media="rise" className="m-0 rounded-[18px] bg-ink p-6 text-white ring-1 ring-white/10 sm:p-8">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-cyan-300">Exemples de contrôles du catalogue</p>
        <ul className="mt-5 divide-y divide-white/10">
          {SENTINEL_EXAMPLES.map((e) => (
            <li key={e} className="flex items-center gap-3 py-3 text-[15px] text-white/90">
              <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-300" />{e}
            </li>
          ))}
        </ul>
        <figcaption className="mt-5 text-[12.5px] leading-5 text-mist">Une liste tirée du catalogue des contrôles, pas une capture d’écran.</figcaption>
      </figure>
      <div className="rounded-[18px] border border-cyan-200 bg-cyan-50/50 p-6 sm:p-8">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-cyan-900">Lecture seule, sans exception</p>
        <ul className="mt-5 space-y-3.5">
          {SENTINEL_GUARANTEES.map((g) => (
            <li key={g} className="flex gap-3 text-[15px] leading-6 text-slate-700"><Check size={17} aria-hidden className="mt-0.5 shrink-0 text-cyan-800" />{g}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** From an action to a satisfied obligation: four rungs Humely can document, the last one it cannot. */
export function Ladder() {
  return (
    <ol data-ladder className="relative">
      {LADDER.map((l, i) => (
        <li key={l.title} data-rung className="relative grid grid-cols-[2.5rem_minmax(0,1fr)] gap-4 pb-7 last:pb-0">
          {i < LADDER.length - 1 && <span aria-hidden className="absolute left-[1.2rem] top-10 h-[calc(100%-2.5rem)] w-px bg-white/15" />}
          <span aria-hidden className={`flex h-10 w-10 items-center justify-center rounded-full font-mono text-sm ${l.humely ? 'bg-violet-500 text-white' : 'border border-dashed border-white/40 text-white/60'}`}>{i + 1}</span>
          <div className="pt-1.5">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold text-white">
              {l.title}
              <span className={`inline-flex items-center gap-1 text-[12px] font-medium ${l.humely ? 'text-violet-200' : 'text-mist'}`}>
                {l.humely ? <Check size={13} aria-hidden /> : <Minus size={13} aria-hidden />}{l.humely ? 'Humely peut y contribuer' : 'Hors de ce qu’un outil peut attester'}
              </span>
            </p>
            <p className="mt-1 text-[15px] leading-6 text-mist">{l.example}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** The official calendar, as read on the legislative files. */
export function Timeline() {
  return (
    <ol data-timeline className="relative">
      <span aria-hidden data-timeline-line className="absolute left-[7px] top-2 h-[calc(100%-1rem)] w-0.5 origin-top bg-violet-200" />
      {TIMELINE.map((t) => (
        <li key={t.title} data-tl-item className="relative grid grid-cols-[1.5rem_minmax(0,1fr)] gap-4 pb-6 last:pb-0">
          <span aria-hidden className={`relative mt-1.5 h-4 w-4 rounded-full ${t.done ? 'bg-violet-600 ring-4 ring-violet-100' : 'border-2 border-dashed border-violet-400 bg-white'}`} />
          <div>
            <p className={`font-mono text-[12px] uppercase tracking-[0.12em] ${t.done ? 'text-violet-800' : 'text-slate-500'}`}>{t.date}</p>
            <p className={`mt-1 leading-6 ${t.done ? 'text-ink' : 'text-slate-500'}`}>{t.title}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
