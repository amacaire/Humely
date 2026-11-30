'use client';

import { AlertTriangle, BookOpen, Plus, Search, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useT } from '../../lib/i18n';
import { courseFacts, MAX_MANDATORY_COURSES, resolveSelection, searchCourses, sharedTitleIds, type CatalogCourse } from '../../lib/mandatory-courses';
import { focusRing, quietButton } from '../ui/button-styles';
import { inputClass } from '../ui/FormField';

/** The cover of a course when the catalogue has one; otherwise a quiet tile with its initial — never an invented picture. */
function Cover({ course }: { course: CatalogCourse | null }) {
  const [broken, setBroken] = useState(false);
  const base = 'flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl';
  if (course?.thumbnailUrl && !broken) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={course.thumbnailUrl} alt="" onError={() => setBroken(true)} className={`${base} object-cover ring-1 ring-slate-950/5 dark:ring-white/10`} />;
  }
  return <span aria-hidden className={`${base} bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400`}>{course ? <span className="text-sm font-bold">{course.title.trim().charAt(0).toUpperCase()}</span> : <AlertTriangle size={18} />}</span>;
}

/**
 * The courses assigned to every new employee, as a list you can read and change: the chosen ones as rows (what the catalogue says about each, a clear « Retirer »), and a
 * searchable picker for the others. Courses are told apart by id — two with the same title stay two rows, each with its own facts. A chosen course that is no longer published
 * is shown as such: the API would refuse to save it, so it has to be removed.
 */
