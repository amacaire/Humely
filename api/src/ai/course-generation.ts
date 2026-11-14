// Pure module (Jest-testable, no Nest/OpenAI import): what the Studio's "Générer avec l'IA" asks of the model and what it does with the answer.
// The model never writes into a course: its answer is mapped to a real, validated course fragment (the same mapper and the same validator as the
// chat assistant's `create_course_draft`), returned for the author to review, and only added to the course when they say so. When the author gave a
// document, every proposed content must quote it, and the quote is CHECKED here against the document's own text: a content whose quote is not in the
// document is flagged, never silently trusted.

import { CourseContentError, validateCourseDocument, type CourseItem, type CourseSection } from '../training/course-content';
import { buildCourseDocument, repairCourseInput, type RawCourse } from './tools/course-draft-mapper';
import { COURSE_DRAFT_PARAMETERS } from './tools/course-draft-schema';
import type { GeneratedReview } from './course-quality';
import { GENERATION_LEVELS, type GenerationBrief, type GenerationLevel } from './course-prompts';

export const MAX_SOURCE_CHARS = 60_000;
export const MAX_BRIEF_CHARS = 2000;
export const MAX_GENERATED_QUESTIONS = 10;
const MIN_QUOTE_CHARS = 12;

/** The shared course schema, with — when there is a source document — a verbatim quote per content and a list of what the document leaves unclear. */
export function generationParameters(withSource: boolean): Record<string, unknown> {
  const base = JSON.parse(JSON.stringify(COURSE_DRAFT_PARAMETERS)) as { properties: Record<string, any>; required: string[] };
  base.properties.ambiguities = { type: 'array', items: { type: 'string' }, description: 'Points que la source ne tranche pas, est contradictoire ou ambiguë, et que l’auteur doit vérifier. Vide si tout est clair.' };
  if (withSource) {
    base.properties.sections.items.properties.items.items.properties.source = { type: 'string', description: 'Citation EXACTE, mot pour mot, copiée du document fourni, sur laquelle ce contenu s’appuie. Laisse vide si le contenu ne vient pas du document.' };
  }
  return base;
}

