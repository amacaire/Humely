// The checks on a document offered as the source of a generation, made on the author's side BEFORE it is sent — the server checks again (by content, not by name:
// api/src/ai/course-generation.ts `classifySource`), but a file dropped on the page never went through the file picker's own filter, so the page has to say no clearly.

export const MAX_SOURCE_BYTES = 10 * 1024 * 1024;
export const SOURCE_ACCEPT = 'application/pdf,.pdf,.txt,.md,text/plain,text/markdown';
export const SOURCE_FORMATS_LABEL = 'PDF ou texte (.txt, .md)';

export type SourceKind = 'pdf' | 'text';

/** The kind of a file from its name or declared type; null when it is neither a PDF nor a text file. */
export function sourceKindOf(file: Pick<File, 'name' | 'type'>): SourceKind | null {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf') || file.type === 'application/pdf') return 'pdf';
  if (name.endsWith('.txt') || name.endsWith('.md') || file.type === 'text/plain' || file.type === 'text/markdown') return 'text';
  return null;
}

/** Why this file cannot be used, in words the author can act on; null when it can. */
export function checkSourceFile(file: Pick<File, 'name' | 'type' | 'size'>): string | null {
  if (!sourceKindOf(file)) return 'Ce format n’est pas pris en charge : importez un PDF ou un fichier texte (.txt, .md).';
  if (file.size === 0) return 'Ce fichier est vide.';
  if (file.size > MAX_SOURCE_BYTES) return `Ce fichier fait ${formatFileSize(file.size)} : la limite est de 10 Mo.`;
  return null;
}

/** "2,4 Mo", "310 Ko" — French decimal comma, one decimal only when it matters. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  const mb = bytes / (1024 * 1024);
  return `${(Math.round(mb * 10) / 10).toString().replace('.', ',')} Mo`;
}

/** The short tag shown on a file's tile: its real extension, else its kind. */
export function fileTag(file: Pick<File, 'name' | 'type'>): string {
  const extension = file.name.includes('.') ? file.name.split('.').pop()!.toUpperCase() : '';
  if (extension === 'PDF' || extension === 'TXT' || extension === 'MD') return extension;
  return sourceKindOf(file) === 'pdf' ? 'PDF' : 'TXT';
}
