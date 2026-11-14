import type { CalloutKind } from '../../lib/sanitize-rich-text';

/** Tailwind classes for the highlighted boxes of a slide's rich text (`<blockquote data-callout="…">`), shared by the editor and
 * the slide view so both draw them identically. The box's title comes from a pseudo-element: it is not part of the stored HTML,
 * so the author only types the message. Colours are the ones the rest of the product already uses for info / warning / success. */
export const CALLOUT_STYLES =
  '[&_blockquote[data-callout]]:my-4 [&_blockquote[data-callout]]:rounded-xl [&_blockquote[data-callout]]:border [&_blockquote[data-callout]]:px-4 [&_blockquote[data-callout]]:py-3 [&_blockquote[data-callout]]:not-italic ' +
  '[&_blockquote[data-callout]]:before:mb-1 [&_blockquote[data-callout]]:before:block [&_blockquote[data-callout]]:before:text-[11px] [&_blockquote[data-callout]]:before:font-bold [&_blockquote[data-callout]]:before:uppercase [&_blockquote[data-callout]]:before:tracking-wide ' +
  "[&_blockquote[data-callout=info]]:border-blue-200 [&_blockquote[data-callout=info]]:bg-blue-50 [&_blockquote[data-callout=info]]:text-blue-900 [&_blockquote[data-callout=info]]:before:content-['Information'] dark:[&_blockquote[data-callout=info]]:border-blue-900 dark:[&_blockquote[data-callout=info]]:bg-blue-950/40 dark:[&_blockquote[data-callout=info]]:text-blue-100 " +
  "[&_blockquote[data-callout=warning]]:border-amber-200 [&_blockquote[data-callout=warning]]:bg-amber-50 [&_blockquote[data-callout=warning]]:text-amber-900 [&_blockquote[data-callout=warning]]:before:content-['Attention'] dark:[&_blockquote[data-callout=warning]]:border-amber-900 dark:[&_blockquote[data-callout=warning]]:bg-amber-950/40 dark:[&_blockquote[data-callout=warning]]:text-amber-100 " +
  "[&_blockquote[data-callout=tip]]:border-emerald-200 [&_blockquote[data-callout=tip]]:bg-emerald-50 [&_blockquote[data-callout=tip]]:text-emerald-900 [&_blockquote[data-callout=tip]]:before:content-['Bonne_pratique'] dark:[&_blockquote[data-callout=tip]]:border-emerald-900 dark:[&_blockquote[data-callout=tip]]:bg-emerald-950/40 dark:[&_blockquote[data-callout=tip]]:text-emerald-100";

export const CALLOUT_LABELS: Record<CalloutKind, string> = { info: 'Encadré d’information', warning: 'Encadré d’avertissement', tip: 'Encadré de bonne pratique' };
