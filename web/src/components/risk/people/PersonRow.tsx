"use client";

import { ChevronRight, Info } from 'lucide-react';
import { LEVEL_META, SUPPORT_META, type EmployeeRow } from '../../../lib/risk';
import { assessedText, evolutionReading, initialsOf, isFragile, isMeasured, reliabilityWords } from '../../../lib/risk-people';
import { FOCUS } from '../risk-ui';
import { NeedLabel } from './need-style';

export const WIDE = '@4xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1.45fr)_minmax(0,1.5fr)_minmax(0,1.1fr)_1rem]';
export const WIDE_WITH_NEED = '@4xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.95fr)_minmax(0,1.3fr)_minmax(0,1.4fr)_minmax(0,1fr)_1rem]';

const TONE = { good: 'text-emerald-700 dark:text-emerald-300', bad: 'text-orange-700 dark:text-orange-300', neutral: 'text-slate-600 dark:text-slate-400' } as const;

/** The index on its 0–100 scale: a thin neutral gauge with the four level thresholds as ticks. A fragile reading is drawn pale and dashed — the same number, less certainty. */
export function IndexGauge({ score, fragile, fill = 'bg-slate-700 dark:bg-slate-300' }: { score: number; fragile: boolean; fill?: string }) {
  return (
    <span className={`relative block h-1.5 w-full max-w-[5.5rem] overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 ${fragile ? 'outline outline-1 outline-dashed outline-slate-300 dark:outline-slate-600' : ''}`} role="img" aria-label={`Indice ${score} sur 100, plus bas = mieux${fragile ? ', lecture encore fragile' : ''}`}>
      <span className={`block h-full rounded-full ${fill} ${fragile ? 'opacity-40' : ''}`} style={{ width: `${Math.max(2, score)}%` }} />
      {[20, 40, 60, 80].map((t) => <span key={t} aria-hidden className="absolute top-0 h-full w-px bg-white dark:bg-slate-900" style={{ left: `${t}%` }} />)}
    </span>
  );
}

function Avatar({ person }: { person: EmployeeRow }) {
  return <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${isMeasured(person) ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200' : 'border border-dashed border-slate-300 text-slate-500 dark:border-slate-600 dark:text-slate-400'}`}>{initialsOf(person.name)}</span>;
}

function Identity({ person }: { person: EmployeeRow }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar person={person} />
      <span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-950 dark:text-slate-100">{person.name}</span>{person.email && <span className="block truncate text-xs text-slate-600 dark:text-slate-400">{person.email}</span>}</span>
    </span>
  );
}

function IndexBlock({ person }: { person: EmployeeRow }) {
  if (!isMeasured(person)) return <span className="text-xs text-slate-500 dark:text-slate-400">—</span>;
  const fragile = isFragile(person);
  // The gauge takes the colour of the risk level itself (LEVEL_META): green for very low, through amber, to rose for very high. A fragile reading keeps its colour, paler.
  const meta = person.riskLevel ? LEVEL_META[person.riskLevel] : null;
  return (
    <span className="block">
      <span className="flex items-center gap-2.5">
        <span className={`w-7 text-base font-bold tabular-nums leading-none ${meta ? meta.chip.split(' ').find((c) => c.startsWith('text-') && !c.startsWith('dark:')) ?? 'text-slate-950' : 'text-slate-950'} dark:text-white`}>{person.score}</span>
        <IndexGauge score={person.score as number} fragile={fragile} fill={meta?.bar ?? 'bg-slate-700 dark:bg-slate-300'} />
      </span>
      <span className="mt-1 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">{meta && <span aria-hidden className={`inline-block h-2 w-2 rounded-full ${meta.bar}`} />}{meta ? meta.label : ''}<span className="text-slate-400"> · </span>{fragile ? <span className="inline-flex items-center gap-1 font-medium text-slate-800 dark:text-slate-200"><Info size={11} aria-hidden />{reliabilityWords(person)}</span> : reliabilityWords(person)}</span>
    </span>
  );
}

function WorkOn({ person }: { person: EmployeeRow }) {
  if (!isMeasured(person)) return <span className="text-xs text-slate-600 dark:text-slate-400">Aucune simulation reçue : en attente d’une première évaluation.</span>;
  if (!person.workOn) return <span className="text-xs text-slate-600 dark:text-slate-400">Rien à travailler en priorité.</span>;
  return (
    <span className="block min-w-0">
      <span className="block truncate text-[13px] font-semibold text-slate-900 dark:text-slate-100">{person.workOn.label}</span>
      {/* Not the cause of the line above: the strongest factor of the INDEX, labelled as such. */}
      <span className="block truncate text-xs text-slate-600 dark:text-slate-400" title="Le facteur qui pèse le plus dans l’indice, pas forcément lié au comportement à travailler">{person.topFactor ? `Signal principal : ${person.topFactor.label}` : 'Aucun signal marquant'}</span>
    </span>
  );
}

