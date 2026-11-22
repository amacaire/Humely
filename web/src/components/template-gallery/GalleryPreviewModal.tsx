"use client";

import { ChevronLeft, ChevronRight, Copy, Pencil, RefreshCw, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { languageLabel } from '../../lib/template-languages';
import { FavoriteButton } from '../library/FavoriteButton';
import { TemplatePreview } from '../TemplatePreview';
import { metaOf } from './gallery-model';
import type { GalleryVocab } from './gallery-vocab';
import type { GalleryItem } from './GalleryCard';

/**
 * Look at a template (a page as it appears after the click, an e-mail as it is received), without leaving the gallery: the same list can be walked with Précédent / Suivant (or the arrow keys), the favourite and the main action
 * are here too, and on a phone the action stays at the bottom. The page is shown inert: the preview endpoint renders the stored body with its forms neutralised.
 */
export function GalleryPreviewModal({
  page, onClose, favorite, onToggleFavorite, neighbours, onNavigate, onEdit, onDuplicate, multiLanguage, vocab, remoteBase,
}: {
  vocab: GalleryVocab;
  /** API path of the kind ("/page-templates"): its `:id/preview` renders the template inert. */
  remoteBase: string;
  page: GalleryItem;
  onClose: () => void;
  favorite: boolean;
  onToggleFavorite: () => void;
  neighbours: { index: number; total: number; previous: GalleryItem | null; next: GalleryItem | null };
  onNavigate: (page: GalleryItem) => void;
  /** The main action, when the person may take it: edit one's own page, or duplicate a library page into one's own. */
  onEdit?: () => void;
  onDuplicate?: () => void;
  multiLanguage: boolean;
}) {
  const { data, isLoading, error, refetch } = useQuery<{ html: string; subject?: string }>({ queryKey: ['template-gallery-preview', remoteBase, page.id], queryFn: () => apiFetch(`${remoteBase}/${page.id}/preview`), retry: false });
  const meta = metaOf(page, languageLabel, multiLanguage);
  const draft = page.organizationId !== null && !page.isActive;

  const panel = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const live = useRef({ neighbours, onNavigate, onClose });
  useEffect(() => { live.current = { neighbours, onNavigate, onClose }; });
  // Focus moves into the preview and comes back to what opened it; Tab stays inside while it is open.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeButton.current?.focus();
    return () => opener?.focus?.();
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const { neighbours: around, onNavigate: go, onClose: close } = live.current;
      if (event.key === 'Escape') { close(); return; }
      const target = event.target as HTMLElement | null;
      const inField = target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName);
      if ((event.key === 'ArrowRight' || event.key === 'ArrowLeft') && !inField && !event.altKey && !event.metaKey && !event.ctrlKey) {
        const to = event.key === 'ArrowRight' ? around.next : around.previous;
        if (to) { event.preventDefault(); go(to); }
        return;
      }
      if (event.key !== 'Tab' || !panel.current) return;
      const focusable = Array.from(panel.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), select, input, textarea, iframe, [tabindex]:not([tabindex="-1"])'));
      if (focusable.length === 0) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, []);

  const navButton = 'flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800';
  const action = onEdit ? { label: 'Modifier', icon: <Pencil size={15} aria-hidden />, run: onEdit } : onDuplicate ? { label: 'Dupliquer', icon: <Copy size={15} aria-hidden />, run: onDuplicate } : null;
  const actionClass = 'inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500';
  const hasNav = neighbours.index >= 0 && neighbours.total > 1;

  return (
    <div className="fixed inset-0 z-[95] flex items-stretch justify-center bg-slate-950/50 p-0 sm:p-6" role="dialog" aria-modal="true" aria-label={`Aperçu — ${page.name}`}>
      <button type="button" tabIndex={-1} aria-label="Fermer l’aperçu" onClick={onClose} className="absolute inset-0 cursor-default" />
      <div ref={panel} className="relative flex w-full max-w-6xl flex-col overflow-hidden bg-white shadow-2xl sm:rounded-2xl dark:bg-slate-900">
        <header className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6 dark:border-slate-800">
          <div className="min-w-0">
            {(meta.length > 0 || draft) && <p className="text-sm text-slate-500 dark:text-slate-400">{[...meta, draft ? 'Brouillon' : null].filter(Boolean).join(' · ')}</p>}
            <h2 className="mt-1 text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{page.name}</h2>
            {page.description && <p className="mt-1 line-clamp-2 max-w-3xl text-sm leading-5 text-slate-500 dark:text-slate-400">{page.description}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {hasNav && (
              <div className="mr-1 hidden items-center sm:flex" role="group" aria-label={vocab.browse}>
                <button type="button" onClick={() => neighbours.previous && onNavigate(neighbours.previous)} disabled={!neighbours.previous} aria-label={vocab.previous} title={`${vocab.previous} (←)`} className={navButton}><ChevronLeft size={18} aria-hidden /></button>
                <span className="min-w-12 text-center text-sm tabular-nums text-slate-500 dark:text-slate-400" aria-live="polite">{neighbours.index + 1} / {neighbours.total}</span>
                <button type="button" onClick={() => neighbours.next && onNavigate(neighbours.next)} disabled={!neighbours.next} aria-label={vocab.next} title={`${vocab.next} (→)`} className={navButton}><ChevronRight size={18} aria-hidden /></button>
              </div>
            )}
            <FavoriteButton name={page.name} favorite={favorite} onToggle={onToggleFavorite} />
            {action && <button type="button" onClick={action.run} className={`${actionClass} ml-1 hidden sm:inline-flex`}>{action.icon}{action.label}</button>}
            <button ref={closeButton} type="button" onClick={onClose} aria-label="Fermer" className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:bg-slate-800"><X size={18} aria-hidden /></button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-auto bg-slate-100/70 p-3 sm:p-6 dark:bg-slate-800">
          <div className="mx-auto max-w-5xl">
            {isLoading && <div role="status" className="h-80 animate-pulse rounded-xl bg-white motion-reduce:animate-none dark:bg-slate-900"><span className="sr-only">Chargement de l’aperçu…</span></div>}
            {error && (
              <div role="alert" className="mx-auto max-w-md rounded-xl bg-white py-10 text-center text-sm dark:bg-slate-900">
                <p className="font-semibold text-slate-900 dark:text-slate-100">Aperçu indisponible.</p>
                <p className="mt-1 text-slate-500 dark:text-slate-400">{vocab.previewError}</p>
                <button type="button" onClick={() => { void refetch(); }} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-4 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><RefreshCw size={15} aria-hidden />Réessayer</button>
              </div>
            )}
            {data && <TemplatePreview key={page.id} html={data.html} subject={page.subject !== undefined ? data.subject ?? page.subject : undefined} defaultDevice={typeof window !== 'undefined' && window.innerWidth < 640 ? 'mobile' : 'desktop'} />}
            {data && <p className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400">{vocab.previewNote}</p>}
          </div>
        </div>

        {/* A phone: the action stays under the thumb. */}
        {(action || hasNav) && (
          <div className="flex items-center gap-2 border-t border-slate-100 p-3 sm:hidden dark:border-slate-800">
            {hasNav && (
              <>
                <button type="button" onClick={() => neighbours.previous && onNavigate(neighbours.previous)} disabled={!neighbours.previous} aria-label={vocab.previous} className={`${navButton} border border-slate-200 dark:border-slate-700`}><ChevronLeft size={18} aria-hidden /></button>
                <button type="button" onClick={() => neighbours.next && onNavigate(neighbours.next)} disabled={!neighbours.next} aria-label={vocab.next} className={`${navButton} border border-slate-200 dark:border-slate-700`}><ChevronRight size={18} aria-hidden /></button>
              </>
            )}
            {action && <button type="button" onClick={action.run} className={`${actionClass} min-h-11 flex-1`}>{action.icon}{action.label}</button>}
          </div>
        )}
      </div>
    </div>
  );
}
