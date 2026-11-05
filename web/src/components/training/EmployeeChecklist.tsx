"use client";

import { Search } from 'lucide-react';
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

  if (loading) return <div role="status" aria-label="Chargement des employés" className="h-64 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" aria-hidden />
          <input value={search} onChange={(e) => { setSearch(e.target.value); setNote(null); }} onPaste={onPaste} aria-label="Rechercher un employé" placeholder="Rechercher ou coller des e-mails…" className="w-full rounded-xl border border-slate-200 dark:border-slate-800 py-2.5 pl-9 pr-3 text-sm outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />
        </div>
        {groups.length > 0 && (
          <select value={groupId} onChange={(e) => setGroupId(e.target.value)} aria-label="Filtrer par groupe" className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-700 dark:text-slate-300 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100">
            <option value="">Tous les groupes</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name} ({employees.filter((e) => e.groups.some((x) => x.id === g.id)).length})</option>)}
          </select>
        )}
      </div>

      {note && (
        <p role="status" className={`rounded-lg px-3 py-2 text-xs leading-5 ${note.missing.length ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-800'}`}>
          {plural(note.ticked, 'personne cochée', 'personnes cochées')}{note.missing.length > 0 ? ` · ${plural(note.missing.length, 'adresse introuvable', 'adresses introuvables')} : ${note.missing.slice(0, 4).join(', ')}${note.missing.length > 4 ? '…' : ''}` : '.'}
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800 px-3.5 py-2.5">
          <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
            <input type="checkbox" checked={allTicked} ref={(el) => { if (el) el.indeterminate = ticked > 0 && !allTicked; }} onChange={toggleAll} disabled={selectable.length === 0} className="h-4 w-4 accent-violet-600" />
            {filtered ? `Tout sélectionner (${selectable.length} affiché${selectable.length > 1 ? 's' : ''})` : `Tout sélectionner (${selectable.length})`}
          </label>
          <span className="flex items-center gap-4">
            {selected.size > 0 && <button type="button" onClick={() => setOnlySelected((v) => !v)} aria-pressed={onlySelected} className="text-xs font-semibold text-violet-600 hover:underline">{onlySelected ? 'Voir tout le monde' : `Voir la sélection (${selected.size})`}</button>}
            {selected.size > 0 && <button type="button" onClick={() => { onChange(new Set()); setOnlySelected(false); }} className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:underline">Tout désélectionner</button>}
          </span>
        </div>
        <ul className="max-h-[38vh] divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto" aria-label="Employés">
          {visible.map((e, index) => {
            const assigned = assignedIds.has(e.id);
            return (
              <li key={e.id}>
                <label className={`flex items-center gap-3 px-3.5 py-2 ${assigned ? 'cursor-not-allowed bg-slate-50/60 dark:bg-slate-800' : 'cursor-pointer hover:bg-violet-50/40'}`}>
                  <input type="checkbox" checked={assigned || selected.has(e.id)} disabled={assigned} onChange={(ev) => clickRow(index, ev.target.checked, (ev.nativeEvent as MouseEvent).shiftKey === true)} className="h-4 w-4 shrink-0 accent-violet-600" />
                  <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${assigned ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500' : 'bg-violet-100 text-violet-700'}`}>{initials(fullName(e))}</span>
                  <span className="min-w-0 flex-1"><span className={`block truncate text-sm font-medium ${assigned ? 'text-slate-400 dark:text-slate-500' : 'text-slate-800 dark:text-slate-200'}`}>{fullName(e)}</span><span className="block truncate text-[11px] text-slate-400 dark:text-slate-500">{e.email}</span></span>
                  {assigned ? <span className="shrink-0 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">Déjà assigné</span> : e.groups.length > 0 && <span className="hidden shrink-0 truncate text-[11px] text-slate-400 dark:text-slate-500 sm:block sm:max-w-[10rem]">{e.groups.map((g) => g.name).join(', ')}</span>}
                </label>
              </li>
            );
          })}
          {visible.length === 0 && <li className="px-4 py-8 text-center text-sm text-slate-400 dark:text-slate-500">{employees.length === 0 ? 'Aucun employé actif pour le moment.' : 'Aucun résultat pour ces filtres.'}</li>}
        </ul>
      </div>
    </div>
  );
}
