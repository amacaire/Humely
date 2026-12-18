import { Server } from 'lucide-react';
import { useId } from 'react';
import { RUN_META, type Connection, type Run } from '../../lib/sentinel';
import { collectionDays, daysWithData, type CollectionDay, type DayState, type Tone } from '../../lib/sentinel-connections';
import { MicrosoftLogo } from '../integrations/provider-logos';

// The buttons of the Académie pages (ProgramCard, ProgramsView): one filled action per card, everything else outlined or in the menu.
const BUTTON = 'inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none dark:focus-visible:ring-offset-slate-900';
export const filledButton = `${BUTTON} bg-violet-600 text-white hover:bg-violet-700`;
export const outlineButton = `${BUTTON} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800`;
export const darkButton = `${BUTTON} min-h-11 bg-slate-950 px-5 text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500`;
export const menuTrigger = 'flex size-10 items-center justify-center rounded-xl text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200';

const CHIP: Record<Tone, string> = {
  emerald: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
  rose: 'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30',
  violet: 'bg-violet-50 text-violet-800 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30',
  slate: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
};
/** The state in a word, with a dot of its colour: the same chip as a training programme's. */
export function StateChip({ tone, label, title, live = false, small = false, announce = false }: { tone: Tone; label: string; title?: string; live?: boolean; small?: boolean; /** Read out when it changes: for the one state of a card. */ announce?: boolean }) {
  return (
    <span role={announce ? 'status' : undefined} title={title} className={`inline-flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full font-semibold ring-1 ring-inset ${small ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'} ${CHIP[tone]}`}>
      <span aria-hidden className={`size-1.5 rounded-full bg-current ${live ? 'animate-pulse motion-reduce:animate-none' : ''}`} />{label}
    </span>
  );
}

export const KIND_NAME: Record<Connection['kind'], string> = { ENTRA: 'Microsoft 365', AD: 'Active Directory' };

/**
 * The cover of a directory, like a course's in the library: a colour per kind, recognised before reading. The drawing is the directory itself: accounts around a
 * cloud tenant, or the tree of a local domain.
 */
export function DirectoryCover({ kind, className = '' }: { kind: Connection['kind']; className?: string }) {
  const cloud = kind === 'ENTRA';
  return (
    <div aria-hidden className={`relative flex items-center justify-center overflow-hidden bg-gradient-to-br ${cloud ? 'from-blue-500 to-blue-700' : 'from-violet-500 to-violet-700'} ${className}`}>
      {/* Drawn at a fixed size around the centre: a wide cover and a tall one show more of the same drawing, never a stretched one. */}
      <svg width="640" height="640" viewBox="-320 -320 640 640" className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2" fill="none" stroke="white">
        {cloud ? (
          <>
            <g strokeOpacity="0.2"><circle r="50" /><circle r="84" /><circle r="124" /><circle r="170" /><circle r="222" /><circle r="280" /></g>
            <g fill="white" stroke="none">
              <g fillOpacity="0.8"><circle cx="35" cy="-36" r="3.5" /><circle cx="-60" cy="59" r="4" /><circle cx="48" cy="114" r="4" /><circle cx="-119" cy="-35" r="4" /><circle cx="160" cy="-57" r="4.5" /></g>
              <g fillOpacity="0.5"><circle cx="-50" cy="-67" r="3" /><circle cx="82" cy="17" r="3" /><circle cx="-41" cy="-165" r="3.5" /><circle cx="60" cy="-159" r="3" /><circle cx="-64" cy="157" r="3.5" /><circle cx="-213" cy="62" r="4" /><circle cx="219" cy="38" r="3.5" /><circle cx="20" cy="221" r="3.5" /></g>
            </g>
          </>
        ) : (
          <>
            <path strokeOpacity="0.35" d="M0 -320V74M-44 96V74H44V96M0 74V96M-44 112V150M44 112V150M-62 168V150H-26V168M26 168V150H62V168M0 112V320M0 0H-250M0 0H250M-118 0V-44H-160M-118 0V44H-160M118 0V-44H160M118 0V44H160" />
            <g fill="#7c3aed" strokeOpacity="0.55">
              {[[0, -78], [0, -150], [-44, 104], [0, 104], [44, 104], [-62, 176], [-26, 176], [26, 176], [62, 176], [0, 232], [-84, 0], [84, 0], [-172, -44], [-172, 44], [172, -44], [172, 44], [-190, 0], [190, 0]].map(([x, y]) => <rect key={`${x},${y}`} x={x - 12} y={y - 8} width="24" height="16" rx="4" />)}
            </g>
          </>
        )}
      </svg>
      <span className="relative flex size-14 items-center justify-center rounded-2xl bg-white text-violet-700 shadow-lg shadow-slate-950/20">{cloud ? <MicrosoftLogo size={26} /> : <Server size={25} />}</span>
    </div>
  );
}

