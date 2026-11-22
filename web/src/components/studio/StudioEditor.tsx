"use client";

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleAlert, FileWarning, Layers, Plus, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { applyBrand, type BrandTokens } from '../../lib/studio/brand';
import { cloneBlock, findBlock, flattenLayers, insertBlock, mapBlock, moveBlock, nudgeBlock, pasteBlock, pasteTarget, removeBlock, type DropTarget } from '../../lib/studio/doc-ops';
import { historyReducer, initialHistory } from '../../lib/studio/history';
import { checkQuality, type Finding } from '../../lib/studio/quality';
import { LEAF_BLOCK_TYPES, createLeafBlock, type DesignTokens, type TemplateBlock, type TemplateBlockDocument } from '../../lib/template-blocks';
import type { StudioAsset } from './AssetLibrary';
import { Canvas, type CanvasKey } from './Canvas';
import { CanvasBar } from './CanvasBar';
import { deviceOfWidth, initialFrame, presetsFor, type DeviceId } from './devices';
import { DragProvider, type DragPayload } from './drag-manager';
import { LeftPanel, type LeftTab } from './LeftPanel';
import { SaveComponentDialog } from './CustomBlocks';
import { EmailPreviewDialog, TestSendDialog } from './EmailDialogs';
import { DemoOutcomeDialog, QualityDialog, ShortcutsDialog, VersionsDialog } from './StudioDialogs';
import { AssistantDialog } from './StudioAssistant';
import { StudioHeader } from './StudioHeader';
import { StudioProperties, type Patch } from './StudioProperties';
import { clearBackup, readBackup, useAutosave } from './use-autosave';
import { useCanvasHtml } from './use-canvas-html';
import { useMessagePreview } from './use-message-preview';

export type StudioTemplate = {
  id: string; organizationId: string | null; name: string; category: string; language: string; isActive: boolean; createdBy: string | null; updatedAt: string;
  blocks: TemplateBlockDocument | null; description?: string; subject?: string;
};

const CLIPBOARD_KEY = 'humely:studio-clipboard';
const KNOWN_TYPES = new Set<string>([...LEAF_BLOCK_TYPES, 'COLUMNS']);

function readClipboard(): TemplateBlock | null {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(CLIPBOARD_KEY) ?? 'null') as TemplateBlock | null;
    return parsed && typeof parsed === 'object' && KNOWN_TYPES.has(parsed.type) ? parsed : null;
  } catch { return null; }
}
function writeClipboard(block: TemplateBlock) { try { window.localStorage.setItem(CLIPBOARD_KEY, JSON.stringify(block)); } catch { /* a copy that cannot be stored simply cannot be pasted */ } }

const isTyping = (target: EventTarget | null) => {
  const el = target as HTMLElement | null;
  return Boolean(el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable));
};

/**
 * The Creator Studio for landing pages and e-mails — ONE editor for both (`kind`). Everything that is not specific to a kind is
 * shared: the canvas, the layers, the autosave and its conflict handling, the history, the asset library, the quality checks.
 */
