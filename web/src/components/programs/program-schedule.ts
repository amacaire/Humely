// Pure module (Vitest-testable): what the automation list says about each program's next send, derived ONLY from the saved
// program (status, nextRunAt, timezone, runHour, pending proposal…) — never a computed or guessed time.
import { zoneCity } from '../../lib/geo';

export type ScheduleInput = {
  status: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'ARCHIVED';
  frequency: 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'QUARTERLY';
  nextRunAt: string | null;
  startAt?: string | null;
  timezone?: string | null;
  runHour?: number | null;
  hasPendingProposal: boolean;
  hasCampaignInFlight?: boolean;
  nextRunIsRetestFollowUp?: boolean;
};

export type NextSend =
  | { kind: 'scheduled'; when: string; zone: string; retest: boolean }
  | { kind: 'proposal' }
  | { kind: 'blocked' }
  | { kind: 'paused' }
  | { kind: 'draft'; firstAt: string | null; zone: string }
  | { kind: 'none' };

export const FREQUENCY_LABELS: Record<ScheduleInput['frequency'], string> = { WEEKLY: 'Chaque semaine', BIWEEKLY: 'Toutes les 2 semaines', MONTHLY: 'Chaque mois', QUARTERLY: 'Chaque trimestre' };

const fallbackZone = 'Europe/Paris';

/** "lun. 17 nov., 18:00" in the program's own time zone — the zone its sends follow, not the reader's. */
export function formatInZone(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(iso));
}

/**
 * What comes next for a program. A pending proposal wins over any date: while it waits, `nextRunAt` is only the scheduler's
 * short retry slot (it re-checks every few minutes), not a campaign — shown as a date it would announce a send that will not
 * happen. Likewise a program blocked by the organisation-wide suspension has a date but will not run.
 */
export function nextSend(p: ScheduleInput, now: Date, automationPaused: boolean): NextSend {
  const zone = p.timezone || fallbackZone;
  // A proposal waits for a decision whatever the status: "Lancer maintenant" can propose a cycle for a draft or paused program.
  if (p.hasPendingProposal && p.status !== 'ARCHIVED' && p.status !== 'COMPLETED') return { kind: 'proposal' };
  if (p.status === 'DRAFT') return { kind: 'draft', firstAt: p.startAt && new Date(p.startAt) > now ? formatInZone(p.startAt, zone) : null, zone };
  if (p.status === 'PAUSED') return { kind: 'paused' };
  if (p.status !== 'ACTIVE') return { kind: 'none' };
  if (automationPaused) return { kind: 'blocked' };
  if (!p.nextRunAt) return { kind: 'none' };
  return { kind: 'scheduled', when: formatInZone(p.nextRunAt, zone), zone, retest: Boolean(p.nextRunIsRetestFollowUp) };
}

/** "Chaque mois, vers 18 h (heure de Paris)" — the saved cadence, in a sentence. */
export function cadenceText(p: Pick<ScheduleInput, 'frequency' | 'runHour' | 'timezone'>): string {
  const base = FREQUENCY_LABELS[p.frequency];
  if (p.runHour === null || p.runHour === undefined) return base;
  return `${base}, à ${p.runHour} h (heure de ${zoneCity(p.timezone || fallbackZone)})`;
}

export type AudienceInput = { audienceType: 'ALL_EMPLOYEES' | 'GROUP' | 'SELECTION'; groupName: string | null; audienceCount: number };

/** Who receives it, in words, with the number of people it resolves to today. */
export function audienceText(p: AudienceInput): string {
  const people = `${p.audienceCount} personne${p.audienceCount > 1 ? 's' : ''}`;
  if (p.audienceType === 'ALL_EMPLOYEES') return `Toute l’organisation · ${people}`;
  if (p.audienceType === 'GROUP') return `${p.groupName ?? 'Un groupe'} · ${people}`;
  return `Sélection de groupes et de personnes · ${people}`;
}

/** List order: what waits for a decision first, then what runs soonest, then paused and drafts. */
export function attentionRank(p: ScheduleInput, automationPaused: boolean): [number, number] {
  const s = nextSend(p, new Date(0), automationPaused);
  const rank = { proposal: 0, blocked: 1, scheduled: 2, none: 3, paused: 4, draft: 5 }[s.kind];
  return [rank, s.kind === 'scheduled' && p.nextRunAt ? new Date(p.nextRunAt).getTime() : Number.MAX_SAFE_INTEGER];
}

// ── What the programmes page says, in words a person reads (components/programs/ProgramsView.tsx) ────────────────────────────────────

type ProgramKind = 'SIMULATION' | 'TRAINING';
type ProgramMode = 'MANUAL_APPROVAL' | 'AUTOMATIC';