// Height as well as colour: the strip reads the same without seeing colours.
const DAY: Record<DayState, { bar: string; label: string }> = {
  received: { bar: 'h-full bg-emerald-500', label: 'données reçues' },
  partial: { bar: 'h-3/5 bg-amber-400', label: 'données reçues en partie' },
  live: { bar: 'h-full bg-violet-400 animate-pulse motion-reduce:animate-none', label: 'collecte en cours' },
  failed: { bar: 'h-1/3 bg-rose-500', label: 'collecte échouée' },
  none: { bar: 'h-[3px] bg-slate-300 dark:bg-slate-600', label: 'aucune collecte' },
  before: { bar: 'h-[3px] bg-slate-100 dark:bg-slate-800', label: 'avant la connexion' },
};
const LEGEND: DayState[] = ['received', 'partial', 'failed', 'none'];
const dayLabel = (d: CollectionDay) => `${d.date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} : ${DAY[d.state].label}${d.runs > 1 ? ` (${d.runs} collectes)` : ''}`;
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The last two weeks, one column a day: did data arrive? Read from the recorded collections, the same ones as the history below. Shown from the second day: one day is not a trend. */
export function CollectionStrip({ runs, createdAt, now }: { runs: Run[] | undefined; createdAt: string; now: number }) {
  const titleId = useId();
  const days = collectionDays(runs ?? [], createdAt, now);
  const { received, total } = daysWithData(days);
  if (total < 2) return null;
  if (!runs) return <div aria-hidden className="h-[5.25rem] animate-pulse rounded-xl bg-slate-50 motion-reduce:animate-none dark:bg-slate-800/50" />;
  const present = LEGEND.filter((state) => days.some((d) => d.state === state));
  return (
    <figure aria-labelledby={titleId} className="m-0">
      <figcaption id={titleId} className="text-xs font-medium text-slate-500 dark:text-slate-400">Données reçues <span className="font-semibold text-slate-900 dark:text-slate-100">{received === 0 ? 'aucun jour' : `${received} jour${received > 1 ? 's' : ''}`} sur {total}</span></figcaption>
      <ol className="mt-2.5 flex gap-1 sm:gap-1.5">
        {days.map((d, i) => (
          <li key={d.key} title={sentence(dayLabel(d))} className="min-w-0 flex-1">
            <span aria-hidden className="flex h-6 items-end"><span className={`lx-bar-up block w-full rounded-[3px] ${DAY[d.state].bar}`} /></span>
            <span aria-hidden className={`mt-1.5 block text-center text-[11px] leading-4 tabular-nums ${i === days.length - 1 ? 'font-semibold text-slate-900 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'}`}>{d.date.getDate()}</span>
            <span className="sr-only">{dayLabel(d)}</span>
          </li>
        ))}
      </ol>
      {/* A perfect fortnight needs no key. */}
      {present.some((state) => state !== 'received') && <ul aria-hidden className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">{present.map((state) => <li key={state} className="flex items-center gap-1.5"><span className={`w-2 rounded-[2px] ${DAY[state].bar.replace(/h-\S+/, state === 'none' ? 'h-[3px]' : 'h-2')}`} />{DAY[state].label}</li>)}</ul>}
    </figure>
  );
}

const RUN_TRIGGER: Record<string, string> = { AGENT: 'Par l’agent', AUTO: 'Automatique', MANUAL: 'Manuelle' };
const RUN_TONE: Record<Run['status'], Tone> = { QUEUED: 'violet', RUNNING: 'violet', SUCCEEDED: 'emerald', PARTIAL: 'amber', FAILED: 'rose' };
export const runTrigger = (run: Run) => RUN_TRIGGER[run.trigger] ?? run.trigger;
export const RunState = ({ status }: { status: Run['status'] }) => <StateChip small tone={RUN_TONE[status]} label={RUN_META[status].label} />;
