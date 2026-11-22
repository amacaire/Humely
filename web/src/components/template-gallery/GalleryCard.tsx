"use client";

import { Copy, Eye, Languages, MoreHorizontal, Pencil, TextCursorInput, Trash2 } from 'lucide-react';
import { languageLabel } from '../../lib/template-languages';
import { FavoriteButton } from '../library/FavoriteButton';
import { TemplateThumbnail, type ThumbnailSource } from '../TemplateThumbnail';
import { DropdownMenu } from '../ui/DropdownMenu';
import { metaOf, type ItemLike } from './gallery-model';
import type { GalleryVocab } from './gallery-vocab';

export type GalleryItem = ItemLike & ThumbnailSource & { editorMode?: 'HTML' | 'VISUAL'; createdBy: string | null };

export type GalleryCardActions = {
  /** Own pages the person may edit. */
  onEdit?: () => void;
  onRename?: () => void;
  onDetails?: () => void;
  onDuplicate?: () => void;
  onTranslate?: () => void;
  onDelete?: () => void;
  deleteDisabledReason?: string;
};

const formatDate = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
/** Short form for the card (the year is in the tooltip): "22 nov." */
const formatShort = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

/**
 * One template of a gallery (a simulation page, an e-mail). The picture is the template itself — what appears after the click — large enough to recognise the brand or the portal it imitates; under it, the name, what is worth knowing
 * (a category that says something, a language when the gallery holds several, a description when there is one), then the actions: look at it, the main one (edit your own page, duplicate a library
 * page into yours), and the rest in a menu. The favourite star sits on the picture, always visible. What a page does not have, the card does not show.
 */
export function GalleryCard({ page, favorite, onToggleFavorite, onPreview, multiLanguage, actions, vocab, remoteBase }: { vocab: GalleryVocab; /** API path of the kind ("/page-templates"): its `:id/preview` renders the miniature. */ remoteBase: string; page: GalleryItem; favorite: boolean; onToggleFavorite: (id: string) => void; onPreview: (page: GalleryItem) => void; multiLanguage: boolean; actions: GalleryCardActions }) {
  const own = page.organizationId !== null;
  const meta = metaOf(page, languageLabel, multiLanguage);
  const draft = own && !page.isActive;
  const primary = actions.onEdit ? { label: 'Modifier', icon: <Pencil size={15} aria-hidden />, run: actions.onEdit } : actions.onDuplicate ? { label: 'Dupliquer', icon: <Copy size={15} aria-hidden />, run: actions.onDuplicate } : null;
  const items = [
    ...(actions.onDetails ? [{ label: 'Informations', icon: <Pencil size={14} />, onClick: actions.onDetails }] : []),
    ...(actions.onRename ? [{ label: 'Renommer', icon: <TextCursorInput size={14} />, onClick: actions.onRename }] : []),
    ...(actions.onEdit && actions.onDuplicate ? [{ label: 'Dupliquer', icon: <Copy size={14} />, onClick: actions.onDuplicate }] : []),
    ...(actions.onTranslate ? [{ label: 'Traduire', icon: <Languages size={14} />, onClick: actions.onTranslate }] : []),
    ...(actions.onDelete ? (['separator'] as const) : []),
    ...(actions.onDelete ? [{ label: 'Supprimer', hint: actions.deleteDisabledReason, icon: <Trash2 size={14} />, onClick: actions.onDelete, danger: true, disabled: Boolean(actions.deleteDisabledReason) }] : []),
  ];
  const used = typeof page.usageCount === 'number' && page.usageCount > 0 ? vocab.usedBy(page.usageCount) : own ? vocab.neverUsed : null;

  return (
    <article aria-label={page.name} className="group flex w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-shadow hover:shadow-lg hover:shadow-slate-900/5 motion-reduce:transition-none dark:border-slate-800 dark:bg-slate-900">
      <div className="relative">
        <button type="button" onClick={() => onPreview(page)} aria-label={`Prévisualiser ${page.name}`} className="relative block w-full border-b border-slate-100 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500 dark:border-slate-800">
          <TemplateThumbnail template={page} remotePath={`${remoteBase}/${page.id}/preview`} lazy {...vocab.thumbnail} />
          <span aria-hidden className="absolute inset-0 flex items-center justify-center bg-slate-950/0 opacity-0 transition group-hover:bg-slate-950/20 group-hover:opacity-100 motion-reduce:transition-none">
            <span className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 shadow dark:bg-slate-900 dark:text-slate-200"><Eye size={14} />Prévisualiser</span>
          </span>
        </button>
        {draft && <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-amber-800 shadow-sm ring-1 ring-amber-200 dark:bg-slate-900/95 dark:text-amber-300 dark:ring-amber-500/30">Brouillon</span>}
        <div className="absolute right-1.5 top-1.5"><FavoriteButton overlay name={page.name} favorite={favorite} onToggle={() => onToggleFavorite(page.id)} /></div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        {meta.length > 0 && <p className="text-sm text-slate-500 dark:text-slate-400">{meta.join(' · ')}</p>}
        <h3 className={`${meta.length > 0 ? 'mt-1.5' : ''} text-base font-semibold leading-snug tracking-tight text-slate-950 dark:text-slate-100`}>{page.name}</h3>
        {page.description && <p className="mt-1.5 line-clamp-2 text-sm leading-5 text-slate-600 dark:text-slate-400">{page.description}</p>}
        {page.subject && <p className="mt-1.5 flex gap-2 text-sm leading-5"><span className="shrink-0 text-slate-500 dark:text-slate-400">Objet</span><span className="min-w-0 truncate text-slate-800 dark:text-slate-200" title={page.subject}>{page.subject}</span></p>}
        {(own || used) && (
          <p className="mt-3 text-sm leading-5 text-slate-500 dark:text-slate-400" title={`Créée le ${formatDate(page.createdAt)}${page.updatedAt ? ` · modifiée le ${formatDate(page.updatedAt)}` : ''}`}>
            {own ? vocab.modified(formatShort(page.updatedAt ?? page.createdAt)) : null}{own && used ? ' · ' : ''}{used}
          </p>
        )}

        <div className="mt-auto flex items-center gap-2 pt-5">
          <button type="button" onClick={() => onPreview(page)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><Eye size={15} aria-hidden />Aperçu</button>
          {primary && <button type="button" onClick={primary.run} className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-slate-950 px-3.5 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500">{primary.icon}{primary.label}</button>}
          {items.length > 0 && <DropdownMenu ariaLabel={`Autres actions pour ${page.name}`} triggerClassName="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800" trigger={<MoreHorizontal size={17} aria-hidden />} items={items} />}
        </div>
      </div>
    </article>
  );
}
