"use client";

import { ArrowDown, ArrowUp, Check, ImagePlus, Link2, Loader2, Plus, Trash2, Undo2, Upload } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { DURATION_PRESETS } from '../../lib/training';
import { TrainingThumbnail } from '../training/TrainingThumbnail';
import { fieldLgClass, hintLgClass, labelLgClass } from './field-styles';
import { MAX_DURATION, MAX_OBJECTIVE_LENGTH, MAX_OBJECTIVES, MIN_DURATION, OBJECTIVE_EXAMPLES, move, objectiveTip, readDuration } from './settings-model';

const card = 'relative flex cursor-pointer items-start gap-3 rounded-xl border-2 p-4 outline-none transition-colors motion-reduce:transition-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400 has-[:focus-visible]:ring-offset-2 has-[:checked]:border-violet-500 has-[:checked]:bg-violet-50/60 dark:has-[:checked]:border-violet-400 dark:has-[:checked]:bg-violet-500/10 border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600';

/** The round marker of a choice: filled and ticked when chosen, so the state never rests on colour alone. */
function Marker() {
  return <span aria-hidden className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 border-slate-300 text-transparent transition-colors peer-checked:border-violet-600 peer-checked:bg-violet-600 peer-checked:text-white motion-reduce:transition-none dark:border-slate-600"><Check size={12} strokeWidth={3} /></span>;
}

export type Choice<T extends string> = { value: T; title: string; text?: string; icon?: ReactNode; /** A small drawing of what the choice does, above its title (decorative: the text says the same). */ visual?: ReactNode; /** Shown inside the choice, under its text, only while it is the chosen one. */ detail?: ReactNode };

