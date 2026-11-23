"use client";

import { useId, useRef } from 'react';
import { GENERATION_LEVEL_HINT, GENERATION_LEVEL_LABEL, GENERATION_MINUTES, generationShape, type GenerationInput, type GenerationLevel } from '../../lib/ai-assistant';
import { SegmentedControl } from './SegmentedControl';
import { SourceDropzone } from './SourceDropzone';

export { MAX_SOURCE_BYTES } from './source-file';

export type GenerationFormValue = GenerationInput & { file: File | null };
export const EMPTY_GENERATION_FORM: GenerationFormValue = { topic: '', audience: '', level: 'BEGINNER', minutes: 10, file: null };

/** What the generator needs: a subject, or a document to draw it from. */
export const canGenerate = (value: GenerationFormValue): boolean => value.topic.trim() !== '' || value.file !== null;

const MAX_TOPIC = 2000;
const MAX_AUDIENCE = 200;
const LEVELS = (Object.keys(GENERATION_LEVEL_LABEL) as GenerationLevel[]);
/** A few ways to put the need into words: the whole sentence goes in the field (editable), the short name is only the handle. */
const TOPIC_EXAMPLES: Array<{ label: string; text: string }> = [
  { label: 'Reconnaître le phishing', text: 'Apprendre à reconnaître une tentative de phishing.' },
  { label: 'Faux fournisseur', text: 'Identifier les fraudes au faux fournisseur et au faux RIB.' },
  { label: 'Paiement inhabituel', text: 'Comprendre les bons réflexes face à une demande inhabituelle de paiement.' },
];
const AUDIENCES = ['Nouveaux collaborateurs', 'Équipe comptable', 'Managers', 'Équipe commerciale', 'Ensemble des salariés'];

const fieldClass = 'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base leading-6 text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-500 focus:ring-4 focus:ring-violet-100 disabled:bg-slate-50 disabled:text-slate-500 sm:text-[15px] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-violet-500/20 dark:disabled:bg-slate-800';
const labelClass = 'block text-sm font-semibold text-slate-900 dark:text-slate-100';
const optional = 'font-normal text-slate-500 dark:text-slate-400';

/** Level glyph: three bars, as many filled as the level is high. Decorative — the name is written next to it. */
function LevelMeter({ level }: { level: GenerationLevel }) {
  const filled = LEVELS.indexOf(level) + 1;
  return (
    <span aria-hidden className="flex h-3.5 items-end gap-[2px]">
      {[1, 2, 3].map((bar) => <span key={bar} className={`w-[3px] rounded-[1px] ${bar <= filled ? 'bg-current' : 'bg-current opacity-25'}`} style={{ height: `${4 + bar * 3.5}px` }} />)}
    </span>
  );
}

/**
 * What the assistant needs to write a real course, in the order a person thinks of it: the subject (the one thing that matters, so the largest field), who it is for, how
 * hard and how long, and — only if there is one — a document to draw from. Everything but the subject (or a document) is optional and has a sensible default.
 */
