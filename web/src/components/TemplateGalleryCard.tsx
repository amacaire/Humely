"use client";

import { Copy, Eye, Globe2, Languages, MoreHorizontal, Pencil, Power, Star, TextCursorInput, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { TemplateThumbnail, type ThumbnailSource } from './TemplateThumbnail';
import { languageFlag, languageLabel } from '../lib/template-languages';
import { DropdownMenu } from './ui/DropdownMenu';

export type GalleryTemplate = ThumbnailSource & {
  name: string;
  category: string;
  language: string;
  isActive: boolean;
  organizationId: string | null;
  createdAt: string;
  updatedAt?: string;
  usageCount?: number;
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Shared card for the template galleries (tenant + admin × page/email templates, KB admin) — a live thumbnail up top,
 * metadata below, then one always-visible action row: the main action, the others in a menu. */
export function TemplateGalleryCard({
  template,
  subtitle,
  statusBadge,
  onPreview,
  onEdit,
  onDuplicate,
  onTranslate,
  onToggleActive,
  onDelete,
  deleteDisabledReason,
  favorite,
  onToggleFavorite,
  onRename,
  onDetails,
  /** GET path rendering the template exactly as stored (no re-sanitization) — see
   * PageTemplatesService/EmailTemplatesService.renderPreview. Omit only for content that has no
   * stored id yet. */
  remotePath,
  /** Escape hatch for a one-off, page-specific action (e.g. the admin gallery's temporary "send a
   * test" button) that doesn't belong in this shared card's own permanent button set. */
  extra,
}: {
  template: GalleryTemplate;
  subtitle: string;
  statusBadge?: { label: string; tone: 'draft' | 'active' | 'inactive' };
  onPreview: () => void;
  onEdit?: () => void;
  onDuplicate?: () => void;
  onTranslate?: () => void;
  onToggleActive?: () => void;
  onDelete?: () => void;
  /** Shown as the delete button's tooltip and disables it, instead of letting the person open a
   * confirmation that the server will reject anyway (e.g. a template still used by a campaign). */
  deleteDisabledReason?: string;
  /** Personal bookmark (library of one's own templates). */
  favorite?: boolean;
  onToggleFavorite?: () => void;
  onRename?: () => void;
  /** Description, category, language, status: the details page, for a template whose content opens in the Studio. */
  onDetails?: () => void;
  remotePath?: string;
  extra?: ReactNode;
}) {
  const badgeTone =
    statusBadge?.tone === 'draft' ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' : statusBadge?.tone === 'inactive' ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300';

  return (
    <article aria-label={template.name} className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 transition hover:shadow-md hover:shadow-slate-900/5">
      <button type="button" onClick={onPreview} aria-label={`Prévisualiser ${template.name}`} className="relative block w-full border-b border-slate-100 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 dark:border-slate-800">
        <TemplateThumbnail template={template} remotePath={remotePath} />
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/0 opacity-0 transition group-hover:bg-slate-950/30 group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none">
          <span className="flex items-center gap-1.5 rounded-lg bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 shadow"><Eye size={13} />Prévisualiser</span>
        </div>
        {template.organizationId === null && (
          <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-white/90 dark:bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-400 shadow-sm backdrop-blur"><Globe2 size={10} />Bibliothèque Humely</span>
        )}
      </button>

      {onToggleFavorite && (
        <button type="button" onClick={onToggleFavorite} aria-pressed={favorite} aria-label={favorite ? `Retirer « ${template.name} » des favoris` : `Ajouter « ${template.name} » aux favoris`} className={`absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 shadow-sm outline-none ring-1 ring-slate-200 backdrop-blur focus-visible:ring-2 focus-visible:ring-violet-400 dark:bg-slate-900/95 dark:ring-slate-700 ${favorite ? 'text-amber-500' : 'text-slate-400 opacity-0 hover:text-amber-500 group-hover:opacity-100 focus-visible:opacity-100'}`}><Star size={15} aria-hidden fill={favorite ? 'currentColor' : 'none'} /></button>
      )}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100" title={template.name}>{template.name}</p>
          {statusBadge && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeTone}`}>{statusBadge.label}</span>}
        </div>
        <p className="mt-1 line-clamp-2 min-h-[2.2em] text-xs text-slate-500 dark:text-slate-400">{subtitle || 'Aucune description.'}</p>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">{template.category}</span>
          <span className="flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-400" title={languageLabel(template.language)}>
            {languageFlag(template.language)} {template.language.toUpperCase()}
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span title={`Créé le ${formatDate(template.createdAt)}`}>{template.updatedAt ? `Modifié le ${formatDate(template.updatedAt)}` : formatDate(template.createdAt)}</span>
          {typeof template.usageCount === 'number' && (
            <span className={template.usageCount > 0 ? 'font-semibold text-slate-700 dark:text-slate-300' : ''}>
              {template.usageCount === 0 ? 'Jamais utilisé' : `${template.usageCount} campagne${template.usageCount > 1 ? 's' : ''}`}
            </span>
          )}
        </div>

        {/* Always visible — never revealed on hover only (invisible to touch, and focusable while invisible): the main action
            in full, the rest in a menu so the row stays one line however narrow the card. */}
        {(() => {
          const primary = onEdit ? { label: 'Modifier', icon: <Pencil size={13} aria-hidden />, run: onEdit } : onDuplicate ? { label: 'Dupliquer', icon: <Copy size={13} aria-hidden />, run: onDuplicate } : null;
          const items = [
            ...(onDetails ? [{ label: 'Informations', icon: <Pencil size={14} />, onClick: onDetails }] : []),
            ...(onRename ? [{ label: 'Renommer', icon: <TextCursorInput size={14} />, onClick: onRename }] : []),
            ...(onEdit && onDuplicate ? [{ label: 'Dupliquer', icon: <Copy size={14} />, onClick: onDuplicate }] : []),
            ...(onTranslate ? [{ label: 'Traduire', icon: <Languages size={14} />, onClick: onTranslate }] : []),
            ...(onToggleActive ? [{ label: template.isActive ? 'Désactiver' : 'Activer', icon: <Power size={14} />, onClick: onToggleActive }] : []),
            ...(onDelete ? (['separator'] as const) : []),
            ...(onDelete ? [{ label: 'Supprimer', hint: deleteDisabledReason, icon: <Trash2 size={14} />, onClick: onDelete, danger: true, disabled: Boolean(deleteDisabledReason) }] : []),
          ];
          if (!primary && !extra && items.length === 0) return null;
          return (
            <div className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
              {primary && <button type="button" onClick={primary.run} className="flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{primary.icon}{primary.label}</button>}
              {extra}
              {items.length > 0 && <span className="ml-auto"><DropdownMenu ariaLabel={`Autres actions pour ${template.name}`} trigger={<MoreHorizontal size={17} aria-hidden />} items={items} /></span>}
            </div>
          );
        })()}
      </div>
    </article>
  );
}
