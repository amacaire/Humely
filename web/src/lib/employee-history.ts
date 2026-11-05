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

const FIELD_LABEL: Record<string, string> = { firstName: 'Prénom', lastName: 'Nom', email: 'Adresse e-mail', department: 'Département', status: 'Statut', jobTitle: 'Fonction', company: 'Entreprise' };
const FIELD_ORDER = ['firstName', 'lastName', 'email', 'department', 'status', 'jobTitle', 'company'];
const STATUS_LABEL: Record<string, string> = { ACTIVE: 'Actif', INACTIVE: 'Inactif' };
const TITLE: Record<string, string> = {
  CREATED: 'Ajout dans Humely',
  UPDATED: 'Fiche modifiée',
  STATUS_CHANGED: 'Statut modifié',
  GROUPS_CHANGED: 'Groupes modifiés',
  ARCHIVED: 'Supprimé de la liste (archivé)',
  RESTORED: 'Restauré',
  LINKED_TO_DIRECTORY: 'Relié à Microsoft Entra',
};
const REASON: Record<string, string> = {
  DIRECTORY_DISABLED: 'Compte désactivé dans Microsoft Entra',
  DIRECTORY_REMOVED: 'Compte supprimé de Microsoft Entra',
  DEPARTMENT_RULE: 'Selon son département (groupe automatique)',
  GROUP_DELETED: 'Le groupe a été supprimé',
};

const shown = (field: string, value: string | null) => (value === null ? '—' : field === 'status' ? STATUS_LABEL[value] ?? value : value);

/** Who did it, in words. */
export function describeActor(event: Pick<HistoryEvent, 'source' | 'actor'>): string {
  const person = event.actor ? event.actor.name || event.actor.email : null;
  if (event.source === 'DIRECTORY') return 'Microsoft Entra (synchronisation)';
  if (event.source === 'AUTOMATIC') return 'Automatique';
  if (event.source === 'IMPORT') return person ? `Import CSV par ${person}` : 'Import CSV';
  return person ?? 'Humely';
}

/** A title and the lines of what changed. A creation lists the values set, without "— →". */
export function describeEvent(event: HistoryEvent): { title: string; lines: string[]; reason: string | null; by: string } {
  const fields = event.changes.fields ?? {};
  const creation = event.action === 'CREATED';
  const lines = FIELD_ORDER.filter((f) => f in fields).map((f) => {
    const { from, to } = fields[f];
    return creation || from === null && event.action === 'LINKED_TO_DIRECTORY' ? `${FIELD_LABEL[f] ?? f} : ${shown(f, to)}` : `${FIELD_LABEL[f] ?? f} : ${shown(f, from)} → ${shown(f, to)}`;
  });
  for (const g of event.changes.groupsAdded ?? []) lines.push(`Ajouté au groupe « ${g.name} »`);
  for (const g of event.changes.groupsRemoved ?? []) lines.push(`Retiré du groupe « ${g.name} »`);
  const reason = event.changes.reason ? REASON[event.changes.reason] ?? null : null;
  return { title: TITLE[event.action] ?? 'Modification', lines, reason, by: describeActor(event) };
}