/** Lower-case, accents kept, every run of spaces/line breaks/dashes/quotes reduced to one space — so a quote still matches after the PDF's line wrapping. */
export function normalizeForMatch(text: string): string {
  return text.toLowerCase().replace(/[‐-―'’‘"“”«»]/g, ' ').replace(/[-]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function quoteInSource(quote: string, source: string): boolean {
  const q = normalizeForMatch(quote);
  return q.length >= MIN_QUOTE_CHARS && normalizeForMatch(source).includes(q);
}

export type SourceTrace = { quote: string; verified: boolean };
export type GeneratedCourse = {
  title: string;
  description: string;
  objectives: string[];
  sections: CourseSection[];
  /** By content id: the quote the model gave and whether it really is in the document. Only when a document was supplied. */
  sources: Record<string, SourceTrace>;
  /** What the author must check: the model's own doubts, plus every content whose source could not be verified. */
  ambiguities: string[];
  itemCount: number;
  /** Contents the model proposed that the studio would refuse (too few answers…): removed before the review, reported as such. */
  rejected: Array<{ label: string; message: string }>;
};

/** What the automatic quality gate did, in words the author reads: what it removed, what deserves a second look, whether it asked the model for a second try. */
export type QualityReport = {
  /** How many contents the model proposed before the check. */
  checked: number;
  dropped: Array<{ label: string; message: string }>;
  notes: Array<{ label?: string; message: string }>;
  regenerated: boolean;
};
/** A proposal after the quality gate, with the metadata the creation flow fills in by itself (the author never has to type them). */
export type ReviewedCourse = GeneratedCourse & { quality: QualityReport; category: string; difficulty: GenerationLevel | null; durationMinutes: number | null };

const asString = (v: unknown): string => (typeof v === 'string' ? v : '');

const SOURCE_NOTE = /(?:le document de façon inexacte|Aucun contenu ne s’appuie sur une citation)/;
const KNOWN_CATEGORIES = ['Fondamentaux', 'Phishing', 'Mots de passe', 'Authentification (MFA)', 'Ingénierie sociale', 'Sécurité e-mail', 'Télétravail', 'Protection des données', 'Sécurité générale'];

/** The reviewed proposal: the contents the gate kept, its report, and metadata deduced from what the author asked for (never from a model's guess alone). */
export function finishGeneration(mapped: GeneratedCourse, review: GeneratedReview, meta: { raw: { category?: unknown }; brief: Pick<GenerationBrief, 'level' | 'minutes'> | null; regenerated: boolean; hasSource: boolean }): ReviewedCourse {
  const keptIds = new Set(review.sections.flatMap((s) => s.items.map((i) => i.id)));
  const sources = Object.fromEntries(Object.entries(mapped.sources).filter(([id]) => keptIds.has(id)));
  // The mapper's own notes about the quotes counted contents that may have just been removed: recompute them on what remains.
  const ambiguities = [...mapped.ambiguities.filter((a) => !SOURCE_NOTE.test(a)), ...sourceNotes(sources, meta.hasSource)];
  const category = typeof meta.raw.category === 'string' && KNOWN_CATEGORIES.includes(meta.raw.category.trim()) ? meta.raw.category.trim() : 'Sécurité générale';
  return {
    ...mapped,
    sections: review.sections,
    sources,
    ambiguities,
    itemCount: keptIds.size,
    category,
    difficulty: meta.brief && (GENERATION_LEVELS as readonly string[]).includes(meta.brief.level) ? meta.brief.level : null,
    durationMinutes: meta.brief ? meta.brief.minutes : null,
    quality: {
      checked: mapped.itemCount + mapped.rejected.length,
      dropped: review.dropped.map((d) => ({ label: d.label ?? '', message: d.message })),
      notes: review.notes.map((n) => ({ ...(n.label ? { label: n.label } : {}), message: n.message })),
      regenerated: meta.regenerated,
    },
  };
}

/** Ids that cannot collide with the ones already in the course the fragment will be added to. */
function uniqueIds(json: string, salt: string): string {
  return json.replace(/\b(item|section)_(\d+)/g, `$1_${salt}_$2`);
}

/** What the author must know about the quotes: a content whose quote is NOT in the document (a made-up rule), and the case where nothing could be checked at all. */
export function sourceNotes(sources: Record<string, SourceTrace>, hasSource: boolean): string[] {
  if (!hasSource) return [];
  const traces = Object.values(sources);
  const notes: string[] = [];
  const wrong = traces.filter((t) => !t.verified).length;
  if (wrong > 0) notes.push(`${wrong} contenu${wrong > 1 ? 's' : ''} ${wrong > 1 ? 'citent' : 'cite'} le document de façon inexacte : relisez-${wrong > 1 ? 'les' : 'le'} avec soin avant de les ajouter.`);
  if (!traces.some((t) => t.verified)) notes.push('Aucun contenu ne s’appuie sur une citation vérifiable de votre document : vérifiez que ce que dit la formation correspond bien à son contenu.');
  return notes;
}

type RawWithSources = RawCourse & { ambiguities?: unknown };

/** Model answer → reviewable fragment. `source` is the document's text, or null when generating from an instruction alone. Throws CourseContentError
 * when the answer is not a valid course (the caller answers "the assistant's reply could not be used", nothing is kept). */
export function mapGeneration(rawInput: RawWithSources, source: string | null, salt: string, opts: { questionsOnly?: boolean } = {}): GeneratedCourse {
  // A model may return a nested array as JSON text: decoded first, so the quotes are paired with the contents they belong to.
  const raw = repairCourseInput(rawInput) as RawWithSources;
  const rawSections = Array.isArray(raw.sections) ? (raw.sections as Array<{ items?: unknown }>) : [];
  const quotes = rawSections.flatMap((s) => (Array.isArray(s.items) ? (s.items as Array<{ source?: unknown }>) : []).map((i) => asString(i.source)));

  const built = JSON.parse(uniqueIds(JSON.stringify(buildCourseDocument(raw)), salt)) as ReturnType<typeof buildCourseDocument>;
  // Each content keeps ITS quote, found by id: the mapper keeps the model's order, and nothing below reorders or filters before this map is made.
  const quoteOf = new Map(built.sections.flatMap((s) => s.items).map((item, i) => [item.id, quotes[i] ?? ''] as const));

  let sections = built.sections;
  if (opts.questionsOnly) {
    const questions = built.sections.flatMap((s) => s.items).filter((item) => item.type === 'QUESTION').slice(0, MAX_GENERATED_QUESTIONS);
    sections = [{ id: `section_${salt}_q`, title: 'Questions proposées', items: questions }];
  }
  // A content the studio would refuse is removed and reported — one bad content never fails the whole proposal.
  const rejected: Array<{ label: string; message: string }> = [];
  sections = sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        try {
          validateCourseDocument({ version: 1, objectives: [], sections: [{ id: 'check', title: '', items: [item] }] });
          return true;
        } catch (cause) {
          if (!(cause instanceof CourseContentError)) throw cause;
          rejected.push({ label: 'title' in item && item.title ? item.title : 'prompt' in item && item.prompt ? item.prompt : item.type, message: `Format invalide : ${cause.message.replace(/^[^:]*: /, '')}` });
          return false;
        }
      }),
    }))
    .filter((section) => section.items.length > 0);
  const objectives = opts.questionsOnly ? [] : built.objectives;
  const validated = validateCourseDocument({ ...built, objectives, sections });

  const flat = validated.sections.flatMap((s) => s.items);
  const sources: Record<string, SourceTrace> = {};
  const ambiguities = (Array.isArray(raw.ambiguities) ? (raw.ambiguities as unknown[]) : []).filter((a): a is string => typeof a === 'string' && a.trim() !== '').map((a) => a.trim());
  if (source !== null) {
    for (const item of flat) {
      const quote = quoteOf.get(item.id) ?? '';
      // No quote = an example or a situation the model made up: it claims nothing about the document, so there is nothing to verify.
      if (quote === '') continue;
      sources[item.id] = { quote, verified: quoteInSource(quote, source) };
    }
    ambiguities.push(...sourceNotes(sources, true));
  }

  return {
    title: asString(raw.title).trim(),
    description: asString(raw.description).trim(),
    objectives: validated.objectives,
    sections: validated.sections,
    sources,
    ambiguities,
    itemCount: flat.length,
    rejected,
  };
}

