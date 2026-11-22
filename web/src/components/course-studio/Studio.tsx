"use client";

import { Library, Settings2, Sparkles } from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { backupKey, clearBackup, isTransientSaveError, readBackup, recoveryFor, retryDelayMs, writeBackup, type Recovery } from '../../lib/course-autosave';
import { friendlyError, type TrainingDetail, type TrainingStatus } from '../../lib/training';
import { ORG_SCOPE, type TrainingScopeConfig } from '../../lib/training-scope';
import {
  createAssociation, createChecklist, createDocument, createEmailHotspot, createEngagement, createVideo, createInboxInvestigation, createMatchingGame, createPasswordSimulator, createScenario, createQuestion, createSection, createSlide,
  flattenCourseItems, MAX_COURSE_ITEMS, newItemId, type CourseDocument, type CourseItem, type CourseSection,
} from '../../lib/course-content';
import { type AddableKind } from './AddContentMenu';
import { ContentList, type Selection } from './ContentList';
import { EditorHeader } from './EditorHeader';
import { TextEditor } from './TextEditor';
import { ActivityGallery } from './ActivityGallery';
import { ManagedActivityPanel } from './ManagedActivityPanel';
import { SaveAsTemplateDialog } from './SaveAsTemplateDialog';
import { analyzeCourse, itemIssues } from '../../lib/course-completion';
import { estimateMinutes } from '../../lib/course-duration';
import { moveItemBy, removeItemFrom, sectionIdOf } from '../../lib/course-structure';
import { convertTextStyle, isTextItem, type TextItem, type TextStyle } from '../../lib/text-style';
import { isAdvancedActivity } from '../../lib/activity-kinds';
import { itemKindLabel } from '../../lib/course-content';
import { EmailHotspotEditor } from './EmailHotspotEditor';
import { InboxInvestigationEditor } from './InboxInvestigationEditor';
import { MatchingGameEditor } from './MatchingGameEditor';
import { CourseFilesProvider, studioFileUrlHook } from './course-files';
import { CourseAiAssistant } from './CourseAiAssistant';
import { DocumentEditor } from './DocumentEditor';
import { AssociationEditor } from './AssociationEditor';
import { EngagementEditor } from './EngagementEditor';
import { VideoEditor } from './VideoEditor';
import { PasswordSimulatorEditor } from './PasswordSimulatorEditor';
import { ScenarioEditor } from './ScenarioEditor';
import { PedagogicalEditor } from './PedagogicalEditor';
import { PublishDialog } from './PublishDialog';
import { QuestionEditor } from './QuestionEditor';
import { SettingsTab } from './SettingsTab';
import { questionStats } from './settings-model';
import { StudioTopBar, type SaveState } from './StudioTopBar';
import { useDocumentHistory } from './useDocumentHistory';

export type ContentResponse = { trainingId: string; content: CourseDocument; revision: number; updatedAt: string };
type PublishResponse = { trainingId: string; status: TrainingStatus; publishedAt: string; versionNumber: number; draftVersionId: string };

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
    case 'CHECKLIST': return createChecklist();
    case 'EMAIL_HOTSPOT': return createEmailHotspot();
    case 'INBOX_INVESTIGATION': return createInboxInvestigation();
    case 'SCENARIO': return createScenario();
    case 'MATCHING_GAME': return createMatchingGame();
    case 'ASSOCIATION': return createAssociation();
    case 'PASSWORD_SIMULATOR': return createPasswordSimulator();
    case 'ENGAGEMENT': return createEngagement();
    case 'DOCUMENT': return createDocument();
    case 'VIDEO': return createVideo();
    case 'ACTIVITY': throw new Error('The activity library is not a content to create.');
  }
}

