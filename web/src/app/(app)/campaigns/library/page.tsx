"use client";

import { Search, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LibraryPreviewModal } from '../../../../components/library/LibraryPreviewModal';
import { LibraryTemplateCard } from '../../../../components/library/LibraryTemplateCard';
import { CATEGORY_LABEL, CATEGORY_ORDER, DIFFICULTY } from '../../../../components/library/library-meta';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import type { LibraryCard, LibraryDifficulty } from '../../../../lib/learning-types';

type CategoryFilter = 'ALL' | 'RECOMMENDED' | (typeof CATEGORY_ORDER)[number];
type SortMode = 'recent' | 'name_asc' | 'name_desc';

export default function TemplateLibraryPage() {
  const { hasPermission } = useAuth();
  const canUse = hasPermission('campaigns.create');
  const [category, setCategory] = useState<CategoryFilter>('ALL');
  const [difficulty, setDifficulty] = useState<LibraryDifficulty | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortMode>('recent');
  const [previewing, setPreviewing] = useState<LibraryCard | null>(null);

  const { data: cards = [], isLoading, error } = useQuery<LibraryCard[]>({ queryKey: ['library-templates'], queryFn: () => apiFetch('/library/templates') });

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = cards
      .filter((c) => (category === 'ALL' ? true : category === 'RECOMMENDED' ? c.recommended : c.libraryCategory === category))
      .filter((c) => difficulty === 'ALL' || c.difficulty === difficulty)
      .filter((c) => !term || `${c.name} ${c.description} ${c.tags.join(' ')} ${c.objective ?? ''}`.toLowerCase().includes(term));
    return [...list].sort((a, b) => {
      if (sort === 'name_asc') return a.name.localeCompare(b.name);
      if (sort === 'name_desc') return b.name.localeCompare(a.name);
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    });
  }, [cards, category, difficulty, search, sort]);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of cards) map.set(c.libraryCategory, (map.get(c.libraryCategory) ?? 0) + 1);
    return map;
  }, [cards]);
  const recommendedCount = cards.filter((c) => c.recommended).length;
  const categoryOptions: Array<[CategoryFilter, string, number]> = [
    ['ALL', 'Toutes les catégories', cards.length],
    ['RECOMMENDED', 'Recommandés', recommendedCount],
    ...CATEGORY_ORDER.filter((c) => (counts.get(c) ?? 0) > 0).map((c) => [c, CATEGORY_LABEL[c], counts.get(c) ?? 0] as [CategoryFilter, string, number]),
  ];
  const selectClass = 'h-10 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300';
  const filtersActive = category !== 'ALL' || difficulty !== 'ALL' || search.trim() !== '';
  const resetFilters = () => { setCategory('ALL'); setDifficulty('ALL'); setSearch(''); };

  return (
    <div className="space-y-5">
      <header className="min-w-0">
        <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Modèles de campagnes</h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">Des simulations prêtes à l’emploi, conçues par Humely : l’e-mail, la page après le clic, les indices à repérer et le quiz. Prévisualisez-les sans rien envoyer, puis utilisez-en un pour préparer une campagne.</p>
      </header>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-2 lg:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search size={15} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <label htmlFor="library-search" className="sr-only">Rechercher un modèle</label>
            <input id="library-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nom, thème, mot-clé…" className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
          </div>
          {/* On a phone the selects share rows instead of each taking a full line. */}
          <div className="grid grid-cols-2 gap-2 lg:flex">
            <label htmlFor="library-category" className="sr-only">Catégorie</label>
            <select id="library-category" value={category} onChange={(e) => setCategory(e.target.value as CategoryFilter)} className={`${selectClass} col-span-2 sm:col-span-1`}>
              {categoryOptions.map(([key, label, count]) => <option key={key} value={key}>{label} ({count})</option>)}
            </select>
            <label htmlFor="library-difficulty" className="sr-only">Difficulté</label>
            <select id="library-difficulty" value={difficulty} onChange={(e) => setDifficulty(e.target.value as LibraryDifficulty | 'ALL')} className={selectClass}>
              <option value="ALL">Tous niveaux</option>
              {(Object.keys(DIFFICULTY) as LibraryDifficulty[]).map((d) => <option key={d} value={d}>{DIFFICULTY[d].label}</option>)}
            </select>
            <label htmlFor="library-sort" className="sr-only">Trier</label>
            <select id="library-sort" value={sort} onChange={(e) => setSort(e.target.value as SortMode)} className={selectClass}>
              <option value="recent">Plus récents</option>
              <option value="name_asc">Nom (A → Z)</option>
              <option value="name_desc">Nom (Z → A)</option>
            </select>
          </div>
        </div>
      </div>

      {isLoading && <div role="status" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-96 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />)}<span className="sr-only">Chargement de la bibliothèque…</span></div>}
      {error && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">La bibliothèque n’a pas pu se charger. Rechargez la page ; si le problème persiste, contactez le support.</p>}
      {!isLoading && !error && filtered.length > 0 && (
        <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <p aria-live="polite">{filtered.length} modèle{filtered.length > 1 ? 's' : ''}{filtered.length < cards.length ? ` sur ${cards.length}` : ''}{recommendedCount > 0 && category === 'ALL' && !filtersActive ? <> · <Sparkles size={12} aria-hidden className="inline -mt-0.5 text-amber-500" /> {recommendedCount} recommandé{recommendedCount > 1 ? 's' : ''} pour votre organisation</> : null}</p>
          {filtersActive && <button type="button" onClick={resetFilters} className="font-semibold text-violet-700 hover:underline dark:text-violet-300">Réinitialiser les filtres</button>}
        </div>
      )}
      {!isLoading && !error && cards.length > 0 && filtered.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Aucun modèle ne correspond à ces filtres.</p>
          <button type="button" onClick={resetFilters} className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Réinitialiser les filtres</button>
        </div>
      )}
      {!isLoading && !error && cards.length === 0 && <p className="rounded-2xl border border-dashed border-slate-300 px-6 py-12 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">La bibliothèque Humely ne propose aucun modèle pour l’instant.</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {filtered.map((card) => <LibraryTemplateCard key={card.id} card={card} canUse={canUse} onPreview={setPreviewing} />)}
      </div>

      {previewing && <LibraryPreviewModal card={previewing} canUse={canUse} onClose={() => setPreviewing(null)} />}
    </div>
  );
}