const CADENCE_PHRASE: Record<ScheduleInput['frequency'], string> = { WEEKLY: 'Toutes les semaines', BIWEEKLY: 'Toutes les 2 semaines', MONTHLY: 'Tous les mois', QUARTERLY: 'Tous les trimestres' };

/** "Tous les mois à 14 h" — the cadence alone; the time zone is said separately (`zoneLabel`) because it is the same sentence for every programme of an organisation. */
export function cadencePhrase(p: Pick<ScheduleInput, 'frequency' | 'runHour'>): string {
  const base = CADENCE_PHRASE[p.frequency];
  return p.runHour === null || p.runHour === undefined ? base : `${base} à ${p.runHour} h`;
}

/** "heure de Paris" */
export const zoneLabel = (timeZone?: string | null) => `heure de ${zoneCity(timeZone || fallbackZone)}`;

const people = (n: number) => `${n} personne${n > 1 ? 's' : ''}`;

/** Who receives it, split in two so that the NUMBER of people (not of trainings sent) can stand on its own: "Toute l’organisation" / "24 personnes". */
export function audienceSummary(p: AudienceInput): { who: string; count: string } {
  const who = p.audienceType === 'ALL_EMPLOYEES' ? 'Toute l’organisation' : p.audienceType === 'GROUP' ? (p.groupName ?? 'Un groupe') : 'Groupes et personnes choisis';
  return { who, count: people(p.audienceCount) };
}

/** The two ways a cycle can start, in plain words, with what each one means for the administrator. */
export function modeSummary(mode: ProgramMode, kind: ProgramKind): { label: string; hint: string } {
  const training = kind === 'TRAINING';
  if (mode === 'AUTOMATIC') return { label: training ? 'Attribution automatique' : 'Envoi automatique', hint: training ? 'Les formations sont assignées à chaque cycle, sans action de votre part.' : 'Les campagnes partent à chaque cycle, sans action de votre part.' };
  return { label: training ? 'Validation avant chaque cycle' : 'Validation avant chaque envoi', hint: training ? 'Chaque cycle vous est proposé : rien n’est assigné sans votre accord.' : 'Chaque campagne vous est proposée : rien ne part sans votre accord.' };
}

const dayKey = (d: Date, timeZone: string) => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }).format(d);

/**
 * A date to read at a glance: "sam. 28 nov." / "13 h 23" / "dans 3 jours". The relative part counts CALENDAR days in the programme's own zone (a send planned for tomorrow
 * morning is "demain" whatever the hour now), from the real date — never a guess.
 */
export function formatNextRun(iso: string, timeZone: string, now: Date): { day: string; dayLong: string; time: string; relative: string } {
  const at = new Date(iso);
  const parts = new Intl.DateTimeFormat('fr-FR', { hour: 'numeric', minute: '2-digit', hourCycle: 'h23', timeZone }).formatToParts(at);
  const hour = parts.find((x) => x.type === 'hour')?.value ?? '';
  const minute = parts.find((x) => x.type === 'minute')?.value ?? '00';
  const day = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone }).format(at);
  const dayLong = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(at);
  const [y1, m1, d1] = dayKey(at, timeZone).split('-').map(Number);
  const [y0, m0, d0] = dayKey(now, timeZone).split('-').map(Number);
  const diff = Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y0, m0 - 1, d0)) / 86_400_000);
  const relative = diff <= 0 ? 'aujourd’hui' : diff === 1 ? 'demain' : `dans ${diff} jours`;
  return { day, dayLong, time: minute === '00' ? `${hour} h` : `${hour} h ${minute}`, relative };
}

export type StatusCounts = { ACTIVE: number; PAUSED: number; DRAFT: number; ARCHIVED: number; running: number };

/** How many programmes are in each state (read from the list, never estimated). `running` = those that can still run: everything not archived. */
export function statusCounts(programs: Array<{ status: ScheduleInput['status'] }>): StatusCounts {
  const counts: StatusCounts = { ACTIVE: 0, PAUSED: 0, DRAFT: 0, ARCHIVED: 0, running: 0 };
  for (const p of programs) {
    if (p.status === 'ACTIVE' || p.status === 'PAUSED' || p.status === 'DRAFT' || p.status === 'ARCHIVED') counts[p.status] += 1;
    if (p.status !== 'ARCHIVED') counts.running += 1;
  }
  return counts;
}

/** The programme that will run first, among those that really will (active, not blocked, no proposal pending): the page's one headline about the future. */
export function soonestSession<T extends ScheduleInput & { id: string; name: string }>(programs: T[], now: Date, automationPaused: boolean): { program: T; at: string } | null {
  let best: { program: T; at: string } | null = null;
  for (const program of programs) {
    if (nextSend(program, now, automationPaused).kind !== 'scheduled' || !program.nextRunAt) continue;
    if (!best || new Date(program.nextRunAt) < new Date(best.at)) best = { program, at: program.nextRunAt };
  }
  return best;
}