export function StudioEditor({ kind, template }: { kind: 'page' | 'email'; template: StudioTemplate }) {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const base = kind === 'page' ? '/page-templates' : '/email-templates';
  const listHref = kind === 'page' ? '/page-templates' : '/email-templates';
  const storageId = `${kind}-${template.id}`;

  const [history, dispatch] = useReducer(historyReducer<TemplateBlockDocument>, template.blocks!, initialHistory);
  const doc = history.present;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(new Set());
  const [mode, setMode] = useState<'edit' | 'test'>('edit');
  // Opens at the width that shows the message at its real size: an e-mail's reading pane on a computer, the phone's own width on a phone.
  const [opening] = useState(() => initialFrame(kind, typeof window === 'undefined' ? 1280 : window.innerWidth));
  const [device, setDevice] = useState<DeviceId>(opening.device);
  const [frameWidth, setFrameWidth] = useState(opening.width);
  const [leftTab, setLeftTab] = useState<LeftTab>('blocks');
  const [fit, setFit] = useState(true);
  const [name, setName] = useState(template.name);
  const [subject, setSubject] = useState(template.subject ?? '');
  const [overflowPx, setOverflowPx] = useState(0);
  const [dialog, setDialog] = useState<null | 'quality' | 'versions' | 'shortcuts' | 'demo' | 'assistant' | 'preview' | 'test' | 'component'>(null);
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const leftOpenRef = useRef(false);
  const rightOpenRef = useRef(false);
  useEffect(() => { leftOpenRef.current = leftOpen; rightOpenRef.current = rightOpen; });
  // A crash or a closed tab leaves a local copy: offered back if it was made on top of exactly the version the server still holds.
  const [backup, setBackup] = useState<TemplateBlockDocument | null>(() => {
    const b = readBackup(storageId);
    return b && b.base === template.updatedAt && JSON.stringify(b.doc) !== JSON.stringify(template.blocks) ? b.doc : null;
  });

  const commit = useCallback((next: TemplateBlockDocument, key?: string) => dispatch({ type: 'commit', value: next, key, now: Date.now() }), []);
  const docRef = useRef(doc);
  const selectedRef = useRef(selectedId);
  useEffect(() => { docRef.current = doc; selectedRef.current = selectedId; });

  // --- Save ---------------------------------------------------------------------------------------------------------
  const nameRef = useRef(name);
  const subjectRef = useRef(subject);
  useEffect(() => { nameRef.current = name; subjectRef.current = subject; });

  const save = useCallback(async (document: TemplateBlockDocument, baseStamp: string) => {
    // name, description, category, language and isActive are not edited here; resending what the server held at load is safe
    // because a change made elsewhere is exactly what the base-stamp check turns into a conflict instead of an overwrite.
    const body = kind === 'page'
      ? { name: nameRef.current, description: template.description ?? '', category: template.category, language: template.language, contentType: 'HTML', editorMode: 'VISUAL', blocks: document, isActive: template.isActive, baseUpdatedAt: baseStamp }
      : { name: nameRef.current, subject: subjectRef.current, category: template.category, language: template.language, contentType: 'HTML', editorMode: 'VISUAL', blocks: document, isActive: template.isActive, baseUpdatedAt: baseStamp };
    const saved = await apiFetch<{ updatedAt: string }>(`${base}/${template.id}`, { method: 'PATCH', body: JSON.stringify(body) });
    queryClient.setQueryData(['studio-template', kind, template.id], (old: StudioTemplate | undefined) => (old ? { ...old, name: nameRef.current, subject: subjectRef.current, blocks: document, updatedAt: saved.updatedAt } : old));
    void queryClient.invalidateQueries({ queryKey: [kind === 'page' ? 'page-templates' : 'email-templates'] });
    return saved;
  }, [base, kind, queryClient, template.category, template.description, template.id, template.isActive, template.language]);

  const autosave = useAutosave({ doc, extra: `${name}\u0000${subject}`, initialStamp: template.updatedAt, save, storageId });

  // --- Preview ------------------------------------------------------------------------------------------------------
  const canvas = useCanvasHtml(doc, kind, mode === 'edit');
  // The delivered message (document, text part, sender) is only worth computing for an e-mail.
  const message = useMessagePreview(doc, subject, template.language, kind === 'email');
  const plainTextState = message.data?.plainText.state;
  const findings = useMemo(() => checkQuality(doc, { kind, subject, plainTextState }), [doc, kind, subject, plainTextState]);

  // --- Editing actions ----------------------------------------------------------------------------------------------
  const patch = useCallback<Patch>((id, change, key) => commit(mapBlock(docRef.current, id, change), key), [commit]);
  const onTokens = useCallback((change: Partial<DesignTokens>, key: string) => commit({ ...docRef.current, designTokens: { ...docRef.current.designTokens, ...change } }, `tokens:${key}`), [commit]);
  const onPreheader = useCallback((value: string) => { const next = { ...docRef.current }; if (value) next.preheader = value; else delete next.preheader; commit(next, 'preheader'); }, [commit]);
  const onPlainText = useCallback((next: { text: string; basedOn: string } | null) => { const d = { ...docRef.current }; if (next) d.plainText = next; else delete d.plainText; commit(d, 'plaintext'); }, [commit]);
  const onApplyBrand = useCallback((brand: BrandTokens) => { commit(applyBrand(docRef.current, brand)); toast.success('Identité appliquée à cette page.'); }, [commit, toast]);

  const onFix = useCallback((finding: Finding) => {
    if (!finding.fix) return;
    if (finding.fix.id === 'link-variable' && finding.blockId) {
      commit(mapBlock(docRef.current, finding.blockId, (b) => (b.type === 'BUTTON' ? { ...b, props: { ...b.props, href: '{{link}}' } } : b)));
      toast.success('Le bouton utilise maintenant le lien de la campagne.');
    } else if (finding.fix.id === 'regenerate-text') {
      onPlainText(null);
      toast.success('Version texte régénérée à partir des blocs.');
    } else if (finding.fix.id === 'open-settings') {
      setDialog(null); setSelectedId(null); setRightOpen(true); setLeftOpen(false);
    }
  }, [commit, onPlainText, toast]);

  const select = useCallback((id: string | null) => { setSelectedId(id); if (id) setRightOpen(true); }, []);

  /** Adds one or several blocks after the selection (inside its column for a leaf), or at the end. */
  const addBlocks = useCallback((blocks: TemplateBlock | TemplateBlock[]) => {
    const list = Array.isArray(blocks) ? blocks : [blocks];
    let next = docRef.current;
    let target: DropTarget = pasteTarget(next, list[0], selectedRef.current);
    for (const block of list) {
      next = insertBlock(next, block, target);
      target = { ...target, index: target.index + 1 };
    }
    commit(next);
    setSelectedId(list[0].id);
    setLeftOpen(false);
  }, [commit]);

  const onDrop = useCallback((payload: DragPayload, target: DropTarget) => {
    if (payload.kind === 'move') { commit(moveBlock(docRef.current, payload.id, target)); setSelectedId(payload.id); return; }
    const made = payload.make();
    const list = Array.isArray(made) ? made : [made];
    let next = docRef.current;
    let at = target;
    for (const block of list) { next = insertBlock(next, block, at); at = { ...at, index: at.index + 1 }; }
    commit(next);
    setSelectedId(list[0].id);
    setLeftOpen(false);
  }, [commit]);

  const remove = useCallback(() => {
    const id = selectedRef.current;
    if (!id) return;
    commit(removeBlock(docRef.current, id));
    setSelectedId(null);
  }, [commit]);
  const duplicate = useCallback(() => {
    const id = selectedRef.current;
    const found = id ? findBlock(docRef.current, id) : null;
    if (!found) return;
    const copy = cloneBlock(found.block);
    commit(insertBlock(docRef.current, copy, { parentId: found.parentId, columnIndex: found.columnIndex, index: found.index + 1 }));
    setSelectedId(copy.id);
  }, [commit]);
  const nudge = useCallback((direction: -1 | 1) => { const id = selectedRef.current; if (id) commit(nudgeBlock(docRef.current, id, direction)); }, [commit]);
  const copy = useCallback((cut: boolean) => {
    const id = selectedRef.current;
    const found = id ? findBlock(docRef.current, id) : null;
    if (!found) return;
    writeClipboard(found.block);
    toast.success(cut ? 'Bloc coupé.' : 'Bloc copié.');
    if (cut) remove();
  }, [remove, toast]);
  const paste = useCallback(() => {
    const clip = readClipboard();
    if (!clip) { toast.error('Rien à coller : copiez d’abord un bloc.'); return; }
    const result = pasteBlock(docRef.current, clip, selectedRef.current);
    commit(result.doc);
    setSelectedId(result.id);
  }, [commit, toast]);

  const onPickAsset = useCallback((asset: StudioAsset) => {
    const sel = selectedRef.current ? findBlock(docRef.current, selectedRef.current) : null;
    if (sel?.block.type === 'IMAGE') { commit(mapBlock(docRef.current, sel.block.id, (b) => ({ ...b, props: { ...b.props, src: `asset:${asset.id}`, alt: (b.props as { alt: string }).alt || asset.name } }) as TemplateBlock)); toast.success('Image remplacée.'); return; }
    const image = createLeafBlock('IMAGE', docRef.current.designTokens.primaryColor);
    addBlocks({ ...image, props: { ...image.props, src: `asset:${asset.id}`, alt: asset.name, width: Math.max(20, Math.min(asset.width ?? 240, 240)) } } as TemplateBlock);
  }, [addBlocks, commit, toast]);

  // --- Keyboard -----------------------------------------------------------------------------------------------------
  const handleKey = useCallback((k: CanvasKey, event?: KeyboardEvent) => {
    const meta = k.ctrl || k.meta;
    const stop = () => { event?.preventDefault(); };
    const key = k.key.toLowerCase();
    if (meta && key === 's') { stop(); void autosave.saveNow(); return; }
    if (mode === 'test') return;
    if (meta && key === 'z') { stop(); dispatch({ type: k.shift ? 'redo' : 'undo' }); return; }
    if (meta && key === 'y') { stop(); dispatch({ type: 'redo' }); return; }
    if (meta && key === 'c') { if (selectedRef.current) { stop(); copy(false); } return; }
    if (meta && key === 'x') { if (selectedRef.current) { stop(); copy(true); } return; }
    if (meta && key === 'v') { stop(); paste(); return; }
    if (meta && key === 'd') { stop(); duplicate(); return; }
    if (k.alt && k.key === 'ArrowUp') { stop(); nudge(-1); return; }
    if (k.alt && k.key === 'ArrowDown') { stop(); nudge(1); return; }
    if ((k.key === 'Delete' || k.key === 'Backspace') && selectedRef.current) { stop(); remove(); return; }
    if (k.key === 'Escape') { setSelectedId(null); return; }
    if (k.key === '?') { setDialog('shortcuts'); return; }
    if ((k.key === 'ArrowDown' || k.key === 'ArrowUp') && !k.alt) {
      const layers = flattenLayers(docRef.current);
      if (layers.length === 0) return;
      stop();
      const at = layers.findIndex((n) => n.id === selectedRef.current);
      const next = k.key === 'ArrowDown' ? Math.min(layers.length - 1, at + 1) : Math.max(0, at === -1 ? 0 : at - 1);
      setSelectedId(layers[next].id);
    }
  }, [autosave, copy, duplicate, mode, nudge, paste, remove]);

  // Keys typed on the page itself (not in a field) and keys forwarded from the preview frame take the same road.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (leftOpenRef.current || rightOpenRef.current) && !(e.target as HTMLElement | null)?.closest?.('[role="dialog"]')) { setLeftOpen(false); setRightOpen(false); return; }
      // A key pressed inside a dialog belongs to the dialog: Escape closes it (and must not also deselect the block), Delete or
      // Ctrl+Z must never reach the document behind it.
      if ((e.target as HTMLElement | null)?.closest?.('[role="dialog"]')) return;
      if (isTyping(e.target) && !((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's')) return;
      handleKey({ key: e.key, ctrl: e.ctrlKey, meta: e.metaKey, shift: e.shiftKey, alt: e.altKey }, e);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleKey]);
  const onFrameKey = useCallback((k: CanvasKey) => handleKey(k), [handleKey]);

  // --- Device / frame -----------------------------------------------------------------------------------------------
  const chooseDevice = (d: DeviceId) => {
    const preset = presetsFor(kind)[d].width;
    // On a phone the "Mobile" preview is the phone itself: its own width, not a 390 px frame that would have to be shrunk to fit.
    setDevice(d); setFrameWidth(d === 'mobile' && window.innerWidth <= 640 ? initialFrame(kind, window.innerWidth).width : preset);
  };
  const chooseWidth = (w: number) => { setFrameWidth(w); setDevice(deviceOfWidth(w, kind)); };

  // --- Edit request (double-click) focuses the content field of the properties panel ----------------------------------
  const onEditRequest = useCallback((id: string) => {
    setSelectedId(id); setRightOpen(true);
    setTimeout(() => (document.querySelector('[data-studio-content] input, [data-studio-content] textarea') as HTMLElement | null)?.focus(), 60);
  }, []);
  const onActivate = useCallback((id: string | null) => {
    const found = id ? findBlock(docRef.current, id) : null;
    // A click on the button or on a provider's button leads into the (generic) awareness journey; any other link does nothing in a test.
    if (found && (found.block.type === 'BUTTON' || found.block.type === 'SSO')) setDialog('demo');
    else if (found?.block.type === 'LINKS') toast.success('Lien d’information : sans effet dans le test.');
  }, [toast]);

  // --- Conflict / reload --------------------------------------------------------------------------------------------
  const reloadFromServer = useCallback(async () => {
    const fresh = await apiFetch<StudioTemplate>(`${base}/${template.id}`);
    if (fresh.blocks) dispatch({ type: 'reset', value: fresh.blocks });
    setName(fresh.name); if (fresh.subject !== undefined) setSubject(fresh.subject);
    autosave.rebase(fresh.updatedAt, false, fresh.blocks ?? undefined);
    queryClient.setQueryData(['studio-template', kind, template.id], fresh);
    setSelectedId(null);
  }, [autosave, base, kind, queryClient, template.id]);

  const rename = useCallback((next: string) => setName(next), []);

  // The conflict banner and the others are about the document; the rest of the page is the three zones.
  const selected = selectedId ? findBlock(doc, selectedId)?.block ?? null : null;
  const canNudge = (() => {
    if (!selectedId) return { up: false, down: false };
    const f = findBlock(doc, selectedId);
    if (!f) return { up: false, down: false };
    const parent = f.parentId ? doc.blocks.find((b) => b.id === f.parentId) : null;
    const len = parent && parent.type === 'COLUMNS' ? parent.props.columns[f.columnIndex].length : doc.blocks.length;
    return { up: f.index > 0, down: f.index < len - 1 };
  })();

  const status = autosave.state.status;
  const primary = doc.designTokens.primaryColor;
  const quickStart: Array<{ type: 'HEADING' | 'TEXT' | 'IMAGE' | 'BUTTON'; label: string }> = [{ type: 'HEADING', label: 'Titre' }, { type: 'TEXT', label: 'Paragraphe' }, { type: 'IMAGE', label: 'Image' }, { type: 'BUTTON', label: 'Bouton' }];
  const emptyHint = (
    <div className="pointer-events-auto w-full max-w-sm rounded-2xl border border-dashed border-violet-300 bg-white/90 px-6 py-6 text-center dark:border-violet-500/40 dark:bg-slate-900/90">
      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{kind === 'email' ? 'Commencez votre e-mail' : 'Commencez votre page'}</p>
      <p className="mt-1.5 text-xs leading-5 text-slate-600 dark:text-slate-300">Glissez un bloc depuis la bibliothèque, ou ajoutez-en un d’un clic. Rien n’est imposé : tout se modifie ensuite.</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {quickStart.map((q) => <button key={q.type} type="button" onClick={() => addBlocks(createLeafBlock(q.type, primary))} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none hover:border-violet-300 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"><Plus size={13} aria-hidden />{q.label}</button>)}
      </div>
      <button type="button" onClick={() => { setLeftTab('sections'); setLeftOpen(true); setRightOpen(false); }} className="mt-3 text-xs font-semibold text-violet-700 underline underline-offset-2 hover:text-violet-600 dark:text-violet-300">Voir les sections prêtes à l’emploi</button>
    </div>
  );

  return (
    <DragProvider onDrop={onDrop}>
      <div className="flex h-screen flex-col bg-slate-50 dark:bg-slate-950">
        <StudioHeader
          kind={kind} name={name} onRename={rename} readOnly={false}
          status={status} lastSavedAt={autosave.state.lastSavedAt} error={autosave.state.error} onSaveNow={() => void autosave.saveNow()}
          canUndo={history.past.length > 0} canRedo={history.future.length > 0} onUndo={() => dispatch({ type: 'undo' })} onRedo={() => dispatch({ type: 'redo' })} editing={mode === 'edit'}
          findings={findings} onPreview={kind === 'email' ? () => setDialog('preview') : undefined} onTestSend={kind === 'email' ? () => setDialog('test') : undefined} onQuality={() => setDialog('quality')} onAssistant={() => setDialog('assistant')} onVersions={() => setDialog('versions')} onShortcuts={() => setDialog('shortcuts')}
          onBack={() => { void autosave.saveNow().finally(() => router.push(listHref)); }}
        />

        {status === 'conflict' && (
          <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-900 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-100">
            <CircleAlert size={15} aria-hidden className="shrink-0" />
            <span className="min-w-0 flex-1"><strong>Ce template a été modifié ailleurs</strong> (un autre onglet ou une autre personne) depuis votre dernier enregistrement. Rien n’a été écrasé.</span>
            <button type="button" onClick={() => void reloadFromServer()} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-rose-700 px-3 font-semibold text-white hover:bg-rose-600"><RotateCcw size={13} aria-hidden />Charger la version du serveur</button>
            <button type="button" onClick={() => autosave.rebase(autosave.state.conflictStamp || template.updatedAt, true)} className="inline-flex h-8 items-center rounded-lg border border-rose-300 bg-white px-3 font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-slate-900 dark:text-rose-200">Garder ma version</button>
          </div>
        )}
        {status === 'error' && autosave.state.error && (
          <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200">
            <FileWarning size={14} aria-hidden className="shrink-0" /><span className="min-w-0 flex-1">Vos modifications ne sont pas encore enregistrées : {autosave.state.error}. Elles sont gardées dans ce navigateur.</span>
            <button type="button" onClick={() => void autosave.saveNow()} className="font-semibold underline underline-offset-2">Réessayer</button>
          </div>
        )}
        {backup && (
          <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-violet-200 bg-violet-50 px-4 py-2.5 text-xs text-violet-900 dark:border-violet-500/30 dark:bg-violet-950/40 dark:text-violet-100">
            <span className="min-w-0 flex-1">Des modifications non enregistrées ont été retrouvées sur cet appareil (fermeture ou panne avant la sauvegarde).</span>
            <button type="button" onClick={() => { commit(backup); setBackup(null); toast.success('Modifications récupérées.'); }} className="inline-flex h-8 items-center rounded-lg bg-violet-700 px-3 font-semibold text-white hover:bg-violet-600">Les récupérer</button>
            <button type="button" onClick={() => { clearBackup(storageId); setBackup(null); }} className="inline-flex h-8 items-center rounded-lg border border-violet-300 bg-white px-3 font-semibold text-violet-800 dark:border-violet-500/40 dark:bg-slate-900 dark:text-violet-200">Ignorer</button>
          </div>
        )}

        <div className="relative grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] lg:grid-cols-[17.5rem_minmax(0,1fr)_20rem]">
          <div className={`${leftOpen ? 'absolute inset-y-0 left-0 z-30 flex w-[min(18rem,calc(100vw-3rem))] shadow-2xl' : 'hidden'} min-h-0 lg:static lg:z-auto lg:flex lg:w-auto lg:shadow-none`}>
            <LeftPanel kind={kind} doc={doc} selectedId={selectedId} hiddenIds={hiddenIds} primary={primary} tab={leftTab} onTab={setLeftTab} onAdd={addBlocks} onSelect={select}
              onToggleHidden={(id) => setHiddenIds((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; })} onPickAsset={onPickAsset} />
          </div>

          <main className="flex min-h-0 min-w-0 flex-col" aria-label="Zone de création">
            <CanvasBar kind={kind} frameWidth={frameWidth} onDevice={chooseDevice} onFrameWidth={chooseWidth} fit={fit} onFit={setFit} mode={mode} onMode={(m) => { setMode(m); if (m === 'test') setSelectedId(null); }} />
            <Canvas
              kind={kind}
              doc={doc} html={canvas.html} renderError={canvas.error} mode={mode} device={device} frameWidth={frameWidth} onFrameWidth={chooseWidth} fit={fit}
              selectedId={selectedId} hiddenIds={hiddenIds} onSelect={select} onEditRequest={onEditRequest} onActivate={onActivate} onKey={onFrameKey} onOverflow={setOverflowPx}
              onDuplicate={duplicate} onDelete={remove} onNudge={nudge} canNudge={canNudge} emptyHint={emptyHint} pageBackground={kind === 'email' ? doc.designTokens.backgroundColor : undefined}
            />
            <footer className="flex min-h-8 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-slate-200 bg-white px-3 py-1 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              <span className="hidden lg:inline">{mode === 'test' ? (kind === 'email' ? 'Mode lecture : le message tel que le recevra un collaborateur. Rien n’est enregistré ni envoyé.' : 'Mode test : la page réagit comme pour un destinataire. Rien n’est enregistré ni envoyé.') : 'Cliquez un bloc pour le modifier · double-clic pour son contenu · glissez pour réorganiser'}</span>
              {overflowPx > 0 && <button type="button" onClick={() => setDialog('quality')} className="font-semibold text-amber-700 underline underline-offset-2 dark:text-amber-400">Débordement de {overflowPx} px</button>}
            </footer>
          </main>

          <div className={`${rightOpen ? 'absolute inset-y-0 right-0 z-30 flex w-[min(20rem,calc(100vw-3rem))] shadow-2xl' : 'hidden'} min-h-0 lg:static lg:z-auto lg:flex lg:w-auto lg:shadow-none`}>
            <StudioProperties kind={kind} doc={doc} selected={selected} patch={patch} onTokens={onTokens} onPreheader={onPreheader} onApplyBrand={onApplyBrand} subject={subject} onSubject={setSubject} detailHref={`${listHref}/${template.id}`} message={message.data} onPlainText={onPlainText} onSaveComponent={() => setDialog('component')} />
          </div>
          {(leftOpen || rightOpen) && <button type="button" aria-label="Fermer le panneau" onClick={() => { setLeftOpen(false); setRightOpen(false); }} className="absolute inset-0 z-20 bg-slate-900/30 lg:hidden" />}
        </div>

        <nav aria-label="Panneaux de l’éditeur" className="flex shrink-0 items-stretch border-t border-slate-200 bg-white lg:hidden dark:border-slate-800 dark:bg-slate-900">
          {([
            { id: 'add', label: 'Ajouter', icon: Plus, on: leftOpen && leftTab !== 'layers', run: () => { if (leftOpen && leftTab !== 'layers') { setLeftOpen(false); } else { setLeftTab('blocks'); setLeftOpen(true); setRightOpen(false); } } },
            { id: 'layers', label: 'Structure', icon: Layers, on: leftOpen && leftTab === 'layers', run: () => { if (leftOpen && leftTab === 'layers') { setLeftOpen(false); } else { setLeftTab('layers'); setLeftOpen(true); setRightOpen(false); } } },
            { id: 'props', label: selected ? 'Propriétés' : 'Réglages', icon: SlidersHorizontal, on: rightOpen, run: () => { setRightOpen((v) => !v); setLeftOpen(false); } },
          ] as const).map((d) => (
            <button key={d.id} type="button" aria-pressed={d.on} onClick={d.run} className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold outline-none focus-visible:bg-slate-50 dark:focus-visible:bg-slate-800 ${d.on ? 'text-violet-700 dark:text-violet-300' : 'text-slate-500 dark:text-slate-400'}`}>
              <d.icon size={18} aria-hidden />{d.label}
            </button>
          ))}
        </nav>

        <QualityDialog open={dialog === 'quality'} onClose={() => setDialog(null)} findings={findings} kind={kind} overflowPx={overflowPx} deviceLabel={`${frameWidth} px`} onSelect={(id) => { setMode('edit'); select(id); }} onFix={onFix} />
        <VersionsDialog open={dialog === 'versions'} onClose={() => setDialog(null)} kind={kind} templateId={template.id} doc={doc} beforeRestore={async () => { await autosave.saveNow(); }} onRestored={reloadFromServer} />
        <AssistantDialog open={dialog === 'assistant'} onClose={() => setDialog(null)} kind={kind} doc={doc} onApply={(next) => { commit(next); toast.success('Changements appliqués. Ctrl+Z pour revenir en arrière.'); }} />
        {kind === 'email' && <EmailPreviewDialog open={dialog === 'preview'} onClose={() => setDialog(null)} preview={message.data} loading={message.loading} error={message.error} />}
        {kind === 'email' && <TestSendDialog open={dialog === 'test'} onClose={() => setDialog(null)} doc={doc} subject={subject} language={template.language} hasSender={message.data ? message.data.sender !== null : null} />}
        <SaveComponentDialog open={dialog === 'component'} onClose={() => setDialog(null)} block={selected} kind={kind} />
        <ShortcutsDialog open={dialog === 'shortcuts'} onClose={() => setDialog(null)} />
        <DemoOutcomeDialog open={dialog === 'demo'} onClose={() => setDialog(null)} />
      </div>
    </DragProvider>
  );
}

/** The editor can only open a visual, organisation-owned template the caller may edit; everything else gets a clear explanation, never a half-working canvas. */
export function useStudioTemplate(kind: 'page' | 'email', id: string, enabled: boolean) {
  const base = kind === 'page' ? '/page-templates' : '/email-templates';
  return useQuery<StudioTemplate>({ queryKey: ['studio-template', kind, id], queryFn: () => apiFetch(`${base}/${id}`), enabled, staleTime: 0, gcTime: 0, refetchOnWindowFocus: false });
}

export function useCanEdit(template: StudioTemplate | undefined) {
  const { user, hasPermission } = useAuth();
  if (!template || template.organizationId === null) return false;
  return hasPermission('templates.edit_org') || (hasPermission('templates.edit_own') && template.createdBy === user?.id);
}

