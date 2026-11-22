"use client";

import { ArrowLeft, Code2, Copy, Languages, LayoutGrid, MoreHorizontal, Star, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { languageLabel } from '../../lib/template-languages';
import { DropdownMenu } from '../ui/DropdownMenu';
import { primaryClass, secondaryClass } from '../campaign-wizard/ui';
import { sinceWords, statusWords } from './detail-model';

/**
 * Who this template is, in one glance: its name, whether campaigns can use it, where it is filed, when it last changed — and the one action that matters (open it in the Studio),
 * with the star and the rarely-needed actions beside it. What can be edited is below; nothing on this line is a form field.
 */
export function DetailHeader({ name, isActive, category, language, updatedAt, now, system, primary, favorite, onFavorite, menu }: {
  name: string; isActive: boolean; category: string; language: string; updatedAt: string; now: number; system: boolean;
  primary: { kind: 'studio' | 'code' | 'duplicate'; onClick: () => void; pending?: boolean };
  favorite: boolean; onFavorite: () => void;
  menu: Array<{ label: string; icon: React.ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean; hint?: string } | 'separator'>;
}) {
  const status = statusWords(isActive);
  const cta = {
    studio: { icon: <LayoutGrid size={16} aria-hidden />, label: 'Ouvrir dans le Studio' },
    code: { icon: <Code2 size={16} aria-hidden />, label: 'Modifier le code' },
    duplicate: { icon: <Copy size={16} aria-hidden />, label: 'Dupliquer pour modifier' },
  }[primary.kind];
  return (
    <header>
      <Link href="/email-templates" className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft size={15} aria-hidden />Modèles d’e-mails</Link>
      <div className="mt-1 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-80">
          <h2 className="break-words text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{name}</h2>
          <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] text-slate-500 dark:text-slate-400">
            {system
              ? <span className="font-medium text-slate-700 dark:text-slate-300">Modèle Humely (lecture seule)</span>
              : <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300"><span aria-hidden className={`h-2 w-2 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-slate-400'}`} />{status.label}<span className="sr-only"> : {status.meaning}</span></span>}
            <span aria-hidden>·</span><span>{category}</span>
            <span aria-hidden>·</span><span>{languageLabel(language)}</span>
            {!system && <><span aria-hidden>·</span><span>Modifié {sinceWords(updatedAt, now)}</span></>}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button type="button" onClick={onFavorite} aria-pressed={favorite} aria-label={favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'} title={favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'} className={`${secondaryClass} w-11 px-0 ${favorite ? 'border-amber-300 text-amber-600 hover:text-amber-600 dark:border-amber-500/50 dark:text-amber-400' : ''}`}><Star size={17} aria-hidden fill={favorite ? 'currentColor' : 'none'} /></button>
          <DropdownMenu ariaLabel="Plus d’actions" align="end" triggerClassName={`${secondaryClass} w-11 px-0`} trigger={<MoreHorizontal size={18} aria-hidden />} items={menu} />
          <button type="button" onClick={primary.onClick} disabled={primary.pending} className={primaryClass}>{cta.icon}{primary.pending ? 'Ouverture…' : cta.label}</button>
        </div>
      </div>
    </header>
  );
}

export const menuIcons = { duplicate: <Copy size={15} aria-hidden />, translate: <Languages size={15} aria-hidden />, remove: <Trash2 size={15} aria-hidden /> };
