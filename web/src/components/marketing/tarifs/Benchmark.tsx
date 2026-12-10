'use client';

import { Fragment, useId, useMemo, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { COMPLEMENTARY, CRITERIA, FAMILIES, LIMITS, SOLUTIONS, STATUSES, VERIFIED_ON, type Cell, type FamilyId, type Status } from './benchmark';

/**
 * The market comparison: Humely against one to three solutions chosen by the visitor. Filters by family, a search,
 * a "key points" view and the full list; each family folds; each row opens its detail (what the page says, and
 * where). Status is carried by a shape and a word, never by colour alone. Desktop: a semantic table. Phone: one card
 * per criterion with the chosen solutions listed under it, so nothing scrolls sideways.
 */

const DEFAULT_PICK = ['knowbe4', 'sosafe', 'microsoft'];
const MAX_PICK = 3;
const HUMELY = { id: 'humely', name: 'Humely' };

export function StatusIcon({ s, className = '' }: { s: Status; className?: string }) {
  const c = `h-4 w-4 shrink-0 ${className}`;
  switch (s) {
    case 'available':
      return <svg viewBox="0 0 16 16" aria-hidden className={c}><circle cx="8" cy="8" r="7.5" fill="#6d28d9" /><path d="M4.8 8.3l2.1 2.1 4.3-4.6" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
    case 'conditions':
      return <svg viewBox="0 0 16 16" aria-hidden className={c}><circle cx="8" cy="8" r="6.9" fill="#fff" stroke="#6d28d9" strokeWidth="1.3" /><path d="M8 1.1a6.9 6.9 0 0 1 0 13.8z" fill="#6d28d9" /></svg>;
    case 'option':
      return <svg viewBox="0 0 16 16" aria-hidden className={c}><circle cx="8" cy="8" r="6.9" fill="#fff" stroke="#0f766e" strokeWidth="1.3" /><path d="M8 4.8v6.4M4.8 8h6.4" stroke="#0f766e" strokeWidth="1.6" strokeLinecap="round" /></svg>;
    case 'integration':
      return <svg viewBox="0 0 16 16" aria-hidden className={c}><circle cx="8" cy="8" r="6.9" fill="#fff" stroke="#0369a1" strokeWidth="1.3" /><path d="M6.2 9.8l3.6-3.6M7.2 5.4l.8-.8a1.9 1.9 0 0 1 2.7 2.7l-.8.8M8.8 10.6l-.8.8a1.9 1.9 0 0 1-2.7-2.7l.8-.8" fill="none" stroke="#0369a1" strokeWidth="1.3" strokeLinecap="round" /></svg>;
    case 'undocumented':
      return <svg viewBox="0 0 16 16" aria-hidden className={c}><circle cx="8" cy="8" r="6.9" fill="none" stroke="#94a3b8" strokeWidth="1.3" strokeDasharray="2.2 2" /><path d="M6.6 6.4a1.5 1.5 0 1 1 2.1 1.4c-.5.2-.7.6-.7 1v.3" fill="none" stroke="#64748b" strokeWidth="1.3" strokeLinecap="round" /><circle cx="8" cy="11.1" r=".8" fill="#64748b" /></svg>;
    case 'unavailable':
      return <svg viewBox="0 0 16 16" aria-hidden className={c}><circle cx="8" cy="8" r="6.9" fill="#fff" stroke="#475569" strokeWidth="1.3" /><path d="M5 8h6" stroke="#475569" strokeWidth="1.6" strokeLinecap="round" /></svg>;
    case 'soon':
      return <svg viewBox="0 0 16 16" aria-hidden className={c}><circle cx="8" cy="8" r="6.9" fill="#fff" stroke="#b45309" strokeWidth="1.3" /><path d="M8 4.6V8l2.2 1.4" fill="none" stroke="#b45309" strokeWidth="1.5" strokeLinecap="round" /></svg>;
  }
}

function Mark({ cell, strong = false }: { cell: Cell; strong?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <StatusIcon s={cell.s} />
      <span className={`text-[13.5px] leading-5 ${cell.s === 'undocumented' ? 'text-slate-500' : strong ? 'font-semibold text-ink' : 'text-slate-800'}`}>{STATUSES[cell.s].label}</span>
    </span>
  );
}

function SourceLink({ href }: { href: string }) {
  let host = '';
  try { host = new URL(href).hostname.replace(/^www\./, ''); } catch { /* static data */ }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="hm-link text-[12.5px]">
      Source : {host}<span className="sr-only"> (nouvel onglet)</span>
    </a>
  );
}

