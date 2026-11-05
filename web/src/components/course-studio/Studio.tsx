"use client";

import { Settings2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { friendlyError, type TrainingDetail, type TrainingStatus } from '../../lib/training';
import { ORG_SCOPE, type TrainingScopeConfig } from '../../lib/training-scope';
import {
  createChecklist, createEmailHotspot, createInboxInvestigation, createKeyPoint, createMatchingGame, createPasswordSimulator, createScenario, createQuestion, createSecurityTip, createSection, createSlide, createSummary,
  flattenCourseItems, newItemId, validateForPublish, type CourseDocument, type CourseItem, type CourseSection, type PublishValidation,
} from '../../lib/course-content';
import { Modal } from '../ui/Modal';
import { type AddableKind } from './AddContentMenu';
import { ContentList, type Selection } from './ContentList';
import { EmailHotspotEditor } from './EmailHotspotEditor';
import { InboxInvestigationEditor } from './InboxInvestigationEditor';
import { MatchingGameEditor } from './MatchingGameEditor';
import { PasswordSimulatorEditor } from './PasswordSimulatorEditor';
import { ScenarioEditor } from './ScenarioEditor';
import { ItemFocusBar } from './ItemFocusBar';
import { PedagogicalEditor } from './PedagogicalEditor';
import { PublishDialog } from './PublishDialog';
import { QuestionEditor } from './QuestionEditor';
import { SettingsTab } from './SettingsTab';
import { SlideEditor } from './SlideEditor';
import { StudioTopBar, type SaveState } from './StudioTopBar';
import { useDocumentHistory } from './useDocumentHistory';

export type ContentResponse = { trainingId: string; content: CourseDocument; revision: number; updatedAt: string };
type PublishResponse = { trainingId: string; status: TrainingStatus; publishedAt: string; versionNumber: number; draftVersionId: string };

// A general editing preference, not tied to one course — kept across sessions, best-effort (a private window or blocked
// storage just means it falls back to the default, autosave on, next time).
const AUTOSAVE_STORAGE_KEY = 'course-studio-autosave-enabled';
function readAutosavePreference(): boolean {
  try {
    return window.localStorage.getItem(AUTOSAVE_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

function findItem(doc: CourseDocument, selection: Selection): CourseItem | undefined {
  if (!selection) return undefined;
  return doc.sections.find((s) => s.id === selection.sectionId)?.items.find((i) => i.id === selection.itemId);
}

function mapSection(doc: CourseDocument, sectionId: string, fn: (section: CourseSection) => CourseSection): CourseDocument {
  return { ...doc, sections: doc.sections.map((s) => (s.id === sectionId ? fn(s) : s)) };
}

function cloneItemWithNewId(item: CourseItem): CourseItem {
  if (item.type === 'QUESTION' && item.kind !== 'TRUE_FALSE') {
    const idMap = new Map(item.options.map((o) => [o.id, newItemId('opt')]));
    return { ...item, id: newItemId('item'), options: item.options.map((o) => ({ ...o, id: idMap.get(o.id)! })), correctOptionIds: item.correctOptionIds.map((id) => idMap.get(id)!) };
  }
  return { ...item, id: newItemId('item') };
}

function itemFromKind(kind: AddableKind): CourseItem {
  switch (kind) {
    case 'SLIDE': return createSlide();
    case 'QUESTION': return createQuestion('SINGLE');
    case 'KEY_POINT': return createKeyPoint();
    case 'SECURITY_TIP': return createSecurityTip();
    case 'CHECKLIST': return createChecklist();
    case 'SUMMARY': return createSummary();
    case 'EMAIL_HOTSPOT': return createEmailHotspot();
    case 'INBOX_INVESTIGATION': return createInboxInvestigation();
    case 'SCENARIO': return createScenario();
    case 'MATCHING_GAME': return createMatchingGame();
    case 'PASSWORD_SIMULATOR': return createPasswordSimulator();
  }
}

/**
 * The Course Studio editor itself, mounted only client-side (see the page: `next/dynamic(..., { ssr: false })`) — `ContentList`
 * uses `@dnd-kit`, whose internal id generator is not SSR-safe (the same reason the template block editor is dynamic-only).
 */
export function Studio({ training, initial, scope = ORG_SCOPE }: { training: TrainingDetail; initial: ContentResponse; scope?: TrainingScopeConfig }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const readOnly = training.status === 'ARCHIVED';

  const history = useDocumentHistory<CourseDocument>(initial.content);
  const docRef = useRef(history.doc);
  useEffect(() => { docRef.current = history.doc; }, [history.doc]);
  const revisionRef = useRef(initial.revision);
  // The exact document whose last save failed: autosave never re-sends the SAME failing document on its own (that was an endless
  // "Échec — Réessayer" loop) — it waits for the person to edit again or press Réessayer/Enregistrer.
  const failedDocRef = useRef<CourseDocument | null>(null);
  // State, not a ref: `hasUnsaved` below needs to read it during render, which a ref may never do.
  const [lastSavedDoc, setLastSavedDoc] = useState(history.doc);

  const [status, setStatus] = useState<TrainingStatus>(training.status);
  const [selection, setSelection] = useState<Selection>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>({ status: 'idle', savedAt: null });
  const [publishOpen, setPublishOpen] = useState(false);
  const [autosaveEnabled, setAutosaveEnabled] = useState(readAutosavePreference);
  const toggleAutosave = useCallback(() => {
    setAutosaveEnabled((prev) => {
      const next = !prev;
      try { window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, String(next)); } catch { /* best-effort, see readAutosavePreference */ }
      return next;
    });
  }, []);

  const selectedItem = findItem(history.doc, selection);

  const doSave = useCallback(async (doc: CourseDocument): Promise<boolean> => {
    setSaveState((s) => ({ ...s, status: 'saving' }));
    try {
      const result = await apiFetch<ContentResponse>(`${scope.apiBase}/${training.id}/content`, { method: 'PATCH', body: JSON.stringify({ revision: revisionRef.current, content: doc }) });
      revisionRef.current = result.revision;
      failedDocRef.current = null;
      setLastSavedDoc(doc);
      setSaveState({ status: 'saved', savedAt: new Date() });
      return true;
    } catch (cause) {
      failedDocRef.current = doc;
      if (cause instanceof HttpError && cause.status === 409) setSaveState({ status: 'conflict', savedAt: null });
      else setSaveState((s) => ({ ...s, status: 'error' }));
      return false;
    }
  }, [training.id, scope.apiBase]);

  // A question with no correct answer marked is never valid (§ the whole point of a quiz) — blocked only on an EXPLICIT
  // save (the button, Ctrl+S, or opening the preview), never on autosave: autosave exists to protect against losing
  // whatever was typed so far, not to gate it, and the publish checklist (validateForPublish) is the real final gate
  // that keeps an incomplete question out of a published course.
  const [answerErrorItemId, setAnswerErrorItemId] = useState<string | null>(null);
  const trySave = useCallback((doc: CourseDocument): Promise<boolean> => {
    const current = findItem(doc, selection);
    if (current?.type === 'QUESTION' && current.correctOptionIds.length === 0) {
      setAnswerErrorItemId(current.id);
      toast.error('Choisissez au moins une bonne réponse avant d’enregistrer cette question.');
      return Promise.resolve(false);
    }
    return doSave(doc);
  }, [selection, doSave, toast]);

  // Debounced autosave: a genuine change (reference differs from what was last confirmed saved) schedules a write ~1.2s later;
  // further edits reset the timer. Never fires again once conflicted (409) — the banner asks to reload instead. Skipped
  // entirely when the person has turned autosave off — they save explicitly instead (the "Enregistrer" button).
  useEffect(() => {
    if (readOnly || !autosaveEnabled || history.doc === lastSavedDoc || history.doc === failedDocRef.current || saveState.status === 'conflict') return;
    const timer = setTimeout(() => { void doSave(history.doc); }, 1200);
    return () => clearTimeout(timer);
  }, [history.doc, lastSavedDoc, doSave, saveState.status, readOnly, autosaveEnabled]);

  const hasUnsaved = !readOnly && (history.doc !== lastSavedDoc || saveState.status === 'error' || saveState.status === 'saving');

  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) { if (hasUnsaved) { e.preventDefault(); e.returnValue = ''; } }
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsaved]);

  const updateSelected = useCallback((item: CourseItem) => {
    if (!selection) return;
    history.set(mapSection(docRef.current, selection.sectionId, (s) => ({ ...s, items: s.items.map((i) => (i.id === item.id ? item : i)) })), { coalesce: true });
  }, [selection, history]);

  // No section titles or section management in the UI ("il faut tout mettre à la suite") — the document still has a
  // `sections` array underneath (unchanged shape, unchanged versioning), the studio just always keeps everything inside a
  // single implicit (untitled) section, created on demand the first time content is added.
  const addContent = useCallback((kind: AddableKind) => {
    const item = itemFromKind(kind);
    const doc = docRef.current;
    const targetSectionId = doc.sections[doc.sections.length - 1]?.id;
    const next = targetSectionId
      ? mapSection(doc, targetSectionId, (s) => ({ ...s, items: [...s.items, item] }))
      : { ...doc, sections: [...doc.sections, { ...createSection(), items: [item] }] };
    history.set(next);
    setSelection({ sectionId: targetSectionId ?? next.sections[next.sections.length - 1].id, itemId: item.id });
  }, [history]);
  const removeItem = useCallback((sectionId: string, itemId: string) => {
    history.set(mapSection(docRef.current, sectionId, (s) => ({ ...s, items: s.items.filter((i) => i.id !== itemId) })));
    setSelection((sel) => (sel?.itemId === itemId ? null : sel));
  }, [history]);
  const duplicateItem = useCallback((sectionId: string, itemId: string) => {
    const section = docRef.current.sections.find((s) => s.id === sectionId);
    const original = section?.items.find((i) => i.id === itemId);
    if (!original) return;
    const copy = cloneItemWithNewId(original);
    history.set(mapSection(docRef.current, sectionId, (s) => {
      const index = s.items.findIndex((i) => i.id === itemId);
      const items = [...s.items];
      items.splice(index + 1, 0, copy);
      return { ...s, items };
    }));
    setSelection({ sectionId, itemId: copy.id });
  }, [history]);
  // Reorders across the WHOLE flat sequence, not just within one section — content no longer shows section boundaries, so a
  // "move up/down" that silently did nothing at an (invisible) section edge would look like a broken button. Moving an item
  // across sections here means removing it from its section and inserting it into the neighbouring one.
  const moveItem = useCallback((_sectionId: string, itemId: string, direction: -1 | 1) => {
    const doc = docRef.current;
    const flat = flattenCourseItems(doc);
    const index = flat.findIndex((f) => f.item.id === itemId);
    const swapIndex = index + direction;
    if (index === -1 || swapIndex < 0 || swapIndex >= flat.length) return;
    const from = flat[index];
    const to = flat[swapIndex];
    if (from.sectionId === to.sectionId) {
      history.set(mapSection(doc, from.sectionId, (s) => {
        const items = [...s.items];
        const ia = items.findIndex((i) => i.id === from.item.id);
        const ib = items.findIndex((i) => i.id === to.item.id);
        [items[ia], items[ib]] = [items[ib], items[ia]];
        return { ...s, items };
      }));
    } else {
      const withoutItem = mapSection(doc, from.sectionId, (s) => ({ ...s, items: s.items.filter((i) => i.id !== from.item.id) }));
      const insertIndex = direction === 1 ? 0 : (withoutItem.sections.find((s) => s.id === to.sectionId)?.items.length ?? 0);
      history.set(mapSection(withoutItem, to.sectionId, (s) => {
        const items = [...s.items];
        items.splice(insertIndex, 0, from.item);
        return { ...s, items };
      }));
    }
  }, [history]);

  // Keyboard shortcuts (same set already proven in the template block editor): never hijacks typing in a field.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      // A contentEditable field (the rich-text editor) handles its own Ctrl+Z — hijacking it here would undo the WHOLE
      // document instead of the last keystroke, and fight the browser's own undo stack inside the field.
      const typing = (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) || (target?.isContentEditable ?? false);
      const meta = e.metaKey || e.ctrlKey;
      if (meta && e.key.toLowerCase() === 'z' && e.shiftKey) { e.preventDefault(); history.redo(); return; }
      if (meta && e.key.toLowerCase() === 'z') { e.preventDefault(); history.undo(); return; }
      // Works everywhere, including while typing — it's the whole point of letting autosave be turned off.
      if (meta && e.key.toLowerCase() === 's') { e.preventDefault(); if (!readOnly) void trySave(docRef.current); return; }
      if (typing) return;
      if (e.key === 'Escape') setSelection(null);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [history, trySave, readOnly]);

  const publishMutation = useMutation({
    mutationFn: () => apiFetch<PublishResponse>(`${scope.apiBase}/${training.id}/publish`, { method: 'POST' }),
    onSuccess: async (result) => {
      toast.success(scope.publishedToast);
      setPublishOpen(false);
      setStatus(result.status);
      void queryClient.invalidateQueries({ queryKey: [scope.queryRoot] });
      // Publishing opens a brand-new draft (fresh revision 0) — reload it so the next autosave targets the right row instead of a stale revision.
      try {
        const fresh = await apiFetch<ContentResponse>(`${scope.apiBase}/${training.id}/content`);
        revisionRef.current = fresh.revision;
        setLastSavedDoc(fresh.content);
        history.reset(fresh.content);
        setSaveState({ status: 'saved', savedAt: new Date() });
      } catch {
        // The publish itself already succeeded; a failed refresh only means the next edit might need a page reload — not worth failing the flow over.
      }
    },
    onError: (cause) => toast.error(friendlyError(cause, 'update')),
  });

  const publishValidation: PublishValidation = validateForPublish(history.doc);

  const flatItems = flattenCourseItems(history.doc);
  const focusIndex = selection ? flatItems.findIndex((f) => f.item.id === selection.itemId) : -1;
  const goToFlatIndex = (nextIndex: number) => {
    const target = flatItems[nextIndex];
    if (target) setSelection({ sectionId: target.sectionId, itemId: target.item.id });
  };
  // The preview is its own full-screen tab that reads the SAVED draft — so unsaved edits are saved first. The tab is opened
  // synchronously inside the click (popup blockers only allow that) and pointed at the preview once the save is done.
  const openPreview = async (startIndex = 0) => {
    const tab = window.open('', '_blank');
    let saved = true;
    if (!readOnly && history.doc !== lastSavedDoc) saved = await trySave(history.doc);
    // trySave already explained itself (toast) when it refused over the missing-answer rule — a second, generic toast here
    // would just repeat the point with less detail.
    if (!saved && selectedItem?.id !== answerErrorItemId) toast.error('Sauvegarde impossible : l’aperçu affiche la dernière version enregistrée.');
    const url = scope.previewHref(training.id, startIndex);
    if (tab) tab.location.href = url; else window.open(url, '_blank');
  };
  const openPreviewAt = (sectionId: string, itemId: string) => {
    void openPreview(Math.max(flatItems.findIndex((f) => f.sectionId === sectionId && f.item.id === itemId), 0));
  };

  return (
    <div className="space-y-4">
      <div>
        <StudioTopBar
          title={training.title}
          backHref={scope.listHref}
          backLabel={scope.listLabel}
          status={status}
          saveState={saveState}
          onRetrySave={() => void doSave(history.doc)}
          canUndo={history.canUndo}
          canRedo={history.canRedo}
          onUndo={history.undo}
          onRedo={history.redo}
          onPreview={() => void openPreview(0)}
          onPublish={() => setPublishOpen(true)}
          autosaveEnabled={autosaveEnabled}
          onToggleAutosave={toggleAutosave}
          hasUnsaved={hasUnsaved}
          onSave={() => void trySave(history.doc)}
          readOnly={readOnly}
        />

        {readOnly && <p className="border-b border-amber-100 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-800 dark:text-amber-300">Cette formation est archivée : elle reste consultable, mais ne peut plus être modifiée ni publiée.</p>}
        {saveState.status === 'conflict' && <p className="border-b border-amber-100 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-800 dark:text-amber-300">Cette formation a été modifiée depuis un autre onglet ou par une autre personne. Rechargez la page pour reprendre l’édition.</p>}

      </div>

      {selectedItem && selection ? (
        <div className="space-y-6 pb-10 pt-4">
          <div className={selectedItem.type === 'SLIDE' ? '' : 'mx-auto max-w-[1600px]'}>
            <ItemFocusBar
              itemType={selectedItem.type}
              title={selectedItem.type === 'QUESTION' ? selectedItem.prompt : selectedItem.title}
              index={focusIndex}
              total={flatItems.length}
              onBack={() => setSelection(null)}
              onPrev={() => goToFlatIndex(focusIndex - 1)}
              onNext={() => goToFlatIndex(focusIndex + 1)}
              onPreview={() => openPreviewAt(selection.sectionId, selection.itemId)}
              onDuplicate={() => duplicateItem(selection.sectionId, selection.itemId)}
              onRemove={() => removeItem(selection.sectionId, selection.itemId)}
              onSave={() => void trySave(history.doc)}
              saveStatus={saveState.status}
              canSave={!readOnly && saveState.status !== 'conflict'}
            />
          </div>
          <div className={selectedItem.type === 'SLIDE' ? '' : 'mx-auto max-w-[1600px]'}>
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
              {selectedItem.type === 'SLIDE' && <SlideEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} scope={scope} trainingId={training.id} />}
              {selectedItem.type === 'QUESTION' && <QuestionEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} answerMissingError={selectedItem.id === answerErrorItemId} />}
              {selectedItem.type === 'EMAIL_HOTSPOT' && <EmailHotspotEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} />}
              {selectedItem.type === 'INBOX_INVESTIGATION' && <InboxInvestigationEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} />}
              {selectedItem.type === 'SCENARIO' && <ScenarioEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} />}
              {selectedItem.type === 'MATCHING_GAME' && <MatchingGameEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} />}
              {selectedItem.type === 'PASSWORD_SIMULATOR' && <PasswordSimulatorEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} />}
              {(selectedItem.type === 'KEY_POINT' || selectedItem.type === 'SECURITY_TIP' || selectedItem.type === 'CHECKLIST' || selectedItem.type === 'SUMMARY') && <PedagogicalEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} />}
            </div>
          </div>
        </div>
      ) : (
        <div className="py-4 xl:py-8">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Contenu de la formation</h2>
            <button type="button" onClick={() => setSettingsOpen(true)} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-xs font-semibold text-slate-600 dark:text-slate-400 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400"><Settings2 size={13} aria-hidden />Réglages de la formation</button>
          </div>
          <ContentList
            doc={history.doc}
            onSelect={setSelection}
            onPreviewItem={openPreviewAt}
            onAddItem={addContent}
            onRemoveItem={removeItem}
            onDuplicateItem={duplicateItem}
            onMoveItem={moveItem}
          />
        </div>
      )}

      <PublishDialog description={scope.publishDescription} open={publishOpen} onClose={() => setPublishOpen(false)} onConfirm={() => publishMutation.mutate()} validation={publishValidation} publishing={publishMutation.isPending} />
      <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title="Réglages de la formation" width="lg">
        <SettingsTab training={training} scope={scope} objectives={history.doc.objectives} onObjectivesChange={(objectives) => history.set({ ...docRef.current, objectives }, { coalesce: true })} />
      </Modal>
    </div>
  );
}
