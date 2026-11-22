"use client";

import { RefreshCw, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LibraryPreviewModal } from '../../../../components/library/LibraryPreviewModal';
import { LibraryTemplateCard } from '../../../../components/library/LibraryTemplateCard';
import { ActiveFilters, LibraryToolbar, type CategoryOption } from '../../../../components/library/LibraryToolbar';
import { CATEGORY_LABEL, CATEGORY_ORDER, DIFFICULTY } from '../../../../components/library/library-meta';
import { countByCategory, countByDifficulty, filterCards, isFiltering, neighboursOf, NO_FILTERS, pageOf, type Filters } from '../../../../components/library/library-model';
import { useTemplateFavorites } from '../../../../components/studio/template-library';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useT } from '../../../../lib/i18n';
import type { LibraryCard } from '../../../../lib/learning-types';

/** A card while the library loads: the same frame as a real one (picture, three lines, two buttons), so nothing jumps when the templates arrive. */
function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="animate-pulse bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" style={{ aspectRatio: '10 / 7' }} />
      <div className="space-y-3 p-5">
        <div className="h-3.5 w-1/3 rounded bg-slate-100 dark:bg-slate-800" />
        <div className="h-4 w-3/4 rounded bg-slate-100 dark:bg-slate-800" />
        <div className="h-3.5 w-full rounded bg-slate-100 dark:bg-slate-800" />
        <div className="h-10 w-full rounded-xl bg-slate-100 pt-5 dark:bg-slate-800" />
      </div>
    </div>
  );
}

