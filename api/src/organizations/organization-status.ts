// Pure (Jest-testable): the lifecycle of a CLIENT organisation, set by its OWNER.
//   ACTIVE     — operating.
//   SUSPENDED  — everything stops: no module opens, nothing is sent, no scheduled job works on it, employee pages close. Nothing is deleted,
//                members can still sign in, see the organisation's settings, its subscription and its data export. Reversible at once.
//   ARCHIVED   — the same, and the client leaves the portfolio's default views (a former client). Reversible too.
// `organizations.is_active` is kept equal to (status = 'ACTIVE'): it is the one flag the schedulers and the employee pages already read.

export const ORGANIZATION_STATUSES = ['ACTIVE', 'SUSPENDED', 'ARCHIVED'] as const;
export type OrganizationStatus = (typeof ORGANIZATION_STATUSES)[number];

export const isOrganizationStatus = (value: unknown): value is OrganizationStatus => typeof value === 'string' && (ORGANIZATION_STATUSES as readonly string[]).includes(value);

export const isOperating = (status: string | null | undefined): boolean => (status ?? 'ACTIVE') === 'ACTIVE';

export const STATUS_LABEL: Record<OrganizationStatus, string> = { ACTIVE: 'Active', SUSPENDED: 'Suspendue', ARCHIVED: 'Archivée' };

/** What a member is told when a module is closed because of the status. */
export const suspendedMessage = (status: string): string =>
  status === 'ARCHIVED'
    ? 'Cette organisation est archivée : les simulations, formations et envois sont à l’arrêt. Son propriétaire peut la réactiver.'
    : 'Cette organisation est suspendue : les simulations, formations et envois sont à l’arrêt. Son propriétaire peut la réactiver.';

/** A change is meaningful only when the status really differs. */
export const isStatusChange = (from: string, to: OrganizationStatus): boolean => from !== to;

/** The value `is_active` must carry for a status. */
export const activeFlagFor = (status: OrganizationStatus): boolean => status === 'ACTIVE';