function Evolution({ person }: { person: EmployeeRow }) {
  const ev = evolutionReading(person);
  if (!isMeasured(person)) return <span className="text-xs text-slate-500 dark:text-slate-400">—</span>;
  return (
    <span className="block">
      <span className={`block text-[13px] font-semibold leading-5 ${TONE[ev.tone]} ${ev.comparable ? '' : 'font-medium'}`}>{ev.symbol && <span aria-hidden className="mr-1">{ev.symbol}</span>}{ev.label}</span>
      {ev.detail && ev.comparable && <span className="block text-xs text-slate-600 dark:text-slate-400">{ev.detail}</span>}
    </span>
  );
}

/**
 * One person, one row — a link, because opening a person is navigation (the address changes, it can be shared, the back button closes the sheet). Wide: five
 * aligned columns. Narrow: the same facts on three lines, name first. Nothing is repeated between columns; what is not measured is said once, not in four cells.
 */
export function PersonRow({ person, href, selected, onOpen, showNeed }: { person: EmployeeRow; href: string; selected: boolean; onOpen: (person: EmployeeRow) => void; showNeed: boolean }) {
  const need = person.support.need;
  const measured = isMeasured(person);
  return (
    <li>
      <a href={href} onClick={(e) => { if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) { e.preventDefault(); onOpen(person); } }} aria-current={selected ? 'true' : undefined} aria-label={`${person.name} : ${SUPPORT_META[need].label}. Ouvrir la fiche`} className={`group block px-5 ${measured ? 'py-3.5' : 'py-2.5'} transition-colors sm:px-6 ${selected ? 'bg-violet-50/60 dark:bg-violet-500/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'} ${FOCUS} focus-visible:ring-inset`}>
        {/* wide */}
        <span className={`hidden items-center gap-5 @4xl:grid ${showNeed ? WIDE_WITH_NEED : WIDE}`}>
          <Identity person={person} />
          {showNeed && <span><NeedLabel need={need} /></span>}
          {measured ? <WorkOn person={person} /> : showNeed ? <span className="text-xs text-slate-600 dark:text-slate-400">En attente d’une première évaluation</span> : <span aria-hidden />}
          {measured ? <IndexBlock person={person} /> : <span className="text-xs text-slate-500 dark:text-slate-400">—</span>}
          <span className="block">{measured ? <><Evolution person={person} /><span className="mt-0.5 block text-xs text-slate-600 dark:text-slate-400">{assessedText(person.lastAssessmentAt)}</span></> : <span className="text-xs text-slate-600 dark:text-slate-400">Pas encore évaluée</span>}</span>
          <ChevronRight size={16} aria-hidden className="text-slate-400 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none dark:text-slate-500" />
        </span>
        {/* narrow */}
        <span className="block @4xl:hidden">
          <span className="flex items-center gap-3"><span className="min-w-0 flex-1"><Identity person={person} /></span><ChevronRight size={16} aria-hidden className="shrink-0 text-slate-400 dark:text-slate-500" /></span>
          <span className="mt-2.5 block space-y-1.5 pl-12">
            {showNeed && <NeedLabel need={need} size="sm" />}
            {isMeasured(person) ? (
              <>
                {person.workOn && <span className="block text-xs text-slate-700 dark:text-slate-300"><span className="text-slate-600 dark:text-slate-400">À travailler · </span><span className="font-semibold">{person.workOn.label}</span></span>}
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700 dark:text-slate-300">
                  <span><span className="font-bold tabular-nums text-slate-950 dark:text-white">Indice {person.score}</span> · {person.riskLevel ? LEVEL_META[person.riskLevel].label : ''}</span>
                  <span className={TONE[evolutionReading(person).tone]}>{evolutionReading(person).symbol} {evolutionReading(person).label}</span>
                </span>
                <span className="block text-xs text-slate-600 dark:text-slate-400">{isFragile(person) ? <span className="font-medium text-slate-700 dark:text-slate-300">{reliabilityWords(person)}</span> : reliabilityWords(person)} · {assessedText(person.lastAssessmentAt)}</span>
              </>
            ) : <span className="block text-xs text-slate-600 dark:text-slate-400">Pas encore évaluée</span>}
          </span>
        </span>
      </a>
    </li>
  );
}
