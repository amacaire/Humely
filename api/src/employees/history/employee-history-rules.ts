/** Pure rules of the employee history — kept apart from the Nest services so Jest can load them. */

export type HistorySource = 'USER' | 'IMPORT' | 'DIRECTORY' | 'AUTOMATIC';
export type HistoryAction =
  | 'CREATED' | 'UPDATED' | 'STATUS_CHANGED' | 'GROUPS_CHANGED' | 'ARCHIVED' | 'RESTORED' | 'LINKED_TO_DIRECTORY';

/** The fields of a person whose before/after values the history keeps. */
export const TRACKED_FIELDS = ['firstName', 'lastName', 'email', 'department', 'status', 'jobTitle', 'company', 'orgUnitPath'] as const;
export type TrackedField = (typeof TRACKED_FIELDS)[number];
type FieldValue = string | null;

export type HistoryChanges = {
  fields?: Partial<Record<TrackedField, { from: FieldValue; to: FieldValue }>>;
  /** Group names are kept as they were at the time: a group renamed or deleted later does not rewrite the past. */
  groupsAdded?: Array<{ id: string; name: string }>;
  groupsRemoved?: Array<{ id: string; name: string }>;
  /** Why it happened when it was not a person's choice, e.g. 'DIRECTORY_DISABLED', 'DIRECTORY_REMOVED', 'DEPARTMENT_RULE', 'GROUP_DELETED'. */
  reason?: string;
};

const norm = (value: unknown): FieldValue => (value === undefined || value === null || value === '' ? null : String(value));

/** Only the tracked fields present in `after` whose value really changes. */
export function diffFields(before: Partial<Record<TrackedField, unknown>>, after: Partial<Record<TrackedField, unknown>>): HistoryChanges['fields'] {
  const fields: NonNullable<HistoryChanges['fields']> = {};
  for (const field of TRACKED_FIELDS) {
    if (!(field in after)) continue;
    const from = norm(before[field]);
    const to = norm(after[field]);
    if (from !== to) fields[field] = { from, to };
  }
  return fields;
}

/** Groups gained and lost between two membership lists (ids → names from `names`). */
export function diffGroups(before: string[], after: string[], names: Map<string, string>): Pick<HistoryChanges, 'groupsAdded' | 'groupsRemoved'> {
  const was = new Set(before);
  const now = new Set(after);
  const named = (id: string) => ({ id, name: names.get(id) ?? 'Groupe' });
  return { groupsAdded: [...now].filter((id) => !was.has(id)).map(named), groupsRemoved: [...was].filter((id) => !now.has(id)).map(named) };
}

/** Nothing worth a line in the history (no field changed, no group gained or lost, no reason). */
export function isEmptyChange(changes: HistoryChanges): boolean {
  return Object.keys(changes.fields ?? {}).length === 0 && !(changes.groupsAdded?.length) && !(changes.groupsRemoved?.length) && !changes.reason;
}

/** Fields whose values are not about the person's identity: their before/after may go into the audit log. */
const NON_PERSONAL_FIELDS: readonly TrackedField[] = ['status'];

export type AuditDetails = {
  fields: string[];
  status?: { from: FieldValue; to: FieldValue };
  groupsAdded?: string[];
  groupsRemoved?: string[];
  reason?: string;
};

/**
 * What a change does, for the audit log. The audit log is NOT erased with a person (GDPR erasure), so it never holds their
 * identity: for name, address, department, job title and company only the field NAME is kept — the values live in the person's
 * history (employee_events), which is erased with them. Status, groups (by name) and the reason are not personal and are kept.
 */
export function auditDetails(changes: HistoryChanges): AuditDetails {
  const fields = changes.fields ?? {};
  const details: AuditDetails = { fields: Object.keys(fields) };
  for (const field of NON_PERSONAL_FIELDS) {
    const change = fields[field];
    if (change) details.status = change;
  }
  if (changes.groupsAdded?.length) details.groupsAdded = changes.groupsAdded.map((g) => g.name);
  if (changes.groupsRemoved?.length) details.groupsRemoved = changes.groupsRemoved.map((g) => g.name);
  if (changes.reason) details.reason = changes.reason;
  return details;
}