export function MandatoryCourses({ ids, catalog, onChange, disabled, loading, loadError }: {
  ids: string[];
  catalog: CatalogCourse[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  loading?: boolean;
  loadError?: string | null;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const rowRefs = useRef(new Map<string, HTMLButtonElement>());
  const [announcement, setAnnouncement] = useState('');

  const selected = useMemo(() => resolveSelection(ids, catalog), [ids, catalog]);
  const shared = useMemo(() => sharedTitleIds(catalog), [catalog]);
  const chosen = useMemo(() => new Set(ids), [ids]);
  const available = useMemo(() => catalog.filter((c) => !chosen.has(c.id)), [catalog, chosen]);
  const results = useMemo(() => searchCourses(available, query), [available, query]);
  const full = ids.length >= MAX_MANDATORY_COURSES;

  const add = (course: CatalogCourse) => {
    if (full) return;
    onChange([...ids, course.id]);
    setAnnouncement(t('« {title} » ajouté aux cours obligatoires.', { title: course.title }));
    searchRef.current?.focus();
  };
  const remove = (id: string, title: string) => {
    const index = ids.indexOf(id);
    const next = ids.filter((x) => x !== id);
    onChange(next);
    setAnnouncement(t('« {title} » retiré des cours obligatoires.', { title }));
    // Focus stays in the list: on the row that took its place, else on the add button.
    const neighbour = next[index] ?? next[index - 1];
    window.setTimeout(() => (neighbour ? rowRefs.current.get(neighbour) : addRef.current)?.focus(), 0);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-slate-950 dark:text-slate-100" aria-live="polite">
          {ids.length === 0 ? t('Aucun cours obligatoire') : t('{count, plural, one {# cours obligatoire} other {# cours obligatoires}}', { count: ids.length })}
        </p>
        {!disabled && (
          <button ref={addRef} type="button" onClick={() => { setOpen((v) => !v); if (!open) window.setTimeout(() => searchRef.current?.focus(), 0); }} aria-expanded={open} aria-controls="mandatory-picker" className={quietButton}>
            {open ? <><X size={16} aria-hidden />{t('Fermer la liste')}</> : <><Plus size={16} aria-hidden />{t('Ajouter un cours')}</>}
          </button>
        )}
      </div>

      {loadError ? (
        <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"><AlertTriangle size={16} aria-hidden className="mt-1 shrink-0" />{loadError}</p>
      ) : loading ? (
        <div role="status" className="mt-4 h-20 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">{t('Chargement des cours…')}</span></div>
      ) : selected.length === 0 ? (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-dashed border-slate-300 px-4 py-5 dark:border-slate-700">
          <BookOpen size={20} aria-hidden className="mt-0.5 shrink-0 text-slate-400" />
          <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">{t('Les nouveaux employés ne reçoivent aucune formation automatiquement. Ajoutez les cours que chacun doit suivre dès son arrivée.')}</p>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
          {selected.map(({ id, course }) => {
            const facts = course ? courseFacts(course) : [];
            return (
              <li key={id} className="hub-reveal flex items-center gap-3 px-3.5 py-3">
                <Cover course={course} />
                <div className="min-w-0 flex-1">
                  {course ? (
                    <>
                      <p className="break-words text-sm font-semibold text-slate-950 dark:text-slate-100">{course.title}</p>
                      <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">{facts.join(' · ') || t('Aucune information complémentaire')}{shared.has(id) && <span className="ml-1.5 text-amber-800 dark:text-amber-300">· {t('Même titre qu’un autre cours')}</span>}</p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">{t('Cours indisponible')}</p>
                      <p className="text-xs leading-5 text-amber-900 dark:text-amber-200">{t('Ce cours n’est plus publié. Retirez-le pour pouvoir enregistrer.')}</p>
                    </>
                  )}
                </div>
                {!disabled && (
                  <button
                    type="button"
                    ref={(el) => { if (el) rowRefs.current.set(id, el); else rowRefs.current.delete(id); }}
                    onClick={() => remove(id, course?.title ?? t('Cours indisponible'))}
                    aria-label={t('Retirer {title}', { title: course?.title ?? t('Cours indisponible') })}
                    className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 hover:text-rose-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-rose-300 ${focusRing}`}
                  ><X size={15} aria-hidden /><span className="hidden sm:inline">{t('Retirer')}</span></button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {open && !disabled && !loading && !loadError && (
        <div id="mandatory-picker" className="hub-reveal mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-700 dark:bg-slate-950/40">
          <div className="relative">
            <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input ref={searchRef} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Rechercher un cours ou une catégorie')} aria-label={t('Rechercher un cours ou une catégorie')} className={inputClass({ icon: true })} />
          </div>
          <p className="mt-2.5 px-0.5 text-xs text-slate-600 dark:text-slate-400" aria-live="polite">
            {available.length === 0 ? t('Tous les cours publiés sont déjà obligatoires.') : query.trim() ? t('{count, plural, =0 {Aucun cours ne correspond} one {# cours correspond} other {# cours correspondent}} à « {query} »', { count: results.length, query: query.trim() }) : t('{count, plural, one {# cours disponible} other {# cours disponibles}}', { count: available.length })}
            {full && <span className="ml-1.5 font-semibold text-amber-800 dark:text-amber-300">· {t('Maximum atteint : {max} cours.', { max: MAX_MANDATORY_COURSES })}</span>}
          </p>
          {results.length > 0 && (
            <ul className="mt-2 max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-900">
              {results.map((course) => (
                <li key={course.id}>
                  <button type="button" onClick={() => add(course)} disabled={full} className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50 disabled:opacity-50 dark:hover:bg-slate-800 ${focusRing} focus-visible:ring-inset`}>
                    <Cover course={course} />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-medium text-slate-950 dark:text-slate-100">{course.title}</span>
                      <span className="block text-xs leading-5 text-slate-600 dark:text-slate-400">{courseFacts(course).join(' · ') || t('Aucune information complémentaire')}{shared.has(course.id) && <span className="ml-1.5 text-amber-800 dark:text-amber-300">· {t('Même titre qu’un autre cours')}</span>}</span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-violet-700 dark:text-violet-300"><Plus size={15} aria-hidden /><span className="sr-only sm:not-sr-only">{t('Ajouter')}</span><span className="sr-only">{course.title}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <span role="status" aria-live="polite" className="sr-only">{announcement}</span>
    </div>
  );
}
