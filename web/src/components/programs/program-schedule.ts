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
