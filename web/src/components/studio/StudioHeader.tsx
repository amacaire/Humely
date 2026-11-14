"use client";

import { ArrowLeft, Check, CircleAlert, CloudOff, Eye, History, Send, Keyboard, Loader2, Maximize2, Monitor, MousePointer2, PanelLeft, PanelRight, Play, Redo2, ShieldCheck, Smartphone, Sparkles, Tablet, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { saveLabel, type SaveStatus } from '../../lib/studio/autosave';
import { qualitySummary, type Finding } from '../../lib/studio/quality';
import { IconButton } from './controls';
import { DEVICE_PRESETS, MAX_FRAME_WIDTH, MIN_FRAME_WIDTH, deviceOfWidth, type DeviceId } from './devices';

const DEVICE_ICON = { desktop: Monitor, tablet: Tablet, mobile: Smartphone } as const;

function SaveChip({ status, lastSavedAt, error, onRetry }: { status: SaveStatus; lastSavedAt: number | null; error: string | null; onRetry: () => void }) {
  // The relative time ("il y a 30 s") re-renders on its own.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(id); }, []);
  const tone = status === 'saved' ? 'text-emerald-700 dark:text-emerald-400' : status === 'error' || status === 'conflict' ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400';
  const Icon = status === 'saved' ? Check : status === 'saving' ? Loader2 : status === 'error' ? CloudOff : status === 'conflict' ? CircleAlert : null;
  return (
    <p role="status" aria-live="polite" className={`flex min-w-0 items-center gap-1 text-[11px] font-medium ${tone}`} title={error ?? undefined}>
      {Icon && <Icon size={11} aria-hidden className={status === 'saving' ? 'animate-spin motion-reduce:animate-none' : ''} />}
      {status === 'dirty' && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
      <span className="truncate">{saveLabel({ status, lastSavedAt, error }, now)}</span>
      {status === 'error' && <button type="button" onClick={onRetry} className="ml-1 shrink-0 font-semibold underline underline-offset-2">Réessayer</button>}
    </p>
  );
}

/** Device switch, exact width and fit/100 % — in the header from xl up, in the canvas footer below (the header cannot hold everything at tablet width). */
export function DeviceControls({ device: _device, frameWidth, onDevice, onFrameWidth, fit, onFit }: { device: DeviceId; frameWidth: number; onDevice: (d: DeviceId) => void; onFrameWidth: (w: number) => void; fit: boolean; onFit: (v: boolean) => void }) {
  const currentDevice = deviceOfWidth(frameWidth);
  return (
    <div className="flex items-center gap-2">
        <div role="radiogroup" aria-label="Appareil d’aperçu" className="flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
          {(Object.keys(DEVICE_PRESETS) as DeviceId[]).map((d) => {
            const Icon = DEVICE_ICON[d];
            return (
              <button key={d} type="button" role="radio" aria-checked={currentDevice === d} aria-label={DEVICE_PRESETS[d].label} title={`${DEVICE_PRESETS[d].label} · ${DEVICE_PRESETS[d].width} px`} onClick={() => onDevice(d)} className={`flex h-8 w-9 items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${currentDevice === d ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-900 dark:text-violet-300' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'}`}><Icon size={15} aria-hidden /></button>
            );
          })}
        </div>
        <label className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="sr-only">Largeur de l’aperçu en pixels</span>
          <input type="number" min={MIN_FRAME_WIDTH} max={MAX_FRAME_WIDTH} value={frameWidth} onChange={(e) => { const n = Number(e.target.value); if (!Number.isNaN(n)) onFrameWidth(Math.min(MAX_FRAME_WIDTH, Math.max(MIN_FRAME_WIDTH, Math.round(n)))); }} className="h-8 w-[4.25rem] rounded-lg border border-slate-200 bg-white px-2 text-right text-xs tabular-nums outline-none focus:border-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />px
        </label>
        <IconButton label={fit ? 'Taille réelle (100 %)' : 'Ajuster à l’écran'} onClick={() => onFit(!fit)} active={fit}><Maximize2 size={15} aria-hidden /></IconButton>
    </div>
  );
}

export function StudioHeader(props: {
  kind: 'page' | 'email'; name: string; onRename: (name: string) => void; readOnly: boolean;
  status: SaveStatus; lastSavedAt: number | null; error: string | null; onSaveNow: () => void;
  canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void;
  device: DeviceId; frameWidth: number; onDevice: (d: DeviceId) => void; onFrameWidth: (w: number) => void; fit: boolean; onFit: (v: boolean) => void;
  mode: 'edit' | 'test'; onMode: (m: 'edit' | 'test') => void;
  findings: Finding[]; onPreview?: () => void; onTestSend?: () => void; onQuality: () => void; onAssistant: () => void; onVersions: () => void; onShortcuts: () => void; onBack: () => void;
  leftOpen: boolean; rightOpen: boolean; onToggleLeft: () => void; onToggleRight: () => void;
}) {
  const { kind, name, onRename } = props;
  const [draft, setDraft] = useState<string | null>(null);
  const q = qualitySummary(props.findings);
  const commit = () => { const v = (draft ?? name).trim(); setDraft(null); if (v && v !== name) onRename(v); };

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 overflow-hidden border-b border-slate-200 bg-white px-2 dark:border-slate-800 dark:bg-slate-900 sm:px-3">
      <IconButton label="Retour à la bibliothèque" onClick={props.onBack}><ArrowLeft size={17} aria-hidden /></IconButton>
      <IconButton label="Afficher les composants" onClick={props.onToggleLeft} active={props.leftOpen}><PanelLeft size={16} aria-hidden /></IconButton>

      <div className="min-w-0 flex-1 xl:flex-none xl:basis-60">
        <label className="sr-only" htmlFor="studio-name">Nom du template</label>
        <input id="studio-name" value={draft ?? name} disabled={props.readOnly} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setDraft(null); (e.target as HTMLInputElement).blur(); } }} maxLength={255} className="block h-6 w-full truncate rounded-md border border-transparent bg-transparent px-1 text-sm font-bold text-slate-900 outline-none hover:border-slate-200 focus:border-violet-400 focus:bg-white dark:text-slate-100 dark:hover:border-slate-700 dark:focus:bg-slate-950" />
        <div className="px-1">{props.readOnly ? <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">Lecture seule</p> : <SaveChip status={props.status} lastSavedAt={props.lastSavedAt} error={props.error} onRetry={props.onSaveNow} />}</div>
      </div>

      <div className="mx-auto hidden xl:block"><DeviceControls device={props.device} frameWidth={props.frameWidth} onDevice={props.onDevice} onFrameWidth={props.onFrameWidth} fit={props.fit} onFit={props.onFit} /></div>

      <div className="ml-auto flex shrink-0 items-center gap-0.5 xl:ml-0">
        <IconButton label="Annuler" shortcut="Ctrl+Z" onClick={props.onUndo} disabled={!props.canUndo || props.mode === 'test'}><Undo2 size={16} aria-hidden /></IconButton>
        <IconButton label="Rétablir" shortcut="Ctrl+Maj+Z" onClick={props.onRedo} disabled={!props.canRedo || props.mode === 'test'}><Redo2 size={16} aria-hidden /></IconButton>
        <span aria-hidden className="mx-1.5 hidden h-5 w-px bg-slate-200 dark:bg-slate-700 sm:block" />
        <button type="button" onClick={props.onQuality} aria-label={`Contrôle qualité : ${q.errors} à corriger, ${q.warnings} à améliorer`} className="relative hidden h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-slate-600 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:bg-slate-800 sm:flex">
          <ShieldCheck size={15} aria-hidden />
          <span className="hidden lg:inline">Qualité</span>
          {(q.errors > 0 || q.warnings > 0) && <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${q.errors > 0 ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'}`}>{q.errors + q.warnings}</span>}
          {q.errors === 0 && q.warnings === 0 && <Check size={12} aria-hidden className="text-emerald-600" />}
        </button>
        <button type="button" onClick={props.onAssistant} disabled={props.readOnly || props.mode === 'test'} aria-label="Améliorer avec l’assistant" title="Améliorer avec l’assistant" className="hidden h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-40 dark:text-violet-300 dark:hover:bg-violet-500/10 sm:flex"><Sparkles size={15} aria-hidden /><span className="hidden 2xl:inline">Assistant</span></button>
        {kind === 'email' && props.onPreview && <button type="button" onClick={props.onPreview} aria-label="Aperçu du message" title="Aperçu du message" className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-slate-600 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:bg-slate-800"><Eye size={15} aria-hidden /><span className="hidden 2xl:inline">Aperçu</span></button>}
        {kind === 'email' && props.onTestSend && <button type="button" onClick={props.onTestSend} disabled={props.readOnly} aria-label="Envoyer un e-mail de test" title="Envoyer un e-mail de test" className="hidden h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-slate-600 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800 sm:flex"><Send size={14} aria-hidden /><span className="hidden 2xl:inline">Test</span></button>}
        <IconButton label="Historique des versions" onClick={props.onVersions} disabled={props.readOnly}><History size={16} aria-hidden /></IconButton>
        <span className="hidden sm:block"><IconButton label="Raccourcis clavier" shortcut="?" onClick={props.onShortcuts}><Keyboard size={16} aria-hidden /></IconButton></span>
        <div role="radiogroup" aria-label="Mode" className="ml-1 flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
          <button type="button" role="radio" aria-checked={props.mode === 'edit'} onClick={() => props.onMode('edit')} className={`flex h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${props.mode === 'edit' ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-900 dark:text-violet-300' : 'text-slate-500'}`}><MousePointer2 size={13} aria-hidden /><span className="hidden lg:inline">Édition</span></button>
          <button type="button" role="radio" aria-checked={props.mode === 'test'} onClick={() => props.onMode('test')} title={kind === 'page' ? 'Essayer la page comme le ferait un destinataire' : 'Voir le message tel qu’il sera lu'} className={`flex h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${props.mode === 'test' ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-900 dark:text-violet-300' : 'text-slate-500'}`}><Play size={13} aria-hidden /><span className="hidden lg:inline">Test</span></button>
        </div>
        <IconButton label="Afficher les propriétés" onClick={props.onToggleRight} active={props.rightOpen}><PanelRight size={16} aria-hidden /></IconButton>
      </div>
    </header>
  );
}
