"use client";

import { AlertTriangle, Bold, Heading2, HelpCircle, Info, ThumbsUp, Image as ImageIcon, Italic, Link2, List, ListOrdered, Loader2, Quote, Underline, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { apiUpload, getApiOrigin, HttpError } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { isHttpsImageUrl } from '../../lib/course-content';
import type { CalloutKind } from '../../lib/sanitize-rich-text';
import { CALLOUT_LABELS, CALLOUT_STYLES } from './callout-styles';
import type { TrainingScopeConfig } from '../../lib/training-scope';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

function ToolbarButton({ icon: Icon, label, onClick }: { icon: typeof Bold; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      // preventDefault so the browser never moves focus/collapses the text selection before the command runs.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 outline-none hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 focus-visible:ring-2 focus-visible:ring-violet-400"
    >
      <Icon size={15} aria-hidden />
    </button>
  );
}

/**
 * A small, dependency-free WYSIWYG editor for one slide's rich content — the uLearn/usecure-style toolbar (bold, italic,
 * underline, heading, quote, lists, image, link) the studio's content model was simplified to (see course-content.ts).
 * Uncontrolled by design: the DOM owns the live HTML while the person types (feeding `value` back in on every keystroke
 * would reset the cursor to the start), `onChange` only reports it upward. The parent should mount one instance per slide
 * (e.g. `key={item.id}`) so switching slides starts a fresh editor instead of trying to diff HTML back into a live one.
 * Built on `document.execCommand`: deprecated by spec but still the pragmatic, dependency-free way to get this exact toolbar
 * without introducing a rich-text library — see docs/training/course-studio.md for the trade-off.
 */
export function RichTextEditor({ value, onChange, scope, trainingId, placeholder = 'Le contenu de ce texte…' }: { value: string; onChange: (html: string) => void; scope: TrainingScopeConfig; trainingId: string; placeholder?: string }) {
  const toast = useToast();
  const editorRef = useRef<HTMLDivElement>(null);
  const helpRef = useRef<HTMLDivElement>(null);
  const imageMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [imageMenuOpen, setImageMenuOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [empty, setEmpty] = useState(!value.trim());

  useEffect(() => {
    if (editorRef.current) editorRef.current.innerHTML = value;
    // Deliberately only on mount — see the component doc comment above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!helpOpen) return;
    const onClick = (e: MouseEvent) => { if (helpRef.current && !helpRef.current.contains(e.target as Node)) setHelpOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [helpOpen]);

  useEffect(() => {
    if (!imageMenuOpen) return;
    const onClick = (e: MouseEvent) => { if (imageMenuRef.current && !imageMenuRef.current.contains(e.target as Node)) setImageMenuOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [imageMenuOpen]);

  function emit() {
    if (!editorRef.current) return;
    onChange(editorRef.current.innerHTML);
    setEmpty(!editorRef.current.textContent?.trim());
  }

  function exec(command: string, arg?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, arg);
    emit();
  }

  /** Turns the block under the cursor into a highlighted box, switches its kind, or — when it already has that kind — takes the box
   * off again (the text stays). Works on the `<blockquote>` the browser makes, tagged with `data-callout`. */
  function toggleCallout(kind: CalloutKind) {
    const root = editorRef.current;
    if (!root) return;
    root.focus();
    const quoteAt = () => {
      const node = window.getSelection()?.anchorNode;
      const el = node && node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element | null);
      const found = el?.closest('blockquote');
      return found && root.contains(found) ? found : null;
    };
    let quote = quoteAt();
    if (quote?.getAttribute('data-callout') === kind) {
      while (quote.firstChild) quote.parentNode?.insertBefore(quote.firstChild, quote);
      quote.remove();
    } else {
      if (!quote) { document.execCommand('formatBlock', false, '<blockquote>'); quote = quoteAt(); }
      quote?.setAttribute('data-callout', kind);
    }
    emit();
  }

  /** Enter on an empty line at the end of a highlighted box leaves the box (as in any editor with callouts), instead of the browser
   * cloning the box — which would leave an empty, titled one behind. */
  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'Enter' || e.shiftKey) return;
    const root = editorRef.current;
    const selection = window.getSelection();
    if (!root || !selection || !selection.isCollapsed || !selection.anchorNode) return;
    const node = selection.anchorNode;
    const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element);
    const quote = el?.closest('blockquote[data-callout]');
    if (!quote || !root.contains(quote)) return;
    // The line the caret is on: the closest block inside the box, or the box itself when the text sits directly in it.
    const line = el?.closest('p, li, h2, h3, div');
    const lineEl = line && quote.contains(line) && line !== quote ? line : quote;
    if (lineEl.textContent?.trim()) return;
    e.preventDefault();
    if (lineEl !== quote) lineEl.remove();
    const after = document.createElement('p');
    after.appendChild(document.createElement('br'));
    quote.after(after);
    // An empty box (nothing but that empty line) is no use: drop it rather than keep a titled, empty frame.
    if (!quote.textContent?.trim() && !quote.querySelector('img')) quote.remove();
    const range = document.createRange();
    range.setStart(after, 0);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    emit();
  }

  function insertImageFromUrl() {
    setImageMenuOpen(false);
    const url = window.prompt('Lien de l’image (https uniquement) :');
    if (!url) return;
    if (!isHttpsImageUrl(url)) { window.alert('Un lien direct en https est requis.'); return; }
    exec('insertImage', url);
  }

  function openFilePicker() {
    setImageMenuOpen(false);
    fileInputRef.current?.click();
  }

  async function onFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file later
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) { toast.error('Format non pris en charge : utilisez une image PNG, JPEG, WebP ou GIF.'); return; }
    if (file.size > MAX_UPLOAD_BYTES) { toast.error('Image trop volumineuse (5 Mo maximum).'); return; }
    setUploading(true);
    try {
      const { url } = await apiUpload<{ url: string }>(`${scope.apiBase}/${trainingId}/images`, file);
      // The API returns a path on its own origin (never the web app's) — resolve it to an absolute
      // URL before it ends up stored in the slide's HTML, the same rule as every other API-served asset.
      exec('insertImage', `${getApiOrigin()}${url}`);
    } catch (cause) {
      toast.error(cause instanceof HttpError ? cause.message : 'Impossible d’importer cette image.');
    } finally {
      setUploading(false);
    }
  }

  function insertLink() {
    const url = window.prompt('Lien (https:// ou mailto:) :');
    if (!url) return;
    if (!/^https:\/\/|^mailto:/.test(url)) { window.alert('Le lien doit commencer par https:// ou mailto:.'); return; }
    exec('createLink', url);
  }

  return (
    <div className="group/rt">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 px-3 py-1.5 sm:px-4 group-focus-within/rt:border-violet-300 dark:group-focus-within/rt:border-violet-700">
        <ToolbarButton icon={Bold} label="Gras" onClick={() => exec('bold')} />
        <ToolbarButton icon={Italic} label="Italique" onClick={() => exec('italic')} />
        <ToolbarButton icon={Underline} label="Souligné" onClick={() => exec('underline')} />
        <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden />
        <ToolbarButton icon={Heading2} label="Titre" onClick={() => exec('formatBlock', '<h2>')} />
        <ToolbarButton icon={Quote} label="Citation" onClick={() => exec('formatBlock', '<blockquote>')} />
        <ToolbarButton icon={Info} label={CALLOUT_LABELS.info} onClick={() => toggleCallout('info')} />
        <ToolbarButton icon={AlertTriangle} label={CALLOUT_LABELS.warning} onClick={() => toggleCallout('warning')} />
        <ToolbarButton icon={ThumbsUp} label={CALLOUT_LABELS.tip} onClick={() => toggleCallout('tip')} />
        <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden />
        <ToolbarButton icon={ListOrdered} label="Liste numérotée" onClick={() => exec('insertOrderedList')} />
        <ToolbarButton icon={List} label="Liste à puces" onClick={() => exec('insertUnorderedList')} />
        <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden />
        <div ref={imageMenuRef} className="relative">
          <button
            type="button"
            title="Insérer une image"
            aria-label="Insérer une image"
            aria-haspopup="menu"
            aria-expanded={imageMenuOpen}
            disabled={uploading}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setImageMenuOpen((v) => !v)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 outline-none hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50"
          >
            {uploading ? <Loader2 size={15} aria-hidden className="animate-spin" /> : <ImageIcon size={15} aria-hidden />}
          </button>
          {imageMenuOpen && (
            <div role="menu" className="absolute left-0 top-[calc(100%+4px)] z-10 w-52 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-1 text-xs shadow-lg">
              <button type="button" role="menuitem" onClick={openFilePicker} className="flex w-full items-center gap-2 px-3 py-2 text-left font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"><Upload size={13} aria-hidden />Importer depuis mon ordinateur</button>
              <button type="button" role="menuitem" onClick={insertImageFromUrl} className="flex w-full items-center gap-2 px-3 py-2 text-left font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"><Link2 size={13} aria-hidden />Depuis un lien (https)</button>
            </div>
          )}
        </div>
        <input ref={fileInputRef} type="file" accept={ACCEPTED_TYPES.join(',')} onChange={onFileSelected} className="hidden" />
        <ToolbarButton icon={Link2} label="Insérer un lien" onClick={insertLink} />
        <div ref={helpRef} className="relative ml-auto">
          <ToolbarButton icon={HelpCircle} label="Aide" onClick={() => setHelpOpen((v) => !v)} />
          {helpOpen && (
            <div role="tooltip" className="absolute right-0 top-[calc(100%+4px)] z-10 w-60 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px] leading-4 text-slate-600 dark:text-slate-400 shadow-lg">
              Sélectionnez du texte puis cliquez sur un bouton pour le mettre en forme. Pour une image, importez un fichier depuis votre ordinateur ou collez un lien en https. Pour un lien, l’outil vous le demande.
            </div>
          )}
        </div>
      </div>
      <div className="relative">
        {empty && <span className="pointer-events-none absolute left-5 top-5 text-base text-slate-400 dark:text-slate-500 sm:left-6 sm:top-6">{placeholder}</span>}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={emit}
          onKeyDown={onKeyDown}
          onBlur={emit}
          role="textbox"
          aria-multiline="true"
          aria-label="Contenu du texte"
          className={`min-h-[420px] max-w-none px-5 py-5 text-base leading-7 text-slate-800 dark:text-slate-200 outline-none sm:px-6 sm:py-6 [&_a]:text-violet-600 dark:[&_a]:text-violet-400 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-slate-200 dark:[&_blockquote]:border-slate-700 [&_blockquote]:pl-3 [&_blockquote]:text-slate-500 dark:[&_blockquote]:text-slate-400 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-slate-950 dark:[&_h2]:text-slate-100 [&_img]:my-2 [&_img]:max-w-full [&_img]:rounded-lg [&_li]:ml-4 [&_ol]:list-decimal [&_p]:my-1.5 [&_ul]:list-disc ${CALLOUT_STYLES}`}
        />
      </div>
    </div>
  );
}
