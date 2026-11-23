"use client";

import { Check, Search, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { initials, parsePastedEmails } from '../../lib/assign';

export type ChecklistEmployee = { id: string; firstName: string; lastName: string; email: string; groups: Array<{ id: string; name: string }> };

const fullName = (e: ChecklistEmployee) => `${e.firstName} ${e.lastName}`.trim();
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/**
 * Every active person of the organization, each with a checkbox. Search, filter by group, tick or untick everything shown in one
 * click (with a group filter that is "check this whole group"), Shift+click for a range, or paste a list of e-mails to tick exactly
 * those. People who already have the course stay visible — ticked and disabled — so it is obvious who is left, and "select all"
 * never touches them.
 */
export function EmployeeChecklist({ employees, assignedIds, selected, onChange, loading }: { employees: ChecklistEmployee[]; assignedIds: Set<string>; selected: Set<string>; onChange: (next: Set<string>) => void; loading: boolean }) {
  const [search, setSearch] = useState('');
  const [groupId, setGroupId] = useState('');
  const [onlySelected, setOnlySelected] = useState(false);
  const [note, setNote] = useState<{ ticked: number; missing: string[] } | null>(null);
  const lastClicked = useRef<number | null>(null);

  const groups = [...new Map(employees.flatMap((e) => e.groups).map((g) => [g.id, g])).values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const term = search.trim().toLowerCase();
  const visible = employees.filter((e) => (!onlySelected || selected.has(e.id) || assignedIds.has(e.id)) && (!groupId || e.groups.some((g) => g.id === groupId)) && (!term || fullName(e).toLowerCase().includes(term) || e.email.toLowerCase().includes(term)));
  const selectable = visible.filter((e) => !assignedIds.has(e.id));
  const ticked = selectable.filter((e) => selected.has(e.id)).length;
  const allTicked = selectable.length > 0 && ticked === selectable.length;
  const filtered = Boolean(term || groupId || onlySelected);

  const toggleAll = () => {
    const next = new Set(selected);
    for (const e of selectable) { if (allTicked) next.delete(e.id); else next.add(e.id); }
    onChange(next);
  };
  const clickRow = (index: number, checked: boolean, shift: boolean) => {
    const next = new Set(selected);
    const from = shift && lastClicked.current !== null ? Math.min(lastClicked.current, index) : index;
    const to = shift && lastClicked.current !== null ? Math.max(lastClicked.current, index) : index;
    for (const e of visible.slice(from, to + 1)) { if (assignedIds.has(e.id)) continue; if (checked) next.add(e.id); else next.delete(e.id); }
    lastClicked.current = index;
    onChange(next);
  };
  const onPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const emails = parsePastedEmails(e.clipboardData.getData('text'));
    if (emails.length < 2) return;
    e.preventDefault();
    const byEmail = new Map(employees.map((p) => [p.email.toLowerCase(), p]));
    const next = new Set(selected);
    let count = 0;
    const missing: string[] = [];
    for (const email of emails) {
      const hit = byEmail.get(email);
      if (!hit) missing.push(email);
      else if (!assignedIds.has(hit.id)) { next.add(hit.id); count += 1; }
    }
    onChange(next);
    setNote({ ticked: count, missing });
    setSearch('');
  };

  const resetFilters = () => { setSearch(''); setGroupId(''); setOnlySelected(false); setNote(null); };
  const control = 'h-11 rounded-xl border border-slate-300 bg-white text-base text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-400/25 sm:text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100';
  const link = 'inline-flex min-h-9 items-center rounded-lg px-2 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400';

  if (loading) {
    return (
      <div role="status" aria-label="Chargement des employés" className="space-y-3">
        <div className="h-11 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />
        <div className="space-y-px overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-14 animate-pulse bg-slate-100 motion-reduce:animate-none dark:bg-slate-800/70" />)}</div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" aria-hidden />
          <input type="search" value={search} onChange={(e) => { setSearch(e.target.value); setNote(null); }} onPaste={onPaste} aria-label="Rechercher un employé" placeholder="Rechercher, ou coller des e-mails…" enterKeyHint="search" className={`${control} w-full pl-10 pr-3 placeholder:text-slate-500 dark:placeholder:text-slate-400`} />
        </div>
        {groups.length > 0 && (
          <select value={groupId} onChange={(e) => setGroupId(e.target.value)} aria-label="Filtrer par groupe" className={`${control} px-3 font-medium sm:max-w-[14rem]`}>
            <option value="">Tous les groupes</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name} ({employees.filter((e) => e.groups.some((x) => x.id === g.id)).length})</option>)}
          </select>
        )}
      </div>

      {note && (
        <p role="status" className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-[13px] leading-5 ${note.missing.length ? 'bg-amber-50 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100' : 'bg-emerald-50 text-emerald-950 dark:bg-emerald-500/10 dark:text-emerald-100'}`}>
          {note.missing.length ? <TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden /> : <Check size={15} className="mt-0.5 shrink-0" aria-hidden />}
          <span>{plural(note.ticked, 'personne cochée', 'personnes cochées')}{note.missing.length > 0 ? ` · ${plural(note.missing.length, 'adresse introuvable', 'adresses introuvables')} : ${note.missing.slice(0, 4).join(', ')}${note.missing.length > 4 ? '…' : ''}` : '.'}</span>
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-slate-200 bg-slate-50 px-4 py-2 dark:border-slate-800 dark:bg-slate-800/50">
          <label className="flex min-h-9 cursor-pointer items-center gap-3 text-sm font-semibold text-slate-950 dark:text-slate-50">
            <input type="checkbox" checked={allTicked} ref={(el) => { if (el) el.indeterminate = ticked > 0 && !allTicked; }} onChange={toggleAll} disabled={selectable.length === 0} className="size-[1.125rem] shrink-0 accent-violet-600" />
            {filtered ? `Tout sélectionner (${selectable.length} affiché${selectable.length > 1 ? 's' : ''})` : `Tout sélectionner (${selectable.length})`}
          </label>
          {selected.size > 0 && (
            <span className="flex items-center">
              <button type="button" onClick={() => setOnlySelected((v) => !v)} aria-pressed={onlySelected} className={`${link} text-violet-800 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10`}>{onlySelected ? 'Voir tout le monde' : `Voir la sélection (${selected.size})`}</button>
              <button type="button" onClick={() => { onChange(new Set()); setOnlySelected(false); }} className={`${link} text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800`}>Tout désélectionner</button>
            </span>
          )}
        </div>
        <ul className="max-h-[min(22rem,40vh)] divide-y divide-slate-100 overflow-y-auto overscroll-contain dark:divide-slate-800" aria-label="Employés">
          {visible.map((e, index) => {
            const assigned = assignedIds.has(e.id);
            const on = !assigned && selected.has(e.id);
            return (
              <li key={e.id}>
                <label className={`flex min-h-14 items-center gap-3.5 px-4 py-2 transition-colors motion-reduce:transition-none ${assigned ? 'cursor-not-allowed bg-slate-50/70 dark:bg-slate-800/40' : on ? 'cursor-pointer bg-violet-50/70 dark:bg-violet-500/10' : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}>
                  <input type="checkbox" checked={assigned || selected.has(e.id)} disabled={assigned} onChange={(ev) => clickRow(index, ev.target.checked, (ev.nativeEvent as MouseEvent).shiftKey === true)} className="size-[1.125rem] shrink-0 accent-violet-600" />
                  <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">{initials(fullName(e))}</span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm font-medium ${assigned ? 'text-slate-600 dark:text-slate-400' : 'text-slate-950 dark:text-slate-50'}`}>{fullName(e)}</span>
                    <span className="block truncate text-xs text-slate-600 dark:text-slate-400">{e.email}</span>
                  </span>
                  {assigned
                    ? <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-300"><Check size={13} aria-hidden />Déjà assigné</span>
                    : e.groups.length > 0 && <span className="hidden shrink-0 truncate text-xs text-slate-600 sm:block sm:max-w-[10rem] dark:text-slate-400">{e.groups.map((g) => g.name).join(', ')}</span>}
                </label>
              </li>
            );
          })}
          {visible.length === 0 && (
            <li className="px-5 py-8 text-center">
              {employees.length === 0 ? (
                <>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Aucun employé actif pour le moment</p>
                  <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">Il faut des personnes actives pour assigner une formation. <Link href="/employees" className="font-semibold text-violet-700 underline dark:text-violet-300">Voir les employés</Link></p>
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Aucun résultat pour ces filtres</p>
                  <button type="button" onClick={resetFilters} className="mt-2 inline-flex min-h-10 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">Réinitialiser les filtres</button>
                </>
              )}
            </li>
          )}
        </ul>
      </div>
      {visible.length > 8 && <p className="text-xs text-slate-600 dark:text-slate-400">Astuce : Maj + clic coche toute une plage de personnes.</p>}
    </div>
  );
}