export default function TemplateLibraryPage() {
  const t = useT();
  const { hasPermission } = useAuth();
  const canUse = hasPermission('campaigns.create');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [pages, setPages] = useState(1);
  const [previewing, setPreviewing] = useState<LibraryCard | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const { data: cards = [], isLoading, isError, refetch } = useQuery<LibraryCard[]>({ queryKey: ['library-templates'], queryFn: () => apiFetch('/library/templates'), retry: 1 });
  const favorites = useTemplateFavorites('scenario');

  // Changing what is looked for brings the list back to its first screen.
  const update = (patch: Partial<Filters>) => { setFilters((f) => ({ ...f, ...patch })); setPages(1); };
  const reset = () => { setFilters((f) => ({ ...NO_FILTERS, sort: f.sort })); setPages(1); };
  const toggleFavorite = (id: string) => {
    const card = cards.find((c) => c.id === id);
    if (card) setAnnouncement(favorites.ids.has(id) ? t('« {name} » retiré des favoris.', { name: card.name }) : t('« {name} » ajouté aux favoris.', { name: card.name }));
    favorites.toggle(id);
  };

  const filtered = useMemo(() => filterCards(cards, filters, favorites.ids), [cards, filters, favorites.ids]);
  const { shown, rest } = pageOf(filtered, pages);
  const categoryCounts = useMemo(() => countByCategory(cards), [cards]);
  const difficultyCounts = useMemo(() => countByDifficulty(cards), [cards]);
  const recommendedCount = cards.filter((c) => c.recommended).length;
  const favoritesCount = cards.filter((c) => favorites.ids.has(c.id)).length;
  const categories: CategoryOption[] = [
    { key: 'ALL', label: t('Tous'), count: cards.length },
    ...(recommendedCount > 0 ? [{ key: 'RECOMMENDED' as const, label: t('Recommandés'), count: recommendedCount }] : []),
    ...CATEGORY_ORDER.filter((c) => (categoryCounts.get(c) ?? 0) > 0).map((c) => ({ key: c, label: t(CATEGORY_LABEL[c]), count: categoryCounts.get(c) ?? 0 })),
  ];

  const narrowed = isFiltering(filters);
  const chips = [
    filters.category !== 'ALL' ? { key: 'category', label: categories.find((c) => c.key === filters.category)?.label ?? '', remove: () => update({ category: 'ALL' }) } : null,
    filters.difficulty !== 'ALL' ? { key: 'difficulty', label: t('Difficulté : {level}', { level: t(DIFFICULTY[filters.difficulty].label) }), remove: () => update({ difficulty: 'ALL' }) } : null,
    filters.search.trim() ? { key: 'search', label: `« ${filters.search.trim()} »`, remove: () => update({ search: '' }) } : null,
    filters.favoritesOnly ? { key: 'favorites', label: t('Mes favoris'), remove: () => update({ favoritesOnly: false }) } : null,
  ].filter((c): c is { key: string; label: string; remove: () => void } => c !== null);

  const count = filtered.length < cards.length ? t('{count, plural, one {{count} modèle sur {total}} other {{count} modèles sur {total}}}', { count: filtered.length, total: cards.length }) : t('{count, plural, one {{count} modèle} other {{count} modèles}}', { count: filtered.length });
  const noFavoriteAtAll = filters.favoritesOnly && favoritesCount === 0 && chips.length === 1;

  return (
    <div className="space-y-6">
      <header className="min-w-0">
        <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Modèles de campagnes')}</h2>
        <p className="mt-2 max-w-2xl text-[15px] leading-6 text-slate-500 dark:text-slate-400">{t('Des simulations prêtes à l’emploi, conçues par Humely. Parcourez-les, regardez l’e-mail et la page sans rien envoyer, puis utilisez-en une pour préparer une campagne.')}</p>
      </header>

      {!isError && (isLoading || cards.length > 0) && <LibraryToolbar filters={filters} onChange={update} categories={categories} difficultyCounts={difficultyCounts} favoritesCount={favoritesCount} />}

      <p className="sr-only" aria-live="polite">{announcement}</p>

      {isLoading && <div role="status" className="grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <CardSkeleton key={i} />)}<span className="sr-only">{t('Chargement de la bibliothèque…')}</span></div>}

      {isError && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-5 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200">
          <p className="font-semibold">{t('La bibliothèque n’a pas pu se charger.')}</p>
          <p className="mt-1">{t('Vérifiez votre connexion, puis réessayez. Si le problème persiste, contactez le support.')}</p>
          <button type="button" onClick={() => { void refetch(); }} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 text-sm font-semibold text-rose-800 hover:bg-rose-50 dark:border-rose-500/30 dark:bg-slate-900 dark:text-rose-200"><RefreshCw size={15} aria-hidden />{t('Réessayer')}</button>
        </div>
      )}

      {!isLoading && !isError && cards.length === 0 && <p className="rounded-2xl border border-dashed border-slate-300 px-6 py-14 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">{t('La bibliothèque Humely ne propose aucun modèle pour l’instant.')}</p>}

      {!isLoading && !isError && cards.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p aria-live="polite" className="text-sm text-slate-500 dark:text-slate-400">{count}</p>
            <ActiveFilters chips={chips} onReset={reset} />
          </div>

          {favorites.failed && <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{t('Vos favoris n’ont pas pu être chargés : les étoiles peuvent être inexactes. Rechargez la page pour réessayer.')}</p>}

          {filtered.length === 0 ? (
            noFavoriteAtAll ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
                <span aria-hidden className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-500 dark:bg-amber-500/10"><Star size={20} /></span>
                <p className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">{t('Vous n’avez pas encore de favori')}</p>
                <p className="mx-auto mt-1 max-w-md text-sm leading-5 text-slate-500 dark:text-slate-400">{t('Touchez l’étoile d’un modèle pour le garder ici : vous le retrouverez en un clic, sans refaire votre recherche.')}</p>
                <button type="button" onClick={() => update({ favoritesOnly: false })} className="mt-5 inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{t('Voir tous les modèles')}</button>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
                <p className="text-base font-semibold text-slate-900 dark:text-slate-100">{filters.favoritesOnly ? t('Aucun de vos favoris ne correspond à ces filtres.') : t('Aucun modèle ne correspond à votre recherche.')}</p>
                <p className="mx-auto mt-1 max-w-md text-sm leading-5 text-slate-500 dark:text-slate-400">{t('Essayez un autre mot, une autre catégorie ou une autre difficulté.')}</p>
                {narrowed && <button type="button" onClick={reset} className="mt-5 inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{t('Réinitialiser les filtres')}</button>}
              </div>
            )
          ) : (
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((card) => (
                <li key={card.id} className="flex min-w-0"><LibraryTemplateCard card={card} favorite={favorites.ids.has(card.id)} onToggleFavorite={toggleFavorite} canUse={canUse} onPreview={setPreviewing} /></li>
              ))}
            </ul>
          )}

          {rest > 0 && (
            <div className="text-center">
              <button type="button" onClick={() => setPages((n) => n + 1)} className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{t('{count, plural, one {Afficher le modèle restant} other {Afficher les {count} modèles restants}}', { count: rest })}</button>
            </div>
          )}
        </>
      )}

      {previewing && (
        <LibraryPreviewModal
          card={previewing}
          canUse={canUse}
          favorite={favorites.ids.has(previewing.id)}
          onToggleFavorite={() => toggleFavorite(previewing.id)}
          neighbours={neighboursOf(filtered, previewing.id)}
          onNavigate={setPreviewing}
          onClose={() => setPreviewing(null)}
        />
      )}
    </div>
  );
}