/** One choice among a few, each with its title and what it means. Real radio buttons (arrow keys move the choice, it is announced as « 2 sur 3 »), laid out in `columns`. */
export function ChoiceCards<T extends string>({ legend, hint, name, value, onChange, choices, columns = 1, disabled = false }: { legend: string; hint?: string; name: string; value: T | null; onChange: (value: T) => void; choices: Array<Choice<T>>; columns?: 1 | 2 | 3; disabled?: boolean }) {
  const grid = columns === 3 ? 'sm:grid-cols-3' : columns === 2 ? 'sm:grid-cols-2' : '';
  return (
    <fieldset disabled={disabled} className={disabled ? 'opacity-60' : ''}>
      <legend className={labelLgClass}>{legend}</legend>
      {hint && <p className={hintLgClass}>{hint}</p>}
      <div className={`mt-3 grid grid-cols-1 gap-3 ${grid}`}>
        {choices.map((c) => (
          <label key={c.value} className={card}>
            <input type="radio" name={name} value={c.value} checked={value === c.value} onChange={() => onChange(c.value)} className="peer sr-only" />
            <Marker />
            <span className="min-w-0 flex-1">
              {c.visual && <span aria-hidden className="mb-3 block">{c.visual}</span>}
              <span className="flex items-center gap-2 text-[15px] font-semibold text-slate-900 dark:text-slate-100">{c.icon}{c.title}</span>
              {c.text && <span className="mt-0.5 block text-sm leading-5 text-slate-600 dark:text-slate-400">{c.text}</span>}
              {value === c.value && c.detail}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A compact choice (a theme): its icon and its name, with the same marker. */
export function CompactChoices<T extends string>({ legend, name, value, onChange, choices }: { legend: string; name: string; value: T | null; onChange: (value: T) => void; choices: Array<{ value: T; label: string; icon?: ReactNode }> }) {
  return (
    <fieldset>
      <legend className={labelLgClass}>{legend}</legend>
      <div className="mt-3 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 lg:grid-cols-3">
        {choices.map((c) => (
          <label key={c.value} className="relative flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border-2 border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 outline-none transition-colors hover:border-slate-300 has-[:checked]:border-violet-500 has-[:checked]:bg-violet-50/60 has-[:checked]:font-semibold has-[:checked]:text-violet-900 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400 has-[:focus-visible]:ring-offset-2 motion-reduce:transition-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600 dark:has-[:checked]:border-violet-400 dark:has-[:checked]:bg-violet-500/10 dark:has-[:checked]:text-violet-100">
            <input type="radio" name={name} value={c.value} checked={value === c.value} onChange={() => onChange(c.value)} className="peer sr-only" />
            <span aria-hidden className="shrink-0 text-slate-500 dark:text-slate-400">{c.icon}</span>
            <span className="min-w-0 flex-1">{c.label}</span>
            <Check size={15} strokeWidth={3} aria-hidden className="shrink-0 text-violet-600 opacity-0 peer-checked:opacity-100 dark:text-violet-300" />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A real on/off switch (role, state), large enough to touch, with what it does and — in `children` — what it changes, as soon as it is on. */
export function SwitchRow({ title, hint, checked, onChange, disabled = false, children }: { title: string; hint: string; checked: boolean; onChange: (value: boolean) => void; disabled?: boolean; children?: ReactNode }) {
  const id = useId();
  return (
    <div>
      <div className="flex items-start justify-between gap-5">
        <div className="min-w-0">
          <span id={`${id}-t`} className="block text-[15px] font-semibold text-slate-900 dark:text-slate-100">{title}</span>
          <p id={`${id}-h`} className="mt-0.5 text-sm leading-5 text-slate-600 dark:text-slate-400">{hint}</p>
        </div>
        <button type="button" role="switch" aria-checked={checked} aria-labelledby={`${id}-t`} aria-describedby={`${id}-h`} disabled={disabled} onClick={() => onChange(!checked)} className={`relative mt-0.5 h-7 w-12 shrink-0 rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none ${checked ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-600'}`}>
          <span aria-hidden className={`absolute top-0.5 grid size-6 place-items-center rounded-full bg-white shadow-sm transition-[left] motion-reduce:transition-none ${checked ? 'left-[1.375rem]' : 'left-0.5'}`}>{checked && <Check size={12} strokeWidth={3} className="text-violet-600" />}</span>
        </button>
      </div>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

// --- Cover --------------------------------------------------------------------------------------------------------------------------------------------------------

/** The cover as the library shows it (the very same thumbnail, with the theme's own banner when there is no image), and the ways to change it: import, replace, remove, or a link. */
export function CoverField({ url, previewUrl, category, uploading, invalid, onFile, onUrl, onUrlCommit, onRemove }: { url: string; /** The image to show: the typed address when it is usable, else the one kept on the server. */ previewUrl: string | null; category: string; uploading: boolean; invalid: boolean; onFile: (file: File) => void; onUrl: (value: string) => void; /** The address is kept once the field is left. */ onUrlCommit: () => void; onRemove: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [draft, setDraft] = useState(url);
  const shown = previewUrl && previewUrl.trim() !== '' ? previewUrl : null;
  return (
    <div>
      <span className={labelLgClass}>Image de couverture</span>
      <div className="mt-3 grid gap-5 sm:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] sm:items-center">
        <div className="relative overflow-hidden rounded-xl ring-1 ring-slate-950/10 dark:ring-white/10">
          <TrainingThumbnail url={shown} category={category} className="aspect-video" />
          {uploading && <div role="status" className="absolute inset-0 flex items-center justify-center gap-2 bg-white/80 text-sm font-semibold text-slate-800 dark:bg-slate-900/80 dark:text-slate-100"><Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden />Importation…</div>}
        </div>
        <div className="min-w-0 space-y-3">
          <p className="text-sm leading-5 text-slate-600 dark:text-slate-400">{shown ? 'Voici la couverture telle qu’elle apparaît dans la bibliothèque.' : 'Sans image, la formation affiche la bannière de sa catégorie.'}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => input.current?.click()} disabled={uploading} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 outline-none hover:border-violet-300 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">{shown ? <Upload size={16} aria-hidden /> : <ImagePlus size={16} aria-hidden />}{shown ? 'Remplacer l’image' : 'Importer une image'}</button>
            {url.trim() !== '' && <button type="button" onClick={() => { setDraft(''); onRemove(); }} disabled={uploading} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 outline-none hover:bg-slate-100 hover:text-rose-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:bg-slate-800"><Trash2 size={16} aria-hidden />Retirer</button>}
          </div>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) onFile(file); }} />
          <p className="text-[13px] leading-5 text-slate-500 dark:text-slate-400">PNG, JPEG, WebP ou GIF · 5 Mo maximum. L’image est toujours affichée en entier, jamais rognée.</p>
          <button type="button" aria-expanded={linkOpen} onClick={() => setLinkOpen((v) => !v)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg text-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300"><Link2 size={15} aria-hidden />Utiliser un lien à la place</button>
        </div>
      </div>
      {(linkOpen || invalid) && (
        <div className="mt-4 max-w-xl">
          <label htmlFor="cover-url" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Adresse de l’image</label>
          <input id="cover-url" value={draft} onChange={(e) => { setDraft(e.target.value); onUrl(e.target.value); }} onBlur={onUrlCommit} maxLength={2000} placeholder="https://…" aria-invalid={invalid} aria-describedby={invalid ? 'cover-url-error' : undefined} className={`mt-1.5 ${fieldLgClass} ${invalid ? 'border-rose-400' : ''}`} />
          {invalid && <p id="cover-url-error" role="alert" className="mt-1.5 text-[13px] leading-5 text-rose-700 dark:text-rose-400">Un lien direct vers une image est requis (https://…). L’ancienne image reste en place tant que le lien n’est pas valable.</p>}
        </div>
      )}
    </div>
  );
}

// --- Duration -------------------------------------------------------------------------------------------------------------------------------------------------------

/** Two ways to give a duration, said apart: let the studio work it out from the contents (and show what it finds), or state one. Choosing « automatic » clears any chosen duration. */
export function DurationField({ minutes, estimated, onChange }: { minutes: number | null; /** Minutes worked out from the contents (0 when there are none yet). */ estimated: number; onChange: (minutes: number | null) => void }) {
  const preset = (DURATION_PRESETS as readonly number[]).includes(minutes ?? -1);
  const [manualIntent, setManualIntent] = useState(false);
  const [custom, setCustom] = useState(minutes !== null && !preset ? String(minutes) : '');
  const manual = minutes !== null || manualIntent;
  const parsed = readDuration(custom);
  const invalid = custom !== '' && !parsed.valid;
  return (
    <fieldset>
      <legend className={labelLgClass}>Durée indicative</legend>
      <p className={hintLgClass}>Ce que voient les collaborateurs avant de commencer.</p>
      <div className="mt-3 space-y-3">
        <label className={card}>
          <input type="radio" name="duration-mode" checked={!manual} onChange={() => { setManualIntent(false); setCustom(''); onChange(null); }} className="peer sr-only" />
          <Marker />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-baseline gap-x-3 text-[15px] font-semibold text-slate-900 dark:text-slate-100">Automatique {estimated > 0 ? <span className="text-xl font-bold tabular-nums text-violet-700 dark:text-violet-300">≈ {estimated} min</span> : null}</span>
            <span className="mt-0.5 block text-sm leading-5 text-slate-600 dark:text-slate-400">{estimated > 0 ? 'Calculée d’après les contenus de la formation. Elle évolue à mesure que vous en ajoutez, et elle est enregistrée à la publication.' : 'Calculée d’après les contenus dès que la formation en aura.'}</span>
          </span>
        </label>
        <label className={card}>
          <input type="radio" name="duration-mode" checked={manual} onChange={() => setManualIntent(true)} className="peer sr-only" />
          <Marker />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-slate-900 dark:text-slate-100">Choisir une durée</span>
            <span className="mt-0.5 block text-sm leading-5 text-slate-600 dark:text-slate-400">Vous fixez la durée annoncée, quel que soit le contenu.</span>
          </span>
        </label>
        {manual && (
          <div className="ml-8 space-y-3">
            <div role="group" aria-label="Durées proposées" className="flex flex-wrap items-center gap-2">
              {DURATION_PRESETS.map((m) => (
                <button key={m} type="button" aria-pressed={minutes === m} onClick={() => { setCustom(''); onChange(m); }} className={`inline-flex min-h-11 min-w-16 items-center justify-center rounded-xl border-2 px-3 text-sm font-semibold tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none ${minutes === m ? 'border-violet-500 bg-violet-50 text-violet-800 dark:border-violet-400 dark:bg-violet-500/15 dark:text-violet-200' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'}`}>{minutes === m && <Check size={13} strokeWidth={3} aria-hidden className="mr-1" />}{m} min</button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="duration-custom" className="text-sm font-medium text-slate-700 dark:text-slate-300">Autre durée</label>
              <input id="duration-custom" inputMode="numeric" value={custom} onChange={(e) => { const r = readDuration(e.target.value); setCustom(r.digits); if (r.digits !== '' && r.valid) onChange(r.minutes); }} aria-invalid={invalid} aria-describedby="duration-custom-help" placeholder="45" className={`${fieldLgClass} !w-24 text-center tabular-nums ${invalid ? 'border-rose-400' : ''}`} />
              <span className="text-sm text-slate-600 dark:text-slate-400">minutes</span>
            </div>
            <p id="duration-custom-help" role={invalid ? 'alert' : undefined} className={`text-[13px] leading-5 ${invalid ? 'font-semibold text-rose-700 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>{invalid ? `Entrez une durée entre ${MIN_DURATION} et ${MAX_DURATION} minutes : elle n’est pas enregistrée tant qu’elle n’est pas valable.` : estimated > 0 ? `Pour comparaison, les contenus représentent environ ${estimated} min.` : `Entre ${MIN_DURATION} et ${MAX_DURATION} minutes.`}</p>
          </div>
        )}
      </div>
    </fieldset>
  );
}

// --- Objectives -----------------------------------------------------------------------------------------------------------------------------------------------

/** What the learner will be able to do. One row per objective, in the order they are shown to the learner; an empty list explains why it is worth filling and offers a first sentence to start from. */
export function ObjectivesField({ objectives, onChange }: { objectives: string[]; onChange: (objectives: string[]) => void }) {
  const [undo, setUndo] = useState<{ list: string[] } | null>(null);
  const focusIndex = useRef<number | null>(null);
  useEffect(() => { if (!undo) return; const t = setTimeout(() => setUndo(null), 10_000); return () => clearTimeout(t); }, [undo]);
  useEffect(() => { const i = focusIndex.current; if (i === null) return; focusIndex.current = null; document.getElementById(`objective-${i}`)?.focus(); }, [objectives.length]);
  const add = (text = '') => { if (objectives.length >= MAX_OBJECTIVES) return; focusIndex.current = objectives.length; onChange([...objectives, text]); };
  const update = (i: number, value: string) => onChange(objectives.map((o, k) => (k === i ? value : o)));
  const remove = (i: number) => { if (objectives[i].trim()) setUndo({ list: objectives }); onChange(objectives.filter((_, k) => k !== i)); };
  const icon = 'grid size-11 shrink-0 place-items-center rounded-lg text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:pointer-events-none disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100';
  return (
    <div>
      <h3 id="objectives-title" className="text-sm font-semibold text-slate-800 dark:text-slate-200">À la fin de cette formation, les collaborateurs seront capables de…</h3>
      {undo && (
            <div role="status" className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white dark:bg-slate-700">
              <span>Objectif supprimé.</span>
              <button type="button" onClick={() => { onChange(undo.list); setUndo(null); }} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 font-semibold text-violet-200 outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-violet-300"><Undo2 size={15} aria-hidden />Annuler la suppression</button>
            </div>
      )}
      {objectives.length === 0 ? (
        <div className="mt-3 rounded-2xl border-2 border-dashed border-slate-300 px-6 py-8 text-center dark:border-slate-700">
          <p className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">Dites ce que la formation leur apprend</p>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-600 dark:text-slate-400">Des objectifs concrets aident les collaborateurs à savoir pourquoi ils suivent la formation, et vous à vérifier qu’elle tient sa promesse. Ils sont recommandés avant la publication.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {OBJECTIVE_EXAMPLES.map((example) => <button key={example} type="button" onClick={() => add(example)} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 text-[13px] font-medium text-slate-700 outline-none hover:border-violet-400 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300"><Plus size={13} aria-hidden />{example}</button>)}
          </div>
          <button type="button" onClick={() => add()} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white outline-none hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2"><Plus size={16} aria-hidden />Écrire un objectif</button>
        </div>
      ) : (
        <>
          <ol aria-labelledby="objectives-title" className="mt-3 space-y-3">
            {objectives.map((value, i) => {
              const tip = objectiveTip(value);
              return (
                <li key={i} className="lx-rise rounded-xl border-2 border-slate-200 bg-white focus-within:border-violet-400 dark:border-slate-700 dark:bg-slate-900">
                  <div className="flex items-start gap-1 py-1.5 pl-3 pr-1.5">
                    <span aria-hidden className="mt-2.5 grid size-6 shrink-0 place-items-center rounded-full bg-violet-100 text-xs font-bold tabular-nums text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">{i + 1}</span>
                    <textarea id={`objective-${i}`} rows={1} value={value} onChange={(e) => update(i, e.target.value.replace(/\s*\n+\s*/g, ' '))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (value.trim()) add(); } }} maxLength={MAX_OBJECTIVE_LENGTH} aria-label={`Objectif ${i + 1}`} aria-describedby={tip ? `objective-tip-${i}` : undefined} placeholder="Ex. Identifier les signes d’un e-mail de phishing" className="min-w-0 flex-1 resize-none overflow-hidden bg-transparent px-2 py-2.5 text-[15px] leading-6 text-slate-900 outline-none [field-sizing:content] placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500" />
                    <button type="button" onClick={() => onChange(move(objectives, i, -1))} disabled={i === 0} aria-label={`Monter l’objectif ${i + 1}`} className={icon}><ArrowUp size={16} aria-hidden /></button>
                    <button type="button" onClick={() => onChange(move(objectives, i, 1))} disabled={i === objectives.length - 1} aria-label={`Descendre l’objectif ${i + 1}`} className={icon}><ArrowDown size={16} aria-hidden /></button>
                    <button type="button" onClick={() => remove(i)} aria-label={`Supprimer l’objectif ${i + 1}`} className={`${icon} hover:!bg-rose-50 hover:!text-rose-600 dark:hover:!bg-rose-500/15 dark:hover:!text-rose-400`}><Trash2 size={16} aria-hidden /></button>
                  </div>
                  {tip && <p id={`objective-tip-${i}`} className="border-t border-slate-100 px-4 py-2 text-[13px] leading-5 text-amber-800 dark:border-slate-800 dark:text-amber-300">{tip}</p>}
                </li>
              );
            })}
          </ol>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            {objectives.length < MAX_OBJECTIVES
              ? <button type="button" onClick={() => add()} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 text-sm font-semibold text-slate-600 outline-none hover:border-violet-400 hover:bg-violet-50/50 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-600 dark:text-slate-400"><Plus size={16} aria-hidden />Ajouter un objectif</button>
              : <p className="text-sm text-slate-600 dark:text-slate-400">Douze objectifs au maximum : regroupez les plus proches.</p>}
            <span className="text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">{objectives.length} / {MAX_OBJECTIVES}</span>
          </div>
        </>
      )}
    </div>
  );
}
