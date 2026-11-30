'use client';

import { Check, Copy, FileCode2 } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { focusRing } from '../ui/button-styles';
import { maskKey, useCopy } from './CopyLine';

/**
 * A file to paste somewhere else (here, a Google Apps Script file): its name, one button that copies the WHOLE real content, and the content itself one click away. The key it
 * holds is hidden in what is displayed (its ends only) while the copy carries it complete — nothing the page lays out can be used as the key.
 */
export function CopyFile({ name, content, secret }: { name: string; content: string; secret?: string }) {
  const t = useT();
  const { copied, copy } = useCopy();
  const shown = secret ? content.split(secret).join(maskKey(secret)) : content;
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-100"><FileCode2 size={16} aria-hidden className="shrink-0 text-slate-600 dark:text-slate-300" /><span className="truncate font-mono text-[13px]">{name}</span></p>
        <button type="button" onClick={() => void copy(content)} className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold ${focusRing} ${copied === 'yes' ? 'bg-emerald-600 text-white' : 'bg-slate-950 text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500'}`}>
          {copied === 'yes' ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}{copied === 'yes' ? t('Copié') : t('Copier le contenu')}<span className="sr-only"> {name}</span>
        </button>
      </div>
      <span role="status" aria-live="polite" className="sr-only">{copied === 'yes' ? t('{label} copié dans le presse-papiers.', { label: name }) : copied === 'no' ? t('La copie a échoué.') : ''}</span>
      {copied === 'no' && <p role="alert" className="px-4 pb-3 text-xs font-medium text-rose-700 dark:text-rose-300">{t('La copie a échoué : votre navigateur la refuse sur cette page.')}</p>}
      <details className="border-t border-slate-200 dark:border-slate-700">
        <summary className={`min-h-10 cursor-pointer list-none px-4 py-2.5 text-sm font-semibold text-violet-700 dark:text-violet-300 ${focusRing} [&::-webkit-details-marker]:hidden`}>{t('Voir le contenu')}</summary>
        <pre tabIndex={0} aria-label={t('Contenu de {name}', { name })} className="max-h-72 overflow-auto border-t border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-5 text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">{shown}</pre>
        {secret && <p className="px-4 pb-3 text-xs leading-5 text-slate-600 dark:text-slate-400">{t('La clé est masquée à l’écran ; la copie contient le fichier complet.')}</p>}
      </details>
    </div>
  );
}
