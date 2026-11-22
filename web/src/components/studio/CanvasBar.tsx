"use client";

import { Eye, Maximize2, Monitor, MousePointer2, Smartphone, Tablet } from 'lucide-react';
import { IconButton } from './controls';
import { MAX_FRAME_WIDTH, MIN_FRAME_WIDTH, deviceOfWidth, devicesFor, presetsFor, type DeviceId, type StudioKind } from './devices';

const DEVICE_ICON = { desktop: Monitor, tablet: Tablet, mobile: Smartphone } as const;

/**
 * Everything that acts on the canvas itself, above it: which device the message is previewed on, its exact width, fit or real size, and whether the page is being edited or read.
 * These used to share the header with the file's own actions; here each control sits next to the thing it changes.
 */
export function CanvasBar({ kind, frameWidth, onDevice, onFrameWidth, fit, onFit, mode, onMode }: {
  kind: StudioKind; frameWidth: number; onDevice: (d: DeviceId) => void; onFrameWidth: (w: number) => void; fit: boolean; onFit: (v: boolean) => void;
  mode: 'edit' | 'test'; onMode: (m: 'edit' | 'test') => void;
}) {
  const presets = presetsFor(kind);
  const current = deviceOfWidth(frameWidth, kind);
  const readLabel = kind === 'email' ? 'Lecture' : 'Test';
  return (
    <div className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-slate-200 bg-white px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex min-w-0 items-center gap-2">
        <div role="radiogroup" aria-label="Appareil d’aperçu" className="flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
          {devicesFor(kind).map((d) => {
            const Icon = DEVICE_ICON[d];
            const on = current === d;
            return (
              <button key={d} type="button" role="radio" aria-checked={on} title={`${presets[d].label} · ${presets[d].width} px`} onClick={() => onDevice(d)} className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${on ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-900 dark:text-violet-300' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}`}>
                <Icon size={15} aria-hidden /><span className={on ? '' : 'hidden sm:inline'}>{presets[d].label}</span>
              </button>
            );
          })}
        </div>
        <label className="hidden items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 sm:flex">
          <span className="sr-only">Largeur de l’aperçu en pixels</span>
          <input type="number" min={MIN_FRAME_WIDTH} max={MAX_FRAME_WIDTH} value={frameWidth} onChange={(e) => { const n = Number(e.target.value); if (!Number.isNaN(n)) onFrameWidth(Math.min(MAX_FRAME_WIDTH, Math.max(MIN_FRAME_WIDTH, Math.round(n)))); }} className="h-8 w-[4.25rem] rounded-lg border border-slate-200 bg-white px-2 text-right text-xs tabular-nums outline-none focus:border-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />px
        </label>
        <span className="hidden sm:block"><IconButton label={fit ? 'Afficher à 100 % (défiler si besoin)' : 'Ajuster à l’écran'} onClick={() => onFit(!fit)} active={fit}><Maximize2 size={15} aria-hidden /></IconButton></span>
      </div>
      <div role="radiogroup" aria-label="Mode" className="flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
        <button type="button" role="radio" aria-checked={mode === 'edit'} onClick={() => onMode('edit')} className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${mode === 'edit' ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-900 dark:text-violet-300' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'}`}><MousePointer2 size={13} aria-hidden />Édition</button>
        <button type="button" role="radio" aria-checked={mode === 'test'} onClick={() => onMode('test')} title={kind === 'page' ? 'Essayer la page comme le ferait un destinataire' : 'Lire le message tel que le recevra un collaborateur : les blocs ne sont plus sélectionnables'} className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${mode === 'test' ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-900 dark:text-violet-300' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'}`}><Eye size={13} aria-hidden />{readLabel}</button>
      </div>
    </div>
  );
}
