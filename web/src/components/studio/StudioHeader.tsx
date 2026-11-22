"use client";

import { ArrowLeft, Check, CircleAlert, CloudOff, Eye, History, Keyboard, Loader2, MoreHorizontal, Redo2, Save, Send, ShieldCheck, Sparkles, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { saveLabel, type SaveStatus } from '../../lib/studio/autosave';
import { qualitySummary, type Finding } from '../../lib/studio/quality';
import { useMediaQuery } from '../course-studio/use-media-query';
import { DropdownMenu } from '../ui/DropdownMenu';
import { IconButton } from './controls';

function SaveStatusLine({ status, lastSavedAt, error }: { status: SaveStatus; lastSavedAt: number | null; error: string | null }) {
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
    </p>
  );
}

/** The save action, always visible. Changes are saved on their own; this button says so, and saves on the spot when asked (Ctrl+S does the same). */
function SaveButton({ status, onSave }: { status: SaveStatus; onSave: () => void }) {
  const pending = status === 'dirty' || status === 'error';
  const saving = status === 'saving';
  const label = saving ? 'Enregistrement…' : pending ? 'Enregistrer' : 'Enregistré';
  return (
    <button type="button" onClick={onSave} disabled={saving || status === 'conflict'} aria-keyshortcuts="Control+S" title={pending ? 'Enregistrer maintenant (Ctrl+S)' : 'Vos modifications sont enregistrées automatiquement'} className={`flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-1 disabled:cursor-default ${pending ? 'bg-violet-600 text-white shadow-sm hover:bg-violet-500' : 'border border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}>
      {saving ? <Loader2 size={14} aria-hidden className="animate-spin motion-reduce:animate-none" /> : pending ? <Save size={14} aria-hidden /> : <Check size={14} aria-hidden className="text-emerald-600" />}
      <span className={pending || saving ? '' : 'sr-only sm:not-sr-only'}>{label}</span>
    </button>
  );
}

const textButton = 'hidden h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-slate-600 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800';

/**
 * The file's own actions: leave, name and save state, history, then what checks or tests the message. What acts on the canvas (device, width, edit or read) lives in the bar above it.
 * Below `lg` the secondary actions fold into the « Plus » menu; the panels open from the dock at the bottom of the screen.
 */
export function StudioHeader(props: {
  kind: 'page' | 'email'; name: string; onRename: (name: string) => void; readOnly: boolean;
  status: SaveStatus; lastSavedAt: number | null; error: string | null; onSaveNow: () => void;
  canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void; editing: boolean;
  findings: Finding[]; onPreview?: () => void; onTestSend?: () => void; onQuality: () => void; onAssistant: () => void; onVersions: () => void; onShortcuts: () => void; onBack: () => void;
}) {
  const { kind, name, onRename } = props;
  const [draft, setDraft] = useState<string | null>(null);
  const q = qualitySummary(props.findings);
  const issues = q.errors + q.warnings;
  const commit = () => { const v = (draft ?? name).trim(); setDraft(null); if (v && v !== name) onRename(v); };

  // From lg up, quality, assistant and test-send have their own buttons: the menu keeps what is left.
  const wide = useMediaQuery('(min-width: 1024px)');
  const full = [
    { label: issues > 0 ? `Contrôle qualité (${issues})` : 'Contrôle qualité', icon: <ShieldCheck size={15} aria-hidden />, onClick: props.onQuality },
    { label: 'Améliorer avec l’assistant', icon: <Sparkles size={15} aria-hidden />, onClick: props.onAssistant, disabled: props.readOnly || !props.editing },
    ...(kind === 'email' && props.onTestSend ? [{ label: 'Envoyer un e-mail de test', icon: <Send size={15} aria-hidden />, onClick: props.onTestSend, disabled: props.readOnly }] : []),
    { label: 'Historique des versions', icon: <History size={15} aria-hidden />, onClick: props.onVersions, disabled: props.readOnly },
    { label: 'Raccourcis clavier', icon: <Keyboard size={15} aria-hidden />, onClick: props.onShortcuts },
  ];
  const menu = wide ? full.slice(full.length - 2) : full;

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-2 dark:border-slate-800 dark:bg-slate-900 sm:px-3">
      <IconButton label="Retour à la bibliothèque" onClick={props.onBack}><ArrowLeft size={17} aria-hidden /></IconButton>

      <div className="min-w-0 flex-1 lg:max-w-sm">
        <label className="sr-only" htmlFor="studio-name">Nom du template</label>
        <input id="studio-name" value={draft ?? name} disabled={props.readOnly} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setDraft(null); (e.target as HTMLInputElement).blur(); } }} maxLength={255} className="block h-6 w-full truncate rounded-md border border-transparent bg-transparent px-1 text-sm font-bold text-slate-900 outline-none hover:border-slate-200 focus:border-violet-400 focus:bg-white dark:text-slate-100 dark:hover:border-slate-700 dark:focus:bg-slate-950" />
        <div className="px-1">{props.readOnly ? <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">Lecture seule</p> : <SaveStatusLine status={props.status} lastSavedAt={props.lastSavedAt} error={props.error} />}</div>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1">
        <IconButton label="Annuler" shortcut="Ctrl+Z" onClick={props.onUndo} disabled={!props.canUndo || !props.editing}><Undo2 size={16} aria-hidden /></IconButton>
        <IconButton label="Rétablir" shortcut="Ctrl+Maj+Z" onClick={props.onRedo} disabled={!props.canRedo || !props.editing}><Redo2 size={16} aria-hidden /></IconButton>
        <span aria-hidden className="mx-1 hidden h-5 w-px bg-slate-200 dark:bg-slate-700 lg:block" />

        <button type="button" onClick={props.onQuality} aria-label={`Qualité : ${q.errors} à corriger, ${q.warnings} à améliorer`} className={`${textButton} lg:flex`}>
          <ShieldCheck size={15} aria-hidden />Qualité
          {issues > 0 ? <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${q.errors > 0 ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'}`}>{issues}</span> : <Check size={12} aria-hidden className="text-emerald-600" />}
        </button>
        <button type="button" onClick={props.onAssistant} disabled={props.readOnly || !props.editing} className={`${textButton} text-violet-700 hover:bg-violet-50 dark:text-violet-300 lg:flex`}><Sparkles size={15} aria-hidden />Assistant</button>
        {kind === 'email' && props.onPreview && <button type="button" onClick={props.onPreview} className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-slate-600 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:bg-slate-800"><Eye size={15} aria-hidden /><span className="hidden sm:inline">Aperçu</span><span className="sr-only sm:hidden">Aperçu du message</span></button>}
        {kind === 'email' && props.onTestSend && <button type="button" onClick={props.onTestSend} disabled={props.readOnly} className={`${textButton} lg:flex`}><Send size={14} aria-hidden />Envoyer un test</button>}
        <DropdownMenu ariaLabel="Plus d’actions" align="end" triggerClassName="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800" trigger={<MoreHorizontal size={17} aria-hidden />} items={menu} />
        {!props.readOnly && <span className="ml-1"><SaveButton status={props.status} onSave={props.onSaveNow} /></span>}
      </div>
    </header>
  );
}
