"use client";

import { Eye, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useT } from '../../lib/i18n';
import type { LibraryCard } from '../../lib/learning-types';
import { TemplateThumbnail } from '../TemplateThumbnail';
import { DifficultyMeter } from './DifficultyMeter';
import { FavoriteButton } from './FavoriteButton';
import { CATEGORY_LABEL, templateHref } from './library-meta';
import { blurbOf } from './library-model';

/**
 * One scenario of the library. The picture is the e-mail itself — what the person will receive — large enough to recognise it; under it, who it pretends to be and its subject (the two lines
 * that tell scenarios apart), one sentence about it, and two actions: look at it, or use it. The favourite star sits on the picture, always visible. What a template does not have, the card
 * simply does not show.
 */
export function LibraryTemplateCard({ card, favorite, onToggleFavorite, onPreview, canUse }: { card: LibraryCard; favorite: boolean; onToggleFavorite: (id: string) => void; onPreview: (card: LibraryCard) => void; canUse: boolean }) {
  const t = useT();
  const blurb = blurbOf(card, t);
  return (
    <article className="group flex w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-shadow hover:shadow-lg hover:shadow-slate-900/5 motion-reduce:transition-none dark:border-slate-800 dark:bg-slate-900">
      <div className="relative">
        <button type="button" onClick={() => onPreview(card)} aria-label={t('Aperçu de {name}', { name: card.name })} className="relative block w-full border-b border-slate-100 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500 dark:border-slate-800">
          <TemplateThumbnail template={{ id: card.id, contentType: 'HTML', body: '' }} remotePath={`/library/templates/${card.id}/thumbnail?view=email`} designWidth={640} reflowPlain lazy />
          <span aria-hidden className="absolute inset-0 flex items-center justify-center bg-slate-950/0 opacity-0 transition group-hover:bg-slate-950/20 group-hover:opacity-100 motion-reduce:transition-none">
            <span className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 shadow dark:bg-slate-900 dark:text-slate-200"><Eye size={14} />{t('Prévisualiser')}</span>
          </span>
        </button>
        {card.recommended && (
          <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-amber-800 shadow-sm ring-1 ring-amber-200 dark:bg-slate-900/95 dark:text-amber-300 dark:ring-amber-500/30"><Sparkles size={12} aria-hidden />{t('Recommandé')}</span>
        )}
        <div className="absolute right-1.5 top-1.5"><FavoriteButton overlay name={card.name} favorite={favorite} onToggle={() => onToggleFavorite(card.id)} /></div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
          <span>{t(CATEGORY_LABEL[card.libraryCategory])}</span>
          <DifficultyMeter level={card.difficulty} />
        </p>
        <h3 className="mt-2.5 text-base font-semibold leading-snug tracking-tight text-slate-950 dark:text-slate-100">{card.name}</h3>
        {blurb && <p className="mt-1.5 line-clamp-2 text-sm leading-5 text-slate-600 dark:text-slate-400">{blurb}</p>}

        {(card.subject || card.senderName) && (
          <dl className="mt-4 space-y-1 border-t border-slate-100 pt-3 text-sm leading-5 dark:border-slate-800">
            {card.senderName && <div className="flex gap-2"><dt className="shrink-0 text-slate-500 dark:text-slate-400">{t('De')}</dt><dd className="min-w-0 truncate font-medium text-slate-800 dark:text-slate-200" title={card.senderName}>{card.senderName}</dd></div>}
            {card.subject && <div className="flex gap-2"><dt className="shrink-0 text-slate-500 dark:text-slate-400">{t('Objet')}</dt><dd className="min-w-0 truncate text-slate-800 dark:text-slate-200" title={card.subject}>{card.subject}</dd></div>}
          </dl>
        )}

        <div className="mt-auto flex gap-2 pt-5">
          <button type="button" onClick={() => onPreview(card)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><Eye size={15} aria-hidden />{t('Aperçu')}</button>
          {canUse && <Link href={templateHref(card)} className="inline-flex min-h-10 flex-1 items-center justify-center whitespace-nowrap rounded-xl bg-slate-950 px-3.5 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500">{t('Utiliser ce modèle')}</Link>}
        </div>
      </div>
    </article>
  );
}
