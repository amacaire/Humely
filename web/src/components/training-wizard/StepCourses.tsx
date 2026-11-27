"use client";

import { AlertTriangle, ArrowDown, ArrowUp, Check, ListChecks, RefreshCw, Search, Shuffle, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Problem, RadioList, inputClass, smallButtonClass } from '../campaign-wizard/ui';
import { LockedNotice } from './StepCadence';
import { DIFFICULTY_LABEL, STRATEGIES, courseCategories, filterCourses, plural, type Course } from './training-model';

const meta = (c: Course) => [c.category, c.durationMinutes ? `${c.durationMinutes} min` : null, c.difficulty ? DIFFICULTY_LABEL[c.difficulty] ?? null : null].filter(Boolean).join(' · ');

/**
 * Step 4 — which courses can be assigned. Either the person composes the list (searchable, filtered by category, ordered), or Humely draws from every published course. The rule that
 * matters is said once, plainly: nobody is given a course they already passed. The order of the list is editable because FIXED and ROTATION follow it; with one course there is
 * nothing to choose between, so the strategy only appears from two.
 */
export function StepCourses({
  courses, loading, failed, onRetry, poolMode, onPoolMode, trainingIds, onToggle, onMove, onClear, strategy, onStrategy, locked, issue,
}: {
  courses: Course[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  poolMode: 'MANUAL' | 'AUTO';
  onPoolMode: (value: 'MANUAL' | 'AUTO') => void;
  trainingIds: string[];
  onToggle: (id: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onClear: () => void;
  strategy: string;
  onStrategy: (value: string) => void;
  locked: boolean;
  issue: 'pool-empty' | 'pool-no-course' | null;
}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const categories = useMemo(() => courseCategories(courses), [courses]);
  const shown = useMemo(() => filterCourses(courses, search, category), [courses, search, category]);
  const byId = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
  const chosen = trainingIds.map((id) => byId.get(id)).filter((c): c is Course => Boolean(c));
  const orderMatters = strategy !== 'RANDOM';

  return (
    <div className="space-y-6">
      {locked && <LockedNotice />}
      <fieldset disabled={locked} className={`min-w-0 space-y-6 border-0 p-0 ${locked ? 'opacity-60' : ''}`}>
        <RadioList
          label="Comment choisir les formations"
          value={poolMode}
          onChange={onPoolMode}
          columns={2}
          options={[
            { value: 'MANUAL', title: 'Je choisis les formations', text: 'Vous composez la liste, et son ordre.', icon: <ListChecks size={16} aria-hidden className="text-slate-400" /> },
            { value: 'AUTO', title: 'Humely choisit', text: 'Parmi toutes les formations publiées, celles de Humely comprises.', icon: <Shuffle size={16} aria-hidden className="text-slate-400" /> },
          ]}
        />
        <p role="note" className="rounded-xl bg-slate-50 px-4 py-3 text-sm leading-5 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">Chaque personne reçoit une formation qu’elle <span className="font-semibold text-slate-800 dark:text-slate-100">n’a pas encore réussie</span> : une formation réussie n’est jamais reproposée, une formation échouée peut revenir après un délai.</p>

        {loading && <p role="status" className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">Chargement des formations…</p>}
        {failed && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200">
            <span className="flex items-center gap-2"><AlertTriangle size={16} aria-hidden />Les formations n’ont pas pu être chargées.</span>
            <button type="button" onClick={onRetry} className={smallButtonClass}><RefreshCw size={14} aria-hidden />Réessayer</button>
          </div>
        )}

        {!loading && !failed && courses.length === 0 && (
          <p role="note" className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-5 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200"><AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />Aucune formation publiée pour le moment. Publiez-en une depuis « Mes formations » pour pouvoir l’utiliser ici.</p>
        )}

        {!loading && !failed && courses.length > 0 && poolMode === 'AUTO' && (
          <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <p className="text-[15px] font-semibold text-slate-950 dark:text-slate-100">{plural(courses.length, 'formation publiée', 'formations publiées')}</p>
            <p className="mt-1 text-sm leading-5 text-slate-600 dark:text-slate-300">À chaque cycle, chaque personne reçoit une formation tirée au hasard parmi elles, sans répéter la précédente. Une formation échouée passe avant toute nouvelle.</p>
            {categories.length > 0 && <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Thèmes : {categories.map((c) => `${c.name} (${c.count})`).join(', ')}.</p>}
          </div>
        )}

        {!loading && !failed && courses.length > 0 && poolMode === 'MANUAL' && (
          <div className="space-y-5">
            {chosen.length > 0 && (
              <div className="rounded-xl border border-violet-200 bg-violet-50/50 p-4 dark:border-violet-500/30 dark:bg-violet-500/5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p aria-live="polite" className="text-sm font-semibold text-slate-950 dark:text-slate-100">Votre liste · {plural(chosen.length, 'formation', 'formations')}</p>
                  <button type="button" onClick={onClear} className="min-h-8 rounded-md px-2 text-sm font-medium text-slate-600 underline underline-offset-2 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300">Tout retirer</button>
                </div>
                {chosen.length > 1 && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{orderMatters ? 'L’ordre compte : montez ou descendez une formation pour changer sa place.' : 'Pour un tirage au hasard, l’ordre n’a pas d’importance.'}</p>}
                <ol className="mt-3 space-y-1.5">
                  {chosen.map((c, i) => (
                    <li key={c.id} className="flex items-center gap-2.5 rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
                      <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-violet-600 text-xs font-semibold text-white">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 dark:text-slate-100">{c.title}</span>
                      {chosen.length > 1 && orderMatters && (
                        <>
                          <button type="button" onClick={() => onMove(c.id, -1)} disabled={i === 0} aria-label={`Monter « ${c.title} »`} className="flex size-8 items-center justify-center rounded-md text-slate-500 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-30 dark:hover:bg-slate-800"><ArrowUp size={15} aria-hidden /></button>
                          <button type="button" onClick={() => onMove(c.id, 1)} disabled={i === chosen.length - 1} aria-label={`Descendre « ${c.title} »`} className="flex size-8 items-center justify-center rounded-md text-slate-500 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-30 dark:hover:bg-slate-800"><ArrowDown size={15} aria-hidden /></button>
                        </>
                      )}
                      <button type="button" onClick={() => onToggle(c.id)} aria-label={`Retirer « ${c.title} »`} className="flex size-8 items-center justify-center rounded-md text-slate-500 outline-none hover:bg-rose-50 hover:text-rose-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:hover:bg-rose-500/10"><X size={15} aria-hidden /></button>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {chosen.length > 1 && (
              <div>
                <p aria-hidden className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-200">Quelle formation pour chaque personne ?</p>
                <RadioList label="Choix de la formation parmi la liste" value={strategy} onChange={onStrategy} options={STRATEGIES.map((s) => ({ value: s.value, title: s.title, text: s.text }))} />
              </div>
            )}

            <div>
              <div className="flex flex-wrap items-center gap-3">
                {courses.length > 5 && (
                  <label className="relative min-w-0 flex-1 basis-56">
                    <Search size={15} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher une formation" aria-label="Rechercher une formation" className={`${inputClass} pl-10`} />
                  </label>
                )}
                <p aria-live="polite" className="text-sm text-slate-500 dark:text-slate-400">{chosen.length} choisie{chosen.length > 1 ? 's' : ''} sur {courses.length}</p>
              </div>
              {categories.length > 1 && (
                <div role="group" aria-label="Filtrer par thème" className="mt-3 flex flex-wrap gap-1.5">
                  {[{ name: null as string | null, label: 'Tous les thèmes' }, ...categories.map((c) => ({ name: c.name as string | null, label: `${c.name} · ${c.count}` }))].map((c) => (
                    <button key={c.name ?? 'all'} type="button" aria-pressed={category === c.name} onClick={() => setCategory(c.name)} className={`inline-flex min-h-9 items-center rounded-full px-3.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none ${category === c.name ? 'bg-slate-950 text-white dark:bg-slate-100 dark:text-slate-950' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'}`}>{c.label}</button>
                  ))}
                </div>
              )}
              {issue === 'pool-empty' && <div className="mt-3"><Problem>Choisissez au moins une formation pour continuer.</Problem></div>}
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {shown.map((c) => {
                  const position = trainingIds.indexOf(c.id);
                  const selected = position >= 0;
                  return (
                    <li key={c.id}>
                      <button type="button" aria-pressed={selected} onClick={() => onToggle(c.id)} className={`flex h-full min-h-14 w-full items-start gap-3 rounded-xl border p-3.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none ${selected ? 'border-violet-400 bg-violet-50/70 dark:border-violet-500/60 dark:bg-violet-500/10' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800'}`}>
                        <span aria-hidden className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border-2 ${selected ? 'border-violet-600 bg-violet-600 text-white' : 'border-slate-300 dark:border-slate-600'}`}>{selected && <Check size={12} strokeWidth={3} />}</span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold leading-5 text-slate-900 dark:text-slate-100">{c.title}</span>
                          {meta(c) && <span className="mt-0.5 block text-xs leading-4 text-slate-500 dark:text-slate-400">{meta(c)}</span>}
                          <span className="sr-only">{selected ? ` (choisie, position ${position + 1})` : ''}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {shown.length === 0 && <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">Aucune formation ne correspond à cette recherche.</p>}
            </div>
          </div>
        )}
        {issue === 'pool-no-course' && <Problem>Aucune formation publiée pour le moment : publiez-en une, ou choisissez-les vous-même.</Problem>}
      </fieldset>
    </div>
  );
}
