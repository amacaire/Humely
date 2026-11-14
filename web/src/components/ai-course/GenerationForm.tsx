"use client";

import { FileText, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { GENERATION_LEVEL_LABEL, GENERATION_MINUTES, type GenerationInput, type GenerationLevel } from '../../lib/ai-assistant';
import { fieldClass, hintClass, labelClass } from '../course-studio/field-styles';
import { ChipGroup, type ChipOption } from '../training/ChipGroup';

export const MAX_SOURCE_BYTES = 10 * 1024 * 1024;
const LEVELS: ChipOption<GenerationLevel>[] = (Object.keys(GENERATION_LEVEL_LABEL) as GenerationLevel[]).map((level) => ({ value: level, label: GENERATION_LEVEL_LABEL[level] }));
const MINUTES: ChipOption<string>[] = GENERATION_MINUTES.map((minutes) => ({ value: String(minutes), label: `${minutes} min` }));

export type GenerationFormValue = GenerationInput & { file: File | null };
export const EMPTY_GENERATION_FORM: GenerationFormValue = { topic: '', audience: '', level: 'BEGINNER', minutes: 10, file: null };

/** What the generator needs: a subject, or a document to draw it from. */
export const canGenerate = (value: GenerationFormValue): boolean => value.topic.trim() !== '' || value.file !== null;

const secondaryClass = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 outline-none hover:border-violet-200 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50';

/** The few things the assistant needs to write a real course: the subject, who it is for, the level, the length and — if there is one — the document to draw from. */
export function GenerationForm({ value, onChange, disabled = false, idPrefix = 'gen' }: { value: GenerationFormValue; onChange: (value: GenerationFormValue) => void; disabled?: boolean; idPrefix?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const pick = (picked: File | undefined) => {
    if (!picked) return;
    if (picked.size > MAX_SOURCE_BYTES) { setFileError('Fichier trop volumineux (10 Mo maximum).'); return; }
    setFileError(null);
    onChange({ ...value, file: picked });
  };

  return (
    <div className="space-y-5">
      <div>
        <label htmlFor={`${idPrefix}-topic`} className={labelClass}>De quoi parle la formation ?</label>
        <textarea id={`${idPrefix}-topic`} value={value.topic} onChange={(e) => onChange({ ...value, topic: e.target.value })} maxLength={2000} rows={3} disabled={disabled} data-autofocus placeholder="Ex. Reconnaître une fausse facture ou un faux RIB avant de payer." className={`mt-1.5 ${fieldClass}`} />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-audience`} className={labelClass}>Pour qui ? <span className="font-normal text-slate-400 dark:text-slate-500">(facultatif)</span></label>
        <input id={`${idPrefix}-audience`} value={value.audience} onChange={(e) => onChange({ ...value, audience: e.target.value })} maxLength={200} disabled={disabled} placeholder="Ex. L’équipe comptable, les nouveaux salariés…" className={`mt-1.5 ${fieldClass}`} />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div><span className={labelClass}>Niveau</span><div className="mt-1.5"><ChipGroup label="Niveau" options={LEVELS} value={value.level} onChange={(level) => onChange({ ...value, level })} /></div></div>
        <div><span className={labelClass}>Durée approximative</span><div className="mt-1.5"><ChipGroup label="Durée approximative" options={MINUTES} value={String(value.minutes)} onChange={(minutes) => onChange({ ...value, minutes: Number(minutes) })} /></div></div>
      </div>
      <div>
        <span className={labelClass}>Document à partir duquel travailler <span className="font-normal text-slate-400 dark:text-slate-500">(facultatif)</span></span>
        <div className="mt-1.5 flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
          <FileText size={18} className="shrink-0 text-slate-400" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-sm text-slate-800 dark:text-slate-200">{value.file ? value.file.name : <span className="text-slate-400">Aucun document</span>}</span>
          <button type="button" onClick={() => input.current?.click()} disabled={disabled} className={secondaryClass}>{value.file ? 'Remplacer' : 'Importer'}</button>
          {value.file && <button type="button" onClick={() => { onChange({ ...value, file: null }); if (input.current) input.current.value = ''; }} disabled={disabled} aria-label="Retirer le document" className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600"><X size={15} /></button>}
          <input ref={input} type="file" accept="application/pdf,.pdf,.txt,.md,text/plain,text/markdown" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
        {fileError ? <p role="alert" className="mt-1 text-[11px] text-rose-600">{fileError}</p> : <p className={hintClass}>PDF ou texte, 10 Mo au maximum. La formation en tire des situations concrètes : elle ne résume pas le document. Son texte est envoyé au service d’IA.</p>}
      </div>
    </div>
  );
}