/**
 * The Course Studio editor itself, mounted only client-side (see the page: `next/dynamic(..., { ssr: false })`) — the plan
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
  // Automatic retries of a save that failed for a transient reason (connection lost, server busy) — see lib/course-autosave.ts.
  const failuresRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The retry timer calls the CURRENT save function (a closure over itself would be stale), reached through this ref.
  const doSaveRef = useRef<(doc: CourseDocument) => Promise<boolean>>(async () => false);
  // The local copy of unsaved work: written as the person types, cleared once the server confirms, offered back after a crash.
  const storageKey = backupKey(scope.apiBase, training.id);
  const [recovery, setRecovery] = useState<Recovery | null>(() => (typeof window === 'undefined' ? null : recoveryFor(readBackup(storageKey), initial.revision, initial.content)));

  const [status, setStatus] = useState<TrainingStatus>(training.status);
  // A new formation opens on its plan (the empty state with "Ajouter du contenu"): no content is selected or created by default.
  const [selection, setSelection] = useState<Selection>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>({ status: 'idle', savedAt: null });
  const [publishOpen, setPublishOpen] = useState(false);
  const [justPublished, setJustPublished] = useState(false);
  // The list of contents, or one content open for editing (the way back is "Retour au contenu").
  const activeSelection = selection && findItem(history.doc, selection) ? selection : null;
  const selectedItem = findItem(history.doc, activeSelection);
  // What is missing, content by content — the publish rules themselves. Deferred, so typing never waits for it.
  const deferredDoc = useDeferredValue(history.doc);
  const analysis = useMemo(() => analyzeCourse(deferredDoc), [deferredDoc]);

  const doSave = useCallback(async (doc: CourseDocument): Promise<boolean> => {
    if (retryTimerRef.current) { clearTimeout(retryTimerRef.current); retryTimerRef.current = null; }
    setSaveState((s) => ({ ...s, status: 'saving', retrying: false }));
    try {
      const result = await apiFetch<ContentResponse>(`${scope.apiBase}/${training.id}/content`, { method: 'PATCH', body: JSON.stringify({ revision: revisionRef.current, content: doc }) });
      revisionRef.current = result.revision;
      failedDocRef.current = null;
      failuresRef.current = 0;
      setLastSavedDoc(doc);
      // Saved ONLY now, after the server's answer. If the person kept typing meanwhile, `docRef.current` is newer than what was saved:
      // the local copy stays until a later save covers it.
      if (docRef.current === doc) clearBackup(storageKey);
      setSaveState({ status: 'saved', savedAt: new Date() });
      return true;
    } catch (cause) {
      failedDocRef.current = doc;
      if (cause instanceof HttpError && cause.status === 409) {
        setSaveState({ status: 'conflict', savedAt: null });
      } else if (isTransientSaveError(cause)) {
        failuresRef.current += 1;
        const delay = retryDelayMs(failuresRef.current);
        if (delay !== null) {
          setSaveState((s) => ({ ...s, status: 'error', retrying: true }));
          // The same document again, a little later: the connection may be back. Gives up after the last delay (the person can still retry).
          retryTimerRef.current = setTimeout(() => { retryTimerRef.current = null; void doSaveRef.current(docRef.current); }, delay);
        } else {
          setSaveState((s) => ({ ...s, status: 'error', retrying: false }));
        }
      } else {
        setSaveState((s) => ({ ...s, status: 'error', retrying: false }));
        if (cause instanceof HttpError && cause.status === 413) toast.error('Cette formation est trop volumineuse pour être enregistrée : allégez un texte ou une liste.');
      }
      return false;
    }
  }, [training.id, scope.apiBase, storageKey, toast]);

  useEffect(() => { doSaveRef.current = doSave; }, [doSave]);

  // A question with no correct answer marked is never valid (§ the whole point of a quiz) — blocked only on an EXPLICIT
  // save (the button, Ctrl+S, or opening the preview), never on autosave: autosave exists to protect against losing
  // whatever was typed so far, not to gate it, and the publish checklist (validateForPublish) is the real final gate
  // that keeps an incomplete question out of a published course.
  // The essentials of an open question (a prompt, no empty answer, a correct answer) are checked on an EXPLICIT save only. A refused save
  // is the only thing that shows what is missing, and the list disappears as soon as it is fixed; autosave never refuses.
  const [refusedSaveItemId, setRefusedSaveItemId] = useState<string | null>(null);
  const trySave = useCallback((doc: CourseDocument): Promise<boolean> => {
    const current = findItem(doc, activeSelection);
    if (current?.type === 'QUESTION' && itemIssues(current).some((issue) => issue.level === 'blocking')) {
      setRefusedSaveItemId(current.id);
      toast.error('Cette question ne peut pas être enregistrée : complétez les informations essentielles.');
      return Promise.resolve(false);
    }
    setRefusedSaveItemId(null);
    return doSave(doc);
  }, [activeSelection, doSave, toast]);

  // Debounced autosave, always on: a genuine change (reference differs from what was last confirmed saved) schedules a write ~1.2s later;
  // further edits reset the timer. Never fires again once conflicted (409) — the banner asks to reload instead.
  useEffect(() => {
    if (readOnly || history.doc === lastSavedDoc || history.doc === failedDocRef.current || saveState.status === 'conflict') return;
    const timer = setTimeout(() => { void doSave(history.doc); }, 1200);
    return () => clearTimeout(timer);
  }, [history.doc, lastSavedDoc, doSave, saveState.status, readOnly]);

  const hasUnsaved = !readOnly && (history.doc !== lastSavedDoc || saveState.status === 'error' || saveState.status === 'saving');

  // The local copy follows every change a moment after it is made (not on every keystroke), so a crash, a closed tab or a conflict never
  // loses the work. It is removed as soon as the server confirms a save that covers it.
  useEffect(() => {
    if (readOnly || history.doc === lastSavedDoc || recovery) return;
    const timer = setTimeout(() => { writeBackup(storageKey, history.doc, revisionRef.current); }, 500);
    return () => clearTimeout(timer);
  }, [history.doc, lastSavedDoc, readOnly, storageKey, recovery]);

  useEffect(() => () => { if (retryTimerRef.current) clearTimeout(retryTimerRef.current); }, []);

  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) { if (hasUnsaved) { e.preventDefault(); e.returnValue = ''; } }
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsaved]);

  const updateSelected = useCallback((item: CourseItem) => {
    if (!activeSelection) return;
    history.set(mapSection(docRef.current, activeSelection.sectionId, (s) => ({ ...s, items: s.items.map((i) => (i.id === item.id ? item : i)) })), { coalesce: true });
  }, [activeSelection, history]);

  // The same content in another style of the "Texte" content: converted in place (same id), undone with one click when something could not be kept.
  const changeTextStyle = useCallback((item: TextItem, style: TextStyle) => {
    const sectionId = sectionIdOf(docRef.current, item.id);
    if (!sectionId) return;
    const { item: converted, lossy } = convertTextStyle(item, style);
    if (converted === item) return;
    const after = mapSection(docRef.current, sectionId, (s) => ({ ...s, items: s.items.map((i) => (i.id === item.id ? converted : i)) }));
    history.set(after);
    if (lossy) {
      toast.success('Style changé : une partie de la mise en forme n’a pas pu être conservée.', {
        label: 'Annuler',
        onClick: () => { if (docRef.current === after) history.undo(); else toast.error('Des modifications ont été faites depuis : utilisez Ctrl+Z pour revenir en arrière.'); },
      });
    }
  }, [history, toast]);

  // No section titles or section management in the UI ("il faut tout mettre à la suite") — the document still has a
  // `sections` array underneath (unchanged shape, unchanged versioning), the studio just always keeps everything inside a
  // single implicit (untitled) section, created on demand the first time content is added.
  const appendItem = useCallback((item: CourseItem) => {
    const doc = docRef.current;
    if (flattenCourseItems(doc).length >= MAX_COURSE_ITEMS) { toast.error(`Une formation compte ${MAX_COURSE_ITEMS} contenus au plus : retirez-en un avant d’en ajouter.`); return; }
    const targetSectionId = doc.sections[doc.sections.length - 1]?.id;
    const next = targetSectionId
      ? mapSection(doc, targetSectionId, (s) => ({ ...s, items: [...s.items, item] }))
      : { ...doc, sections: [...doc.sections, { ...createSection(), items: [item] }] };
    history.set(next);
    setSelection({ sectionId: targetSectionId ?? next.sections[next.sections.length - 1].id, itemId: item.id });
  }, [history, toast]);
  const addContent = useCallback((kind: AddableKind) => {
    if (kind === 'ACTIVITY') { setActivityOpen(true); return; }
    const doc = docRef.current;
    if (flattenCourseItems(doc).length >= MAX_COURSE_ITEMS) { toast.error(`Une formation compte ${MAX_COURSE_ITEMS} contenus au plus : retirez-en un avant d’en ajouter.`); return; }
    const item = itemFromKind(kind);
    const targetSectionId = doc.sections[doc.sections.length - 1]?.id;
    const next = targetSectionId
      ? mapSection(doc, targetSectionId, (s) => ({ ...s, items: [...s.items, item] }))
      : { ...doc, sections: [...doc.sections, { ...createSection(), items: [item] }] };
    history.set(next);
    setSelection({ sectionId: targetSectionId ?? next.sections[next.sections.length - 1].id, itemId: item.id });
  }, [history, toast]);
  // Contents the AI assistant proposed and the author ticked: appended to the end of the course (the studio keeps everything in one implicit section), never
  // beyond the course cap, and never published — they are ordinary contents from here on. Objectives are only filled in when the course has none yet.
  const insertGenerated = useCallback((items: CourseItem[], objectives: string[]) => {
    const doc = docRef.current;
    const room = Math.max(MAX_COURSE_ITEMS - flattenCourseItems(doc).length, 0);
    const added = items.slice(0, room);
    if (added.length === 0) { toast.error('La formation est pleine : retirez un contenu avant d’en ajouter.'); return; }
    const targetSectionId = doc.sections[doc.sections.length - 1]?.id;
    let next = targetSectionId ? mapSection(doc, targetSectionId, (s) => ({ ...s, items: [...s.items, ...added] })) : { ...doc, sections: [...doc.sections, { ...createSection(), items: added }] };
    if (doc.objectives.length === 0 && objectives.length > 0) next = { ...next, objectives: objectives.slice(0, 8) };
    history.set(next);
    toast.success(`${added.length} contenu${added.length > 1 ? 's' : ''} ajouté${added.length > 1 ? 's' : ''} : relisez-les avant de publier.`);
  }, [history, toast]);

  // Deleting never destroys: the content is gone from the plan at once, and a message offers to bring it back — for as long as the document has not changed since.
  const removeItem = useCallback((_sectionId: string, itemId: string) => {
    const before = docRef.current;
    const sectionId = sectionIdOf(before, itemId);
    const { doc: after } = removeItemFrom(before, itemId);
    if (after === before || !sectionId) return;
    history.set(after);
    setSelection(null);
    toast.success('Contenu supprimé.', {
      label: 'Annuler',
      onClick: () => {
        if (docRef.current !== after) { toast.error('Des modifications ont été faites depuis : utilisez Ctrl+Z pour revenir en arrière.'); return; }
        history.undo();
      },
    });
  }, [history, toast]);
  const duplicateItem = useCallback((sectionId: string, itemId: string) => {
    const section = docRef.current.sections.find((s) => s.id === sectionId);
    const original = section?.items.find((i) => i.id === itemId);
    if (!original) return;
    if (flattenCourseItems(docRef.current).length >= MAX_COURSE_ITEMS) { toast.error(`Une formation compte ${MAX_COURSE_ITEMS} contenus au plus : retirez-en un avant d’en dupliquer.`); return; }
    const copy = cloneItemWithNewId(original);
    history.set(mapSection(docRef.current, sectionId, (s) => {
      const index = s.items.findIndex((i) => i.id === itemId);
      const items = [...s.items];
      items.splice(index + 1, 0, copy);
      return { ...s, items };
    }));
    setSelection({ sectionId, itemId: copy.id });
  }, [history, toast]);
  // Reordering works over the WHOLE flat sequence (lib/course-structure.ts): the content no longer shows section boundaries, so a move that silently did
  // nothing at an invisible edge would look like a broken button.
  const moveItem = useCallback((itemId: string, direction: -1 | 1) => {
    const next = moveItemBy(docRef.current, itemId, direction);
    if (next !== docRef.current) history.set(next);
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
      // Works everywhere, including while typing: it saves right now instead of waiting for the autosave.
      if (meta && e.key.toLowerCase() === 's') { e.preventDefault(); if (!readOnly) void trySave(docRef.current); return; }
      if (typing) return;
      // Escape leaves the content being edited — unless it is only closing a menu (or the button that opened it) or a dialog opened from here.
      if (e.key === 'Escape' && !target?.closest('[role="menu"], [role="dialog"], [aria-expanded="true"]')) { setSelection(null); setSettingsOpen(false); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [history, trySave, readOnly]);

  const publishMutation = useMutation({
    mutationFn: async () => {
      // A duration left to the studio is worked out from the contents at publication (the author can still set their own in the settings).
      const minutes = estimateMinutes(docRef.current);
      if (training.durationMinutes == null && minutes > 0) {
        try { await apiFetch(`${scope.apiBase}/${training.id}`, { method: 'PATCH', body: JSON.stringify({ durationMinutes: minutes }) }); } catch { /* the publication itself matters more than the indicative duration */ }
      }
      return apiFetch<PublishResponse>(`${scope.apiBase}/${training.id}/publish`, { method: 'POST' });
    },
    onSuccess: async (result) => {
      toast.success(scope.publishedToast);
      setJustPublished(true);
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

  // The title in the header: saved on its own (it is the course's card, not its content), the displayed one following the server and reverting if it refuses.
  const [titleShown, setTitleShown] = useState(training.title);
  const [titleSeen, setTitleSeen] = useState(training.title);
  if (titleSeen !== training.title) { setTitleSeen(training.title); setTitleShown(training.title); }
  const rename = useMutation({
    mutationFn: (title: string) => apiFetch(`${scope.apiBase}/${training.id}`, { method: 'PATCH', body: JSON.stringify({ title }) }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: [scope.queryRoot] }); },
    onError: (cause) => { setTitleShown(training.title); toast.error(friendlyError(cause, 'update')); },
  });

  const flatItems = flattenCourseItems(history.doc);
  const focusIndex = activeSelection ? flatItems.findIndex((f) => f.item.id === activeSelection.itemId) : -1;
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
    if (!saved && selectedItem?.id !== refusedSaveItemId) toast.error('Sauvegarde impossible : l’aperçu affiche la dernière version enregistrée.');
    const url = scope.previewHref(training.id, startIndex);
    if (tab) tab.location.href = url; else window.open(url, '_blank');
  };
  const openPreviewAt = (sectionId: string, itemId: string) => {
    void openPreview(Math.max(flatItems.findIndex((f) => f.sectionId === sectionId && f.item.id === itemId), 0));
  };

  // One stable hook per course: the views call it like any other, it renews a file's short-lived address before it expires.
  const fileUrlHook = useMemo(() => studioFileUrlHook(scope, training.id), [scope, training.id]);

  // The editor's header lists what is missing only once a save was refused for this content, and only the blocking reasons: the
  // warnings stay in the course plan and in the publication checklist, where they belong.
  const selectedIssues = selectedItem && refusedSaveItemId === selectedItem.id ? itemIssues(selectedItem).filter((issue) => issue.level === 'blocking') : [];

  return (
    <CourseFilesProvider value={fileUrlHook}>
    <div className="space-y-4">
      <div>
        <StudioTopBar
          title={titleShown}
          onTitleCommit={(title) => { setTitleShown(title); rename.mutate(title); }}
          backHref={scope.listHref}
          backLabel={scope.listLabel}
          status={status}
          saveState={saveState}
          onRetrySave={() => void doSave(history.doc)}
          canUndo={history.canUndo}
          canRedo={history.canRedo}
          onUndo={history.undo}
          onRedo={history.redo}
          onSettings={() => setSettingsOpen(true)}
          onPreview={() => void openPreview(0)}
          onPublish={() => setPublishOpen(true)}
          hasUnsaved={hasUnsaved}
          readOnly={readOnly}
        />

        {readOnly && <p className="border-b border-amber-100 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-800 dark:text-amber-300">Cette formation est archivée : elle reste consultable, mais ne peut plus être modifiée ni publiée.</p>}
        {saveState.status === 'conflict' && <p className="border-b border-amber-100 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-800 dark:text-amber-300">Cette formation a été modifiée depuis un autre onglet ou par une autre personne. Rechargez la page pour reprendre l’édition : vos modifications non enregistrées sont conservées sur cet appareil et vous seront proposées.</p>}
        {recovery && !readOnly && (
          <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-violet-100 dark:border-violet-900/50 bg-violet-50 dark:bg-violet-500/10 px-4 py-2.5 text-xs text-violet-900 dark:text-violet-200">
            <span className="min-w-0 flex-1">Des modifications non enregistrées de {new Date(recovery.backup.savedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })} ont été retrouvées sur cet appareil.{recovery.serverMovedOn ? ' La formation a été modifiée depuis : les récupérer remplacera cette version plus récente.' : ''}</span>
            <button type="button" onClick={() => { history.set(recovery.backup.doc); setRecovery(null); toast.success('Modifications récupérées : elles vont être enregistrées.'); }} className="inline-flex min-h-8 items-center rounded-lg bg-violet-700 px-3 font-semibold text-white hover:bg-violet-600">Les récupérer</button>
            <button type="button" onClick={() => { clearBackup(storageKey); setRecovery(null); }} className="inline-flex min-h-8 items-center rounded-lg border border-violet-200 dark:border-violet-800 px-3 font-semibold text-violet-800 dark:text-violet-200 hover:bg-white/60">Ignorer</button>
          </div>
        )}
      </div>

      {settingsOpen ? (
        <SettingsTab training={training} scope={scope} questions={questionStats(history.doc)} estimatedMinutes={estimateMinutes(history.doc)} objectives={history.doc.objectives} onObjectivesChange={(objectives) => history.set({ ...docRef.current, objectives }, { coalesce: true })} settings={history.doc.settings} onSettingsChange={(settings) => { const { settings: _previous, ...rest } = docRef.current; void _previous; history.set(settings ? { ...rest, settings } : rest, { coalesce: true }); }} onBack={() => setSettingsOpen(false)} onTitleSaved={setTitleShown} />
      ) : selectedItem && activeSelection ? (
        <div className="space-y-6 px-3 pb-10 pt-4 sm:px-4 xl:px-8">
          <div className="mx-auto max-w-[1600px]">
            <EditorHeader
              kindLabel={itemKindLabel(selectedItem)}
              title={selectedItem.type === 'QUESTION' ? selectedItem.prompt : selectedItem.title}
              issues={selectedIssues}
              index={focusIndex}
              total={flatItems.length}
              showNavigation
              readOnly={readOnly}
              extraActions={scope.key === 'platform' && isAdvancedActivity(selectedItem) ? [{ label: 'Enregistrer comme modèle d’activité…', icon: Library, onSelect: () => setTemplateOpen(true) }] : []}
              onBack={() => setSelection(null)}
              onPrev={() => goToFlatIndex(focusIndex - 1)}
              onNext={() => goToFlatIndex(focusIndex + 1)}
              onPreview={() => openPreviewAt(activeSelection.sectionId, activeSelection.itemId)}
              onDuplicate={() => duplicateItem(activeSelection.sectionId, activeSelection.itemId)}
              onRemove={() => removeItem(activeSelection.sectionId, activeSelection.itemId)}
            />
          </div>
          <div className="mx-auto max-w-[1600px]">
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
              {isTextItem(selectedItem) && <TextEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} onStyleChange={(style) => changeTextStyle(selectedItem, style)} scope={scope} trainingId={training.id} />}
              {selectedItem.type === 'QUESTION' && <QuestionEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} answerMissingError={selectedItem.id === refusedSaveItemId} />}
              {isAdvancedActivity(selectedItem) && scope.key === 'organization' && <ManagedActivityPanel key={selectedItem.id} item={selectedItem} />}
              {selectedItem.type === 'EMAIL_HOTSPOT' && scope.key === 'platform' && <EmailHotspotEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} />}
              {selectedItem.type === 'INBOX_INVESTIGATION' && scope.key === 'platform' && <InboxInvestigationEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} />}
              {selectedItem.type === 'SCENARIO' && scope.key === 'platform' && <ScenarioEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} />}
              {selectedItem.type === 'MATCHING_GAME' && scope.key === 'platform' && <MatchingGameEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} />}
              {selectedItem.type === 'DOCUMENT' && <DocumentEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} scope={scope} trainingId={training.id} />}
              {selectedItem.type === 'VIDEO' && <VideoEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} scope={scope} trainingId={training.id} />}
              {selectedItem.type === 'ASSOCIATION' && <AssociationEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} />}
              {selectedItem.type === 'ENGAGEMENT' && <EngagementEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} />}
              {selectedItem.type === 'PASSWORD_SIMULATOR' && scope.key === 'platform' && <PasswordSimulatorEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} />}
              {selectedItem.type === 'CHECKLIST' && <PedagogicalEditor key={selectedItem.id} item={selectedItem} onChange={updateSelected} />}
            </div>
          </div>
        </div>
      ) : (
        <div className="px-3 py-4 sm:px-4 xl:px-8 xl:py-8">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Contenu de la formation</h2>
            <div className="flex items-center gap-2">
              {!readOnly && <button type="button" onClick={() => setAiOpen(true)} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-500/10 px-3 text-xs font-semibold text-violet-700 dark:text-violet-300 outline-none hover:bg-violet-100 dark:hover:bg-violet-500/20 focus-visible:ring-2 focus-visible:ring-violet-400"><Sparkles size={13} aria-hidden />Générer avec l’IA</button>}
              <button type="button" onClick={() => setSettingsOpen(true)} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-xs font-semibold text-slate-600 dark:text-slate-400 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400"><Settings2 size={13} aria-hidden />Réglages de la formation</button>
            </div>
          </div>
          <ContentList
            variant={scope.key}
            analysis={analysis}
            doc={history.doc}
            onSelect={setSelection}
            onPreviewItem={openPreviewAt}
            onAddItem={addContent}
            onRemoveItem={removeItem}
            onDuplicateItem={duplicateItem}
            onMoveItem={(_sectionId, itemId, direction) => moveItem(itemId, direction)}
          />
        </div>
      )}

      <PublishDialog
        description={scope.publishDescription}
        open={publishOpen}
        onClose={() => { setPublishOpen(false); setJustPublished(false); }}
        onConfirm={() => publishMutation.mutate()}
        analysis={analysis}
        publishing={publishMutation.isPending}
        onGoTo={(itemId) => { setPublishOpen(false); const found = flatItems.find((f) => f.item.id === itemId); if (found) setSelection({ sectionId: found.sectionId, itemId }); }}
        published={justPublished}
        assignHref={scope.key === 'organization' ? `/formations/${training.id}?assign=1` : null}
        listHref={scope.listHref}
        estimatedMinutes={training.durationMinutes == null ? estimateMinutes(history.doc) : null}
      />
      {templateOpen && selectedItem && isAdvancedActivity(selectedItem) && <SaveAsTemplateDialog open onClose={() => setTemplateOpen(false)} item={selectedItem} />}
      <ActivityGallery open={activityOpen} onClose={() => setActivityOpen(false)} trainingId={training.id} onAdd={appendItem} />
      <CourseAiAssistant open={aiOpen} onClose={() => setAiOpen(false)} trainingId={training.id} capacity={Math.max(MAX_COURSE_ITEMS - flattenCourseItems(history.doc).length, 0)} onInsert={insertGenerated} />
    </div>
    </CourseFilesProvider>
  );
}
