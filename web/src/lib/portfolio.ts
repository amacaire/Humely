// Pure (Vitest-testable): small helpers shared by the organisation switcher and the portfolio. The portfolio's own logic (filters, query string,
// wording of a signal) is lib/portfolio-view.ts; what needs attention is decided by the API (api/src/portfolio/portfolio-rules.ts).

export type OrgSubscription = { status: string | null; plan: string | null; trialEndsAt: string | null; currentPeriodEnd: string | null; hasProductAccess: boolean } | null;
export type PortfolioRow = {
  id: string; name: string; role: 'OWNER' | 'ADMIN' | 'ANALYST'; memberCount?: number; logoUrl?: string | null; createdAt?: string;
  /** The name of the member's custom role, when they hold one (their `role` is then the base ANALYST profile). */
  customRoleName?: string | null;
  /** Whether the product is open to the organisation right now — told to every member, so a closed page can be explained. */
  productAccess?: boolean;
  subscription?: OrgSubscription; deletionScheduledAt?: string | null;
};

const ROLE_LABEL: Record<PortfolioRow['role'], string> = { OWNER: 'Propriétaire', ADMIN: 'Administrateur', ANALYST: 'Analyste' };

/** What the member is called in this organisation: their custom role if they hold one, else the fixed role. Never a role the API did not send. */
export const roleLabelOf = (row: Pick<PortfolioRow, 'role' | 'customRoleName'>): string => row.customRoleName || ROLE_LABEL[row.role];


/** What to tell the member when entering an organisation failed. A 404 means the membership is gone (removed, or the organisation was erased). */
export function switchFailure(cause: unknown, orgName: string): { message: string; accessLost: boolean } {
  const status = typeof cause === 'object' && cause !== null && 'status' in cause ? (cause as { status?: number }).status : undefined;
  if (status === 404 || status === 403) return { message: `Vous n’avez plus accès à « ${orgName} ». La liste a été mise à jour.`, accessLost: true };
  return { message: `« ${orgName} » n’a pas pu être ouverte. Vous êtes toujours dans l’organisation précédente — réessayez.`, accessLost: false };
}
