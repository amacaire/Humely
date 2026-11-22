"use client";

import { ImagePlus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

// The small interface pieces the e-mail and the page creation screens have in common.

// Mirrors the server's cap on a reference image (the server re-validates the real bytes): an early, friendly refusal before any upload.
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const chipClass = (on: boolean) => `inline-flex min-h-9 items-center rounded-full border px-3.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none ${on ? 'border-violet-500 bg-violet-50 text-violet-800 dark:border-violet-400 dark:bg-violet-500/15 dark:text-violet-200' : 'border-slate-200 bg-white text-slate-700 hover:border-violet-300 hover:text-violet-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-violet-500/50'}`;

/** A row of choices of which at most one is kept; choosing the one already chosen clears it (the guided options are all optional). */
export function Segmented<T extends string>({ label, value, onChange, options }: { label: string; value: T | null; onChange: (value: T | null) => void; options: Array<{ value: T; label: string; hint?: string }> }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => <button key={o.value} type="button" aria-pressed={value === o.value} title={o.hint} onClick={() => onChange(value === o.value ? null : o.value)} className={chipClass(value === o.value)}>{o.label}</button>)}
    </div>
  );
}

/** The optional picture to imitate: one image, 5 Mo at most, with its preview and a way to remove it. */
export function useReferenceImage() {
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const clear = () => { setImage((current) => { if (current) URL.revokeObjectURL(current.url); return null; }); setError(''); if (input.current) input.current.value = ''; };
  useEffect(() => () => { if (image) URL.revokeObjectURL(image.url); }, [image]);
  const pick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Ce fichier n’est pas une image.'); return; }
    if (file.size > MAX_IMAGE_BYTES) { setError('Image trop volumineuse : 5 Mo maximum.'); return; }
    setImage((current) => { if (current) URL.revokeObjectURL(current.url); return { file, url: URL.createObjectURL(file) }; });
    setError('');
  };
  return { image, error, input, pick, clear };
}

export function ReferenceImageField({ state, inputId = 'ai-image', pick = 'Joindre une capture d’écran ou une maquette', imitates }: { state: ReturnType<typeof useReferenceImage>; inputId?: string; pick?: string; imitates: string }) {
  const { image, error, input, clear } = state;
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">Image de référence <span className="font-normal text-slate-500 dark:text-slate-400">(facultatif)</span></p>
      <input ref={input} id={inputId} type="file" accept="image/*" onChange={state.pick} className="sr-only" />
      {image ? (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-2.5 dark:border-slate-700">
          {/* eslint-disable-next-line @next/next/no-img-element -- a local blob: URL, not an asset next/image can optimize */}
          <img src={image.url} alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover" />
          <span className="min-w-0 flex-1 truncate text-sm text-slate-600 dark:text-slate-400">{image.file.name}</span>
          <button type="button" onClick={clear} aria-label="Retirer l’image" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:hover:bg-slate-800"><X size={16} aria-hidden /></button>
        </div>
      ) : (
        <label htmlFor={inputId} className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 px-3.5 text-sm font-medium text-slate-600 hover:border-violet-300 hover:text-violet-700 focus-within:ring-2 focus-within:ring-violet-400 dark:border-slate-700 dark:text-slate-400"><ImagePlus size={16} aria-hidden />{pick}</label>
      )}
      {error && <p role="alert" className="mt-1.5 text-sm text-rose-600 dark:text-rose-400">{error}</p>}
      {image && <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{imitates}</p>}
    </div>
  );
}
