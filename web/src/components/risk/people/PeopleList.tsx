"use client";

import type { EmployeeRow } from '../../../lib/risk';
import { SUPPORT_META } from '../../../lib/risk';
import { listEntries, type PeopleSort } from '../../../lib/risk-people';
import { PANEL } from '../risk-ui';
import { NeedDot } from './need-style';
import { PersonRow, WIDE, WIDE_WITH_NEED } from './PersonRow';

/** The people, in the server's own order. When that order is « by need of support », a header opens each group and the people without an evaluation come last, apart. */
export function PeopleList({ items, sort, hrefFor, selectedId, onOpen }: { items: EmployeeRow[]; sort: PeopleSort; hrefFor: (person: EmployeeRow) => string; selectedId: string; onOpen: (person: EmployeeRow) => void }) {
  const entries = listEntries(items, sort);
  // Ordered by need, a header already says it: repeating it in every row would only add noise. Any other order has no headers, so the need goes back into the row.
  const showNeed = sort !== 'priority';
  return (
    <div className={`${PANEL} @container overflow-hidden`}>
      {/* Column titles, only where the columns exist. */}
      <div aria-hidden className={`hidden items-center gap-5 border-b border-slate-100 px-6 py-2.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 @4xl:grid ${showNeed ? WIDE_WITH_NEED : WIDE} dark:border-slate-800 dark:text-slate-400`}>
        <span>Personne</span>{showNeed && <span>Accompagnement</span>}<span>Comportement à travailler</span><span>Indice de risque <span className="font-normal normal-case tracking-normal">· plus bas = mieux</span></span><span>Évolution</span><span />
      </div>
      <ul aria-label="Personnes" className="divide-y divide-slate-100 dark:divide-slate-800">
        {entries.map((entry) => entry.kind === 'header' ? (
          <li key={`h-${entry.need}`} className="bg-slate-50/70 px-5 py-2 sm:px-6 dark:bg-slate-800/40">
            <h4 className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs"><span className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100"><NeedDot need={entry.need} size={9} />{SUPPORT_META[entry.need].label}</span></h4>
          </li>
        ) : <PersonRow key={entry.person.employeeId} person={entry.person} href={hrefFor(entry.person)} selected={entry.person.employeeId === selectedId} onOpen={onOpen} showNeed={showNeed} />)}
      </ul>
    </div>
  );
}
