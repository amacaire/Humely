// Pure formatting helpers of the PDF reports (Jest-testable, no pdfkit). French only: the interface is French-only (db/schema.ts).

/** No-break space. The embedded fonts have no narrow no-break space (U+202F), which `toLocaleString('fr-FR')` emits. */
export const NBSP = '\u00a0';

/**
 * Text as it can be drawn with the embedded fonts: narrow / thin / figure spaces become a no-break space, a percent sign
 * follows its number after a no-break space ("13 %"), invisible characters are dropped. Never changes a figure.
 */
export function typeset(text: string): string {
  return text
    .replace(/[\u202f\u2007\u2009]/g, NBSP)
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, '')
    .replace(/(\d)[ \u00a0]?%/g, `$1${NBSP}%`)
    .replace(/«[ \u00a0]?/g, `«${NBSP}`)
    .replace(/[ \u00a0]?»/g, `${NBSP}»`)
    .replace(/([A-Za-z\u00c0-\u00ff])'([A-Za-z\u00c0-\u00ff])/g, '$1\u2019$2');
}

/** A rate (0–1) as a whole percentage, the way the web app rounds it: "13 %". */
export function pct(rate: number): string {
  return `${Math.round(rate * 100)}${NBSP}%`;
}

/** Points of percentage between two rates, signed with a real minus: "+3 pts", "−12 pts", "0 pt". */
export function ptsDelta(delta: number): string {
  const n = Math.round(delta * 100);
  if (n === 0) return `0${NBSP}pt`;
  return `${n > 0 ? '+' : '−'}${Math.abs(n)}${NBSP}pt${Math.abs(n) > 1 ? 's' : ''}`;
}

export function int(n: number): string {
  return typeset(n.toLocaleString('fr-FR'));
}

/** "1 envoi" / "12 envois". */
export function plural(n: number, one: string, many: string): string {
  return `${int(n)}${NBSP}${n > 1 ? many : one}`;
}

const zone = (timeZone?: string) => timeZone ?? 'UTC';

export function longDate(value: string | Date, timeZone?: string): string {
  return new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: zone(timeZone) });
}

export function shortDate(value: string | Date, timeZone?: string): string {
  return new Date(value).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: zone(timeZone) });
}

/** "25 octobre 2026 à 21:34 (Europe/Paris)" — the zone is written out: an auditor reads the document out of context. */
export function dateTime(value: string | Date, timeZone?: string): string {
  const d = new Date(value);
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: zone(timeZone) });
  return `${longDate(d, timeZone)} à ${time} (${zone(timeZone)})`;
}

/** A period's `to` is exclusive (the first instant after it): its last day is the one just before. */
export function lastDayOf(to: string): Date {
  return new Date(new Date(to).getTime() - 1);
}

export const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Brouillon', SCHEDULED: 'Planifiée', QUEUED: 'En file', RUNNING: 'En cours', PAUSED: 'En pause', COMPLETED: 'Terminée', CANCELLED: 'Annulée', FAILED: 'Échec',
};

/** ASCII slug of a name: accents stripped by normalisation (not dropped), anything else becomes a hyphen. */
export function slug(text: string, max = 48): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/g, '') || 'rapport';
}
