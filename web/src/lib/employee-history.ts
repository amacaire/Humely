import { inFrench, type Translator } from './employee-i18n';
import { tx } from './i18n';

/** Turns one entry of a person's history (GET /employees/:id/events) into sentences. Pure, so it is unit-tested. */

export type HistoryEvent = {
  id: string;
  action: 'CREATED' | 'UPDATED' | 'STATUS_CHANGED' | 'GROUPS_CHANGED' | 'ARCHIVED' | 'RESTORED' | 'LINKED_TO_DIRECTORY' | string;
  source: 'USER' | 'IMPORT' | 'DIRECTORY' | 'AUTOMATIC' | string;
  actor: { email: string; name: string | null } | null;
  changes: {
    fields?: Record<string, { from: string | null; to: string | null }>;
    groupsAdded?: Array<{ id: string; name: string }>;
    groupsRemoved?: Array<{ id: string; name: string }>;
    reason?: string;
  };
  createdAt: string;
};

const FIELD_LABEL: Record<string, string> = { firstName: tx('Prénom'), lastName: tx('Nom'), email: tx('Adresse e-mail'), department: tx('Département'), status: tx('Statut'), jobTitle: tx('Fonction'), company: tx('Entreprise'), orgUnitPath: tx('Unité organisationnelle') };
const FIELD_ORDER = ['firstName', 'lastName', 'email', 'department', 'status', 'jobTitle', 'company', 'orgUnitPath'];
const STATUS_LABEL: Record<string, string> = { ACTIVE: tx('Actif'), INACTIVE: tx('Inactif') };
const TITLE: Record<string, string> = {
  CREATED: tx('Ajout dans Humely'),
  UPDATED: tx('Fiche modifiée'),
  STATUS_CHANGED: tx('Statut modifié'),
  GROUPS_CHANGED: tx('Groupes modifiés'),
  ARCHIVED: tx('Supprimé de la liste (archivé)'),
  RESTORED: tx('Restauré'),
  LINKED_TO_DIRECTORY: tx('Relié à Microsoft Entra'),
};
const REASON: Record<string, string> = {
  DIRECTORY_DISABLED: tx('Compte désactivé dans Microsoft Entra'),
  DIRECTORY_REMOVED: tx('Compte supprimé de Microsoft Entra'),
  DEPARTMENT_RULE: tx('Selon son département (groupe automatique)'),
  GROUP_DELETED: tx('Le groupe a été supprimé'),
};

const shown = (field: string, value: string | null, t: Translator) => (value === null ? '—' : field === 'status' ? (STATUS_LABEL[value] ? t(STATUS_LABEL[value]) : value) : value);

/** Who did it, in words. */
export function describeActor(event: Pick<HistoryEvent, 'source' | 'actor'>, t: Translator = inFrench): string {
  const person = event.actor ? event.actor.name || event.actor.email : null;
  if (event.source === 'DIRECTORY') return t('Microsoft Entra (synchronisation)');
  if (event.source === 'AUTOMATIC') return t('Automatique');
  if (event.source === 'IMPORT') return person ? t('Import CSV par {person}', { person }) : t('Import CSV');
  return person ?? 'Humely';
}

/** A title and the lines of what changed. A creation lists the values set, without "— →". */
export function describeEvent(event: HistoryEvent, t: Translator = inFrench): { title: string; lines: string[]; reason: string | null; by: string } {
  const fields = event.changes.fields ?? {};
  const creation = event.action === 'CREATED';
  const lines = FIELD_ORDER.filter((f) => f in fields).map((f) => {
    const { from, to } = fields[f];
    const label = FIELD_LABEL[f] ? t(FIELD_LABEL[f]) : f;
    return creation || from === null && event.action === 'LINKED_TO_DIRECTORY' ? t('{label} : {value}', { label, value: shown(f, to, t) }) : t('{label} : {from} → {to}', { label, from: shown(f, from, t), to: shown(f, to, t) });
  });
  for (const g of event.changes.groupsAdded ?? []) lines.push(t('Ajouté au groupe « {name} »', { name: g.name }));
  for (const g of event.changes.groupsRemoved ?? []) lines.push(t('Retiré du groupe « {name} »', { name: g.name }));
  const reason = event.changes.reason && REASON[event.changes.reason] ? t(REASON[event.changes.reason]) : null;
  return { title: TITLE[event.action] ? t(TITLE[event.action]) : t('Modification'), lines, reason, by: describeActor(event, t) };
}

export type DayGroup = { key: string; when: 'today' | 'yesterday' | null; date: Date; events: HistoryEvent[] };

/** The events (already newest first) gathered by calendar day of the reader, so a long history reads as days, not as a wall of lines. */
export function groupEventsByDay(events: HistoryEvent[], now: Date = new Date()): DayGroup[] {
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const groups = new Map<string, DayGroup>();
  for (const event of events) {
    const d = new Date(event.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const days = Math.round((startOf(now) - startOf(d)) / 86_400_000);
    const group = groups.get(key) ?? { key, when: days === 0 ? 'today' : days === 1 ? 'yesterday' : null, date: d, events: [] };
    group.events.push(event);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** Which family an action belongs to, for its icon: the record, the groups, the presence (pause, leaving, back) or the directory. */
export function eventKind(action: string): 'record' | 'groups' | 'presence' | 'directory' {
  if (action === 'GROUPS_CHANGED') return 'groups';
  if (action === 'STATUS_CHANGED' || action === 'ARCHIVED' || action === 'RESTORED') return 'presence';
  if (action === 'LINKED_TO_DIRECTORY') return 'directory';
  return 'record';
}