export function GenerationForm({ value, onChange, disabled = false, idPrefix = 'gen' }: { value: GenerationFormValue; onChange: (value: GenerationFormValue) => void; disabled?: boolean; idPrefix?: string }) {
  const uid = useId();
  const topic = useRef<HTMLTextAreaElement>(null);
  const shape = generationShape(value.minutes);
  const needsTopic = value.file === null;

  return (
    <div className="space-y-7">
      <div>
        <label htmlFor={`${idPrefix}-topic`} className={labelClass}>De quoi parle la formation ?{!needsTopic && <span className={optional}> (facultatif avec un document)</span>}</label>
        <textarea
          ref={topic}
          id={`${idPrefix}-topic`}
          value={value.topic}
          onChange={(e) => onChange({ ...value, topic: e.target.value })}
          maxLength={MAX_TOPIC}
          rows={3}
          disabled={disabled}
          data-autofocus
          aria-describedby={`${idPrefix}-topic-help`}
          placeholder="Ex. Reconnaître une fausse facture avant de payer"
          className={`mt-2 resize-y ${fieldClass}`}
        />
        <div id={`${idPrefix}-topic-help`} className="mt-2 flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px] text-slate-500 dark:text-slate-400">
          {value.topic === '' && !disabled ? (
            <>
              <span>Quelques idées :</span>
              {TOPIC_EXAMPLES.map((example) => (
                <button key={example.label} type="button" onClick={() => { onChange({ ...value, topic: example.text }); topic.current?.focus(); }} className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 outline-none transition-colors hover:border-violet-300 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-violet-700 dark:hover:text-violet-300">{example.label}</button>
              ))}
            </>
          ) : (
            <span>Une ou deux phrases suffisent : le sujet et ce que les personnes doivent savoir faire.</span>
          )}
          {value.topic.length >= MAX_TOPIC * 0.85 && <span className="ml-auto tabular-nums">{value.topic.length} / {MAX_TOPIC}</span>}
        </div>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-audience`} className={labelClass}>Pour qui ? <span className={optional}>(facultatif)</span></label>
        <input
          id={`${idPrefix}-audience`}
          value={value.audience}
          onChange={(e) => onChange({ ...value, audience: e.target.value })}
          maxLength={MAX_AUDIENCE}
          disabled={disabled}
          list={`${uid}-audiences`}
          autoComplete="off"
          enterKeyHint="done"
          aria-describedby={`${idPrefix}-audience-help`}
          placeholder="Ex. L’équipe comptable"
          className={`mt-2 ${fieldClass}`}
        />
        <datalist id={`${uid}-audiences`}>{AUDIENCES.map((a) => <option key={a} value={a} />)}</datalist>
        <p id={`${idPrefix}-audience-help`} className="mt-2 text-[13px] text-slate-500 dark:text-slate-400">Un profil précis donne des exemples plus proches de leur quotidien. Sans réponse : tous les salariés.</p>
      </div>

      <div className="space-y-7">
        <div>
          <SegmentedControl
            legend="Niveau"
            name={`${idPrefix}-level`}
            value={value.level}
            onChange={(level) => onChange({ ...value, level })}
            disabled={disabled}
            describedBy={`${idPrefix}-level-help`}
            segments={LEVELS.map((level) => ({ value: level, label: GENERATION_LEVEL_LABEL[level], glyph: <LevelMeter level={level} /> }))}
          />
          <p id={`${idPrefix}-level-help`} aria-live="polite" className="mt-2 text-[13px] leading-5 text-slate-500 dark:text-slate-400">{GENERATION_LEVEL_HINT[value.level]}</p>
        </div>
        <div>
          <SegmentedControl
            legend="Durée approximative"
            name={`${idPrefix}-minutes`}
            value={String(value.minutes)}
            onChange={(minutes) => onChange({ ...value, minutes: Number(minutes) })}
            disabled={disabled}
            describedBy={`${idPrefix}-minutes-help`}
            segments={GENERATION_MINUTES.map((minutes) => ({ value: String(minutes), label: `${minutes} min` }))}
          />
          <p id={`${idPrefix}-minutes-help`} aria-live="polite" className="mt-2 text-[13px] leading-5 text-slate-500 dark:text-slate-400">
            Environ {shape.contents[0]} à {shape.contents[1]} contenus, dont {shape.questions[0]} à {shape.questions[1]} questions. Une durée indicative, pas une garantie.
          </p>
        </div>
      </div>

      <div>
        <span id={`${idPrefix}-source-label`} className={labelClass}>Document source <span className={optional}>(facultatif)</span></span>
        <div className="mt-2" role="group" aria-labelledby={`${idPrefix}-source-label`}>
          <SourceDropzone file={value.file} onChange={(file) => onChange({ ...value, file })} disabled={disabled} />
        </div>
        <p className="mt-2.5 text-[13px] leading-5 text-slate-500 dark:text-slate-400">
          Il sert de matière première : l’IA en tire des situations concrètes, elle ne le résume pas. Seul son texte est transmis au service d’IA, au moment de la génération.
        </p>
      </div>
    </div>
  );
}
