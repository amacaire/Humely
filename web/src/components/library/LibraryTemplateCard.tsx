"use client";

import { Clock, Eye, Flag, Mail, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { TemplateThumbnail } from '../TemplateThumbnail';
import type { LibraryCard } from '../../lib/learning-types';
import { CATEGORY_LABEL, DIFFICULTY, objectiveLabel, templateHref } from './library-meta';

export function LibraryTemplateCard({ card, onPreview, canUse }: { card: LibraryCard; onPreview: (card: LibraryCard) => void; canUse: boolean }) {
  const difficulty = DIFFICULTY[card.difficulty];
  const objective = objectiveLabel(card.objective);
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 transition-shadow hover:shadow-lg hover:shadow-slate-900/5 motion-reduce:transition-none">
      <button type="button" onClick={() => onPreview(card)} aria-label={`Aperçu de ${card.name}`} className="relative block w-full border-b border-slate-100 dark:border-slate-800 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500">
        <TemplateThumbnail template={{ id: card.id, contentType: 'HTML', body: '' }} remotePath={`/library/templates/${card.id}/thumbnail`} />
        <span className="absolute inset-0 flex items-center justify-center bg-slate-950/0 opacity-0 transition group-hover:bg-slate-950/30 group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none"><span className="flex items-center gap-1.5 rounded-lg bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 shadow"><Eye size={13} aria-hidden />Prévisualiser</span></span>
      </button>
      <div className="flex flex-1 flex-col p-4">
      <div className="flex items-start justify-between gap-3">
        <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">{CATEGORY_LABEL[card.libraryCategory]}</span>
        <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${difficulty.chip}`}>
          <span aria-hidden className="flex gap-0.5">{Array.from({ length: 4 }, (_, i) => <span key={i} className={`h-1.5 w-1.5 rounded-full ${i < difficulty.dots ? 'bg-current' : 'bg-current opacity-20'}`} />)}</span>
          {difficulty.label}
        </span>
      </div>

      <h3 className="mt-3 flex items-start gap-1.5 text-[15px] font-bold leading-snug text-slate-900 dark:text-slate-100">
        {card.recommended && <Sparkles size={14} className="mt-1 shrink-0 text-amber-500" aria-label="Recommandé" />}
        {card.name}
      </h3>
      {objective && <p className="mt-2 text-[13px] leading-5 text-slate-600 dark:text-slate-400"><span className="font-semibold text-slate-800 dark:text-slate-200">Objectif : </span>{objective}</p>}

      <dl className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
        {card.estimatedMinutes ? <div className="flex items-center gap-1.5"><Clock size={13} aria-hidden /><dt className="sr-only">Durée</dt><dd>{card.estimatedMinutes} min</dd></div> : null}
        <div className="flex items-center gap-1.5"><Mail size={13} aria-hidden /><dt className="sr-only">Canal</dt><dd>{card.channel === 'EMAIL' ? 'E-mail' : card.channel}</dd></div>
        {card.redFlagCount > 0 ? <div className="flex items-center gap-1.5"><Flag size={13} aria-hidden /><dt className="sr-only">Indices</dt><dd>{card.redFlagCount} indice{card.redFlagCount > 1 ? 's' : ''} à repérer</dd></div> : null}
      </dl>

      {card.tags.length > 0 && <div className="mt-3 mb-1 flex flex-wrap gap-1.5">{card.tags.slice(0, 3).map((tag) => <span key={tag} className="rounded-full bg-slate-50 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">#{tag}</span>)}</div>}

      <div className="mt-auto flex gap-2 pt-4">
        <button type="button" onClick={() => onPreview(card)} className="flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-300 outline-offset-2 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500"><Eye size={14} aria-hidden />Aperçu</button>
        {canUse && <Link href={templateHref(card)} className="flex min-h-10 flex-1 items-center justify-center whitespace-nowrap rounded-xl bg-slate-950 px-3.5 text-xs font-semibold text-white outline-offset-2 hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500 focus-visible:outline-2 focus-visible:outline-violet-500">Utiliser ce modèle</Link>}
      </div>
      </div>
    </article>
  );
}
