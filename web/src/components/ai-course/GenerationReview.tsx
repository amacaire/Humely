"use client";

import { CheckCircle2, ChevronDown, ShieldAlert, ShieldCheck } from 'lucide-react';
import { ITEM_TYPE_LABEL, type CourseItem } from '../../lib/course-content';
import type { GeneratedCourse } from '../../lib/ai-assistant';
import { excerptOf } from './generation-excerpt';

const titleOf = (item: CourseItem): string => ('title' in item && item.title) || ('prompt' in item && item.prompt) || ITEM_TYPE_LABEL[item.type];

/**
 * What the assistant proposed, to read and tick — never added by itself. Above the list, what the automatic quality check did (what it removed and why, what
 * deserves a look) and what the author must verify. Each content that relied on the document shows the quote and whether it really is in it.
 */
export function GenerationReview({ result, selected, onToggle, limit }: { result: GeneratedCourse; selected: ReadonlySet<string>; onToggle: (id: string) => void; limit?: number }) {
  const items = result.sections.flatMap((section) => section.items);
  const quality = result.quality;
  return (
    <div className="space-y-4">
      {quality && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <ShieldCheck size={15} className="text-emerald-600" aria-hidden />Contrôle qualité automatique
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {quality.checked} contenu{quality.checked > 1 ? 's' : ''} contrôlé{quality.checked > 1 ? 's' : ''}
            {quality.dropped.length > 0 ? `, ${quality.dropped.length} écarté${quality.dropped.length > 1 ? 's' : ''}` : ', aucun écarté'}
            {quality.regenerated ? ' (une seconde rédaction a été demandée à l’IA).' : '.'}
          </p>
          {(quality.dropped.length > 0 || quality.notes.length > 0) && (
            <details className="mt-2 text-xs">
              <summary className="cursor-pointer font-semibold text-slate-700 outline-none focus-visible:underline dark:text-slate-300">Voir le détail</summary>
              <ul className="mt-1.5 space-y-1 text-slate-600 dark:text-slate-400">
                {quality.dropped.map((d, i) => <li key={`d${i}`}><span className="font-semibold text-rose-700 dark:text-rose-400">Écarté</span>{d.label ? ` — ${d.label}` : ''} : {d.message}</li>)}
                {quality.notes.map((n, i) => <li key={`n${i}`}><span className="font-semibold text-amber-700 dark:text-amber-400">À relire</span>{n.label ? ` — ${n.label}` : ''} : {n.message}</li>)}
              </ul>
            </details>
          )}
        </div>
      )}
      {result.ambiguities.length > 0 && (
        <div role="note" className="rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">
          <p className="flex items-center gap-2 font-semibold"><ShieldAlert size={15} aria-hidden />À vérifier avant d’ajouter</p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5">{result.ambiguities.map((a) => <li key={a}>{a}</li>)}</ul>
        </div>
      )}
      {limit !== undefined && items.length > limit && <p className="text-xs text-slate-500 dark:text-slate-400">La formation ne peut accueillir que {limit} contenu{limit > 1 ? 's' : ''} de plus : seuls les premiers sont cochés.</p>}
      <ul className="space-y-2" aria-label="Contenus proposés">
        {items.map((item) => {
          const trace = result.sources[item.id];
          const excerpt = excerptOf(item);
          return (
            <li key={item.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <label className="flex items-start gap-3">
                <input type="checkbox" checked={selected.has(item.id)} onChange={() => onToggle(item.id)} className="mt-1 h-4 w-4 shrink-0 accent-violet-600" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-bold uppercase tracking-wide text-slate-400">{ITEM_TYPE_LABEL[item.type]}</span>
                  <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{titleOf(item)}</span>
                  {excerpt && <span className="mt-0.5 block text-xs leading-5 text-slate-500 dark:text-slate-400">{excerpt}</span>}
                </span>
              </label>
              {trace && (
                <details className="mt-2 pl-7 text-xs">
                  <summary className={`flex cursor-pointer list-none items-center gap-1 font-semibold outline-none focus-visible:underline ${trace.verified ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                    {trace.verified ? <><CheckCircle2 size={12} aria-hidden />Appuyé sur votre document</> : 'Citation introuvable dans votre document : à vérifier'}
                    <ChevronDown size={12} className="text-slate-400" aria-hidden />
                  </summary>
                  <blockquote className="mt-1 border-l-2 border-slate-200 pl-3 italic text-slate-500 dark:border-slate-700 dark:text-slate-400">« {trace.quote} »</blockquote>
                </details>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