export function Benchmark() {
  const [picked, setPicked] = useState<string[]>(DEFAULT_PICK);
  const [family, setFamily] = useState<FamilyId | 'all'>('all');
  const [query, setQuery] = useState('');
  const [full, setFull] = useState(false);
  const [closed, setClosed] = useState<Set<FamilyId>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const base = useId();

  const columns = SOLUTIONS.filter((s) => picked.includes(s.id)).sort((a, b) => picked.indexOf(a.id) - picked.indexOf(b.id));
  const q = query.trim().toLowerCase();
  const rows = useMemo(
    () => CRITERIA.filter((c) => (family === 'all' || c.family === family) && (q ? c.label.toLowerCase().includes(q) : full || c.key)),
    [family, q, full],
  );
  const groups = FAMILIES.map((f) => ({ ...f, rows: rows.filter((r) => r.family === f.id) })).filter((g) => g.rows.length > 0);
  const keyCount = CRITERIA.filter((c) => family === 'all' || c.family === family).filter((c) => c.key).length;
  const allCount = CRITERIA.filter((c) => family === 'all' || c.family === family).length;

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? (p.length > 1 ? p.filter((x) => x !== id) : p) : p.length < MAX_PICK ? [...p, id] : p));
  const fold = (id: FamilyId) => setClosed((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const colKey = picked.join('-');

  return (
    <div data-bench>
      {/* ---------- Who to compare with ---------- */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div>
          <p id={`${base}-pick`} className="hm-eyebrow text-slate-500">Comparer Humely avec <span className="normal-case tracking-normal">({picked.length}/{MAX_PICK})</span></p>
          <div role="group" aria-labelledby={`${base}-pick`} className="mt-3 flex flex-wrap gap-2">
            {SOLUTIONS.map((s) => {
              const on = picked.includes(s.id);
              const blocked = !on && picked.length >= MAX_PICK;
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={on}
                  aria-disabled={blocked || (on && picked.length === 1)}
                  onClick={() => toggle(s.id)}
                  title={blocked ? 'Trois solutions au maximum : retirez-en une' : undefined}
                  className={`inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-[14px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-600 ${on ? 'bg-ink text-white' : blocked ? 'cursor-not-allowed bg-white text-slate-400 ring-1 ring-hairline' : 'bg-white text-slate-700 ring-1 ring-hairline hover:ring-violet-300'}`}
                >
                  {s.short}
                  {s.kind === 'partial' && <span className={`font-mono text-[10.5px] uppercase tracking-[0.08em] ${on ? 'text-violet-200' : 'text-slate-500'}`}>partielle</span>}
                  {on && picked.length > 1 && <X size={14} aria-hidden className="text-white/70" />}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[13px] text-slate-500" aria-live="polite">{picked.length >= MAX_PICK ? 'Trois solutions au maximum : retirez-en une pour en choisir une autre.' : `Choisissez jusqu’à ${MAX_PICK} solutions.`}</p>
        </div>
        <label className="relative block lg:w-72">
          <span className="sr-only">Chercher une fonction</span>
          <Search size={16} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Chercher une fonction" className="h-11 w-full rounded-full border border-hairline bg-white pl-10 pr-4 text-[14.5px] outline-none focus:border-violet-500 focus-visible:ring-2 focus-visible:ring-violet-200" />
        </label>
      </div>

      {/* ---------- Families, view ---------- */}
      <div className="mt-6 flex flex-col gap-4 border-y border-hairline py-4 lg:flex-row lg:items-center lg:justify-between">
        <div role="group" aria-label="Filtrer par famille de fonctions" className="-mx-5 flex gap-1.5 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:px-0">
          {[{ id: 'all' as const, label: 'Toutes les familles' }, ...FAMILIES].map((f) => (
            <button key={f.id} type="button" aria-pressed={family === f.id} onClick={() => setFamily(f.id)} className={`shrink-0 rounded-full px-3.5 py-2 text-[13.5px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-600 ${family === f.id ? 'bg-violet-700 text-white' : 'text-slate-600 hover:bg-white hover:text-ink'}`}>{f.label}</button>
          ))}
        </div>
        <div role="group" aria-label="Étendue du comparatif" className="inline-flex shrink-0 self-start rounded-full bg-white p-1 ring-1 ring-hairline lg:self-auto">
          <button type="button" aria-pressed={!full} onClick={() => setFull(false)} className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-600 ${!full ? 'bg-ink text-white' : 'text-slate-600'}`}>Points clés · {keyCount}</button>
          <button type="button" aria-pressed={full} onClick={() => setFull(true)} className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-600 ${full ? 'bg-ink text-white' : 'text-slate-600'}`}>Tous les critères · {allCount}</button>
        </div>
      </div>

      <Legend />

      {groups.length === 0 && (
        <p className="mt-8 rounded-2xl bg-white p-6 text-center text-slate-600 ring-1 ring-hairline">Aucune fonction ne correspond à « {query} ». <button type="button" onClick={() => setQuery('')} className="hm-link">Effacer la recherche</button></p>
      )}

      {/* ---------- Desktop: semantic table ---------- */}
      {groups.length > 0 && (
        <div className="mt-6 hidden overflow-hidden rounded-[20px] bg-white ring-1 ring-hairline md:block">
          <table className="w-full table-fixed border-collapse text-left">
            <caption className="sr-only">Comparatif des fonctions de Humely et des solutions choisies, d’après les pages officielles lues le {VERIFIED_ON}</caption>
            <colgroup>
              <col className="w-[30%]" />
              <col className="w-[22%]" />
              {columns.map((c) => <col key={c.id} />)}
            </colgroup>
            <thead>
              <tr className="border-b border-hairline">
                <th scope="col" className="px-5 py-4 align-bottom text-[12px] font-semibold uppercase tracking-[0.08em] text-slate-500">Fonction</th>
                <th scope="col" className="bg-violet-50/70 px-4 py-4 align-bottom">
                  <span className="block text-[15px] font-semibold text-ink">{HUMELY.name}</span>
                  <span className="mt-0.5 block text-[12px] font-normal text-violet-800">Offre précisée</span>
                </th>
                {columns.map((c) => (
                  <th key={c.id} scope="col" className="hm-matrix-in px-4 py-4 align-bottom">
                    <span className="block text-[15px] font-semibold text-ink">{c.name}</span>
                    <span className="mt-0.5 block text-[12px] font-normal text-slate-500">{c.kind === 'partial' ? 'Solution partielle' : 'Concurrent direct'}</span>
                  </th>
                ))}
              </tr>
            </thead>
            {groups.map((g) => {
              const isClosed = closed.has(g.id) && !q;
              return (
                <tbody key={g.id} data-bench-group>
                  <tr className="border-b border-hairline bg-paper">
                    <th scope="colgroup" colSpan={2 + columns.length} className="p-0">
                      <button type="button" aria-expanded={!isClosed} onClick={() => fold(g.id)} className="flex w-full items-center gap-3 px-5 py-3 text-left outline-none focus-visible:bg-violet-50">
                        <ChevronDown size={16} aria-hidden className={`text-slate-500 transition-transform ${isClosed ? '-rotate-90' : ''}`} />
                        <span className="text-[13px] font-semibold uppercase tracking-[0.08em] text-ink">{g.label}</span>
                        <span className="font-mono text-[12px] text-slate-500">{g.rows.length}</span>
                      </button>
                    </th>
                  </tr>
                  {!isClosed && g.intro && (
                    <tr className="border-b border-hairline"><td colSpan={2 + columns.length} className="px-5 py-3 text-[13px] leading-5 text-slate-600">{g.intro}</td></tr>
                  )}
                  {!isClosed && g.rows.map((r) => {
                    const isOpen = open === r.id;
                    const detailId = `${base}-${r.id}`;
                    return (
                      <Fragment key={r.id}>
                        <tr key={`${r.id}-${colKey}`} data-bench-row className="hm-matrix-in border-b border-hairline align-top">
                          <th scope="row" className="px-5 py-3.5 font-normal">
                            <button type="button" aria-expanded={isOpen} aria-controls={detailId} onClick={() => setOpen(isOpen ? null : r.id)} className="group flex w-full items-start justify-between gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-600 rounded">
                              <span className="text-[14.5px] font-medium leading-5 text-ink">{r.label}</span>
                              <span className="shrink-0 text-[12px] text-violet-700 group-hover:underline">{isOpen ? 'Masquer' : 'Détails'}</span>
                            </button>
                          </th>
                          <td className="bg-violet-50/70 px-4 py-3.5">
                            <Mark cell={r.humely} strong />
                            {r.humely.note && <span className="mt-1 block text-[12.5px] leading-[1.15rem] text-slate-600">{r.humely.note}</span>}
                          </td>
                          {columns.map((c) => <td key={c.id} className="px-4 py-3.5"><Mark cell={r.cells[c.id]} /></td>)}
                        </tr>
                        {isOpen && (
                          <tr id={detailId} className="hm-matrix-in border-b border-hairline bg-paper/60">
                            <td colSpan={2 + columns.length} className="px-5 py-4">
                              <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
                                {columns.map((c) => {
                                  const cell = r.cells[c.id];
                                  return (
                                    <div key={c.id} className="min-w-0">
                                      <p className="text-[12.5px] font-semibold text-ink">{c.name}</p>
                                      <p className="mt-1 text-[13px] leading-5 text-slate-600">{cell.note ?? STATUSES[cell.s].help}</p>
                                      {cell.src && <p className="mt-1"><SourceLink href={cell.src} /></p>}
                                    </div>
                                  );
                                })}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              );
            })}
          </table>
        </div>
      )}

      {/* ---------- Phone: one card per criterion ---------- */}
      <div className="mt-6 space-y-8 md:hidden">
        {groups.map((g) => {
          const isClosed = closed.has(g.id) && !q;
          return (
            <section key={g.id} aria-label={g.label}>
              <button type="button" aria-expanded={!isClosed} onClick={() => fold(g.id)} className="flex w-full items-center gap-2 border-b border-hairline pb-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-600">
                <ChevronDown size={16} aria-hidden className={`text-slate-500 transition-transform ${isClosed ? '-rotate-90' : ''}`} />
                <span className="text-[13px] font-semibold uppercase tracking-[0.08em]">{g.label}</span>
                <span className="font-mono text-[12px] text-slate-500">{g.rows.length}</span>
              </button>
              {!isClosed && (
                <ul className="mt-3 space-y-3">
                  {g.intro && <li className="text-[13px] leading-5 text-slate-600">{g.intro}</li>}
                  {g.rows.map((r) => {
                    const isOpen = open === r.id;
                    return (
                      <li key={`${r.id}-${colKey}`} className="hm-matrix-in rounded-2xl bg-white p-4 ring-1 ring-hairline">
                        <p className="font-semibold leading-snug">{r.label}</p>
                        <dl className="mt-3 divide-y divide-hairline">
                          <div className="flex items-start justify-between gap-3 py-2">
                            <dt className="text-[13.5px] font-semibold text-violet-800">Humely</dt>
                            <dd className="text-right"><Mark cell={r.humely} strong />{r.humely.note && <span className="mt-1 block text-[12.5px] leading-[1.15rem] text-slate-600">{r.humely.note}</span>}</dd>
                          </div>
                          {columns.map((c) => (
                            <div key={c.id} className="py-2">
                              <div className="flex items-center justify-between gap-3">
                                <dt className="text-[13.5px] text-slate-700">{c.short}</dt>
                                <dd><Mark cell={r.cells[c.id]} /></dd>
                              </div>
                              {isOpen && <dd className="mt-1 text-[12.5px] leading-[1.15rem] text-slate-600">{r.cells[c.id].note ?? STATUSES[r.cells[c.id].s].help}{r.cells[c.id].src && <> <SourceLink href={r.cells[c.id].src!} /></>}</dd>}
                            </div>
                          ))}
                        </dl>
                        <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)} className="mt-2 min-h-9 text-[13px] font-medium text-violet-700 outline-none focus-visible:ring-2 focus-visible:ring-violet-600">{isOpen ? 'Masquer les détails' : 'Voir les détails et les sources'}</button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {!full && !q && (
        <div className="mt-6 text-center">
          <button type="button" onClick={() => setFull(true)} className="hm-btn hm-btn-outline">Voir les {allCount} critères</button>
        </div>
      )}

      {/* ---------- The solutions compared: pricing and sources ---------- */}
      <div className="mt-14 grid gap-4 md:grid-cols-3">
        {columns.map((c) => (
          <article key={c.id} className="hm-matrix-in flex flex-col rounded-[18px] bg-white p-5 ring-1 ring-hairline">
            <p className="hm-eyebrow text-slate-500">{c.kind === 'partial' ? 'Solution partielle' : 'Concurrent direct'} · {c.origin}</p>
            <h3 className="mt-2 text-[1.2rem] font-semibold tracking-[-0.02em]">{c.name}</h3>
            <p className="mt-2 text-[14px] leading-6 text-slate-600">{c.summary}</p>
            <div className="mt-4 rounded-xl bg-paper p-3.5">
              <p className="text-[13px] font-semibold text-ink">Prix : {c.pricing.label}</p>
              <p className="mt-1 text-[13px] leading-5 text-slate-600">{c.pricing.detail}</p>
              {c.pricing.source && <p className="mt-1.5"><SourceLink href={c.pricing.source} /></p>}
            </div>
            <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1">
              {c.sources.map((s) => (
                <li key={s.href}><a href={s.href} target="_blank" rel="noopener noreferrer" className="hm-link text-[13px]">{s.label}<span className="sr-only"> : page officielle de {c.vendor} (nouvel onglet)</span></a></li>
              ))}
            </ul>
          </article>
        ))}
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div>
          <h3 className="text-[1.05rem] font-semibold">Les limites de cette comparaison</h3>
          <ul className="mt-3 space-y-2">
            {LIMITS.map((l) => <li key={l} className="flex gap-2.5 text-[14px] leading-6 text-slate-600"><span aria-hidden className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-slate-400" />{l}</li>)}
          </ul>
        </div>
        <div>
          <h3 className="text-[1.05rem] font-semibold">Outils complémentaires, non comparés</h3>
          <ul className="mt-3 space-y-2">
            {COMPLEMENTARY.map((t) => <li key={t.name} className="text-[14px] leading-6 text-slate-600"><span className="font-semibold text-ink">{t.name}</span> : {t.text}</li>)}
          </ul>
        </div>
      </div>
    </div>
  );
}

function Legend() {
  return (
    <ul aria-label="Légende des statuts" className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
      {(Object.keys(STATUSES) as Status[]).map((s) => (
        <li key={s} className="inline-flex items-center gap-1.5 text-[13px] text-slate-600" title={STATUSES[s].help}>
          <StatusIcon s={s} /><span className="font-medium text-ink">{STATUSES[s].label}</span>
          <span className="sr-only"> : {STATUSES[s].help}</span>
        </li>
      ))}
    </ul>
  );
}