export { CourseContentError };

/** The text of every content of a course that carries teaching text, for "generate questions from this course". Capped, in reading order. */
export function courseText(sections: CourseSection[]): string {
  const strip = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const parts: string[] = [];
  for (const section of sections) {
    for (const item of section.items) {
      switch (item.type) {
        case 'SLIDE': parts.push(`${item.title}. ${strip(item.content)}`); break;
        case 'KEY_POINT': case 'SECURITY_TIP': parts.push(`${item.title}. ${item.body}`); break;
        case 'CHECKLIST': parts.push(`${item.title}. ${item.items.join(' ; ')}`); break;
        case 'SUMMARY': parts.push(`${item.title}. ${item.points.join(' ; ')}`); break;
        case 'ENGAGEMENT': parts.push(`${item.title}. ${item.statement}`); break;
        case 'VIDEO': if (item.transcript.trim()) parts.push(`${item.title}. ${item.transcript}`); break;
        default: break;
      }
    }
  }
  return parts.map((p) => p.trim()).filter(Boolean).join('\n\n').slice(0, MAX_SOURCE_CHARS);
}

// --- the source document ------------------------------------------------------------------------------------------------------

export const MAX_SOURCE_FILE_BYTES = 10 * 1024 * 1024;

/** What an uploaded source is, by its bytes (never its name or declared type): a PDF, a plain-text file (UTF-8, no NUL — txt, md), or neither. */
export function classifySource(bytes: Buffer): 'pdf' | 'text' | null {
  if (bytes.length === 0 || bytes.length > MAX_SOURCE_FILE_BYTES) return null;
  if (bytes.subarray(0, 1024).includes('%PDF-')) return 'pdf';
  if (bytes.includes(0)) return null;
  const text = bytes.toString('utf8');
  return text.includes('\uFFFD') ? null : 'text';
}

/** Trims a source to what the model is given, and says so when something was cut. */
export function limitSource(text: string): { text: string; truncated: boolean } {
  const cleaned = text.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return cleaned.length > MAX_SOURCE_CHARS ? { text: cleaned.slice(0, MAX_SOURCE_CHARS), truncated: true } : { text: cleaned, truncated: false };
}
